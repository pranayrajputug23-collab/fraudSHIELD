import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard';

describe('RolesGuard', () => {
  const reflector = { getAllAndOverride: jest.fn() } as unknown as Reflector;
  const guard = new RolesGuard(reflector);
  const context = (role?: string) => ({ getHandler: () => ({}), getClass: () => ({}), switchToHttp: () => ({ getRequest: () => ({ user: role ? { role } : undefined }) }) }) as unknown as ExecutionContext;
  it('allows a matching role', () => { (reflector.getAllAndOverride as jest.Mock).mockReturnValue(['ADMIN']); expect(guard.canActivate(context('ADMIN'))).toBe(true); });
  it('denies a non-matching role', () => { (reflector.getAllAndOverride as jest.Mock).mockReturnValue(['ADMIN']); expect(guard.canActivate(context('USER'))).toBe(false); });
  it('allows routes without role metadata', () => { (reflector.getAllAndOverride as jest.Mock).mockReturnValue(undefined); expect(guard.canActivate(context())).toBe(true); });
});
