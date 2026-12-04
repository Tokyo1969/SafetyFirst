# Umowa powierzenia przetwarzania danych osobowych

## § 1. Strony i przedmiot umowy

1. Umowa jest zawierana między firmą Klienta, która założyła konto w serwisie safetyfirst.opole.pl (dalej **Administrator**), a Natalią Krysztofiak, prowadzącą działalność gospodarczą pod marką Safety First, ul. Grudzicka 6, 45-432 Opole, NIP 9910339622 (dalej **Procesor**).
2. Administrator powierza Procesorowi przetwarzanie danych osobowych swoich pracowników w zakresie i w celu opisanym w § 2, na podstawie art. 28 rozporządzenia 2016/679 (RODO).
3. Dane są przetwarzane w funkcji „Pracownicy” panelu klienta: rejestr pracowników, szkoleń, badań lekarskich i uprawnień oraz przypomnienia o terminach.
4. Administratorem tych danych jest wyłącznie Klient. Procesor nie decyduje o celach przetwarzania i nie używa danych do własnych celów, także marketingowych.
5. Umowa nie dotyczy danych Klienta jako nabywcy (zamówienia, faktury, konto). Tym zajmuje się Procesor jako administrator, zgodnie z Polityką prywatności.

## § 2. Zakres i cel przetwarzania

1. **Cel:** prowadzenie przez Administratora ewidencji szkoleń BHP, badań lekarskich i uprawnień pracowników oraz wysyłanie przypomnień o kończących się terminach.
2. **Charakter przetwarzania:** przechowywanie, wyświetlanie, edycja, import i eksport plików CSV, obliczanie terminów ważności, wysyłka przypomnień e-mail do właściciela konta Administratora (30, 14, 7 i 3 dni przed terminem), archiwizacja i usuwanie.
3. **Kategorie osób:** pracownicy i współpracownicy Administratora, także byli (archiwum).
4. **Kategorie danych:**

| Grupa | Dane | Obowiązkowe |
| --- | --- | --- |
| Identyfikacyjne i zatrudnienie | imię, nazwisko, stanowisko, dział, grupa szkoleniowa, data rozpoczęcia i zakończenia pracy | imię, nazwisko, grupa szkoleniowa |
| Opcjonalne | e-mail pracownika, data urodzenia | nie |
| Szkolenia i uprawnienia | rodzaj, nazwa, data, termin ważności, numer zaświadczenia, jednostka szkoląca, rodzaj uprawnień | rodzaj, data |
| Badania lekarskie | data, termin ważności, numer orzeczenia, wynik (zdolny, zdolny z ograniczeniami, niezdolny), opis ograniczeń | rodzaj, data |

5. Administrator nie wprowadza numerów PESEL ani rozpoznań i dokumentacji medycznej. W polu ograniczeń wpisuje tylko to, co wynika z orzeczenia lekarskiego, w zakresie niezbędnym do bezpiecznego przydzielenia pracy.
6. Wynik badań lekarskich i opis ograniczeń są danymi o zdrowiu (art. 9 RODO). Administrator samodzielnie ustala podstawę ich przetwarzania i odpowiada za nią (art. 9 ust. 2 RODO, w szczególności lit. b lub h, w związku z art. 229 Kodeksu pracy). Procesor tej podstawy nie ocenia.
7. Przetwarzanie trwa przez czas obowiązywania umowy (§ 9).

## § 3. Obowiązki Procesora

Procesor zobowiązuje się:

1. przetwarzać dane wyłącznie na udokumentowane polecenie Administratora; udokumentowanym poleceniem jest ta umowa oraz konfiguracja funkcji panelu przez Administratora (np. dodanie pracownika, wprowadzenie szkolenia, uruchomienie przypomnień);
2. zapewnić, że osoby upoważnione do danych (w tym podwykonawcy z § 5) są objęte umową o zachowaniu poufności lub ustawowym obowiązkiem tajemnicy i przetwarzają dane tylko w zakresie potrzebnym do świadczenia usługi;
3. nie przekazywać danych podmiotom trzecim poza wymienionymi w Załączniku 1 i nie przekazywać ich poza Europejski Obszar Gospodarczy bez podstawy z rozdziału V RODO; Procesor ocenia skutki takiego przekazania (w szczególności u podprocesorów spoza UE) i informuje Administratora o istotnych zmianach w tym zakresie;
4. niezwłocznie informować Administratora, jeśli uzna, że polecenie narusza przepisy o ochronie danych;
5. nie przeglądać danych pracowników bez potrzeby: dostęp administratorów serwisu do rejestru jest ograniczony technicznie, a wgląd następuje tylko w razie awarii lub na prośbę Administratora.

## § 4. Środki bezpieczeństwa

Procesor stosuje środki odpowiednie do ryzyka (art. 32 RODO), w szczególności:

1. połączenia szyfrowane (HTTPS), dane w bazie w centrum danych w UE (Frankfurt);
2. izolację danych każdej firmy na poziomie bazy (reguły dostępu wiersz po wierszu): konto widzi wyłącznie dane własnej firmy;
3. role i działy użytkowników konta (właściciel, kierownik, podgląd), nadawane przez właściciela konta Administratora;
4. logowanie przez jednorazowy link e-mail lub hasło, z możliwością ustawienia własnego hasła;
5. rejestr akceptacji umowy (kto, kiedy, jaka wersja);
6. kopie zapasowe bazy u dostawcy infrastruktury (obecnie przechowywane 7 dni) oraz zasadę minimalizacji danych: brak PESEL, pola opcjonalne.

## § 5. Podpowierzenie

1. Administrator udziela Procesorowi ogólnej zgody na korzystanie z podprocesorów wymienionych w poniższej tabeli.
2. Procesor informuje Administratora e-mailem o zamiarze dodania lub zmiany podprocesora co najmniej 14 dni wcześniej. Administrator może w tym czasie zgłosić sprzeciw; jeśli strony nie uzgodnią rozwiązania, Administrator może wypowiedzieć umowę bez kosztów.
3. Procesor zawiera z podprocesorem umowę nakładającą te same obowiązki ochrony danych i odpowiada wobec Administratora za jego działania.

**Załącznik 1. Podprocesorzy**

| Podmiot | Rola | Zakres danych | Lokalizacja |
| --- | --- | --- | --- |
| Supabase | baza danych, logowanie, pliki | cały rejestr pracowników | UE (Frankfurt) |
| Cloudflare | hosting aplikacji (Workers), ruch sieciowy | dane przesyłane przez aplikację w trakcie sesji, bez trwałego zapisu | globalna sieć, przetwarzanie możliwe poza EOG na podstawie umowy i klauzul standardowych |
| Hetzner Online GmbH | serwer automatyzacji wysyłki przypomnień (n8n) | imiona, nazwiska, stanowiska i terminy w treści przypomnienia do właściciela konta | Niemcy |
| PORAGLASS sp. z o.o. (marka NexXsite) | utrzymanie i rozwój serwisu, dostęp techniczny do infrastruktury | dostęp tylko w razie awarii lub prac technicznych | Polska |
| LH.pl | poczta wychodząca (SMTP) | treść przypomnienia e-mail | Polska |

## § 6. Pomoc Administratorowi

1. Procesor pomaga Administratorowi w realizacji praw osób, których dane dotyczą (dostęp, sprostowanie, usunięcie, ograniczenie, przeniesienie). Administrator realizuje większość tych praw samodzielnie w panelu (edycja, usunięcie, eksport CSV). Jeśli osoba zwróci się do Procesora, ten przekaże wniosek Administratorowi w ciągu 3 dni roboczych i nie odpowie na niego sam.
2. Obowiązek przeprowadzenia oceny skutków dla ochrony danych (DPIA) i konsultacji z organem nadzorczym, jeśli są wymagane, ciąży na Administratorze. Procesor pomaga w tym w granicach wiedzy o swoich systemach.

