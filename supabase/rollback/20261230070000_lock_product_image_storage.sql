-- Restores the storage.objects rules exactly as they were on 2026-12-30 before the lock.
-- This reopens photo upload/delete to every signed-in account.
begin;
drop policy if exists riris_staff_image_insert on storage.objects;
drop policy if exists riris_staff_image_update on storage.objects;
drop policy if exists riris_staff_image_delete on storage.objects;
create policy " Allow authenticated users to upload 16wiy3a_0" on storage.objects for insert to authenticated
  with check (bucket_id = 'product-images'::text);
create policy "Allow authenticated users to delete 16wiy3a_0" on storage.objects for delete to authenticated
  using (bucket_id = 'product-images'::text);
create policy "Allow admin image uploads" on storage.objects for insert to authenticated
  with check ((bucket_id = 'product-images'::text) and (((select users.role from public.users where (users.id = auth.uid())))::text = 'admin'::text));
create policy "Allow image uploads" on storage.objects for insert to authenticated
  with check (bucket_id = 'your-bucket-name'::text);
create policy "Allow public read" on storage.objects for select to public
  using (bucket_id = 'your-bucket-name'::text);
commit;
