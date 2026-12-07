import test from 'node:test';
import assert from 'node:assert/strict';
import { ngnToMinor } from '../src/lib/adminAmounts.ts';
import { checkoutAttempt, completeCheckoutAttempt } from '../src/lib/checkoutAttempt.ts';
import { savedOrderEnvironment } from '../src/lib/savedOrderEnvironment.ts';
import { createSupabaseOrderApplication } from '../../server/src/supabaseOrders.ts';
import { createOrderApi } from '../../server/src/orderApi.ts';
const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const O = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const env = { APP_ENV: 'development', SUPABASE_URL: 'https://vzrixfhcicogwgvlwrhi.supabase.co', EXPECTED_SUPABASE_PROJECT_REF: 'vzrixfhcicogwgvlwrhi', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_synthetic' };
const response = (body, status = 200) => new Response(JSON.stringify(body), { status });
function fixture(options = {}) {
  const calls = [];
  const transport = async (url, init) => {
    const u = new URL(url); assert.equal(u.origin, env.SUPABASE_URL);
    assert.equal(init.headers.apikey, env.SUPABASE_PUBLISHABLE_KEY);
    assert.equal(init.headers.Authorization, 'Bearer synthetic');
    assert.equal(init.redirect, 'error');
    calls.push({ path: u.pathname, search: u.search, body: init.body && JSON.parse(init.body), method: init.method });
    if (u.pathname === '/auth/v1/user') return response(options.guest ? {} : { id: A, aud: 'authenticated' });
    if (u.pathname === '/rest/v1/users') return response([{ id: A, role: options.admin === false ? 'customer' : 'admin' }]);
    if (u.pathname === '/rest/v1/orders') return response([{ id: O, user_id: options.foreign ? B : A, currency: 'NGN', items: [], customer: {}, order_number: 'synthetic' }]);
    if (u.pathname === '/rest/v1/payments') { assert.equal(u.searchParams.get('status'), 'eq.paid'); return response([{ amount_minor: 1234 }, { amount_minor: 5678 }]); }
    if (u.pathname.startsWith('/rest/v1/rpc/')) {
      if (options.fail) throw new Error('Synthetic interrupted response');
      if (options.denied) return response({ code: '42501', message: 'FORBIDDEN' }, 403);
      return response(options.result || { persisted: true });
    }
    throw new Error('Unexpected test request');
  };
  return { calls, app: createSupabaseOrderApplication(env, transport) };
}
test('explicit NGN parsing distinguishes unset from zero and rejects rounding', () => {
  assert.equal(ngnToMinor('0'), 0); assert.equal(ngnToMinor('2500.05'), 250005);
  assert.equal(ngnToMinor(' 9.5 '), 950);
  for (const value of ['', ' ', '-1', '1e3', '1.001', 'NaN', '1,000', '01']) assert.throws(() => ngnToMinor(value));
});
test('retry keys survive reload, are account scoped and store no customer details', async () => {
  const values = new Map(); const storage = { getItem: k => values.get(k) || null, setItem: (k,v) => values.set(k,v) };
  const request = { customer: { name: 'PRIVATE SYNTHETIC NAME' }, items: [{ id: O, quantity: 1 }] };
  const key = await checkoutAttempt(storage, A, request);
  assert.equal(await checkoutAttempt(storage, A, request), key);
  assert.notEqual(await checkoutAttempt(storage, B, request), key);
  assert.notEqual(await checkoutAttempt(storage, A, { ...request, items: [] }), key);
  const otherKey = await checkoutAttempt(storage, B, request);
  completeCheckoutAttempt(storage, A, key);
  assert.equal(await checkoutAttempt(storage, B, request), otherKey);
  assert.notEqual(await checkoutAttempt(storage, A, request), key);
  assert.ok(!JSON.stringify([...values]).includes('PRIVATE SYNTHETIC NAME'));
  await assert.rejects(checkoutAttempt({ ...storage, getItem: () => '{bad' }, A, request), /retry key/);
});
test('saved-order activation is off by default and limited to pinned isolated loopback', () => {
  assert.equal(savedOrderEnvironment({}, 'production').enabled, false);
  const e = { VITE_SAVED_ORDER_CHECKOUT: 'true', VITE_APP_ENV: 'development', VITE_EXPECTED_SUPABASE_PROJECT_REF: 'vzrixfhcicogwgvlwrhi', VITE_SUPABASE_URL: env.SUPABASE_URL, VITE_ORDER_API_URL: 'http://127.0.0.1:5181' };
  assert.equal(savedOrderEnvironment(e, 'isolated').enabled, true);
  for (const mode of ['production','staging','development']) assert.throws(() => savedOrderEnvironment(e, mode));
  assert.throws(() => savedOrderEnvironment({ ...e, VITE_SUPABASE_URL: 'https://zsbsvlizuisbjnbtyezq.supabase.co' }, 'isolated'));
});
test('order mutation is exactly one authenticated RPC, never sequential inserts', async () => {
  const { app, calls } = fixture();
  const request = { idempotencyKey: O, items: [], customer: {} };
  await app.createPendingOrder('synthetic', request);
  assert.deepEqual(calls.map(c => c.path), ['/auth/v1/user','/rest/v1/rpc/riris_create_pending_order']);
  assert.deepEqual(calls[1].body, { request });
});
test('uncertain mutation fails without automatic retry or fabricated receipt', async () => {
  const { app, calls } = fixture({ fail: true });
  await assert.rejects(app.createPendingOrder('synthetic', {}), e => e.code === 'UNAVAILABLE');
  assert.equal(calls.filter(c => c.method === 'POST').length, 1);
});
test('RPC permissions propagate and foreign owner results are rejected', async () => {
  await assert.rejects(fixture({ denied: true }).app.confirmFinalQuote('synthetic', {}), e => e.code === 'FORBIDDEN');
  await assert.rejects(fixture({ foreign: true }).app.readOrderStatus('synthetic', O), e => e.code === 'NOT_FOUND');
});
test('admin listing and audit history require current database role', async () => {
  for (const operation of [app => app.listAdminOrders('synthetic'), app => app.readHistory('synthetic', O)]) {
    const { app, calls } = fixture({ admin: false });
    await assert.rejects(operation(app), e => e.code === 'FORBIDDEN');
    assert.equal(calls.some(c => c.path.includes('orders') || c.path.includes('history')), false);
  }
});
test('revenue sums verified payment minor units and rechecks administrator authority', async () => {
  const { app, calls } = fixture();
  assert.deepEqual(await app.revenue('synthetic'), { verifiedRevenueMinor: 6912, paymentCount: 2 });
  assert.equal(calls.filter(c => c.path === '/rest/v1/users').length, 2);
});
test('API composes trusted adapter, requires auth/origin and bounds requests', async () => {
  const { app, calls } = fixture();
  const api = createOrderApi({ enabled: true, environment: env, allowedOrigins: ['http://127.0.0.1:5173'],
    application: app, authenticate: async token => token === 'synthetic' ? { customerId: A } : null, consumeLimit: async () => true });
  const request = (headers = {}, body = '{}') => new Request('http://127.0.0.1:5181/api/orders', { method: 'POST', headers: { Origin: 'http://127.0.0.1:5173', Authorization: 'Bearer synthetic', 'Content-Type': 'application/json', ...headers }, body });
  assert.equal((await api(request(), { ingressKey: 'loopback' })).status, 200);
  const count = calls.length;
  assert.equal((await api(request({ Origin: 'https://unexpected.invalid' }), { ingressKey: 'loopback' })).status, 403);
  assert.equal((await api(request({ Authorization: '' }), { ingressKey: 'loopback' })).status, 401);
  assert.equal((await api(request({}, 'x'.repeat(65537)), { ingressKey: 'loopback' })).status, 413);
  assert.equal(calls.length, count);
});
