import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER } from '@nestjs/core';
import { HealthModule } from './modules/health/health.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { PrismaModule } from './modules/prisma/prisma.module';
import { TransactionsModule } from './modules/transactions/transactions.module';
import { RiskEngineModule } from './modules/risk-engine/risk-engine.module';
import { FraudRulesModule } from './modules/fraud-rules/fraud-rules.module';
import { FraudAlertsModule } from './modules/fraud-alerts/fraud-alerts.module';
import { AllExceptionsFilter } from './shared/filters/all-exceptions.filter';
import { AppController } from './app.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' }),
    PrismaModule,
    HealthModule,
    AuthModule,
    UsersModule,
    TransactionsModule,
    RiskEngineModule,
    FraudRulesModule,
    FraudAlertsModule,
  ],
  controllers: [AppController],
  providers: [{ provide: APP_FILTER, useClass: AllExceptionsFilter }],
})
export class AppModule {}
