import type { OrderCustomer, OrderLineSnapshot, PendingOrderReceipt } from '../../app/src/lib/pendingOrderContract.ts';

// Prepared server application, not a deployed endpoint. No production adapter exists.
// Every dependency below belongs to a trusted server composition root, never request JSON.
export class OrderError extends Error {
  readonly code: string;
  constructor(code: string, message: string) { super(message); this.name = 'OrderError'; this.code = code; }
}
const invalid = () => new OrderError('INVALID_REQUEST', 'Please review the order details.');
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const maxAmount = 1_000_000_000_000; // Defensive limit in kobo, not an approved business limit.
function record(value: unknown, allowed: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid();
  if (Object.keys(value).some(key => !allowed.includes(key))) throw invalid();
  return value as Record<string, unknown>;
}
function text(value: unknown, max: number, optional = false) {
  if (optional && value === undefined) return '';
  if (typeof value !== 'string') throw invalid();
  const normalized = value.trim().replace(/\s+/g, ' ');
  if ((!optional && !normalized) || value.length > max || [...value].some(c => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)) throw invalid();
  return normalized;
}
function id(value: unknown) {
  if (typeof value !== 'string' || !uuid.test(value)) throw invalid();
  return value.toLowerCase();
}
function amount(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 || value > maxAmount) throw invalid();
  return value;
}
function customer(value: unknown): OrderCustomer {
  const data = record(value, ['firstName','lastName','email','phone','address','city','state','zipCode']);
  const result = {
    firstName: text(data.firstName, 80), lastName: text(data.lastName, 80, true),
    email: text(data.email, 254), phone: text(data.phone, 30), address: text(data.address, 300),
    city: text(data.city, 100), state: text(data.state, 100), zipCode: text(data.zipCode, 20, true),
  };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result.email)
    || !/^\+?\d{7,15}$/.test(result.phone.replace(/[ ()-]/g, ''))) throw invalid();
  return result;
}
function checkout(value: unknown) {
  const data = record(value, ['idempotencyKey','items','customer']);
  if (!Array.isArray(data.items) || !data.items.length || data.items.length > 100) throw invalid();
  const quantities = new Map<string, number>();
  for (const entry of data.items) {
    const line = record(entry, ['productId','quantity']);
    const productId = id(line.productId);
    if (typeof line.quantity !== 'number' || !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 9999) throw invalid();
    const quantity = (quantities.get(productId) || 0) + line.quantity;
    if (quantity > 9999) throw invalid();
    quantities.set(productId, quantity);
  }
  return { idempotencyKey: id(data.idempotencyKey), customer: customer(data.customer),
    items: [...quantities].sort(([a],[b]) => a.localeCompare(b)).map(([productId, quantity]) => ({ productId, quantity })) };
}
async function fingerprint(value: unknown) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(value)));
  return [...new Uint8Array(bytes)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}
