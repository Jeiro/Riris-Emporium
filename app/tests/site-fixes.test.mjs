import test from 'node:test';
import assert from 'node:assert/strict';
import { priceCartLines, cartUnitCount, atStockLimit } from '../src/lib/cartCalculations.ts';
import { needsReverification } from '../src/lib/authEvents.ts';

const P = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', Q = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

test('priced cart lines carry current stock so the cart can cap quantity', () => {
  const { items } = priceCartLines([{ productId: P, quantity: 1, name: '', image: '', price: 0 }],
    [{ id: P, name: 'Necklace', price: 4500, stock: 1 }]);
  assert.equal(items[0].stock, 1);
  assert.equal(atStockLimit(items[0]), true);
  assert.equal(atStockLimit({ quantity: 1, stock: 3 }), false);
  assert.equal(atStockLimit({ quantity: 1 }), false, 'unknown stock never blocks');
});

test('cart item count is the number of units, not lines', () => {
  assert.equal(cartUnitCount([{ quantity: 2 }, { quantity: 1 }]), 3);
  assert.equal(cartUnitCount([]), 0);
});

test('token refreshes and repeat sign-ins for the verified account do not re-verify', () => {
  const verified = { userId: P, isLoading: false, error: null };
  assert.equal(needsReverification('TOKEN_REFRESHED', P, verified), false);
  // Mid-verification (state cleared) a refresh must still not restart verification: this was the loop.
  assert.equal(needsReverification('TOKEN_REFRESHED', P, { userId: null, isLoading: true, error: null }), false);
  assert.equal(needsReverification('INITIAL_SESSION', P, { userId: null, isLoading: true, error: null }), false);
  assert.equal(needsReverification('SIGNED_IN', P, verified), false);
  assert.equal(needsReverification('USER_UPDATED', P, verified), false);
});

test('account changes, sign-out and unverified sign-ins still re-verify', () => {
  const verified = { userId: P, isLoading: false, error: null };
  assert.equal(needsReverification('SIGNED_IN', Q, verified), true);
  assert.equal(needsReverification('SIGNED_OUT', null, verified), true);
  assert.equal(needsReverification('SIGNED_IN', P, { userId: null, isLoading: false, error: null }), true);
  assert.equal(needsReverification('SIGNED_IN', P, { userId: P, isLoading: false, error: 'failed' }), true);
});
