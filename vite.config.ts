import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig, type Plugin } from 'vite';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function raonAiApiPlugin(): Plugin {
  return {
    name: 'raon-ai-api-plugin',
    configureServer(server) {
      server.middlewares.use('/api/ai/chat', async (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: 'Method not allowed' }));
          return;
        }

        let body = '';
        req.on('data', chunk => {
          body += chunk;
        });

        req.on('end', async () => {
          try {
            const data = JSON.parse(body);
            const { prompt, context } = data;
            const { generateRaonAiResponse } = await import('./src/server/geminiService.ts');
            const result = await generateRaonAiResponse(prompt, context || {});
            res.setHeader('Content-Type', 'application/json');
            res.statusCode = 200;
            res.end(JSON.stringify(result));
          } catch (err: any) {
            console.error('API Error:', err);
            res.setHeader('Content-Type', 'application/json');
            res.statusCode = 500;
            res.end(JSON.stringify({ error: err.message || 'Internal server error' }));
          }
        });
      });
      server.middlewares.use('/api/mercadopago', async (req, res) => {
        const sendJson = (status: number, payload: unknown) => {
          res.statusCode = status;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(payload));
        };

        const readJsonBody = () =>
          new Promise<Record<string, any>>((resolve, reject) => {
            let body = '';
            let size = 0;
            req.on('data', chunk => {
              size += chunk.length;
              if (size > 1_000_000) {
                reject(new Error('PAYLOAD_TOO_LARGE'));
                req.destroy();
                return;
              }
              body += chunk;
            });
            req.on('end', () => {
              if (!body) {
                resolve({});
                return;
              }
              try {
                resolve(JSON.parse(body));
              } catch {
                reject(new Error('INVALID_JSON'));
              }
            });
            req.on('error', reject);
          });

        try {
          const mp = await import('./src/server/mercadoPagoService.ts');
          const reqUrl = new URL(req.url || '/', 'http://localhost');
          const subPath = reqUrl.pathname;
          const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
          const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000').split(',')[0].trim();
          const origin = `${proto}://${host}`;

          if (req.method === 'GET' && subPath === '/status') {
            sendJson(200, { configured: mp.isMercadoPagoConfigured() });
            return;
          }

          if (req.method === 'POST' && subPath === '/create-preference') {
            const data = await readJsonBody();
            const result = await mp.createMercadoPagoPreference({
              planId: data.planId,
              billingCycle: data.billingCycle,
              payerEmail: data.payerEmail,
              payerName: data.payerName,
              storeName: data.storeName,
              tenantId: data.tenantId,
              baseUrl: origin,
            });
            sendJson(200, result);
            return;
          }

          if (req.method === 'POST' && subPath === '/create-pix') {
            const data = await readJsonBody();
            const result = await mp.createMercadoPagoPixPayment({
              planId: data.planId,
              billingCycle: data.billingCycle,
              payerEmail: data.payerEmail,
              payerName: data.payerName,
              storeName: data.storeName,
              tenantId: data.tenantId,
              baseUrl: origin,
            });
            sendJson(200, result);
            return;
          }

          const paymentMatch = subPath.match(/^\/payment\/([^/]+)$/);
          if (req.method === 'GET' && paymentMatch) {
            const result = await mp.getMercadoPagoPaymentStatus(decodeURIComponent(paymentMatch[1]));
            sendJson(200, result);
            return;
          }

          if (req.method === 'POST' && subPath === '/webhook') {
            const data = await readJsonBody().catch(() => ({}));
            const dataId =
              reqUrl.searchParams.get('data.id') ||
              (data?.data?.id !== undefined ? String(data.data.id) : undefined);

            const validSig = mp.verifyMercadoPagoWebhookSignature({
              xSignature: req.headers['x-signature'] as string | undefined,
              xRequestId: req.headers['x-request-id'] as string | undefined,
              dataId,
            });

            if (!validSig) {
              sendJson(401, { error: 'Invalid signature' });
              return;
            }

            if (dataId && /^\d{1,30}$/.test(dataId) && mp.isMercadoPagoConfigured()) {
              await mp.getMercadoPagoPaymentStatus(dataId).catch(() => null);
            }
            sendJson(200, { received: true });
            return;
          }

          sendJson(404, { error: 'Not found' });
        } catch (err) {
          if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
            sendJson(413, { error: 'Payload too large' });
            return;
          }
          if (err instanceof Error && err.message === 'INVALID_JSON') {
            sendJson(400, { error: 'JSON inválido.' });
            return;
          }
          const mp = await import('./src/server/mercadoPagoService.ts');
          const mapped = mp.mapMercadoPagoErrorToResponse(err);
          sendJson(mapped.status, { error: mapped.error });
        }
      });
    },
  };
}

export default defineConfig(() => {
  return {
    base: '/',
    plugins: [react(), tailwindcss(), raonAiApiPlugin()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
