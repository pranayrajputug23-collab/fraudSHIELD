import { Controller, Get } from '@nestjs/common';

@Controller()
export class AppController {
  @Get()
  getInfo() {
    return {
      name: 'FraudShield API',
      description: 'Transaction fraud detection and risk management backend',
      status: 'running',
      documentation: '/api/docs',
      health: '/api/health',
    };
  }
}
