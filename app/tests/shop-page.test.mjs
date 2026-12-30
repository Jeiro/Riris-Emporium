import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { shopChips, withCategory } from '../src/lib/shopView.ts';

const tiles = [
  { name: 'Pearl necklace', href: '', image: null, count: 3 },
  { name: 'Engraved jewelry', href: '', image: null, count: 1 },
  { name: 'Jean chain', href: '', image: null, count: 1 },
];

test('shopChips: All first with the total, then one chip per tile, only the active one lit', () => {
  const chips = shopChips(tiles, 'Pearl necklace');
  assert.deepEqual(chips.map((c) => c.label), ['All', 'Pearl necklace', 'Engraved jewelry', 'Jean chain']);
  assert.equal(chips[0].count, 5);
  assert.equal(chips[0].category, undefined);
  assert.deepEqual(chips.map((c) => c.active), [false, true, false, false]);
});

test('shopChips: no categories and none chosen gives only an active All', () => {
  assert.deepEqual(shopChips([], undefined), [{ label: 'All', category: undefined, count: 0, active: true }]);
});

test('withCategory: swaps the category, goes to page 1, keeps the rest', () => {
  assert.deepEqual(
    withCategory({ page: 3, search: 'heart', sort: 'price', category: 'Jean chain' }, undefined),
    { page: 1, search: 'heart', sort: 'price', category: undefined },
  );
});

const shop = readFileSync(new URL('../src/pages/Shop.tsx', import.meta.url), 'utf8');

test('Shop.tsx: new header, chips and toggles, old filter UI gone', () => {
  assert.match(shop, /Our pieces/);
  assert.doesNotMatch(shop, /\bProductFilter\b|viewMode|The Store/);
  assert.doesNotMatch(shop, /Price Range/);
  assert.doesNotMatch(shop, /<input[^>]*(minPrice|maxPrice)/);
  assert.match(shop, /aria-pressed/);
  assert.match(shop, /Featured/);
  assert.match(shop, /In stock/);
});
