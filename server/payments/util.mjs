import https from 'node:https';
import { createHmac, timingSafeEqual } from 'node:crypto';

export const fail = (status, message) => Object.assign(new Error(message), { status });

export function safeEqual(a, b) {
  const x = Buffer.from(String(a ?? ''), 'utf8');
  const y = Buffer.from(String(b ?? ''), 'utf8');
  return x.length > 0 && x.length === y.length && timingSafeEqual(x, y);
}

export function hmacHex(secret, payload, algorithm = 'sha256') {
  return createHmac(algorithm, String(secret)).update(payload).digest('hex');
}

export async function httpJson(url, { method = 'GET', headers = {}, body, timeout = 12000, form = false } = {}) {
  let res;
  try {
    res = await fetch(url, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': form ? 'application/x-www-form-urlencoded' : 'application/json' } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : form ? body : JSON.stringify(body),
      signal: AbortSignal.timeout(timeout),
    });
  } catch (error) {
    const message = error?.name === 'TimeoutError' ? 'Tempo esgotado ao contatar o provedor de pagamento.' : 'Não foi possível contatar o provedor de pagamento.';
    throw fail(502, message);
  }
  const text = await res.text();
  let data;
  try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
  return { ok: res.ok, status: res.status, data };
}

export function httpsJson(url, { method = 'GET', headers = {}, body, timeout = 12000, cert, key } = {}) {
  return new Promise((resolve, reject) => {
    const target = new URL(url);
    const payload = body === undefined ? undefined : JSON.stringify(body);
    const req = https.request({
      hostname: target.hostname,
      port: target.port || 443,
      path: target.pathname + target.search,
      method,
      headers: {
        Accept: 'application/json',
        ...(payload !== undefined ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}),
        ...headers,
      },
      cert,
      key,
      timeout,
    }, res => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { text += chunk; });
      res.on('end', () => {
        let data;
        try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
        resolve({ ok: res.statusCode >= 200 && res.statusCode < 300, status: res.statusCode || 0, data });
      });
    });
    req.on('timeout', () => req.destroy(fail(502, 'Tempo esgotado ao contatar o provedor de pagamento.')));
    req.on('error', () => reject(fail(502, 'Não foi possível contatar o provedor de pagamento.')));
    if (payload !== undefined) req.write(payload);
    req.end();
  });
}

export function parseSignatureHeader(header) {
  return Object.fromEntries(
    String(header || '').split(',').map(part => {
      const index = part.indexOf('=');
      return index > 0 ? [part.slice(0, index).trim(), part.slice(index + 1).trim()] : null;
    }).filter(Boolean)
  );
}
