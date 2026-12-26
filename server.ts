import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { generateRaonAiResponse } from './src/server/geminiService.ts';
import {
  createMercadoPagoPixPayment,
  createMercadoPagoPreference,
  getMercadoPagoPaymentStatus,
  isMercadoPagoConfigured,
  mapMercadoPagoErrorToResponse,
  verifyMercadoPagoWebhookSignature,
} from './src/server/mercadoPagoService.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.set('trust proxy', true);
app.use(express.json({ limit: '1mb' }));

function resolveRequestOrigin(req: express.Request): string {
  const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim() || req.protocol || 'http';
  const host = (req.headers['x-forwarded-host'] as string)?.split(',')[0]?.trim() || req.get('host') || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

// API AI endpoint
app.post('/api/ai/chat', async (req, res) => {
  try {
    const { prompt, context } = req.body;
    const result = await generateRaonAiResponse(prompt, context || {});
    res.json(result);
  } catch (error: any) {
    console.error('API Error:', error);
    res.status(500).json({ error: error.message || 'Internal server error' });
  }
});

// Mercado Pago API endpoints
app.get('/api/mercadopago/status', (_req, res) => {
  res.json({ configured: isMercadoPagoConfigured() });
});

app.post('/api/mercadopago/create-preference', async (req, res) => {
  try {
    const result = await createMercadoPagoPreference({
      planId: req.body?.planId,
      billingCycle: req.body?.billingCycle,
      payerEmail: req.body?.payerEmail,
      payerName: req.body?.payerName,
      storeName: req.body?.storeName,
      tenantId: req.body?.tenantId,
      baseUrl: resolveRequestOrigin(req),
    });
    res.json(result);
  } catch (error) {
    const mapped = mapMercadoPagoErrorToResponse(error);
    res.status(mapped.status).json({ error: mapped.error });
  }
});

app.post('/api/mercadopago/create-pix', async (req, res) => {
  try {
    const result = await createMercadoPagoPixPayment({
      planId: req.body?.planId,
      billingCycle: req.body?.billingCycle,
      payerEmail: req.body?.payerEmail,
      payerName: req.body?.payerName,
      storeName: req.body?.storeName,
      tenantId: req.body?.tenantId,
      baseUrl: resolveRequestOrigin(req),
    });
    res.json(result);
  } catch (error) {
    const mapped = mapMercadoPagoErrorToResponse(error);
    res.status(mapped.status).json({ error: mapped.error });
  }
});

app.get('/api/mercadopago/payment/:paymentId', async (req, res) => {
  try {
    const result = await getMercadoPagoPaymentStatus(req.params.paymentId);
    res.json(result);
  } catch (error) {
    const mapped = mapMercadoPagoErrorToResponse(error);
    res.status(mapped.status).json({ error: mapped.error });
  }
});

app.post('/api/mercadopago/webhook', async (req, res) => {
  try {
    const dataId =
      typeof req.query['data.id'] === 'string'
        ? req.query['data.id']
        : typeof req.body?.data?.id === 'string' || typeof req.body?.data?.id === 'number'
        ? String(req.body.data.id)
        : undefined;

    const validSig = verifyMercadoPagoWebhookSignature({
      xSignature: req.headers['x-signature'] as string | undefined,
      xRequestId: req.headers['x-request-id'] as string | undefined,
      dataId,
    });

    if (!validSig) {
      res.status(401).json({ error: 'Invalid signature' });
      return;
    }

    if (dataId && /^\d{1,30}$/.test(dataId) && isMercadoPagoConfigured()) {
      await getMercadoPagoPaymentStatus(dataId).catch(err => {
        console.warn('[MercadoPago] Webhook lookup skipped:', err instanceof Error ? err.message : err);
      });
    }

    res.status(200).json({ received: true });
  } catch (error) {
    console.error('[MercadoPago] Webhook error:', error);
    res.status(500).json({ error: 'Webhook processing error' });
  }
});

// Serve frontend dist assets in production
app.use(express.static(path.join(__dirname, 'dist')));

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`RAON GROWTH OS running on port ${PORT}`);
});
