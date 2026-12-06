-- Kwa Mathe schema
create extension if not exists pgcrypto;

create table if not exists public.menu_items (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  category text not null default 'General',
  price numeric(12,2) not null default 0,
  available boolean not null default true,
  chef_name text not null default '',
  created_at timestamptz not null default now()
);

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

insert into public.settings (id) values ('default') on conflict (id) do nothing;

alter table public.menu_items enable row level security;
alter table public.orders enable row level security;
alter table public.payments enable row level security;
alter table public.feedback enable row level security;
alter table public.settings enable row level security;

create policy "auth read menu" on public.menu_items for select to authenticated using (true);
create policy "auth write menu" on public.menu_items for all to authenticated using (true) with check (true);
create policy "anon read available menu" on public.menu_items for select to anon using (available = true);
create policy "auth read orders" on public.orders for select to authenticated using (true);
create policy "auth write orders" on public.orders for all to authenticated using (true) with check (true);
create policy "auth read payments" on public.payments for select to authenticated using (true);
create policy "auth write payments" on public.payments for all to authenticated using (true) with check (true);
create policy "auth read feedback" on public.feedback for select to authenticated using (true);
create policy "auth write feedback" on public.feedback for all to authenticated using (true) with check (true);
create policy "auth read settings" on public.settings for select to authenticated using (true);
create policy "auth write settings" on public.settings for all to authenticated using (true) with check (true);
create policy "anon read settings" on public.settings for select to anon using (true);
