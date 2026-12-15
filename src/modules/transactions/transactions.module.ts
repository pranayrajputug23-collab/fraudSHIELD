import { Module } from '@nestjs/common';
import { TransactionsController } from './transactions.controller';
import { TransactionsService } from './transactions.service';
import { RiskEngineModule } from '../risk-engine/risk-engine.module';

@Module({ imports: [RiskEngineModule], controllers: [TransactionsController], providers: [TransactionsService] })
export class TransactionsModule {}
