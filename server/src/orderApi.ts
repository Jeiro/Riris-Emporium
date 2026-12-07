import { createOrderApplication, OrderError } from './orders.ts';
import type { OrderDependencies } from './orders.ts';
import type { IntegratedOrderApplication } from './supabaseOrders.ts';
import { validateStagingEnvironment } from './stagingConfig.ts';
import type { StagingEnvironment } from './stagingConfig.ts';

export interface OrderApiOptions {
  enabled: boolean;
  environment: StagingEnvironment;
  allowedOrigins: string[];
  dependencies?: OrderDependencies;
  application?: IntegratedOrderApplication;
  authenticate?: OrderDependencies['authenticate'];
  // Mandatory atomic, shared limiter supplied by hosting. Never trust request
  // forwarding headers directly and never substitute a per-process map in hosting.
  consumeLimit(key: string, bucket: 'ingress' | 'account'): Promise<boolean>;
}
const publicErrors: Record<string, [number, string]> = {
  INVALID_REQUEST: [400, 'Please review the request.'], UNAUTHENTICATED: [401, 'Please sign in again.'],
  FORBIDDEN: [403, 'This action is not permitted.'], NOT_FOUND: [404, 'Order not found.'],
  CONFLICT: [409, 'This order or request changed. Refresh and review it.'],
  ORDER_CHANGED: [409, 'This order changed. Refresh and review it.'],
  INVALID_TRANSITION: [409, 'This action is not available for the current order.'],
  AMOUNT_MISMATCH: [409, 'The received amount must match the final quote.'],
  PRODUCT_UNAVAILABLE: [409, 'One or more products are unavailable.'],
  TOO_LARGE: [413, 'The request is too large.'], UNSUPPORTED_MEDIA: [415, 'Use JSON requests.'],
  RATE_LIMITED: [429, 'Please wait before retrying.'],
  UNAVAILABLE: [503, 'Order services are unavailable. Keep your cart and retry with the same request key.'],
};
const reject = (code: string) => { throw new OrderError(code, 'Request rejected.'); };
async function readJson(request: Request) {
  if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(request.headers.get('content-type') || '')
    || request.headers.has('content-encoding')) reject('UNSUPPORTED_MEDIA');
  const length = request.headers.get('content-length');
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > 65536)) reject('TOO_LARGE');
  if (!request.body) reject('INVALID_REQUEST');
  const reader = request.body!.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, fail) => {
    timer = setTimeout(() => {
      void reader.cancel().catch(() => {});
      fail(new OrderError('INVALID_REQUEST', 'Request timed out.'));
    }, 5000);
  });
  try {
    for (;;) {
      const { done, value } = await Promise.race([reader.read(), timeout]);
      if (done) break;
      size += value.length;
      if (size > 65536) reject('TOO_LARGE');
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as unknown; }
    catch { return reject('INVALID_REQUEST'); }
  } finally {
    clearTimeout(timer);
    void reader.cancel().catch(() => {});
  }
}