export interface CatalogRecord {
  id: string; name: string; unitAmountMinor: number; available: boolean; stock: number;
}
export interface StoredOrder extends Omit<PendingOrderReceipt, 'paymentStatus' | 'fulfillmentStatus'> {
  ownerId: string; idempotencyKey: string; requestHash: string; createdAt: string; revision: number;
  paymentStatus: 'pending' | 'paid'; fulfillmentStatus: 'pending' | 'processing' | 'shipped' | 'delivered' | 'cancelled';
  verifiedBy: string | null; verifiedAt: string | null;
  quotedBy: string | null; quotedAt: string | null;
}
export interface PaymentAuditEvent {
  id: string; orderId: string; actorId: string; at: string;
  action: 'order.created' | 'payment.verified';
  fromPaymentStatus: 'pending' | null; toPaymentStatus: 'pending' | 'paid';
  idempotencyKey: string; requestHash: string;
  amountMinor: number; currency: 'NGN'; transactionReference: string | null;
  quoteRevision?: number; bankCreditConfirmed?: true;
}
export interface QuoteSnapshot {
  revision: number; quoteRevision: number; quoteStatus: 'awaiting_delivery_quote' | 'confirmed'; subtotalMinor: number;
  deliveryMinor: number | null; totalMinor: number | null; quotedBy: string | null; quotedAt: string | null;
}
export interface QuoteAuditEvent extends Omit<PaymentAuditEvent, 'action'> {
  action: 'quote.confirmed'; reason: string; customerInformed: true; before: QuoteSnapshot; after: QuoteSnapshot;
}
export type AuditEvent = PaymentAuditEvent | QuoteAuditEvent;
function quoteSnapshot(order: StoredOrder): QuoteSnapshot {
  return { revision: order.revision, quoteRevision: order.quoteRevision, quoteStatus: order.quoteStatus, subtotalMinor: order.subtotalMinor,
    deliveryMinor: order.deliveryMinor, totalMinor: order.totalMinor, quotedBy: order.quotedBy, quotedAt: order.quotedAt };
}
export interface OrderTransaction {
  findOrderByKey(ownerId: string, key: string): Promise<StoredOrder | null>;
  getOrderForUpdate(orderId: string): Promise<StoredOrder | null>;
  loadProducts(ids: string[]): Promise<CatalogRecord[]>;
  insertOrder(header: Omit<StoredOrder, 'items'>): Promise<void>;
  insertOrderItems(orderId: string, items: OrderLineSnapshot[]): Promise<void>;
  // Check revision and current state atomically; zero updated rows MUST reject.
  savePayment(order: StoredOrder, previousRevision: number): Promise<void>;
  isAdministrator(actorId: string): Promise<boolean>;
  findPaymentEvent(actorId: string, key: string): Promise<PaymentAuditEvent | null>;
  findQuoteEvent(actorId: string, key: string): Promise<QuoteAuditEvent | null>;
  // Lock/revision/state check and audit must share the same real transaction.
  saveQuote(order: StoredOrder, previousRevision: number): Promise<void>;
  appendAudit(event: AuditEvent): Promise<void>;
}
export interface OrderDependencies {
  // Verify token signature/issuer/expiry with the active provider, resolve stable UUID.
  // Never decode-and-trust claims or accept identity/admin authority from the request.
  authenticate(token: string): Promise<{ customerId: string } | null>;
  // REQUIRED: real atomic commit/rollback, idempotency uniqueness and row locking.
  // Resolve only AFTER commit. Independent REST inserts do not implement this contract.
  transaction<T>(work: (tx: OrderTransaction) => Promise<T>): Promise<T>;
}
function pendingReceipt(order: StoredOrder): PendingOrderReceipt {
  if (order.paymentStatus !== 'pending' || order.fulfillmentStatus !== 'pending') {
    throw new OrderError('ORDER_CHANGED', 'This order has changed. Review the saved order before continuing.');
  }
  // Allowlist response fields: never serialize the database record or audit metadata.
  return { id: order.id, reference: order.reference, currency: 'NGN', paymentStatus: 'pending', fulfillmentStatus: 'pending',
    quoteStatus: order.quoteStatus, revision: order.revision, quoteRevision: order.quoteRevision,
    subtotalMinor: order.subtotalMinor, deliveryMinor: order.deliveryMinor, totalMinor: order.totalMinor,
    items: order.items.map(item => ({ productId: item.productId, name: item.name, quantity: item.quantity,
      unitAmountMinor: item.unitAmountMinor, lineAmountMinor: item.lineAmountMinor })),
    customer: customer(order.customer) };
}

