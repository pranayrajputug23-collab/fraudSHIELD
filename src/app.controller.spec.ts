import { AppController } from './app.controller';

describe('AppController', () => {
  it('returns API information', () => {
    expect(new AppController().getInfo()).toEqual({
      name: 'FraudShield API',
      description: 'Transaction fraud detection and risk management backend',
      status: 'running',
      documentation: '/api/docs',
      health: '/api/health',
    });
  });
});
