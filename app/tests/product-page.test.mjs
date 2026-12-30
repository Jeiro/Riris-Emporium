import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { whatsappShareUrl, moreLikeThis } from '../src/lib/productPageView.ts';

const make = (id, category) => ({ _id: id, name: id, category });
const pearls = [make('p1', 'Pearl necklace'), make('p2', 'Pearl necklace'), make('p3', 'Pearl necklace')];
const jean = make('j1', 'Jean chain');
const engraved = make('e1', 'Engraved jewelry');

test('whatsappShareUrl encodes the whole name and link', () => {
  assert.equal(
    whatsappShareUrl('Ring & Chain #1', 'https://riris-emporium.vercel.app/product/abc'),
    'https://wa.me/?text=Ring%20%26%20Chain%20%231%20https%3A%2F%2Friris-emporium.vercel.app%2Fproduct%2Fabc',
  );
});

test('moreLikeThis fills with other pieces when alone in its category', () => {
  const result = moreLikeThis(jean, [...pearls, jean, engraved]);
  assert.equal(result.length, 4);
  assert.ok(result.every((p) => p._id !== 'j1'));
});

test('moreLikeThis puts the same category first', () => {
  const result = moreLikeThis(pearls[0], [...pearls, jean, engraved]);
  assert.deepEqual(result.slice(0, 2).map((p) => p._id), ['p2', 'p3']);
});

test('moreLikeThis is empty when the product is the only one', () => {
  assert.deepEqual(moreLikeThis(pearls[0], [pearls[0]]), []);
});

const src = readFileSync(new URL('../src/pages/ProductDetail.tsx', import.meta.url), 'utf8');

test('ProductDetail drops fake reviews, tabs, stars and the disabled share button', () => {
  for (const bad of ['Verified Reviews', '2-3 business days', 'activeTab', 'Star', 'disabled aria-label="Sharing unavailable"']) {
    assert.ok(!src.includes(bad), `should not contain ${bad}`);
  }
});

test('ProductDetail has the new copy and sections', () => {
  for (const good of ['Delivery is arranged with you on WhatsApp.', 'Share on WhatsApp', 'Add to bag', '<TrustLine />', '<MoreLikeThis']) {
    assert.ok(src.includes(good), `should contain ${good}`);
  }
});
