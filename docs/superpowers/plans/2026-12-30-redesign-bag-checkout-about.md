# Bag, checkout, About and Contact redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the bag drawer, bag page, checkout, About and Contact the new Shimmer-showcase look, remove untrue claims and stock photos, and change no cart/checkout logic.

**Architecture:** A pure helper file `lib/bagView.ts` plus one shared `BagLine` component used by the drawer, the bag page and the checkout summary. Pages are restyled in place; About is rebuilt from the home page's existing sections. All cart/order logic stays in the existing hooks and `lib/` files.

**Tech Stack:** React 19, TypeScript, Tailwind 3, react-router, lucide-react, zustand; tests are `node --experimental-strip-types --test tests/*.test.mjs` (static source checks + pure-function tests).

**Spec:** `docs/superpowers/specs/2026-12-30-redesign-bag-checkout-about-design.md`

## Global Constraints

- No new dependencies, no database change, no secrets. Do not change `hooks/useCart.ts`, `store/*`, `lib/whatsappCheckout.ts`, `lib/savedOrderCheckout.ts`, `lib/checkoutAttempt.ts`, `lib/contact.ts`, `services/*`.
- Palette only: browns `#3B1F0A #5D3A1A #8B5A2B #A67B5B`, accent `#E2B97F`, creams `#FAF7F2 #F5F1E8 #E8DFD0 #D4C4A8`; headings `font-['Playfair_Display']` (or the existing inline Playfair style). Small text (under 18px) on cream/white uses `#8B5A2B` or darker — never `text-[#A67B5B]` in files this plan rewrites.
- Touch targets at least 44px (`min-h-11`/`min-w-11`, `h-11 w-11`) for every button/link a buyer taps in the drawer, bag page and checkout.
- Every transition/animation is `motion-safe:`-prefixed (`motion-safe:transition-*`, `motion-safe:animate-[...]`, `motion-safe:hover:<transform>`); a bare `animate-` or `transition` class is not allowed in rewritten files.
- Every `<img` has `loading=` and `decoding="async"`.
- No stock or placeholder images: no `unsplash`, no `/placeholder-product.jpg` anywhere in `src/`.
- The word "bag" in buyer-facing text, never "cart" (code identifiers stay as they are).
- WhatsApp links from `lib/whatsappCheckout.ts` (`WHATSAPP_URL`, `WHATSAPP_NUMBER`), email `BUSINESS_EMAIL` from `lib/contact.ts`, phone text via `formatNgPhone` from `lib/siteNav.ts`.
- Existing tests keep passing unchanged.

## Review Focus

