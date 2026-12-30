# Redesign, direction A, step two: shop and product pages — design

Status: approved by the owner on 2026-12-30 ("alright go ahead") after the design below was shown
in chat. Builds on step one (home page, PR #10, live) and its motion system in `app/src/index.css`.

## Why
The home page now looks and moves like a jewellery showcase; the shop list and product page still
look like a generic template. A visitor — usually on a mid-range Android phone — should find a
piece fast, trust it, and send the order on WhatsApp, without the look changing between pages.

## Findings this design answers (checked 2026-12-30)
- Product page shows a star with "0" and "0 Verified Reviews" and an empty Reviews tab; the shop
  has no reviews.
- Its Shipping tab promises "Express delivery available (2-3 business days)", which the owner
  never stated; the rest of the site says delivery is arranged on WhatsApp.
- Live descriptions are 11–56 characters, so the three-tab box is mostly empty.
- The Share button is disabled; the shop's grid/list switch does nothing.
- Shop header says "The Store … premium products" above a heavy filter sidebar (sort, category,
  price range, in stock, featured) for 5 products in 3 categories.
- Product cards show Add to Cart and the wishlist heart only on mouse hover: phone shoppers never
  see them. The grid is one column on phones. A broken photo falls back to a stock Unsplash watch.

## Goals
1. **New product card** (used on home, shop, "More like this"): photo 3:4 with lift on hover,
   name, price; wishlist heart and a bag button always visible on touch screens, revealed on hover
   with a mouse; a missing or broken photo shows a cream block with the product's initial (no stock
   photo); stars hidden (no reviews). Grid is 2 columns on phones.
2. **Shop page**: short cream header "Our pieces"; a row of category chips with counts (All +
   each real category), tapping one filters (`?category=`); search box and sort menu stay; two
   small toggles "Featured" and "In stock"; pagination stays. Removed: dark header, sidebar,
   price range boxes, grid/list switch.
3. **Product page**: large photo with thumbnails (works for one photo now and for the gallery of
   PR #7 later); category, name, price and the description shown directly (no tabs); stock badge,
   quantity, "Add to bag", wishlist, and a working **Share on WhatsApp** button
   (`https://wa.me/?text=<name> <page url>`); a note "Delivery is arranged with you on WhatsApp.";
   the trust line "Every order is confirmed with you personally, on WhatsApp." with "Chat with
   us"; "More like this": up to 4 other products from the same category (then others).
   Removed: stars, reviews, tabs, the 2–3 days promise, the two tiny trust icons.
4. Motion uses the existing classes (`lift`, `rise`, `reveal`) and stops under reduced motion.

## Non-goals
Header/footer/menu, cart, checkout, About, Contact, admin (later steps); engraving; reviews.

## Approaches
1. **Restyle the existing pages in place, reusing step one's components and CSS (picked).** Data
   and cart logic stay as they are; only presentation changes. Lowest risk.
2. Rebuild shop and product pages from scratch with new data hooks. More churn for no visible gain.
3. Only restyle (colours/spacing) without changing layout. Leaves the fake reviews, the delivery
   promise and the hidden phone buttons — fails the why.

## Constraints
- No new dependencies, no database change, no secrets. Cart, wishlist and login behaviour unchanged
  (adding to cart still asks guests to sign in).
- Palette and fonts as step one. Exact copy as above.
- The share link uses the page's own URL; link previews (PR #8) make it look good once merged.

## Left to the builder
Component split, chip styling, loading skeletons, exact spacing.
