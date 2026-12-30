-- Riris live database (project zsbsvlizuisbjnbtyezq): read-only snapshot taken 2026-12-30,
-- after migrations 20261230070000 and 20261230071000. Reference only: this file is
-- not applied anywhere. Regenerate it from the live database rather than editing it.
-- Data is not included. Grants and RLS-enabled flags: see the notes at the end.

-- ===== Tables =====
create table public.carts (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null,
  items jsonb default '[]'::jsonb,
  coupon varchar(100),
  discount_amount numeric(10,2) default 0,
  total numeric(10,2) default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  constraint carts_pkey PRIMARY KEY (id),
  constraint carts_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  constraint carts_user_id_key UNIQUE (user_id)
);

create table public.coupons (
  id uuid not null default gen_random_uuid(),
  code varchar(50) not null,
  discount numeric(10,2) not null,
  discount_type varchar(20) default 'fixed'::character varying,
  max_uses int4,
  used_count int4 default 0,
  expires_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  constraint coupons_code_key UNIQUE (code),
  constraint coupons_discount_type_check CHECK (((discount_type)::text = ANY ((ARRAY['fixed'::character varying, 'percentage'::character varying])::text[]))),
  constraint coupons_pkey PRIMARY KEY (id)
);

create table public.order_items (
  order_id uuid not null,
  product_id uuid not null,
  name text not null,
  quantity int4 not null,
  unit_amount_minor int8 not null,
  line_amount_minor int8,
  constraint item_complete TRIGGER DEFERRABLE INITIALLY DEFERRED,
  constraint order_items_line_amount_minor_check CHECK ((line_amount_minor <= '1000000000000'::bigint)),
  constraint order_items_name_check CHECK (((length(name) >= 1) AND (length(name) <= 200))),
  constraint order_items_order_id_fkey FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE RESTRICT,
  constraint order_items_pkey PRIMARY KEY (order_id, product_id),
  constraint order_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT,
  constraint order_items_quantity_check CHECK (((quantity >= 1) AND (quantity <= 9999))),
  constraint order_items_unit_amount_minor_check CHECK (((unit_amount_minor >= 0) AND (unit_amount_minor <= '1000000000000'::bigint)))
);

create table public.orders (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null,
  items jsonb not null default '[]'::jsonb,
  total numeric(10,2),
  status varchar(50) not null default 'pending'::character varying,
  shipping_address jsonb not null,
  billing_address jsonb,
  tracking_number varchar(100),
  notes text,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  order_number varchar not null,
  idempotency_key uuid not null,
  request_hash text not null,
  customer jsonb not null,
  currency text not null default 'NGN'::text,
  subtotal_minor int8 not null,
  delivery_minor int8,
  total_minor int8,
  subtotal numeric,
  shipping numeric,
  quote_status text not null default 'awaiting_delivery_quote'::text,
  quote_revision int4 not null default 0,
  payment_status text not null default 'pending'::text,
  fulfillment_status text,
  revision int4 not null default 1,
  quoted_by uuid,
  quoted_at timestamptz,
  verified_by uuid,
  verified_at timestamptz,
  payment_method text not null default 'manual_bank_transfer'::text,
  constraint order_complete TRIGGER DEFERRABLE INITIALLY DEFERRED,
  constraint orders_check CHECK ((NOT (total IS DISTINCT FROM ((total_minor)::numeric / (100)::numeric)))),
  constraint orders_check1 CHECK ((((quote_status = 'awaiting_delivery_quote'::text) AND (quote_revision = 0) AND (delivery_minor IS NULL) AND (total_minor IS NULL) AND (quoted_by IS NULL) AND (quoted_at IS NULL)) OR ((quote_status = 'confirmed'::text) AND (quote_revision >= 1) AND (delivery_minor IS NOT NULL) AND (total_minor IS NOT NULL) AND (quoted_by IS NOT NULL) AND (quoted_at IS NOT NULL) AND (total_minor = (subtotal_minor + delivery_minor))))),
  constraint orders_check2 CHECK ((((payment_status = 'pending'::text) AND (verified_by IS NULL) AND (verified_at IS NULL)) OR ((payment_status = 'paid'::text) AND (quote_status = 'confirmed'::text) AND (verified_by IS NOT NULL) AND (verified_at IS NOT NULL) AND ((status)::text <> 'cancelled'::text)))),
  constraint orders_check3 CHECK ((((status)::text <> ALL ((ARRAY['processing'::character varying, 'shipped'::character varying, 'delivered'::character varying])::text[])) OR (payment_status = 'paid'::text))),
  constraint orders_currency_check CHECK ((currency = 'NGN'::text)),
  constraint orders_customer_check CHECK (((jsonb_typeof(customer) = 'object'::text) AND (octet_length((customer)::text) <= 8192))),
  constraint orders_delivery_minor_check CHECK (((delivery_minor >= 0) AND (delivery_minor <= '1000000000000'::bigint))),
  constraint orders_items_check CHECK (((jsonb_typeof(items) = 'array'::text) AND ((jsonb_array_length(items) >= 1) AND (jsonb_array_length(items) <= 100)))),
  constraint orders_order_number_key UNIQUE (order_number),
  constraint orders_payment_method_check CHECK ((payment_method = 'manual_bank_transfer'::text)),
  constraint orders_payment_status_check CHECK ((payment_status = ANY (ARRAY['pending'::text, 'paid'::text]))),
  constraint orders_pkey PRIMARY KEY (id),
  constraint orders_quote_revision_check CHECK ((quote_revision >= 0)),
  constraint orders_quote_status_check CHECK ((quote_status = ANY (ARRAY['awaiting_delivery_quote'::text, 'confirmed'::text]))),
  constraint orders_quoted_by_fkey FOREIGN KEY (quoted_by) REFERENCES users(id),
  constraint orders_request_hash_check CHECK ((request_hash ~ '^[0-9a-f]{64}$'::text)),
  constraint orders_revision_check CHECK ((revision >= 1)),
  constraint orders_status_check CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'processing'::character varying, 'shipped'::character varying, 'delivered'::character varying, 'cancelled'::character varying])::text[]))),
  constraint orders_subtotal_minor_check CHECK (((subtotal_minor >= 0) AND (subtotal_minor <= '1000000000000'::bigint))),
  constraint orders_total_minor_check CHECK (((total_minor >= 1) AND (total_minor <= '1000000000000'::bigint))),
  constraint orders_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  constraint orders_user_id_idempotency_key_key UNIQUE (user_id, idempotency_key),
  constraint orders_verified_by_fkey FOREIGN KEY (verified_by) REFERENCES users(id)
);

