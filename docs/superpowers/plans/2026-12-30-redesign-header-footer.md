# Header, Phone Menu and Footer Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle the header, replace the drop-down phone menu with a slide-in panel, and rewrite the footer so every customer page matches the live home, shop and product pages.

**Architecture:** Pure helpers in `app/src/lib/siteNav.ts` (nav links, active-page test, category counts, page-through fetch, phone formatting, focus cycling) are unit-tested with `node --test`. A small hook caches category counts for the visit. `MobileMenu.tsx` is a new component; `Navbar.tsx`, `Footer.tsx` and `TrustLine.tsx` are restyled in place.

**Tech Stack:** React 19, TypeScript, Tailwind 3, zustand (`useUIStore`), Supabase JS, lucide-react, `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-30-redesign-header-footer-design.md`

## Global Constraints

- No new dependencies, no database change, no secrets.
- Palette: browns `#3B1F0A #5D3A1A #8B5A2B #A67B5B`, accent `#E2B97F`, creams `#FAF7F2 #F5F1E8 #E8DFD0 #D4C4A8`; headings Playfair Display (`style={{ fontFamily: 'Playfair Display, serif' }}`, as elsewhere).
- Header height stays `h-16 lg:h-20` (`Layout` pads `main` with `pt-16 lg:pt-20`; do not change `Layout`).
- Touch targets at least 44px (`min-h-11 min-w-11` / `h-11 w-11`) in the header and menu.
- Motion only via existing classes (`rise`, `lift`, `reveal`) and Tailwind `motion-safe:` variants — every transition/transform added or touched is `motion-safe:`-prefixed. (`motion-reduce:transform-none` does NOT beat `group-hover:` specificity; don't use it.)
- WhatsApp link from `lib/whatsappCheckout.ts` (`WHATSAPP_URL`, `WHATSAPP_NUMBER`); email from `lib/contact.ts` (`BUSINESS_EMAIL`).
- Every `<img` keeps `loading=` and `decoding="async"` (existing `tests/image-loading.test.mjs`).
- Exact copy: menu button label `Open menu`; close button label `Close menu`; menu dialog label `Menu`; category heading `Shop by category`; WhatsApp button `Chat with us on WhatsApp`; footer line `Pieces that catch the light.`; footer button `Order on WhatsApp`; footer columns `Shop`, `Help`, `Riris`; copyright `© <year> Riris Emporium`. Removed copy: `Curated for the few`, `Exquisite collections for the modern connoisseur`, `legacy craftsmanship`.
- Lib files: sibling imports use the `.ts` extension; type imports `import type { … } from '../types'`. Tests are `app/tests/*.test.mjs` importing `../src/lib/<file>.ts`. Run one file with `cd app && node --experimental-strip-types --test tests/<file>`; the suite with `cd app && npm test`.

## Review Focus

1. **Phone menu open, then Escape / tapping the dimmed page / navigating:** the menu closes, the page scrolls again, and focus returns to the menu button. Static test in Task 2; browser check after Task 3.
2. **Tab from the last item of the open menu:** focus wraps to the first item and never reaches the page behind. Unit test of `nextFocusIndex` in Task 1; browser check after Task 3.
3. **Category counts fail to load (offline, Supabase error):** the menu and footer render without the category block, no error notice, nothing else waits. Hook test in Task 1 (rejected fetch → `[]`), static test in Tasks 2 and 4.
4. **A catalogue with more than 1000 products:** counts are still exact (paged fetch). Unit test of `fetchAllCategories` in Task 1.
5. **Account dropdown on desktop, signed in:** opens, closes on Escape and on outside click, all items present (Admin Dashboard only for staff). Static test in Task 3; browser check with a signed-out visitor only (no live sign-in).

---

### Task 1: Navigation helpers and category counts

**Files:**
- Create: `app/src/lib/siteNav.ts`
- Create: `app/src/hooks/useCategoryCounts.ts`
- Modify: `app/src/services/productService.ts` (add one method)
- Test: `app/tests/site-nav.test.mjs`

**Interfaces:**
- Produces (lib/siteNav.ts):
  - `export type NavLink = { name: string; href: string }`
  - `export const NAV_LINKS: NavLink[]` = Home `/`, Shop `/shop`, About `/about`, Contact `/contact` (in that order).
  - `export function isActivePath(pathname: string, href: string): boolean` — `/` only matches exactly; others match the path or a sub-path (`/shop`, `/shop/x`; not `/shopping`).
  - `export type CategoryCount = { name: string; count: number; href: string }`
  - `export function categoryCounts(rows: { category: string | null }[]): CategoryCount[]` — trim, skip empty/null, `href` = `/shop?category=${encodeURIComponent(name)}`, sort count desc then `localeCompare` name (same rules as `categoryTiles` in `lib/homeShowcase.ts`).
  - `export async function fetchAllCategories(fetchPage: (from: number, to: number) => Promise<{ category: string | null }[]>, pageSize = 1000): Promise<{ category: string | null }[]>` — requests `[0, pageSize-1]`, `[pageSize, 2*pageSize-1]`, … until a page returns fewer than `pageSize` rows.
  - `export function formatNgPhone(digits: string): string` — `'2348072105878'` → `'+234 807 210 5878'`; anything not 13 digits starting `234` → `'+' + digits`.
  - `export function nextFocusIndex(current: number, count: number, backwards: boolean): number` — wraps: forward from `count-1` → `0`; backwards from `0` → `count-1`; `current === -1` → `0` forward, `count-1` backwards.
- Produces (services/productService.ts): `getCategoryCounts: () => Promise<CategoryCount[]>` — `fetchAllCategories((from, to) => supabase.from('products').select('category').order('id').range(from, to))` (throw on error), then `categoryCounts`.
- Produces (hooks/useCategoryCounts.ts): `export function useCategoryCounts(enabled = true): CategoryCount[]` — returns `[]` until loaded and on failure; one shared module-level promise per page visit (a second caller or re-mount does not refetch); does not fetch while `enabled` is false; a failed load is not cached (the next enabled mount may retry). Export `export function loadCategoryCountsOnce(load: () => Promise<CategoryCount[]>): Promise<CategoryCount[]>` (the caching core, catching to `[]`) and `export function resetCategoryCountsCache(): void` for tests.

- [ ] **Step 1: Write the failing tests** in `app/tests/site-nav.test.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { NAV_LINKS, isActivePath, categoryCounts, fetchAllCategories, formatNgPhone, nextFocusIndex } from '../src/lib/siteNav.ts';

test('NAV_LINKS are Home, Shop, About, Contact', () => {
  assert.deepEqual(NAV_LINKS.map((l) => [l.name, l.href]), [['Home', '/'], ['Shop', '/shop'], ['About', '/about'], ['Contact', '/contact']]);
});
test('isActivePath: home only exact, others by path segment', () => {
  assert.equal(isActivePath('/', '/'), true);
  assert.equal(isActivePath('/shop', '/'), false);
  assert.equal(isActivePath('/shop', '/shop'), true);
  assert.equal(isActivePath('/shop/x', '/shop'), true);
  assert.equal(isActivePath('/shopping', '/shop'), false);
});
test('categoryCounts trims, skips empty, orders by count then name', () => {
  const rows = [{ category: 'Pearl necklace' }, { category: ' Pearl necklace ' }, { category: 'Jean chain' }, { category: 'Engraved jewelry' }, { category: '' }, { category: null }];
  assert.deepEqual(categoryCounts(rows), [
    { name: 'Pearl necklace', count: 2, href: '/shop?category=Pearl%20necklace' },
    { name: 'Engraved jewelry', count: 1, href: '/shop?category=Engraved%20jewelry' },
    { name: 'Jean chain', count: 1, href: '/shop?category=Jean%20chain' },
  ]);
});
test('fetchAllCategories pages until a short page (more than 1000 products)', async () => {
  const calls = [];
  const total = 2345;
  const rows = await fetchAllCategories(async (from, to) => {
    calls.push([from, to]);
    return Array.from({ length: Math.max(0, Math.min(to, total - 1) - from + 1) }, () => ({ category: 'A' }));
  });
  assert.equal(rows.length, 2345);
  assert.deepEqual(calls, [[0, 999], [1000, 1999], [2000, 2999]]);
});
test('formatNgPhone formats the shop number', () => {
  assert.equal(formatNgPhone('2348072105878'), '+234 807 210 5878');
  assert.equal(formatNgPhone('15551234'), '+15551234');
});
test('nextFocusIndex wraps both ways', () => {
  assert.equal(nextFocusIndex(4, 5, false), 0);
  assert.equal(nextFocusIndex(0, 5, true), 4);
  assert.equal(nextFocusIndex(2, 5, false), 3);
  assert.equal(nextFocusIndex(-1, 5, false), 0);
  assert.equal(nextFocusIndex(-1, 5, true), 4);
});
```

Add a hook-core test (import `loadCategoryCountsOnce`, `resetCategoryCountsCache` from `../src/hooks/useCategoryCounts.ts`; that file must import React only as `import { useEffect, useState } from 'react'` and the service lazily inside the hook, so the core is importable in node):

```js
import { loadCategoryCountsOnce, resetCategoryCountsCache } from '../src/hooks/useCategoryCounts.ts';
test('loadCategoryCountsOnce shares one load and turns failure into []', async () => {
  resetCategoryCountsCache();
  let n = 0;
  const load = async () => { n += 1; return [{ name: 'A', count: 1, href: '/shop?category=A' }]; };
  const [a, b] = await Promise.all([loadCategoryCountsOnce(load), loadCategoryCountsOnce(load)]);
  assert.equal(n, 1);
  assert.deepEqual(a, b);
  resetCategoryCountsCache();
  assert.deepEqual(await loadCategoryCountsOnce(async () => { throw new Error('offline'); }), []);
  assert.equal(n, 1);
  assert.deepEqual(await loadCategoryCountsOnce(load), [{ name: 'A', count: 1, href: '/shop?category=A' }]); // failure not cached
});
```

- [ ] **Step 2: Run** `cd app && node --experimental-strip-types --test tests/site-nav.test.mjs`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement** the helpers, `getCategoryCounts`, and the hook per the Interfaces block. The hook: `useEffect` on `enabled` → `loadCategoryCountsOnce(() => import('../services/productService').then((m) => m.productService.getCategoryCounts()))`, set state if still mounted.
- [ ] **Step 4: Run** the focused test → PASS; then `npm test`, `npx tsc -b`, `npx eslint src/lib/siteNav.ts src/hooks/useCategoryCounts.ts src/services/productService.ts` → clean.
- [ ] **Step 5: Commit** (controller) `app/src/lib/siteNav.ts app/src/hooks/useCategoryCounts.ts app/src/services/productService.ts app/tests/site-nav.test.mjs` — "Navigation helpers and exact category counts for the menu and footer".

---

### Task 2: Phone menu panel

**Files:**
- Create: `app/src/components/layout/MobileMenu.tsx`
- Test: `app/tests/mobile-menu.test.mjs`

**Interfaces:**
- Consumes: `NAV_LINKS`, `isActivePath`, `nextFocusIndex`, `CategoryCount` (Task 1); `useCategoryCounts(enabled)` (Task 1); `useUIStore` (`isMobileMenuOpen`, `closeMobileMenu`, `openSearch`); `useAuth` (`user`, `isAuthenticated`, `isAdmin`, `logout`); `WHATSAPP_URL`.
- Produces: `export function MobileMenu(): JSX.Element | null` — renders nothing when closed. Panel root `id="mobile-menu"`, `role="dialog"`, `aria-modal="true"`, `aria-label="Menu"`. On close it focuses `document.getElementById('mobile-menu-button')` (the Navbar button from Task 3).

Behaviour (all required):
- Layout: dimmed backdrop (`bg-[#3B1F0A]/40`, click → close) + panel from the left, full height, `w-[85vw] max-w-[360px]`, `bg-[#FAF7F2]`, `lg:hidden`. Slide-in via `motion-safe:` transition/animation only.
- Contents, top to bottom: logo + close button (`aria-label="Close menu"`); a search button styled as a box ("Search pieces…") that calls `closeMobileMenu()` then `openSearch()`; `NAV_LINKS` as large Playfair links (current page: `aria-current="page"` + `#8B5A2B`); `Shop by category` heading and one link per `useCategoryCounts(isMobileMenuOpen)` entry showing name and count (block omitted when the list is empty); account links — signed out: `Sign in` → `/login`, `Create account` → `/register`; signed in: `My Profile` `/profile`, `My Orders` `/orders`, `My Wishlist` `/wishlist`, `Admin Dashboard` `/admin` (only `isAdmin`), `Sign Out` button (`await logout()`, close, navigate `/`); at the bottom a full-width link `Chat with us on WhatsApp` to `WHATSAPP_URL` (`target="_blank" rel="noopener noreferrer"`).
- Closes on: any link tap, close button, backdrop, `Escape`, and route change (`useLocation().pathname` change).
- While open: `document.body.style.overflow = 'hidden'`, restored to the previous value on close/unmount; on open focus the close button; `Tab`/`Shift+Tab` cycle within the panel's focusable elements using `nextFocusIndex`.
- Touch targets ≥ 44px; visible `focus-visible:` rings in the palette.

- [ ] **Step 1: Write the failing test** `app/tests/mobile-menu.test.mjs` — static checks on the source (read with `readFileSync`):
  - contains `role="dialog"`, `aria-modal="true"`, `aria-label="Menu"`, `aria-label="Close menu"`, `id="mobile-menu"`;
  - contains `'Escape'`, `document.body.style.overflow`, `mobile-menu-button`, `nextFocusIndex`, `useCategoryCounts(`, `Shop by category`, `Chat with us on WhatsApp`, `WHATSAPP_URL`, `openSearch`, `closeMobileMenu`, `useLocation`;
  - every `transition` / `translate` / `animate-` class token in the file is `motion-safe:`-prefixed: `assert.doesNotMatch(src, /(?<![\w:-])(transition|translate-x|-translate-x|animate-)[\w\[\]\/.-]*/)` (adapt the regex so it fails on a bare token and passes on `motion-safe:` ones — check both cases in the test with two small literal strings first);
  - the category block is guarded by a length check: `/\.length\s*>\s*0\s*&&/`.
- [ ] **Step 2: Run** `node --experimental-strip-types --test tests/mobile-menu.test.mjs` → FAIL (file missing).
- [ ] **Step 3: Implement** `MobileMenu.tsx` per the behaviour list.
- [ ] **Step 4: Run** the focused test → PASS; `npm test`, `npx tsc -b`, eslint on the new file → clean.
- [ ] **Step 5: Commit** (controller) — "Phone menu: slide-in panel with categories, account links and WhatsApp".

---

### Task 3: Header

**Files:**
- Modify: `app/src/components/layout/Navbar.tsx`
- Test: `app/tests/site-header.test.mjs`

**Interfaces:**
- Consumes: `NAV_LINKS`, `isActivePath` (Task 1); `MobileMenu` (Task 2); `useUIStore` (`openMobileMenu`, `isMobileMenuOpen`, `openCart`, `openSearch`); `useCartStore` (`itemCount`); `useAuth`.
- Produces: `Navbar` (same export name; `Layout` unchanged).

Behaviour:
- Header: `fixed top-0 inset-x-0 z-50`, always cream. At `scrollY <= 40`: `bg-[#FAF7F2]` with a transparent bottom border; past 40: `bg-[#FAF7F2]/90 backdrop-blur-xl border-b border-[#E8DFD0]`. The border is always present (transparent ↔ colour) so the height never changes. Colour change `motion-safe:transition-colors`.
- Phones (`< lg`): menu button left (`id="mobile-menu-button"`, `aria-label="Open menu"`, `aria-expanded`, `aria-controls="mobile-menu"`, calls `openMobileMenu`), logo centred, bag right. Search, wishlist and sign-in are `hidden lg:flex`.
- Desktop: logo left; `NAV_LINKS` centre, current page `aria-current="page"` with a 2px `#8B5A2B` underline (`after:` pseudo or a span), others `#5D3A1A` hover `#8B5A2B`; right: search (`aria-label="Search"`), wishlist link (`aria-label="Wishlist"`), account (signed out: `Sign in` link to `/login`; signed in: the existing dropdown), bag (`aria-label="Bag"`, count badge unchanged incl. `99+`).
- Account dropdown: same items as today (name + email, My Profile, My Orders, My Wishlist, Admin Dashboard only for `isAdmin`, Sign Out), restyled to the palette; button has `aria-haspopup="menu"` and `aria-expanded`; closes on outside click, route change and `Escape`.
- Render `<MobileMenu />` once inside the header component; delete the old inline drop-down phone menu and the `toggleMobileMenu` usage.
- Hover/transition classes `motion-safe:`-prefixed.

- [ ] **Step 1: Write the failing test** `app/tests/site-header.test.mjs` (static on `Navbar.tsx`):
  - contains `id="mobile-menu-button"`, `aria-label="Open menu"`, `aria-controls="mobile-menu"`, `aria-expanded`, `<MobileMenu`, `NAV_LINKS`, `isActivePath`, `aria-current`, `aria-haspopup="menu"`, `'Escape'`, `aria-label="Bag"`, `Admin Dashboard`, `isAdmin &&`;
  - does not contain `toggleMobileMenu` or `bg-transparent'` as the whole unscrolled header background (assert `/isScrolled\s*\?[\s\S]{0,200}:\s*'bg-transparent'/` does not match);
  - search, wishlist and sign-in sit in `hidden lg:flex` (assert the source has at least three `hidden lg:flex` occurrences);
  - every `transition` token is `motion-safe:`-prefixed (same regex approach as Task 2, `transition` and `rotate-` tokens).
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** per the behaviour list.
- [ ] **Step 4: Run** focused test → PASS; `npm test`, `npx tsc -b`, eslint on `Navbar.tsx` → no new problems.
- [ ] **Step 5: Commit** (controller) — "Header: calm phone row, underlined current page, account menu closes on Escape".

---

### Task 4: Footer and the TrustLine motion fix

**Files:**
- Modify: `app/src/components/layout/Footer.tsx`
- Modify: `app/src/components/home/TrustLine.tsx`
- Test: `app/tests/site-footer.test.mjs`

**Interfaces:**
- Consumes: `useCategoryCounts()` and `formatNgPhone` (Task 1); `WHATSAPP_URL`, `WHATSAPP_NUMBER`; `BUSINESS_EMAIL`.
- Produces: `Footer` (same export).

Behaviour:
- `bg-[#3B1F0A]`, cream text. Top band: `Pieces that catch the light.` (Playfair, large) and an `Order on WhatsApp` link to `WHATSAPP_URL` (new tab, `rel="noopener noreferrer"`).
- Columns `Shop` (All pieces `/shop`, then one link per category with its count — block omitted when empty), `Help` (Shipping `/shipping`, Size guide `/size-guide`, FAQs `/faq`, My orders `/orders`), `Riris` (Our story `/about`, Contact `/contact`, Privacy `/privacy`, Terms `/terms`, Cookies `/cookies`). Two columns on phones, three on `md`+.
- Contact row: WhatsApp (`WHATSAPP_URL`), phone (`tel:+${WHATSAPP_NUMBER}`, text `formatNgPhone(WHATSAPP_NUMBER)`), email (`mailto:${BUSINESS_EMAIL}`).
- Bottom: `© {year} Riris Emporium`.
- Remove the decorative blur circles' `-translate` only if they cause overflow; keep or drop them at your judgement, but no hover rotate/translate without `motion-safe:`.
- TrustLine: `transition-transform hover:-translate-y-0.5` → `motion-safe:transition-transform motion-safe:hover:-translate-y-0.5`.

- [ ] **Step 1: Write the failing test** `app/tests/site-footer.test.mjs`:
  - Footer source contains `Pieces that catch the light.`, `Order on WhatsApp`, `WHATSAPP_URL`, `formatNgPhone(WHATSAPP_NUMBER)`, `BUSINESS_EMAIL`, `useCategoryCounts(`, `Riris Emporium`, and the hrefs `/shipping`, `/size-guide`, `/faq`, `/orders`, `/about`, `/contact`, `/privacy`, `/terms`, `/cookies`, `/shop`;
  - does not contain `Curated for the few`, `connoisseur`, `legacy craftsmanship`, `807 210 5878`;
  - the category list is guarded by `/\.length\s*>\s*0\s*&&/`;
  - no bare `hover:translate-x`, `group-hover:rotate`, `group-hover:scale` (only `motion-safe:` versions allowed);
  - TrustLine source contains `motion-safe:hover:-translate-y-0.5` and no bare `hover:-translate-y-0.5` (regex with negative lookbehind `(?<!motion-safe:)hover:-translate-y`).
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** focused → PASS; `npm test`, `npx tsc -b`, eslint on both files → no new problems.
- [ ] **Step 5: Commit** (controller) — "Footer in the new style with real categories; Chat with us stops moving when motion is off".

---

## Closing checks (after the last task)

- Browser check (controller) on a live-data build at 390px (touch) and 1440px: header row on phones is menu · logo · bag; menu opens, shows 3 categories with counts, closes on Escape / backdrop / link, page does not scroll behind it, focus returns to the menu button, Tab wraps inside; desktop underline under the current page; account Sign in visible signed out; footer shows the three columns and real categories; no horizontal overflow; no console errors; reduced motion → no slide.
- `cd app && npm test && npx tsc -b && npx vite build` → all pass; eslint problem count not above `origin/main` (35 today).
- PR in git-sync shape (Door: two-way; Blast radius: users), wait for green, merge only with the owner's yes, then check production at 390px.
