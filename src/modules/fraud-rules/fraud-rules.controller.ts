import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../../shared/auth/jwt-auth.guard';
import { Roles } from '../../shared/auth/roles.decorator';
import { RolesGuard } from '../../shared/auth/roles.guard';
import { CreateFraudRuleDto } from './dto/create-fraud-rule.dto';
import { ListFraudRulesDto } from './dto/list-fraud-rules.dto';
import { UpdateFraudRuleDto } from './dto/update-fraud-rule.dto';
import { UpdateFraudRuleStatusDto } from './dto/update-fraud-rule-status.dto';
import { FraudRulesService } from './fraud-rules.service';

@ApiTags('fraud-rules')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('fraud-rules')
export class FraudRulesController {
  constructor(private readonly fraudRules: FraudRulesService) {}

  @Get() @Roles(UserRole.ADMIN, UserRole.ANALYST) @ApiOperation({ summary: 'List fraud rules' })
  list(@Query() query: ListFraudRulesDto) { return this.fraudRules.list(query); }

  @Get(':id') @Roles(UserRole.ADMIN, UserRole.ANALYST) @ApiOperation({ summary: 'Get a fraud rule' })
  getById(@Param('id', new ParseUUIDPipe()) id: string) { return this.fraudRules.getById(id); }

  @Post() @Roles(UserRole.ADMIN) @ApiOperation({ summary: 'Create a fraud rule' })
  create(@Body() dto: CreateFraudRuleDto) { return this.fraudRules.create(dto); }

  @Patch(':id') @Roles(UserRole.ADMIN) @ApiOperation({ summary: 'Update a fraud rule' })
  update(@Param('id', new ParseUUIDPipe()) id: string, @Body() dto: UpdateFraudRuleDto) { return this.fraudRules.update(id, dto); }

  @Patch(':id/status') @Roles(UserRole.ADMIN) @ApiOperation({ summary: 'Enable or disable a fraud rule' })
  updateStatus(@Param('id', new ParseUUIDPipe()) id: string, @Body() dto: UpdateFraudRuleStatusDto) { return this.fraudRules.updateStatus(id, dto.isActive); }
}
