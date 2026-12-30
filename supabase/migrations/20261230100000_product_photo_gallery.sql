-- Up to 8 photos per product. products.images holds the gallery in display order;
-- products.image stays the cover (first photo) because carts, orders and
-- riris_place_chat_order read it. Existing product policies cover the new column.
-- Design: docs/superpowers/specs/2026-12-30-product-photo-gallery-design.md
-- Undo:   supabase/rollback/20261230100000_product_photo_gallery.sql
begin;
alter table public.products add column if not exists images text[] not null default '{}';
update public.products set images = array[image]
  where image is not null and image <> '' and cardinality(images) = 0;
alter table public.products drop constraint if exists products_images_max;
alter table public.products add constraint products_images_max check (cardinality(images) <= 8);
alter table public.products drop constraint if exists products_images_cover;
alter table public.products add constraint products_images_cover
  check (cardinality(images) = 0 or image is not distinct from images[1]);
notify pgrst, 'reload schema';
commit;
