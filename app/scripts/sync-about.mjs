// Zkopíruje stávající web (kořen repozitáře) do aplikace jako poslední položku menu „O aplikaci“.
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
const root = new URL('../../', import.meta.url), out = new URL('../public/o-aplikaci/', import.meta.url);
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
const html = readFileSync(new URL('index.html', root), 'utf8');
const pdfs = readdirSync(root).filter((f) => f.endsWith('.pdf') && (html.includes(f) || html.includes(encodeURI(f))));
for (const f of ['index.html', ...pdfs]) cpSync(new URL(encodeURIComponent(f), root), new URL(encodeURIComponent(f), out));
console.log(`O aplikaci: index.html a ${pdfs.length} PDF`);
