import brand from '../brand.mjs';
import { fail, httpJson } from './util.mjs';

let tokenCache = null;
const baseUrl = cfg => cfg.sandbox ? 'https://api-m.sandbox.paypal.com' : 'https://api-m.paypal.com';

async function accessToken(cfg, timeout) {
  if (!cfg.clientId || !cfg.clientSecret) throw fail(503, 'PayPal não configurado.');
  const cacheKey = `${cfg.clientId}|${cfg.clientSecret}|${cfg.sandbox}`;
  if (tokenCache && tokenCache.key === cacheKey && tokenCache.expires > Date.now() + 60000) return tokenCache.token;
  const basic = Buffer.from(`${cfg.clientId}:${cfg.clientSecret}`).toString('base64');
  const r = await httpJson(`${baseUrl(cfg)}/v1/oauth2/token`, {
    method: 'POST',
    headers: { Authorization: `Basic ${basic}` },
    body: 'grant_type=client_credentials',
    form: true,
    timeout,
  });
  if (!r.ok || !r.data?.access_token) throw fail(502, 'Não foi possível autenticar no PayPal.');
  tokenCache = { key: cacheKey, token: r.data.access_token, expires: Date.now() + Number(r.data.expires_in || 32400) * 1000 };
  return tokenCache.token;
}

function providerMessage(data) {
  const message = data?.details?.[0]?.description || data?.message || '';
  return typeof message === 'string' && message ? `PayPal: ${message.slice(0, 200)}` : 'PayPal recusou a solicitação.';
}

function parseOrder(data) {
  if (!data || !data.id) return { status: 'pending' };
  const unit = Array.isArray(data.purchase_units) ? data.purchase_units[0] : null;
  const captures = (data.purchase_units || []).flatMap(item => item?.payments?.captures || []);
  const capture = captures.find(item => item?.status === 'COMPLETED') || captures[0];
  const rawAmount = capture?.amount?.value ?? unit?.amount?.value;
  const amountCents = rawAmount != null ? Math.round(Number(rawAmount) * 100) : null;
  const status = data.status === 'COMPLETED' || capture?.status === 'COMPLETED'
    ? 'paid'
    : data.status === 'VOIDED' || ['DECLINED', 'FAILED'].includes(capture?.status)
      ? 'failed'
      : 'pending';
  return {
    status,
    amountCents: Number.isFinite(amountCents) ? amountCents : null,
    orderId: typeof unit?.custom_id === 'string' ? unit.custom_id : undefined,
    providerPaymentId: capture?.id ? String(capture.id) : String(data.id),
  };
}

async function create(order, cfg, ctx) {
  if (!/^https?:\/\//.test(ctx.publicUrl || '')) throw fail(503, 'Configure FADE_PUBLIC_URL para usar o PayPal.');
  const token = await accessToken(cfg, ctx.timeout);
  const r = await httpJson(`${baseUrl(cfg)}/v2/checkout/orders`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'PayPal-Request-Id': order.id },
    body: {
      intent: 'CAPTURE',
      purchase_units: [{
        reference_id: order.id,
        custom_id: order.id,
        description: order.description.slice(0, 127),
        amount: { currency_code: order.currency, value: (order.amountCents / 100).toFixed(2) },
      }],
      application_context: {
        brand_name: (order.brandName || brand.name).slice(0, 127),
        locale: 'pt-BR',
        shipping_preference: 'NO_SHIPPING',
        user_action: 'PAY_NOW',
        return_url: `${ctx.publicUrl}/checkout?order=${order.id}&status=success`,
        cancel_url: `${ctx.publicUrl}/checkout?order=${order.id}&status=cancel`,
      },
    },
    timeout: ctx.timeout,
  });
  if (!r.ok || !r.data?.id) throw fail(502, providerMessage(r.data));
  const link = (r.data.links || []).find(item => item?.rel === 'approve' || item?.rel === 'payer-action')?.href;
  if (typeof link !== 'string' || !link) throw fail(502, 'PayPal não retornou o link de aprovação.');
  return { payment: { type: 'redirect', url: link }, ref: { orderId: String(r.data.id) } };
}

async function confirm(order, cfg, ctx) {
  const id = order.providerRef?.orderId;
  if (!id) return { status: 'pending' };
  const token = await accessToken(cfg, ctx.timeout);
  const headers = { Authorization: `Bearer ${token}` };
  const current = await httpJson(`${baseUrl(cfg)}/v2/checkout/orders/${encodeURIComponent(id)}`, { headers, timeout: ctx.timeout });
  if (!current.ok) return { status: 'pending' };
  const parsed = parseOrder(current.data);
  if (parsed.orderId !== order.id) return { status: 'pending' };
  if (parsed.status !== 'pending' || !['APPROVED', 'SAVED'].includes(current.data?.status)) return parsed;
  const captured = await httpJson(`${baseUrl(cfg)}/v2/checkout/orders/${encodeURIComponent(id)}/capture`, {
    method: 'POST',
    headers: { ...headers, 'PayPal-Request-Id': `capture-${order.id}` },
    body: {},
    timeout: ctx.timeout,
  });
  if (!captured.ok) return { status: 'pending' };
  const done = parseOrder(captured.data);
  return done.orderId === order.id ? done : { status: 'pending' };
}

async function webhook({ headers, rawBody, cfg, ctx }) {
  if (!cfg.webhookId) throw fail(503, 'Webhook do PayPal não configurado.');
  let event;
  try { event = rawBody ? JSON.parse(rawBody) : null; } catch { throw fail(400, 'Dados inválidos.'); }
  if (!event || typeof event.event_type !== 'string') return [];
  const token = await accessToken(cfg, ctx.timeout);
  const verify = await httpJson(`${baseUrl(cfg)}/v1/notifications/verify-webhook-signature`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: {
      auth_algo: headers['paypal-auth-algo'],
      cert_url: headers['paypal-cert-url'],
      transmission_id: headers['paypal-transmission-id'],
      transmission_sig: headers['paypal-transmission-sig'],
      transmission_time: headers['paypal-transmission-time'],
      webhook_id: cfg.webhookId,
      webhook_event: event,
    },
    timeout: ctx.timeout,
  });
  if (!verify.ok || verify.data?.verification_status !== 'SUCCESS') throw fail(401, 'Assinatura inválida.');
  if (!['PAYMENT.CAPTURE.COMPLETED', 'CHECKOUT.ORDER.COMPLETED'].includes(event.event_type)) return [];
  const paypalOrderId = event.event_type === 'PAYMENT.CAPTURE.COMPLETED'
    ? event.resource?.supplementary_data?.related_ids?.order_id
    : event.resource?.id;
  if (!paypalOrderId) return [];
  const r = await httpJson(`${baseUrl(cfg)}/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}`, { headers: { Authorization: `Bearer ${token}` }, timeout: ctx.timeout });
  if (!r.ok) return [];
  const parsed = parseOrder(r.data);
  if (parsed.status !== 'paid' || !parsed.orderId) return [];
  return [{
    eventId: `paypal-${event.id || paypalOrderId}`,
    orderId: parsed.orderId,
    providerPaymentId: parsed.providerPaymentId,
    status: 'paid',
    amountCents: parsed.amountCents,
  }];
}

export default {
  id: 'paypal',
  label: 'PayPal',
  method: 'redirect',
  enabled: cfg => !!(cfg.clientId && cfg.clientSecret),
  create,
  confirm,
  webhook,
};