export function createOrderApplication(dependencies?: OrderDependencies) {
  async function execute<T>(token: string, operation: (actorId: string, deps: OrderDependencies) => Promise<T>): Promise<T> {
    if (!dependencies) throw new OrderError('UNAVAILABLE', 'Order services are not available yet.');
    if (typeof token !== 'string' || !token || token.length > 16384) throw new OrderError('UNAUTHENTICATED', 'Please sign in again.');
    try {
      const identity = await dependencies.authenticate(token);
      if (!identity || !uuid.test(identity.customerId)) throw new OrderError('UNAUTHENTICATED', 'Please sign in again.');
      return await operation(identity.customerId.toLowerCase(), dependencies);
    } catch (error) {
      if (error instanceof OrderError) throw error;
      // No raw SDK/SQL errors, tokens, contact details or request JSON in public errors.
      throw new OrderError('UNAVAILABLE', 'The operation could not be confirmed. Retry with the same request key.');
    }
  }
  return {
    createPendingOrder(token: string, request: unknown) {
      return execute(token, async (ownerId, deps) => {
        const input = checkout(request);
        const requestHash = await fingerprint(input);
        return deps.transaction(async tx => {
          const existing = await tx.findOrderByKey(ownerId, input.idempotencyKey);
          if (existing) {
            if (existing.ownerId !== ownerId || existing.requestHash !== requestHash) {
              throw new OrderError('CONFLICT', 'The request key has already been used for different order details.');
            }
            return pendingReceipt(existing);
          }
          const catalog = await tx.loadProducts(input.items.map(item => item.productId));
          const items = input.items.map(line => {
            const matches = catalog.filter(product => product.id === line.productId);
            const product = matches[0];
            if (matches.length !== 1 || !product || product.available !== true
              || !Number.isSafeInteger(product.stock) || product.stock < line.quantity) {
              throw new OrderError('PRODUCT_UNAVAILABLE', 'One or more products are unavailable. Review your cart.');
            }
            const unitAmountMinor = amount(product.unitAmountMinor);
            return { ...line, name: text(product.name, 200), unitAmountMinor, lineAmountMinor: amount(unitAmountMinor * line.quantity) };
          });
          const subtotalMinor = amount(items.reduce((sum, item) => sum + item.lineAmountMinor, 0));
          // Manual delivery policy: no final total or implied free delivery at creation.
          const orderId = crypto.randomUUID();
          const at = new Date().toISOString();
          const order: StoredOrder = { id: orderId, reference: `RE-${orderId.toUpperCase()}`, ownerId,
            idempotencyKey: input.idempotencyKey, requestHash, customer: input.customer, items,
            currency: 'NGN', paymentStatus: 'pending', fulfillmentStatus: 'pending', quoteStatus: 'awaiting_delivery_quote',
            subtotalMinor, deliveryMinor: null, totalMinor: null, revision: 1, quoteRevision: 0, createdAt: at,
            quotedBy: null, quotedAt: null, verifiedBy: null, verifiedAt: null };
          const { items: savedItems, ...header } = order;
          await tx.insertOrder(header);
          await tx.insertOrderItems(order.id, savedItems);
          await tx.appendAudit({ id: crypto.randomUUID(), orderId, actorId: ownerId, at, action: 'order.created',
            fromPaymentStatus: null, toPaymentStatus: 'pending',
            idempotencyKey: input.idempotencyKey, requestHash, amountMinor: subtotalMinor, currency: 'NGN', transactionReference: null, quoteRevision: 0 });
          return pendingReceipt(order);
        });
      });
    },
    readPendingOrder(token: string, orderId: string) {
      return execute(token, (ownerId, deps) => deps.transaction(async tx => {
        const requestedId = id(orderId);
        const order = await tx.getOrderForUpdate(requestedId);
        if (!order || order.id !== requestedId || order.ownerId !== ownerId) throw new OrderError('NOT_FOUND', 'Order not found.');
        return pendingReceipt(order);
      }));
    },
    readOrderForQuote(token: string, orderId: string) {
      return execute(token, (actorId, deps) => deps.transaction(async tx => {
        if (await tx.isAdministrator(actorId) !== true) throw new OrderError('FORBIDDEN', 'An authorized administrator is required.');
        const requestedId = id(orderId), order = await tx.getOrderForUpdate(requestedId);
        if (!order || order.id !== requestedId) throw new OrderError('NOT_FOUND', 'Order not found.');
        return { ...pendingReceipt(order), quotedBy: order.quotedBy, quotedAt: order.quotedAt };
      }));
    },
    readOrderStatus(token: string, orderId: string) {
      return execute(token, (ownerId, deps) => deps.transaction(async tx => {
        const requestedId = id(orderId), order = await tx.getOrderForUpdate(requestedId);
        if (!order || order.id !== requestedId || order.ownerId !== ownerId) throw new OrderError('NOT_FOUND', 'Order not found.');
        return { id: order.id, reference: order.reference, currency: order.currency, quoteStatus: order.quoteStatus,
          paymentStatus: order.paymentStatus, fulfillmentStatus: order.fulfillmentStatus, revision: order.revision,
          quoteRevision: order.quoteRevision, subtotalMinor: order.subtotalMinor, deliveryMinor: order.deliveryMinor, totalMinor: order.totalMinor };
      }));
    },
    confirmFinalQuote(token: string, request: unknown) {
      return execute(token, (actorId, deps) => deps.transaction(async tx => {
        if (await tx.isAdministrator(actorId) !== true) throw new OrderError('FORBIDDEN', 'Quote confirmation requires an authorized administrator.');
        const data = record(request, ['orderId','expectedRevision','idempotencyKey','deliveryMinor','currency','reason','customerInformed']);
        const orderId = id(data.orderId), key = id(data.idempotencyKey);
        if (data.currency !== 'NGN' || data.customerInformed !== true || typeof data.expectedRevision !== 'number'
          || !Number.isSafeInteger(data.expectedRevision) || data.expectedRevision < 1) throw invalid();
        // Every charge is explicit. Zero is a deliberate administrator decision, not a default.
        const deliveryMinor = amount(data.deliveryMinor);
        const reason = text(data.reason, 300);
        const requestHash = await fingerprint({ orderId, key, expectedRevision: data.expectedRevision, deliveryMinor, reason, customerInformed: true });
        const previous = await tx.findQuoteEvent(actorId, key);
        const order = await tx.getOrderForUpdate(orderId);
        if (!order || order.id !== orderId) throw new OrderError('NOT_FOUND', 'Order not found.');
        if (previous) {
          if (previous.actorId !== actorId || previous.orderId !== orderId || previous.requestHash !== requestHash) {
            throw new OrderError('CONFLICT', 'The request key has already been used for a different quote.');
          }
          const currentQuote = quoteSnapshot(order);
          if (order.paymentStatus !== 'pending' || order.fulfillmentStatus !== 'pending'
            || (Object.keys(currentQuote) as (keyof QuoteSnapshot)[]).some(field => currentQuote[field] !== previous.after[field])) {
            throw new OrderError('ORDER_CHANGED', 'The quote changed. Review the saved order.');
          }
          return { orderId, currency: 'NGN' as const, ...previous.after };
        }
        if (order.currency !== 'NGN' || order.paymentStatus !== 'pending' || order.fulfillmentStatus !== 'pending') {
          throw new OrderError('INVALID_TRANSITION', 'This order is not eligible for quote confirmation.');
        }
        if (order.revision !== data.expectedRevision) throw new OrderError('CONFLICT', 'This order changed. Refresh before confirming the quote.');
        // Confirm availability again, without silently repricing the saved merchandise snapshot.
        const catalog = await tx.loadProducts(order.items.map(item => item.productId));
        for (const item of order.items) {
          const matches = catalog.filter(product => product.id === item.productId);
          if (matches.length !== 1 || matches[0].available !== true || !Number.isSafeInteger(matches[0].stock)
            || matches[0].stock < item.quantity) throw new OrderError('PRODUCT_UNAVAILABLE', 'One or more products are unavailable. Review the order.');
        }
        const totalMinor = amount(amount(order.subtotalMinor) + deliveryMinor);
        if (!totalMinor || !Number.isSafeInteger(order.revision + 1) || !Number.isSafeInteger(order.quoteRevision + 1) || order.quoteRevision < 0) throw invalid();
        const at = new Date().toISOString();
        const updated: StoredOrder = { ...order, quoteStatus: 'confirmed', deliveryMinor, totalMinor,
          revision: order.revision + 1, quoteRevision: order.quoteRevision + 1, quotedBy: actorId, quotedAt: at };
        await tx.saveQuote(updated, order.revision);
        await tx.appendAudit({ id: crypto.randomUUID(), orderId, actorId, at, action: 'quote.confirmed',
          fromPaymentStatus: 'pending', toPaymentStatus: 'pending', idempotencyKey: key, requestHash,
          amountMinor: totalMinor, currency: 'NGN', transactionReference: null, reason, customerInformed: true,
          before: quoteSnapshot(order), after: quoteSnapshot(updated) });
        return { orderId, currency: 'NGN' as const, ...quoteSnapshot(updated) };
      }));
    },
    verifyManualPayment(token: string, request: unknown) {
      return execute(token, (actorId, deps) => deps.transaction(async tx => {
        // Recheck trusted authority on EVERY request, including idempotent retries.
        if (await tx.isAdministrator(actorId) !== true) throw new OrderError('FORBIDDEN', 'Payment verification requires an authorized administrator.');
        const data = record(request, ['orderId','expectedRevision','expectedQuoteRevision','idempotencyKey','amountMinor','currency','bankCreditConfirmed','transactionReference']);
        const orderId = id(data.orderId), key = id(data.idempotencyKey);
        if (data.currency !== 'NGN' || data.bankCreditConfirmed !== true
          || typeof data.expectedRevision !== 'number' || !Number.isSafeInteger(data.expectedRevision) || data.expectedRevision < 1
          || typeof data.expectedQuoteRevision !== 'number' || !Number.isSafeInteger(data.expectedQuoteRevision) || data.expectedQuoteRevision < 0) throw invalid();
        const received = amount(data.amountMinor);
        const transactionReference = text(data.transactionReference, 120, true) || null;
        const requestHash = await fingerprint({ orderId, key, received, transactionReference, expectedRevision: data.expectedRevision, expectedQuoteRevision: data.expectedQuoteRevision });
        const previous = await tx.findPaymentEvent(actorId, key);
        if (previous) {
          if (previous.requestHash !== requestHash || previous.orderId !== orderId || previous.actorId !== actorId) {
            throw new OrderError('CONFLICT', 'The request key has already been used for a different verification.');
          }
          const current = await tx.getOrderForUpdate(orderId);
          if (!current || current.id !== orderId || current.paymentStatus !== 'paid' || current.verifiedAt !== previous.at || current.verifiedBy !== actorId || current.quoteRevision !== data.expectedQuoteRevision || current.totalMinor !== received
            || previous.quoteRevision !== data.expectedQuoteRevision || previous.amountMinor !== received) {
            throw new OrderError('ORDER_CHANGED', 'The payment record changed. Review the saved order.');
          }
          return { orderId, paymentStatus: 'paid' as const, verifiedAt: previous.at };
        }
        const order = await tx.getOrderForUpdate(orderId);
        if (!order || order.id !== orderId) throw new OrderError('NOT_FOUND', 'Order not found.');
        if (order.currency !== 'NGN' || order.paymentStatus !== 'pending' || order.fulfillmentStatus !== 'pending' || order.quoteStatus !== 'confirmed' || order.deliveryMinor === null || order.totalMinor === null
          || !order.quotedBy || !order.quotedAt || order.quoteRevision < 1) {
          throw new OrderError('INVALID_TRANSITION', 'This order is not eligible for payment verification.');
        }
        if (order.revision !== data.expectedRevision || order.quoteRevision !== data.expectedQuoteRevision) throw new OrderError('CONFLICT', 'This order changed. Refresh before verifying payment.');
        if (order.totalMinor !== amount(order.subtotalMinor) + amount(order.deliveryMinor)) throw invalid();
        if (!received || received !== amount(order.totalMinor)) throw new OrderError('AMOUNT_MISMATCH', 'The received amount must match the confirmed order total.');
        const at = new Date().toISOString();
        await tx.savePayment({ ...order, paymentStatus: 'paid', verifiedBy: actorId, verifiedAt: at, revision: order.revision + 1 }, order.revision);
        await tx.appendAudit({ id: crypto.randomUUID(), orderId, actorId, at, action: 'payment.verified',
          fromPaymentStatus: 'pending', toPaymentStatus: 'paid',
          idempotencyKey: key, requestHash, amountMinor: received, currency: 'NGN', transactionReference, quoteRevision: order.quoteRevision, bankCreditConfirmed: true });
        return { orderId, paymentStatus: 'paid' as const, verifiedAt: at };
      }));
    },
  };
}
