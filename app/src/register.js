// Údaje o firmě podle IČO ze státního systému ARES: základní údaje a zápis ve veřejném (obchodním) rejstříku.
// or.justice.cz nemá rozhraní pro aplikace, stejné zápisy ale ARES poskytuje živě.
const BASE = 'https://ares.gov.cz/ekonomicke-subjekty-v-be/rest/';
const FORMS = { 101: 'Živnostník', 105: 'Živnostník', 107: 'Živnostník', 111: 'Veřejná obchodní společnost', 112: 'Společnost s ručením omezeným', 113: 'Komanditní společnost', 117: 'Nadace', 118: 'Nadační fond', 121: 'Akciová společnost', 141: 'Obecně prospěšná společnost', 161: 'Ústav', 205: 'Družstvo', 301: 'Státní podnik', 331: 'Příspěvková organizace', 421: 'Odštěpný závod zahraniční osoby', 706: 'Spolek', 801: 'Obec' };
const COURTS = { MSPH: 'Městský soud v Praze', KSBR: 'Krajský soud v Brně', KSOS: 'Krajský soud v Ostravě', KSPL: 'Krajský soud v Plzni', KSCB: 'Krajský soud v Českých Budějovicích', KSUL: 'Krajský soud v Ústí nad Labem', KSHK: 'Krajský soud v Hradci Králové' };
const active = (list) => (list ?? []).filter((x) => !x.datumVymazu);
const title = (s) => (s && s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (c) => c.toUpperCase()) : s);

async function load(path) {
  const r = await fetch(BASE + path, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(6000) });
  if (r.status === 404 || r.status === 400) return null;
  if (!r.ok) throw new Error(`ARES ${r.status}`);
  return r.json();
}
/** Zápis ve veřejném rejstříku: spisová značka, kapitál a současní zástupci (bez dat narození a adres). */
export function publicRecord(d) {
  const z = d?.zaznamy?.find((x) => x.primarniZaznam) ?? d?.zaznamy?.[0]; if (!z) return { people: [] };
  const mark = active(z.spisovaZnacka).at(-1), capital = parseInt(active(z.zakladniKapital).find((k) => k.vklad?.typObnos === 'KORUNY')?.vklad.hodnota, 10);
  const people = active(z.statutarniOrgany).flatMap((o) => active(o.clenoveOrganu).filter((c) => c.fyzickaOsoba?.prijmeni && !c.clenstvi?.clenstvi?.zanikClenstvi).map((c) => ({ name: [c.fyzickaOsoba.titulPredJmenem, title(c.fyzickaOsoba.jmeno), title(c.fyzickaOsoba.prijmeni)].filter(Boolean).join(' '), position: c.clenstvi?.funkce?.nazev || c.nazevAngazma || o.nazevOrganu || 'Zástupce' })));
  return { file_number: mark ? `${mark.oddil} ${mark.vlozka}, ${COURTS[mark.soud] ?? mark.soud}` : null, capital: Number.isFinite(capital) ? capital : null, people: [...new Map(people.map((p) => [p.name, p])).values()].slice(0, 20) };
}
export async function register(ico) {
  try {
    const [base, record] = await Promise.all([load('ekonomicke-subjekty/' + ico), load('ekonomicke-subjekty-vr/' + ico).catch(() => undefined)]);
    if (!base) return { found: false };
    const s = base.seznamRegistraci ?? {};
    return { found: true, partial: record === undefined, name: base.obchodniJmeno ?? null, dic: base.dic ?? null, address: base.sidlo?.textovaAdresa ?? null, region: base.sidlo?.nazevKraje ?? null,
      legal_form: FORMS[base.pravniForma] ?? null, founded: base.datumVzniku?.slice(0, 10) ?? null, ended: base.datumZaniku?.slice(0, 10) ?? null, insolvency: s.stavZdrojeIr === 'AKTIVNI', ...publicRecord(record) };
  } catch (e) { console.warn('ARES', e?.message); return { found: null }; }
}
