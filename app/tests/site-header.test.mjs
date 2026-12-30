import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../src/components/layout/Navbar.tsx', import.meta.url), 'utf8');

// Bare transition token, or a hover/group-hover rotate/translate/scale token without motion-safe:.
const BARE_TRANSITION = /(?<![\w:\[-])transition[\w\[\]\/.-]*/;
const BARE_HOVER_MOTION = /(?<!motion-safe:)(?<![\w-])(?:group-)?hover:-?(?:rotate|translate|scale)-[\w\[\]\/.-]*/;

test('motion regexes catch bare tokens and accept motion-safe ones', () => {
  assert.match('a transition-colors b', BARE_TRANSITION);
  assert.match('a transition b', BARE_TRANSITION);
  assert.doesNotMatch('a motion-safe:transition-colors b', BARE_TRANSITION);
  assert.match('a group-hover:translate-x-1', BARE_HOVER_MOTION);
  assert.match('a hover:scale-105', BARE_HOVER_MOTION);
  assert.doesNotMatch('a motion-safe:group-hover:translate-x-1', BARE_HOVER_MOTION);
  assert.doesNotMatch('a motion-safe:hover:scale-105', BARE_HOVER_MOTION);
});

test('header has the phone menu button wiring and renders MobileMenu', () => {
  for (const s of [
    'id="mobile-menu-button"', 'aria-label="Open menu"', 'aria-controls="mobile-menu"',
    'aria-expanded', '<MobileMenu', 'NAV_LINKS', 'isActivePath', 'aria-current',
    'aria-controls="account-menu"', 'id="account-menu"', 'relatedTarget', "'Escape'", 'aria-label="Bag"', 'Admin Dashboard', 'isAdmin &&',
  ]) assert.ok(src.includes(s), `missing ${s}`);
});

test('old phone drop-down and transparent header are gone', () => {
  assert.ok(!src.includes('toggleMobileMenu'));
  assert.doesNotMatch(src, /isScrolled\s*\?[\s\S]{0,200}:\s*'bg-transparent'/);
});

test('search, wishlist and sign-in are desktop only', () => {
  assert.ok((src.match(/hidden lg:flex/g) ?? []).length >= 3);
});

test('signed-in state is decided on isAuthenticated and logout closes the menu in finally', () => {
  assert.match(src, /finally\s*{/);
  assert.ok(!/isAuthenticated\s*&&\s*user/.test(src));
});

test('transitions and hover motion are motion-safe', () => {
  assert.doesNotMatch(src, BARE_TRANSITION);
  assert.doesNotMatch(src, BARE_HOVER_MOTION);
});

test('account dropdown is a plain disclosure, not an ARIA menu', () => {
  for (const s of ['role="menu"', 'role="menuitem"', 'aria-haspopup']) assert.ok(!src.includes(s), `should not contain ${s}`);
});

test('MobileMenu is rendered outside the header', () => {
  assert.ok(src.indexOf('<MobileMenu') > src.indexOf('</header>'));
});

test('logo link is at least 44px tall', () => {
  const m = src.match(/<Link\s+to="\/"\s+aria-label="Riris Emporium home"\s+className=\{`([^`]*)`\}/);
  assert.ok(m, 'logo link not found');
  assert.match(m[1], /(?<![\w-])min-h-11(?![\w-])/);
});
