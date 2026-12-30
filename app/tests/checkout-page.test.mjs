import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const checkout = readFileSync(new URL('../src/pages/Checkout.tsx', import.meta.url), 'utf8');
const repoRoot = fileURLToPath(new URL('../../', import.meta.url));

test('checkout has the new headings, wording and kept messages', () => {
  for (const text of [
    'Delivery details', '>Payment<', 'Bank transfer via WhatsApp',
    'Our team sends the final total and bank account details on WhatsApp',
    'Delivery is arranged with you on WhatsApp.', '<BagLine', '(required)',
    'Checkout unavailable', 'Retry', 'Loading cart…', 'WHATSAPP_CHECKOUT_NOTICE',
    'mainStore || savedOrderConfig.enabled', "'Order via WhatsApp'", "'Saving order…'", "'Order saved'",
  ]) assert.ok(checkout.includes(text), `missing: ${text}`);
});

test('every field keeps its id and name', () => {
  for (const f of ['firstName', 'lastName', 'email', 'phone', 'address', 'city', 'state']) {
    assert.ok(checkout.includes(`id="${f}"`), `id ${f}`);
    assert.ok(checkout.includes(`name="${f}"`), `name ${f}`);
  }
});

test('old wording, tiny text and low-contrast colour are gone', () => {
  for (const text of ['Shipping Information', 'Payment method', 'QTY:', 'text-[9px]', 'text-[10px]', 'text-[#A67B5B]'])
    assert.ok(!checkout.includes(text), `still has: ${text}`);
});

test('every required input is labelled (required)', () => {
  const inputs = (checkout.match(/^\s*required\s*$|\srequired(?=[\s/>])/gm) || []).length;
  const labels = (checkout.match(/\(required\)<\/span>/g) || []).length;
  assert.equal(inputs, 6);
  assert.equal(labels, inputs);
});

let main = null;
try { main = execFileSync('git', ['show', 'main:app/src/pages/Checkout.tsx'], { cwd: repoRoot }).toString('utf8'); } catch { main = null; }
const slice = (s) => s.slice(s.indexOf('const handleSubmit'), s.indexOf('if (cartLoading)'));

test('submit logic is byte-identical to main', { skip: main === null ? 'git unavailable' : false }, () => {
  assert.ok(slice(main).length > 500);
  assert.equal(slice(checkout), slice(main));
});
