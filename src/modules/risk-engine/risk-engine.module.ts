import { Module } from '@nestjs/common';
import { RiskEngineService } from './risk-engine.service';
import { FraudAlertsModule } from '../fraud-alerts/fraud-alerts.module';

@Module({ imports: [FraudAlertsModule], providers: [RiskEngineService], exports: [RiskEngineService] })
export class RiskEngineModule {}
