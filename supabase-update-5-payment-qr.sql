-- Digital License Pro — update #5: QR codes for every payment method + a 2nd bank
-- Safe to run more than once. Run in Supabase → SQL Editor → New query → Run.

alter table public.settings add column if not exists maya_qr_url text;
alter table public.settings add column if not exists bank_qr_url text;
alter table public.settings add column if not exists bank2_name text;
alter table public.settings add column if not exists bank2_account_name text;
alter table public.settings add column if not exists bank2_account_number text;
alter table public.settings add column if not exists bank2_qr_url text;

grant select on public.settings to anon, authenticated;
grant update on public.settings to authenticated;

notify pgrst, 'reload schema';

select 'Update #5 complete' as status,
       (select count(*) from information_schema.columns
         where table_schema = 'public' and table_name = 'settings'
           and column_name in ('maya_qr_url','bank_qr_url','bank2_name','bank2_account_name','bank2_account_number','bank2_qr_url')) as new_columns;
