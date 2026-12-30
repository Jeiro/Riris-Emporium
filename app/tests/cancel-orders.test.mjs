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
