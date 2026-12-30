import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { categoryTiles, heroPhotos, weekPieces } from '../src/lib/homeShowcase.ts';

const product = (id, category, image = `https://x/${id}.webp`) => ({ _id: id, category, images: image === undefined ? [] : [image], price: 10000, name: id });

test('categoryTiles: real categories, most products first, first photo as cover', () => {
  const tiles = categoryTiles([
    product('p1', 'Pearl necklace'),
    product('p2', 'Pearl necklace'),
    product('p3', 'Pearl necklace'),
    product('j1', 'Jean chain'),
    product('e1', 'Engraved jewelry', ''),
  ]);
  assert.deepEqual(tiles.map((t) => t.name), ['Pearl necklace', 'Engraved jewelry', 'Jean chain']);
  assert.equal(tiles[0].href, '/shop?category=Pearl%20necklace');
  assert.equal(tiles[0].image, 'https://x/p1.webp');
  assert.equal(tiles[0].count, 3);
  assert.equal(tiles.find((t) => t.name === 'Engraved jewelry').image, null);
});

test('categoryTiles ignores empty categories and copes with no products', () => {
  assert.deepEqual(categoryTiles([]), []);
  assert.deepEqual(categoryTiles([product('a', ''), product('b', '  ')]), []);
});

test('heroPhotos: featured first, only products with a photo, no repeats', () => {
  const featured = [product('f1', 'Pearl necklace')];
  const all = [product('f1', 'Pearl necklace'), product('a', 'x', ''), product('b', 'x'), product('c', 'x'), product('d', 'x')];
  assert.deepEqual(heroPhotos(featured, all).map((p) => p._id), ['f1', 'b', 'c']);
  assert.deepEqual(heroPhotos([], [product('a', 'x'), product('b', 'x')]).map((p) => p._id), ['a', 'b']);
  assert.deepEqual(heroPhotos([], []), []);
});

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

test('the home page tells the shop\'s own story', () => {
  const home = read('../src/pages/Home.tsx');
  const parts = readdirSync(new URL('../src/components/home/', import.meta.url))
    .map((f) => read(`../src/components/home/${f}`))
    .join('\n');
  const all = home + parts;
  assert.doesNotMatch(all, /unsplash\.com/);
  assert.doesNotMatch(all, /24\/7/);
  assert.match(all, /Pieces that catch/);
  assert.match(all, /id="how-ordering"/);
  assert.match(all, /Every order is confirmed with you personally, on WhatsApp\./);
  assert.match(home, /tiles\.length > 0 &&/);
});

test('motion stops for people who turned it off', () => {
  const css = read('../src/index.css');
  assert.match(css, /\.marquee-track/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  const block = css.slice(css.indexOf('prefers-reduced-motion: reduce'));
  for (const cls of ['.shimmer-text', '.float-a', '.float-b', '.float-c', '.marquee-track', '.reveal']) {
    assert.ok(block.includes(cls), `${cls} must be covered by the reduced-motion rule`);
  }
});

test('weekPieces tops up a short featured list with other pieces, no repeats', () => {
  const featured = [product('f1', 'x')];
  const all = [product('a', 'x'), product('f1', 'x'), product('b', 'x'), product('c', 'x'), product('d', 'x')];
  assert.deepEqual(weekPieces(featured, all).map((p) => p._id), ['f1', 'a', 'b', 'c']);
  const many = ['1', '2', '3', '4', '5'].map((id) => product(id, 'x'));
  assert.deepEqual(weekPieces(many, all).map((p) => p._id), ['1', '2', '3', '4', '5']);
  assert.deepEqual(weekPieces([], []), []);
});

test('the hero keeps room for its photos while they load', () => {
  const home = read('../src/pages/Home.tsx');
  const hero = read('../src/components/home/HeroShimmer.tsx');
  assert.match(home, /<HeroShimmer photos=\{hero\} loading=\{isLoading\} \/>/);
  assert.match(hero, /\(loading \|\| photos\.length > 0\) &&/);
});
