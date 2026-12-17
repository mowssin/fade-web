import { fail } from './util.mjs';
import { paymentSettings } from './config.mjs';
import mercadopago from './mercadopago.mjs';
import efi from './efi.mjs';
import paypal from './paypal.mjs';
import stripe from './stripe.mjs';
import asaas from './asaas.mjs';
import manual from './manual.mjs';

const adapters = [mercadopago, efi, paypal, stripe, asaas, manual];

function configured(adapter, cfg) {
  if (!cfg) return false;
  if (paymentSettings.allowed.length && !paymentSettings.allowed.includes(adapter.id)) return false;
  try {
    return !!adapter.enabled(cfg);
  } catch {
    return false;
  }
}

export function paymentConfig() {
  const providers = adapters.filter(adapter => configured(adapter, paymentSettings.providers[adapter.id]));
  return {
    enabled: providers.length > 0,
    currency: paymentSettings.currency,
    providers: providers.map(adapter => ({ id: adapter.id, label: adapter.label, method: adapter.method })),
  };
}

export function getAdapter(id) {
  const providerId = String(id || '').trim().toLowerCase();
  const adapter = adapters.find(item => item.id === providerId);
  if (!adapter) throw fail(400, 'Provedor de pagamento inválido.');
  const cfg = paymentSettings.providers[adapter.id];
  if (!configured(adapter, cfg)) throw fail(400, 'Provedor de pagamento indisponível.');
  return { adapter, cfg };
}

export function getWebhookAdapter(id) {
  const providerId = String(id || '').trim().toLowerCase();
  const adapter = adapters.find(item => item.id === providerId);
  if (!adapter || !adapter.webhook || !configured(adapter, paymentSettings.providers[adapter.id])) throw fail(404, 'Webhook não encontrado.');
  return { adapter, cfg: paymentSettings.providers[adapter.id] };
}

export function paymentContext(order) {
  const publicUrl = paymentSettings.publicUrl;
  const webhookBase = paymentSettings.webhookBase || publicUrl;
  return {
    currency: paymentSettings.currency,
    timeout: paymentSettings.timeoutMs,
    publicUrl,
    webhookUrl: webhookBase ? `${webhookBase}/api/payments/webhook/${order.provider}` : '',
    brandName: order.brandName,
  };
}

export { paymentSettings };
