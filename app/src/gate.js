// Společné heslo k celé aplikaci. Heslo i klíč jsou jen v tajných proměnných Cloudflare (SITE_PASSWORD, GATE_KEY), nikdy v kódu.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { HttpError, addDays, today } from './lib.js';

/** Podpis závisí i na hesle, takže změna hesla všechny odhlásí. Náhodný klíč brání heslo z podpisu uhodnout. */
const sign = (env, text) => createHmac('sha256', `${env.GATE_KEY}\n${env.SITE_PASSWORD}`).update(text).digest('hex');
const same = (env, a, b) => timingSafeEqual(Buffer.from(sign(env, String(a)), 'hex'), Buffer.from(sign(env, String(b)), 'hex'));
const ready = (env) => { if (!env.SITE_PASSWORD || !env.GATE_KEY) throw new HttpError(503, 'Heslo k aplikaci není na serveru nastavené.'); };
const nfc = (s) => String(s ?? '').normalize('NFC');

export async function unlock(req, env) {
  ready(env);
  const { success } = await env.GATE_LIMIT.limit({ key: req.headers.get('cf-connecting-ip') ?? 'local' });
  if (!success) throw new HttpError(429, 'Příliš mnoho pokusů. Zkuste to za minutu.');
  const body = await req.json().catch(() => null);
  if (!same(env, nfc(body?.password), nfc(env.SITE_PASSWORD))) throw new HttpError(403, 'Nesprávné heslo.');
  return { key: sign(env, 'vstup') };
}
/** Odkaz na soubor nemůže nést hlavičku. Má proto vlastní klíč, který platí jen na soubory a nejdéle do konce dalšího dne. */
export const fileKey = (env, day = today()) => sign(env, 'soubory ' + day);
export function guard(req, env, file) {
  ready(env);
  if (same(env, req.headers.get('x-vstup'), sign(env, 'vstup'))) return;
  if (file && [today(), addDays(today(), -1)].some((d) => same(env, file, fileKey(env, d)))) return;
  throw new HttpError(401, 'Zadejte heslo.');
}
