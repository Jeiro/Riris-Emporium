-- Removes the columns again (any SKUs and compare prices entered since are lost).
begin;
alter table public.products drop column if exists sku, drop column if exists compare_at_price;
notify pgrst, 'reload schema';
commit;
