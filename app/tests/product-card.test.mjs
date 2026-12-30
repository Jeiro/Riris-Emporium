import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cardPhoto, initialOf } from '../src/lib/productCardView.ts';

const read = (p) => readFileSync(new URL(`../src/components/product/${p}`, import.meta.url), 'utf8');

test('cardPhoto picks the first non-blank images entry', () => {
  assert.equal(cardPhoto({ images: ['', 'https://x/b.webp'] }), 'https://x/b.webp');
});
test('cardPhoto falls back to the legacy image', () => {
  assert.equal(cardPhoto({ images: [], image: 'https://x/a.webp' }), 'https://x/a.webp');
});
test('cardPhoto returns null when nothing usable', () => {
  assert.equal(cardPhoto({ images: ['  '] }), null);
  assert.equal(cardPhoto({}), null);
});
test('initialOf', () => {
  assert.equal(initialOf('pearl necklace'), 'P');
  assert.equal(initialOf(''), 'R');
  assert.equal(initialOf(undefined), 'R');
});

test('ProductCard source rules', () => {
  const src = read('ProductCard.tsx');
  assert.ok(!src.includes('unsplash.com'));
  assert.ok(!/\bStar\b/.test(src));
  assert.ok(!src.includes('isHovered'));
  assert.ok(src.includes('onError'));
  assert.ok(src.includes('[@media(hover:hover)]'));
  assert.ok(src.includes('lift'));
  assert.ok(src.includes('motion-safe:group-hover:scale-105'));
  assert.ok(!/(?<!motion-safe:)group-hover:scale-105/.test(src));
});

test('ProductGrid uses two columns on phones', () => {
  assert.ok(read('ProductGrid.tsx').includes('grid-cols-2'));
});

test('hover-revealed card buttons also reveal on keyboard focus', () => {
  const src = read('ProductCard.tsx');
  assert.ok(src.includes('[@media(hover:hover)]:group-focus-within:opacity-100'));
});
