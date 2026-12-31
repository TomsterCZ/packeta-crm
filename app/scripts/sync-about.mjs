// Zkopíruje stávající web (kořen repozitáře) do aplikace jako poslední položku menu „O aplikaci“.
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
const root = new URL('../../', import.meta.url), out = new URL('../public/o-aplikaci/', import.meta.url);
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
const html = readFileSync(new URL('index.html', root), 'utf8');
const pdfs = readdirSync(root).filter((f) => f.endsWith('.pdf') && (html.includes(f) || html.includes(encodeURI(f))));
for (const f of ['index.html', ...pdfs]) cpSync(new URL(encodeURIComponent(f), root), new URL(encodeURIComponent(f), out));
// Bez hesla se místo stránky ukáže vstupní obrazovka aplikace.
writeFileSync(new URL('index.html', out), html.replace('<head>', () => "<head>\n<script>if (!document.cookie.includes('crm-vstup=')) { document.documentElement.hidden = true; top.location.replace('/'); }</script>"));
console.log(`O aplikaci: index.html a ${pdfs.length} PDF`);
