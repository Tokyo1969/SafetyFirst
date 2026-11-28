-- Panel klienta, etap 1 (28.11.2026): firma jako osobny byt (companies + company_members), ankieta firmy
-- (company_surveys) i status kontaktu handlowego (company_leads, tylko admin).
-- Dane firmy w profiles zostaja (korzystaja z nich webhook, faktury, PDF): trigger wypelnia firme pustymi polami
-- profilu, a zmiana firmy w panelu jest odbijana do profilu wlasciciela.

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text,
  nip text constraint companies_nip_format check (nip is null or nip ~ '^[0-9]{10}$'),
  address_street text,
  address_postcode text,
  address_city text,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.company_members (
  company_id uuid not null references public.companies (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'owner' check (role in ('owner', 'member')),
  created_at timestamptz not null default now(),
  primary key (company_id, user_id)
);
create index idx_company_members_user on public.company_members (user_id);

alter table public.profiles add column company_id uuid references public.companies (id) on delete set null;
create index idx_profiles_company on public.profiles (company_id);

create table public.company_surveys (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null unique references public.companies (id) on delete cascade,
  version smallint not null default 1,
  industry_id text,
  employee_band smallint check (employee_band between 0 and 6),
  positions text[] not null default '{}',
  hazards text[] not null default '{}',
  has_external_bhp boolean,
  last_risk_assessment text check (last_risk_assessment in ('never', 'over_2_years', 'under_2_years', 'unknown')),
  locations smallint check (locations between 1 and 99),
  notes text,
  marketing_consent boolean not null default false,
  marketing_consent_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.company_leads (
  company_id uuid primary key references public.companies (id) on delete cascade,
  status text not null default 'new' check (status in ('new', 'contacted', 'offer_sent', 'won', 'lost', 'no_interest')),
  note text,
  updated_at timestamptz not null default now()
);

create or replace function public.my_company_id() returns uuid language sql stable security definer
set search_path to 'public' as $$
  select company_id from public.profiles where id = auth.uid();
$$;

-- Nowy profil klienta dostaje firme (dane z profilu, jesli sa).
create or replace function public.profile_company_before_insert() returns trigger language plpgsql security definer
set search_path to 'public' as $$
declare cid uuid;
begin
  if new.role = 'customer' and new.company_id is null then
    insert into public.companies (name, nip, address_street, address_postcode, address_city, phone)
    values (new.company_name, new.nip, new.address_street, new.address_postcode, new.address_city, new.phone)
    returning id into cid;
    new.company_id = cid;
  end if;
  return new;
end $$;

create or replace function public.profile_company_after_insert() returns trigger language plpgsql security definer
set search_path to 'public' as $$
begin
  if new.company_id is not null then
    insert into public.company_members (company_id, user_id, role) values (new.company_id, new.id, 'owner')
    on conflict do nothing;
  end if;
  return new;
end $$;

-- Zmiana danych firmy w profilu (np. uzupelnienie po zakupie) uzupelnia puste pola firmy.
create or replace function public.profile_company_fill() returns trigger language plpgsql security definer
set search_path to 'public' as $$
begin
  if new.company_id is not null then
    update public.companies c set
      name = coalesce(c.name, new.company_name),
      nip = coalesce(c.nip, new.nip),
      address_street = coalesce(c.address_street, new.address_street),
      address_postcode = coalesce(c.address_postcode, new.address_postcode),
      address_city = coalesce(c.address_city, new.address_city),
      phone = coalesce(c.phone, new.phone)
    where c.id = new.company_id
      and (c.name is null and new.company_name is not null or c.nip is null and new.nip is not null
        or c.address_street is null and new.address_street is not null or c.address_postcode is null and new.address_postcode is not null
        or c.address_city is null and new.address_city is not null or c.phone is null and new.phone is not null);
  end if;
  return new;
end $$;

-- Zmiana firmy w panelu jest odbijana do profilu wlasciciela (faktury, PDF i webhook czytaja profil).
create or replace function public.company_mirror_to_profile() returns trigger language plpgsql security definer
set search_path to 'public' as $$
begin
  update public.profiles p set
    company_name = new.name, nip = new.nip, address_street = new.address_street,
    address_postcode = new.address_postcode, address_city = new.address_city, phone = new.phone
  where p.id in (select user_id from public.company_members where company_id = new.id and role = 'owner')
    and (p.company_name is distinct from new.name or p.nip is distinct from new.nip
      or p.address_street is distinct from new.address_street or p.address_postcode is distinct from new.address_postcode
      or p.address_city is distinct from new.address_city or p.phone is distinct from new.phone);
  return new;
end $$;

-- Wypelniona ankieta tworzy wpis w company_leads (lista dla Natalii w /admin).
create or replace function public.survey_to_lead() returns trigger language plpgsql security definer
set search_path to 'public' as $$
begin
  if new.completed_at is not null then
    insert into public.company_leads (company_id) values (new.company_id) on conflict do nothing;
  end if;
  return new;
end $$;

create trigger trg_profiles_company_before before insert on public.profiles
  for each row execute function public.profile_company_before_insert();
create trigger trg_profiles_company_after after insert on public.profiles
  for each row execute function public.profile_company_after_insert();
create trigger trg_profiles_company_fill after update of company_name, nip, address_street, address_postcode, address_city, phone on public.profiles
  for each row execute function public.profile_company_fill();
create trigger trg_companies_mirror after update of name, nip, address_street, address_postcode, address_city, phone on public.companies
  for each row execute function public.company_mirror_to_profile();
create trigger trg_companies_updated before update on public.companies
  for each row execute function public.set_updated_at();
create trigger trg_surveys_updated before update on public.company_surveys
  for each row execute function public.set_updated_at();
create trigger trg_leads_updated before update on public.company_leads
  for each row execute function public.set_updated_at();
create trigger trg_surveys_lead after insert or update on public.company_surveys
  for each row execute function public.survey_to_lead();

-- Istniejace konta klientow: firma z danych profilu.
do $$
declare r record; cid uuid;
begin
  for r in select * from public.profiles where role = 'customer' and company_id is null loop
    insert into public.companies (name, nip, address_street, address_postcode, address_city, phone)
    values (r.company_name, r.nip, r.address_street, r.address_postcode, r.address_city, r.phone)
    returning id into cid;
    update public.profiles set company_id = cid where id = r.id;
    insert into public.company_members (company_id, user_id, role) values (cid, r.id, 'owner');
  end loop;
end $$;

alter table public.companies enable row level security;
alter table public.company_members enable row level security;
alter table public.company_surveys enable row level security;
alter table public.company_leads enable row level security;

create policy companies_select on public.companies for select using (id = public.my_company_id() or public.is_admin());
create policy companies_update on public.companies for update
  using (id = public.my_company_id() or public.is_admin()) with check (id = public.my_company_id() or public.is_admin());
create policy members_select on public.company_members for select using (user_id = auth.uid() or public.is_admin());
create policy surveys_select on public.company_surveys for select using (company_id = public.my_company_id() or public.is_admin());
create policy surveys_insert on public.company_surveys for insert with check (company_id = public.my_company_id());
create policy surveys_update on public.company_surveys for update
  using (company_id = public.my_company_id()) with check (company_id = public.my_company_id());
create policy leads_admin on public.company_leads for all using (public.is_admin()) with check (public.is_admin());
