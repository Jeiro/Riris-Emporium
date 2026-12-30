import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { shopChips, withCategory } from '../src/lib/shopView.ts';

const tiles = [
  { name: 'Pearl necklace', href: '', image: null, count: 3 },
  { name: 'Engraved jewelry', href: '', image: null, count: 1 },
  { name: 'Jean chain', href: '', image: null, count: 1 },
];

const complete = { total: 5, complete: true };

test('shopChips: All first with the total, then one chip per tile, only the active one lit', () => {
  const chips = shopChips(tiles, 'Pearl necklace', complete);
  assert.deepEqual(chips.map((c) => c.label), ['All', 'Pearl necklace', 'Engraved jewelry', 'Jean chain']);
  assert.deepEqual(chips.map((c) => c.count), [5, 3, 1, 1]);
  assert.equal(chips[0].category, undefined);
  assert.deepEqual(chips.map((c) => c.active), [false, true, false, false]);
});

test('shopChips: incomplete catalogue keeps the real total but hides category counts', () => {
  const chips = shopChips(tiles, undefined, { total: 150, complete: false });
  assert.deepEqual(chips.map((c) => c.count), [150, null, null, null]);
});

test('shopChips: no catalogue yet means no counts at all', () => {
  assert.deepEqual(shopChips(tiles, undefined, null).map((c) => c.count), [null, null, null, null]);
  assert.deepEqual(shopChips([], undefined, null), [{ label: 'All', category: undefined, count: null, active: true }]);
});

test('shopChips: an active category missing from the tiles still gets a lit chip', () => {
  const chips = shopChips(tiles, 'Bracelets', complete);
  const last = chips[chips.length - 1];
  assert.deepEqual(last, { label: 'Bracelets', category: 'Bracelets', count: null, active: true });
  assert.equal(chips[0].active, false);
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

const shopSrc = readFileSync(new URL('../src/pages/Shop.tsx', import.meta.url), 'utf8');

test('Shop ignores old minPrice/maxPrice URL params', () => {
  assert.ok(!shopSrc.includes("searchParams.get('minPrice')"));
  assert.ok(!shopSrc.includes("searchParams.get('maxPrice')"));
});

test('chip row has top padding so the focus ring is not clipped', () => {
  const m = shopSrc.match(/className="([^"]*overflow-x-auto[^"]*)"/);
  assert.ok(m, 'chip row found');
  assert.match(m[1], /(^|\s)pt-1(\s|$)/);
});
