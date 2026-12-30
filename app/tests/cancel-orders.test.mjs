import test from 'node:test';
import assert from 'node:assert/strict';
import { CANCEL_REASONS, canCancel, canHide, staffCancelReason, cancelErrorMessage } from '../src/lib/orderCancellation.ts';

test('only unpaid, unshipped orders can be cancelled', () => {
  assert.equal(canCancel({ paymentStatus: 'pending', fulfillmentStatus: 'pending' }), true);
  assert.equal(canCancel({ paymentStatus: 'paid', fulfillmentStatus: 'pending' }), false);
  assert.equal(canCancel({ paymentStatus: 'paid', fulfillmentStatus: 'processing' }), false);
  assert.equal(canCancel({ paymentStatus: 'pending', fulfillmentStatus: 'cancelled' }), false);
  assert.equal(canCancel({ paymentStatus: 'pending' }), false, 'unknown fulfillment never offers cancel');
  assert.equal(canCancel({}), false);
});

test('only cancelled orders can be removed from the list', () => {
  assert.equal(canHide({ fulfillmentStatus: 'cancelled' }), true);
  for (const status of ['pending', 'processing', 'shipped', 'delivered', undefined]) {
    assert.equal(canHide({ fulfillmentStatus: status }), false);
  }
});

test('staff cancel reasons come from the agreed list', () => {
  assert.deepEqual([...CANCEL_REASONS], ['Customer changed mind', 'Item not available', 'Customer not reachable', 'Test order', 'Other']);
  assert.equal(staffCancelReason('Test order', ''), 'Test order');
  assert.equal(staffCancelReason('Other', '  dup order '), 'Other: dup order');
  assert.throws(() => staffCancelReason('Other', '  '), /Add a short note for "Other"\./);
  assert.equal(staffCancelReason('Other', 'x'.repeat(400)).length, 300);
  assert.throws(() => staffCancelReason('Not a reason', ''), /Choose a reason/);
});

test('cancel errors read as plain advice', () => {
  assert.equal(cancelErrorMessage('INVALID_TRANSITION'),
    'This order can no longer be cancelled: it may have been paid or already cancelled. Refresh to see its latest status.');
  assert.equal(cancelErrorMessage('CONFLICT'), 'This order changed. Refresh and try again.');
  assert.equal(cancelErrorMessage('NOT_FOUND'), 'Order not found.');
  assert.equal(cancelErrorMessage('SOMETHING_ELSE'), 'The order could not be updated. Refresh and try again.');
});

import { readFileSync } from 'node:fs';
import { attemptKeys } from '../src/lib/orderCancellation.ts';
const source = path => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8');

test('every order list the customer or dashboard shows leaves out hidden orders', () => {
  for (const path of ['pages/UserOrders.tsx', 'pages/admin/Dashboard.tsx']) {
    const reads = source(path).match(/\.from\('orders'\)/g)?.length ?? 0;
    const filtered = source(path).match(/\.is\('hidden_at', null\)/g)?.length ?? 0;
    assert.ok(reads > 0, path);
    assert.equal(filtered, reads, `${path}: ${reads} order queries, ${filtered} hide hidden orders`);
  }
});

test('a retried cancel or remove reuses its key; a new action gets a new one', () => {
  const keys = attemptKeys();
  const first = keys.for('cancel:o1:2:Test order');
  assert.match(first, /^[0-9a-f-]{36}$/);
  assert.equal(keys.for('cancel:o1:2:Test order'), first, 'retry of the same click');
  assert.notEqual(keys.for('cancel:o1:2:Other: dup'), first, 'different reason is a different action');
  keys.done('cancel:o1:2:Test order');
  assert.notEqual(keys.for('cancel:o1:2:Test order'), first, 'after success a later action is new');
});

test('customer cancel is refused on preview links like other store writes', () => {
  const body = source('services/orderService.ts').split('cancelOrder:')[1].split('\n  },')[0];
  assert.match(body, /assertStoreWritable\(\)/);
});
