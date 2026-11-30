import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { DatabaseService } from '../config/database.service.js';

@Injectable()
export class OrderAccessTokenService {
  constructor(
    private readonly db: DatabaseService,
    private readonly config: ConfigService,
  ) {}
  issue(orderId: string, idempotencyKey: string): string {
    return createHmac('sha256', this.config.getOrThrow<string>('GUEST_ACCESS_TOKEN_SECRET'))
      .update(`order-access:${orderId}:${idempotencyKey}`)
      .digest('base64url');
  }
  hash(token: string): Buffer {
    return createHmac('sha256', this.config.getOrThrow<string>('GUEST_ACCESS_TOKEN_SECRET'))
      .update(token)
      .digest();
  }
  async assert(orderId: string, token: string | undefined): Promise<void> {
    if (!token) throw new UnauthorizedException('Order access token is required.');
    const result = await this.db.query<{ token_hash: Buffer }>(
      `SELECT token_hash FROM guest_order_access_tokens WHERE order_id=$1 AND expires_at>now() AND consumed_at IS NULL ORDER BY created_at DESC LIMIT 1`,
      [orderId],
    );
    if (!result.rowCount) throw new UnauthorizedException('Order access token is invalid or expired.');
    const actual = this.hash(token);
    const expected = result.rows[0].token_hash;
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected))
      throw new UnauthorizedException('Order access token is invalid or expired.');
  }
}
