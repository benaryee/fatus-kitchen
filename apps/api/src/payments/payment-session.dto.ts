import { IsIn } from 'class-validator';
export class PaymentSessionDto {
  @IsIn(['STRIPE', 'PAYPAL']) provider!: 'STRIPE' | 'PAYPAL';
  @IsIn(['CARD', 'APPLE_PAY', 'GOOGLE_PAY', 'PAYPAL']) method!:
    'CARD' | 'APPLE_PAY' | 'GOOGLE_PAY' | 'PAYPAL';
}
export class ManualPaymentIntentDto {
  @IsIn(['ZELLE', 'CASH_APP']) method!: 'ZELLE' | 'CASH_APP';
}
