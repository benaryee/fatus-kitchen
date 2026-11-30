import { Body, Controller, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service.js';
import { LoginDto, RegisterDto, ResendVerificationDto, VerifyEmailDto } from './auth.dto.js';
@Controller('api/auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}
  @Post('register') @Throttle({ default: { limit: 5, ttl: 60_000 } }) register(@Body() body: RegisterDto) {
    return this.auth.register(body);
  }
  @Post('verify-email') @Throttle({ default: { limit: 10, ttl: 60_000 } }) verify(
    @Body() body: VerifyEmailDto,
  ) {
    return this.auth.verifyEmail(body.token);
  }
  @Post('resend-verification') @Throttle({ default: { limit: 3, ttl: 60_000 } }) resend(
    @Body() body: ResendVerificationDto,
  ) {
    return this.auth.resend(body.email);
  }
  @Post('login') @Throttle({ default: { limit: 5, ttl: 60_000 } }) login(@Body() body: LoginDto) {
    return this.auth.login(body);
  }
}
