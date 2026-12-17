import { fail, hmacHex, httpJson, parseSignatureHeader, safeEqual } from './util.mjs';

const API = 'https://api.stripe.com/v1';
const PAID_EVENTS = new Set(['checkout.session.completed', 'checkout.session.async_payment_succeeded']);
const FAILED_EVENTS = new Set(['checkout.session.async_payment_failed', 'checkout.session.expired']);

function providerMessage(data) {
  const message = data?.error?.message || '';
  return typeof message === 'string' && message ? `Stripe: ${message.slice(0, 200)}` : 'Stripe recusou a solicitação.';
}

export function verifySignature({ header, rawBody, secret, toleranceSec = 300 }) {
  if (!header || !secret) return false;
  const parts = parseSignatureHeader(header);
  const timestamp = Number(parts.t);
  if (!Number.isFinite(timestamp) || Math.abs(Date.now() / 1000 - timestamp) > toleranceSec) return false;
  return safeEqual(hmacHex(secret, `${parts.t}.${rawBody}`), parts.v1 || '');
}

function parseSession(session) {
  if (!session || typeof session !== 'object') return { status: 'pending' };
  const rawAmount = session.amount_total != null ? Number(session.amount_total) : null;
  return {
    status: session.payment_status === 'paid' ? 'paid' : session.status === 'expired' ? 'failed' : 'pending',
    amountCents: Number.isFinite(rawAmount) ? rawAmount : null,
    orderId: typeof session.client_reference_id === 'string' && session.client_reference_id
      ? session.client_reference_id
      : typeof session.metadata?.orderId === 'string' ? session.metadata.orderId : undefined,
    providerPaymentId: typeof session.payment_intent === 'string' ? session.payment_intent : String(session.id || ''),
  };
}

async function create(order, cfg, ctx) {
  if (!cfg.secretKey) throw fail(503, 'Stripe não configurado.');
  if (!/^https?:\/\//.test(ctx.publicUrl || '')) throw fail(503, 'Configure FADE_PUBLIC_URL para usar o Stripe.');
  const form = new URLSearchParams();
  form.set('mode', 'payment');
  form.set('success_url', `${ctx.publicUrl}/checkout?order=${order.id}&status=success`);
  form.set('cancel_url', `${ctx.publicUrl}/checkout?order=${order.id}&status=cancel`);
  form.set('customer_email', order.customer.email);
  form.set('client_reference_id', order.id);
  form.set('metadata[orderId]', order.id);
  order.items.forEach((item, index) => {
    form.set(`line_items[${index}][quantity]`, '1');
    form.set(`line_items[${index}][price_data][currency]`, order.currency.toLowerCase());
    form.set(`line_items[${index}][price_data][unit_amount]`, String(item.priceCents));
    form.set(`line_items[${index}][price_data][product_data][name]`, item.name);
  });
  const r = await httpJson(`${API}/checkout/sessions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${cfg.secretKey}`, 'Idempotency-Key': order.id },
    body: form.toString(),
    form: true,
    timeout: ctx.timeout,
  });
  if (!r.ok || !r.data?.id || !r.data?.url) throw fail(502, providerMessage(r.data));
  return { payment: { type: 'redirect', url: r.data.url }, ref: { sessionId: String(r.data.id) } };
}

async function confirm(order, cfg, ctx) {
  const id = order.providerRef?.sessionId;
  if (!id || !cfg.secretKey) return { status: 'pending' };
  const r = await httpJson(`${API}/checkout/sessions/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${cfg.secretKey}` }, timeout: ctx.timeout });
  if (!r.ok) return { status: 'pending' };
  const parsed = parseSession(r.data);
  return parsed.orderId === order.id ? parsed : { status: 'pending' };
}

async function webhook({ headers, rawBody, cfg }) {
  if (!cfg.webhookSecret) throw fail(503, 'Webhook do Stripe não configurado.');
  if (!verifySignature({ header: headers['stripe-signature'], rawBody, secret: cfg.webhookSecret })) throw fail(401, 'Assinatura inválida.');
  let event;
  try { event = rawBody ? JSON.parse(rawBody) : null; } catch { throw fail(400, 'Dados inválidos.'); }
  if (!event || typeof event.type !== 'string') return [];
  if (!PAID_EVENTS.has(event.type) && !FAILED_EVENTS.has(event.type)) return [];
  const session = event.data?.object;
  const orderId = session?.client_reference_id || session?.metadata?.orderId;
  if (typeof orderId !== 'string' || !orderId) return [];
  const rawAmount = session.amount_total != null ? Number(session.amount_total) : null;
  const amountCents = Number.isFinite(rawAmount) ? rawAmount : null;
  const base = { eventId: `stripe-${event.id}`, orderId, amountCents };
  if (PAID_EVENTS.has(event.type)) {
    if (event.type === 'checkout.session.completed' && session.payment_status !== 'paid') return [];
    return [{ ...base, status: 'paid', providerPaymentId: typeof session.payment_intent === 'string' ? session.payment_intent : session.id }];
  }
  return [{ ...base, status: 'failed' }];
}

export default {
  id: 'stripe',
  label: 'Stripe',
  method: 'redirect',
  enabled: cfg => !!cfg.secretKey,
  create,
  confirm,
  webhook,
};
