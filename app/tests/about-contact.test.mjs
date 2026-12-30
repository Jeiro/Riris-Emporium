import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';

const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
const about = src('pages/About.tsx');
const contact = src('pages/Contact.tsx');
const how = src('components/home/HowOrdering.tsx');

test('About has the honest copy and reuses home sections', () => {
  for (const s of [
    'About Riris', 'uppercase', 'Jewellery chosen with care, ordered on WhatsApp.',
    '<CategoryTiles', 'categoryTiles(', 'getProducts({ limit: 100 })',
    '<HowOrdering', '<TrustLine', 'Browse pieces', 'Order on WhatsApp', 'WHATSAPP_URL',
    'window.scrollTo(0, 0)',
  ]) assert.ok(about.includes(s), `missing ${s}`);
  assert.ok(!about.includes('text-[#A67B5B]'));
});

test('About has no invented claims or stock photos', () => {
  for (const s of ['2009', '50K', '10K', '500+', '15+', 'Brand Partners', 'Years', 'Sustainable', 'sustainab', 'Innovation', 'unsplash', 'thousands'])
    assert.ok(!about.includes(s), `found ${s}`);
});

test('About tiles ignore results after unmount', () => {
  assert.match(about, /cancelled|ignore|active/);
});

test('Contact has new hero and WhatsApp aside, form kept', () => {
  for (const s of [
    'Talk to us', 'Message us on WhatsApp', 'formatNgPhone(WHATSAPP_NUMBER)', 'BUSINESS_EMAIL',
    'WhatsApp', 'Or prepare an email', 'prepareContactDraft', 'Open email app', 'Copy draft', 'Draft copied',
  ]) assert.ok(contact.includes(s), `missing ${s}`);
  assert.ok(!contact.includes('Contact Us'));
  assert.ok(!contact.includes('Call'));
  assert.ok(!contact.includes('text-[#A67B5B]'));
});

test('HowOrdering says bag, not cart', () => {
  assert.ok(how.includes('Add what you love to your bag.'));
  assert.ok(!how.includes('to your cart'));
});

test('src has no unsplash or placeholder-product', () => {
  const walk = (d) => readdirSync(d).flatMap((n) => {
    const p = `${d}/${n}`;
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
  for (const f of walk(new URL('../src', import.meta.url).pathname)) {
    if (!/\.(tsx?|css|html)$/.test(f)) continue;
    const t = readFileSync(f, 'utf8');
    assert.ok(!t.includes('unsplash.com'), f);
    assert.ok(!t.includes('placeholder-product'), f);
  }
});

test('F4: About does not claim every piece is in stock', () => {
  const about = readFileSync(new URL('../src/pages/About.tsx', import.meta.url), 'utf8');
  assert.ok(about.includes('Each piece shows whether it is in stock.'));
  assert.ok(!about.includes('ones in stock'));
});
