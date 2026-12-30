# Shop and Product Page Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bring the product card, shop page and product page into the direction-A look, removing fake reviews, the unstated delivery promise and hover-only phone buttons.

**Architecture:** Presentation-only changes on top of step one. Small pure helpers (`src/lib/productCardView.ts`, `src/lib/shopView.ts`, `src/lib/productPageView.ts`) carry the decisions that tests pin; components stay thin. Data loading, cart, wishlist and login logic are untouched. Motion reuses `lift`/`rise`/`reveal` from `index.css`.

**Tech Stack:** React 19, Vite 7, TypeScript, Tailwind 3, node:test (`--experimental-strip-types`).

**Spec:** `docs/superpowers/specs/2026-12-30-redesign-shop-product-design.md`

## Global Constraints

- No new dependencies, no database change, no secrets.
- Cart/wishlist/login behaviour unchanged (guests adding to cart still get the sign-in notice).
- Palette: browns `#3B1F0A #5D3A1A #8B5A2B #A67B5B`, accent `#E2B97F`, creams `#FAF7F2 #F5F1E8 #E8DFD0 #D4C4A8`; headings Playfair Display.
- No stock photos anywhere (no `unsplash.com`); no stars or review counts.
- Every `<img` keeps `loading=` and `decoding="async"` (existing test `image-loading.test.mjs`).
- Motion only via existing classes; nothing new moves outside `prefers-reduced-motion` coverage.
- Exact copy: shop header `Our pieces`; delivery note `Delivery is arranged with you on WhatsApp.`; share button `Share on WhatsApp`; section `More like this`; product button `Add to bag`.
- Sibling imports in files that tests import use the `.ts` extension. Commits: no AI attribution lines.

## Review Focus

1. **A product with no photo, or a photo link that 404s:** the card shows a cream block with the product's initial, never a stock photo or a broken-image icon. Test in Task 1.
2. **A phone (no mouse hover):** the bag button and wishlist heart are visible on every card without hovering. Static test in Task 1, browser check at 390px.
3. **Arriving from a home tile with `?category=Pearl%20necklace`:** the "Pearl necklace" chip is highlighted and the list is filtered; tapping "All" clears only the category, keeping search and sort. Test in Task 2.
4. **A product alone in its category (Jean chain), or the only product in the shop:** "More like this" fills with other pieces, and is hidden when there are none. Test in Task 3.
5. **A product name with `&`, `#` or spaces shared to WhatsApp:** the message keeps the whole name and link (properly encoded). Test in Task 3.

---

### Task 1: New product card and 2-column phone grid

**Files:**
- Create: `app/src/lib/productCardView.ts`
- Modify: `app/src/components/product/ProductCard.tsx`, `app/src/components/product/ProductGrid.tsx`
- Test: `app/tests/product-card.test.mjs`

**Interfaces:**
- Produces:
  - `cardPhoto(product: Partial<Product> & { image?: string | null }): string | null`: the first non-blank `images[]` entry, otherwise a non-blank legacy `image`, otherwise `null`.
  - `initialOf(name: string | undefined): string`: the first letter, upper-cased, or `'R'` when the name is empty.
  - `ProductCard` keeps its props `{ product: Product }`. `ProductGrid` keeps its props.

- [ ] **Step 1: Write the failing tests** in `tests/product-card.test.mjs`:
  - `cardPhoto({ images: ['', 'https://x/b.webp'] })`. Expected: `'https://x/b.webp'`.
  - `cardPhoto({ images: [], image: 'https://x/a.webp' })`. Expected: `'https://x/a.webp'`.
  - `cardPhoto({ images: ['  '] })`. Expected: `null`.
  - `initialOf('pearl necklace')`. Expected: `'P'`.
  - `initialOf('')`. Expected: `'R'`.
  - Static checks on `ProductCard.tsx`:
    - no `unsplash.com`, no `Star`, no `isHovered`;
    - contains `onError`;
    - contains `[@media(hover:hover)]` (buttons are visible by default and hidden only on hover-capable devices);
    - contains `lift`.
  - Static check on `ProductGrid.tsx`: contains `grid-cols-2`.
