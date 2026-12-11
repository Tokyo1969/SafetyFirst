-- Audyt bezpieczenstwa 11.12.2026 (RLS, uprawnienia anon, funkcje).
-- Zastosowane w Supabase; ta sama wersja w historii (apply_migration, wersja 20261211153718).

-- 1. Luka: uzytkownik mogl przepiac profiles.company_id na cudza firme (profiles_update_own)
--    i odczytac companies i company_surveys ofiary (znajac UUID firmy).
--    Klient (przegladarka) nigdy nie robi update na profiles; zmiany robi serwer kluczem serwisowym
--    i funkcje SECURITY DEFINER (wlasciciel), ktorych to nie dotyczy.
revoke update on public.profiles from authenticated, anon;

-- 2. Anon nie ma po co miec uprawnien tabelowych do tabel z danymi klientow (RLS zostaje jako druga warstwa).
revoke all on public.employees, public.employee_trainings, public.companies, public.company_members,
  public.company_people, public.company_surveys, public.company_leads, public.company_dpa_acceptances,
  public.profiles, public.orders, public.order_items, public.entitlements, public.download_log,
  public.withdrawals, public.generated_documents, public.training_reminders, public.audit_log,
  public.product_files, public.product_internal, public.training_rules
  from anon;

-- 3. Funkcje wyzwalaczy nie maja byc wywolywalne przez RPC (wyzwalacze dzialaja bez EXECUTE wywolujacego).
--    Funkcje pomocnicze z polityk (is_admin, my_company_id, my_role, can_*, company_dpa_ok) zostaja bez zmian:
--    polityki sa liczone z uprawnieniami wywolujacego i bez EXECUTE zapytania by sie wywracaly.
do $$
declare f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prorettype = 'trigger'::regtype
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end $$;

-- 4. Staly search_path w funkcjach, ktore go nie mialy.
do $$
declare f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('set_updated_at','enforce_publish_requirements','single_current_file','next_order_number','touch_employee')
  loop
    execute format('alter function %s set search_path = public', f);
  end loop;
end $$;

-- 5. Wyjatek z pkt 2: polityka products_entitled_read (roles public) czyta entitlements takze dla anon;
--    bez SELECT katalog sie wywraca. RLS entitlements_select_own zwraca anon 0 wierszy.
--    (zastosowane w Supabase razem z reszta)
grant select on public.entitlements to anon;
