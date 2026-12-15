import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../../shared/auth/jwt-auth.guard';
import { Roles } from '../../shared/auth/roles.decorator';
import { RolesGuard } from '../../shared/auth/roles.guard';
import { ListFraudAlertsDto } from './dto/list-fraud-alerts.dto';
import { UpdateFraudAlertStatusDto } from './dto/update-fraud-alert-status.dto';
import { FraudAlertsService } from './fraud-alerts.service';

type AuthRequest = Request & { user: { id: string; role: UserRole } };
@ApiTags('fraud-alerts')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.ANALYST)
@Controller('fraud-alerts')
export class FraudAlertsController {
  constructor(private readonly alerts: FraudAlertsService) {}

  @Get() @ApiOperation({ summary: 'List fraud alerts' })
  list(@Query() query: ListFraudAlertsDto) { return this.alerts.list(query); }

  @Get(':id/history') @ApiOperation({ summary: 'Get audit history for a fraud alert' })
  history(@Param('id', new ParseUUIDPipe()) id: string) { return this.alerts.history(id); }

  @Get(':id') @ApiOperation({ summary: 'Get fraud alert details' })
  getById(@Param('id', new ParseUUIDPipe()) id: string) { return this.alerts.getById(id); }

  @Patch(':id/status') @ApiOperation({ summary: 'Change fraud alert status' })
  updateStatus(@Param('id', new ParseUUIDPipe()) id: string, @Body() dto: UpdateFraudAlertStatusDto, @Req() req: AuthRequest) { return this.alerts.updateStatus(id, dto.status, req.user.id); }
}
