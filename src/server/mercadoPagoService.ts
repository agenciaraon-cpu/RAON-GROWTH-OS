import crypto from 'crypto';

export type ServerPlanId = 'starter' | 'essential';
export type ServerBillingCycle = 'monthly' | 'yearly';

interface CanonicalPlan {
  id: ServerPlanId;
  name: string;
  monthlyPrice: number;
  yearlyPrice: number;
}

const CANONICAL_PLANS: Record<ServerPlanId, CanonicalPlan> = {
  starter: {
    id: 'starter',
    name: 'Starter',
    monthlyPrice: 1.9,
    yearlyPrice: 290.0,
  },
  essential: {
    id: 'essential',
    name: 'Essential',
    monthlyPrice: 49.9,
    yearlyPrice: 490.0,
  },
};

const MERCADOPAGO_API_BASE = 'https://api.mercadopago.com';
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PAYMENT_ID_REGEX = /^\d{1,30}$/;

const ALLOWED_MP_HOST_SUFFIXES = [
  '.mercadopago.com.br',
  '.mercadopago.com',
  '.mercadolibre.com',
];

export function isMercadoPagoConfigured(): boolean {
  const token = process.env.MERCADOPAGO_ACCESS_TOKEN?.trim();
  return Boolean(token && token.length > 10);
}

function getAccessToken(): string {
  const token = process.env.MERCADOPAGO_ACCESS_TOKEN?.trim();
  if (!token) {
    throw new Error('MERCADOPAGO_NOT_CONFIGURED');
  }
  return token;
}

export function resolvePlanPricing(planIdRaw: unknown, billingCycleRaw: unknown): {
  planId: ServerPlanId;
  billingCycle: ServerBillingCycle;
  amount: number;
  title: string;
  description: string;
} {
  const planId: ServerPlanId = planIdRaw === 'essential' ? 'essential' : 'starter';
  const billingCycle: ServerBillingCycle = billingCycleRaw === 'yearly' ? 'yearly' : 'monthly';
  const plan = CANONICAL_PLANS[planId];
  const amount = billingCycle === 'yearly' ? plan.yearlyPrice : plan.monthlyPrice;
  const cycleLabel = billingCycle === 'yearly' ? 'Anual' : 'Mensal';

  return {
    planId,
    billingCycle,
    amount,
    title: `Varejou — Plano ${plan.name} (${cycleLabel})`,
    description: `Assinatura ${cycleLabel.toLowerCase()} do sistema Varejou (${plan.name})`,
  };
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\r\n\t<>]/g, '').trim().slice(0, maxLen);
}

