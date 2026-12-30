import { OrderError } from './orders.ts';
import type { createOrderApplication, QuoteSnapshot } from './orders.ts';
import type { OrderCustomer, OrderLineSnapshot, PendingOrderReceipt } from '../../app/src/lib/pendingOrderContract.ts';
import { createSupabaseAuthenticator } from './supabaseAuth.ts';
import { validateStagingEnvironment } from './stagingConfig.ts';
import type { StagingEnvironment } from './stagingConfig.ts';

type Application = ReturnType<typeof createOrderApplication>;
export interface AdminOrder {
  id: string; reference: string; ownerId: string; customer: OrderCustomer;
  items: OrderLineSnapshot[]; currency: 'NGN'; subtotalMinor: number;
  deliveryMinor: number | null; totalMinor: number | null; revision: number; quoteRevision: number;
  quoteStatus: 'awaiting_delivery_quote' | 'confirmed'; paymentStatus: string; fulfillmentStatus: string;
  quotedBy: string | null; quotedAt: string | null; verifiedAt: string | null; createdAt: string;
  cancelReason?: string | null; cancelledAt?: string | null;
}
export interface IntegratedOrderApplication extends Application {
  listAdminOrders(token: string): Promise<AdminOrder[]>;
  readHistory(token: string, id: string): Promise<unknown[]>;
  revenue(token: string): Promise<{ verifiedRevenueMinor: number; paymentCount: number }>;
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const codes = new Set(['INVALID_REQUEST','UNAUTHENTICATED','FORBIDDEN','NOT_FOUND','CONFLICT',
  'ORDER_CHANGED','INVALID_TRANSITION','AMOUNT_MISMATCH','PRODUCT_UNAVAILABLE','UNAVAILABLE']);
type Row = Record<string, unknown>;
function mapOrder(row: Row): AdminOrder {
  if (typeof row.id !== 'string' || !uuid.test(row.id) || typeof row.user_id !== 'string'
    || !uuid.test(row.user_id) || !Array.isArray(row.items) || row.currency !== 'NGN') {
    throw new OrderError('UNAVAILABLE', 'Invalid stored order response.');
  }
  return { id: row.id, reference: String(row.order_number), ownerId: row.user_id,
    customer: row.customer as OrderCustomer, items: row.items as OrderLineSnapshot[], currency: 'NGN',
    subtotalMinor: Number(row.subtotal_minor), deliveryMinor: row.delivery_minor === null ? null : Number(row.delivery_minor),
    totalMinor: row.total_minor === null ? null : Number(row.total_minor), revision: Number(row.revision),
    quoteRevision: Number(row.quote_revision), quoteStatus: row.quote_status as AdminOrder['quoteStatus'],
    paymentStatus: String(row.payment_status), fulfillmentStatus: String(row.fulfillment_status),
    quotedBy: row.quoted_by as string | null, quotedAt: row.quoted_at as string | null,
    verifiedAt: row.verified_at as string | null, createdAt: String(row.created_at) };
}
function pending(order: AdminOrder): PendingOrderReceipt {
  if (order.paymentStatus !== 'pending' || order.fulfillmentStatus !== 'pending') {
    throw new OrderError('ORDER_CHANGED', 'Review the current order.');
  }
  return { ...order, paymentStatus: 'pending', fulfillmentStatus: 'pending' };
}

// One authenticated RPC per mutation. PostgreSQL owns pricing, locks, audit and commit.
// Never implement OrderDependencies.transaction by chaining REST writes.
export function createSupabaseOrderApplication(env: StagingEnvironment, transport: typeof fetch = fetch): IntegratedOrderApplication {
  if (validateStagingEnvironment(env).length) throw new OrderError('UNAVAILABLE', 'Development configuration required.');
  const authenticate = createSupabaseAuthenticator(env, transport);
  async function identity(token: string) {
    const actor = await authenticate(token);
    if (!actor) throw new OrderError('UNAUTHENTICATED', 'Please sign in.');
    return actor.customerId;
  }
  async function rest<T>(token: string, path: string, body?: unknown): Promise<T> {
    try {
      const response = await transport(`${env.SUPABASE_URL}/rest/v1/${path}`, {
        method: body === undefined ? 'GET' : 'POST', redirect: 'error', cache: 'no-store',
        headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY!, Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json', Accept: 'application/json' },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(15000),
      });
      const data: unknown = await response.json();
      if (!response.ok) {
        const details = (typeof data === 'object' && data !== null ? data : {}) as Record<string, unknown>;
        const code = typeof details.message === 'string' && codes.has(details.message) ? details.message
          : response.status === 401 ? 'UNAUTHENTICATED' : details.code === '42501' ? 'FORBIDDEN'
          : typeof details.code === 'string' && ['40001','40P01','55P03','23505'].includes(details.code) ? 'CONFLICT' : 'UNAVAILABLE';
        throw new OrderError(code, 'The operation could not be confirmed.');
      }
      return data as T;
    } catch (error) {
      if (error instanceof OrderError) throw error;
      // A timed-out mutation may have committed: callers retain their operation key.
      throw new OrderError('UNAVAILABLE', 'Retry with the same request key.');
    }
  }
  async function admin(token: string) {
    const actor = await identity(token);
    // This is the protected DB projection maintained by the membership trigger,
    // not JWT/user metadata or the browser's cached role. RPCs recheck membership.
    const rows = await rest<Row[]>(token, `users?select=id,role&id=eq.${actor}`);
    if (rows.length !== 1 || rows[0].id !== actor || rows[0].role !== 'admin') throw new OrderError('FORBIDDEN', 'Administrator required.');
    return actor;
  }
  async function read(token: string, id: string, asAdmin = false) {
    if (!uuid.test(id)) throw new OrderError('INVALID_REQUEST', 'Invalid order ID.');
    const actor = asAdmin ? await admin(token) : await identity(token);
    const rows = await rest<Row[]>(token, `orders?select=*&id=eq.${id.toLowerCase()}${asAdmin ? '' : `&user_id=eq.${actor}`}`);
    if (rows.length !== 1) throw new OrderError('NOT_FOUND', 'Order not found.');
    const order = mapOrder(rows[0]);
    if (order.id !== id.toLowerCase() || (!asAdmin && order.ownerId !== actor)) throw new OrderError('NOT_FOUND', 'Order not found.');
    return order;
  }
  async function command<T>(token: string, name: string, request: unknown): Promise<T> {
    await identity(token);
    return rest<T>(token, `rpc/${name}`, { request });
  }
  return {
    createPendingOrder: (token, request) => command<PendingOrderReceipt>(token, 'riris_create_pending_order', request),
    readPendingOrder: async (token, id) => pending(await read(token, id)),
    readOrderForQuote: async (token, id) => {
      const order = await read(token, id, true);
      return { ...pending(order), quotedBy: order.quotedBy, quotedAt: order.quotedAt };
    },
    readOrderStatus: async (token, id) => {
      const order = await read(token, id);
      return { ...order, paymentStatus: order.paymentStatus as 'pending' | 'paid',
        fulfillmentStatus: order.fulfillmentStatus as 'pending' | 'processing' | 'shipped' | 'delivered' | 'cancelled' };
    },
    confirmFinalQuote: (token, request) => command<QuoteSnapshot & { orderId: string; currency: 'NGN' }>(token, 'riris_confirm_delivery_quote', request),
    verifyManualPayment: (token, request) => command<{ orderId: string; paymentStatus: 'paid'; verifiedAt: string }>(token, 'riris_verify_bank_payment', request),
    listAdminOrders: async token => { await admin(token); return (await rest<Row[]>(token, 'orders?select=*&order=created_at.desc&limit=100')).map(mapOrder); },
    readHistory: async (token, id) => {
      await admin(token);
      if (!uuid.test(id)) throw new OrderError('INVALID_REQUEST', 'Invalid order ID.');
      // Migration 005 is separately approved; absence yields an honest 503.
      return rest<unknown[]>(token, 'rpc/riris_admin_order_history', { requested_order_id: id });
    },
    revenue: async token => {
      await admin(token);
      let total = 0, count = 0;
      for (let offset = 0; ; offset += 500) {
        const rows = await rest<Row[]>(token, `payments?select=amount_minor&status=eq.paid&order=id&limit=500&offset=${offset}`);
        for (const row of rows) {
          const amount = Number(row.amount_minor);
          if (!Number.isSafeInteger(amount) || amount <= 0 || !Number.isSafeInteger(total + amount)) throw new OrderError('UNAVAILABLE', 'Invalid payment amount.');
          total += amount; count++;
        }
        if (rows.length < 500) break;
        if (offset >= 49500) throw new OrderError('UNAVAILABLE', 'Revenue requires a reviewed aggregation endpoint.');
      }
      await admin(token);
      return { verifiedRevenueMinor: total, paymentCount: count };
    },
  };
}
