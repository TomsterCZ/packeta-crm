# Datový model

Přesná podoba je v `migrations/`, názvy polí v češtině v `src/schema.js`.

| Tabulka | Význam | Zadání |
|---|---|---|
| `users`, `covers` | Lidé, role, nadřízený; dočasný zástup | III.1, IV.10 |
| `companies` | Firma, jedinečné IČO, stav, nejvýš jeden odpovědný obchodník (prázdné = nepřiřazeno) | III.1, III.2 |
| `contacts`, `contact_channels` | Kontaktní osoby, libovolný počet spojení | III.3 |
| `sites`, `pickups` | Sklady a pobočky, svozy ke konkrétnímu místu | III.2 |
| `companies.ours_month` | Obecný počet našich zásilek za měsíc; určuje segment. Do `monthly` nic nezapisuje, cíl nebo fakt posledního měsíce ho přepíše | rozhodnutí 7 |
| `monthly` | Cíl a skutečnost v zásilkách za měsíc, `actual_date` = ke kterému dni skutečnost platí | rozhodnutí 7 |
| `pricelist` | Jediný ceník: cena při 100 % a náklad podle hmotnosti, cena svozu a kapacita dodávky, skříňové dodávky a nákladního auta (`pickup`, `middle`, `truck`) a poplatek výdejnímu místu (`point`). Jen CSO | rozhodnutí 13 |
| `companies.share_*` | Podíl zásilek firmy podle hmotnosti v procentech | rozhodnutí 13 |
| `yearly` | Obrat, zásilky celkem (sdělené / odhad), naše zásilky a průměry za rok | III.2, IV.5 |
| `carriers` | Konkurenční dopravci u firmy | IV.3 |
| `agreements` | Dohoda o pravidelných schůzkách; vytváří termíny na 180 dní dopředu | III.4, IV.2 |
| `activities`, `points` | Naplánovaná i proběhlá jednání, včetně kontaktů s podporou; hlavní body | III.4, IV.1, IV.4 |
| `prep` | Příprava na jednání: text v šesti oddílech, ukládá se při psaní | přání uživatele |
| `quality` | Kvalita služby za měsíc: doručení, čekání na svoz, nevyzvednuté a poškozené zásilky, reklamace. Plnit ji bude BI; výpočty a doporučení jsou v `public/js/quality.js` | přání uživatele |
| `tasks` | Úkol s řešitelem a termínem, vazba na jednání a jeho bod | II.8, IV.9 |
| `backlog` | Tasky na stránce O aplikaci: název, popis, barva, pořadí | přání uživatele |
| `notes`, `files`, `file_chunks` | Poznámky, soubory do 8 MB | III.5, IV.6 |
| `documents` | Smlouvy, přílohy, ceníky, akce s obdobím platnosti | III.6, IV.7 |
| `eshops`, `observations`, `offers` | E-shop, kontrola košíku v zemi a čase, pořadí nabídek | III.7, VI.4–5 |
| `handovers`, `audit`, `notifications` | Předání, historie změn, upozornění | III.8, IV.9–11 |

## Výpočty

- **Obchodní příležitost** je firma v jiném stavu než Zákazník. Samostatný záznam obchodu neexistuje.
- **Poslední kontakt** je poslední proběhlé jednání, při kterém se spojení podařilo.
- **Zásilky/m celkem** (`companies.size_month`) je počet zásilek, které firma měsíčně odešle všemi dopravci.
- **Plnění MTD** (`public/js/perf.js`) = skutečnost / (cíl × den v měsíci, ke kterému skutečnost platí / počet dní měsíce). Počítají se kalendářní dny. Není-li cíl na měsíc zadaný, platí poslední dřívější. Souhrn je součet skutečností proti součtu cílů k datu, jen u firem s oběma údaji.
- **Podíl** = naše zásilky / zásilky celkem za stejný rok. Neznámý celek znamená neurčený podíl; je-li naše číslo vyšší než celek, ukáže se rozpor. Souhrn počítá jen s firmami, u kterých známe obě čísla.
- **Změna v košíku** se hledá proti předchozí kontrole stejného e-shopu a země.
- Časy vzniku a úprav jsou v UTC, časy jednání a termíny v pražském čase.
