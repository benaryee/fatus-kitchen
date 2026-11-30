import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  TUESDAY_UPS_FLAT_RATE_CENTS,
  calculateQuote,
  merchandiseTotalCents,
  minimumRuleError,
  nextTuesdayDispatch,
  validateCart,
  validateDestination,
  type CartLineInput,
  type RuleError,
} from '@fatu/domain';
import { CatalogService } from '../catalog/catalog.service.js';
import type { CheckoutQuoteDto } from './dto/checkout.dto.js';
import { TaxQuoteService } from './tax-quote.service.js';
@Injectable()
export class CheckoutService {
  constructor(
    private readonly tax: TaxQuoteService,
    private readonly config: ConfigService,
    private readonly catalog: CatalogService,
  ) {}
  async quote(dto: CheckoutQuoteDto) {
    const lines = dto.lines as CartLineInput[];
    const errors: RuleError[] = [
      ...validateCart(lines, await this.catalog.potatoGreensAvailable()),
      ...validateDestination(dto.address),
    ];
    const allergy = dto.customerPreferences.allergyInput.trim();
    if (!allergy)
      errors.push({
        code: 'ALLERGY_INPUT_REQUIRED',
        field: 'allergyInput',
        message: 'Enter allergy information or type NONE.',
      });
    if (errors.length) return { ok: false, errors };
    // There are no discount codes yet. A future discount must be resolved here on the server
    // (for example from a validated code), never accepted as an amount from the client.
    const discountCents = 0;
    const merchandise = merchandiseTotalCents(lines);
    const merchandiseAfterDiscounts = Math.max(0, merchandise - discountCents);
    const taxQuote = await this.tax.quote(
      dto.address,
      merchandiseAfterDiscounts,
      TUESDAY_UPS_FLAT_RATE_CENTS,
    );
    const quote = calculateQuote(lines, discountCents, taxQuote.taxCents, dto.tipCents);
    errors.push(...minimumRuleError(quote));
    const dispatch = nextTuesdayDispatch(
      new Date(),
      this.config.get<string[]>('HOLIDAY_BLACKOUT_DATES') ?? [],
    );
    return {
      ok: errors.length === 0,
      errors,
      quote,
      taxQuote,
      dispatch,
      customerPreferences: {
        allergyInput: allergy,
        specialInstructions: dto.customerPreferences.specialInstructions?.trim() || null,
        shippingNotes: dto.customerPreferences.shippingNotes?.trim() || null,
        holidayRequest: dto.customerPreferences.holidayRequest?.trim() || null,
      },
    };
  }
}
