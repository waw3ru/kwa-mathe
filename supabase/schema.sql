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
  food_rating int not null check (food_rating between 1 and 5),
  service_rating int not null check (service_rating between 1 and 5),
  chef_name text not null default '',
  waiter_name text not null default '',
  comment text not null default '',
  created_at timestamptz not null default now()
);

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
create index if not exists payments_created_at_idx
  on public.payments (created_at desc);
create index if not exists feedback_created_at_idx
  on public.feedback (created_at desc);

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.menu_items enable row level security;
alter table public.orders enable row level security;
alter table public.payments enable row level security;
alter table public.feedback enable row level security;
alter table public.settings enable row level security;

-- Helper: true when the authenticated JWT belongs to the owner (no staff role)
create or replace function public.is_owner()
returns boolean
language sql
stable
as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = '';
$$;

-- Menu ----------------------------------------------------------------------
drop policy if exists "auth read menu" on public.menu_items;
drop policy if exists "auth write menu" on public.menu_items;
drop policy if exists "anon read available menu" on public.menu_items;
drop policy if exists "owner write menu" on public.menu_items;

create policy "auth read menu" on public.menu_items
  for select to authenticated using (true);
create policy "anon read available menu" on public.menu_items
  for select to anon using (available = true);
create policy "owner write menu" on public.menu_items
  for all to authenticated using (public.is_owner()) with check (public.is_owner());

-- Orders --------------------------------------------------------------------
drop policy if exists "auth read orders" on public.orders;
drop policy if exists "auth write orders" on public.orders;

create policy "auth read orders" on public.orders
  for select to authenticated using (true);
create policy "auth write orders" on public.orders
  for all to authenticated using (true) with check (true);

-- Payments ------------------------------------------------------------------
drop policy if exists "auth read payments" on public.payments;
drop policy if exists "auth write payments" on public.payments;

create policy "auth read payments" on public.payments
  for select to authenticated using (true);
create policy "auth write payments" on public.payments
  for all to authenticated using (true) with check (true);

-- Feedback: anyone on staff can record, only the owner can read -------------
drop policy if exists "auth read feedback" on public.feedback;
drop policy if exists "auth write feedback" on public.feedback;
drop policy if exists "owner read feedback" on public.feedback;
drop policy if exists "auth insert feedback" on public.feedback;
drop policy if exists "owner manage feedback" on public.feedback;

create policy "owner read feedback" on public.feedback
  for select to authenticated using (public.is_owner());
create policy "auth insert feedback" on public.feedback
  for insert to authenticated with check (true);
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
