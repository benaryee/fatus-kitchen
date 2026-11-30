import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { DestinationAddress } from '@fatu/domain';
import Stripe from 'stripe';

export interface TaxQuote {
  quoteId: string;
  taxCents: number;
  source: 'STRIPE_TAX' | 'STAGING_ESTIMATE';
}

@Injectable()
export class TaxQuoteService {
  private readonly stripe?: Stripe;
  constructor(private readonly config: ConfigService) {
    const key = config.get<string>('STRIPE_TAX_API_KEY');
    if (key) this.stripe = new Stripe(key);
  }

  // Product and shipping tax codes are not sent: Stripe applies the defaults configured in
  // the dashboard's Tax Settings, so the owner (with their accountant) controls the category
  // and where tax is collected (Tax registrations) without a code change.
  async quote(
    address: DestinationAddress,
    taxableAmountCents: number,
    shippingCents: number,
  ): Promise<TaxQuote> {
    if (this.stripe) {
      let calculation: Stripe.Tax.Calculation;
      try {
        calculation = await this.stripe.tax.calculations.create({
          currency: 'usd',
          line_items: [{ amount: taxableAmountCents, reference: 'merchandise', tax_behavior: 'exclusive' }],
          shipping_cost: { amount: shippingCents, tax_behavior: 'exclusive' },
          customer_details: {
            address_source: 'shipping',
            address: {
              line1: address.line1,
              line2: address.line2 || undefined,
              city: address.city,
              state: address.state,
              postal_code: address.postalCode,
              country: 'US',
            },
          },
        });
      } catch (error) {
        if (
          error instanceof Stripe.errors.StripeInvalidRequestError &&
          error.code === 'customer_tax_location_invalid'
        )
          throw new BadRequestException(
            'We could not verify this shipping address for sales tax. Check the street, city, state, and ZIP code.',
          );
        throw new ServiceUnavailableException(
          'Destination tax service is unavailable. Your cart is preserved.',
        );
      }
      if (!Number.isInteger(calculation.tax_amount_exclusive) || calculation.tax_amount_exclusive < 0)
        throw new ServiceUnavailableException('Destination tax service returned an invalid quote.');
      return {
        quoteId: calculation.id ?? `STRIPE-UNSTORED-${Date.now()}`,
        taxCents: calculation.tax_amount_exclusive,
        source: 'STRIPE_TAX',
      };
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
