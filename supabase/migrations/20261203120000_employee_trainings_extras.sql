-- Rejestr pracownikow: numer zaswiadczenia i jednostka szkolaca, wynik orzeczenia lekarskiego, uprawnienia kwalifikacyjne.
alter table public.employee_trainings
  add column if not exists certificate_no text,
  add column if not exists provider text,
  add column if not exists result text;

alter table public.employee_trainings drop constraint if exists employee_trainings_kind_check;
alter table public.employee_trainings add constraint employee_trainings_kind_check
  check (kind in ('wstepne','okresowe','ppoz','pierwsza_pomoc','specjalistyczne','badania','uprawnienia'));

alter table public.employee_trainings drop constraint if exists employee_trainings_result_check;
alter table public.employee_trainings add constraint employee_trainings_result_check
  check (result is null or (kind = 'badania' and result in ('zdolny','niezdolny','z_ograniczeniami')));
