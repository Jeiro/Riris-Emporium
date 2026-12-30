-- Undo 20261230090000_cancel_and_hide_orders. Refuses to run once any order has been
-- cancelled or hidden through the new functions: those history rows cannot be removed
-- (order_audit is append-only), so the action list and columns must stay.
-- Revert the app first: the deployed site filters orders on hidden_at, so dropping the
-- column while that code is live breaks My Orders and the dashboard.
begin;
do $$ begin
  if exists (select 1 from riris_private.order_audit where action in ('order.cancelled','order.hidden')) then
    raise exception 'Orders were cancelled or hidden already; rollback would orphan their history. Restore riris_staff_orders only, by hand.';
  end if;
end $$;
drop function if exists public.riris_cancel_order(jsonb);
drop function if exists public.riris_hide_order(jsonb);
create or replace function public.riris_staff_orders()
 returns jsonb language plpgsql stable set search_path to ''
as $function$
declare result jsonb;
begin
  if not public.riris_current_staff() then raise exception 'FORBIDDEN' using errcode='42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(entry) order by entry."createdAt" desc,entry.id),'[]'::jsonb)
  into result from (
    select id, order_number as reference, user_id as "ownerId", customer, items, currency,
      subtotal_minor as "subtotalMinor", delivery_minor as "deliveryMinor", total_minor as "totalMinor",
      revision, quote_revision as "quoteRevision", quote_status as "quoteStatus", payment_status as "paymentStatus",
      fulfillment_status as "fulfillmentStatus", quoted_by as "quotedBy", quoted_at as "quotedAt",
      verified_at as "verifiedAt", created_at as "createdAt"
    from public.orders order by created_at desc,id limit 100
  ) entry;
  return result;
end $function$;
alter table riris_private.order_audit drop constraint order_audit_action_check;
alter table riris_private.order_audit add constraint order_audit_action_check
  check (action = any (array['order.created','quote.confirmed','payment.verified']));
alter table public.orders drop constraint if exists orders_hidden_only_cancelled;
alter table public.orders drop column if exists hidden_by, drop column if exists hidden_at,
  drop column if exists cancel_reason, drop column if exists cancelled_by, drop column if exists cancelled_at;
notify pgrst, 'reload schema';
commit;
