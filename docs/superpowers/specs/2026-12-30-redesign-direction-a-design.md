# Redesign, direction A ("Shimmer showcase") — design

Status: approved by the owner on 2026-12-30 ("go ahead … write the plan to build direction A,
starting with the photo resizing"). Direction picked by Claude at the owner's request, after
research; mockups: https://claude.ai/artifact/NMeZ1ELbwdgbaYBeA2mAZ9 (artboard A).

## Why
The owner wants a modern, animated, "jaw-dropping" site that keeps the colour palette. Research
(jewellery e-commerce guides; Nigeria device/data studies; web.dev Core Web Vitals case studies)
says: photos sell jewellery, most customers are on mid-range Android phones paying for data, and
speed moves sales. So the redesign starts by making photos light, then adds motion that costs
little.

## Findings this design answers
- Product photos are served as uploaded: 2 MB for five products, up to 4032 px and 674 KB each.
  The same photo at 1600 px WebP is ~10–60 KB.
- Live photos keep their camera metadata, including **GPS location** (checked: an iPhone 13 photo
  with GPS). Anyone downloading a product photo can see where it was taken.
- The home page shows stock photos and the categories Clothing, Accessories, Home & Living, Beauty,
  and claims "24/7 Support". None of these describe the shop.

## Goals
1. Every photo staff upload is resized in the browser before upload: longest side at most
   **1600 px**, **WebP** at quality **0.82** (JPEG 0.85 where the browser cannot encode WebP),
   metadata removed (re-encoding drops it). Files keep immutable names and are cached for a year.
2. Staff get a one-click **"Shrink old photos"** tool on the admin Products page that re-encodes
   every existing product photo the same way and points the product at the new file. The original
   file is then deleted (this removes the GPS data) unless another product still uses it; the tool
   asks for confirmation first.
3. Images load lazily and reserve their space: `loading="lazy"` and `decoding="async"` on every
   `<img>` except the first hero photo (`fetchpriority="high"`); width/height or aspect-ratio set.
4. New home page in direction A, built from live data:
   - Hero: heading "Pieces that catch the light." with a shimmer on "the light."; eyebrow
     "JEWELLERY · ORDERED ON WHATSAPP"; the mockup's paragraph; buttons "Shop the collection"
     (`/shop`) and "How ordering works" (scrolls to the steps); three floating photos from real
     products and a price chip for the first.
   - A tilted brown marquee of the shop's real categories, each linking to `/shop?category=…`.
   - "This week's pieces": featured products with the existing `ProductGrid` (cart and wishlist
     behaviour unchanged).
   - "Shop by category": one tile per real category with its first product photo (replaces the
     stock grid).
   - "How ordering works": three steps — Pick your pieces / Send it on WhatsApp / Confirm and pay
     (copy from the mockup, without the engraving line until engraving exists).
   - Trust line from direction B: "Every order is confirmed with you personally, on WhatsApp."
     with a "Chat with us" link to `https://wa.me/2348072105878`.
   - "New arrivals" kept.
   - Removed: stock hero photo, features strip (incl. "24/7 Support"), stock promo banner.
5. Motion is CSS only (transform/opacity), no new animation library, and stops entirely under
   `prefers-reduced-motion: reduce`.

## Non-goals
- Restyling the other pages (shop, product, cart, checkout, admin) — a later plan.
- Engraving preview (waits for the engraving decisions).
- Video. (A hero video would cost data; if one is ever added it needs a phone-sized encode, a
  poster image and no autoplay on Save-Data.)

## Approaches considered (photo resizing)
1. **Resize in the staff member's browser before upload (picked).** No server, no secrets, works
   on the free plan; the staff session already has upload rights.
2. Supabase image transformations (resize on request). Needs a paid plan feature and keeps the
   GPS-carrying originals public.
3. A server function that resizes after upload. Needs the secret database key on Vercel and an
   image library in the function.

## Constraints
- No new runtime dependencies; no secrets; no live database schema change.
- The tool runs only with a staff session; it never runs on preview links (`assertStoreWritable`).
- Old orders show the product's current photo (`fillItemImages`), so replacing a product's photo
  is safe for order pages.
- Works with or without PR #7 (photo gallery): when a product row has `images`, those photos are
  shrunk too and the cover stays `images[0]`.

## Left to the builder
Component split of the home page, exact animation timings (mockup values are the reference),
loading skeletons.
