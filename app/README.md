# nice2meet.you – aplikace B2B CRM

CRM pro obchodní zástupce logistické společnosti. Závazné zadání je `../spec.md` (výchozí produktová specifikace). Dvě AI specifikace v kořeni repozitáře jsou jen zdroj nápadů.

> **Aplikace je za jedním společným heslem.** Hlídá ho server (`src/gate.js`), bez hesla nevydá data ani soubory. Vlastní přihlášení uživatelů zatím není: kdo zná heslo, může se přepínačem „Pracujete jako“ přepnout na kohokoli. Repozitář včetně stránky „O aplikaci“ a jejích PDF je veřejný.

## Z čeho se skládá

| Část | Kde | Poznámka |
|---|---|---|
| Server | `src/` | Cloudflare Worker, bez knihoven |
| Popis údajů | `src/schema.js` | Pole, číselníky a povinnost; používá ho server i formuláře |
| Databáze | `migrations/` | Cloudflare D1 `nice2meet-crm`, změny jen novým číslovaným souborem |
| Rozhraní | `public/` | Čisté HTML, CSS a JavaScript, nic se nesestavuje |
| O aplikaci | `scripts/sync-about.mjs` | Při nasazení zkopíruje stávající web z kořene repozitáře |
| Testy | `test/` | Spouštějí skutečný lokální server s čistou databází |

Další dokumentace: [datový model](docs/DATOVY-MODEL.md), [rozhodnutí a pokrytí zadání](docs/ROZHODNUTI.md), [historie verzí](CHANGELOG.md).

## Spuštění na počítači

Potřebujete Node.js 22 nebo novější.

```
cd app
npm install
npm run db:local     # vytvoří místní databázi
npm run seed:local   # naplní ji smyšlenými daty
npm run dev          # http://localhost:8799, heslo „zkouska“
npm test
```

## Heslo

Heslo je v tajné proměnné `SITE_PASSWORD`. Změna ho hned nastaví a všechny odhlásí:

```
npx wrangler secret put SITE_PASSWORD
```

`GATE_KEY` je náhodný klíč pro podpisy, `DEFAULT_USER` id uživatele, jako který se po zadání hesla začíná.

## Nasazení

Jednou se přihlaste příkazem `npx wrangler login`. Potom:

```
npm test
npm run db:remote    # jen když přibyla migrace
npm run deploy
```

`npm run seed:remote` **smaže všechna data** v ostré databázi a nahradí je smyšlenými.

## Web nice2meet.you

Web skládá GitHub Pages z větve `main` (`.github/workflows/pages.yml`): rozhraní z `app/public` a stávající stránka z kořene repozitáře jako `/o-aplikaci/`. Každá změna ve větvi `main` se na webu projeví sama, obvykle do minuty. Kdyby se zveřejnění nespustilo, v GitHubu otevřete Actions → Web nice2meet.you → Run workflow. Data poskytuje Cloudflare Worker, který se nasazuje zvlášť příkazem `npm run deploy`; mění-li se server i rozhraní, nasaďte nejdřív server. Stejná aplikace běží i na https://nice2meet-crm.antidote2.workers.dev.

Návrat k původnímu webu bez aplikace: v GitHubu Settings → Pages → Source zvolte „Deploy from a branch“, `main`, `/ (root)`.

## Návrat ke starší verzi

- **Aplikace:** `npx wrangler rollback` vrátí předchozí nasazení. Konkrétní verzi nasadíte po `git checkout <značka>` příkazem `npm run deploy`.
- **Databáze:** `npx wrangler d1 time-travel info nice2meet-crm` ukáže stav a `npx wrangler d1 time-travel restore nice2meet-crm --timestamp=<čas>` obnoví data k danému okamžiku. Obnova přepíše všechno, co vzniklo později.
- **Záznamy:** původní hodnoty jsou v aplikaci na kartě firmy v části Změny.
