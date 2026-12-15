import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { FraudRuleType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateFraudRuleDto } from './dto/create-fraud-rule.dto';
import { ListFraudRulesDto } from './dto/list-fraud-rules.dto';
import { UpdateFraudRuleDto } from './dto/update-fraud-rule.dto';
import { SUPPORTED_RISK_RULE_NAMES } from '../risk-engine/risk-engine.service';

const fraudRuleSelect = { id: true, name: true, ruleType: true, threshold: true, scoreWeight: true, isActive: true, description: true, createdAt: true, updatedAt: true } satisfies Prisma.FraudRuleSelect;
const supportedNames = new Set<string>(Object.values(SUPPORTED_RISK_RULE_NAMES));

@Injectable()
export class FraudRulesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListFraudRulesDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where = query.isActive === undefined ? {} : { isActive: query.isActive };
    const [data, total] = await this.prisma.$transaction([
      this.prisma.fraudRule.findMany({ where, select: fraudRuleSelect, orderBy: { name: 'asc' }, skip: (page - 1) * limit, take: limit }),
      this.prisma.fraudRule.count({ where }),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async getById(id: string) {
    const rule = await this.prisma.fraudRule.findUnique({ where: { id }, select: fraudRuleSelect });
    if (!rule) throw new NotFoundException('Fraud rule not found');
    return rule;
  }

  async create(dto: CreateFraudRuleDto) {
    this.validateRuleName(dto.name);
    try {
      return await this.prisma.fraudRule.create({ data: { name: dto.name, ruleType: dto.ruleType, threshold: new Prisma.Decimal(dto.threshold), scoreWeight: dto.scoreWeight, isActive: dto.isActive ?? true, description: dto.description ?? null }, select: fraudRuleSelect });
    } catch (error) {
      if (this.prismaCode(error) === 'P2002') throw new ConflictException('A fraud rule with this name already exists');
      throw error;
    }
  }

  async update(id: string, dto: UpdateFraudRuleDto) {
    if (Object.keys(dto).length === 0) throw new BadRequestException('At least one supported field must be provided');
    if (dto.name !== undefined) this.validateRuleName(dto.name);
    const data: Prisma.FraudRuleUpdateInput = {
      ...(dto.name === undefined ? {} : { name: dto.name }),
      ...(dto.ruleType === undefined ? {} : { ruleType: dto.ruleType as FraudRuleType }),
      ...(dto.threshold === undefined ? {} : { threshold: new Prisma.Decimal(dto.threshold) }),
      ...(dto.scoreWeight === undefined ? {} : { scoreWeight: dto.scoreWeight }),
      ...(dto.isActive === undefined ? {} : { isActive: dto.isActive }),
      ...(dto.description === undefined ? {} : { description: dto.description }),
    };
    try {
      return await this.prisma.fraudRule.update({ where: { id }, data, select: fraudRuleSelect });
    } catch (error) {
      if (this.prismaCode(error) === 'P2025') throw new NotFoundException('Fraud rule not found');
      if (this.prismaCode(error) === 'P2002') throw new ConflictException('A fraud rule with this name already exists');
      throw error;
    }
  }

  async updateStatus(id: string, isActive: boolean) {
    try {
      return await this.prisma.fraudRule.update({ where: { id }, data: { isActive }, select: fraudRuleSelect });
    } catch (error) {
      if (this.prismaCode(error) === 'P2025') throw new NotFoundException('Fraud rule not found');
      throw error;
    }
  }

  private validateRuleName(name: string): void {
    if (!supportedNames.has(name)) throw new BadRequestException('name must identify a supported risk-engine rule');
  }

  private prismaCode(error: unknown): string | undefined {
    return typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string' ? error.code : undefined;
  }
}
