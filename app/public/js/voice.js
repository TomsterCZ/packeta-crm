// Diktování do každého většího textového pole. Prohlížeč při řeči ukazuje průběžný text,
// konečný přepis udělá přesnější model na serveru. Zvuk se nikam neukládá.
import { $, S, api, toast } from './ui.js';
export const hint = { words: () => '' }; // jména firem a lidí, která mají v přepisu sedět
const ERR = { NotAllowedError: 'Prohlížeč nemá povolený mikrofon. Povolte ho u adresy stránky a zkuste to znovu.', NotFoundError: 'Mikrofon nebyl nalezen.' }, MAX = 300;
const join = (a, b) => (!a || !b || /\s$/.test(a) ? a + b : a + ' ' + b), mark = (b, state, text) => { b.dataset.on = state; b.title = text; b.setAttribute('aria-label', text); $('i', b).textContent = state === 'rec' ? '0:00' : state === 'busy' ? 'Přepisuji…' : ''; };
let now = null;

/** Průběžný náhled řeči v prohlížeči; když ho prohlížeč neumí, text se objeví až na konci. */
function preview(run) {
  const Rec = globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition; if (!Rec || !matchMedia('(pointer: fine)').matches) return null;
  let r, text = ''; const go = () => { r = new Rec(); r.lang = 'cs-CZ'; r.continuous = r.interimResults = true; const before = text;
    r.onresult = (e) => { text = join(before, [...e.results].map((x) => x[0].transcript.trim()).join(' ')); if (now === run && !run.edited) run.put(text); };
    r.onend = () => { if (now === run && run.live) go(); }; r.onerror = (e) => { if (!['no-speech', 'aborted'].includes(e.error)) run.live = false; }; try { r.start(); } catch { run.live = false; } };
  run.live = true; go(); return () => { run.live = false; try { r.stop(); } catch { /* už skončilo */ } };
}
const base64 = (blob) => new Promise((done, fail) => { const f = new FileReader(); f.onload = () => done(f.result.split(',')[1]); f.onerror = () => fail(new Error('Nahrávku se nepodařilo přečíst.')); f.readAsDataURL(blob); });

async function start(b, area) {
  if (now) await stop(); let stream; mark(b, 'busy', 'Zapínám mikrofon');
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, noiseSuppression: true, echoCancellation: true, autoGainControl: true } }); } catch (e) { mark(b, '', 'Nadiktovat'); return toast(ERR[e.name] ?? 'Mikrofon se nepodařilo zapnout.'); }
  const base = area.value, parts = [], rec = new MediaRecorder(stream, { audioBitsPerSecond: 32000 }), run = { b, area, rec, stream, edited: false, put(text) { run.writing = true; area.value = join(base, text); area.dispatchEvent(new Event('input', { bubbles: true })); run.writing = false; area.scrollTop = area.scrollHeight; } };
  run.edit = () => { if (!run.writing) run.edited = true; }; area.addEventListener('input', run.edit);
  run.sound = new Promise((done) => { rec.ondataavailable = (e) => e.data.size && parts.push(e.data); rec.onstop = () => done(new Blob(parts, { type: rec.mimeType })); });
  now = run; rec.start(1000); run.quiet = preview(run); mark(b, 'rec', 'Ukončit diktování'); area.focus({ preventScroll: true });
  const t0 = Date.now(); run.clock = setInterval(() => { const n = Math.floor((Date.now() - t0) / 1000); $('i', b).textContent = `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; if (n >= MAX) stop(); if (!area.isConnected) cancel(); }, 500);
}
function end(run) { now = null; clearInterval(run.clock); run.quiet?.(); if (run.rec.state !== 'inactive') run.rec.stop(); run.stream.getTracks().forEach((t) => t.stop()); }
export function cancel() { if (now) { const run = now; end(run); mark(run.b, '', 'Nadiktovat'); run.area.removeEventListener('input', run.edit); } }
/** Ukončí nahrávání a počká na konečný přepis. */
export async function stop() {
  const run = now; if (!run) return; end(run); mark(run.b, 'busy', 'Přepisuji'); run.area.readOnly = true;
  try { const { text } = await api('voice', { body: { audio: await base64(await run.sound), hint: hint.words().slice(0, 400), firms: !!run.area.closest('#assist') } });
    if (text && !run.edited) run.put(text); else if (!text && !run.edited && !run.area.value) toast('V nahrávce není slyšet řeč.');
  } catch (e) { toast(run.area.value ? 'Přesný přepis se nepodařil, zůstal text z prohlížeče.' : e.message); }
  finally { run.area.removeEventListener('input', run.edit); run.area.readOnly = false; mark(run.b, '', 'Nadiktovat'); }
  if (run.area.closest('[data-live]') && run.area.value !== run.area.defaultValue) run.area.dispatchEvent(new Event('change', { bubbles: true })); else run.area.focus({ preventScroll: true });
}
document.addEventListener('mousedown', (e) => { if (e.target.closest('[data-mic]')) e.preventDefault(); }); // pole neztratí kurzor
document.addEventListener('click', (e) => { const b = e.target.closest('[data-mic]'); if (!b) return; e.preventDefault(); if (b.dataset.on === 'busy') return; if (now?.b === b) stop(); else start(b, $('textarea', b.closest('.field'))); });
// Uložení během diktování nejdřív počká na přepis.
document.addEventListener('submit', (e) => { if (!now || !e.target.contains(now.area)) return; e.preventDefault(); e.stopImmediatePropagation(); const by = e.submitter; stop().then(() => e.target.requestSubmit(by)); }, true);
document.addEventListener('close', (e) => { if (now && e.target.contains?.(now.area)) cancel(); }, true);
