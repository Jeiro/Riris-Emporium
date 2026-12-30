import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
const drawer = src('components/cart/CartDrawer.tsx');
const page = src('pages/Cart.tsx');
const line = src('components/cart/BagLine.tsx');
const css = src('index.css');

const BARE_ANIMATE = /(?<!motion-safe:)animate-(fade-in|slide-in-right)/;

test('bare-animate regex tells bare from motion-safe', () => {
  assert.ok(BARE_ANIMATE.test('"animate-fade-in"'));
  assert.ok(!BARE_ANIMATE.test('"motion-safe:animate-fade-in"'));
});

test('drawer has the dialog semantics and new wording', () => {
  for (const n of [
    'role="dialog"', 'aria-modal="true"', 'aria-label="Your bag"', 'Your bag (',
    'aria-label="Close bag"', 'Go to checkout', 'Keep shopping', 'Your bag is empty',
    'Browse pieces', 'Sign in to see your bag', 'Delivery is arranged with you on WhatsApp.',
    '<BagLine', 'document.activeElement', 'useLocation', 'motion-safe:animate-',
    'Loading cart…', 'Retry', 'rrSlideInRight',
  ]) assert.ok(drawer.includes(n), `drawer missing ${n}`);
  assert.match(drawer, /const\s+\w+\s*=\s*document\.body\.style\.overflow/);
  assert.match(drawer, /document\.body\.style\.overflow\s*=\s*(?!'')\w+/);
  assert.ok(!/overflow\s*=\s*''/.test(drawer));
  assert.ok(css.includes('@keyframes rrSlideInRight'));
});

test('drawer drops old wording, low-contrast text and bare animations', () => {
  for (const n of ['Your Cart', 'Proceed to Checkout', 'Start Shopping', 'text-[#A67B5B]'])
    assert.ok(!drawer.includes(n), `drawer still has ${n}`);
  assert.ok(!BARE_ANIMATE.test(drawer));
});

test('bag page has new wording and BagLine', () => {
  for (const n of [
    'Your bag', 'bagCountLabel(', '<BagLine', 'Go to checkout', 'Keep shopping',
    'Your bag is empty', 'Browse pieces', 'Delivery is arranged with you on WhatsApp.',
    'Cart unavailable', 'Retry', 'aria-label="Go back"',
  ]) assert.ok(page.includes(n), `page missing ${n}`);
  for (const n of ['unsplash', 'Shopping Cart', 'Your Cart is Empty', 'text-[#A67B5B]', 'Proceed to Checkout'])
    assert.ok(!page.includes(n), `page still has ${n}`);
});

test('BagLine: thumbnail and name both link to the product, name tap target is 44px', () => {
  assert.equal(line.split('to={`/product/${').length - 1, 2);
  assert.ok(line.includes('min-h-11'));
  assert.match(line, /inline-block min-h-11 py-1/);
});

test('F1: lists stay on screen during a write and are keyed by stable id', () => {
  for (const [name, s] of [['drawer', drawer], ['page', page]]) {
    assert.ok(s.includes('isLoading && !cart'), `${name} must load only when there is no cart`);
    assert.ok(!s.includes('-${index}'), `${name} must not key lines by index`);
    assert.ok(s.includes('lineProductId(item.productId)'), `${name} key uses lineProductId`);
  }
  assert.ok(drawer.includes("item.variantId ?? ''"));
  assert.ok(page.includes("item.variantId ?? ''"));
});

test('F2: drawer traps Tab like the phone menu', () => {
  assert.ok(drawer.includes('nextFocusIndex('));
  assert.ok(drawer.includes("e.key !== 'Tab'"));
  assert.ok(drawer.includes('FOCUSABLE'));
});

test('F3: read-only BagLine does not link away', () => {
  assert.match(line, /editable \?\s*\(\s*<Link/);
  assert.equal((line.match(/<Link/g) ?? []).length, 2);
});

test('F5: buyer-facing toasts say bag, not cart', () => {
  for (const f of ['pages/ProductDetail.tsx', 'components/product/ProductCard.tsx']) {
    assert.ok(!/to cart/i.test(src(f)), `${f} still says "to cart"`);
  }
});
