-- The admin Add/Edit product forms send sku and compare_at_price
-- (src/lib/productPayload.ts), and the shop shows compare_at_price as the
-- crossed-out "was" price. The live table never had these columns, so every
-- Add Product failed with PGRST204. Additive: existing rows get NULL.
-- Undo: supabase/rollback/20261230071000_products_sku_compare_price.sql
begin;
alter table public.products
  add column if not exists sku text,
  add column if not exists compare_at_price numeric(10,2) check (compare_at_price is null or compare_at_price >= 0);
notify pgrst, 'reload schema';
commit;
