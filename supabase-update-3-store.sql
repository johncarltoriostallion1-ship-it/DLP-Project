-- =====================================================================
-- Digital License Pro — Update #3: ONLINE STORE
-- (cart + checkout orders, payment details, proof of payment, reviews,
--  real prices, TikTok)
-- Paste ALL of this into Supabase → SQL Editor → New query → Run
-- =====================================================================

-- ---------- Products: real prices ----------
alter table public.products add column if not exists price_amount numeric(12,2) check (price_amount is null or price_amount >= 0);
alter table public.products add column if not exists compare_at numeric(12,2) check (compare_at is null or compare_at >= 0);
-- carry over any prices already typed in the old text box (e.g. "₱899" -> 899)
update public.products
set price_amount = nullif(regexp_replace(price, '[^0-9.]', '', 'g'), '')::numeric
where price_amount is null and price ~ '[0-9]';

-- ---------- Settings: payment + TikTok ----------
alter table public.settings add column if not exists tiktok_url text not null default '';
alter table public.settings add column if not exists gcash_name text not null default '';
alter table public.settings add column if not exists gcash_number text not null default '';
alter table public.settings add column if not exists gcash_qr_url text not null default '';
alter table public.settings add column if not exists maya_name text not null default '';
alter table public.settings add column if not exists maya_number text not null default '';
alter table public.settings add column if not exists bank_name text not null default '';
alter table public.settings add column if not exists bank_account_name text not null default '';
alter table public.settings add column if not exists bank_account_number text not null default '';
alter table public.settings add column if not exists payment_note text not null default 'After paying, upload your receipt or send it to us on Messenger. We send your product key once payment is confirmed.';

-- ---------- Reviews (testimonials) ----------
create table if not exists public.testimonials (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  location text not null default '',
  product text not null default '',
  message text not null,
  rating int not null default 5 check (rating between 1 and 5),
  is_active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.testimonials enable row level security;
drop policy if exists "testimonials public read" on public.testimonials;
drop policy if exists "testimonials admin insert" on public.testimonials;
drop policy if exists "testimonials admin update" on public.testimonials;
drop policy if exists "testimonials admin delete" on public.testimonials;
create policy "testimonials public read" on public.testimonials for select using (is_active or public.is_admin());
create policy "testimonials admin insert" on public.testimonials for insert to authenticated with check (public.is_admin());
create policy "testimonials admin update" on public.testimonials for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "testimonials admin delete" on public.testimonials for delete to authenticated using (public.is_admin());
grant select on public.testimonials to anon, authenticated;
grant insert, update, delete on public.testimonials to authenticated;

-- ---------- Orders ----------
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_no text not null unique,
  customer_name text not null,
  phone text not null,
  email text not null default '',
  facebook_name text not null default '',
  payment_method text not null check (payment_method in ('gcash','maya','bank','other')),
  items jsonb not null,
  total numeric(12,2) not null,
  proof_path text,
  customer_notes text not null default '',
  status text not null default 'pending' check (status in ('pending','paid','delivered','cancelled')),
  admin_notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists orders_created_idx on public.orders (created_at desc);
alter table public.orders enable row level security;
drop policy if exists "orders admin read" on public.orders;
drop policy if exists "orders admin update" on public.orders;
drop policy if exists "orders admin delete" on public.orders;
create policy "orders admin read" on public.orders for select to authenticated using (public.is_admin());
create policy "orders admin update" on public.orders for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "orders admin delete" on public.orders for delete to authenticated using (public.is_admin());
grant select, update, delete on public.orders to authenticated;
-- (customers never touch the table directly — they go through place_order below)

-- Customers place orders through this function. Prices and totals are
-- always taken from the products table, so nobody can change a price.
create or replace function public.place_order(
  p_name text, p_phone text, p_email text, p_facebook text,
  p_payment text, p_items jsonb, p_notes text, p_proof_path text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_it jsonb; prod record; q int;
  lines jsonb := '[]'::jsonb; tot numeric := 0; v_no text;
begin
  if coalesce(trim(p_name),'') = '' or coalesce(trim(p_phone),'') = '' then
    raise exception 'Name and mobile number are required';
  end if;
  if p_payment not in ('gcash','maya','bank','other') then raise exception 'Invalid payment method'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 30 then
    raise exception 'Your cart is empty';
  end if;
  for v_it in select * from jsonb_array_elements(p_items) loop
    q := greatest(1, least(50, coalesce((v_it->>'qty')::int, 1)));
    select slug, name, price_amount into prod from public.products
      where slug = v_it->>'slug' and is_active and price_amount is not null;
    if not found then raise exception 'A product in your cart is no longer available'; end if;
    lines := lines || jsonb_build_object('slug', prod.slug, 'name', prod.name, 'qty', q,
               'price', prod.price_amount, 'line_total', prod.price_amount * q);
    tot := tot + prod.price_amount * q;
  end loop;
  loop
    v_no := 'DLP-' || to_char(now() at time zone 'Asia/Manila', 'YYMMDD') || '-' || upper(substr(md5(random()::text), 1, 4));
    exit when not exists (select 1 from public.orders where order_no = v_no);
  end loop;
  insert into public.orders (order_no, customer_name, phone, email, facebook_name, payment_method, items, total, proof_path, customer_notes)
  values (v_no, left(trim(p_name),120), left(trim(p_phone),40), left(trim(coalesce(p_email,'')),160),
          left(trim(coalesce(p_facebook,'')),120), p_payment, lines, tot,
          nullif(left(coalesce(p_proof_path,''),200),''), left(trim(coalesce(p_notes,'')),1000));
  return jsonb_build_object('order_no', v_no, 'total', tot, 'items', lines);
end; $$;
revoke all on function public.place_order(text,text,text,text,text,jsonb,text,text) from public;
grant execute on function public.place_order(text,text,text,text,text,jsonb,text,text) to anon, authenticated;

-- Customers can attach a receipt later (needs order number + the same mobile number)
create or replace function public.attach_proof(p_order_no text, p_phone text, p_proof_path text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update public.orders set proof_path = left(p_proof_path,200), updated_at = now()
  where order_no = upper(trim(p_order_no))
    and regexp_replace(phone,'\D','','g') = regexp_replace(p_phone,'\D','','g')
    and status in ('pending','paid');
  return found;
end; $$;
revoke all on function public.attach_proof(text,text,text) from public;
grant execute on function public.attach_proof(text,text,text) to anon, authenticated;

-- Private storage for payment receipts (customers can upload, only admin can view)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('proofs','proofs', false, 6291456, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
drop policy if exists "proofs anyone upload" on storage.objects;
drop policy if exists "proofs admin read" on storage.objects;
drop policy if exists "proofs admin delete" on storage.objects;
create policy "proofs anyone upload" on storage.objects for insert to anon, authenticated with check (bucket_id = 'proofs');
create policy "proofs admin read" on storage.objects for select to authenticated using (bucket_id = 'proofs' and public.is_admin());
create policy "proofs admin delete" on storage.objects for delete to authenticated using (bucket_id = 'proofs' and public.is_admin());

select 'Store update complete ✓' as status,
  (select count(*) from public.products where price_amount is not null) as products_with_price,
  (select count(*) from public.orders) as orders;
