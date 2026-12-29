// Diktování do textového pole. Přepis dělá rozpoznávání řeči v prohlížeči (Chrome, Edge, Safari); zvuk se v aplikaci neukládá.
import { $, toast } from './ui.js';
const ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
const ERR = { 'not-allowed': 'Prohlížeč nemá povolený mikrofon. Povolte ho u adresy stránky a zkuste to znovu.', 'service-not-allowed': 'Rozpoznávání řeči je v tomto prohlížeči vypnuté.', 'audio-capture': 'Mikrofon nebyl nalezen.', network: 'Rozpoznávání řeči se nepodařilo spojit. Zkontrolujte připojení.', 'language-not-supported': 'Prohlížeč neumí přepis češtiny.' };
const join = (a, b) => (!a || !b || /\s$/.test(a) ? a + b : a + ' ' + b);

/** Přidá pod textové pole tlačítko mikrofonu. Text se vkládá za to, co už v poli je. */
export function addVoice(area, dialog) {
  const Rec = globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition, row = document.createElement('div'); row.className = 'voice wide';
  row.innerHTML = `<button type="button" class="btn small mic" aria-pressed="false">${ICON}<span>Nadiktovat</span></button><span class="small muted" role="status"></span>`;
  area.closest('.field').after(row); const b = $('button', row), info = $('[role=status]', row);
  if (!Rec) { b.disabled = true; info.textContent = 'Tento prohlížeč diktování neumí. Použijte Chrome, Edge nebo Safari.'; return; }
  let rec = null, base = '', on = false, writing = false;
  const show = () => { b.setAttribute('aria-pressed', on); $('span', b).textContent = on ? 'Ukončit diktování' : 'Nadiktovat'; info.textContent = on ? 'Poslouchám, mluvte česky…' : ''; };
  const stop = () => { on = false; const r = rec; rec = null; try { r?.stop(); } catch { /* už skončilo */ } show(); };
  const start = () => {
    const r = new Rec(); rec = r; r.lang = 'cs-CZ'; r.continuous = true; r.interimResults = true; base = area.value; let from = 0, seen = 0;
    r.onresult = (e) => {
      seen = e.results.length; let done = '', now = '';
      for (let i = from; i < e.results.length; i++) { const t = e.results[i][0].transcript.trim(); if (e.results[i].isFinal) done = join(done, t); else now = join(now, t); }
      writing = true; area.value = join(join(base, done), now); area.dispatchEvent(new Event('input', { bubbles: true })); writing = false; area.scrollTop = area.scrollHeight;
    };
    // Ruční oprava během diktování: další řeč se připojí až za opravený text.
    r.rebase = () => { base = area.value; from = seen; };
    r.onerror = (e) => { if (e.error === 'no-speech' || e.error === 'aborted') return; if (rec === r) stop(); toast(ERR[e.error] ?? 'Diktování se nepodařilo.'); };
    r.onend = () => { if (on && rec === r) start(); }; // prohlížeč po odmlce sám skončí
    try { r.start(); } catch { stop(); toast('Diktování se nepodařilo spustit.'); }
  };
  area.addEventListener('input', () => { if (!writing) rec?.rebase(); });
  b.addEventListener('click', () => { if (on) return stop(); on = true; show(); start(); area.focus(); });
  dialog.addEventListener('submit', stop, true); dialog.addEventListener('close', stop);
}
