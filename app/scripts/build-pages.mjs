// Složí web pro GitHub Pages do app/.site: aplikace v kořeni, původní stránka v /o-aplikaci/.
import { cpSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
const pub = new URL('../public/', import.meta.url), site = new URL('../.site/', import.meta.url), about = new URL('o-aplikaci/', pub);
rmSync(site, { recursive: true, force: true }); cpSync(pub, site, { recursive: true });
// PDF zůstávají i na původních adresách, aby fungovaly dříve sdílené odkazy.
for (const f of readdirSync(about).filter((x) => x.endsWith('.pdf'))) cpSync(new URL(encodeURIComponent(f), about), new URL(encodeURIComponent(f), site));
// Adresy skriptů a stylu nesou verzi, aby prohlížeč po vydání nemíchal staré soubory z mezipaměti s novými.
const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')), edit = (f, fn) => { const u = new URL(f, site); writeFileSync(u, fn(readFileSync(u, 'utf8'))); };
for (const f of ['index.html', 'o-aplikaci/index.html']) edit(f, (t) => t.replace(/(href="\/[\w-]+\.css|src="\/js\/[\w-]+\.js)"/g, `$1?v=${version}"`));
for (const f of readdirSync(new URL('js/', site)).filter((x) => x.endsWith('.js'))) edit('js/' + f, (t) => t.replace(/((?:from|import) '\.\/[\w-]+\.js)'/g, `$1?v=${version}'`));
console.log('Web je připravený v app/.site');
