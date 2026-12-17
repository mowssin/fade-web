import { fail, httpJson, safeEqual } from './util.mjs';

const baseUrl = cfg => cfg.sandbox ? 'https://api-sandbox.asaas.com/v3' : 'https://api.asaas.com/v3';
const PAID = new Set(['RECEIVED', 'CONFIRMED', 'RECEIVED_IN_CASH']);
const FAILED = new Set(['REFUNDED', 'REFUND_REQUESTED', 'REFUND_IN_PROGRESS', 'CHARGEBACK_REQUESTED', 'CHARGEBACK_DISPUTE', 'AWAITING_CHARGEBACK_REVERSAL', 'OVERDUE', 'DELETED']);

const authHeaders = cfg => ({ access_token: cfg.apiKey, 'User-Agent': 'Site-Checkout/1.0' });

function providerMessage(data, fallback) {
  const errors = Array.isArray(data?.errors) ? data.errors.map(error => error?.description).filter(Boolean).join(' ') : '';
  return errors ? `Asaas: ${errors.slice(0, 200)}` : fallback;
}

function parsePayment(payment) {
  if (!payment || !payment.id) return { status: 'pending' };
  const rawAmount = payment.value != null ? Math.round(Number(payment.value) * 100) : null;
  const orderId = typeof payment.externalReference === 'string' && /^[a-f0-9-]{36}$/.test(payment.externalReference) ? payment.externalReference : undefined;
  return {
    status: PAID.has(payment.status) ? 'paid' : FAILED.has(payment.status) ? 'failed' : 'pending',
    amountCents: Number.isFinite(rawAmount) ? rawAmount : null,
    orderId,
    providerPaymentId: String(payment.id),
  };
}

async function create(order, cfg, ctx) {
  if (!cfg.apiKey) throw fail(503, 'Asaas não configurado.');
  const base = baseUrl(cfg);
  const headers = authHeaders(cfg);
  let customerId;
  const found = await httpJson(`${base}/customers?email=${encodeURIComponent(order.customer.email)}&limit=1`, { headers, timeout: ctx.timeout });
  if (found.ok && Array.isArray(found.data?.data) && found.data.data[0]?.id) customerId = String(found.data.data[0].id);
  if (!customerId) {
    const created = await httpJson(`${base}/customers`, {
      method: 'POST',
      headers,
      body: { name: order.customer.nickname, email: order.customer.email, externalReference: `site-${order.id}` },
      timeout: ctx.timeout,
    });
    if (!created.ok || !created.data?.id) throw fail(502, providerMessage(created.data, 'Asaas não aceitou o cadastro do cliente.'));
    customerId = String(created.data.id);
  }
  const dueDate = new Date().toISOString().slice(0, 10);
  const created = await httpJson(`${base}/payments`, {
    method: 'POST',
    headers,
    body: {
      customer: customerId,
      billingType: 'PIX',
      value: order.amountCents / 100,
      dueDate,
      description: order.description.slice(0, 500),
      externalReference: order.id,
    },
    timeout: ctx.timeout,
  });
  if (!created.ok || !created.data?.id) throw fail(502, providerMessage(created.data, 'Asaas recusou a cobrança PIX.'));
  const paymentId = String(created.data.id);
  let qr = {};
  try {
    const q = await httpJson(`${base}/payments/${encodeURIComponent(paymentId)}/pixQrCode`, { headers, timeout: ctx.timeout });
    if (q.ok) qr = q.data || {};
  } catch {}
  const copyPaste = typeof qr.payload === 'string' && qr.payload ? qr.payload : undefined;
  const qrImage = typeof qr.encodedImage === 'string' && qr.encodedImage ? `data:image/png;base64,${qr.encodedImage}` : undefined;
  const invoiceUrl = typeof created.data.invoiceUrl === 'string' ? created.data.invoiceUrl : undefined;
  const payment = copyPaste || qrImage
    ? { type: 'pix', copyPaste, qrImage, expiresAt: qr.expirationDate || undefined, url: invoiceUrl }
    : invoiceUrl ? { type: 'redirect', url: invoiceUrl } : null;
  if (!payment) throw fail(502, 'Asaas não retornou os dados do PIX.');
  return { payment, ref: { paymentId, customerId } };
}

async function confirm(order, cfg, ctx) {
  const id = order.providerRef?.paymentId;
  if (!id || !cfg.apiKey) return { status: 'pending' };
  const r = await httpJson(`${baseUrl(cfg)}/payments/${encodeURIComponent(id)}`, { headers: authHeaders(cfg), timeout: ctx.timeout });
  if (!r.ok) return { status: 'pending' };
  const parsed = parsePayment(r.data);
  return parsed.orderId === order.id ? parsed : { status: 'pending' };
}

async function webhook({ headers, rawBody, cfg, ctx }) {
  if (cfg.webhookToken && !safeEqual(headers['asaas-access-token'] || '', cfg.webhookToken)) throw fail(401, 'Assinatura inválida.');
  let event;
  try { event = rawBody ? JSON.parse(rawBody) : null; } catch { throw fail(400, 'Dados inválidos.'); }
  const paymentId = event?.payment?.id ? String(event.payment.id) : '';
  if (!cfg.apiKey || !/^[a-zA-Z0-9]+$/.test(paymentId)) return [];
  const r = await httpJson(`${baseUrl(cfg)}/payments/${encodeURIComponent(paymentId)}`, { headers: authHeaders(cfg), timeout: ctx.timeout });
  if (!r.ok) return [];
  const parsed = parsePayment(r.data);
  if (!parsed.orderId) return [];
  return [{
    eventId: `asaas-${event.id || paymentId}-${r.data.status}`,
    orderId: parsed.orderId,
    providerPaymentId: parsed.providerPaymentId,
    status: parsed.status,
    amountCents: parsed.amountCents,
  }];
}

export default {
  id: 'asaas',
  label: 'Asaas (PIX)',
  method: 'pix',
  enabled: cfg => !!cfg.apiKey,
  create,
  confirm,
  webhook,
};