function sanitizeSafeBaseUrl(candidateRaw: unknown): string | null {
  const envUrl = process.env.APP_URL?.trim();
  const raw = envUrl || (typeof candidateRaw === 'string' ? candidateRaw.trim() : '');
  if (!raw) return null;

  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    if (parsed.username || parsed.password) {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export function isAllowedMercadoPagoUrl(urlString: unknown): boolean {
  if (typeof urlString !== 'string' || !urlString.trim()) return false;
  try {
    const parsed = new URL(urlString);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return ALLOWED_MP_HOST_SUFFIXES.some(
      suffix => host === suffix.slice(1) || host.endsWith(suffix)
    );
  } catch {
    return false;
  }
}

export interface CreatePreferenceInput {
  planId: unknown;
  billingCycle: unknown;
  payerEmail: unknown;
  payerName?: unknown;
  storeName?: unknown;
  tenantId?: unknown;
  baseUrl?: unknown;
}

export interface CreatePreferenceResult {
  preferenceId: string;
  initPoint: string;
  externalReference: string;
  amount: number;
  title: string;
  planId: ServerPlanId;
  billingCycle: ServerBillingCycle;
}

export async function createMercadoPagoPreference(
  input: CreatePreferenceInput
): Promise<CreatePreferenceResult> {
  const token = getAccessToken();
  const plan = resolvePlanPricing(input.planId, input.billingCycle);

  const payerEmail = sanitizeText(input.payerEmail, 120).toLowerCase();
  if (!EMAIL_REGEX.test(payerEmail)) {
    throw new Error('INVALID_EMAIL');
  }

  const payerName = sanitizeText(input.payerName, 80) || 'Cliente Varejou';
  const storeName = sanitizeText(input.storeName, 80) || 'Loja';
  const tenantId = sanitizeText(input.tenantId, 64).replace(/[^a-zA-Z0-9_-]/g, '') || 'store';
  const externalReference = `varejou:${tenantId}:${plan.planId}:${plan.billingCycle}:${Date.now()}`;

  const safeOrigin = sanitizeSafeBaseUrl(input.baseUrl);
  const body: Record<string, unknown> = {
    items: [
      {
        id: `varejou-${plan.planId}-${plan.billingCycle}`,
        title: `${plan.title} — ${storeName}`,
        description: plan.description,
        quantity: 1,
        currency_id: 'BRL',
        unit_price: plan.amount,
      },
    ],
    payer: {
      name: payerName,
      email: payerEmail,
    },
    external_reference: externalReference,
    statement_descriptor: 'VAREJOU',
    metadata: {
      tenant_id: tenantId,
      plan_id: plan.planId,
      billing_cycle: plan.billingCycle,
      store_name: storeName,
    },
  };

  if (safeOrigin) {
    body.back_urls = {
      success: `${safeOrigin}/?mp_status=approved`,
      pending: `${safeOrigin}/?mp_status=pending`,
      failure: `${safeOrigin}/?mp_status=failure`,
    };
    if (safeOrigin.startsWith('https://')) {
      body.auto_return = 'approved';
      body.notification_url = `${safeOrigin}/api/mercadopago/webhook`;
    }
  }

  const response = await fetch(`${MERCADOPAGO_API_BASE}/checkout/preferences`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'X-Idempotency-Key': crypto.randomUUID(),
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errBody = await response.json().catch(() => ({}));
    const message = sanitizeText(errBody?.message || errBody?.error || 'Falha ao criar preferência no Mercado Pago.', 200);
    console.error('[MercadoPago] createPreference error status:', response.status, message);
    throw new Error(`MP_API_ERROR:${message}`);
  }

  const data = await response.json();
  const rawInitPoint = data?.init_point || data?.sandbox_init_point;
  if (!isAllowedMercadoPagoUrl(rawInitPoint)) {
    throw new Error('INVALID_MP_REDIRECT_URL');
  }

  return {
    preferenceId: String(data.id || ''),
    initPoint: String(rawInitPoint),
    externalReference,
    amount: plan.amount,
    title: plan.title,
    planId: plan.planId,
    billingCycle: plan.billingCycle,
  };
}

export interface CreatePixInput {
  planId: unknown;
  billingCycle: unknown;
  payerEmail: unknown;
  payerName?: unknown;
  storeName?: unknown;
  tenantId?: unknown;
  baseUrl?: unknown;
}

export interface CreatePixResult {
  paymentId: string;
  status: string;
  qrCode: string;
  qrCodeBase64: string;
  ticketUrl: string | null;
  expiresAt: string | null;
  externalReference: string;
  amount: number;
  title: string;
  planId: ServerPlanId;
  billingCycle: ServerBillingCycle;
}

export async function createMercadoPagoPixPayment(
  input: CreatePixInput
): Promise<CreatePixResult> {
  const token = getAccessToken();
  const plan = resolvePlanPricing(input.planId, input.billingCycle);

  const payerEmail = sanitizeText(input.payerEmail, 120).toLowerCase();
  if (!EMAIL_REGEX.test(payerEmail)) {
    throw new Error('INVALID_EMAIL');
  }

  const fullName = sanitizeText(input.payerName, 80) || 'Cliente Varejou';
  const nameParts = fullName.split(/\s+/);
  const firstName = nameParts[0] || 'Cliente';
  const lastName = nameParts.slice(1).join(' ') || 'Varejou';

  const storeName = sanitizeText(input.storeName, 80) || 'Loja';
  const tenantId = sanitizeText(input.tenantId, 64).replace(/[^a-zA-Z0-9_-]/g, '') || 'store';
  const externalReference = `varejou:${tenantId}:${plan.planId}:${plan.billingCycle}:${Date.now()}`;

  const safeOrigin = sanitizeSafeBaseUrl(input.baseUrl);
  const body: Record<string, unknown> = {
    transaction_amount: plan.amount,
    description: `${plan.title} — ${storeName}`,
    payment_method_id: 'pix',
    external_reference: externalReference,
    payer: {
      email: payerEmail,
      first_name: firstName,
      last_name: lastName,
    },
    metadata: {
      tenant_id: tenantId,
      plan_id: plan.planId,
      billing_cycle: plan.billingCycle,
      store_name: storeName,
    },
  };

  if (safeOrigin && safeOrigin.startsWith('https://')) {
    body.notification_url = `${safeOrigin}/api/mercadopago/webhook`;
  }

  const response = await fetch(`${MERCADOPAGO_API_BASE}/v1/payments`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'X-Idempotency-Key': crypto.randomUUID(),
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errBody = await response.json().catch(() => ({}));
    const message = sanitizeText(errBody?.message || errBody?.error || 'Falha ao gerar Pix no Mercado Pago.', 200);
    console.error('[MercadoPago] createPix error status:', response.status, message);
    throw new Error(`MP_API_ERROR:${message}`);
  }

  const data = await response.json();
  const txData = data?.point_of_interaction?.transaction_data || {};
  const ticketUrl = isAllowedMercadoPagoUrl(txData?.ticket_url) ? String(txData.ticket_url) : null;

  return {
    paymentId: String(data?.id || ''),
    status: String(data?.status || 'pending'),
    qrCode: String(txData?.qr_code || ''),
    qrCodeBase64: String(txData?.qr_code_base64 || ''),
    ticketUrl,
    expiresAt: data?.date_of_expiration ? String(data.date_of_expiration) : null,
    externalReference,
    amount: plan.amount,
    title: plan.title,
    planId: plan.planId,
    billingCycle: plan.billingCycle,
  };
}

export interface PaymentStatusResult {
  paymentId: string;
  status: string;
  statusDetail: string;
  externalReference: string | null;
  transactionAmount: number;
  paymentMethodId: string | null;
  dateApproved: string | null;
  planId: ServerPlanId | null;
  billingCycle: ServerBillingCycle | null;
}

export async function getMercadoPagoPaymentStatus(
  paymentIdRaw: unknown
): Promise<PaymentStatusResult> {
  const token = getAccessToken();
  const paymentId = typeof paymentIdRaw === 'string' ? paymentIdRaw.trim() : String(paymentIdRaw || '').trim();

  if (!PAYMENT_ID_REGEX.test(paymentId)) {
    throw new Error('INVALID_PAYMENT_ID');
  }

  const response = await fetch(`${MERCADOPAGO_API_BASE}/v1/payments/${encodeURIComponent(paymentId)}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });

  if (!response.ok) {
    if (response.status === 404) {
      throw new Error('PAYMENT_NOT_FOUND');
    }
    throw new Error('MP_API_ERROR:Não foi possível consultar o status do pagamento.');
  }

  const data = await response.json();
  const metaPlan = data?.metadata?.plan_id;
  const metaCycle = data?.metadata?.billing_cycle;

  return {
    paymentId: String(data?.id || paymentId),
    status: String(data?.status || 'pending'),
    statusDetail: String(data?.status_detail || ''),
    externalReference: data?.external_reference ? String(data.external_reference) : null,
    transactionAmount: Number(data?.transaction_amount || 0),
    paymentMethodId: data?.payment_method_id ? String(data.payment_method_id) : null,
    dateApproved: data?.date_approved ? String(data.date_approved) : null,
    planId: metaPlan === 'essential' ? 'essential' : metaPlan === 'starter' ? 'starter' : null,
    billingCycle: metaCycle === 'yearly' ? 'yearly' : metaCycle === 'monthly' ? 'monthly' : null,
  };
}

export function verifyMercadoPagoWebhookSignature(params: {
  xSignature?: string;
  xRequestId?: string;
  dataId?: string;
}): boolean {
  const secret = process.env.MERCADOPAGO_WEBHOOK_SECRET?.trim();
  if (!secret) {
    // Signature secret not configured yet — caller still fetches authoritative payment state from MP API.
    return true;
  }

  const { xSignature, xRequestId, dataId } = params;
  if (!xSignature || !dataId) return false;

  const parts = xSignature.split(',').reduce<Record<string, string>>((acc, chunk) => {
    const [k, v] = chunk.split('=');
    if (k && v) acc[k.trim()] = v.trim();
    return acc;
  }, {});

  const ts = parts.ts;
  const v1 = parts.v1;
  if (!ts || !v1 || !/^[0-9a-f]{64}$/i.test(v1)) return false;

  const manifest = `id:${dataId};${xRequestId ? `request-id:${xRequestId};` : ''}ts:${ts};`;
  const computed = crypto.createHmac('sha256', secret).update(manifest).digest('hex');

  const sigBuf = Buffer.from(v1.toLowerCase(), 'hex');
  const compBuf = Buffer.from(computed, 'hex');
  if (sigBuf.length !== compBuf.length) return false;

  return crypto.timingSafeEqual(sigBuf, compBuf);
}

export function mapMercadoPagoErrorToResponse(err: unknown): { status: number; error: string } {
  const msg = err instanceof Error ? err.message : '';
  if (msg === 'MERCADOPAGO_NOT_CONFIGURED') {
    return {
      status: 503,
      error: 'Mercado Pago ainda não está configurado neste ambiente (defina MERCADOPAGO_ACCESS_TOKEN no servidor).',
    };
  }
  if (msg === 'INVALID_EMAIL') {
    return { status: 400, error: 'Informe um e-mail válido para o pagamento.' };
  }
  if (msg === 'INVALID_PAYMENT_ID') {
    return { status: 400, error: 'Identificador de pagamento inválido.' };
  }
  if (msg === 'PAYMENT_NOT_FOUND') {
    return { status: 404, error: 'Pagamento não encontrado no Mercado Pago.' };
  }
  if (msg === 'INVALID_MP_REDIRECT_URL') {
    return { status: 502, error: 'Resposta inválida do gateway Mercado Pago.' };
  }
  if (msg.startsWith('MP_API_ERROR:')) {
    return { status: 502, error: msg.replace('MP_API_ERROR:', '').trim() };
  }
  return { status: 500, error: 'Erro interno ao comunicar com o Mercado Pago.' };
}
