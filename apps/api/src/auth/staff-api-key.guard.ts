import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'node:crypto';
@Injectable()
export class StaffApiKeyGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}
  canActivate(context: ExecutionContext) {
    const received = String(context.switchToHttp().getRequest().headers['x-staff-api-key'] ?? '');
    const expected = this.config.getOrThrow<string>('STAFF_API_KEY');
    const a = Buffer.from(received);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b))
      throw new UnauthorizedException('Valid staff credentials are required.');
    return true;
  }
}