create table public.payments (
  id uuid not null default gen_random_uuid(),
  order_id uuid not null,
  user_id uuid not null,
  amount_minor int8 not null,
  amount numeric,
  currency text not null,
  status text not null,
  quote_revision int4 not null,
  verified_by uuid not null,
  created_at timestamptz not null,
  constraint payment_complete TRIGGER DEFERRABLE INITIALLY DEFERRED,
  constraint payments_amount_minor_check CHECK (((amount_minor >= 1) AND (amount_minor <= '1000000000000'::bigint))),
  constraint payments_currency_check CHECK ((currency = 'NGN'::text)),
  constraint payments_order_id_fkey FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE RESTRICT,
  constraint payments_order_id_key UNIQUE (order_id),
  constraint payments_pkey PRIMARY KEY (id),
  constraint payments_quote_revision_check CHECK ((quote_revision >= 1)),
  constraint payments_status_check CHECK ((status = 'paid'::text)),
  constraint payments_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT,
  constraint payments_verified_by_fkey FOREIGN KEY (verified_by) REFERENCES users(id) ON DELETE RESTRICT
);

create table public.products (
  id uuid not null default gen_random_uuid(),
  name varchar(255) not null,
  description text,
  price numeric(10,2) not null,
  image text,
  category varchar(100),
  stock int4 default 0,
  ratings numeric(3,2) default 0,
  reviews int4 default 0,
  featured bool default false,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  is_active bool not null default true,
  sku text,
  compare_at_price numeric(10,2),
  constraint products_compare_at_price_check CHECK (((compare_at_price IS NULL) OR (compare_at_price >= (0)::numeric))),
  constraint products_pkey PRIMARY KEY (id)
);

