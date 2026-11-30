import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { jwtVerify } from 'jose';
@Injectable()
export class CustomerAuthGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}
  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest();
    const authorization = String(request.headers.authorization ?? '');
    if (!authorization.startsWith('Bearer ')) throw new UnauthorizedException();
    try {
      const { payload } = await jwtVerify(
        authorization.slice(7),
        new TextEncoder().encode(this.config.getOrThrow<string>('CUSTOMER_JWT_SECRET')),
        { algorithms: ['HS256'], issuer: 'fatu-kitchen', audience: 'storefront' },
      );
      if (typeof payload.sub !== 'string') throw new Error('missing subject');
      request.customerId = payload.sub;
      return true;
    } catch {
      throw new UnauthorizedException('Invalid or expired customer session.');
    }
  }
}
