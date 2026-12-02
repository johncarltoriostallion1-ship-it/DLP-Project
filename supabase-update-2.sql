-- =====================================================================
-- Digital License Pro — Admin panel update #2 (FAQ + homepage update card)
-- Paste ALL of this into Supabase → SQL Editor → New query → Run
-- =====================================================================
create table if not exists public.faqs (
  id uuid primary key default gen_random_uuid(),
  question text not null, answer text not null default '',
  sort int not null default 0, created_at timestamptz not null default now()
);
alter table public.faqs enable row level security;
drop policy if exists "faqs public read" on public.faqs;
drop policy if exists "faqs admin insert" on public.faqs;
drop policy if exists "faqs admin update" on public.faqs;
drop policy if exists "faqs admin delete" on public.faqs;
create policy "faqs public read" on public.faqs for select using (true);
create policy "faqs admin insert" on public.faqs for insert to authenticated with check (public.is_admin());
create policy "faqs admin update" on public.faqs for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "faqs admin delete" on public.faqs for delete to authenticated using (public.is_admin());

grant select on public.faqs to anon, authenticated;
grant insert, update, delete on public.faqs to authenticated;

alter table public.settings add column if not exists announce_title text not null default 'Sold 2pcs';
alter table public.settings add column if not exists announce_text text not null default 'Windows 11 Pro — latest order on our Facebook page';
alter table public.settings add column if not exists announce_button text not null default 'See on Facebook';
alter table public.settings add column if not exists announce_link text not null default 'https://www.facebook.com/DigitalLicensePro2';

insert into public.faqs (question,answer,sort)
select * from (values
('How will I receive my product key?','Keys are delivered digitally through Messenger, WhatsApp, text or email — whichever you prefer.',10),
('Is it a one-time payment?','Most of our Windows and Office titles are one-time purchases with no monthly subscription. We will confirm the license type for your chosen product before you pay.',20),
('Can you help me install and activate?','Yes. Activation assistance is included. We can guide you step by step through chat, or help remotely if needed.',30),
('What if my key won’t activate?','Message us right away with a screenshot of the error. We will troubleshoot with you until it is resolved.',40),
('Do you sell in bulk for offices and schools?','Yes. Tell us how many PCs you need to license and we will prepare a quote.',50),
('Where are you located?','We are based in Mandaue City, Cebu, and deliver digitally to customers nationwide.',60)
) v(question,answer,sort)
where not exists (select 1 from public.faqs);

-- Their Messenger link
update public.settings set messenger_url = 'https://m.me/115614944941589' where id = 1;

select 'Update complete ✓' as status, (select count(*) from public.faqs) as faqs;
