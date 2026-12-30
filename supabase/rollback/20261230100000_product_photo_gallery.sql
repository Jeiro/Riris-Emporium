-- Undo 20261230100000_product_photo_gallery. Extra photos (beyond the cover) are dropped
-- from the products table; their files stay in storage.
begin;
alter table public.products drop constraint if exists products_images_cover;
alter table public.products drop constraint if exists products_images_max;
alter table public.products drop column if exists images;
notify pgrst, 'reload schema';
commit;
