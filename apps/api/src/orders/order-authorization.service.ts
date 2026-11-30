import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { jwtVerify } from 'jose';
import { DatabaseService } from '../config/database.service.js';
import { OrderAccessTokenService } from './order-access-token.service.js';
@Injectable()
export class OrderAuthorizationService {
  constructor(
    private readonly db: DatabaseService,
    private readonly config: ConfigService,
    private readonly guestTokens: OrderAccessTokenService,
  ) {}
  async assert(orderId: string, guestToken?: string, authorization?: string) {
    if (guestToken) {
      await this.guestTokens.assert(orderId, guestToken);
      return;
    }
    if (!authorization?.startsWith('Bearer '))
      throw new UnauthorizedException('Guest order token or customer session is required.');
    try {
      const { payload } = await jwtVerify(
        authorization.slice(7),
        new TextEncoder().encode(this.config.getOrThrow<string>('CUSTOMER_JWT_SECRET')),
        { algorithms: ['HS256'], issuer: 'fatu-kitchen', audience: 'storefront' },
      );
      if (typeof payload.sub !== 'string') throw new Error('missing subject');
      const owned = await this.db.query(`SELECT 1 FROM orders WHERE id=$1 AND customer_id=$2`, [
        orderId,
        payload.sub,
      ]);
      if (!owned.rowCount) throw new Error('not owner');
    } catch {
      throw new UnauthorizedException('Customer session does not authorize this order.');
    }
  }
}
