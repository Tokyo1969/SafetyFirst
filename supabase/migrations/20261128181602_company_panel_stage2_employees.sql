-- Panel klienta, etap 2: pracownicy, rejestr szkolen, reguly terminow, akceptacja umowy powierzenia, przypomnienia.
-- Dane sa przypisane do firmy (my_company_id()); admin serwisu nie ma do nich dostepu przez RLS (minimalizacja danych),
-- odczyt tylko kluczem serwisowym po stronie serwera (przypomnienia).

-- 1. Reguly terminow waznosci (globalne, edytowalne przez admina). months NULL = bez terminu. confirmed = potwierdzone przez Natalie.
create table if not exists public.training_rules (
  kind text not null check (kind in ('okresowe','ppoz','pierwsza_pomoc')),
  category text not null,
  months int check (months is null or months > 0),
  confirmed boolean not null default false,
  note text,
  primary key (kind, category)
);
alter table public.training_rules enable row level security;
create policy training_rules_read on public.training_rules for select to authenticated using (true);
create policy training_rules_admin on public.training_rules for all to authenticated using (public.is_admin()) with check (public.is_admin());

insert into public.training_rules (kind, category, months, note) values
  ('okresowe','pracodawca_kierujacy',60,'Rozporzadzenie w sprawie szkolen BHP: co 5 lat (do potwierdzenia)'),
  ('okresowe','sluzba_bhp',60,'co 5 lat (do potwierdzenia)'),
  ('okresowe','inzynieryjno_techniczni',72,'co 6 lat (do potwierdzenia)'),
  ('okresowe','administracyjno_biurowi',72,'co 6 lat (do potwierdzenia)'),
  ('okresowe','robotniczy',36,'co 3 lata, przy pracach szczegolnie niebezpiecznych co 1 rok (do potwierdzenia)'),
  ('ppoz','*',24,'dobra praktyka 2 lata (do potwierdzenia)'),
  ('pierwsza_pomoc','*',24,'dobra praktyka 2 lata (do potwierdzenia)')
on conflict do nothing;

-- 2. Pracownicy
create table if not exists public.employees (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  first_name text not null,
  last_name text not null,
  position text,
  training_category text not null default 'administracyjno_biurowi'
    check (training_category in ('administracyjno_biurowi','robotniczy','inzynieryjno_techniczni','pracodawca_kierujacy','sluzba_bhp')),
  email text,
  birth_date date,
  hired_on date,
  ended_on date,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists employees_company_idx on public.employees(company_id);

-- 3. Szkolenia i badania pracownika
create table if not exists public.employee_trainings (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  kind text not null check (kind in ('wstepne','okresowe','ppoz','pierwsza_pomoc','specjalistyczne','badania')),
  label text,
  completed_on date not null,
  valid_until date,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists employee_trainings_company_idx on public.employee_trainings(company_id);
create index if not exists employee_trainings_employee_idx on public.employee_trainings(employee_id);
create index if not exists employee_trainings_valid_idx on public.employee_trainings(valid_until);

create or replace function public.employee_trainings_check() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if not exists (select 1 from public.employees e where e.id = new.employee_id and e.company_id = new.company_id) then
    raise exception 'pracownik nie nalezy do tej firmy';
  end if;
  return new;
end $$;
create trigger trg_employee_trainings_check before insert or update on public.employee_trainings
  for each row execute function public.employee_trainings_check();

create or replace function public.touch_employee() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
create trigger trg_employees_touch before update on public.employees for each row execute function public.touch_employee();

-- 4. Akceptacja umowy powierzenia (tylko dopisywanie, wersjonowana)
create table if not exists public.company_dpa_acceptances (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  accepted_by uuid not null references auth.users(id),
  accepted_by_name text not null,
  version text not null,
  accepted_at timestamptz not null default now()
);
create index if not exists dpa_company_idx on public.company_dpa_acceptances(company_id);

create or replace function public.company_dpa_ok() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.company_dpa_acceptances where company_id = public.my_company_id());
$$;

-- 5. Rejestr wyslanych przypomnien (tylko serwer, klucz serwisowy)
create table if not exists public.training_reminders (
  training_id uuid not null references public.employee_trainings(id) on delete cascade,
  valid_until date not null,
  days int not null,
  sent_at timestamptz not null default now(),
  primary key (training_id, valid_until, days)
);

-- RLS
alter table public.employees enable row level security;
alter table public.employee_trainings enable row level security;
alter table public.company_dpa_acceptances enable row level security;
alter table public.training_reminders enable row level security;

create policy employees_select on public.employees for select to authenticated using (company_id = public.my_company_id());
create policy employees_insert on public.employees for insert to authenticated with check (company_id = public.my_company_id() and public.company_dpa_ok());
create policy employees_update on public.employees for update to authenticated using (company_id = public.my_company_id() and public.company_dpa_ok()) with check (company_id = public.my_company_id());
create policy employees_delete on public.employees for delete to authenticated using (company_id = public.my_company_id() and public.company_dpa_ok());

create policy trainings_select on public.employee_trainings for select to authenticated using (company_id = public.my_company_id());
create policy trainings_insert on public.employee_trainings for insert to authenticated with check (company_id = public.my_company_id() and public.company_dpa_ok());
create policy trainings_update on public.employee_trainings for update to authenticated using (company_id = public.my_company_id() and public.company_dpa_ok()) with check (company_id = public.my_company_id());
create policy trainings_delete on public.employee_trainings for delete to authenticated using (company_id = public.my_company_id() and public.company_dpa_ok());

create policy dpa_select on public.company_dpa_acceptances for select to authenticated using (company_id = public.my_company_id() or public.is_admin());
create policy dpa_insert on public.company_dpa_acceptances for insert to authenticated with check (company_id = public.my_company_id() and accepted_by = auth.uid());

-- 6. Przypomnienia: codziennie 6:00 UTC wywolanie endpointu Workera (idempotentny: training_reminders)
create extension if not exists pg_net;
select cron.schedule('safetyfirst-przypomnienia-szkolen', '0 6 * * *',
  $$select net.http_post(url := 'https://safetyfirst.opole.pl/api/cron/przypomnienia', headers := '{"Content-Type":"application/json"}'::jsonb, body := '{}'::jsonb)$$);
