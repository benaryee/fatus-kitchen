import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
@Injectable()
export class PayPalVerificationService {
  constructor(private readonly config: ConfigService) {}
  async verify(headers: Record<string, string | undefined>, event: unknown): Promise<void> {
    const base = this.config.getOrThrow<string>('PAYPAL_API_BASE_URL');
    const credentials = Buffer.from(
      `${this.config.getOrThrow<string>('PAYPAL_CLIENT_ID')}:${this.config.getOrThrow<string>('PAYPAL_CLIENT_SECRET')}`,
    ).toString('base64');
    const tokenResponse = await fetch(`${base}/v1/oauth2/token`, {
      method: 'POST',
      headers: { authorization: `Basic ${credentials}`, 'content-type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=client_credentials',
    });
    if (!tokenResponse.ok) throw new UnauthorizedException('PayPal verification token request failed.');
    const token = (await tokenResponse.json()) as { access_token: string };
    const response = await fetch(`${base}/v1/notifications/verify-webhook-signature`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token.access_token}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        transmission_id: headers['paypal-transmission-id'],
        transmission_time: headers['paypal-transmission-time'],
        cert_url: headers['paypal-cert-url'],
        auth_algo: headers['paypal-auth-algo'],
        transmission_sig: headers['paypal-transmission-sig'],
        webhook_id: this.config.getOrThrow<string>('PAYPAL_WEBHOOK_ID'),
        webhook_event: event,
      }),
    });
    if (!response.ok) throw new UnauthorizedException('PayPal signature verification failed.');
    const result = (await response.json()) as { verification_status: string };
    if (result.verification_status !== 'SUCCESS')
      throw new UnauthorizedException('Invalid PayPal webhook signature.');
  }
}
