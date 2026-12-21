-- Kwa Mathe schema (Supabase)
create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table if not exists public.menu_items (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  category text not null default 'General',
  price numeric(12,2) not null default 0,
  available boolean not null default true,
  chef_name text not null default '',
  image_url text not null default '',
  created_at timestamptz not null default now()
);

alter table public.menu_items
  add column if not exists image_url text not null default '';

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  table_number text not null,
  customer_name text not null default '',
  customer_phone text not null default '',
  party_size int not null default 1,
  items jsonb not null default '[]'::jsonb,
  status text not null default 'pending',
  eta_minutes int,
  waiter_name text not null default '',
  chef_name text not null default '',
  notes text not null default '',
  order_type text not null default 'dine-in',
  tracking_code text,
  delivery_address text not null default '',
  delivery_notes text not null default '',
  source text not null default 'staff',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.orders
  add column if not exists order_type text not null default 'dine-in',
  add column if not exists tracking_code text,
  add column if not exists delivery_address text not null default '',
  add column if not exists delivery_notes text not null default '',
  add column if not exists source text not null default 'staff';

update public.orders
  set tracking_code = 'KM-' || upper(substr(replace(id::text, '-', ''), 1, 6))
  where tracking_code is null or trim(tracking_code) = '';

create table if not exists public.deliveries (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  tracking_code text not null default '',
  customer_name text not null default '',
  customer_phone text not null default '',
  delivery_address text not null default '',
  delivery_notes text not null default '',
  rider_name text not null default '',
  rider_phone text not null default '',
  status text not null default 'pending',
  eta_minutes int,
  delivery_fee numeric(12,2) not null default 0,
  current_location text not null default '',
  tracking_history jsonb not null default '[]'::jsonb,
  dispatched_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete cascade,
  mode text not null,
  total numeric(12,2) not null default 0,
  parts jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete set null,
  delivery_id uuid references public.deliveries(id) on delete set null,
  food_rating int not null check (food_rating between 1 and 5),
  service_rating int not null check (service_rating between 1 and 5),
  delivery_rating int check (delivery_rating is null or delivery_rating between 1 and 5),
  chef_name text not null default '',
  waiter_name text not null default '',
  rider_name text not null default '',
  comment text not null default '',
  source text not null default 'staff',
  created_at timestamptz not null default now()
);

alter table public.feedback
  add column if not exists delivery_id uuid references public.deliveries(id) on delete set null,
  add column if not exists delivery_rating int check (delivery_rating is null or delivery_rating between 1 and 5),
  add column if not exists rider_name text not null default '',
  add column if not exists source text not null default 'staff';

create table if not exists public.settings (
  id text primary key default 'default',
  brand_name text not null default 'Kwa Mathe',
  logo_url text not null default '',
  primary_color text not null default '#18321f',
  accent_color text not null default '#d4a24a',
  background_color text not null default '#f6f7f2',
  updated_at timestamptz not null default now()
);

insert into public.settings (id) values ('default')
  on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------
create index if not exists menu_items_category_name_idx
  on public.menu_items (category, name);
create index if not exists orders_created_at_idx
  on public.orders (created_at desc);
create unique index if not exists orders_tracking_code_uidx
  on public.orders (upper(tracking_code))
  where tracking_code is not null and tracking_code <> '';
create index if not exists deliveries_order_id_idx
  on public.deliveries (order_id);
create index if not exists deliveries_tracking_code_idx
  on public.deliveries (upper(tracking_code));
create index if not exists deliveries_created_at_idx
  on public.deliveries (created_at desc);
create index if not exists payments_created_at_idx
  on public.payments (created_at desc);
create index if not exists feedback_created_at_idx
  on public.feedback (created_at desc);
create index if not exists feedback_delivery_id_idx
  on public.feedback (delivery_id);

-- ---------------------------------------------------------------------------
-- RBAC helpers
-- ---------------------------------------------------------------------------
create or replace function public.app_role()
returns text
language sql
stable
as $$
  select case
    when auth.uid() is null then 'anonymous'
    when (auth.jwt() -> 'app_metadata' ->> 'role') in ('waiter', 'chef')
      then auth.jwt() -> 'app_metadata' ->> 'role'
    when coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') in ('', 'owner')
      then 'owner'
    else 'anonymous'
  end;
$$;

create or replace function public.is_owner()
returns boolean
language sql
stable
as $$
  select public.app_role() = 'owner';
$$;

create or replace function public.is_waiter()
returns boolean
language sql
stable
as $$
  select public.app_role() = 'waiter';
$$;

create or replace function public.is_chef()
returns boolean
language sql
stable
as $$
  select public.app_role() = 'chef';
$$;

