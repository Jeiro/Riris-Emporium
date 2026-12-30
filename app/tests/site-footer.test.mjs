import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const footer = readFileSync(new URL('../src/components/layout/Footer.tsx', import.meta.url), 'utf8');
const trust = readFileSync(new URL('../src/components/home/TrustLine.tsx', import.meta.url), 'utf8');

// A hover motion token not preceded by "motion-safe:".
const BARE_HOVER = /(?<!motion-safe:)(?<!motion-safe:group-)hover:(-?translate-[xy]|rotate|scale)[\w\[\]\/.-]*/;
const BARE_TRUST = /(?<!motion-safe:)hover:-translate-y/;

test('motion regexes fail on bare tokens and pass on motion-safe ones', () => {
  assert.match('class="hover:translate-x-1"', BARE_HOVER);
  assert.match('class="group-hover:rotate-12"', BARE_HOVER);
  assert.match('class="group-hover:scale-110"', BARE_HOVER);
  assert.doesNotMatch('class="motion-safe:hover:translate-x-1"', BARE_HOVER);
  assert.doesNotMatch('class="motion-safe:group-hover:scale-110"', BARE_HOVER);
  assert.match('class="transition-transform hover:-translate-y-0.5"', BARE_TRUST);
  assert.doesNotMatch('class="motion-safe:hover:-translate-y-0.5"', BARE_TRUST);
});

test('footer has the new copy, links and data sources', () => {
  for (const s of [
    'Pieces that catch the light.', 'Order on WhatsApp', 'WHATSAPP_URL', 'formatNgPhone(WHATSAPP_NUMBER)',
    'BUSINESS_EMAIL', 'useCategoryCounts(', 'Riris Emporium', 'noopener noreferrer',
    '/shipping', '/size-guide', '/faq', '/orders', '/about', '/contact', '/privacy', '/terms', '/cookies', '/shop',
  ]) {
    assert.ok(footer.includes(s), s);
  }
});

test('footer drops the old copy and hard-coded phone', () => {
  for (const s of ['Curated for the few', 'connoisseur', 'legacy craftsmanship', '807 210 5878']) {
    assert.ok(!footer.includes(s), s);
  }
});

test('category list is guarded by a length check', () => {
  assert.match(footer, /\.length\s*>\s*0\s*&&/);
});

test('footer has no bare hover motion', () => {
  assert.doesNotMatch(footer, BARE_HOVER);
});

test('TrustLine button motion is motion-safe', () => {
  assert.ok(trust.includes('motion-safe:hover:-translate-y-0.5'));
  assert.doesNotMatch(trust, BARE_TRUST);
});
