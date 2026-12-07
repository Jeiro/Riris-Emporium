import test from 'node:test';
import assert from 'node:assert/strict';
import { handlePreviewOrders } from '../api/order-service.ts';
import { savedOrderEnvironment } from '../src/lib/savedOrderEnvironment.ts';

const origin = 'https://riris-preview.example';
const ref = 'vzrixfhcicogwgvlwrhi';
const env = { NODE_ENV: 'production', VERCEL_ENV: 'preview', RIRIS_PREVIEW_ORDERS: 'true', RIRIS_STORE_ORIGIN: origin,
  APP_ENV: 'staging', EXPECTED_SUPABASE_PROJECT_REF: ref, SUPABASE_URL: `https://${ref}.supabase.co`,
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fixture' };
const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
function request(path, method, headers = {}) {
  return new Request(origin + '/api/order-service?' + new URLSearchParams({ route: path }), {
    method, headers: { Authorization: 'Bearer fixture', 'x-real-ip': '192.0.2.1', ...headers },
    ...(method === 'POST' ? { body: '{}'} : {}),
  });
}
const never = () => assert.fail('Unexpected network or quota call');
test('preview checkout is same origin and does not accept a custom token destination', () => {
  const client = { VITE_DEPLOYMENT_CONTEXT: 'preview', VITE_APP_ENV: 'staging', VITE_SAVED_ORDER_CHECKOUT: 'true',
    VITE_EXPECTED_SUPABASE_PROJECT_REF: ref, VITE_SUPABASE_URL: env.SUPABASE_URL };
  assert.deepEqual(savedOrderEnvironment(client, 'production'), { enabled: true, apiUrl: '' });
  for (const change of [{ VITE_ORDER_API_URL: 'https://other.example' }, { VITE_DEPLOYMENT_CONTEXT: 'production' },
    { VITE_EXPECTED_SUPABASE_PROJECT_REF: 'other' }, { VITE_APP_ENV: 'production' }]) {
    assert.throws(() => savedOrderEnvironment({ ...client, ...change }, 'production'));
  }
});
test('preview host requires explicit activation and the exact staging project', async () => {
  for (const change of [{ NODE_ENV: 'development' }, { VERCEL_ENV: 'production' }, { APP_ENV: 'production' }, { RIRIS_PREVIEW_ORDERS: 'false' },
    { RIRIS_STORE_ORIGIN: 'https://other.example' }, { EXPECTED_SUPABASE_PROJECT_REF: 'other' }]) {
    const result = await handlePreviewOrders(request('/api/orders','POST'), { ...env, ...change }, never, never);
    assert.equal(result.status, 503);
  }
});
test('preview read accepts a same-origin browser GET and respects both quota checks', async () => {
  const keys = [];
  const transport = async url => {
    const path = new URL(url).pathname;
    if (path === '/auth/v1/user') return Response.json({ id, aud: 'authenticated' });
    if (path === '/rest/v1/users') return Response.json([{ id, role: 'admin' }]);
    if (path === '/rest/v1/orders') return Response.json([]);
    return never();
  };
  const reply = await handlePreviewOrders(request('/api/admin/orders', 'GET', { 'sec-fetch-site': 'same-origin' }), env,
    async (rule, { rateLimitKey, headers }) => {
      assert.equal(rule, 'riris-orders');
      assert.equal(headers.get('host'), new URL(origin).host);
      assert.equal(headers.has('authorization'), false);
      keys.push(rateLimitKey);
      return { rateLimited: false };
    }, transport);
  assert.equal(reply.status, 200); assert.deepEqual(await reply.json(), []);
  assert.deepEqual(keys, ['ingress:192.0.2.1', 'account:' + id]);
});
test('preview rejects untrusted origins, unavailable firewall rules and over-quota calls before data access', async () => {
  const missingOrigin = await handlePreviewOrders(request('/api/orders','POST', { 'sec-fetch-site': 'same-origin' }), env, never, never);
  assert.equal(missingOrigin.status, 403);
  const req = request('/api/orders', 'POST', { origin });
  assert.equal((await handlePreviewOrders(req, env, async () => ({ rateLimited: false, error: 'not-found' }), never)).status, 503);
  assert.equal((await handlePreviewOrders(req, env, async () => ({ rateLimited: true }), never)).status, 429);
});
