import { Module } from '@nestjs/common';
import { FraudAlertsController } from './fraud-alerts.controller';
import { FraudAlertsService } from './fraud-alerts.service';

@Module({ controllers: [FraudAlertsController], providers: [FraudAlertsService], exports: [FraudAlertsService] })
export class FraudAlertsModule {}
