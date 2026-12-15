import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { UserRole, TransactionStatus } from '@prisma/client';
import request = require('supertest');
import { PrismaModule } from '../src/modules/prisma/prisma.module';
import { PrismaService } from '../src/modules/prisma/prisma.service';
import { TransactionsModule } from '../src/modules/transactions/transactions.module';
import { AuthModule } from '../src/modules/auth/auth.module';

describe('Transactions HTTP e2e', () => {
  let app: INestApplication;
  let token: string;
  let jwtService: import('@nestjs/jwt').JwtService;
  const data: any[] = [];
  const assessments: any[] = [];
  const fraudRules: any[] = [];
  const alerts: any[] = [];
  const auditRows: any[] = [];
  const prisma: any = { user: { findUnique: jest.fn(async ({ where }: any) => ({ id: where.id, role: where.id === `${UserRole.ADMIN}-id` ? UserRole.ADMIN : where.id === `${UserRole.ANALYST}-id` ? UserRole.ANALYST : UserRole.USER })) }, fraudRule: { findMany: jest.fn(async ({ where }: any) => fraudRules.filter((rule) => !where.isActive || rule.isActive)) }, device: { count: jest.fn(async () => 0) }, fraudAlert: {
    findFirst: jest.fn(async ({ where }: any) => alerts.find((alert) => alert.transactionId === where.transactionId) ?? null),
    create: jest.fn(async ({ data: values }: any) => { const alert = { id: `alert-${alerts.length + 1}`, createdAt: new Date(), updatedAt: new Date(), status: 'OPEN', ...values }; alerts.push(alert); return alert; }),
  }, auditLog: {
    create: jest.fn(async ({ data: values }: any) => { const row = { id: `audit-${auditRows.length + 1}`, createdAt: new Date(), ...values }; auditRows.push(row); return row; }),
  }, riskAssessment: {
    findUnique: jest.fn(async ({ where }: any) => assessments.find((a) => a.transactionId === where.transactionId) ?? null),
    create: jest.fn(async ({ data: values }: any) => { const assessment={ id:`risk-${assessments.length+1}`, createdAt:new Date(), triggeredRules:[], ...values }; assessments.push(assessment); return assessment; }),
    findFirst: jest.fn(async ({ where, select }: any) => { const a=assessments.find((x)=>x.transactionId===where.transactionId); const t=data.find((x)=>x.id===where.transactionId); if (!a || (where.transaction?.userId && t?.userId!==where.transaction.userId)) return null; return Object.fromEntries(Object.keys(select).map((field)=>[field,a[field]])); }),
  }, transaction: {
    findUnique: jest.fn(async ({ where }: any) => data.find((t) => where.id ? t.id === where.id : t.idempotencyKey === where.idempotencyKey) ?? null),
    create: jest.fn(async ({ data: values }: any) => { const found = values.idempotencyKey && data.find((t) => t.idempotencyKey === values.idempotencyKey); if (found) throw { code: 'P2002' }; const row = { id: `tx-${data.length+1}`, createdAt: new Date(), updatedAt: new Date(), ...values }; data.push(row); return row; }),
    update: jest.fn(async ({ where, data: values }: any) => { const row=data.find((t)=>t.id===where.id); Object.assign(row,values); return row; }),
    findMany: jest.fn(async ({ where, skip, take, orderBy }: any) => data.filter((t) => (!where.userId || t.userId===where.userId) && (!where.status || t.status===where.status) && (!where.transactionType || t.transactionType===where.transactionType)).sort((a,b)=>b.createdAt-a.createdAt).slice(skip,skip+take)),
    findFirst: jest.fn(async ({ where }: any) => data.find((t)=>t.id===where.id && (!where.userId || t.userId===where.userId)) ?? null),
    count: jest.fn(async ({ where }: any) => data.filter((t)=>(!where.userId||t.userId===where.userId)&&(!where.status||t.status===where.status)&&(!where.transactionType||t.transactionType===where.transactionType)).length),
  }, $transaction: jest.fn(async (operation: any) => typeof operation === 'function' ? operation(prisma) : Promise.all(operation)) };
  beforeAll(async()=>{
    process.env.JWT_SECRET='transactions-test-secret-long-enough-123456';
    const mod=await Test.createTestingModule({imports:[ConfigModule.forRoot({isGlobal:true,ignoreEnvFile:true}),PrismaModule,AuthModule,TransactionsModule]}).overrideProvider(PrismaService).useValue(prisma).compile();
    app=mod.createNestApplication(); app.setGlobalPrefix('api'); app.useGlobalPipes(new ValidationPipe({whitelist:true,transform:true,forbidNonWhitelisted:true})); await app.init();
    const {JwtService}=await import('@nestjs/jwt'); jwtService=mod.get(JwtService); token=await jwtService.signAsync({sub:'user-1',role:UserRole.USER});
  });
  beforeEach(()=>{data.length=0; assessments.length=0; fraudRules.length=0; alerts.length=0; auditRows.length=0; jest.clearAllMocks()}); afterAll(async()=>app.close());
  const body={amount:50,currency:'INR',transactionType:'PAYMENT'};
  it('requires authentication and validates amount and type',async()=>{await request(app.getHttpServer()).post('/api/transactions').send(body).expect(401); await request(app.getHttpServer()).post('/api/transactions').set('Authorization',`Bearer ${token}`).send({...body,amount:0}).expect(400); await request(app.getHttpServer()).post('/api/transactions').set('Authorization',`Bearer ${token}`).send({...body,transactionType:'BAD'}).expect(400)});
  it('creates an assessed owned transaction and preserves idempotency; rejects key payload reuse',async()=>{const first=await request(app.getHttpServer()).post('/api/transactions').set('Authorization',`Bearer ${token}`).set('Idempotency-Key','k1').send(body).expect(201); expect(first.body).toMatchObject({userId:'user-1',status:TransactionStatus.APPROVED}); expect(assessments).toHaveLength(1); const retry=await request(app.getHttpServer()).post('/api/transactions').set('Authorization',`Bearer ${token}`).set('Idempotency-Key','k1').send(body).expect(201); expect(retry.body.id).toBe(first.body.id); expect(data).toHaveLength(1); expect(assessments).toHaveLength(1); await request(app.getHttpServer()).post('/api/transactions').set('Authorization',`Bearer ${token}`).set('Idempotency-Key','k1').send({...body,amount:51}).expect(409)});
  it('filters and paginates owner history, and hides another user transaction',async()=>{data.push({id:'a',userId:'user-1',status:'PENDING',transactionType:'PAYMENT',createdAt:new Date(),amount:'50'}, {id:'b0000000-0000-4000-8000-000000000000',userId:'other',status:'PENDING',transactionType:'PAYMENT',createdAt:new Date(),amount:'50'}, {id:'c',userId:'user-1',status:'APPROVED',transactionType:'PAYMENT',createdAt:new Date(),amount:'50'}); const list=await request(app.getHttpServer()).get('/api/transactions?page=1&limit=1&status=PENDING&transactionType=PAYMENT').set('Authorization',`Bearer ${token}`).expect(200); expect(list.body.data).toHaveLength(1); expect(list.body.meta).toMatchObject({page:1,limit:1,total:1,totalPages:1}); await request(app.getHttpServer()).get('/api/transactions/b0000000-0000-4000-8000-000000000000').set('Authorization',`Bearer ${token}`).expect(404)});

  const txId='b0000000-0000-4000-8000-000000000001';
  const assessment={id:'internal-risk-id',transactionId:txId,riskScore:55,riskLevel:'HIGH',decision:'REVIEW',triggeredRules:[{name:'HIGH_TRANSACTION_AMOUNT',contribution:55,explanation:'Threshold exceeded'}],createdAt:new Date('2026-01-02T03:04:05Z'),secretInternal:'must not leak'};
  const seedAssessment=(owner='user-1',withAssessment=true)=>{data.push({id:txId,userId:owner}); if(withAssessment) assessments.push(assessment);};
  it('returns owner assessment with safe required fields over HTTP',async()=>{seedAssessment(); const res=await request(app.getHttpServer()).get(`/api/transactions/${txId}/risk-assessment`).set('Authorization',`Bearer ${token}`).expect(200); expect(res.body).toMatchObject({transactionId:txId,riskScore:55,riskLevel:'HIGH',decision:'REVIEW',triggeredRules:assessment.triggeredRules,createdAt:assessment.createdAt.toISOString()}); expect(res.body).not.toHaveProperty('passwordHash'); expect(res.body).not.toHaveProperty('id'); expect(res.body).not.toHaveProperty('secretInternal');});
  it('rejects missing and invalid JWTs for assessment retrieval',async()=>{seedAssessment(); await request(app.getHttpServer()).get(`/api/transactions/${txId}/risk-assessment`).expect(401); await request(app.getHttpServer()).get(`/api/transactions/${txId}/risk-assessment`).set('Authorization','Bearer invalid.token.value').expect(401);});
  it('does not disclose another USER assessment and returns 404 when assessment or transaction is missing',async()=>{seedAssessment('other-user'); await request(app.getHttpServer()).get(`/api/transactions/${txId}/risk-assessment`).set('Authorization',`Bearer ${token}`).expect(404); const noTransaction='b0000000-0000-4000-8000-000000000002'; await request(app.getHttpServer()).get(`/api/transactions/${noTransaction}/risk-assessment`).set('Authorization',`Bearer ${token}`).expect(404); const noAssessment='b0000000-0000-4000-8000-000000000003'; data.push({id:noAssessment,userId:'user-1'}); await request(app.getHttpServer()).get(`/api/transactions/${noAssessment}/risk-assessment`).set('Authorization',`Bearer ${token}`).expect(404);});
  it.each([UserRole.ADMIN,UserRole.ANALYST])('%s can retrieve assessments across users per service policy',async(role)=>{seedAssessment('other-user'); const adminToken=await jwtService.signAsync({sub:`${role}-id`,role}); const res=await request(app.getHttpServer()).get(`/api/transactions/${txId}/risk-assessment`).set('Authorization',`Bearer ${adminToken}`).expect(200); expect(res.body.transactionId).toBe(txId);});

  it('generates one HIGH REVIEW alert and a CRITICAL BLOCK alert through authenticated transaction requests',async()=>{
    fraudRules.push({id:'r1',name:'HIGH_TRANSACTION_AMOUNT',ruleType:'AMOUNT_THRESHOLD',threshold:20,scoreWeight:60,isActive:true,description:null});
    const review=await request(app.getHttpServer()).post('/api/transactions').set('Authorization',`Bearer ${token}`).set('Idempotency-Key','review-key').send(body).expect(201);
    expect(review.body.status).toBe(TransactionStatus.FLAGGED);
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({transactionId:review.body.id,userId:'user-1',severity:'HIGH'});
    expect(alerts[0].description).toContain('risk score 60');
    expect(auditRows[0]).toMatchObject({action:'FRAUD_ALERT_CREATED',entityType:'FraudAlert',entityId:alerts[0].id,metadata:{riskScore:60,decision:'REVIEW'}});
    await request(app.getHttpServer()).post('/api/transactions').set('Authorization',`Bearer ${token}`).set('Idempotency-Key','review-key').send(body).expect(201);
    expect(alerts).toHaveLength(1);
    fraudRules[0].scoreWeight=80;
    const blocked=await request(app.getHttpServer()).post('/api/transactions').set('Authorization',`Bearer ${token}`).set('Idempotency-Key','block-key').send(body).expect(201);
    expect(blocked.body.status).toBe(TransactionStatus.DECLINED);
    expect(alerts).toHaveLength(2);
    expect(alerts[1]).toMatchObject({transactionId:blocked.body.id,severity:'CRITICAL'});
  });
});
