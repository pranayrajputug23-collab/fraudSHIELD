import { Body, Controller, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}
  @Post('register') @ApiOperation({ summary: 'Register a USER account' }) register(@Body() dto: RegisterDto) { return this.auth.register(dto); }
  @Post('login') @ApiOperation({ summary: 'Sign in and receive a JWT access token' }) login(@Body() dto: LoginDto) { return this.auth.login(dto); }
}
