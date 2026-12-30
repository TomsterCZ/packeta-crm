// Které firmy ve větě zazněly: i ve skloňovaném tvaru, s překlepem, špatně přepsané z hlasu, podle e-shopu, osoby nebo naučené přezdívky.
import { fold } from './lib.js';

// Slova, která firmu neurčí.
const COMMON = new Set('sro as spol vos ks se gmbh kg co ltd limited uab cz sk eu com www czech cr ceska republika praha group odstepny zavod the'.split(' '));
const VAGUE = new Set('firma firme firmu firmy zakaznik zakaznika klient klienta oni on ona ten ta to tam nekdo eshop obchod spolecnost'.split(' '));
// První slovo názvu stačí, když samo něco znamená: „Albatros“ ano, „knihy“ ne.
const PLAIN = new Set('knihy dobre mobil lekarna stavebniny spokojeny svet online nejlevnejsi super kytary rock doktor levne prvni'.split(' '));
const words = (s) => fold(s).replace(/\bdoktor\b/g, 'dr').replace(/&/g, '').replace(/\b([a-z])\.\s?(?=[a-z]\b)/g, '$1').split(/[^a-z0-9]+/).filter(Boolean);
/** Zápis podle výslovnosti, aby se potkalo „futšop“ a „footshop“. */
const sound = (s) => s.replace(/tsch|tch|sch|sh/g, 's').replace(/ch/g, 'h').replace(/e[ij]|a[iy]/g, 'ai').replace(/oo|ou/g, 'u').replace(/ph/g, 'f').replace(/ck|q/g, 'k').replace(/w/g, 'v').replace(/x/g, 'ks').replace(/y/g, 'i').replace(/c(?=[aou])/g, 'k').replace(/(.)\1+/g, '$1');
function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; }
  return row[b.length];
}
const END = /(ovi|ech|ach|emi|ami|em|um|ou|u|e|y|i|a|o)$/;
/** Podobnost 0 až 1; pádová koncovka se odpouští, krátké názvy musí sedět přesně. */
function near(said, name) {
  if (said === name) return 1; if (name.length < 4 || said.length < 3) return 0;
  const cut = said.replace(END, ''), stem = name.replace(END, ''); if (cut.length > 2 && (cut === name || cut === stem)) return 0.95;
  if (name.length < 5 || Math.abs(said.length - name.length) > 4) return 0;
  const [a, b, c, d] = [said, name, cut, stem].map(sound), v = Math.max(1 - distance(a, b) / Math.max(a.length, b.length), c.length > 3 && d.length > 3 ? 1 - distance(c, d) / Math.max(c.length, d.length) : 0);
  return v >= 0.75 ? v * 0.94 : 0;
}
const host = (u) => /^https?:\/\/(?:www\.)?([^/]+?)\.[a-z]+(?:\/|$)/i.exec(u ?? '')?.[1];
/** Krátký název bez právní formy a závorky, tak jak se firmě říká. */
export const shortName = (n) => n.split('(')[0].replace(/,?\s*(spol\.\s*s\s*r\.\s*o\.|s\.\s*r\.\s*o\.|a\.\s*s\.|v\.\s*o\.\s*s\.|k\.\s*s\.)\s*/gi, ' ').trim().replace(/,$/, '');
const keysOf = (c) => {
  if (c.keys) return c.keys; const set = new Set();
  for (const n of [shortName(c.name), /\((.+)\)/.exec(c.name)?.[1], ...(c.shops ?? []).flatMap((s) => [s.name, host(s.url)])]) { const w = words(n ?? '').filter((x) => !COMMON.has(x) && !(x.length === 1)), k = w.join(''); if (k.length > 1) set.add(k); if (w.length > 1 && w[0].length > 4 && !PLAIN.has(w[0])) set.add(w[0]); if (w.length > 2) set.add(w[0] + w[1]); }
  Object.defineProperty(c, 'keys', { value: [...set] }); return c.keys;
};
/** Firmy seřazené podle toho, jak jistě ve větě zazněly: [{ c, score, why }]. */
export function mentioned(firms, text) {
  const w = words(text), grams = new Set(), whole = fold(text).replace(/\s/g, ''), out = [];
  for (let i = 0; i < w.length; i++) for (let n = 1; n <= 3 && i + n <= w.length; n++) grams.add(w.slice(i, i + n).join(''));
  const list = [...grams];
  for (const c of firms) {
    let score = 0, why = null;
    if (c.ico && whole.includes(String(c.ico).toLowerCase())) score = 1.2;
    if ((c.aliases ?? []).some((a) => grams.has(a))) score = 1.2;
    if (score < 1) for (const k of keysOf(c)) for (const g of list) score = Math.max(score, near(g, k));
    // Osoba firmu napoví jen příjmením a slaběji než název.
    if (score < 0.75) for (const p of c.people ?? []) { const last = words(p).at(-1); if (last?.length > 3 && w.some((x) => x === last || (near(x, last) >= 0.95) || (last.endsWith('ova') && x.startsWith(last.slice(0, -1)) && x.length <= last.length + 1))) { score = 0.7; why = p; } }
    if (score) out.push({ c, score, why });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 12);
}
/** Jediná jasná firma pro název, jak ho uživatel řekl, jinak null. */
export function resolve(firms, said) {
  const [a, b] = mentioned(firms, said ?? ''); return a && a.score >= 0.75 && !(b && a.score - b.score < 0.04) ? a : null;
}
/** Tvar, ve kterém se přezdívka ukládá; obecná slova se neučí. */
export function aliasKey(said) {
  const w = words(said).filter((x) => !COMMON.has(x)), k = w.join(''); return w.length && w.length <= 3 && k.length > 2 && k.length <= 40 && !/^\d+$/.test(k) && !w.every((x) => VAGUE.has(x)) ? k : null;
}
