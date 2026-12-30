import test from 'node:test';
import assert from 'node:assert/strict';
import { fillItemImages } from '../src/lib/orderDetails.ts';
import { submitSavedOrder } from '../src/lib/savedOrderCheckout.ts';
import { fixture, request } from './fixtures/orderRepository.mjs';
import { adminUserRows } from '../src/lib/adminUsers.ts';
import { productWritePayload, storagePathFromPublicUrl } from '../src/lib/productPayload.ts';

const P = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', Q = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const A = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', B = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

test('order items without a stored photo get the product\'s current photo', () => {
  const items = [{ id: '1', productId: P, name: 'Pearl' }, { id: '2', productId: Q, name: 'Gone', image: 'https://x/kept.png' }, { id: '3', name: 'No id' }];
  const filled = fillItemImages(items, new Map([[P, 'https://x/pearl.png'], [Q, 'https://x/new.png']]));
  assert.equal(filled[0].image, 'https://x/pearl.png');
  assert.equal(filled[1].image, 'https://x/kept.png', 'a stored photo wins');
  assert.equal(filled[2].image, undefined);
});

test('a saved order empties the cart before WhatsApp opens; a failed clear never blocks it', async () => {
  const f = fixture(); const calls = [];
  const dep = { isCurrent: () => true, createPendingOrder: r => { calls.push('save'); return f.app.createPendingOrder('A', r); },
    open: () => { calls.push('open'); return {}; } };
  await submitSavedOrder(request(), { ...dep, afterSaved: async () => { calls.push('clear'); } });
  assert.deepEqual(calls, ['save', 'clear', 'open']);
  calls.length = 0;
  const result = await submitSavedOrder(request(), { ...dep, afterSaved: async () => { calls.push('clear'); throw new Error('network'); } });
  assert.deepEqual(calls, ['save', 'clear', 'open']); assert.ok(result.url);
  calls.length = 0;
  await assert.rejects(submitSavedOrder(request(), { ...dep, createPendingOrder: async () => { throw new Error('UNAVAILABLE'); },
    afterSaved: async () => { calls.push('clear'); } }));
  assert.deepEqual(calls, [], 'a failed save never empties the cart');
});

test('admin user rows use the stored name fields and real order totals', () => {
  const rows = adminUserRows(
    [{ id: A, email: 'a@x', name: 'Merhime', last_name: 'O', role: 'admin', created_at: '2026-03-05' },
     { id: B, email: 'b@x', name: null, last_name: null, role: 'customer', created_at: '2026-05-01' }],
    [{ ownerId: A, paymentStatus: 'paid', totalMinor: 600000 }, { ownerId: A, paymentStatus: 'pending', totalMinor: null }]);
  assert.equal(rows[0].firstName, 'Merhime'); assert.equal(rows[0].lastName, 'O');
  assert.equal(rows[0].orderCount, 2); assert.equal(rows[0].totalSpent, 6000, 'only verified payments count as spent');
  assert.equal(rows[1].firstName, ''); assert.equal(rows[1].orderCount, 0); assert.equal(rows[1].totalSpent, 0);
});

test('a compare-at price must be higher than the price when both are given', () => {
  assert.throws(() => productWritePayload({ price: 200, compareAtPrice: 150 }), /higher than the price/);
  assert.throws(() => productWritePayload({ price: 200, compareAtPrice: 200 }), /higher than the price/);
  assert.equal(productWritePayload({ price: 100, compareAtPrice: 150 }).compare_at_price, 150);
  assert.equal(productWritePayload({ compareAtPrice: 150 }).compare_at_price, 150);
});

test('only photos in our product-images bucket are cleaned up on product delete', () => {
  const base = 'https://zsbsvlizuisbjnbtyezq.supabase.co/storage/v1/object/public/product-images/';
  assert.equal(storagePathFromPublicUrl(base + 'products/1-a-IMG.jpeg'), 'products/1-a-IMG.jpeg');
  assert.equal(storagePathFromPublicUrl(base + 'products/a%20b.png'), 'products/a b.png');
  assert.equal(storagePathFromPublicUrl('https://example.com/products/x.png'), null);
  assert.equal(storagePathFromPublicUrl('https://x.supabase.co/storage/v1/object/public/other-bucket/x.png'), null);
  assert.equal(storagePathFromPublicUrl(undefined), null);
  assert.equal(storagePathFromPublicUrl(base + '../secret'), null);
});