- [ ] **Step 2: Run** `cd app && node --experimental-strip-types --test tests/product-card.test.mjs`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement.**
  - Card layout:
    - white card with `rounded-3xl` and a `#E8DFD0` border, plus `lift`;
    - a 3:4 photo that scales to 1.05 on group hover;
    - category label, name (Playfair, 2 lines max) and price `₦{product.price.toLocaleString()}`, with compare-at price struck through when higher;
    - badges kept: discount, `✦ Featured`, `Out of Stock`.
  - Buttons:
    - the heart (existing `WishlistButton`) and a round bag button that calls the existing `handleAddToCart`, top-right;
    - shown by default, with `[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100`.
  - The "Quick view" eye button is removed (the whole card links to the product).
  - Photo fallback: a `broken` state set by `onError`. When `cardPhoto` is `null` or the photo broke, render a `#F5F1E8` block with `initialOf(product.name)` in Playfair, `#D4C4A8`.
  - Grid classes: `grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-6`.
- [ ] **Step 4: Run** the test file, then `npm test` and `npx tsc -b`. Expected: all pass.
- [ ] **Step 5: Commit** with the message `New product card: always-visible buttons on phones, no stock photo fallback, two columns on phones`.

### Task 2: Shop page with category chips

**Files:**
- Create: `app/src/lib/shopView.ts`
- Modify: `app/src/pages/Shop.tsx`
- Delete: `app/src/components/product/ProductFilter.tsx` (only Shop uses it)
- Test: `app/tests/shop-page.test.mjs`

**Interfaces:**
- Consumes: `categoryTiles(products): CategoryTile[]` from `src/lib/homeShowcase.ts`.
- Produces:
  - `type ShopChip = { label: string; category: string | undefined; count: number; active: boolean }`.
  - `shopChips(tiles: CategoryTile[], activeCategory: string | undefined): ShopChip[]`: an `All` chip first (`category: undefined`, `count` = the sum of the counts, active when no category is set), then one chip per tile in tile order, active when `tile.name === activeCategory`.
  - `withCategory(filters: ProductFilters, category: string | undefined): ProductFilters`: same filters with `category` replaced and `page: 1`; search, sort, featured and inStock are kept.

- [ ] **Step 1: Write the failing tests** in `tests/shop-page.test.mjs`:
  - `shopChips` on tiles Pearl necklace 3, Engraved jewelry 1, Jean chain 1, with active `'Pearl necklace'`:
    - labels are `['All', 'Pearl necklace', 'Engraved jewelry', 'Jean chain']`;
    - the All count is 5;
    - only the Pearl chip is active.
  - `shopChips([], undefined)`. Expected: `[{ label: 'All', category: undefined, count: 0, active: true }]`.
  - `withCategory({ page: 3, search: 'heart', sort: 'price', category: 'Jean chain' }, undefined)`. Expected: `{ page: 1, search: 'heart', sort: 'price', category: undefined }`.
  - Static checks on `Shop.tsx`:
    - contains `Our pieces`;
    - no `ProductFilter`, no `viewMode`, no `The Store`, no `minPrice` input;
    - contains `aria-pressed`, so chips and toggles announce their state;
    - contains `Featured` and `In stock`.
- [ ] **Step 2: Run** `node --experimental-strip-types --test tests/shop-page.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Header: on a `#F5F1E8` background, with the `rise` class:
    - the eyebrow `JEWELLERY · ORDERED ON WHATSAPP`;
    - the h1 `Our pieces`;
    - one line of text: `Tap a category, or search for something you have in mind.`
  - Categories and counts: on mount, fetch `productService.getProducts({ limit: 48 })` once, then `categoryTiles`, then chips. This replaces `getCategories`.
  - Chips: rounded-full buttons with `aria-pressed`. Active chip: `bg-[#5D3A1A] text-[#FAF7F2]`. Inactive: border `#D4C4A8`. Each shows its count in a lighter weight. Clicking calls `handleFilterChange(withCategory(filters, chip.category))`.
  - Toolbar: the search box and a sort `<select>` with the existing six options (copy them from the deleted ProductFilter), plus two toggle buttons, `Featured` and `In stock`, with `aria-pressed`, flipping `featured` and `inStock` with `page: 1`. Keep the "Showing x of y" text and the existing pagination.
- [ ] **Step 4: Run** the shop tests, then `npm test`, `npx tsc -b` and `npx eslint src/pages/Shop.tsx src/lib/shopView.ts`. Expected: all clean.
- [ ] **Step 5: Commit** with the message `Shop page: category chips, search, sort and two toggles in the new style`.

### Task 3: Product page

**Files:**
- Create: `app/src/lib/productPageView.ts`, `app/src/components/product/MoreLikeThis.tsx`
- Modify: `app/src/pages/ProductDetail.tsx`
- Test: `app/tests/product-page.test.mjs`

