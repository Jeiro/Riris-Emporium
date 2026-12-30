# Redesign direction A Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Light, fast product photos (resized on upload, old ones shrunk by a staff tool, lazy loading) and the new direction-A home page built from live products.

**Architecture:** Photo shrinking is a browser-side helper (`createImageBitmap` + canvas → WebP) used by the existing upload service and by a staff "Shrink old photos" tool on the admin Products page. The home page is split into small components fed by a pure helper that derives categories and hero photos from the products already fetched. Motion is CSS keyframes in `index.css`, switched off under reduced motion.

**Tech Stack:** React 19, Vite 7, TypeScript, Tailwind, Supabase Storage, node:test (`--experimental-strip-types`).

**Spec:** `docs/superpowers/specs/2026-12-30-redesign-direction-a-design.md`

## Global Constraints

- Photos: longest side ≤ **1600 px**, `image/webp` quality **0.82**; fall back to `image/jpeg` **0.85** when the browser returns a non-WebP blob.
- Upload options: `contentType` set to the output type, `cacheControl: '31536000'`, `upsert: false`.
- Shrunk files are named `products/<timestamp>-<random>-<base>-1600.<webp|jpg>`; the `-1600.` marker means "already shrunk".
- No new runtime dependencies. No database schema change. No secrets.
- Every write path calls `assertStoreWritable()` first (preview links stay read-only).
- Palette stays: browns `#3B1F0A #5D3A1A #8B5A2B #A67B5B`, creams `#F5F1E8 #E8DFD0 #D4C4A8`; fonts Playfair Display / existing body font.
- All motion stops under `@media (prefers-reduced-motion: reduce)`.
- WhatsApp link: `https://wa.me/2348072105878` (from `WHATSAPP_NUMBER` in `src/lib/whatsappCheckout.ts`).
- Sibling imports inside files that tests import use the `.ts` extension.
- Commits: no AI attribution lines.

## Review Focus

