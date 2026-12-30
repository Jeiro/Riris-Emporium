import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../src/components/layout/MobileMenu.tsx', import.meta.url), 'utf8');

// A bare transition/translate/animate token (not preceded by "motion-safe:" or another class char).
const BARE_MOTION = /(?<![\w:\[-])-?(transition|translate-x|animate-)[\w\[\]\/.-]*/;

test('motion regex fails on a bare token and passes on a motion-safe one', () => {
  assert.match('class="fixed transition-transform"', BARE_MOTION);
  assert.match('class="fixed -translate-x-full"', BARE_MOTION);
  assert.match('class="fixed animate-[rrFade_.2s]"', BARE_MOTION);
  assert.doesNotMatch('class="fixed motion-safe:transition-transform"', BARE_MOTION);
  assert.doesNotMatch('class="fixed motion-safe:animate-[rrFade_.2s_ease-out]"', BARE_MOTION);
});

test('dialog semantics and labels', () => {
  for (const s of ['role="dialog"', 'aria-modal="true"', 'aria-label="Menu"', 'aria-label="Close menu"', 'id="mobile-menu"']) {
    assert.ok(src.includes(s), s);
  }
});

test('behaviour hooks present', () => {
  for (const s of [
    "'Escape'", 'document.body.style.overflow', 'mobile-menu-button', 'nextFocusIndex',
    'useCategoryCounts(', 'Shop by category', 'Chat with us on WhatsApp', 'WHATSAPP_URL',
    'openSearch', 'closeMobileMenu', 'useLocation',
  ]) {
    assert.ok(src.includes(s), s);
  }
});

test('all motion classes are motion-safe prefixed', () => {
  assert.doesNotMatch(src, BARE_MOTION);
});

test('category block is guarded by a length check', () => {
  assert.match(src, /\.length\s*>\s*0\s*&&/);
});

test('menu closes itself when the viewport grows past lg', () => {
  for (const s of ["matchMedia('(min-width: 1024px)')", "addEventListener('change'", "removeEventListener('change'"]) {
    assert.ok(src.includes(s), s);
  }
});

test('small menu text uses the darker brown (no #A67B5B on text)', () => {
  assert.doesNotMatch(src, /text-\[#A67B5B\]/);
});
