import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { DestinationAddress } from '@fatu/domain';
export interface TaxQuote {
  quoteId: string;
  taxCents: number;
  source: 'LIVE_PROVIDER' | 'STAGING_ESTIMATE';
}
@Injectable()
export class TaxQuoteService {
  constructor(private readonly config: ConfigService) {}
  async quote(address: DestinationAddress, taxableAmountCents: number): Promise<TaxQuote> {
    const url = this.config.get<string>('TAX_QUOTE_API_URL');
    if (url) {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${this.config.get<string>('TAX_QUOTE_API_KEY') ?? ''}`,
        },
        body: JSON.stringify({ destinationAddress: address, taxableAmountCents, currency: 'USD' }),
      });
      if (!response.ok)
        throw new ServiceUnavailableException(
          'Destination tax service is unavailable. Your cart is preserved.',
        );
      const data = (await response.json()) as { quoteId: string; taxCents: number };
      if (!data.quoteId || !Number.isInteger(data.taxCents) || data.taxCents < 0)
        throw new ServiceUnavailableException('Destination tax service returned an invalid quote.');
      return { ...data, source: 'LIVE_PROVIDER' };
    }
    if (this.config.get<boolean>('ALLOW_STAGING_TAX_ESTIMATES')) {
      const bps = this.config.get<number>('STAGING_TAX_RATE_BPS') ?? 825;
      return {
        quoteId: `STAGING-${Date.now()}`,
        taxCents: Math.round((taxableAmountCents * bps) / 10_000),
        source: 'STAGING_ESTIMATE',
      };
    }
    throw new ServiceUnavailableException(
      'Live destination tax calculation is not configured. Your cart is preserved.',
    );
  }
}
