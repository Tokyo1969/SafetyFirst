-- Panel klienta, etap 3a: uzytkownicy podrzedni firmy (role owner / manager / viewer, zakres dzialow).
alter table public.company_members drop constraint if exists company_members_role_check;
update public.company_members set role = 'viewer' where role = 'member';
alter table public.company_members add constraint company_members_role_check check (role in ('owner','manager','viewer'));
alter table public.company_members add column if not exists departments text[];
alter table public.company_members add column if not exists invited_by uuid references public.profiles(id) on delete set null;
alter table public.employees add column if not exists department text;
create index if not exists employees_department_idx on public.employees(company_id, department);

create or replace function public.my_role() returns text language sql stable security definer set search_path to 'public' as $$
  select m.role from public.company_members m
  join public.profiles p on p.company_id = m.company_id and p.id = m.user_id
  where m.user_id = auth.uid();
$$;

-- Czy zalogowany widzi pracownikow danego dzialu (owner: wszystkich; pozostali: bez przypisania = wszystkich, inaczej tylko wskazane dzialy).
create or replace function public.can_see_dept(dept text) returns boolean language sql stable security definer set search_path to 'public' as $$
  select coalesce((
    select m.role = 'owner' or m.departments is null or (dept is not null and dept = any(m.departments))
    from public.company_members m
    join public.profiles p on p.company_id = m.company_id and p.id = m.user_id
    where m.user_id = auth.uid()
  ), false);
$$;

create or replace function public.can_write_dept(dept text) returns boolean language sql stable security definer set search_path to 'public' as $$
  select public.my_role() in ('owner','manager') and public.can_see_dept(dept);
$$;

create or replace function public.can_see_employee(emp uuid) returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.employees e where e.id = emp and e.company_id = public.my_company_id() and public.can_see_dept(e.department));
$$;

create or replace function public.can_write_employee(emp uuid) returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.employees e where e.id = emp and e.company_id = public.my_company_id() and public.can_write_dept(e.department));
$$;

drop policy if exists employees_select on public.employees;
drop policy if exists employees_insert on public.employees;
drop policy if exists employees_update on public.employees;
drop policy if exists employees_delete on public.employees;
create policy employees_select on public.employees for select to authenticated
  using (company_id = public.my_company_id() and public.can_see_dept(department));
create policy employees_insert on public.employees for insert to authenticated
  with check (company_id = public.my_company_id() and public.company_dpa_ok() and public.can_write_dept(department));
create policy employees_update on public.employees for update to authenticated
  using (company_id = public.my_company_id() and public.company_dpa_ok() and public.can_write_dept(department))
  with check (company_id = public.my_company_id() and public.can_write_dept(department));
create policy employees_delete on public.employees for delete to authenticated
  using (company_id = public.my_company_id() and public.company_dpa_ok() and public.can_write_dept(department));

drop policy if exists trainings_select on public.employee_trainings;
drop policy if exists trainings_insert on public.employee_trainings;
drop policy if exists trainings_update on public.employee_trainings;
drop policy if exists trainings_delete on public.employee_trainings;
create policy trainings_select on public.employee_trainings for select to authenticated
  using (company_id = public.my_company_id() and public.can_see_employee(employee_id));
create policy trainings_insert on public.employee_trainings for insert to authenticated
  with check (company_id = public.my_company_id() and public.company_dpa_ok() and public.can_write_employee(employee_id));
create policy trainings_update on public.employee_trainings for update to authenticated
  using (company_id = public.my_company_id() and public.company_dpa_ok() and public.can_write_employee(employee_id))
  with check (company_id = public.my_company_id() and public.can_write_employee(employee_id));
create policy trainings_delete on public.employee_trainings for delete to authenticated
  using (company_id = public.my_company_id() and public.company_dpa_ok() and public.can_write_employee(employee_id));

-- Tylko wlasciciel: umowa powierzenia, dane firmy, ankieta, lista uzytkownikow.
drop policy if exists dpa_insert on public.company_dpa_acceptances;
create policy dpa_insert on public.company_dpa_acceptances for insert to authenticated
  with check (company_id = public.my_company_id() and accepted_by = auth.uid() and public.my_role() = 'owner');
drop policy if exists companies_update on public.companies;
create policy companies_update on public.companies for update
  using ((id = public.my_company_id() and public.my_role() = 'owner') or public.is_admin())
  with check ((id = public.my_company_id() and public.my_role() = 'owner') or public.is_admin());
drop policy if exists surveys_insert on public.company_surveys;
drop policy if exists surveys_update on public.company_surveys;
create policy surveys_insert on public.company_surveys for insert with check (company_id = public.my_company_id() and public.my_role() = 'owner');
create policy surveys_update on public.company_surveys for update
  using (company_id = public.my_company_id() and public.my_role() = 'owner') with check (company_id = public.my_company_id() and public.my_role() = 'owner');
drop policy if exists members_select on public.company_members;
create policy members_select on public.company_members for select
  using (user_id = auth.uid() or public.is_admin() or (company_id = public.my_company_id() and public.my_role() = 'owner'));
