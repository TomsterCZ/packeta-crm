// Složí web pro GitHub Pages do app/.site: aplikace v kořeni, původní stránka v /o-aplikaci/.
import { cpSync, readdirSync, rmSync } from 'node:fs';
const pub = new URL('../public/', import.meta.url), site = new URL('../.site/', import.meta.url), about = new URL('o-aplikaci/', pub);
rmSync(site, { recursive: true, force: true }); cpSync(pub, site, { recursive: true });
// PDF zůstávají i na původních adresách, aby fungovaly dříve sdílené odkazy.
for (const f of readdirSync(about).filter((x) => x.endsWith('.pdf'))) cpSync(new URL(encodeURIComponent(f), about), new URL(encodeURIComponent(f), site));
console.log('Web je připravený v app/.site');
