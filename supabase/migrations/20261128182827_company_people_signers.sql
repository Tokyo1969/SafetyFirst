-- Osoby zatwierdzajace i sporzadzajace dokumenty firmy (podstawa pod gotowe ORZ i inne spersonalizowane dokumenty).
create table if not exists public.company_people (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  kind text not null check (kind in ('zatwierdzajacy','sporzadzajacy')),
  full_name text not null check (length(trim(full_name)) > 1),
  position text,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists company_people_company_idx on public.company_people(company_id, kind);
alter table public.company_people enable row level security;
create policy company_people_select on public.company_people for select to authenticated
  using (company_id = public.my_company_id() or public.is_admin());
create policy company_people_write on public.company_people for all to authenticated
  using (company_id = public.my_company_id() and public.my_role() = 'owner')
  with check (company_id = public.my_company_id() and public.my_role() = 'owner');
