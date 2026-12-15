import { Body, Controller, Get, Headers, Param, ParseUUIDPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { JwtAuthGuard } from '../../shared/auth/jwt-auth.guard';
import { CreateTransactionDto } from './dto/create-transaction.dto';
import { ListTransactionsDto } from './dto/list-transactions.dto';
import { TransactionsService } from './transactions.service';
import { RiskEngineService } from '../risk-engine/risk-engine.service';

type AuthRequest = Request & { user: { id: string; role: import('@prisma/client').UserRole } };

@ApiTags('transactions')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard)
@Controller('transactions')
export class TransactionsController {
  constructor(private readonly transactions: TransactionsService, private readonly riskEngine: RiskEngineService) {}

  @Post() @ApiOperation({ summary: 'Create a pending transaction' }) @ApiHeader({ name: 'Idempotency-Key', required: false })
  create(@Req() req: AuthRequest, @Body() dto: CreateTransactionDto, @Headers('idempotency-key') key?: string) {
    return this.transactions.create(req.user.id, dto, key?.trim() || undefined);
  }

  @Get() @ApiOperation({ summary: 'List transactions according to the caller role and filters' })
  list(@Req() req: AuthRequest, @Query() query: ListTransactionsDto) { return this.transactions.list(req.user, query); }

  @Get(':id') @ApiOperation({ summary: 'Get a transaction visible to the caller' })
  getById(@Req() req: AuthRequest, @Param('id', new ParseUUIDPipe()) id: string) { return this.transactions.getById(id, req.user); }

  @Get(':id/risk-assessment') @ApiOperation({ summary: 'Get the risk assessment visible to the caller' })
  getRiskAssessment(@Req() req: AuthRequest, @Param('id', new ParseUUIDPipe()) id: string) { return this.riskEngine.getAssessment(id, req.user); }
}
