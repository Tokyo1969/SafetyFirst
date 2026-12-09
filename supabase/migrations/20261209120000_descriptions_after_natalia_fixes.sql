-- Opisy po poprawkach Natalii (7-9.12.2026): 0420 (nowa tresc ze znakami), 0491/0492 (wysluchania), 0464 (nowy tytul).

update public.products set
  short_description = 'Wzór instrukcji oznakowania BHP i sygnalizacji bezpieczeństwa: wypełnialny PDF z grafikami znaków (zakazu, ostrzegawcze, nakazu, bezpieczeństwa, ppoż.), tabelą kolorów i kodów znaków oraz polami na dane zakładu i potwierdzenia zapoznania pracowników.',
  long_description = $d$Instrukcja oznakowania BHP i sygnalizacji bezpieczeństwa – wypełnialny dokument PDF (2 str. A4), gotowy do dostosowania w Twoim zakładzie.

W dokumencie:
• Grafiki znaków bezpieczeństwa: zakazu, ostrzegawczych, nakazu, bezpieczeństwa i ochrony przeciwpożarowej
• Tabela kolorów bezpieczeństwa i ich znaczenia
• Oznaczenia znaków wg ISO 7010
• Normy i zmiany w oznakowaniu
• Pola do uzupełnienia (na komputerze lub po wydruku)

Jak korzystać: wpisz dane zakładu i stanowiska, uzupełnij pola, zapisz plik lub wydrukuj i podpisz. Podstawa prawna jest wskazana w stopce dokumentu.

Wzór ma charakter pomocniczy i nie zastępuje oceny w Twoim zakładzie. Dostosuj go do własnych warunków pracy i aktualnych przepisów.$d$
where sku = 'SF-2026-BHP0420';

update public.products set
  short_description = replace(short_description, 'przesłuchania', 'wysłuchania'),
  long_description = replace(long_description, 'przesłuchania', 'wysłuchania')
where sku in ('SF-2026-BHP0491', 'SF-2026-BHP0492');

update public.products set
  long_description = replace(long_description, 'Programy szkoleń okresowych BHP (grupy stanowisk)', 'Programy terminów i form szkoleń okresowych BHP (grupy stanowisk)')
where sku = 'SF-2026-BHP0464';