// Prepared fetch boundary, not a deployed Vercel route. Default is unavailable.
// The trusted host must supply ingressKey from its verified connection metadata.
export function createOrderApi(options?: OrderApiOptions) {
  const configured = options?.enabled === true && validateStagingEnvironment(options.environment).length === 0
    && options.allowedOrigins.length > 0 && options.allowedOrigins.every(origin => {
      try { const url = new URL(origin); return url.origin === origin && (url.protocol === 'https:'
        || (options.environment.APP_ENV === 'development' && url.protocol === 'http:' && ['127.0.0.1','localhost'].includes(url.hostname))); } catch { return false; }
    }) && typeof options.consumeLimit === 'function' && Boolean(options.dependencies || (options.application && options.authenticate));
  return async (request: Request, context: { ingressKey: string; route?: string; readOrigin?: string }): Promise<Response> => {
    const headers = new Headers({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff', Vary: 'Origin' });
    const response = (status: number, value: unknown) => new Response(JSON.stringify(value), { status, headers });
    try {
      if (!configured || !options) reject('UNAVAILABLE');
      const settings = options!;
      const origin = request.headers.get('origin') ?? (request.method === 'GET' ? context.readOrigin : undefined);
      if (!origin || !settings.allowedOrigins.includes(origin)) reject('FORBIDDEN');
      headers.set('Access-Control-Allow-Origin', origin!);
      const path = context.route ?? new URL(request.url).pathname;
      const read = /^\/api\/orders\/([0-9a-f-]{36})(?:\/(quote|status))?$/i.exec(path);
      const history = /^\/api\/admin\/orders\/([0-9a-f-]{36})\/history$/i.exec(path);
      const adminRead = ['/api/admin/orders', '/api/admin/revenue'].includes(path);
      const command = ['/api/orders', '/api/orders/quote', '/api/orders/verify-payment'].includes(path);
      if (!read && !command && !history && !adminRead) reject('NOT_FOUND');
      const method = read || history || adminRead ? 'GET' : 'POST';
      if (request.method === 'OPTIONS') {
        if (request.headers.get('access-control-request-method') !== method) reject('FORBIDDEN');
        const requested = (request.headers.get('access-control-request-headers') || '').toLowerCase().split(',').map(v => v.trim()).filter(Boolean);
        if (requested.some(name => !['authorization','content-type'].includes(name))) reject('FORBIDDEN');
        headers.set('Access-Control-Allow-Methods', method);
        headers.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
        return new Response(null, { status: 204, headers });
      }
      if (request.method !== method) { headers.set('Allow', method); return response(405, { error: 'METHOD_NOT_ALLOWED' }); }
      if (!context?.ingressKey || context.ingressKey.length > 200) reject('UNAVAILABLE');
      if (!await settings.consumeLimit(context.ingressKey, 'ingress')) reject('RATE_LIMITED');
      const auth = /^Bearer ([A-Za-z0-9_.-]{1,16384})$/.exec(request.headers.get('authorization') || '');
      if (!auth) reject('UNAUTHENTICATED');
      const token = auth![1];
      const authenticate = settings.authenticate || settings.dependencies?.authenticate;
      if (!authenticate) reject('UNAVAILABLE');
      const identity = await authenticate!(token);
      if (!identity || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(identity.customerId)) reject('UNAUTHENTICATED');
      if (!await settings.consumeLimit(identity!.customerId.toLowerCase(), 'account')) reject('RATE_LIMITED');
      // Verified once per request; never cached between requests or accepted from JSON.
      const app = settings.application || createOrderApplication({ transaction: work => settings.dependencies!.transaction(work),
        authenticate: async supplied => supplied === token ? identity : null });
      if (history || adminRead) {
        if (!settings.application) reject('UNAVAILABLE');
        const result = history ? await settings.application!.readHistory(token, history[1])
          : path === '/api/admin/revenue' ? await settings.application!.revenue(token)
          : await settings.application!.listAdminOrders(token);
        return response(200, result);
      }
      const result = read ? await (read[2] === 'quote' ? app.readOrderForQuote(token, read[1]) : read[2] === 'status' ? app.readOrderStatus(token, read[1]) : app.readPendingOrder(token, read[1])) : await (async () => {
        const body = await readJson(request);
        if (path === '/api/orders/quote') return app.confirmFinalQuote(token, body);
        if (path === '/api/orders/verify-payment') return app.verifyManualPayment(token, body);
        return app.createPendingOrder(token, body);
      })();
      return response(200, result);
    } catch (error) {
      const code = error instanceof OrderError && error.code in publicErrors ? error.code : 'UNAVAILABLE';
      const [status, message] = publicErrors[code];
      if (status === 429) headers.set('Retry-After', '60');
      return response(status, { error: code, message });
    }
  };
}