**Interfaces:**
- Consumes: `ProductGrid` (Task 1); `TrustLine` from `src/components/home/TrustLine.tsx`.
- Produces:
  - `whatsappShareUrl(name: string, pageUrl: string): string`. Returns ``https://wa.me/?text=${encodeURIComponent(`${name} ${pageUrl}`)}``.
  - `moreLikeThis(product: Product, all: Product[], n = 4): Product[]`. Other products (by `_id`) from the same category first, then the rest, at most `n`.
  - `<MoreLikeThis product={product} />` fetches `productService.getProducts({ limit: 48 })` and renders the section `More like this` with `ProductGrid`. It renders nothing when `moreLikeThis` returns `[]`.

- [ ] **Step 1: Write the failing tests** in `tests/product-page.test.mjs`:
  - `whatsappShareUrl('Ring & Chain #1', 'https://riris-emporium.vercel.app/product/abc')`. Expected: `'https://wa.me/?text=Ring%20%26%20Chain%20%231%20https%3A%2F%2Friris-emporium.vercel.app%2Fproduct%2Fabc'`.
  - `moreLikeThis` for the Jean chain product, out of 3 Pearl products, 1 Jean chain and 1 Engraved product: returns 4 products, none of them the Jean chain itself.
  - `moreLikeThis` for a Pearl product, out of 3 Pearl products and 2 others: the first two results are the other Pearl products.
  - `moreLikeThis(p, [p])`. Expected: `[]`.
  - Static checks on `ProductDetail.tsx`:
    - none of `Verified Reviews`, `2-3 business days`, `activeTab`, `Star`, `disabled aria-label="Sharing unavailable"`;
    - contains `Delivery is arranged with you on WhatsApp.`, `Share on WhatsApp`, `Add to bag`, `<TrustLine />` and `<MoreLikeThis`.
- [ ] **Step 2: Run** `node --experimental-strip-types --test tests/product-page.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement.** Keep the data loading, `handleAddToCart`, quantity, stock badge and `WishlistButton`.
  - Main photo: `rounded-3xl` with a white 6px frame. Keep `loading="eager" fetchPriority="high"`. Keep the thumbnails.
  - Missing photo: the initial block from Task 1 (`initialOf`), instead of the missing `/placeholder-product.jpg`.
  - Info column, with the `rise` class, in this order:
    1. the category chip;
    2. the h1;
    3. the price (Playfair, `#5D3A1A`);
    4. the description as a paragraph;
    5. the quantity and stock badge;
    6. `Add to bag` (full width, `rounded-full`, `bg-[#5D3A1A]`) and the heart;
    7. `Share on WhatsApp`, an `<a target="_blank" rel="noopener noreferrer">` to `whatsappShareUrl(product.name, window.location.href)` with the `MessageCircle` icon;
    8. the delivery note with the `Truck` icon;
    9. a small SKU line.
  - Below the grid: `<TrustLine />`, then `<MoreLikeThis product={product} />`.
  - Remove the tabs, stars, Shipping and Reviews content, the two-icon trust grid and the disabled share button.
- [ ] **Step 4: Run** the product-page tests, then `npm test`, `npx tsc -b` and `npx eslint src/pages/ProductDetail.tsx src/components/product/MoreLikeThis.tsx src/lib/productPageView.ts`. Expected: all clean.
- [ ] **Step 5: Check it in a real browser** against the live-data build on port 4173 (order and WhatsApp requests are blocked by the harness). Take screenshots at 390×844 and 1440×900.
  - **Shop page:** chips show `All 5`, `Pearl necklace 3`, `Engraved jewelry 1`, `Jean chain 1`. `/shop?category=Pearl%20necklace` highlights the Pearl chip and shows 3 cards. `All` keeps a typed search.
  - **Cards:** at 390px the bag and heart buttons are visible without hovering, and the grid has 2 columns.
  - **Product page:** no stars and no tabs. The share link starts with `https://wa.me/?text=`. "More like this" on Jean chain shows 4 cards.
  - **Console:** no errors.
- [ ] **Step 6: Commit** with the message `Product page: clear details, share on WhatsApp, delivery note and more like this`.

## Closing checks (after the last task)

- Run `cd app && npm test && npx tsc -b && npx vite build`. Expected: all pass. eslint must report no more problems than `origin/main` (44 today).
- Open the PR, describing it in the git-sync shape (Door: two-way; Blast radius: users), and wait for green checks. Merge only with the owner's yes, then check production at 390px.
