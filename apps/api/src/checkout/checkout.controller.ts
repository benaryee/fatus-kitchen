import { Body, Controller, Headers, Post } from '@nestjs/common';
import { CheckoutService } from './checkout.service.js';
import { CheckoutQuoteDto } from './dto/checkout.dto.js';
import { ManualPaymentService } from './manual-payment.service.js';
@Controller('api')
export class CheckoutController {
  constructor(
    private readonly checkout: CheckoutService,
    private readonly manual: ManualPaymentService,
  ) {}
  @Post('checkout/quote') quote(@Body() body: CheckoutQuoteDto) {
    return this.checkout.quote(body);
  }
  @Post('manual-payments/pending') createManual(
    @Body() body: CheckoutQuoteDto,
    @Headers('x-idempotency-key') idempotencyKey: string,
  ) {
    return this.manual.createPending(body, idempotencyKey);
  }
}