create or replace function public.is_staff()
returns boolean
language sql
stable
as $$
  select public.app_role() in ('owner', 'waiter', 'chef');
$$;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.menu_items enable row level security;
alter table public.orders enable row level security;
alter table public.deliveries enable row level security;
alter table public.payments enable row level security;
alter table public.feedback enable row level security;
alter table public.settings enable row level security;

-- Menu ----------------------------------------------------------------------
drop policy if exists "auth read menu" on public.menu_items;
drop policy if exists "auth write menu" on public.menu_items;
drop policy if exists "anon read available menu" on public.menu_items;
drop policy if exists "owner write menu" on public.menu_items;
drop policy if exists "staff read menu" on public.menu_items;

create policy "staff read menu" on public.menu_items
  for select to authenticated using (public.is_staff());
create policy "anon read available menu" on public.menu_items
  for select to anon using (available = true);
create policy "owner write menu" on public.menu_items
  for all to authenticated using (public.is_owner()) with check (public.is_owner());

-- Orders --------------------------------------------------------------------
drop policy if exists "auth read orders" on public.orders;
drop policy if exists "auth write orders" on public.orders;
drop policy if exists "owner manage orders" on public.orders;
drop policy if exists "staff read orders" on public.orders;
drop policy if exists "waiter insert orders" on public.orders;
drop policy if exists "waiter update orders" on public.orders;
drop policy if exists "chef update orders" on public.orders;

create policy "owner manage orders" on public.orders
  for all to authenticated using (public.is_owner()) with check (public.is_owner());
create policy "staff read orders" on public.orders
  for select to authenticated using (public.is_waiter() or public.is_chef());
create policy "waiter insert orders" on public.orders
  for insert to authenticated with check (public.is_waiter());
create policy "waiter update orders" on public.orders
  for update to authenticated using (public.is_waiter()) with check (public.is_waiter());
create policy "chef update orders" on public.orders
  for update to authenticated using (public.is_chef()) with check (public.is_chef());

-- Deliveries ----------------------------------------------------------------
drop policy if exists "owner manage deliveries" on public.deliveries;
drop policy if exists "waiter read deliveries" on public.deliveries;
drop policy if exists "waiter insert deliveries" on public.deliveries;
drop policy if exists "waiter update deliveries" on public.deliveries;

create policy "owner manage deliveries" on public.deliveries
  for all to authenticated using (public.is_owner()) with check (public.is_owner());
create policy "waiter read deliveries" on public.deliveries
  for select to authenticated using (public.is_waiter());
create policy "waiter insert deliveries" on public.deliveries
  for insert to authenticated with check (public.is_waiter());
create policy "waiter update deliveries" on public.deliveries
  for update to authenticated using (public.is_waiter()) with check (public.is_waiter());

-- Payments (owner & waiter only; chef & anon denied) ------------------------
drop policy if exists "auth read payments" on public.payments;
drop policy if exists "auth write payments" on public.payments;
drop policy if exists "owner manage payments" on public.payments;
drop policy if exists "waiter read payments" on public.payments;
drop policy if exists "waiter insert payments" on public.payments;
drop policy if exists "waiter update payments" on public.payments;

create policy "owner manage payments" on public.payments
  for all to authenticated using (public.is_owner()) with check (public.is_owner());
create policy "waiter read payments" on public.payments
  for select to authenticated using (public.is_waiter());
create policy "waiter insert payments" on public.payments
  for insert to authenticated with check (public.is_waiter());
create policy "waiter update payments" on public.payments
  for update to authenticated using (public.is_waiter()) with check (public.is_waiter());

-- Feedback (owner full; waiter insert only; chef & anon denied direct select)
drop policy if exists "auth read feedback" on public.feedback;
drop policy if exists "auth write feedback" on public.feedback;
drop policy if exists "owner read feedback" on public.feedback;
drop policy if exists "auth insert feedback" on public.feedback;
drop policy if exists "owner manage feedback" on public.feedback;
drop policy if exists "owner delete feedback" on public.feedback;
drop policy if exists "waiter insert feedback" on public.feedback;

create policy "owner read feedback" on public.feedback
  for select to authenticated using (public.is_owner());
create policy "waiter insert feedback" on public.feedback
  for insert to authenticated with check (public.is_owner() or public.is_waiter());
create policy "owner manage feedback" on public.feedback
  for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy "owner delete feedback" on public.feedback
  for delete to authenticated using (public.is_owner());

-- Settings ------------------------------------------------------------------
drop policy if exists "auth read settings" on public.settings;
drop policy if exists "auth write settings" on public.settings;
drop policy if exists "anon read settings" on public.settings;
drop policy if exists "owner write settings" on public.settings;

