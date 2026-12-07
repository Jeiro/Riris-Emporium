import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
const hooks = registerHooks({ resolve(specifier, context, next) {
  if (specifier.startsWith('.') && context.parentURL) {
    const file = new URL(`${specifier}.ts`, context.parentURL);
    if (existsSync(file)) return next(file.href, context);
  }
  return next(specifier, context);
} });
const { validateClerkConfig } = await import('../src/auth/clerk/config.ts');
const { validatePublicConfig } = await import('../src/lib/publicConfig.ts');
const { createClerkSupabaseClient } = await import('../src/auth/clerk/supabaseClient.ts');
const { createClerkSessionController, accessDecision } = await import('../src/auth/clerk/sessionController.ts');
const { resolveStoreIdentity } = await import('../src/auth/clerk/storeIdentity.ts');
const { clerkReturnDestination } = await import('../src/auth/clerk/returnDestination.ts');
hooks.deregister();
const productionRef = 'zsbsvlizuisbjnbtyezq';
const pk = host => `pk_test_${Buffer.from(`${host}$`).toString('base64')}`;
const env = { VITE_SUPABASE_URL: 'https://abcdefghijklmnopqrst.supabase.co', VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY: 'sb_publishable_synthetic_only', VITE_CLERK_PUBLISHABLE_KEY: pk('synthetic-test.clerk.accounts.dev') };
const source = id => ({ isLoaded: true, isActive: true, userId: id, sessionId: `sess_${id}`, getToken: async () => `token_${id}` });
test('development requires all three public settings without echoing values', () => {
  assert.deepEqual(validateClerkConfig(env).issues, []);
  for (const name of Object.keys(env)) {
    const issues = validateClerkConfig({ ...env, [name]: '' }).issues;
    assert.ok(issues.some(issue => issue.includes(name)));
    for (const value of Object.values(env)) assert.ok(!issues.join().includes(value));
  }
});
test('production project normalized variants are rejected before any client or token request', () => {
  const session = createClerkSessionController();
  for (const url of [`https://${productionRef}.supabase.co`, `HTTPS://${productionRef.toUpperCase()}.SUPABASE.CO/`, `https://${productionRef}.supabase.co./`, `https://${productionRef}.supabase.co:443/`, `https://%7Asbsvlizuisbjnbtyezq.supabase.co/`, `https://${productionRef}.supabase.co/rest/v1/`, `https://api.${productionRef}.supabase.co`]) {
    assert.ok(validatePublicConfig({ ...env, VITE_SUPABASE_URL: url }, true).issues.some(issue => issue.includes('production')));
    assert.throws(() => createClerkSupabaseClient({ ...env, VITE_SUPABASE_URL: url }, session, () => { throw new Error('Fetch must not be called'); }), /configuration is unavailable/);
  }
});
test('development rejects proxies, credentials, noncanonical hosts, query/path and port overrides', () => {
  for (const url of ['https://proxy.invalid', 'http://abcdefghijklmnopqrst.supabase.co', 'https://abcdefghijklmnopqrst.supabase.co.evil.invalid', 'https://user:password@abcdefghijklmnopqrst.supabase.co', 'https://abcdefghijklmnopqrst.supabase.co:8443', 'https://abcdefghijklmnopqrst.supabase.co/rest/v1', 'https://abcdefghijklmnopqrst.supabase.co?target=other', 'not-a-url']) {
    const issues = validateClerkConfig({ ...env, VITE_SUPABASE_URL: url }).issues;
    assert.ok(issues.length); assert.ok(!issues.join().includes(url));
  }
});
test('Clerk live keys, wrong instance domains and privileged/mixed database keys are rejected', () => {
  for (const key of [env.VITE_CLERK_PUBLISHABLE_KEY.replace('pk_test_', 'pk_live_'), pk('clerk.store.invalid'), pk('fake.clerk.accounts.dev.evil.invalid'), 'sk_test_synthetic', 'pk_test_bad']) assert.ok(validateClerkConfig({ ...env, VITE_CLERK_PUBLISHABLE_KEY: key }).issues.length);
  for (const override of [{ VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY: 'sb_secret_synthetic' }, { VITE_SUPABASE_ANON_KEY: 'sb_publishable_other' }]) assert.ok(validateClerkConfig({ ...env, ...override }).issues.length);
});
test('pending Clerk session is not an authenticated store identity', async () => {
  const session = createClerkSessionController(); session.update(source('A')); const before = session.capture();
  session.update({ ...source('A'), isActive: false });
  assert.equal(accessDecision(session.getSnapshot()), 'login'); assert.equal(before.isCurrent(), false);
  assert.throws(() => session.capture()); assert.equal(await session.accessToken(), null);
});
test('guest/unverified/foreign UUID mappings fail closed without invented fallback', async () => {
  const session = createClerkSessionController(); let calls = 0;
  await assert.rejects(resolveStoreIdentity(session, async () => { calls++; return null; })); assert.equal(calls, 0);
  session.update(source('A'));
  for (const profile of [null, { id: 'A', clerk_subject: 'A' }, { id: '00000000-0000-4000-8000-000000000001', clerk_subject: 'B' }]) await assert.rejects(resolveStoreIdentity(session, async () => profile), /not ready/);
});
test('logout and account switches invalidate mapping and admin authority', async () => {
  const session = createClerkSessionController();session.update(source('A'));let finish;
  const pending = resolveStoreIdentity(session, () => new Promise(resolve => { finish = resolve; }));
  const snapshot = session.getSnapshot(); const admin = { userId: 'A', revision: snapshot.revision, role: 'admin' };
  session.update(source('B'));finish({ id: '00000000-0000-4000-8000-000000000001', clerk_subject: 'A' });
  await assert.rejects(pending, /account changed/); assert.equal(accessDecision(session.getSnapshot(), true, admin), 'deny');
  await session.logout(async () => {});assert.equal(accessDecision(session.getSnapshot(), true, admin), 'login');
});
test('native token callback captures current account and never uses a JWT template', async () => {
  const session = createClerkSessionController();const auth=[];
  const client = createClerkSupabaseClient(env, session, async (_url, options) => {
    auth.push(new Headers(options.headers).get('authorization'));
    return new Response('[]', { headers: { 'content-type': 'application/json' } });
  });
  for (const id of ['A','B']) { session.update(source(id)); assert.equal((await client.from('synthetic').select('*')).error, null); }
  assert.deepEqual(auth, ['Bearer token_A','Bearer token_B']);
});
test('safe Clerk return destinations preserve local intent and reject external/loop destinations', () => {
  assert.equal(clerkReturnDestination({ from: { pathname: '/checkout', search: '?source=cart', hash: '#summary' } }, ''), '/checkout?source=cart#summary');
  assert.equal(clerkReturnDestination(null, '?redirect=checkout'), '/checkout');
  assert.equal(clerkReturnDestination(null, '?redirect_url=https://evil.invalid'), '/');
  for (const path of ['https://evil.invalid','//evil.invalid','/\\evil.invalid','/\t/evil.invalid','/login/reset','/register','/%0a/evil']) assert.equal(clerkReturnDestination(null, `?redirect=${encodeURIComponent(path)}`), '/');
});
