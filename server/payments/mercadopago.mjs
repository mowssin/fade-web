import brand from '../brand.mjs';
import { fail, hmacHex, httpJson, parseSignatureHeader, safeEqual } from './util.mjs';

const API = 'https://api.mercadopago.com';
const PAID = new Set(['approved']);
const FAILED = new Set(['rejected', 'cancelled', 'refunded', 'charged_back']);

function providerMessage(data) {
  const message = data?.message || data?.error || '';
  return typeof message === 'string' && message ? `Mercado Pago: ${message.slice(0, 200)}` : 'Mercado Pago recusou a solicitação.';
}

function parsePayment(payment) {
  if (!payment || payment.id == null) return { status: 'pending' };
  const rawAmount = payment.transaction_amount != null ? Math.round(Number(payment.transaction_amount) * 100) : null;
  return {
    status: PAID.has(payment.status) ? 'paid' : FAILED.has(payment.status) ? 'failed' : 'pending',
    amountCents: Number.isFinite(rawAmount) ? rawAmount : null,
    providerPaymentId: String(payment.id),
    orderId: typeof payment.external_reference === 'string' ? payment.external_reference : undefined,
  };
}

export function verifySignature({ xSignature, xRequestId, dataId, secret }) {
  if (!secret || !xSignature) return false;
  const parts = parseSignatureHeader(xSignature);
  if (!parts.ts || !parts.v1) return false;
  const manifest = `id:${String(dataId ?? '')};request-id:${xRequestId || ''};ts:${parts.ts};`;
  return safeEqual(hmacHex(secret, manifest), parts.v1.toLowerCase());
}

async function create(order, cfg, ctx) {
  if (!cfg.accessToken) throw fail(503, 'Mercado Pago não configurado.');
  const headers = { Authorization: `Bearer ${cfg.accessToken}` };
  const notificationUrl = ctx.webhookUrl && ctx.webhookUrl.startsWith('https://') ? ctx.webhookUrl : undefined;
  if (cfg.method === 'pix') {
    const r = await httpJson(`${API}/v1/payments`, {
      method: 'POST',
      headers: { ...headers, 'X-Idempotency-Key': order.id },
      body: {
        transaction_amount: order.amountCents / 100,
        description: order.description,
        payment_method_id: 'pix',
        external_reference: order.id,
        ...(notificationUrl ? { notification_url: notificationUrl } : {}),
        payer: { email: order.customer.email, first_name: order.customer.nickname },
      },
      timeout: ctx.timeout,
    });
    if (!r.ok || !r.data?.id) throw fail(502, providerMessage(r.data));
    const tx = r.data?.point_of_interaction?.transaction_data || {};
    return {
      payment: {
        type: 'pix',
        copyPaste: typeof tx.qr_code === 'string' && tx.qr_code ? tx.qr_code : undefined,
        qrImage: typeof tx.qr_code_base64 === 'string' && tx.qr_code_base64 ? `data:image/png;base64,${tx.qr_code_base64}` : undefined,
        url: typeof tx.ticket_url === 'string' ? tx.ticket_url : undefined,
        expiresAt: r.data.date_of_expiration || undefined,
      },
      ref: { paymentId: String(r.data.id), method: 'pix' },
    };
  }
  if (!/^https?:\/\//.test(ctx.publicUrl || '')) throw fail(503, 'Configure FADE_PUBLIC_URL para usar o Mercado Pago.');
  const base = ctx.publicUrl;
  const r = await httpJson(`${API}/checkout/preferences`, {
    method: 'POST',
    headers,
    body: {
      items: order.items.map(item => ({ id: item.id, title: item.name, quantity: 1, currency_id: order.currency, unit_price: item.priceCents / 100 })),
      payer: { email: order.customer.email, name: order.customer.nickname },
      external_reference: order.id,
      statement_descriptor: (order.brandName || brand.name).replace(/[^A-Za-z0-9 ]/g, '').slice(0, 22),
      back_urls: {
        success: `${base}/checkout?order=${order.id}&status=success`,
        failure: `${base}/checkout?order=${order.id}&status=failure`,
        pending: `${base}/checkout?order=${order.id}&status=pending`,
      },
      auto_return: 'approved',
      ...(notificationUrl ? { notification_url: notificationUrl } : {}),
    },
    timeout: ctx.timeout,
  });
  if (!r.ok || !r.data?.id) throw fail(502, providerMessage(r.data));
  const url = cfg.sandbox && r.data.sandbox_init_point ? r.data.sandbox_init_point : r.data.init_point;
  if (!url) throw fail(502, 'Mercado Pago não retornou o link de pagamento.');
  return { payment: { type: 'redirect', url }, ref: { preferenceId: String(r.data.id), method: 'checkout' } };
}

async function confirm(order, cfg, ctx) {
  if (!cfg.accessToken) return { status: 'pending' };
  const headers = { Authorization: `Bearer ${cfg.accessToken}` };
  if (order.providerRef?.method === 'pix' && order.providerRef.paymentId) {
    const r = await httpJson(`${API}/v1/payments/${encodeURIComponent(order.providerRef.paymentId)}`, { headers, timeout: ctx.timeout });
    return r.ok ? parsePayment(r.data) : { status: 'pending' };
  }
  if (order.providerRef?.method === 'checkout') {
    const r = await httpJson(`${API}/v1/payments/search?sort=date_created&criteria=desc&external_reference=${encodeURIComponent(order.id)}`, { headers, timeout: ctx.timeout });
    if (!r.ok || !Array.isArray(r.data?.results)) return { status: 'pending' };
    const payment = r.data.results.find(item => PAID.has(item?.status)) || r.data.results[0];
    return parsePayment(payment);
  }
  return { status: 'pending' };
}

async function webhook({ headers, rawBody, query, cfg, ctx }) {
  let parsed = {};
  try { parsed = rawBody ? JSON.parse(rawBody) : {}; } catch {}
  const dataId = String(query?.get?.('data.id') || parsed?.data?.id || '');
  const type = String(query?.get?.('type') || parsed?.type || '');
  if (type && type !== 'payment') return [];
  if (cfg.webhookSecret) {
    const valid = verifySignature({ xSignature: headers['x-signature'], xRequestId: headers['x-request-id'], dataId, secret: cfg.webhookSecret });
    if (!valid) throw fail(401, 'Assinatura inválida.');
  }
  if (!cfg.accessToken || !/^\d+$/.test(dataId)) return [];
  const r = await httpJson(`${API}/v1/payments/${dataId}`, { headers: { Authorization: `Bearer ${cfg.accessToken}` }, timeout: ctx.timeout });
  if (!r.ok) return [];
  const result = parsePayment(r.data);
  if (!result.orderId) return [];
  return [{
    eventId: `mp-${dataId}-${r.data.status}`,
    orderId: result.orderId,
    providerPaymentId: result.providerPaymentId,
    status: result.status,
    amountCents: result.amountCents,
  }];
}

export default {
  id: 'mercadopago',
  label: 'Mercado Pago',
  method: 'redirect',
  enabled: cfg => !!cfg.accessToken && ['checkout', 'pix'].includes(cfg.method),
  create,
  confirm,
  webhook,
};
