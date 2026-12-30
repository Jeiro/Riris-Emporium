import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { linkPreviewHtml, productIdFromPath, PREVIEW_BOTS } from '../../server/src/linkPreview.ts';

const site = 'https://riris-emporium.vercel.app';
const ring = { name: 'Engraved <Gold> Necklace', description: 'Hand-finished & engraved with "your" name. '.repeat(10), price: 10000, image: 'https://x.supabase.co/storage/v1/object/public/product-images/products/a.jpg' };
const tag = (html, prop) => html.match(new RegExp(`<meta (?:property|name)="${prop}" content="([^"]*)"`))?.[1];

test('a product link shows its name, price, photo and link', () => {
  const html = linkPreviewHtml({ product: ring, pageUrl: site + '/product/abc', siteUrl: site });
  assert.equal(tag(html, 'og:title'), 'Engraved &lt;Gold&gt; Necklace');
  assert.match(tag(html, 'og:description'), /^₦10,000 · Hand-finished &amp; engraved with &quot;your&quot; name\./);
  const visible = tag(html, 'og:description').replace(/&(amp|lt|gt|quot|#39);/g, 'x');
  assert.ok(visible.length <= 200, `${visible.length} characters`);
  assert.equal(tag(html, 'og:image'), ring.image);
  assert.equal(tag(html, 'og:url'), site + '/product/abc');
  assert.equal(tag(html, 'og:type'), 'product');
  assert.equal(tag(html, 'twitter:card'), 'summary_large_image');
  assert.match(html, /<title>Engraved &lt;Gold&gt; Necklace \| Riris Emporium<\/title>/);
  assert.doesNotMatch(html, /<Gold>/, 'nothing from the product is left unescaped');
});

test('unknown or hidden product falls back to the shop card', () => {
  const html = linkPreviewHtml({ product: null, pageUrl: site + '/product/abc', siteUrl: site });
  assert.equal(tag(html, 'og:title'), 'Riris Emporium');
  assert.equal(tag(html, 'og:image'), site + '/og-default.png');
  assert.equal(tag(html, 'og:type'), 'website');
  const noPhoto = linkPreviewHtml({ product: { ...ring, image: null }, pageUrl: site + '/product/abc', siteUrl: site });
  assert.equal(tag(noPhoto, 'og:image'), site + '/og-default.png');
  const outside = linkPreviewHtml({ product: { ...ring, image: 'javascript:alert(1)' }, pageUrl: site + '/product/abc', siteUrl: site });
  assert.equal(tag(outside, 'og:image'), site + '/og-default.png', 'only https photos are used');
});

test('only real product ids are looked up', () => {
  assert.equal(productIdFromPath('/'), null);
  assert.equal(productIdFromPath('/product/e54b600a-f4c6-46d0-9443-49bda66d09f8'), 'e54b600a-f4c6-46d0-9443-49bda66d09f8');
  assert.equal(productIdFromPath('/product/E54B600A-F4C6-46D0-9443-49BDA66D09F8'), 'e54b600a-f4c6-46d0-9443-49bda66d09f8');
  for (const path of ['/product/abc', '/product/', '/product/e54b600a-f4c6-46d0-9443-49bda66d09f8,1', '/shop']) assert.equal(productIdFromPath(path), null, path);
});

test('only link-preview robots are sent to the preview page; shoppers get the normal site', () => {
  const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  const rules = config.rewrites;
  const bot = rules.findIndex(rule => rule.destination.startsWith('/api/link-preview'));
  const catchAll = rules.findIndex(rule => rule.destination === '/index.html');
  assert.ok(bot >= 0 && bot < catchAll, 'preview rule comes before the catch-all');
  assert.equal(rules[bot].source, '/((?!api/).*)', 'every page, so the home page shares well too');
  assert.equal(rules[bot].destination, '/api/link-preview?path=/$1');
  const header = rules[bot].has.find(h => h.type === 'header' && h.key === 'user-agent');
  assert.equal(header.value, PREVIEW_BOTS);
  assert.doesNotMatch(PREVIEW_BOTS, /\(\?i\)/, 'no inline flags: the router may not support them');
  const re = new RegExp(PREVIEW_BOTS);
  for (const ua of ['WhatsApp/2.23.20.0 A', 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)', 'TelegramBot (like TwitterBot)', 'Twitterbot/1.0', 'Slackbot-LinkExpanding 1.0', 'Mozilla/5.0 (compatible; Discordbot/2.0)', 'LinkedInBot/1.0']) assert.ok(re.test(ua), ua);
  for (const ua of ['Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1']) assert.ok(!re.test(ua), ua);
});

test('the normal page also carries shop-wide preview tags', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /<meta property="og:image" content="\/og-default.png"/);
  assert.match(html, /<meta name="description" content="[^"]+"/);
});
