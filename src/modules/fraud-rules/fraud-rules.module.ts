import { Module } from '@nestjs/common';
import { FraudRulesController } from './fraud-rules.controller';
import { FraudRulesService } from './fraud-rules.service';

@Module({ controllers: [FraudRulesController], providers: [FraudRulesService] })
export class FraudRulesModule {}
