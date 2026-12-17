import { config } from '../config.mjs';

const flag = value => value === '1' || value === 'true';
const list = value => String(value || '').split(',').map(item => item.trim().toLowerCase()).filter(Boolean);
const base = value => String(value || '').trim().replace(/\/+$/, '');

export const paymentSettings = {
  currency: (config.PAYMENT_CURRENCY || 'BRL').toUpperCase(),
  allowed: list(config.PAYMENT_PROVIDERS),
  publicUrl: base(config.FADE_PUBLIC_URL),
  webhookBase: base(config.PAYMENT_WEBHOOK_URL || config.FADE_PUBLIC_URL),
  timeoutMs: Number(config.PAYMENT_TIMEOUT_MS || 12000),
  providers: {
    mercadopago: {
      accessToken: config.MERCADOPAGO_ACCESS_TOKEN || '',
      webhookSecret: config.MERCADOPAGO_WEBHOOK_SECRET || '',
      method: (config.MERCADOPAGO_METHOD || 'checkout').toLowerCase(),
      sandbox: flag(config.MERCADOPAGO_SANDBOX),
    },
    efi: {
      clientId: config.EFI_CLIENT_ID || '',
      clientSecret: config.EFI_CLIENT_SECRET || '',
      pixKey: config.EFI_PIX_KEY || '',
      certPath: config.EFI_CERT_PATH || '',
      keyPath: config.EFI_KEY_PATH || '',
      sandbox: flag(config.EFI_SANDBOX),
    },
    paypal: {
      clientId: config.PAYPAL_CLIENT_ID || '',
      clientSecret: config.PAYPAL_CLIENT_SECRET || '',
      webhookId: config.PAYPAL_WEBHOOK_ID || '',
      sandbox: flag(config.PAYPAL_SANDBOX),
    },
    stripe: {
      secretKey: config.STRIPE_SECRET_KEY || '',
      webhookSecret: config.STRIPE_WEBHOOK_SECRET || '',
    },
    asaas: {
      apiKey: config.ASAAS_API_KEY || '',
      webhookToken: config.ASAAS_WEBHOOK_TOKEN || '',
      sandbox: flag(config.ASAAS_SANDBOX),
    },
    manual: {
      enabled: flag(config.MANUAL_PAYMENT_ENABLED),
      pixKey: config.MANUAL_PAYMENT_PIX_KEY || '',
      holder: config.MANUAL_PAYMENT_HOLDER || '',
      instructions: config.MANUAL_PAYMENT_INSTRUCTIONS || '',
    },
  },
};
