import test from 'node:test';
import assert from 'node:assert/strict';
import { validatePublicConfig } from '../src/lib/publicConfig.ts';
import { assertStoreWritable, PREVIEW_READ_ONLY_MESSAGE } from '../src/lib/previewWrites.ts';

const live = { VITE_SUPABASE_URL: 'https://zsbsvlizuisbjnbtyezq.supabase.co',
  VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY: 'sb_publishable_synthetic', VITE_DEPLOYMENT_CONTEXT: 'preview' };

test('a Vercel preview may build against the live project with production scope', () => {
  assert.deepEqual(validatePublicConfig(live, false, 'preview').issues, []);
  assert.deepEqual(validatePublicConfig({ ...live, VITE_APP_ENV: 'production' }, false, 'preview').issues, []);
  assert.deepEqual(validatePublicConfig({ ...live, VITE_EXPECTED_SUPABASE_PROJECT_REF: 'zsbsvlizuisbjnbtyezq' }, false, 'preview').issues, []);
});

test('a live-data preview rejects mixed or ambiguous settings', () => {
  for (const overrides of [{ VITE_APP_ENV: 'staging' }, { VITE_APP_ENV: 'development' },
    { VITE_EXPECTED_SUPABASE_PROJECT_REF: 'abcdefghijklmnopqrst' }, { VITE_SAVED_ORDER_CHECKOUT: 'true' },
    { VITE_SUPABASE_URL: 'https://zsbsvlizuisbjnbtyezq.supabase.co/extra' }]) {
    assert.ok(validatePublicConfig({ ...live, ...overrides }, false, 'preview').issues.length, JSON.stringify(overrides));
  }
});

test('staging and isolated builds still may not use the live project', () => {
  for (const context of ['staging', 'isolated']) {
    assert.ok(validatePublicConfig({ ...live, VITE_DEPLOYMENT_CONTEXT: context }, false, context).issues.length, context);
  }
});

test('staff writes are refused on live-data previews and allowed elsewhere', () => {
  assert.throws(() => assertStoreWritable(true), { message: PREVIEW_READ_ONLY_MESSAGE });
  assert.doesNotThrow(() => assertStoreWritable(false));
});
