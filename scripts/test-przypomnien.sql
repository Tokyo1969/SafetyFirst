-- Test przypomnien o terminach szkolen na firmie "NexXsite testowe" (dziala takze przy site.panel.pracownicy = false,
-- zob. TEST_COMPANY_ID w src/server/reminders.ts). To NIE jest migracja: kroki uruchamia sie recznie, po kolei,
-- w SQL Editor. Wymyslone osoby maja nazwisko zaczynajace sie od "TEST-". Mail idzie do wlasciciela firmy testowej.
-- Uwaga: po kroku 1 mail wysle tez codzienny cron (6:00 UTC), jesli krok 2 nie byl wczesniej uruchomiony.

-- KROK 0. Odbiorca maila (sprawdz przed testem).
select c.name, p.email
from public.companies c
join public.company_members m on m.company_id = c.id and m.role = 'owner'
join public.profiles p on p.id = m.user_id
where c.id = '8478cc95-ea6e-47bc-9eb0-708f04aa881c';

-- KROK 1. Dane testowe. W mailu maja byc 4 osoby: TEST-A (3 dni), TEST-B (7), TEST-C (14), TEST-D (30).
-- Nie moze byc: TEST-E (31 dni), TEST-F (szkolenie odnowione), TEST-G (nie pracuje), TEST-H (okresowe po wstepnym).
with d as (
  select '8478cc95-ea6e-47bc-9eb0-708f04aa881c'::uuid as firma, (now() at time zone 'Europe/Warsaw')::date as dzis
), osoby as (
  insert into public.employees (company_id, first_name, last_name, position, training_category, ended_on)
  select d.firma, 'Osoba', x.nazwisko, 'Test przypomnień', 'robotniczy', case when x.nazwisko = 'TEST-G' then d.dzis - 1 end
  from d, (values ('TEST-A'), ('TEST-B'), ('TEST-C'), ('TEST-D'), ('TEST-E'), ('TEST-F'), ('TEST-G'), ('TEST-H')) as x (nazwisko)
  returning id, last_name
)
insert into public.employee_trainings (company_id, employee_id, kind, label, completed_on, valid_until)
select d.firma, o.id, t.kind, t.label, d.dzis - t.temu, d.dzis + t.za
from d, osoby o
join (values
  ('TEST-A', 'okresowe', null, 1000, 3),
  ('TEST-B', 'badania', null, 700, 7),
  ('TEST-C', 'uprawnienia', 'wózki widłowe', 700, 14),
  ('TEST-D', 'wstepne', null, 335, 30),
  ('TEST-E', 'ppoz', null, 700, 31),
  ('TEST-F', 'okresowe', null, 1000, 10),
  ('TEST-F', 'okresowe', null, 5, 1000),
  ('TEST-G', 'okresowe', null, 1000, 10),
  ('TEST-H', 'wstepne', null, 355, 10),
  ('TEST-H', 'okresowe', null, 5, 20 + 1000)
) as t (nazwisko, kind, label, temu, za) on t.nazwisko = o.last_name;

-- KROK 2. Wywolanie takie samo jak w cronie (wysyla mail). Zwraca numer zapytania.
select net.http_post(
  url := 'https://safetyfirst.opole.pl/api/cron/przypomnienia',
  headers := '{"Content-Type":"application/json"}'::jsonb,
  body := '{}'::jsonb,
  timeout_milliseconds := 30000
);

-- KROK 3. Wynik po kilkunastu sekundach. Pierwsze wywolanie: {"ok":true,"sent":1}. Powtorz krok 2: {"ok":true,"sent":0}.
select id, status_code, content, timed_out, error_msg, created from net._http_response order by id desc limit 3;

-- Zapisane progi: TEST-A 30,14,7,3; TEST-B 30,14,7; TEST-C 30,14; TEST-D 30.
select e.last_name, r.valid_until, array_agg(r.days order by r.days desc) as progi
from public.training_reminders r
join public.employee_trainings t on t.id = r.training_id
join public.employees e on e.id = t.employee_id
where e.company_id = '8478cc95-ea6e-47bc-9eb0-708f04aa881c' and e.last_name like 'TEST-%'
group by 1, 2 order by 1;

-- KROK 4. Sprzatanie (kasuje tylko osoby TEST- w firmie testowej, ich szkolenia i zapisane progi kasuja sie kaskadowo).
delete from public.employees
where company_id = '8478cc95-ea6e-47bc-9eb0-708f04aa881c' and last_name like 'TEST-%' and position = 'Test przypomnień';