create policy "auth read settings" on public.settings
  for select to authenticated using (true);
create policy "anon read settings" on public.settings
  for select to anon using (true);
create policy "owner write settings" on public.settings
  for all to authenticated using (public.is_owner()) with check (public.is_owner());

-- ---------------------------------------------------------------------------
-- Public RPCs (SECURITY DEFINER, safe scoped access for anonymous customers)
-- ---------------------------------------------------------------------------
create or replace function public.place_public_order(
  p_order_type text,
  p_table_number text,
  p_customer_name text,
  p_customer_phone text,
  p_party_size int,
  p_delivery_address text,
  p_delivery_notes text,
  p_notes text,
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order_type text := lower(coalesce(nullif(trim(p_order_type), ''), 'delivery'));
  v_customer_name text := trim(coalesce(p_customer_name, ''));
  v_customer_phone text := trim(coalesce(p_customer_phone, ''));
  v_delivery_address text := trim(coalesce(p_delivery_address, ''));
  v_delivery_notes text := trim(coalesce(p_delivery_notes, ''));
  v_table_number text := trim(coalesce(p_table_number, ''));
  v_notes text := trim(coalesce(p_notes, ''));
  v_party_size int := greatest(1, coalesce(p_party_size, 1));
  v_item jsonb;
  v_menu public.menu_items%rowtype;
  v_qty int;
  v_normalized_items jsonb := '[]'::jsonb;
  v_chefs text[] := array[]::text[];
  v_tracking_code text;
  v_order public.orders%rowtype;
  v_delivery public.deliveries%rowtype;
  v_attempts int := 0;
begin
  if v_order_type not in ('dine-in', 'pickup', 'delivery') then
    raise exception 'Invalid order type.';
  end if;
  if v_customer_name = '' then
    raise exception 'Customer name is required.';
  end if;
  if v_customer_phone = '' then
    raise exception 'Customer phone is required.';
  end if;
  if v_order_type = 'delivery' and v_delivery_address = '' then
    raise exception 'Delivery address is required.';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Order must contain at least one item.';
  end if;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_qty := greatest(1, coalesce((v_item ->> 'quantity')::int, 1));
    select * into v_menu
      from public.menu_items
      where id = (v_item ->> 'menuItemId')::uuid
        and available = true;
    if not found then
      raise exception 'One or more selected menu items are unavailable.';
    end if;
    v_normalized_items := v_normalized_items || jsonb_build_object(
      'menuItemId', v_menu.id::text,
      'name', v_menu.name,
      'price', v_menu.price,
      'quantity', v_qty,
      'chefName', v_menu.chef_name
    );
    if v_menu.chef_name <> '' and not (v_menu.chef_name = any(v_chefs)) then
      v_chefs := array_append(v_chefs, v_menu.chef_name);
    end if;
  end loop;

  if v_table_number = '' then
    v_table_number := case
      when v_order_type = 'delivery' then 'DELIVERY'
      when v_order_type = 'pickup' then 'PICKUP'
      else 'ONLINE'
    end;
  end if;

  loop
    v_attempts := v_attempts + 1;
    v_tracking_code := 'KM-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    exit when not exists (
      select 1 from public.orders where upper(tracking_code) = upper(v_tracking_code)
    ) or v_attempts >= 10;
  end loop;

  insert into public.orders (
    table_number,
    customer_name,
    customer_phone,
    party_size,
    items,
    status,
    eta_minutes,
    waiter_name,
    chef_name,
    notes,
    order_type,
    tracking_code,
    delivery_address,
    delivery_notes,
    source
  )
  values (
    v_table_number,
    v_customer_name,
    v_customer_phone,
    v_party_size,
    v_normalized_items,
    'pending',
    null,
    'Online',
    array_to_string(v_chefs, ', '),
    v_notes,
    v_order_type,
    v_tracking_code,
    v_delivery_address,
    v_delivery_notes,
    'public'
  )
  returning * into v_order;

  if v_order_type = 'delivery' then
    insert into public.deliveries (
      order_id,
      tracking_code,
      customer_name,
      customer_phone,
      delivery_address,
      delivery_notes,
      status,
      tracking_history
    )
    values (
      v_order.id,
      v_order.tracking_code,
      v_order.customer_name,
      v_order.customer_phone,
      v_order.delivery_address,
      v_order.delivery_notes,
      'pending',
      jsonb_build_array(
        jsonb_build_object(
          'status', 'pending',
          'note', 'Delivery request received.',
          'location', '',
          'timestamp', (extract(epoch from now()) * 1000)::bigint,
          'updatedBy', 'Customer'
        )
      )
    )
    returning * into v_delivery;
  end if;

  return jsonb_build_object(
    'tracking_code', v_order.tracking_code,
    'order', to_jsonb(v_order),
    'delivery', case when v_order_type = 'delivery' then to_jsonb(v_delivery) else null end
  );
