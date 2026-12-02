-- =====================================================================
-- Digital License Pro — Admin panel setup
-- Paste ALL of this into Supabase → SQL Editor → New query → Run
-- Safe to run once on a fresh project.
-- =====================================================================

create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

drop policy if exists "admins read self" on public.admins;
create policy "admins read self" on public.admins for select to authenticated using (user_id = auth.uid());

-- The FIRST user account becomes the admin automatically
create or replace function public.bootstrap_first_admin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.admins) then
    insert into public.admins(user_id) values (new.id);
  end if;
  return new;
end; $$;
revoke execute on function public.bootstrap_first_admin() from public, anon, authenticated;
drop trigger if exists on_auth_user_created_bootstrap_admin on auth.users;
create trigger on_auth_user_created_bootstrap_admin
  after insert on auth.users for each row execute function public.bootstrap_first_admin();

-- If you already created your login user before running this, make it the admin
insert into public.admins(user_id)
select id from auth.users where not exists (select 1 from public.admins) order by created_at limit 1;

create table if not exists public.settings (
  id int primary key default 1 check (id = 1),
  phone text not null default '', email text not null default '',
  facebook_url text not null default '', messenger_url text not null default '',
  whatsapp_number text not null default '', address text not null default '',
  hours text not null default '', updated_at timestamptz not null default now()
);
alter table public.settings enable row level security;
drop policy if exists "settings public read" on public.settings;
drop policy if exists "settings admin update" on public.settings;
create policy "settings public read" on public.settings for select using (true);
create policy "settings admin update" on public.settings for update to authenticated using (public.is_admin()) with check (public.is_admin());

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique, name text not null,
  category text not null check (category in ('os','office','dev','security')),
  label text not null default '', description text not null default '',
  features text[] not null default '{}', price text not null default '',
  featured boolean not null default false, is_active boolean not null default true,
  sort int not null default 0, created_at timestamptz not null default now()
);
alter table public.products enable row level security;
drop policy if exists "products public read active" on public.products;
drop policy if exists "products admin insert" on public.products;
drop policy if exists "products admin update" on public.products;
drop policy if exists "products admin delete" on public.products;
create policy "products public read active" on public.products for select using (is_active or public.is_admin());
create policy "products admin insert" on public.products for insert to authenticated with check (public.is_admin());
create policy "products admin update" on public.products for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "products admin delete" on public.products for delete to authenticated using (public.is_admin());

