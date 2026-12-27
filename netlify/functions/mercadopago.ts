import {
  createMercadoPagoPixPayment,
  createMercadoPagoPreference,
  getMercadoPagoPaymentStatus,
  isMercadoPagoConfigured,
  mapMercadoPagoErrorToResponse,
  verifyMercadoPagoWebhookSignature,
} from '../../src/server/mercadoPagoService.ts';

export const config = {
  path: '/api/mercadopago/*',
};

function syncNetlifyEnv() {
  try {
    const netlifyEnv = (globalThis as { Netlify?: { env?: { get?: (k: string) => string | undefined } } }).Netlify?.env;
    if (!netlifyEnv?.get) return;
    for (const key of ['MERCADOPAGO_ACCESS_TOKEN', 'MERCADOPAGO_WEBHOOK_SECRET', 'APP_URL']) {
      if (!process.env[key]) {
        const val = netlifyEnv.get(key);
        if (val) process.env[key] = val;
      }
    }
  } catch {
    // ignore if not running under Netlify Functions v2 runtime
  }
}

function jsonResponse(status: number, payload: unknown): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function getSubPath(pathname: string): string {
  if (pathname.startsWith('/api/mercadopago')) {
    return pathname.slice('/api/mercadopago'.length) || '/';
  }
  if (pathname.startsWith('/.netlify/functions/mercadopago')) {
    return pathname.slice('/.netlify/functions/mercadopago'.length) || '/';
  }
  return pathname || '/';
}

function resolveOrigin(req: Request, reqUrl: URL): string {
  const rawProto = (req.headers.get('x-forwarded-proto') || reqUrl.protocol.replace(':', '') || 'https')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const proto = rawProto === 'http' ? 'http' : 'https';
  const host = (req.headers.get('x-forwarded-host') || req.headers.get('host') || reqUrl.host)
    .split(',')[0]
    .trim();
  return `${proto}://${host}`;
}

async function readJsonBody(req: Request): Promise<Record<string, any>> {
  const text = await req.text();
  if (text.length > 1_000_000) {
    throw new Error('PAYLOAD_TOO_LARGE');
  }
  if (!text.trim()) return {};
  return JSON.parse(text);
}

export default async function handler(req: Request): Promise<Response> {
  syncNetlifyEnv();
  try {
    const reqUrl = new URL(req.url);
    const subPath = getSubPath(reqUrl.pathname);
    const origin = resolveOrigin(req, reqUrl);

    if (req.method === 'GET' && subPath === '/status') {
      return jsonResponse(200, { configured: isMercadoPagoConfigured() });
    }

    if (req.method === 'POST' && subPath === '/create-preference') {
      const data = await readJsonBody(req);
      const result = await createMercadoPagoPreference({
        planId: data.planId,
        billingCycle: data.billingCycle,
        payerEmail: data.payerEmail,
        payerName: data.payerName,
        storeName: data.storeName,
        tenantId: data.tenantId,
        baseUrl: origin,
      });
      return jsonResponse(200, result);
    }

    if (req.method === 'POST' && subPath === '/create-pix') {
      const data = await readJsonBody(req);
      const result = await createMercadoPagoPixPayment({
        planId: data.planId,
        billingCycle: data.billingCycle,
        payerEmail: data.payerEmail,
        payerName: data.payerName,
        storeName: data.storeName,
        tenantId: data.tenantId,
        baseUrl: origin,
      });
      return jsonResponse(200, result);
    }

    const paymentMatch = subPath.match(/^\/payment\/([^/]+)$/);
    if (req.method === 'GET' && paymentMatch) {
      const result = await getMercadoPagoPaymentStatus(decodeURIComponent(paymentMatch[1]));
      return jsonResponse(200, result);
    }

    if (req.method === 'POST' && subPath === '/webhook') {
      const data = await readJsonBody(req).catch(() => ({}));
      const dataId =
        reqUrl.searchParams.get('data.id') ||
        (data?.data?.id !== undefined ? String(data.data.id) : undefined);

      const validSig = verifyMercadoPagoWebhookSignature({
        xSignature: req.headers.get('x-signature') || undefined,
        xRequestId: req.headers.get('x-request-id') || undefined,
        dataId,
      });

      if (!validSig) {
        return jsonResponse(401, { error: 'Invalid signature' });
      }

      if (dataId && /^\d{1,30}$/.test(dataId) && isMercadoPagoConfigured()) {
        await getMercadoPagoPaymentStatus(dataId).catch(() => null);
      }
      return jsonResponse(200, { received: true });
    }

    return jsonResponse(404, { error: 'Not found' });
  } catch (err) {
    if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
      return jsonResponse(413, { error: 'Payload too large' });
    }
    if (err instanceof SyntaxError) {
      return jsonResponse(400, { error: 'JSON inválido.' });
    }
    const mapped = mapMercadoPagoErrorToResponse(err);
    return jsonResponse(mapped.status, { error: mapped.error });
  }
}
