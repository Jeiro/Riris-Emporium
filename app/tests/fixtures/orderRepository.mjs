// TEST ONLY. This map is not a database adapter, RLS implementation or production fallback.
import { createOrderApplication } from '../../../server/src/orders.ts';

export const ownerA = '00000000-0000-4000-8000-000000000001';
export const ownerB = '00000000-0000-4000-8000-000000000002';
export const admin = '00000000-0000-4000-8000-000000000003';
export const productId = '00000000-0000-4000-8000-000000000004';
export const key = '00000000-0000-4000-8000-000000000005';
export const paymentKey = '00000000-0000-4000-8000-000000000006';
export const customer = { firstName: 'Synthetic', lastName: 'Customer', email: 'buyer@example.invalid', phone: '+2348000000000', address: '1 Test Street', city: 'Test City', state: 'Test State', zipCode: '' };
export const request = () => ({ idempotencyKey: key, items: [{ productId, quantity: 2 }], customer: { ...customer } });

export function fixture() {
  let state = { orders: new Map(), events: [], products: [{ id: productId, name: 'Synthetic product', unitAmountMinor: 125050, stock: 10, available: true }] };
  let queue = Promise.resolve();
  const controls = { fail: '', adminAllowed: true, beforeCommit: null };
  const dependencies = {
    authenticate: async token => ({ A: { customerId: ownerA }, B: { customerId: ownerB }, ADMIN: { customerId: admin } })[token] || null,
    transaction(work) {
      const result = queue.then(async () => {
        const draft = structuredClone(state);
        const fail = stage => { if (controls.fail === stage) throw new Error('Synthetic SQL failure with private contact must not leak'); };
        const tx = {
          findOrderByKey: async (ownerId,key) => [...draft.orders.values()].find(o => o.ownerId === ownerId && o.idempotencyKey === key) || null,
          getOrderForUpdate: async id => draft.orders.get(id) || null,
          loadProducts: async ids => { fail('read'); return draft.products.filter(p => ids.includes(p.id)); },
          insertOrder: async header => { fail('header'); draft.orders.set(header.id,{ ...header,items: [] }); },
          insertOrderItems: async (id,items) => { fail('items'); draft.orders.get(id).items = items; },
          savePayment: async (order, revision) => { fail('payment'); if (draft.orders.get(order.id).revision !== revision) throw new Error('Conflict'); draft.orders.set(order.id,order); },
          saveQuote: async (order, revision) => { fail('quote'); if (draft.orders.get(order.id).revision !== revision) throw new Error('Conflict'); draft.orders.set(order.id,order); },
          findQuoteEvent: async (actorId,key) => draft.events.find(e => e.action === 'quote.confirmed' && e.actorId === actorId && e.idempotencyKey === key) || null,
          isAdministrator: async id => id === admin && controls.adminAllowed,
          findPaymentEvent: async (actorId,key) => draft.events.find(e => e.action === 'payment.verified' && e.actorId === actorId && e.idempotencyKey === key) || null,
          appendAudit: async event => { fail('audit'); draft.events.push(event); },
        };
        const value = await work(tx);
        if (controls.beforeCommit) await controls.beforeCommit();
        fail('commit');
        state = draft;
        return value;
      });
      queue = result.catch(() => {});
      return result;
    },
  };
  return { app: createOrderApplication(dependencies), dependencies, controls, state: () => state };
}

export function verification(order, overrides = {}) {
  return { orderId: order.id, expectedRevision: order.revision, expectedQuoteRevision: order.quoteRevision, idempotencyKey: paymentKey,
    amountMinor: order.totalMinor ?? order.subtotalMinor, currency: 'NGN', bankCreditConfirmed: true,
    transactionReference: 'SYNTHETIC-BANK-REFERENCE', ...overrides };
}

export async function confirmedOrder(f, deliveryMinor = 0) {
  const order = await f.app.createPendingOrder('A',request());
  await f.app.confirmFinalQuote('ADMIN',{orderId:order.id,expectedRevision:order.revision,
    idempotencyKey:crypto.randomUUID(),currency:'NGN',deliveryMinor,reason:'Synthetic delivery agreement',customerInformed:true});
  return f.app.readPendingOrder('A',order.id);
}
