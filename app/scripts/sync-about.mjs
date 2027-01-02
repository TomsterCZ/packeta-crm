// Zkopíruje stávající web (kořen repozitáře) do aplikace jako poslední položku menu „O aplikaci“.
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
const root = new URL('../../', import.meta.url), out = new URL('../public/o-aplikaci/', import.meta.url);
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
const html = readFileSync(new URL('index.html', root), 'utf8');
const pdfs = readdirSync(root).filter((f) => f.endsWith('.pdf') && (html.includes(f) || html.includes(encodeURI(f))));
for (const f of ['index.html', ...pdfs]) cpSync(new URL(encodeURIComponent(f), root), new URL(encodeURIComponent(f), out));
// Pod původní obsah přijde backlog. Je součástí aplikace, proto v kořenové stránce není.
const END = '</div></main>', backlog = `<section id="backlog"><header><h2>Backlog</h2><button type="button" class="btn add">+ Přidat</button></header><p class="err" role="alert" hidden></p><div class="tiles"></div></section>\n`;
if (html.split(END).length !== 2) throw new Error('Na stránce O aplikaci není místo pro backlog.');
const page = html.replace(END, () => backlog + END).replace('</head>', () => '<link rel="stylesheet" href="/backlog.css">\n<script type="module" src="/js/backlog.js"></script>\n</head>');
// Bez hesla se místo stránky ukáže vstupní obrazovka aplikace.
writeFileSync(new URL('index.html', out), page.replace('<head>', () => "<head>\n<script>if (!document.cookie.includes('crm-vstup=')) { document.documentElement.hidden = true; top.location.replace('/'); }</script>"));
console.log(`O aplikaci: index.html a ${pdfs.length} PDF`);
