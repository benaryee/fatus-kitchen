import { createHmac, timingSafeEqual } from 'node:crypto';

export type FulfillmentMilestone = 'RECEIVED' | 'READY' | 'SHIPPED';

export interface FulfillmentActionClaims {
  orderId: string;
  orderNumber: string;
  milestone: FulfillmentMilestone;
  expiresAt: number;
}
function encode(value: string): string {
  return Buffer.from(value, 'utf8').toString('base64url');
}

function signature(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

export function createFulfillmentActionToken(claims: FulfillmentActionClaims, secret: string): string {
  if (secret.length < 32) throw new Error('Fulfillment action secret must be at least 32 characters.');
  const payload = encode(JSON.stringify(claims));
  return `${payload}.${signature(payload, secret)}`;
}

export function verifyFulfillmentActionToken(
  token: string,
  secret: string,
  now = Date.now(),
): FulfillmentActionClaims {
  const [payload, received, extra] = token.split('.');
  if (!payload || !received || extra) throw new Error('Fulfillment action token is malformed.');
  const expected = signature(payload, secret);
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b))
    throw new Error('Fulfillment action token signature is invalid.');
  const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as FulfillmentActionClaims;
  if (
    !claims.orderId ||
    !claims.orderNumber ||
    !['RECEIVED', 'READY', 'SHIPPED'].includes(claims.milestone)
  ) {
    throw new Error('Fulfillment action token claims are invalid.');
  }
  if (!Number.isFinite(claims.expiresAt) || claims.expiresAt < now)
    throw new Error('Fulfillment action token has expired.');
  return claims;
}