1. **iPhone HEIC photo picked on Chrome/Android:** the browser cannot decode it. Expect the original to upload unchanged (today's behaviour), not an error that blocks saving. Test in Task 1.
2. **A photo used by two products during "Shrink old photos":** both products must point at the one new file, and the original is deleted only once neither still uses it. Test in Task 2.
3. **The tool stopped halfway (tab closed, network drop):** re-running must skip photos already shrunk and finish the rest, never shrinking twice. Test in Task 2.
4. **A product whose photo is an outside link (not our bucket) or empty:** the tool leaves it alone, and the home page shows the placeholder instead of a broken image. Tests in Tasks 2 and 4.
5. **Fewer than three products (or none) on the home page:** the hero shows the photos it has, and the categories section is hidden when there are none. No crash, no empty frames. Test in Task 4.

---

### Task 1: Shrink photos on upload

**Files:**
- Create: `app/src/lib/photoShrink.ts`
- Modify: `app/src/services/imageService.ts`
- Test: `app/tests/photo-shrink.test.mjs`

**Interfaces:**
- Produces:
  - `MAX_PHOTO_SIDE = 1600`
  - `fitWithin(width: number, height: number, max?: number): { width: number; height: number }`: keeps aspect ratio, never enlarges, rounds to integers, min 1.
  - `shrunkFileName(originalName: string, ext: 'webp' | 'jpg', now?: number, rand?: string): string`: returns `products/<now>-<rand>-<base>-1600.<ext>`, where `<base>` is the name without extension, lower-cased, non `[a-z0-9]` runs → `-`, trimmed of `-`, max 40 chars, `photo` if empty.
  - `isShrunkPath(path: string): boolean`: true when the path ends with `-1600.webp` or `-1600.jpg`.
  - `type Shrinker = (file: Blob) => Promise<{ blob: Blob; ext: 'webp' | 'jpg' }>`.
  - `shrinkPhoto: Shrinker`: browser implementation via `createImageBitmap(file, { imageOrientation: 'from-image' })` and a canvas; the output is `toBlob('image/webp', 0.82)`, or JPEG 0.85 when the result type isn't webp.
  - `uploadPhoto(bucket: PhotoBucket, file: File, shrink?: Shrinker): Promise<{ url: string; path: string }>`. `PhotoBucket` is `{ upload(path, body, opts): Promise<{ error: { message: string } | null }>; getPublicUrl(path): { data: { publicUrl: string } } }`. If `shrink` throws, it uploads the original under its old naming scheme with `contentType: file.type` and the same cache options.
  - `imageService.uploadProductImage(file)` keeps its signature and return value, and now calls `uploadPhoto(supabase.storage.from('product-images'), file)`.

- [ ] **Step 1: Write the failing tests** in `tests/photo-shrink.test.mjs`:
  - `fitWithin(4032, 2268)` → `{ width: 1600, height: 900 }`; `fitWithin(2268, 4032)` → `{ width: 900, height: 1600 }`; `fitWithin(809, 1080)` → `{ width: 809, height: 1080 }` (never enlarges).
  - `shrunkFileName('IMG 0042.HEIC', 'webp', 1700000000000, 'abc123')` → `'products/1700000000000-abc123-img-0042-1600.webp'`; `shrunkFileName('.jpg', 'jpg', 1, 'r')` → `'products/1-r-photo-1600.jpg'`.
  - `isShrunkPath('products/1-r-x-1600.webp') === true`; `isShrunkPath('products/1-r-IMG_1.jpeg') === false`.
  - `uploadPhoto` with a fake bucket and a fake shrinker that returns `{ blob, ext: 'webp' }`: exactly one upload, path matching `/^products\/\d+-[a-z0-9]+-ring-1600\.webp$/`, opts `{ contentType: 'image/webp', cacheControl: '31536000', upsert: false }`, result url from `getPublicUrl`.
  - `uploadPhoto` with a shrinker that rejects (the HEIC case): one upload of the original `File`, path ending `-ring.heic`, `contentType: 'image/heic'`.
  - `uploadPhoto` when the bucket returns `{ error: { message: 'denied' } }`: rejects with `'Upload failed: denied'`.
  - A static check that `src/services/imageService.ts` contains `uploadPhoto(` and no longer contains `.upload(filePath, file)`.

- [ ] **Step 2: Run to see them fail.** Run `cd app && node --experimental-strip-types --test tests/photo-shrink.test.mjs`. Expected: FAIL (cannot find `src/lib/photoShrink.ts`).

- [ ] **Step 3: Implement `src/lib/photoShrink.ts`** with the interfaces above, and point `imageService.uploadProductImage` at `uploadPhoto` after `assertStoreWritable()`. Drop the `console.log` lines. `shrinkPhoto` should use `OffscreenCanvas` when it exists and fall back to `document.createElement('canvas')`, and call `bitmap.close()` when done.

- [ ] **Step 4: Run to see them pass.** Run the same command. Expected: all PASS. Then run `npm test` and `npx tsc -b`: all pass, no type errors.

- [ ] **Step 5: Check in a real browser.** Build against live (the command is in the ledger) and serve the build on port 4173 with writes blocked. Log in as QA staff, open Add Product, pick `scratchpad/redesign/photos/p1.jpeg` (674 KB, 2268×4032), and capture the blocked upload request. Expected: body type `image/webp`, size under 150 KB, path ending `-1600.webp`.

- [ ] **Step 6: Commit.**
```bash
git add app/src/lib/photoShrink.ts app/src/services/imageService.ts app/tests/photo-shrink.test.mjs
git commit -m "Resize product photos to 1600px WebP before upload and strip their metadata"
```

### Task 2: "Shrink old photos" staff tool

**Files:**
- Create: `app/src/lib/photoBackfill.ts`, `app/src/components/admin/ShrinkPhotosButton.tsx`
- Modify: `app/src/pages/admin/Products.tsx`
- Test: `app/tests/photo-backfill.test.mjs`

**Interfaces:**
- Consumes: `shrinkPhoto`, `shrunkFileName`, `isShrunkPath`, `type Shrinker` (Task 1); `storagePathFromPublicUrl(url): string | null` from `src/lib/productPayload.ts`.
- Produces:
  - `type PhotoRow = { id: string; image: string | null; images?: string[] | null }`.
  - `planBackfill(rows: PhotoRow[]): { url: string; path: string; productIds: string[] }[]`: one entry per distinct bucket photo that is not yet shrunk. It skips outside links, empty values and `isShrunkPath` paths, and sorts by path.
  - `replaceUrl(row: PhotoRow, from: string, to: string): Pick<PhotoRow, 'image' | 'images'>`: swaps every occurrence. It returns `images` only when the row has an `images` array.
  - `type BackfillDeps = { listRows(): Promise<PhotoRow[]>; download(path): Promise<Blob>; upload(path, blob, contentType): Promise<string /* public url */>; updateRow(id, patch): Promise<void>; remove(path): Promise<void>; shrink: Shrinker }`.
  - `runBackfill(deps: BackfillDeps, onProgress?: (done: number, total: number) => void): Promise<{ shrunk: number; failed: { path: string; message: string }[]; removed: number }>`. For each planned photo, in order: download, shrink, upload under `shrunkFileName`, then `updateRow` every product that uses it. Then it reloads rows with `listRows()` and removes the old path if no row still references it. A failure on one photo is recorded and the run moves on to the next.
  - `<ShrinkPhotosButton />`: shown on the admin Products page only when `mainStore` is true. The button reads "Shrink old photos". `window.confirm` text: `"Make every product photo smaller (1600px WebP) and delete the full-size originals? Photos stay the same to customers. This takes a minute."` While running it shows "Shrinking n of N…", then "Done: n photos made smaller." plus "n failed" when any failed. It calls `assertStoreWritable()` first.

- [ ] **Step 1: Write the failing tests** in `tests/photo-backfill.test.mjs`. Use in-memory fake deps whose `shrink` returns `{ blob: new Blob(['x']), ext: 'webp' }`, and bucket URLs `https://zsbsvlizuisbjnbtyezq.supabase.co/storage/v1/object/public/product-images/products/<name>`:
  - `planBackfill`: two rows sharing `a.jpeg`, one with `b.jpeg`, one with an `https://images.unsplash.com/...` link, one `null`, one already `x-1600.webp` → two entries, `a` with both product ids.
  - `replaceUrl` on `{ image: A, images: [A, B] }` → `{ image: N, images: [N, B] }`; on `{ image: A }` (no images) → `{ image: N }` only.
  - **Shared photo:** `runBackfill` updates both rows to the same new url, removes `products/a.jpeg` exactly once, and returns `{ shrunk: 2, removed: 2, failed: [] }`.
  - **Still referenced:** when a third row (added by `listRows` on the reload) still uses `a.jpeg`, `a.jpeg` is not removed.
  - **Re-run:** running `runBackfill` again on the resulting rows makes zero downloads.
  - **One failure:** when `download('products/b.jpeg')` rejects, `failed` has `b` with the message, `a` still completes, and `b.jpeg` is not removed.
  - A static check: `Products.tsx` renders `ShrinkPhotosButton` behind `mainStore`.

- [ ] **Step 2: Run to see them fail.** Run `node --experimental-strip-types --test tests/photo-backfill.test.mjs`. Expected: FAIL (module missing).

- [ ] **Step 3: Implement** `photoBackfill.ts` (pure, deps injected) and `ShrinkPhotosButton.tsx`, which wires real deps:
  - `listRows`: `supabase.from('products').select('*')`, mapped to `PhotoRow` (keep `images` only if the column came back).
  - `download`: `storage.from('product-images').download`.
  - `upload`: `uploadPhoto`-style upload with the same options.
  - `updateRow`: `from('products').update(patch).eq('id', id)`.
  - `remove`: `storage.from('product-images').remove([path])`.

- [ ] **Step 4: Run to see them pass.** Run the backfill tests, then `npm test` and `npx tsc -b`. Expected: all pass.

- [ ] **Step 5: Check in a real browser (writes blocked).** On the 4173 build as QA staff, open the Products page, click "Shrink old photos" and accept the confirm. Expected: the first storage download is allowed (it's a read), and the upload and product update requests are captured and blocked. The page shows "1 failed"-style messages rather than freezing, and no live data changed. Running it for real on live is the owner's call after merge (see Closing checks).

- [ ] **Step 6: Commit.**
```bash
git add app/src/lib/photoBackfill.ts app/src/components/admin/ShrinkPhotosButton.tsx app/src/pages/admin/Products.tsx app/tests/photo-backfill.test.mjs
git commit -m "Add a staff tool that shrinks existing product photos and removes the originals"
```

### Task 3: Lazy-load every image

**Files:**
- Modify: every `app/src/**/*.tsx` with an `<img` (16 tags today; `grep -rn "<img" app/src --include=*.tsx`)
- Test: `app/tests/image-loading.test.mjs`

**Interfaces:**
- Produces: the rule "every `<img` has `loading=` and `decoding="async"`". Hero photo 1 (Task 4) uses `loading="eager"` and `fetchPriority="high"`.

- [ ] **Step 1: Write the failing test.** It walks `src/**/*.tsx`, finds each `<img ... >` tag (multi-line), and asserts that each has `loading=` and `decoding="async"`. On failure it lists `file:line`.
- [ ] **Step 2: Run it.** Run `node --experimental-strip-types --test tests/image-loading.test.mjs`. Expected: FAIL listing 16 tags.
- [ ] **Step 3: Add the attributes.** Use `loading="lazy" decoding="async"` everywhere except the logo in the header, which gets `loading="eager"`. Images inside a fixed-ratio box already reserve their space; add `width`/`height` to the logo only.
- [ ] **Step 4: Run to see it pass.** Run the same test, then `npm test`. Expected: PASS.
- [ ] **Step 5: Commit.** `git add` the changed files and the test, with the message "Load images lazily and decode them off the main thread".

### Task 4: Direction-A home page

**Files:**
- Create: `app/src/lib/homeShowcase.ts`, `app/src/components/home/HeroShimmer.tsx`, `CategoryMarquee.tsx`, `CategoryTiles.tsx`, `HowOrdering.tsx`, `TrustLine.tsx` (all in `app/src/components/home/`)
- Modify: `app/src/pages/Home.tsx`, `app/src/index.css`
- Test: `app/tests/home-showcase.test.mjs`

**Interfaces:**
- Consumes: `Product` (`src/types`), `productService.getFeaturedProducts(8)`, `productService.getProducts({ limit: 48 })`, `ProductGrid`, `WHATSAPP_NUMBER`.
- Produces:
  - `type CategoryTile = { name: string; href: string; image: string | null; count: number }`.
  - `categoryTiles(products: Product[]): CategoryTile[]`. Unique non-empty categories, ordered by count descending then name. `href` is `/shop?category=${encodeURIComponent(name)}`. `image` is the first product of that category whose `images[0]` is a non-empty string, else `null`.
  - `heroPhotos(featured: Product[], all: Product[], n = 3): Product[]`. Up to `n` distinct products that have a photo: featured ones first, then the rest of `all`.
  - Components are presentational and take these as props; `Home.tsx` fetches the data once and passes it down.

Copy (exact):
- Eyebrow: `JEWELLERY · ORDERED ON WHATSAPP`
- Heading: `Pieces that catch` / `the light.` (the second line has the shimmer)
- Paragraph: `Pearls, chains and engraved keepsakes, chosen by hand in Nigeria. Pick what you love, send it to us on WhatsApp, and we'll confirm everything with you personally.`
- Buttons: `Shop the collection` → `/shop`; `How ordering works` → `#how-ordering`
- Sections: `This week's pieces` (featured, with a "View all" link to `/shop?featured=true`); `Shop by category`; `How ordering works` (`id="how-ordering"`); `New arrivals`.
- Steps:
  1. `Pick your pieces`: `Add what you love to your cart. No account needed to browse.`
  2. `Send it on WhatsApp`: `Your order arrives in our chat with every detail filled in.`
  3. `Confirm and pay`: `We confirm the price and delivery with you, then you pay by bank transfer.`
- Trust line: `Every order is confirmed with you personally, on WhatsApp.`, with a link `Chat with us` → `https://wa.me/2348072105878` (`target="_blank" rel="noopener noreferrer"`).
- Remove: the Unsplash hero, the features strip (including "24/7 Support"), the stock category grid and the stock promo banner.

Motion (in `index.css`, `@layer utilities`):
- `.shimmer-text`: a gradient `#8B5A2B → #E2B97F → #5D3A1A` with `background-clip: text`, animating `background-position` over 6s infinite.
- `.float-a`/`.float-b`/`.float-c`: `translateY` 0 → -14px over 6s / 7s / 8s ease-in-out, alternating.
- `.marquee-track`: `translateX` 0 → -50% over 28s linear infinite. The track renders its items twice, and the band sits at `rotate(-2deg)`.
- `.reveal`: fades and rises 16px on scroll, using `IntersectionObserver` in a tiny `useReveal()` hook inside `HowOrdering.tsx`.
- `@media (prefers-reduced-motion: reduce) { .shimmer-text, .float-a, .float-b, .float-c, .marquee-track { animation: none } .reveal { opacity: 1; transform: none } }`.

- [ ] **Step 1: Write the failing tests** in `tests/home-showcase.test.mjs`:
  - `categoryTiles` on 3 Pearl necklace, 1 Jean chain and 1 Engraved jewelry (whose photo is `''`) → names in order `['Pearl necklace', 'Engraved jewelry', 'Jean chain']`; `Engraved jewelry` has `image === null`; the Pearl href is `'/shop?category=Pearl%20necklace'`.
  - `categoryTiles([])` → `[]`.
  - `heroPhotos` with 1 featured and 4 others (one without a photo) → 3 products, featured first, none without a photo. With 2 products total → 2.
  - Static checks on `Home.tsx` plus `components/home/*`:
    - no `unsplash.com` and no `24/7`;
    - contains `Pieces that catch` and `id="how-ordering"`;
    - `index.css` contains `prefers-reduced-motion` and `.marquee-track`;
    - `Home.tsx` hides the category section when `tiles.length === 0` (assert the source contains `tiles.length > 0 &&`).
- [ ] **Step 2: Run to see them fail.** Run `node --experimental-strip-types --test tests/home-showcase.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement `homeShowcase.ts`, the five components, the CSS and the new `Home.tsx`.** Follow artboard A of the canvas (https://claude.ai/artifact/NMeZ1ELbwdgbaYBeA2mAZ9) for layout:
  - the hero is two columns on desktop and stacked on phone, with photos under the text;
  - the floating photos are rounded 24px with a white 6px frame and a soft shadow;
  - the price chip shows `₦{product.price.toLocaleString()}` like the product card;
  - a tile with `image === null` shows a cream block with the category initial.
- [ ] **Step 4: Run to see them pass.** Run the home tests, then `npm test`, `npx tsc -b` and `npx eslint src/pages/Home.tsx src/components/home src/lib/homeShowcase.ts`. Expected: all clean.
- [ ] **Step 5: Check in a real browser against live** (port 4173 build, writes blocked). Look at the home page at 390×844 and at 1440×900, with screenshots of each.
  - Real products are in the hero and in "This week's pieces".
  - The marquee lists Pearl necklace, Jean chain and Engraved jewelry, and clicking a tile lands on the filtered shop.
  - "How ordering works" scrolls to the steps.
  - Add to cart still works from a card.
  - With `reducedMotion: 'reduce'` emulated, the computed `animation-name` of `.marquee-track` is `none`.
  - No console errors.
  - Image bytes on the first screen at 390px are recorded in the ledger.
- [ ] **Step 6: Commit.** `git add` the new and changed files with the message "Rebuild the home page in the Shimmer showcase design using live products".

## Closing checks (after the last task)

- Run `cd app && npm test && npx tsc -b && npx vite build`. Expected: all pass.
- Open the PR, describing it in the git-sync shape (Door: two-way; Blast radius: users), and wait for green checks.
- **After merge, an owner action that needs a yes:** a staff member runs "Shrink old photos" once on the live site. Then check with `q.sh` that every active product `image` ends in `-1600.webp`, that the home page shows the photos, and that one downloaded photo has no GPS data (`python3 -c "from PIL import Image; print(34853 in Image.open('x').getexif())"` → `False`).
