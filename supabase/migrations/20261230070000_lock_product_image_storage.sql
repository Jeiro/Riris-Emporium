-- Only verified staff (riris_private.staff_members) may upload, replace or delete
-- product photos. Viewing is unchanged: the product-images bucket is public and the
-- "Public Access 16wiy3a_0" read rule stays.
--
-- Before this, any signed-in account (sign-up is open) could upload to and delete
-- from product-images. The site itself only ever uploads (imageService.ts), from
-- staff product pages. Undo: supabase/rollback/20261230070000_lock_product_image_storage.sql
begin;

drop policy if exists " Allow authenticated users to upload 16wiy3a_0" on storage.objects;
drop policy if exists "Allow authenticated users to delete 16wiy3a_0" on storage.objects;
drop policy if exists "Allow admin image uploads" on storage.objects;
-- Leftovers from a template: they name a bucket that does not exist.
drop policy if exists "Allow image uploads" on storage.objects;
drop policy if exists "Allow public read" on storage.objects;

create policy riris_staff_image_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'product-images' and (select riris_private.is_staff()));
create policy riris_staff_image_update on storage.objects for update to authenticated
  using (bucket_id = 'product-images' and (select riris_private.is_staff()))
  with check (bucket_id = 'product-images' and (select riris_private.is_staff()));
create policy riris_staff_image_delete on storage.objects for delete to authenticated
  using (bucket_id = 'product-images' and (select riris_private.is_staff()));

commit;
