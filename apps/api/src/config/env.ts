export interface AppEnv {
  NODE_ENV: string;
  APP_ENVIRONMENT: 'development' | 'preview' | 'production';
  PAYMENT_MODE: 'sandbox' | 'live';
  PORT: number;
  DATABASE_URL: string;
  REDIS_URL: string;
  ALLOWED_ORIGINS: string;
  PUBLIC_BASE_URL: string;
  COOKIE_DOMAIN: string;
  PREVIEW_DEMO_PAYMENT_ENABLED: boolean;
  PREVIEW_ACCESS_ENABLED: boolean;
  PRINT_DISPATCH_ENABLED: false;
  STRIPE_ENABLED: boolean;
  PAYPAL_ENABLED: boolean;
  TAX_QUOTE_API_URL?: string;
  TAX_QUOTE_API_KEY?: string;
  ALLOW_STAGING_TAX_ESTIMATES: boolean;
  STAGING_TAX_RATE_BPS: number;
  POTATO_GREENS_AVAILABLE: boolean;
  HOLIDAY_BLACKOUT_DATES: string[];
  ZELLE_PHONE: string;
  ZELLE_EMAIL: string;
  CASH_APP_TAG: string;
  ORDER_NOTIFICATION_EMAIL: string;
  FULFILLMENT_ACTION_SECRET: string;
  INBOUND_MAIL_WEBHOOK_SECRET?: string;
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  PAYPAL_CLIENT_ID?: string;
  PAYPAL_CLIENT_SECRET?: string;
  PAYPAL_WEBHOOK_ID?: string;
  PAYPAL_API_BASE_URL: string;
  STAFF_API_KEY: string;
  CUSTOMER_JWT_SECRET: string;
  GUEST_ACCESS_TOKEN_SECRET: string;
  EMAIL_VERIFICATION_DELIVERY_URL?: string;
  EMAIL_VERIFICATION_API_KEY?: string;
}
function required(env: Record<string, unknown>, key: string): string {
  const value = String(env[key] ?? '').trim();
  if (!value) throw new Error(`${key} is required`);
  return value;
}
function bool(value: unknown, defaultValue = false): boolean {
  return value === undefined ? defaultValue : String(value).toLowerCase() === 'true';
}
function configured(env: Record<string, unknown>, key: string, nodeEnv: string): string {
  const value = String(env[key] ?? '').trim();
  if (nodeEnv === 'production' && (!value || value.includes('<replace-')))
    throw new Error(`${key} must be configured in production.`);
  return value;
}
export function validateEnv(env: Record<string, unknown>): AppEnv {
  const nodeEnv = String(env.NODE_ENV ?? 'development');
  const appEnvironment = String(env.APP_ENVIRONMENT ?? 'development') as AppEnv['APP_ENVIRONMENT'];
  const paymentMode = String(env.PAYMENT_MODE ?? 'sandbox') as AppEnv['PAYMENT_MODE'];
  const previewDemo = bool(env.PREVIEW_DEMO_PAYMENT_ENABLED, false);
  const printDispatch = bool(env.PRINT_DISPATCH_ENABLED, false);
  const stripeEnabled = bool(env.STRIPE_ENABLED, false);
  const paypalEnabled = bool(env.PAYPAL_ENABLED, false);
  const stripeKey = String(env.STRIPE_SECRET_KEY ?? '').trim() || undefined;
  const stripeWebhook = String(env.STRIPE_WEBHOOK_SECRET ?? '').trim() || undefined;
  const paypalClient = String(env.PAYPAL_CLIENT_ID ?? '').trim() || undefined;
  const paypalSecret = String(env.PAYPAL_CLIENT_SECRET ?? '').trim() || undefined;
  const paypalWebhook = String(env.PAYPAL_WEBHOOK_ID ?? '').trim() || undefined;
  const allowStaging = bool(env.ALLOW_STAGING_TAX_ESTIMATES, appEnvironment !== 'production');
  const taxUrl = String(env.TAX_QUOTE_API_URL ?? '').trim() || undefined;
  const taxKey = String(env.TAX_QUOTE_API_KEY ?? '').trim() || undefined;
  const emailDelivery = String(env.EMAIL_VERIFICATION_DELIVERY_URL ?? '').trim() || undefined;
  const emailApiKey = String(env.EMAIL_VERIFICATION_API_KEY ?? '').trim() || undefined;
  const guestSecret = configured(env, 'GUEST_ACCESS_TOKEN_SECRET', nodeEnv);
  const fulfillmentSecret = String(env.FULFILLMENT_ACTION_SECRET ?? guestSecret).trim();
  const inboundSecret = String(env.INBOUND_MAIL_WEBHOOK_SECRET ?? '').trim() || undefined;
  if (!['development', 'preview', 'production'].includes(appEnvironment))
    throw new Error('APP_ENVIRONMENT must be development, preview, or production.');
  if (!['sandbox', 'live'].includes(paymentMode)) throw new Error('PAYMENT_MODE must be sandbox or live.');
  if (appEnvironment === 'production' && paymentMode !== 'live')
    throw new Error('Production requires PAYMENT_MODE=live.');
  if (appEnvironment === 'production' && previewDemo)
    throw new Error('Synthetic preview payments are forbidden in production.');
  if (appEnvironment === 'preview' && paymentMode !== 'sandbox')
    throw new Error('Preview requires PAYMENT_MODE=sandbox.');
  if (printDispatch)
    throw new Error('Physical printing is retired; PRINT_DISPATCH_ENABLED must remain false.');
  if (stripeEnabled && (!stripeKey || !stripeWebhook))
    throw new Error('Stripe keys are required only when STRIPE_ENABLED=true.');
  if (paypalEnabled && (!paypalClient || !paypalSecret || !paypalWebhook))
    throw new Error('PayPal credentials are required only when PAYPAL_ENABLED=true.');
  if (appEnvironment === 'production' && !taxUrl)
    throw new Error('TAX_QUOTE_API_URL is required in production; staging tax estimates are forbidden.');
  if (appEnvironment === 'production' && (!emailDelivery || !emailApiKey))
    throw new Error(
      'Production customer registration requires EMAIL_VERIFICATION_DELIVERY_URL and EMAIL_VERIFICATION_API_KEY.',
    );
  if (fulfillmentSecret.length < 32)
    throw new Error('FULFILLMENT_ACTION_SECRET must contain at least 32 characters.');
  if (appEnvironment === 'production' && !inboundSecret)
    throw new Error(
      'INBOUND_MAIL_WEBHOOK_SECRET is required in production for authenticated owner reply commands.',
    );
  return {
    NODE_ENV: nodeEnv,
    APP_ENVIRONMENT: appEnvironment,
    PAYMENT_MODE: paymentMode,
    PORT: Number(env.PORT ?? 4000),
    DATABASE_URL: required(env, 'DATABASE_URL'),
    REDIS_URL: required(env, 'REDIS_URL'),
    ALLOWED_ORIGINS: required(env, 'ALLOWED_ORIGINS'),
    PUBLIC_BASE_URL: required(env, 'PUBLIC_BASE_URL'),
    COOKIE_DOMAIN: required(env, 'COOKIE_DOMAIN'),
    PREVIEW_DEMO_PAYMENT_ENABLED: previewDemo,
    PREVIEW_ACCESS_ENABLED: bool(env.PREVIEW_ACCESS_ENABLED, appEnvironment === 'preview'),
    PRINT_DISPATCH_ENABLED: false,
    STRIPE_ENABLED: stripeEnabled,
    PAYPAL_ENABLED: paypalEnabled,
    TAX_QUOTE_API_URL: taxUrl,
    TAX_QUOTE_API_KEY: taxKey,
    ALLOW_STAGING_TAX_ESTIMATES: allowStaging && appEnvironment !== 'production',
    STAGING_TAX_RATE_BPS: Number(env.STAGING_TAX_RATE_BPS ?? 825),
    POTATO_GREENS_AVAILABLE: bool(env.POTATO_GREENS_AVAILABLE, false),
    HOLIDAY_BLACKOUT_DATES: String(env.HOLIDAY_BLACKOUT_DATES ?? '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean),
    ZELLE_PHONE: String(env.ZELLE_PHONE ?? '+1 (346) 625-7988'),
    ZELLE_EMAIL: String(env.ZELLE_EMAIL ?? 'fatuskitchen1@gmail.com'),
    CASH_APP_TAG: String(env.CASH_APP_TAG ?? '$fatuskitchen'),
    ORDER_NOTIFICATION_EMAIL: String(env.ORDER_NOTIFICATION_EMAIL ?? 'fatuskitchen1@gmail.com'),
    FULFILLMENT_ACTION_SECRET: fulfillmentSecret,
    INBOUND_MAIL_WEBHOOK_SECRET: inboundSecret,
    STRIPE_SECRET_KEY: stripeKey,
    STRIPE_WEBHOOK_SECRET: stripeWebhook,
    PAYPAL_CLIENT_ID: paypalClient,
    PAYPAL_CLIENT_SECRET: paypalSecret,
    PAYPAL_WEBHOOK_ID: paypalWebhook,
    PAYPAL_API_BASE_URL: String(env.PAYPAL_API_BASE_URL ?? 'https://api-m.sandbox.paypal.com'),
    STAFF_API_KEY: configured(env, 'STAFF_API_KEY', nodeEnv),
    CUSTOMER_JWT_SECRET: configured(env, 'CUSTOMER_JWT_SECRET', nodeEnv),
    GUEST_ACCESS_TOKEN_SECRET: guestSecret,
    EMAIL_VERIFICATION_DELIVERY_URL: emailDelivery,
    EMAIL_VERIFICATION_API_KEY: emailApiKey,
  };
}