create table if not exists public.gallery (
  id uuid primary key default gen_random_uuid(),
  image_url text not null, storage_path text,
  title text not null default '', caption text not null default '',
  sort int not null default 0, created_at timestamptz not null default now()
);
alter table public.gallery enable row level security;
drop policy if exists "gallery public read" on public.gallery;
drop policy if exists "gallery admin insert" on public.gallery;
drop policy if exists "gallery admin update" on public.gallery;
drop policy if exists "gallery admin delete" on public.gallery;
create policy "gallery public read" on public.gallery for select using (true);
create policy "gallery admin insert" on public.gallery for insert to authenticated with check (public.is_admin());
create policy "gallery admin update" on public.gallery for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "gallery admin delete" on public.gallery for delete to authenticated using (public.is_admin());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('gallery','gallery', true, 8388608, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
drop policy if exists "gallery files public read" on storage.objects;
drop policy if exists "gallery files admin insert" on storage.objects;
drop policy if exists "gallery files admin update" on storage.objects;
drop policy if exists "gallery files admin delete" on storage.objects;
create policy "gallery files public read" on storage.objects for select using (bucket_id = 'gallery');
create policy "gallery files admin insert" on storage.objects for insert to authenticated with check (bucket_id = 'gallery' and public.is_admin());
create policy "gallery files admin update" on storage.objects for update to authenticated using (bucket_id = 'gallery' and public.is_admin());
create policy "gallery files admin delete" on storage.objects for delete to authenticated using (bucket_id = 'gallery' and public.is_admin());

-- API permissions (newer Supabase projects don't grant these automatically)
grant usage on schema public to anon, authenticated;
grant select on public.products, public.gallery, public.settings to anon, authenticated;
grant insert, update, delete on public.products, public.gallery to authenticated;
grant update on public.settings to authenticated;
grant select on public.admins to authenticated;

-- ---------- Starting content (current website) ----------
insert into public.products (slug,name,category,label,description,features,featured,sort) values
('win11pro','Windows 11 Pro','os','Operating System','The latest Windows with BitLocker, Remote Desktop and business-grade security.',array['Lifetime-use retail/OEM key','Clean install or upgrade','Activation assistance']::text[],true,10),
('win10pro','Windows 10 Pro','os','Operating System','Stable, familiar and widely compatible — ideal for older PCs and offices.',array['Works with existing installs','Pro features unlocked','Activation assistance']::text[],false,20),
('win11home','Windows 11 Home','os','Operating System','Everyday Windows for home, school and personal laptops.',array['Personal & family use','Simple activation','Upgrade path to Pro']::text[],false,30),
('office2021','Office Professional Plus 2021','office','Productivity','Word, Excel, PowerPoint, Outlook, OneNote, Access and Publisher — one-time purchase.',array['No monthly subscription','Full desktop apps','Install support included']::text[],true,40),
('office2019','Office Professional Plus 2019','office','Productivity','The proven Office suite for offices standardised on the 2019 apps.',array['One-time purchase','Full desktop apps','Install support included']::text[],false,50),
('office2016','Office Professional Plus 2016','office','Productivity','Budget-friendly Office for older machines and basic office work.',array['Lightweight on older PCs','Core Office apps','Install support included']::text[],false,60),
('visio2021','Visio Professional 2021','office','Diagramming','Flowcharts, floor plans, network diagrams and org charts made professional.',array['Pro templates & shapes','One-time purchase','Install support included']::text[],true,70),
('project2021','Project Professional 2021','office','Project Management','Plan schedules, manage resources and track projects in one place.',array['Gantt & resource views','One-time purchase','Install support included']::text[],false,80),
('sqlserver','Microsoft SQL Server','dev','Database','Reliable database server licensing for business systems and developers.',array['Standard editions available','Setup guidance','Ask for edition pricing']::text[],false,90),
('autocad','Autodesk AutoCAD','dev','Design & CAD','Industry-standard 2D/3D drafting for architects, engineers and designers.',array['Ask for available versions','Installation help','Activation assistance']::text[],false,100),
('quickbooks','Intuit QuickBooks','dev','Accounting','Bookkeeping, invoicing and financial reports for small businesses.',array['Ask for available versions','Setup guidance','Activation assistance']::text[],false,110),
('norton','Norton Antivirus','security','Security','Antivirus and online protection for your PCs and devices.',array['Multi-device options','Real-time protection','Activation assistance']::text[],false,120),
('mcafee','McAfee Total Protection','security','Security','Malware, ransomware and web protection with identity safeguards.',array['Multi-device options','Real-time protection','Activation assistance']::text[],false,130),
('eset','ESET Internet Security','security','Security','Lightweight, fast security that won’t slow your computer down.',array['Light on resources','Real-time protection','Activation assistance']::text[],false,140)
on conflict (slug) do nothing;
insert into public.settings (id,phone,email,facebook_url,messenger_url,whatsapp_number,address,hours) values
(1,'0923 111 9494','Digitallicensepro@gmail.com','https://www.facebook.com/DigitalLicensePro2','https://m.me/115614944941589','639231119494','Mandaue City, Cebu 6014','Always open')
on conflict (id) do nothing;
insert into public.gallery (image_url,title,caption,sort)
select * from (values
('assets/img/gallery-1.jpg','Windows license packs','Sealed and ready for release',10),
('assets/img/gallery-2.jpg','Office Professional Plus 2021','1 PC · product key inside',20)) v(image_url,title,caption,sort)
where not exists (select 1 from public.gallery);

select 'Setup complete ✓' as status, (select count(*) from public.products) as products, (select count(*) from public.admins) as admins;
