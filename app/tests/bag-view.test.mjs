import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  bagLinePhoto,
  bagCountLabel,
  lineProductId,
  formatNaira,
} from '../src/lib/bagView.ts';

const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

test('bagLinePhoto', () => {
  assert.equal(bagLinePhoto({ image: 'https://x/a.webp' }), 'https://x/a.webp');
  assert.equal(bagLinePhoto({ image: '  ' }), null);
  assert.equal(bagLinePhoto({ image: '' }), null);
  assert.equal(bagLinePhoto({}), null);
});

test('bagCountLabel', () => {
  assert.equal(bagCountLabel(1), '1 piece');
  assert.equal(bagCountLabel(2), '2 pieces');
  assert.equal(bagCountLabel(0), '0 pieces');
});

test('lineProductId', () => {
  assert.equal(lineProductId('p1'), 'p1');
  assert.equal(lineProductId({ _id: 'p2' }), 'p2');
  assert.equal(lineProductId({ id: 'p3' }), 'p3');
});

test('formatNaira', () => {
  assert.equal(formatNaira(12000), '₦12,000');
});

test('BagLine source rules', () => {
  const s = src('components/cart/BagLine.tsx');
  for (const needle of [
    'bagLinePhoto(',
    'initialOf(',
    'onError=',
    'loading="lazy"',
    'decoding="async"',
    '`Decrease quantity of ${',
    '`Increase quantity of ${',
    '`Remove ${',
    'from bag',
    'min-w-0',
    'line-clamp-2',
    'Qty ',
    'to={`/product/${',
  ]) {
    assert.ok(s.includes(needle), `missing ${needle}`);
  }
  assert.ok(!s.includes('text-[#A67B5B]'));
});

test('no placeholder or stock images in the Task 1 scope', () => {
  for (const f of [
    'components/cart/BagLine.tsx',
    'components/cart/CartDrawer.tsx',
    'components/layout/SearchModal.tsx',
    'pages/ProductDetail.tsx',
  ]) {
    const s = src(f);
    assert.ok(!s.includes('placeholder-product'), `${f} placeholder`);
    assert.ok(!s.includes('unsplash.com'), `${f} unsplash`);
  }
});
