# Rozhodnutí a pokrytí zadání

## Rozhodnutí (29. 12. 2026)

1. Hlavní zadání je výchozí produktová specifikace. AI specifikace jsou jen zdroj nápadů, při rozporu platí hlavní zadání.
2. Aplikace má menu v levém panelu, dosavadní web je poslední položka „O aplikaci“. Jazyk je čeština.
3. Obchodní příležitosti jsou firmy, které neobsluhujeme nebo s nimi nemáme smlouvu, přiřazené obchodníkovi.
4. Celá aplikace je od verze 0.26.0 za jedním společným heslem. Uživatelské účty a přihlášení přijdou potom.
5. Cloudflare Workers a D1. Soubory jsou dočasně v D1, protože úložiště R2 není v účtu zapnuté.
6. Aplikace je na nice2meet.you, aby se dala zkoušet na skutečné adrese. DNS zůstává u Gransy, web dál poskytuje GitHub Pages.
7. Hlavní metrikou jsou zásilky za měsíc (cíl, skutečnost, plnění MTD). Velikost firmy se měří zásilky za měsíc, ne počtem zaměstnanců.
8. Obchodník vidí jen své firmy. Dokud není přihlášení, není to ochrana dat, protože uživatele jde přepnout.
9. Upozornění jsou dočasně vypnutá. Pole „Připomenout dne“ u úkolu je zrušené, sloupec v databázi zůstal prázdný.
10. Karta firmy má záložky Přehled, Objem prodejů, Interakce, Dokumenty, Místa a svozy, E-shopy, Poznámky a Historie. Každá úprava existujícího záznamu se potvrzuje.
11. Pravidelná schůzka nemá konec, ukončí ji až smazání. Opakování se ukládá jako RRULE, aby šlo později propojit s kalendářem.
12. Diktování poznámek používá rozpoznávání řeči v prohlížeči. Zvuk zpracuje výrobce prohlížeče (Google, Microsoft, Apple); s ostrými daty je potřeba rozhodnout, zda to stačí, nebo přejít na vlastní přepis.
13. Ziskovost = ceník CSO × sleva firmy × podíly hmotností × Naše zásilky/m; poplatek výdejnímu místu se odečítá u každé zásilky, cena svozu (nejlevnější složení dodávek, skříňových dodávek a nákladních aut podle jejich kapacity v jednokilových zásilkách; zásilka zabere tolik míst, kolik je horní hranice její hmotnosti v kg) se dělí mezi zásilky firmy na jeden svoz podle zabraného místa (počet svozů z rozvrhu `pickups`, každý pracovní den = 21 za měsíc). Náklady server vydá jen CSO. Dokud není přihlášení, může se na CSO přepnout každý, kdo zná heslo.
14. Údaje podle IČO jdou ze státního systému ARES, který obsahuje i zápisy obchodního rejstříku. or.justice.cz rozhraní nemá, aplikace na něj jen odkazuje.

## Převzato z AI specifikací

Pořadí v Můj den, pravidlo posledního kontaktu, druhy závazků (slíbili jsme / čekáme), doplnění z ARES, náhled před předáním, zástup, bývalý kontakt, zákaz oslovování.

## Pokrytí výchozí specifikace

| Bod | Stav ve verzi 0.1 |
|---|---|
| II.1–II.9, III.1–III.8, IV.1, IV.2, IV.4–IV.7, IV.11 | Hotovo; nahrávky jen do 8 MB |
| IV.3, VI.4–VI.6 Košíky | Částečně: ruční zápis a porovnání, chybí automatický sběr |
| IV.9 Upozornění | Dočasně vypnuto (rozhodnutí 9) |
| IV.10 Uživatelé a oprávnění | Částečně: role a nadřízení řídí pohled, práva se zatím nevynucují |
| II.10 Interní systémy, IV.8 E-mail, telefon, WhatsApp, kalendář | Zatím ne |
| VI.2 Mezinárodní skupina, VI.3 Rozložení zásilek | Zatím ne, zadání je odkládá |
| VI.7 Seskupení zpráv | Otevřené; zatím jeden zápis za celou konverzaci |
