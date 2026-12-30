# Multiple photos per product — short design

Status: built while the owner was away (they asked for work to continue and be reviewed
together on return). Every call below is mine, open to change at review. Nothing is
merged or applied to the live database until the owner says yes.

## Why
Shoppers want to see a piece from several angles before buying jewellery. The staff
"Add product" form already lets staff pick several photos and uploads them all, but only
the first is saved (`productWritePayload` keeps `images[0]`), so the rest become unused
files in storage. The product page can already show a gallery with thumbnails; it only
ever receives one photo.

## Goals
- Staff can save up to 8 photos per product, choose the cover, remove photos.
- Product page shows all photos (existing thumbnail gallery).
- Deleting a product removes its photos from storage unless another product uses them.

## Non-goals
- Zoom, 360° views, video.
- Changing how carts and orders record a product's photo (they keep the cover).

## Approaches considered
1. **`images text[]` column on `products`, `image` kept as the cover (picked).** One
   column, read by the existing `select('*')` queries, no join; carts, orders and the
   order-placing database function keep reading `image` unchanged.
2. A separate `product_images` table (one row per photo, with position). Cleaner for
   per-photo data (alt text, sizes) but needs a join on every catalogue read and new
   RLS policies; nothing asks for per-photo data yet.
3. Drop `image` and use only the array. Would touch the order-placing database function
   and every reader; no benefit now.

## Design
- Migration `20261230100000_product_photo_gallery.sql`: `images text[] not null default
  '{}'`; check at most 8 photos; check the cover matches (`cardinality(images) = 0 or
  image is not distinct from images[1]`); backfill `images = array[image]` for products
  with a photo. Exact rollback. Existing product RLS policies cover the new column.
- App: `productWritePayload` sends both `image` (= first photo) and `images`; refuses more
  than 8 ("A product can have at most 8 photos."). Reading a product uses `images` when
  present, otherwise falls back to `[image]` (so the app works before and after the
  migration is applied).
- Staff forms: photo grid gains "Make cover" on each non-cover photo, remove/cover buttons
  are always reachable by keyboard (not hover-only), and the hint says "Up to 8 photos.
  The first is the cover." Uploads past 8 are refused with a message.
- Delete product: remove each of its photos from storage unless another product still
  uses it as cover or in its gallery. Editing a product does not delete removed photos
  (old orders may still show them).

## Deploy order
Apply the migration before merging: until then the app reads the fallback, but saving a
product would send an `images` field the live table does not have.