create table public.reviews (
  id uuid not null default gen_random_uuid(),
  product_id uuid not null,
  user_id uuid not null,
  rating int4,
  comment text,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  constraint reviews_pkey PRIMARY KEY (id),
  constraint reviews_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
  constraint reviews_rating_check CHECK (((rating >= 1) AND (rating <= 5))),
  constraint reviews_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

create table public.users (
  id uuid not null,
  email varchar(255) not null,
  name varchar(255),
  last_name varchar(255),
  role varchar(50) default 'customer'::character varying,
  avatar_url text,
  phone varchar(20),
  bio text,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  constraint users_email_key UNIQUE (email),
  constraint users_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE,
  constraint users_pkey PRIMARY KEY (id),
  constraint users_role_check CHECK (((role)::text = ANY ((ARRAY['customer'::character varying, 'admin'::character varying, 'moderator'::character varying])::text[])))
);

create table riris_private.fulfillment_events (
  order_id uuid not null,
  destination text not null,
  staff_id uuid not null,
  at timestamptz not null default now(),
  constraint fulfillment_events_destination_check CHECK ((destination = ANY (ARRAY['processing'::text, 'shipped'::text, 'delivered'::text]))),
  constraint fulfillment_events_order_id_fkey FOREIGN KEY (order_id) REFERENCES orders(id),
  constraint fulfillment_events_pkey PRIMARY KEY (order_id, destination),
  constraint fulfillment_events_staff_id_fkey FOREIGN KEY (staff_id) REFERENCES users(id)
);

create table riris_private.order_audit (
  id uuid not null default gen_random_uuid(),
  order_id uuid not null,
  actor_id uuid not null,
  action text not null,
  at timestamptz not null default clock_timestamp(),
  idempotency_key uuid not null,
  request_hash text not null,
  order_revision int4 not null,
  quote_revision int4 not null,
  amount_minor int8 not null,
  before_data jsonb,
  after_data jsonb not null,
  reason text,
  customer_informed bool,
  bank_credit_confirmed bool,
  transaction_reference text,
  constraint order_audit_action_check CHECK ((action = ANY (ARRAY['order.created'::text, 'quote.confirmed'::text, 'payment.verified'::text]))),
  constraint order_audit_actor_id_action_idempotency_key_key UNIQUE (actor_id, action, idempotency_key),
  constraint order_audit_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE RESTRICT,
  constraint order_audit_amount_minor_check CHECK (((amount_minor >= 0) AND (amount_minor <= '1000000000000'::bigint))),
  constraint order_audit_check CHECK (((action <> 'quote.confirmed'::text) OR ((customer_informed IS TRUE) AND (reason IS NOT NULL) AND ((length(btrim(reason)) >= 1) AND (length(btrim(reason)) <= 300))))),
  constraint order_audit_check1 CHECK (((action <> 'payment.verified'::text) OR (bank_credit_confirmed IS TRUE))),
  constraint order_audit_order_id_fkey FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE RESTRICT,
  constraint order_audit_order_id_order_revision_key UNIQUE (order_id, order_revision),
  constraint order_audit_order_revision_check CHECK ((order_revision >= 1)),
  constraint order_audit_pkey PRIMARY KEY (id),
  constraint order_audit_quote_revision_check CHECK ((quote_revision >= 0)),
  constraint order_audit_request_hash_check CHECK ((request_hash ~ '^[0-9a-f]{64}$'::text)),
  constraint order_audit_transaction_reference_check CHECK ((length(transaction_reference) <= 120))
);

create table riris_private.order_release (
  singleton bool not null default true,
  enabled bool not null default false,
  constraint order_release_pkey PRIMARY KEY (singleton),
  constraint order_release_singleton_check CHECK (singleton)
);

create table riris_private.staff_members (
  user_id uuid not null,
  constraint staff_members_pkey PRIMARY KEY (user_id),
  constraint staff_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- ===== Row-level security policies =====
create policy "cart_delete" on public.carts as permissive for delete to public
  using ((auth.uid() = user_id));

create policy "cart_insert" on public.carts as permissive for insert to public
  with check ((auth.uid() = user_id));

create policy "cart_select" on public.carts as permissive for select to public
  using ((auth.uid() = user_id));

create policy "cart_update" on public.carts as permissive for update to public
  using ((auth.uid() = user_id))
  with check ((auth.uid() = user_id));

create policy "Coupons are public" on public.coupons as permissive for select to anon,authenticated
  using (true);

create policy "Only admins can manage coupons" on public.coupons as permissive for insert to public
  with check ((EXISTS ( SELECT 1
   FROM users
  WHERE ((users.id = auth.uid()) AND ((users.role)::text = 'admin'::text)))));

create policy "order_items_read" on public.order_items as permissive for select to authenticated
  using ((EXISTS ( SELECT 1
   FROM orders o
  WHERE (o.id = order_items.order_id))));

create policy "Users can view own orders" on public.orders as permissive for select to public
  using ((auth.uid() = user_id));

create policy "orders_insert" on public.orders as permissive for insert to public
  with check ((auth.uid() = user_id));

create policy "orders_read" on public.orders as permissive for select to authenticated
  using (((user_id = ( SELECT riris_private.current_customer_id() AS current_customer_id)) OR riris_private.is_staff()));

create policy "orders_select_own" on public.orders as permissive for select to public
  using ((auth.uid() = user_id));

create policy "orders_update" on public.orders as permissive for update to public
  using ((auth.uid() IS NOT NULL))
  with check ((auth.uid() IS NOT NULL));

create policy "riris_delete_scope" on public.orders as restrictive for delete to authenticated
  using (( SELECT riris_private.is_staff() AS is_staff));

create policy "riris_insert_scope" on public.orders as restrictive for insert to authenticated
  with check (( SELECT riris_private.is_staff() AS is_staff));

create policy "riris_order_owner" on public.orders as permissive for select to authenticated
  using ((user_id = ( SELECT auth.uid() AS uid)));

create policy "riris_order_scope" on public.orders as restrictive for select to authenticated
  using (((user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT riris_private.is_staff() AS is_staff)));

create policy "riris_staff_write" on public.orders as permissive for all to authenticated
  using (( SELECT riris_private.is_staff() AS is_staff))
  with check (( SELECT riris_private.is_staff() AS is_staff));

create policy "riris_update_scope" on public.orders as restrictive for update to authenticated
  using (( SELECT riris_private.is_staff() AS is_staff))
  with check (( SELECT riris_private.is_staff() AS is_staff));

create policy "payments_read" on public.payments as permissive for select to authenticated
  using (((user_id = ( SELECT riris_private.current_customer_id() AS current_customer_id)) OR riris_private.is_staff()));

create policy "Only admins can delete products" on public.products as permissive for delete to public
  using ((EXISTS ( SELECT 1
   FROM users
  WHERE ((users.id = auth.uid()) AND ((users.role)::text = 'admin'::text)))));

create policy "Only admins can manage products" on public.products as permissive for insert to public
  with check ((EXISTS ( SELECT 1
   FROM users
  WHERE ((users.id = auth.uid()) AND ((users.role)::text = 'admin'::text)))));

create policy "Only admins can update products" on public.products as permissive for update to public
  using ((EXISTS ( SELECT 1
   FROM users
  WHERE ((users.id = auth.uid()) AND ((users.role)::text = 'admin'::text)))))
  with check ((EXISTS ( SELECT 1
   FROM users
  WHERE ((users.id = auth.uid()) AND ((users.role)::text = 'admin'::text)))));

create policy "allow_delete" on public.products as permissive for delete to public
  using ((auth.uid() IS NOT NULL));

create policy "allow_insert" on public.products as permissive for insert to public
  with check ((auth.uid() IS NOT NULL));

create policy "allow_public_read" on public.products as permissive for select to public
  using (true);

create policy "allow_update" on public.products as permissive for update to public
  using ((auth.uid() IS NOT NULL));

create policy "riris_delete_scope" on public.products as restrictive for delete to authenticated
  using (( SELECT riris_private.is_staff() AS is_staff));

create policy "riris_insert_scope" on public.products as restrictive for insert to authenticated
  with check (( SELECT riris_private.is_staff() AS is_staff));

create policy "riris_staff_write" on public.products as permissive for all to authenticated
  using (( SELECT riris_private.is_staff() AS is_staff))
  with check (( SELECT riris_private.is_staff() AS is_staff));

create policy "riris_update_scope" on public.products as restrictive for update to authenticated
  using (( SELECT riris_private.is_staff() AS is_staff))
  with check (( SELECT riris_private.is_staff() AS is_staff));

create policy "Reviews are public" on public.reviews as permissive for select to anon,authenticated
  using (true);

create policy "Users can create reviews" on public.reviews as permissive for insert to public
  with check ((auth.uid() = user_id));

create policy "Allow users to insert own profile" on public.users as permissive for insert to authenticated
  with check ((auth.uid() = id));

create policy "Allow users to update own profile" on public.users as permissive for update to authenticated
  using ((auth.uid() = id))
  with check ((auth.uid() = id));

create policy "Allow users to view own profile" on public.users as permissive for select to authenticated
  using ((auth.uid() = id));

create policy "public_read_users" on public.users as permissive for select to public
  using (true);

create policy "riris_profile_edit_scope" on public.users as restrictive for update to authenticated
  using ((id = ( SELECT auth.uid() AS uid)))
  with check ((id = ( SELECT auth.uid() AS uid)));

create policy "riris_profile_read" on public.users as permissive for select to authenticated
  using (((id = ( SELECT auth.uid() AS uid)) OR ( SELECT riris_private.is_staff() AS is_staff)));

create policy "riris_profile_scope" on public.users as restrictive for select to authenticated
  using (((id = ( SELECT auth.uid() AS uid)) OR ( SELECT riris_private.is_staff() AS is_staff)));

create policy "users_read_own" on public.users as permissive for select to public
  using ((auth.uid() = id));

create policy "users_update_own" on public.users as permissive for update to public
  using ((auth.uid() = id));

create policy "Allow authenticated users to delete 16wiy3a_1" on storage.objects as permissive for select to authenticated
  using ((bucket_id = 'product-images'::text));

create policy "Public Access 16wiy3a_0" on storage.objects as permissive for select to anon,authenticated
  using ((bucket_id = 'product-images'::text));

create policy "riris_staff_image_delete" on storage.objects as permissive for delete to authenticated
  using (((bucket_id = 'product-images'::text) AND ( SELECT riris_private.is_staff() AS is_staff)));

create policy "riris_staff_image_insert" on storage.objects as permissive for insert to authenticated
  with check (((bucket_id = 'product-images'::text) AND ( SELECT riris_private.is_staff() AS is_staff)));

create policy "riris_staff_image_update" on storage.objects as permissive for update to authenticated
  using (((bucket_id = 'product-images'::text) AND ( SELECT riris_private.is_staff() AS is_staff)))
  with check (((bucket_id = 'product-images'::text) AND ( SELECT riris_private.is_staff() AS is_staff)));

-- ===== Functions =====
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.users (id, email, name, last_name, role, created_at, updated_at)
  VALUES (
    new.id,
    new.email,
    (new.raw_user_meta_data->>'name') :: text,
    (new.raw_user_meta_data->>'lastName') :: text,
    'customer',
    NOW(),
    NOW()
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN new;
END;
$function$;

CREATE OR REPLACE FUNCTION public.riris_admin_order_history(requested_order_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare result jsonb;
begin
  if riris_private.current_customer_id() is null then
    raise exception 'UNAUTHENTICATED' using errcode='42501';
  end if;
  if not riris_private.is_staff() then
    raise exception 'FORBIDDEN' using errcode='42501';
  end if;
  if not exists(select 1 from public.orders where id=requested_order_id) then
    raise exception 'NOT_FOUND';
  end if;
  select coalesce(jsonb_agg(to_jsonb(event) order by event.order_revision desc),'[]'::jsonb)
    into result from (
      select action, at, actor_id, order_revision, quote_revision, amount_minor,
        before_data, after_data, customer_informed, reason, bank_credit_confirmed
      from riris_private.order_audit where order_id=requested_order_id
      order by order_revision desc limit 100
    ) event;
  return result;
end $function$;

CREATE OR REPLACE FUNCTION public.riris_advance_fulfillment(requested_order uuid, previous_status text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET lock_timeout TO '5s'
AS $function$
declare actor uuid := riris_private.require_order_actor(true); o public.orders%rowtype; next_state text; item record;
begin
  next_state := case previous_status when 'pending' then 'processing' when 'processing' then 'shipped' when 'shipped' then 'delivered' end;
  if next_state is null then raise exception 'INVALID_TRANSITION'; end if;
  select * into strict o from public.orders where id=requested_order for update;
  if o.payment_status <> 'paid' then raise exception 'INVALID_TRANSITION'; end if;
  if exists(select 1 from riris_private.fulfillment_events e where e.order_id=o.id and e.destination=next_state) then
    return o.fulfillment_status;
  end if;
  if o.fulfillment_status<>previous_status then raise exception 'CONFLICT'; end if;
  if next_state='processing' then
    for item in select product_id,quantity from public.order_items where order_id=o.id order by product_id loop
      update public.products set stock=stock-item.quantity where id=item.product_id and stock>=item.quantity;
      if not found then raise exception 'PRODUCT_UNAVAILABLE'; end if;
    end loop;
  end if;
  update public.orders set status=(jsonb_populate_record(null::public.orders,jsonb_build_object('status',next_state))).status,
    updated_at=clock_timestamp() where id=o.id;
  insert into riris_private.fulfillment_events(order_id,destination,staff_id) values(o.id,next_state,actor);
  return next_state;
end $function$;

CREATE OR REPLACE FUNCTION public.riris_confirm_delivery_quote(request jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET lock_timeout TO '5s'
AS $function$
declare actor uuid:=riris_private.require_order_actor(true); oid uuid; key uuid; hash text; delivery bigint; expected integer; reason_text text;
 o public.orders%rowtype; previous riris_private.order_audit%rowtype; before_snapshot jsonb; after_snapshot jsonb;
 line record; p public.products%rowtype; at_time timestamptz;
begin
  perform riris_private.check_object(request,array['orderId','expectedRevision','idempotencyKey','deliveryMinor','currency','reason','customerInformed']);
  oid=riris_private.input_uuid(request->'orderId'); key=riris_private.input_uuid(request->'idempotencyKey');
  expected=riris_private.input_integer(request->'expectedRevision',1,2147483646);
  delivery=riris_private.input_integer(request->'deliveryMinor',0,1000000000000);
  reason_text=riris_private.input_text(request->'reason',300);
  if request->>'currency' is distinct from 'NGN' or request->'customerInformed' is distinct from 'true'::jsonb then raise exception 'INVALID_REQUEST'; end if;
  hash=riris_private.request_hash(jsonb_build_object('orderId',oid,'expectedRevision',expected,'deliveryMinor',delivery,'reason',reason_text));
  perform pg_advisory_xact_lock(hashtextextended('riris:quote:'||actor::text||':'||key::text,0));
  select * into o from public.orders where id=oid for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  select * into previous from riris_private.order_audit where actor_id=actor and action='quote.confirmed' and idempotency_key=key;
  if found then
    if previous.order_id<>oid or previous.request_hash<>hash then raise exception 'CONFLICT'; end if;
    if o.payment_status<>'pending' or o.fulfillment_status<>'pending' or riris_private.quote_snapshot(o)<>previous.after_data then raise exception 'ORDER_CHANGED'; end if;
    return previous.after_data||jsonb_build_object('orderId',oid,'currency','NGN');
  end if;
  if o.payment_status<>'pending' or o.fulfillment_status<>'pending' then raise exception 'INVALID_TRANSITION'; end if;
  if o.revision<>expected then raise exception 'CONFLICT'; end if;
  if o.subtotal_minor+delivery not between 1 and 1000000000000 or o.quote_revision=2147483647 then raise exception 'INVALID_REQUEST'; end if;
  for line in select product_id,quantity from public.order_items where order_id=oid order by product_id loop
    select * into p from public.products where id=line.product_id for share;
    if not found or not p.is_active or p.stock is null or p.stock<line.quantity then raise exception 'PRODUCT_UNAVAILABLE'; end if;
  end loop;
  before_snapshot=riris_private.quote_snapshot(o); at_time=clock_timestamp();
  update public.orders set delivery_minor=delivery,total_minor=subtotal_minor+delivery,total=(subtotal_minor+delivery)::numeric/100,quote_status='confirmed',
    quote_revision=quote_revision+1,revision=revision+1,quoted_by=actor,quoted_at=at_time,updated_at=at_time
    where id=oid and revision=expected and payment_status='pending' returning * into o;
  if not found then raise exception 'CONFLICT'; end if;
  after_snapshot=riris_private.quote_snapshot(o);
  insert into riris_private.order_audit(order_id,actor_id,action,at,idempotency_key,request_hash,order_revision,quote_revision,
    amount_minor,before_data,after_data,reason,customer_informed)
    values(oid,actor,'quote.confirmed',at_time,key,hash,o.revision,o.quote_revision,o.total_minor,before_snapshot,after_snapshot,reason_text,true);
  return after_snapshot||jsonb_build_object('orderId',oid,'currency','NGN');
end $function$;

CREATE OR REPLACE FUNCTION public.riris_create_pending_order(request jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET lock_timeout TO '5s'
AS $function$
declare actor uuid := riris_private.require_order_actor(false); key uuid; hash text; c jsonb; normalized_customer jsonb;
 line jsonb; normalized_lines jsonb; entries jsonb:='[]'; snapshots jsonb:='[]'; pid uuid; qty bigint;
 p public.products%rowtype; o public.orders%rowtype; subtotal bigint:=0; unit bigint; line_total bigint;
 oid uuid:=gen_random_uuid(); at_time timestamptz:=clock_timestamp();
begin
  perform riris_private.check_object(request,array['idempotencyKey','items','customer']);
  key=riris_private.input_uuid(request->'idempotencyKey'); c=request->'customer';
  perform riris_private.check_object(c,array['firstName','lastName','email','phone','address','city','state','zipCode']);
  normalized_customer=jsonb_build_object(
    'firstName',riris_private.input_text(c->'firstName',80),'lastName',riris_private.input_text(c->'lastName',80,true),
    'email',riris_private.input_text(c->'email',254),'phone',riris_private.input_text(c->'phone',30),
    'address',riris_private.input_text(c->'address',300),'city',riris_private.input_text(c->'city',100),
    'state',riris_private.input_text(c->'state',100),'zipCode',riris_private.input_text(c->'zipCode',20,true));
  if normalized_customer->>'email' !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
     or regexp_replace(normalized_customer->>'phone','[ ()-]','','g') !~ '^\+?[0-9]{7,15}$' then raise exception 'INVALID_REQUEST'; end if;
  if jsonb_typeof(request->'items') is distinct from 'array' then raise exception 'INVALID_REQUEST'; end if;
  if jsonb_array_length(request->'items') not between 1 and 100 then raise exception 'INVALID_REQUEST'; end if;
  for line in select value from jsonb_array_elements(request->'items') loop
    perform riris_private.check_object(line,array['productId','quantity']);
    pid=riris_private.input_uuid(line->'productId'); qty=riris_private.input_integer(line->'quantity',1,9999);
    entries=entries||jsonb_build_array(jsonb_build_object('productId',pid,'quantity',qty));
  end loop;
  select jsonb_agg(jsonb_build_object('productId',g.pid,'quantity',g.qty) order by g.pid) into normalized_lines
    from (select (x->>'productId')::uuid pid,sum((x->>'quantity')::integer) qty from jsonb_array_elements(entries) x group by 1) g;
  if exists(select 1 from jsonb_array_elements(normalized_lines) x where (x->>'quantity')::bigint>9999) then raise exception 'INVALID_REQUEST'; end if;
  hash=riris_private.request_hash(jsonb_build_object('items',normalized_lines,'customer',normalized_customer));
  -- Database-backed unique key plus per-operation transaction lock: same-key
  -- concurrency waits, then observes the committed original or an aborted write.
  perform pg_advisory_xact_lock(hashtextextended('riris:create:'||actor::text||':'||key::text,0));
  select * into o from public.orders where user_id=actor and idempotency_key=key for update;
  if found then
    if o.request_hash<>hash then raise exception 'CONFLICT'; end if;
    return riris_private.order_receipt(o);
  end if;
  -- Sorted row locks keep price/stock consistent during the transaction, but
  -- DO NOT reserve stock once this transaction commits.
  for line in select value from jsonb_array_elements(normalized_lines) loop
    pid=(line->>'productId')::uuid; qty=(line->>'quantity')::integer;
    select * into p from public.products where id=pid for share;
    if not found or not p.is_active or p.stock is null or p.stock<qty then raise exception 'PRODUCT_UNAVAILABLE'; end if;
    if p.price < 0 or p.price > 10000000000 or trunc(p.price*100) <> p.price*100 then raise exception 'PRODUCT_UNAVAILABLE'; end if;
    unit=(p.price*100)::bigint; line_total=unit*qty; subtotal=subtotal+line_total;
    if line_total>1000000000000 or subtotal>1000000000000 then raise exception 'INVALID_REQUEST'; end if;
    snapshots=snapshots||jsonb_build_array(jsonb_build_object('productId',pid,'name',p.name,'quantity',qty,
      'unitAmountMinor',unit,'lineAmountMinor',line_total,'price',p.price));
  end loop;
  insert into public.orders(id,order_number,user_id,idempotency_key,request_hash,customer,items,subtotal_minor,shipping_address,created_at,updated_at)
  values(oid,'RE-'||upper(oid::text),actor,key,hash,normalized_customer,snapshots,subtotal,
    jsonb_build_object('name',btrim((normalized_customer->>'firstName')||' '||(normalized_customer->>'lastName')),
      'street',normalized_customer->>'address','city',normalized_customer->>'city','state',normalized_customer->>'state',
      'phone',normalized_customer->>'phone','zipCode',normalized_customer->>'zipCode'),at_time,at_time) returning * into o;
  insert into public.order_items(order_id,product_id,name,quantity,unit_amount_minor)
    select oid,(x->>'productId')::uuid,x->>'name',(x->>'quantity')::integer,(x->>'unitAmountMinor')::bigint
      from jsonb_array_elements(snapshots) x;
  insert into riris_private.order_audit(order_id,actor_id,action,at,idempotency_key,request_hash,order_revision,quote_revision,amount_minor,after_data)
    values(oid,actor,'order.created',at_time,key,hash,1,0,subtotal,riris_private.quote_snapshot(o));
  return riris_private.order_receipt(o);
end $function$;

CREATE OR REPLACE FUNCTION public.riris_current_staff()
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select riris_private.current_customer_id() is not null and riris_private.is_staff()
$function$;

CREATE OR REPLACE FUNCTION public.riris_place_chat_order(request jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET lock_timeout TO '5s'
AS $function$
declare actor uuid := riris_private.require_order_actor(false); operation_key uuid;
begin
  operation_key := riris_private.input_uuid(request->'idempotencyKey');
  perform pg_advisory_xact_lock(hashtextextended('shop-notifications:'||actor::text,0));
  if not exists(select 1 from public.orders where user_id=actor and idempotency_key=operation_key)
    and (select count(*) from public.orders where user_id=actor and created_at>now()-interval '1 hour')>=10 then
    raise exception 'RATE_LIMITED';
  end if;
  return public.riris_create_pending_order(request);
end $function$;

CREATE OR REPLACE FUNCTION public.riris_staff_orders()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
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

CREATE OR REPLACE FUNCTION public.riris_staff_revenue()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
begin
  if not public.riris_current_staff() then raise exception 'FORBIDDEN' using errcode='42501'; end if;
  return (select jsonb_build_object('verifiedRevenueMinor',coalesce(sum(amount_minor),0),'paymentCount',count(*))
    from public.payments where status='paid');
end $function$;

CREATE OR REPLACE FUNCTION public.riris_verify_bank_payment(request jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET lock_timeout TO '5s'
AS $function$
declare actor uuid:=riris_private.require_order_actor(true); oid uuid; key uuid; hash text; received bigint; expected integer; quote_expected integer; bank_ref text;
 o public.orders%rowtype; previous riris_private.order_audit%rowtype; at_time timestamptz; before_snapshot jsonb;
begin
  perform riris_private.check_object(request,array['orderId','expectedRevision','expectedQuoteRevision','idempotencyKey','amountMinor','currency','bankCreditConfirmed','transactionReference']);
  oid=riris_private.input_uuid(request->'orderId');key=riris_private.input_uuid(request->'idempotencyKey');
  expected=riris_private.input_integer(request->'expectedRevision',1,2147483646);
  quote_expected=riris_private.input_integer(request->'expectedQuoteRevision',1,2147483647);
  received=riris_private.input_integer(request->'amountMinor',1,1000000000000);
  bank_ref=nullif(riris_private.input_text(request->'transactionReference',120,true),'');
  if request->>'currency' is distinct from 'NGN' or request->'bankCreditConfirmed' is distinct from 'true'::jsonb then raise exception 'INVALID_REQUEST'; end if;
  hash=riris_private.request_hash(jsonb_build_object('orderId',oid,'expectedRevision',expected,'expectedQuoteRevision',quote_expected,'amountMinor',received,'transactionReference',bank_ref));
  perform pg_advisory_xact_lock(hashtextextended('riris:payment:'||actor::text||':'||key::text,0));
  select * into o from public.orders where id=oid for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  select * into previous from riris_private.order_audit where actor_id=actor and action='payment.verified' and idempotency_key=key;
  if found then
    if previous.order_id<>oid or previous.request_hash<>hash then raise exception 'CONFLICT'; end if;
    if o.payment_status<>'paid' or o.verified_by<>actor or o.verified_at<>previous.at
      or o.quote_revision<>quote_expected or o.total_minor<>received then raise exception 'ORDER_CHANGED'; end if;
    return jsonb_build_object('orderId',oid,'paymentStatus','paid','verifiedAt',previous.at);
  end if;
  if o.payment_status<>'pending' or o.fulfillment_status<>'pending' or o.quote_status<>'confirmed'
    or o.delivery_minor is null or o.total_minor is null then raise exception 'INVALID_TRANSITION'; end if;
  if o.revision<>expected or o.quote_revision<>quote_expected then raise exception 'CONFLICT'; end if;
  if received<>o.total_minor or o.total_minor<>o.subtotal_minor+o.delivery_minor then raise exception 'AMOUNT_MISMATCH'; end if;
  before_snapshot=riris_private.quote_snapshot(o); at_time=clock_timestamp();
  update public.orders set payment_status='paid',verified_by=actor,verified_at=at_time,revision=revision+1,updated_at=at_time
    where id=oid and revision=expected and quote_revision=quote_expected and payment_status='pending' returning * into o;
  if not found then raise exception 'CONFLICT'; end if;
  insert into public.payments(order_id,user_id,amount_minor,currency,status,quote_revision,verified_by,created_at)
    values(oid,o.user_id,received,'NGN','paid',quote_expected,actor,at_time);
  insert into riris_private.order_audit(order_id,actor_id,action,at,idempotency_key,request_hash,order_revision,quote_revision,
    amount_minor,before_data,after_data,bank_credit_confirmed,transaction_reference)
    values(oid,actor,'payment.verified',at_time,key,hash,o.revision,o.quote_revision,received,
      before_snapshot,riris_private.quote_snapshot(o)||jsonb_build_object('paymentStatus','paid','verifiedBy',actor,'verifiedAt',at_time),true,bank_ref);
  return jsonb_build_object('orderId',oid,'paymentStatus','paid','verifiedAt',at_time);
end $function$;

CREATE OR REPLACE FUNCTION public.rls_auto_enable()
 RETURNS event_trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  cmd record;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        EXECUTE format('alter table if exists %s enable row level security', cmd.object_identity);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$function$;

CREATE OR REPLACE FUNCTION riris_private.audit_immutable()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin raise exception 'Audit records are append-only'; end $function$;

CREATE OR REPLACE FUNCTION riris_private.check_object(value jsonb, allowed text[])
 RETURNS void
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
begin
  if jsonb_typeof(value) is distinct from 'object' or octet_length(value::text)>65536 then raise exception 'INVALID_REQUEST'; end if;
  if exists(select 1 from jsonb_object_keys(value) k where not(k=any(allowed))) then raise exception 'INVALID_REQUEST'; end if;
end $function$;

CREATE OR REPLACE FUNCTION riris_private.current_customer_id()
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare claims jsonb := auth.jwt(); subject text := claims->>'sub'; result uuid;
begin
  if claims->>'iss' is distinct from 'https://zsbsvlizuisbjnbtyezq.supabase.co/auth/v1'
     or claims->>'role' is distinct from 'authenticated'
     or coalesce(claims->>'is_anonymous','false') <> 'false'
     or subject is null or subject !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
    return null;
  end if;
  select id into result from auth.users where id=subject::uuid;
  return result;
end $function$;

CREATE OR REPLACE FUNCTION riris_private.input_integer(value jsonb, minimum bigint, maximum bigint)
 RETURNS bigint
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare result numeric;
begin
  if jsonb_typeof(value) is distinct from 'number' then raise exception 'INVALID_REQUEST'; end if;
  result=(value#>>'{}')::numeric;
  if result<>trunc(result) or result<minimum or result>maximum then raise exception 'INVALID_REQUEST'; end if;
  return result::bigint;
end $function$;

CREATE OR REPLACE FUNCTION riris_private.input_text(value jsonb, limit_size integer, optional boolean DEFAULT false)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare result text;
begin
  if value is null and optional then return ''; end if;
  if jsonb_typeof(value) is distinct from 'string' then raise exception 'INVALID_REQUEST'; end if;
  result=value#>>'{}';
  if length(result)>limit_size or result ~ '[[:cntrl:]]' then raise exception 'INVALID_REQUEST'; end if;
  result=regexp_replace(btrim(result),'[[:space:]]+',' ','g');
  if result='' and not optional then raise exception 'INVALID_REQUEST'; end if;
  return result;
end $function$;

CREATE OR REPLACE FUNCTION riris_private.input_uuid(value jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare result text := riris_private.input_text(value,36);
begin
  if result !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then raise exception 'INVALID_REQUEST'; end if;
  return result::uuid;
end $function$;

CREATE OR REPLACE FUNCTION riris_private.is_staff()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists(select 1 from riris_private.staff_members where user_id = (select auth.uid()))
$function$;

CREATE OR REPLACE FUNCTION riris_private.order_commit_check()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare oid uuid; o public.orders%rowtype; n bigint; subtotal bigint; snapshot jsonb; a riris_private.order_audit%rowtype;
begin
  if TG_TABLE_NAME='orders' then oid=new.id;
  else oid=case when TG_OP='DELETE' then old.order_id else new.order_id end; end if;
  select * into o from public.orders where id=oid;
  if not found then raise exception 'Order integrity failure'; end if;
  select count(*),sum(line_amount_minor),jsonb_agg(jsonb_build_object(
    'productId',product_id,'name',name,'quantity',quantity,'unitAmountMinor',unit_amount_minor,
    'lineAmountMinor',line_amount_minor,'price',unit_amount_minor::numeric/100) order by product_id)
    into n,subtotal,snapshot from public.order_items where order_id=oid;
  if n=0 or n>100 or subtotal is distinct from o.subtotal_minor or snapshot is distinct from o.items then
    raise exception 'Order item integrity failure';
  end if;
  if not exists(select 1 from riris_private.order_audit where order_id=oid and action='order.created' and order_revision=1) then
    raise exception 'Creation audit missing';
  end if;
  select * into a from riris_private.order_audit where order_id=oid and order_revision=o.revision;
  if not found or a.quote_revision<>o.quote_revision then raise exception 'Current audit missing'; end if;
  if o.quote_status='confirmed' and not exists(select 1 from riris_private.order_audit
    where order_id=oid and action='quote.confirmed' and quote_revision=o.quote_revision
      and amount_minor=o.total_minor and actor_id=o.quoted_by and at=o.quoted_at) then
    raise exception 'Quote audit missing';
  end if;
  if o.payment_status='paid' then
    if a.action<>'payment.verified' or a.actor_id<>o.verified_by or a.at<>o.verified_at or a.amount_minor<>o.total_minor
      or not exists(select 1 from public.payments p where p.order_id=oid and p.user_id=o.user_id
        and p.amount_minor=o.total_minor and p.quote_revision=o.quote_revision and p.verified_by=o.verified_by and p.created_at=o.verified_at) then
      raise exception 'Payment integrity failure';
    end if;
  elsif exists(select 1 from public.payments where order_id=oid) then raise exception 'Unexpected payment'; end if;
  return null;
end $function$;

CREATE OR REPLACE FUNCTION riris_private.order_receipt(o orders)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
begin
  if o.payment_status<>'pending' or o.fulfillment_status<>'pending' then raise exception 'ORDER_CHANGED'; end if;
  return jsonb_build_object('id',o.id,'reference',o.order_number,'currency',o.currency,
    'paymentStatus',o.payment_status,'fulfillmentStatus',o.fulfillment_status,'quoteStatus',o.quote_status,
    'revision',o.revision,'quoteRevision',o.quote_revision,'subtotalMinor',o.subtotal_minor,
    'deliveryMinor',o.delivery_minor,'totalMinor',o.total_minor,'customer',o.customer,
    'items',(select jsonb_agg(x-'price') from jsonb_array_elements(o.items) x));
end $function$;

CREATE OR REPLACE FUNCTION riris_private.quote_snapshot(o orders)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
 select jsonb_build_object('revision',o.revision,'quoteRevision',o.quote_revision,'quoteStatus',o.quote_status,
 'subtotalMinor',o.subtotal_minor,'deliveryMinor',o.delivery_minor,'totalMinor',o.total_minor,'quotedBy',o.quoted_by,'quotedAt',o.quoted_at)
$function$;

CREATE OR REPLACE FUNCTION riris_private.request_hash(value jsonb)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$ select encode(sha256(convert_to(value::text,'UTF8')),'hex') $function$;

CREATE OR REPLACE FUNCTION riris_private.require_order_actor(admin_required boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid := riris_private.current_customer_id(); enabled_value boolean;
begin
  if actor is null or not exists(select 1 from public.users where id=actor) then
    raise exception 'UNAUTHENTICATED' using errcode='42501';
  end if;
  select enabled into enabled_value from riris_private.order_release where singleton for share;
  if enabled_value is distinct from true then raise exception 'UNAVAILABLE'; end if;
  if admin_required then
    perform 1 from riris_private.staff_members where user_id=actor for share;
    if not found then raise exception 'FORBIDDEN' using errcode='42501'; end if;
  end if;
  return actor;
end $function$;

-- ===== Notes =====
-- RLS is enabled on every public and riris_private table.
-- Staff = rows in riris_private.staff_members (user_id). public.users.role is NOT used
-- for staff access by the live site; set staff by inserting into staff_members.
-- Restrictive riris_* policies on products, orders and users are what actually limit
-- writes; the older permissive policies (allow_insert, public_read_users, ...) are
-- redundant leftovers and grant nothing on their own.
-- Customers: select only on orders, order_items, payments; orders are created only
-- through riris_place_chat_order. Stock is reduced in riris_advance_fulfillment.