end;
$$;

grant execute on function public.place_public_order(
  text, text, text, text, int, text, text, text, jsonb
) to anon, authenticated;

create or replace function public.trace_public_order(p_tracking_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := trim(coalesce(p_tracking_code, ''));
  v_order public.orders%rowtype;
  v_delivery public.deliveries%rowtype;
  v_has_delivery boolean := false;
  v_has_feedback boolean := false;
begin
  if v_code = '' then
    return null;
  end if;

  select * into v_order
    from public.orders
    where upper(coalesce(tracking_code, '')) = upper(v_code)
       or id::text = v_code
    limit 1;

  if not found then
    return null;
  end if;

  select * into v_delivery
    from public.deliveries
    where order_id = v_order.id
    order by created_at desc
    limit 1;
  v_has_delivery := found;

  select exists (
    select 1 from public.feedback
    where order_id = v_order.id
       or (v_has_delivery and delivery_id = v_delivery.id)
  ) into v_has_feedback;

  return jsonb_build_object(
    'order', to_jsonb(v_order),
    'delivery', case when v_has_delivery then to_jsonb(v_delivery) else null end,
    'has_feedback', v_has_feedback
  );
end;
$$;

grant execute on function public.trace_public_order(text) to anon, authenticated;

create or replace function public.submit_public_feedback(
  p_tracking_code text,
  p_food_rating int,
  p_service_rating int,
  p_delivery_rating int default null,
  p_comment text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := trim(coalesce(p_tracking_code, ''));
  v_order public.orders%rowtype;
  v_delivery public.deliveries%rowtype;
  v_has_delivery boolean := false;
  v_feedback public.feedback%rowtype;
begin
  if v_code = '' then
    raise exception 'Tracking code is required.';
  end if;
  if p_food_rating is null or p_food_rating < 1 or p_food_rating > 5 then
    raise exception 'Food rating must be between 1 and 5.';
  end if;
  if p_service_rating is null or p_service_rating < 1 or p_service_rating > 5 then
    raise exception 'Service rating must be between 1 and 5.';
  end if;
  if p_delivery_rating is not null and (p_delivery_rating < 1 or p_delivery_rating > 5) then
    raise exception 'Delivery rating must be between 1 and 5.';
  end if;

  select * into v_order
    from public.orders
    where upper(coalesce(tracking_code, '')) = upper(v_code)
       or id::text = v_code
    limit 1;

  if not found then
    raise exception 'Order not found.';
  end if;

  select * into v_delivery
    from public.deliveries
    where order_id = v_order.id
    order by created_at desc
    limit 1;
  v_has_delivery := found;

  insert into public.feedback (
    order_id,
    delivery_id,
    food_rating,
    service_rating,
    delivery_rating,
    chef_name,
    waiter_name,
    rider_name,
    comment,
    source
  )
  values (
    v_order.id,
    case when v_has_delivery then v_delivery.id else null end,
    p_food_rating,
    p_service_rating,
    case when v_has_delivery then p_delivery_rating else null end,
    v_order.chef_name,
    v_order.waiter_name,
    case when v_has_delivery then v_delivery.rider_name else '' end,
    trim(coalesce(p_comment, '')),
    'customer'
  )
  returning * into v_feedback;

  return to_jsonb(v_feedback);
end;
$$;

grant execute on function public.submit_public_feedback(
  text, int, int, int, text
) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Storage buckets for brand logos and menu/food images
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values
  ('branding', 'branding', true),
  ('menu-images', 'menu-images', true)
on conflict (id) do update set public = excluded.public;

drop policy if exists "public read media" on storage.objects;
drop policy if exists "owner upload media" on storage.objects;
drop policy if exists "owner update media" on storage.objects;
drop policy if exists "owner delete media" on storage.objects;

create policy "public read media" on storage.objects
  for select to anon, authenticated
  using (bucket_id in ('branding', 'menu-images'));

create policy "owner upload media" on storage.objects
  for insert to authenticated
  with check (
    bucket_id in ('branding', 'menu-images') and public.is_owner()
  );

create policy "owner update media" on storage.objects
  for update to authenticated
  using (bucket_id in ('branding', 'menu-images') and public.is_owner())
  with check (bucket_id in ('branding', 'menu-images') and public.is_owner());

create policy "owner delete media" on storage.objects
  for delete to authenticated
  using (bucket_id in ('branding', 'menu-images') and public.is_owner());

-- Reload PostgREST schema cache so newly created tables/columns/RPCs are
-- immediately available to the API.
notify pgrst, 'reload schema';
