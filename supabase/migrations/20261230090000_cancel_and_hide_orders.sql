-- Cancel unpaid orders (staff, or the order's own customer) and hide cancelled orders
-- (staff only). Nothing is ever deleted: each change bumps the order revision and adds
-- one order_audit row, as order_commit_check requires.
-- Design: docs/superpowers/specs/2026-12-30-cancel-and-hide-orders-design.md
-- Undo:   supabase/rollback/20261230090000_cancel_and_hide_orders.sql
begin;

alter table public.orders
  add column if not exists cancelled_at timestamptz,
  add column if not exists cancelled_by uuid references public.users(id),
  add column if not exists cancel_reason text check (cancel_reason is null or length(cancel_reason) <= 300),
  add column if not exists hidden_at timestamptz,
  add column if not exists hidden_by uuid references public.users(id);
alter table public.orders drop constraint if exists orders_hidden_only_cancelled;
alter table public.orders add constraint orders_hidden_only_cancelled
  check (hidden_at is null or status = 'cancelled');

alter table riris_private.order_audit drop constraint order_audit_action_check;
alter table riris_private.order_audit add constraint order_audit_action_check
  check (action = any (array['order.created','quote.confirmed','payment.verified','order.cancelled','order.hidden']));

-- Request: {orderId, expectedRevision, idempotencyKey, reason?}. Reason is required for staff.
create or replace function public.riris_cancel_order(request jsonb)
 returns jsonb language plpgsql security definer
 set search_path to '' set lock_timeout to '5s'
as $function$
declare actor uuid := riris_private.require_order_actor(false); staff boolean := riris_private.is_staff();
  oid uuid; key uuid; expected integer; reason_text text; hash text; at_time timestamptz;
  o public.orders%rowtype; previous riris_private.order_audit%rowtype; after_snapshot jsonb;
begin
  perform riris_private.check_object(request, array['orderId','expectedRevision','idempotencyKey','reason']);
  oid := riris_private.input_uuid(request->'orderId'); key := riris_private.input_uuid(request->'idempotencyKey');
  expected := riris_private.input_integer(request->'expectedRevision', 1, 2147483646);
  reason_text := riris_private.input_text(request->'reason', 300, true);
  if staff and reason_text = '' then raise exception 'INVALID_REQUEST'; end if;
  hash := riris_private.request_hash(jsonb_build_object('orderId',oid,'expectedRevision',expected,'reason',reason_text));
  perform pg_advisory_xact_lock(hashtextextended('riris:cancel:'||actor::text||':'||key::text, 0));
  select * into o from public.orders where id = oid for update;
  if not found or (not staff and o.user_id is distinct from actor) then raise exception 'NOT_FOUND'; end if;
  select * into previous from riris_private.order_audit where actor_id = actor and action = 'order.cancelled' and idempotency_key = key;
  if found then
    if previous.order_id <> oid or previous.request_hash <> hash then raise exception 'CONFLICT'; end if;
    return previous.after_data;
  end if;
  if o.payment_status <> 'pending' or o.status <> 'pending' then raise exception 'INVALID_TRANSITION'; end if;
  if o.revision <> expected then raise exception 'CONFLICT'; end if;
  at_time := clock_timestamp();
  update public.orders set status = 'cancelled', revision = revision + 1, cancelled_at = at_time, cancelled_by = actor,
    cancel_reason = nullif(reason_text, ''), updated_at = at_time
    where id = oid and revision = expected and payment_status = 'pending' and status = 'pending' returning * into o;
  if not found then raise exception 'CONFLICT'; end if;
  after_snapshot := jsonb_build_object('orderId', oid, 'status', 'cancelled', 'revision', o.revision);
  insert into riris_private.order_audit(order_id, actor_id, action, at, idempotency_key, request_hash, order_revision,
    quote_revision, amount_minor, before_data, after_data, reason)
    values (oid, actor, 'order.cancelled', at_time, key, hash, o.revision, o.quote_revision,
      coalesce(o.total_minor, o.subtotal_minor), jsonb_build_object('status', 'pending', 'revision', expected),
      after_snapshot, nullif(reason_text, ''));
  return after_snapshot;
end $function$;

-- Request: {orderId, expectedRevision, idempotencyKey}. Staff only; cancelled orders only.
create or replace function public.riris_hide_order(request jsonb)
 returns jsonb language plpgsql security definer
 set search_path to '' set lock_timeout to '5s'
as $function$
declare actor uuid := riris_private.require_order_actor(true);
  oid uuid; key uuid; expected integer; hash text; at_time timestamptz;
  o public.orders%rowtype; previous riris_private.order_audit%rowtype; after_snapshot jsonb;
begin
  perform riris_private.check_object(request, array['orderId','expectedRevision','idempotencyKey']);
  oid := riris_private.input_uuid(request->'orderId'); key := riris_private.input_uuid(request->'idempotencyKey');
  expected := riris_private.input_integer(request->'expectedRevision', 1, 2147483646);
  hash := riris_private.request_hash(jsonb_build_object('orderId',oid,'expectedRevision',expected));
  perform pg_advisory_xact_lock(hashtextextended('riris:hide:'||actor::text||':'||key::text, 0));
  select * into o from public.orders where id = oid for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  select * into previous from riris_private.order_audit where actor_id = actor and action = 'order.hidden' and idempotency_key = key;
  if found then
    if previous.order_id <> oid or previous.request_hash <> hash then raise exception 'CONFLICT'; end if;
    return previous.after_data;
  end if;
  if o.status <> 'cancelled' or o.hidden_at is not null then raise exception 'INVALID_TRANSITION'; end if;
  if o.revision <> expected then raise exception 'CONFLICT'; end if;
  at_time := clock_timestamp();
  update public.orders set hidden_at = at_time, hidden_by = actor, revision = revision + 1, updated_at = at_time
    where id = oid and revision = expected and status = 'cancelled' and hidden_at is null returning * into o;
  if not found then raise exception 'CONFLICT'; end if;
  after_snapshot := jsonb_build_object('orderId', oid, 'hidden', true, 'revision', o.revision);
  insert into riris_private.order_audit(order_id, actor_id, action, at, idempotency_key, request_hash, order_revision,
    quote_revision, amount_minor, before_data, after_data)
    values (oid, actor, 'order.hidden', at_time, key, hash, o.revision, o.quote_revision,
      coalesce(o.total_minor, o.subtotal_minor), jsonb_build_object('hidden', false, 'revision', expected), after_snapshot);
  return after_snapshot;
end $function$;

revoke all on function public.riris_cancel_order(jsonb) from public, anon;
revoke all on function public.riris_hide_order(jsonb) from public, anon;
grant execute on function public.riris_cancel_order(jsonb) to authenticated;
grant execute on function public.riris_hide_order(jsonb) to authenticated;

-- Staff list: leave out hidden orders; expose the cancel reason and time.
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
      verified_at as "verifiedAt", created_at as "createdAt",
      cancel_reason as "cancelReason", cancelled_at as "cancelledAt"
    from public.orders where hidden_at is null order by created_at desc,id limit 100
  ) entry;
  return result;
end $function$;

notify pgrst, 'reload schema';
commit;
