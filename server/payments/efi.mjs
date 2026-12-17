import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { root } from '../config.mjs';
import { fail, httpsJson } from './util.mjs';

const API = cfg => cfg.sandbox ? 'https://pix-h.api.efipay.com.br' : 'https://pix.api.efipay.com.br';
let tokenCache = null;

function certificates(cfg) {
  if (!cfg.clientId || !cfg.clientSecret || !cfg.pixKey || !cfg.certPath || !cfg.keyPath) return null;
  try {
    return {
      cert: readFileSync(resolve(root, cfg.certPath), 'utf8'),
      key: readFileSync(resolve(root, cfg.keyPath), 'utf8'),
    };
  } catch {
    return null;
  }
}

async function accessToken(cfg, timeout, certs) {
  const cacheKey = `${cfg.clientId}|${cfg.clientSecret}|${cfg.sandbox}`;
  if (tokenCache && tokenCache.key === cacheKey && tokenCache.expires > Date.now() + 60000) return tokenCache.token;
  const basic = Buffer.from(`${cfg.clientId}:${cfg.clientSecret}`).toString('base64');
  const r = await httpsJson(`${API(cfg)}/oauth/token`, {
    method: 'POST',
    headers: { Authorization: `Basic ${basic}` },
    body: { grant_type: 'client_credentials' },
    ...certs,
    timeout,
  });
  if (!r.ok || !r.data?.access_token) throw fail(502, 'Não foi possível autenticar na Efí. Verifique as credenciais e o certificado.');
  tokenCache = { key: cacheKey, token: r.data.access_token, expires: Date.now() + Number(r.data.expires_in || 3600) * 1000 };
  return tokenCache.token;
}

async function apiRequest(cfg, path, options, timeout) {
  const certs = certificates(cfg);
  if (!certs) throw fail(503, 'Efí não configurado.');
  const token = await accessToken(cfg, timeout, certs);
  return httpsJson(`${API(cfg)}${path}`, {
    ...options,
    headers: { Authorization: `Bearer ${token}`, ...(options?.headers || {}) },
    ...certs,
    timeout,
  });
}

const txidFor = orderId => String(orderId).replace(/-/g, '').toLowerCase();
const orderIdFor = txid => /^[a-f0-9]{32}$/.test(txid || '')
  ? `${txid.slice(0, 8)}-${txid.slice(8, 12)}-${txid.slice(12, 16)}-${txid.slice(16, 20)}-${txid.slice(20)}`
  : undefined;

function providerMessage(data, fallback) {
  return typeof data?.mensagem === 'string' && data.mensagem ? `Efí: ${data.mensagem.slice(0, 200)}` : fallback;
}

function parseCob(cob, txid) {
  const status = cob?.status === 'CONCLUIDA' ? 'paid' : cob?.status && cob.status !== 'ATIVA' ? 'failed' : 'pending';
  const rawAmount = cob?.valor?.original != null ? Math.round(Number(cob.valor.original) * 100) : null;
  const endToEnd = typeof cob?.pix?.[0]?.endToEndId === 'string' ? cob.pix[0].endToEndId : txid;
  return {
    status,
    amountCents: Number.isFinite(rawAmount) ? rawAmount : null,
    providerPaymentId: endToEnd,
    orderId: orderIdFor(txid),
  };
}

async function create(order, cfg, ctx) {
  const txid = txidFor(order.id);
  const put = await apiRequest(cfg, `/v2/cob/${txid}`, {
    method: 'PUT',
    body: {
      calendario: { expiracao: 3600 },
      valor: { original: (order.amountCents / 100).toFixed(2) },
      chave: cfg.pixKey,
      solicitacaoPagador: order.description.slice(0, 140),
    },
  }, ctx.timeout);
  if (!put.ok) throw fail(502, providerMessage(put.data, 'Efí recusou a cobrança PIX.'));
  const cob = put.data || {};
  let qr = {};
  const locId = cob.loc?.id;
  if (locId) {
    try {
      const q = await apiRequest(cfg, `/v2/loc/${encodeURIComponent(locId)}/qrcode`, { method: 'GET' }, ctx.timeout);
      if (q.ok) qr = q.data || {};
    } catch {}
  }
  return {
    payment: {
      type: 'pix',
      copyPaste: (typeof cob.pixCopiaECola === 'string' && cob.pixCopiaECola) || (typeof qr.qrcode === 'string' && qr.qrcode) || undefined,
      qrImage: typeof qr.imagemQrcode === 'string' && qr.imagemQrcode.startsWith('data:') ? qr.imagemQrcode : undefined,
      expiresAt: new Date(Date.now() + Number(cob.calendario?.expiracao || 3600) * 1000).toISOString(),
    },
    ref: { txid, locId },
  };
}

async function confirm(order, cfg, ctx) {
  const txid = order.providerRef?.txid;
  if (!txid || !certificates(cfg)) return { status: 'pending' };
  const r = await apiRequest(cfg, `/v2/cob/${encodeURIComponent(txid)}`, { method: 'GET' }, ctx.timeout);
  if (!r.ok) return { status: 'pending' };
  const parsed = parseCob(r.data, txid);
  return parsed.orderId === order.id ? parsed : { status: 'pending' };
}

async function webhook({ rawBody, cfg, ctx }) {
  let payload = {};
  try { payload = rawBody ? JSON.parse(rawBody) : {}; } catch { return []; }
  const entries = Array.isArray(payload?.pix) ? payload.pix : [];
  if (!certificates(cfg)) throw fail(503, 'Efí não configurado.');
  const events = [];
  for (const entry of entries.slice(0, 20)) {
    const txid = String(entry?.txid || '');
    if (!/^[a-zA-Z0-9]{26,35}$/.test(txid)) continue;
    try {
      const r = await apiRequest(cfg, `/v2/cob/${encodeURIComponent(txid)}`, { method: 'GET' }, ctx.timeout);
      if (!r.ok) continue;
      const result = parseCob(r.data, txid);
      if (!result.orderId) continue;
      events.push({
        eventId: `efi-${txid}-${r.data?.status || 'unknown'}`,
        orderId: result.orderId,
        providerPaymentId: result.providerPaymentId,
        status: result.status,
        amountCents: result.amountCents,
      });
    } catch {}
  }
  return events;
}

export default {
  id: 'efi',
  label: 'Efí (PIX)',
  method: 'pix',
  enabled: cfg => !!certificates(cfg),
  create,
  confirm,
  webhook,
};
