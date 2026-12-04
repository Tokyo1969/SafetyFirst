-- Okresy waznosci potwierdzone przez Natalie (4.12.2026): nowe grupy, szkolenie wstepne = termin szkolenia okresowego.
alter table public.training_rules drop constraint training_rules_kind_check;
alter table public.training_rules add constraint training_rules_kind_check check (kind in ('wstepne','okresowe','ppoz','pierwsza_pomoc'));
alter table public.employees drop constraint employees_training_category_check;
alter table public.employees add constraint employees_training_category_check
  check (training_category in ('administracyjno_biurowi','robotniczy','robotniczy_niebezpieczne','inzynieryjno_techniczni','pracodawca_kierujacy','sluzba_bhp','pozostali'));

update public.training_rules set months = 60, note = 'Potwierdzone przez Natalie (4.12.2026): co 5 lat' where kind='okresowe' and category='inzynieryjno_techniczni';
update public.training_rules set confirmed = true where kind in ('okresowe','ppoz','pierwsza_pomoc');
update public.training_rules set note = 'Potwierdzone przez Natalie (4.12.2026): co 3 lata; prace szczegolnie niebezpieczne to osobna grupa' where kind='okresowe' and category='robotniczy';

insert into public.training_rules (kind, category, months, confirmed, note) values
  ('okresowe','robotniczy_niebezpieczne',12,true,'Potwierdzone przez Natalie (4.12.2026): robotnicze, prace szczegolnie niebezpieczne, co 1 rok'),
  ('okresowe','pozostali',60,true,'Potwierdzone przez Natalie (4.12.2026): pracownicy ochrony, lekarze, nauczyciele itp., co 5 lat'),
  ('wstepne','*',12,true,'Termin szkolenia okresowego po wstepnym: 12 miesiecy (Natalia, 4.12.2026)'),
  ('wstepne','pracodawca_kierujacy',6,true,'Termin szkolenia okresowego po wstepnym: 6 miesiecy (Natalia, 4.12.2026)'),
  ('wstepne','robotniczy_niebezpieczne',6,true,'Termin szkolenia okresowego po wstepnym: 6 miesiecy (Natalia, 4.12.2026)')
on conflict (kind, category) do update set months = excluded.months, confirmed = excluded.confirmed, note = excluded.note;