1. A bag line whose `image` is `''` or fails to load — the buyer must see the cream initial block, never a broken-image icon (Task 1 test on `bagLinePhoto`, Task 1 source test for `onError`).
2. The drawer opened from the header and closed with Escape — focus must return to the Bag button and page scroll must come back to what it was (Task 2 source tests: captured `activeElement`, saved `overflow`).
3. A route change while the drawer is open (tapping a line's name) — the drawer must close (Task 2 source test on `location.pathname` effect).
4. A guest or a failed cart load at checkout — the same messages and Retry as today (Task 3 test: the strings `Checkout unavailable`, `Retry`, `Loading cart…` still in Checkout.tsx).
5. A long product name on a 360px phone — the line must not push the price off-screen (Task 1: `min-w-0` + `line-clamp-2` on the name in BagLine, source test).

---

### Task 1: Bag helpers, the shared bag line, and no placeholder images

**Files:**
- Create: `app/src/lib/bagView.ts`
- Create: `app/src/components/cart/BagLine.tsx`
- Modify: `app/src/pages/ProductDetail.tsx` (handleAddToCart image), `app/src/components/layout/SearchModal.tsx` (result image)
- Test: `app/tests/bag-view.test.mjs`

**Interfaces:**
- Produces:
  - `bagLinePhoto(item: { image?: string | null }): string | null` — trimmed non-blank `image`, else `null`.
  - `bagCountLabel(n: number): string` — `1 → "1 piece"`, otherwise `"<n> pieces"` (`0 → "0 pieces"`).
  - `lineProductId(productId: string | { _id?: string; id?: string }): string` — the string as is, else `_id ?? id ?? ''`.
  - `formatNaira(amount: number): string` — `"₦" + amount.toLocaleString()` (e.g. `12000 → "₦12,000"`).
  - `BagLine` (named export) props: `{ item: CartItem; onDecrease?: () => void; onIncrease?: () => void; onRemove?: () => void; increaseDisabled?: boolean; busy?: boolean; onNavigate?: () => void; size?: 'compact' | 'roomy' }`. When `onDecrease/onIncrease/onRemove` are all absent it renders read-only (quantity as text `Qty <n>`), used by checkout.

- [ ] **Step 1: Write the failing tests** in `app/tests/bag-view.test.mjs`:
  - `bagLinePhoto({image:'https://x/a.webp'}) === 'https://x/a.webp'`; `bagLinePhoto({image:'  '}) === null`; `bagLinePhoto({image:''}) === null`; `bagLinePhoto({}) === null`.
  - `bagCountLabel(1) === '1 piece'`, `bagCountLabel(2) === '2 pieces'`, `bagCountLabel(0) === '0 pieces'`.
  - `lineProductId('p1') === 'p1'`, `lineProductId({_id:'p2'}) === 'p2'`, `lineProductId({id:'p3'}) === 'p3'`.
  - `formatNaira(12000) === '₦12,000'`.
  - BagLine source: contains `bagLinePhoto(`, `initialOf(`, `onError=`, `loading="lazy"`, `decoding="async"`, `` `Decrease quantity of ${ ``, `` `Increase quantity of ${ ``, `` `Remove ${ ``, `from bag`, `min-w-0`, `line-clamp-2`, `Qty `, `to={`/product/${`; contains no `text-[#A67B5B]`.
  - Whole `src/` tree (walk with `readdirSync` recursive): no file contains `placeholder-product` or `unsplash.com` — scope this assertion to `src/components/cart`, `src/components/layout/SearchModal.tsx` and `src/pages/ProductDetail.tsx` in Task 1 (About/Cart get it in Tasks 2 and 4).

- [ ] **Step 2: Run** `cd app && node --experimental-strip-types --test tests/bag-view.test.mjs` — Expected: FAIL (module not found).

- [ ] **Step 3: Implement** `lib/bagView.ts` (pure, no React) and `components/cart/BagLine.tsx`: photo or cream block with `initialOf(item.name)` in Playfair (same look as ProductCard's), local `broken` state set by `onError`; name links to `/product/<lineProductId>` and calls `onNavigate`; unit price via `formatNaira`; − / + / Remove buttons `h-11 w-11` (Remove may be an icon button with its aria-label), aria-labels `Decrease quantity of <name>`, `Increase quantity of <name>`, `Remove <name> from bag`; `title="No more in stock"` on + when `increaseDisabled`; line total `formatNaira(price*quantity)` on the right.
  - ProductDetail `handleAddToCart`: image = the selected photo, else `''`.
  - SearchModal result: when `product.images[0]` is blank, render a 64px cream block with `initialOf(product.name)` instead of the `<img>`.

- [ ] **Step 4: Run** the test file, then `npm test`, `npx tsc -b`. Expected: all PASS, tsc clean.

- [ ] **Step 5: Commit** (controller): `git add app/src/lib/bagView.ts app/src/components/cart/BagLine.tsx app/src/pages/ProductDetail.tsx app/src/components/layout/SearchModal.tsx app/tests/bag-view.test.mjs`

### Task 2: Bag drawer and bag page

**Files:**
- Modify: `app/src/components/cart/CartDrawer.tsx`, `app/src/pages/Cart.tsx`
- Test: `app/tests/bag-pages.test.mjs`

**Interfaces:**
- Consumes: `BagLine`, `bagCountLabel`, `cartUnitCount` (existing, `lib/cartCalculations.ts`), `atStockLimit` (existing), `useCart()` fields exactly as today (`items, isLoading, updateQuantity, removeItem, subtotal, total, discount, error, retry, notices, canCheckout, status`).

- [ ] **Step 1: Write the failing tests** (`bag-pages.test.mjs`, reading both files as text):
  - Drawer: contains `role="dialog"`, `aria-modal="true"`, `aria-label="Your bag"`, `Your bag (`, `aria-label="Close bag"`, `Go to checkout`, `Keep shopping`, `Your bag is empty`, `Browse pieces`, `Sign in to see your bag`, `Delivery is arranged with you on WhatsApp.`, `<BagLine`, `document.activeElement`, `useLocation`, `motion-safe:animate-`; saves and restores overflow: matches `/const\s+\w+\s*=\s*document\.body\.style\.overflow/` and `/document\.body\.style\.overflow\s*=\s*\w+/` restoring that variable (not `= ''`).
  - Drawer: no `Your Cart`, `Proceed to Checkout`, `Start Shopping`, `text-[#A67B5B]`, bare `animate-fade-in`/`animate-slide-in-right` (regex `/(?<!motion-safe:)animate-(fade-in|slide-in-right)/`).
  - Page: contains `Your bag`, `bagCountLabel(`, `<BagLine`, `Go to checkout`, `Keep shopping`, `Your bag is empty`, `Browse pieces`, `Delivery is arranged with you on WhatsApp.`, `Cart unavailable` (error heading kept), `Retry`; no `unsplash`, `Shopping Cart`, `Your Cart is Empty`, `text-[#A67B5B]`, `Proceed to Checkout`.
  - Prove the bare-animate regex on literal strings in the test (matches `"animate-fade-in"`, not `"motion-safe:animate-fade-in"`).

- [ ] **Step 2: Run** `node --experimental-strip-types --test tests/bag-pages.test.mjs` — Expected: FAIL.

- [ ] **Step 3: Implement.**
  - Drawer: dialog panel `w-full max-w-md` right side, backdrop `bg-[#3B1F0A]/40` (closes on click), `motion-safe:animate-[rrFade_.2s_ease-out]` on the backdrop and a right-side slide on the panel — add `@keyframes rrSlideInRight` (from `translateX(100%)` to `none`) to `app/src/index.css` next to `rrSlideInLeft`. On open: remember `document.activeElement`, save `document.body.style.overflow`, set it to `hidden`, focus the close button; on close restore both. Escape closes. A `useEffect` on `location.pathname` calls `closeCart()` when the path changes while open (skip the first run). Keep the loading/error/guest/empty branches and their behaviour (guest Sign in goes to `/login` with `state.from.pathname = '/cart'`). Summary: subtotal + "Estimated discount" lines only when `discount > 0` (as today), "Items total", the note, `Go to checkout` (disabled when `!canCheckout`, navigates to `/checkout`), `Keep shopping` (to `/shop`). Each line `<BagLine size="compact" onNavigate={closeCart} …/>`.
  - Page: keep the auth redirect effect, the loading/error/guest branches and their behaviour. Header "Your bag" (Playfair) + `bagCountLabel(cartUnitCount(items))`; lines with `<BagLine size="roomy" …/>`; summary card (sticky on desktop) with the same lines as the drawer and `Go to checkout`; `Keep shopping` link to `/shop`; the back-arrow button gets `aria-label="Go back"` and 44px. Empty state: "Your bag is empty", one line of text, `Browse pieces` link.

- [ ] **Step 4: Run** the test file, `npm test`, `npx tsc -b`, `npx eslint src/components/cart src/pages/Cart.tsx`. Expected: PASS, clean (no new eslint problems).

- [ ] **Step 5: Commit** (controller): the two files, `app/src/index.css`, the test.

### Task 3: Checkout look and wording

**Files:**
- Modify: `app/src/pages/Checkout.tsx` (markup/classes/copy only)
- Test: `app/tests/checkout-page.test.mjs`

**Interfaces:**
- Consumes: `BagLine` (read-only: no handlers), `formatNaira`.

- [ ] **Step 1: Write the failing tests** (source text of Checkout.tsx):
  - Contains `Delivery details`, `>Payment<` (heading text exactly `Payment`), `Bank transfer via WhatsApp`, `Our team sends the final total and bank account details on WhatsApp`, `Delivery is arranged with you on WhatsApp.`, `<BagLine`, `(required)`, `Checkout unavailable`, `Retry`, `Loading cart…`, `WHATSAPP_CHECKOUT_NOTICE`, `mainStore || savedOrderConfig.enabled`, `'Order via WhatsApp'`, `'Saving order…'`, `'Order saved'`.
  - Every field keeps its id and name: for each of `firstName lastName email phone address city state`, matches `id="<f>"` and `name="<f>"`.
  - Contains no `Shipping Information`, `Payment method`, `QTY:`, `text-[9px]`, `text-[10px]`, `text-[#A67B5B]`.
  - Logic untouched: the text from `const handleSubmit` up to the line `if (cartLoading)` is byte-identical to the same span at `main` — the test reads `git show main:app/src/pages/Checkout.tsx` via `execFileSync('git', ['show', 'main:app/src/pages/Checkout.tsx'])` and compares that slice (skip with `test.skip` reason if git is unavailable).

- [ ] **Step 2: Run** — Expected: FAIL.

- [ ] **Step 3: Implement.** Labels become sentence case, `text-sm font-medium text-[#5D3A1A]`, required ones end with ` <span className="text-[#8B5A2B]">(required)</span>`; inputs keep their classes' behaviour (focus ring) with a 44px minimum height; section headings "Delivery details" and "Payment" in Playfair; the explainer card and draft/notice block keep their text and links; the order summary card renders each line with `<BagLine item={item} size="compact" />`, then "Items total" `formatNaira(calculatedSubtotal)` and the WhatsApp note. Do not touch state, effects, handlers, conditions or messages.

- [ ] **Step 4: Run** the test, `npm test`, `npx tsc -b`, `npx eslint src/pages/Checkout.tsx`. Expected: PASS.

- [ ] **Step 5: Commit** (controller).

### Task 4: About and Contact

**Files:**
- Modify: `app/src/pages/About.tsx` (rewrite), `app/src/pages/Contact.tsx` (hero + aside; form unchanged), `app/src/components/home/HowOrdering.tsx` (copy "cart" → "bag" only)
- Test: `app/tests/about-contact.test.mjs`

**Interfaces:**
- Consumes: `CategoryTiles` + `categoryTiles()` (`components/home/CategoryTiles`, `lib/homeShowcase`), `HowOrdering`, `TrustLine`, `productService.getProducts({ limit: 100 })`, `formatNgPhone`, `WHATSAPP_URL`, `WHATSAPP_NUMBER`, `BUSINESS_EMAIL`.

- [ ] **Step 1: Write the failing tests:**
  - About contains `ABOUT RIRIS` (or `About Riris` with an `uppercase` class — assert the literal you choose consistently; the plan pins `About Riris` + `uppercase`), `Jewellery chosen with care, ordered on WhatsApp.`, `<CategoryTiles`, `categoryTiles(`, `getProducts({ limit: 100 })`, `<HowOrdering`, `<TrustLine`, `Browse pieces`.
  - About contains none of: `2009`, `50K`, `10K`, `500+`, `15+`, `Brand Partners`, `Years`, `Sustainable`, `sustainab`, `Innovation`, `unsplash`, `thousands`.
  - Contact contains `Talk to us`, `Message us on WhatsApp`, `formatNgPhone(WHATSAPP_NUMBER)`, `BUSINESS_EMAIL`, `WhatsApp` label, and still `prepareContactDraft` / `Open email app` / `Copy draft` (form behaviour kept); no `Contact Us` heading, no `Call`.
  - HowOrdering contains `Add what you love to your bag.` and no `to your cart`.
  - `src/` contains no `unsplash.com` and no `placeholder-product` (walk the tree).

- [ ] **Step 2: Run** — Expected: FAIL.

- [ ] **Step 3: Implement.** About: cream hero (`bg-[#FAF7F2]`), eyebrow, the heading, the one paragraph from the spec (shop in Nigeria; pieces on this site are the ones in stock; every order confirmed personally on WhatsApp; delivery arranged with the buyer), a `Browse pieces` link to `/shop` and an `Order on WhatsApp` link (`WHATSAPP_URL`, `target="_blank" rel="noopener noreferrer"`); then tiles (fetched once on mount, hidden while loading or on error), `HowOrdering`, `TrustLine`. Keep `window.scrollTo(0,0)` on mount. Contact: cream hero "Talk to us" + one line; WhatsApp card first (button `Message us on WhatsApp`, then label `WhatsApp` with `formatNgPhone(WHATSAPP_NUMBER)`, then email as a `mailto:` link); the existing form section kept as is, below or beside, headed "Or prepare an email"; FAQ link kept.

- [ ] **Step 4: Run** the test, `npm test`, `npx tsc -b`, `npx eslint src/pages/About.tsx src/pages/Contact.tsx`. Expected: PASS.

- [ ] **Step 5: Commit** (controller).

## Closing checks (controller)

- `cd app && npm test` all pass; `npx tsc -b` clean; `npx vite build` ok; `npx eslint .` problems ≤ 34.
- Browser check on a live-data build (phone touch 390, desktop 1440): drawer opens from Bag, focus on Close bag, Escape closes and focus returns to Bag, overflow restored; drawer empty/guest state; About shows tiles and no claims; Contact WhatsApp link `https://wa.me/2348072105878`; no horizontal scroll; no console errors; reduced motion → no animation.
- Signed-in flow with the QA account (writes to orders/WhatsApp blocked by the harness): add to bag → drawer → bag page → checkout form filled → submit blocked at the network, button states correct.
