import { randomUUID } from 'node:crypto';
import brand from './brand.mjs';
import { findProduct } from './catalog.mjs';
import { settings } from './community.mjs';
import { getAdapter, getWebhookAdapter, paymentConfig, paymentContext, paymentSettings } from './payments/index.mjs';

const fail = (status, message) => Object.assign(new Error(message), { status });
const orderKey = id => `order:${id}`;
const UUID = /^[a-f0-9-]{36}$/;
const now = () => new Date().toISOString();
const str = value => typeof value === 'string' ? value : '';

export function publicOrder(order) {
  return {
    id: order.id,
    status: order.status,
    provider: order.provider,
    amountCents: order.amountCents,
    currency: order.currency,
    items: (order.items || []).map(item => ({ name: item.name, priceCents: item.priceCents })),
    nickname: order.customer?.nickname || '',
    payment: order.payment || null,
    createdAt: order.createdAt,
    paidAt: order.paidAt || null,
  };
}

export function adminOrder(order) {
  return {
    id: order.id,
    status: order.status,
    provider: order.provider,
    amountCents: order.amountCents,
    currency: order.currency,
    items: order.items || [],
    customer: order.customer || null,
    payment: order.payment || null,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    paidAt: order.paidAt || null,
  };
}

export function paymentConfigResponse() {
  return paymentConfig();
}

export async function createOrder(db, data) {
  const { adapter, cfg } = getAdapter(data?.provider);
  const rawItems = Array.isArray(data?.items) ? data.items : [];
  if (!rawItems.length || rawItems.length > 40 || rawItems.some(item => typeof item !== 'string')) throw fail(400, 'Carrinho inválido.');
  const ids = [...new Set(rawItems)];
  if (ids.length !== rawItems.length) throw fail(400, 'Carrinho inválido.');
  const items = ids.map(id => {
    const product = findProduct(id);
    if (!product) throw fail(400, 'Um dos produtos do carrinho não está mais disponível.');
    return { id: product.id, name: product.name, priceCents: product.priceCents, category: product.category };
  });
  const amountCents = items.reduce((total, item) => total + item.priceCents, 0);
  if (!Number.isInteger(amountCents) || amountCents <= 0) throw fail(400, 'Valor do pedido inválido.');
  const nickname = str(data?.nickname).trim();
  if (!/^[A-Za-z0-9_]{3,16}$/.test(nickname)) throw fail(400, 'Informe um nickname válido (3 a 16 letras, números ou _).');
  const email = str(data?.email).trim().toLowerCase();
  if (email.length > 254 || !/^\S+@[^\s@]+\.[^\s@]+$/.test(email) || email.split('@').length !== 2) throw fail(400, 'Informe um e-mail válido para o pagamento.');
  const site = await db.transaction(tx => settings(tx));
  const brandName = site.brandName || brand.name;
  const order = {
    id: randomUUID(),
    provider: adapter.id,
    amountCents,
    currency: paymentSettings.currency,
    items,
    customer: { nickname, email },
    description: `${brandName} — ${items.map(item => item.name).join(', ')}`.slice(0, 200),
    brandName,
    status: 'pending',
    payment: null,
    providerRef: null,
    createdAt: now(),
    updatedAt: now(),
  };
  await db.transaction(tx => tx.put(orderKey(order.id), order));
  let created;
  try {
    created = await adapter.create(order, cfg, paymentContext(order));
  } catch (error) {
    order.status = 'failed';
    order.updatedAt = now();
    await db.transaction(tx => tx.put(orderKey(order.id), order));
    throw fail(error?.status && error.status >= 400 && error.status < 600 ? error.status : 502, error?.status ? error.message : 'Não foi possível iniciar o pagamento.');
  }
  if (!created?.payment || !created.payment.type) {
    order.status = 'failed';
    order.updatedAt = now();
    await db.transaction(tx => tx.put(orderKey(order.id), order));
    throw fail(502, 'O provedor de pagamento retornou uma resposta inválida.');
  }
  order.payment = created.payment;
  order.providerRef = created.ref || null;
  order.updatedAt = now();
  await db.transaction(tx => tx.put(orderKey(order.id), order));
  return publicOrder(order);
}

export async function getOrder(db, id) {
  if (!UUID.test(str(id))) throw fail(404, 'Pedido não encontrado.');
  const order = await db.transaction(tx => tx.get(orderKey(id)));
  if (!order) throw fail(404, 'Pedido não encontrado.');
  return publicOrder(order);
}

export async function confirmOrder(db, id) {
  if (!UUID.test(str(id))) throw fail(404, 'Pedido não encontrado.');
  const order = await db.transaction(tx => tx.get(orderKey(id)));
  if (!order) throw fail(404, 'Pedido não encontrado.');
  if (order.status !== 'pending' || !order.providerRef) return publicOrder(order);
  let adapter, cfg;
  try {
    ({ adapter, cfg } = getAdapter(order.provider));
  } catch {
    return publicOrder(order);
  }
  let result;
  try {
    result = await adapter.confirm(order, cfg, paymentContext(order));
  } catch {
    return publicOrder(order);
  }
  if (!result || result.status === 'pending') return publicOrder(order);
  const updated = await db.transaction(async tx => {
    const current = await tx.get(orderKey(order.id));
    if (!current || current.status !== 'pending') return current;
    if (result.orderId && result.orderId !== current.id) return current;
    if (result.amountCents != null && result.amountCents !== current.amountCents) return current;
    if (result.status === 'paid') {
      current.status = 'paid';
      current.paidAt = now();
      if (result.providerPaymentId) current.providerPaymentId = String(result.providerPaymentId);
    } else if (result.status === 'failed') {
      current.status = 'failed';
    } else {
      return current;
    }
    current.updatedAt = now();
    tx.put(orderKey(current.id), current);
    return current;
  });
  return publicOrder(updated || order);
}

export async function applyPaymentEvent(db, providerId, event) {
  if (!event || !UUID.test(str(event.orderId))) return 0;
  return db.transaction(async tx => {
    if (event.eventId) {
      const key = `payment_event:${providerId}:${String(event.eventId).slice(0, 160)}`;
      if (await tx.get(key)) return 0;
      tx.put(key, { receivedAt: now(), orderId: event.orderId });
    }
    const order = await tx.get(orderKey(event.orderId));
    if (!order || order.provider !== providerId) return 0;
    if (event.amountCents != null && event.amountCents !== order.amountCents) return 0;
    if (event.status === 'paid' && order.status !== 'paid') {
      order.status = 'paid';
      order.paidAt = now();
      order.updatedAt = now();
      if (event.providerPaymentId) order.providerPaymentId = String(event.providerPaymentId);
      tx.put(orderKey(order.id), order);
      return 1;
    }
    if (event.status === 'failed' && order.status === 'pending') {
      order.status = 'failed';
      order.updatedAt = now();
      tx.put(orderKey(order.id), order);
    }
    return 0;
  });
}

export async function handleWebhook(db, providerId, request) {
  const { adapter, cfg } = getWebhookAdapter(providerId);
  const events = await adapter.webhook({
    headers: request.headers,
    rawBody: request.rawBody,
    query: request.query,
    cfg,
    ctx: { currency: paymentSettings.currency, timeout: paymentSettings.timeoutMs, publicUrl: paymentSettings.publicUrl, webhookUrl: '' },
  });
  let processed = 0;
  for (const event of events || []) processed += await applyPaymentEvent(db, adapter.id, event);
  return { received: true, processed };
}