## § 7. Naruszenia ochrony danych

1. Procesor zgłasza Administratorowi stwierdzone naruszenie ochrony danych bez zbędnej zwłoki, w miarę możliwości w ciągu 48 godzin, a nie później niż w ciągu 72 godzin od jego stwierdzenia, na adres e-mail właściciela konta.
2. Zgłoszenie zawiera opis naruszenia, kategorie i przybliżoną liczbę osób i wpisów, możliwe skutki oraz podjęte środki.
3. Decyzję o zgłoszeniu naruszenia Prezesowi UODO (72 godziny) i o zawiadomieniu osób podejmuje Administrator.

## § 8. Kontrola i audyt

1. Procesor udostępnia Administratorowi informacje potrzebne do wykazania zgodności z art. 28 RODO, w tym listę podprocesorów i opis środków z § 4.
2. Administrator może przeprowadzić audyt (zdalny, po uprzednim uzgodnieniu terminu, nie częściej niż raz w roku, chyba że wystąpiło naruszenie) w sposób niezakłócający działania serwisu oraz nie naruszający danych innych klientów ani tajemnicy przedsiębiorstwa Procesora; osoby przeprowadzające audyt zobowiązują się do poufności.

## § 9. Czas trwania, zwrot i usunięcie danych

1. Umowa obowiązuje od chwili jej zaakceptowania w panelu przez właściciela konta do usunięcia rejestru pracowników albo konta Administratora.
2. Każda ze stron może wypowiedzieć umowę w każdej chwili e-mailem. Wypowiedzenie przez Administratora oznacza zakończenie korzystania z rejestru.
3. Przed zakończeniem Administrator może pobrać swoje dane (eksport CSV w panelu).
4. Procesor usuwa dane pracowników z rejestru w ciągu 30 dni od zakończenia umowy, a z kopii zapasowych w terminie ich rotacji, obecnie do 7 dni, o ile przepisy nie wymagają dalszego przechowywania. Na żądanie Procesor potwierdza usunięcie e-mailem.
5. Usunięcie pracownika lub szkolenia w panelu przez Administratora usuwa wpis z rejestru.

## § 10. Odpowiedzialność i postanowienia końcowe

1. Wobec osób, których dane dotyczą, strony odpowiadają zgodnie z art. 82 RODO, w tym solidarnie w przypadkach z art. 82 ust. 4. W stosunku do siebie każda ponosi odpowiedzialność w zakresie, w jakim przyczyniła się do szkody (art. 82 ust. 5), a odpowiedzialność Procesora wobec Administratora z tytułu umowy podlega przepisom Kodeksu cywilnego.
2. Administrator odpowiada za treść wprowadzanych danych, ich aktualność i za zgodność z prawem powierzenia ich Procesorowi. Przypomnienia e-mail są pomocą organizacyjną i nie zwalniają Administratora z obowiązku pilnowania terminów.
3. W sprawach nieuregulowanych stosuje się RODO i prawo polskie. Strony najpierw dążą do polubownego rozwiązania sporu, także przez mediację. Sądem właściwym jest sąd właściwy dla siedziby Procesora.
4. Umowa zawierana jest elektronicznie: Administrator, reprezentowany przez właściciela konta, zaznacza w panelu oświadczenie o akceptacji i podaje imię i nazwisko. Panel zapisuje datę, godzinę, wersję umowy i dane osoby akceptującej. Procesor może zmienić umowę tylko za nową akceptacją Administratora, a bez niej rejestr pozostaje zablokowany.
5. Jeśli działalność Procesora przejmie spółka z o.o., przejmuje ona prawa i obowiązki Procesora po poinformowaniu Administratora i ponownej akceptacji umowy w panelu.
