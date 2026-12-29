// Smyšlená skladba zásilek, ceny a náklady pro zákazníky, kteří je ještě nemají. Spuštění: node scripts/demo-mix.mjs > soubor.sql
const KINDS = [['Výdejní místo / box', [55, 35, 20], 62, 47], ['Na adresu', [30, 45, 50], 94, 79], ['Zahraničí', [5, 12, 25], 189, 158], ['Vratky', [10, 8, 5], 49, 56]];
export const demoMix = (day) => KINDS.map(([kind, share, price, cost]) => `INSERT OR IGNORE INTO mix (id, company_id, kind, share, price, cost, created_by, created_at, updated_by, updated_at)
SELECT lower(hex(randomblob(8))), id, '${kind}', CASE rowid % 3 WHEN 0 THEN ${share[0]} WHEN 1 THEN ${share[1]} ELSE ${share[2]} END, ${price} + rowid % 7, ${cost} + rowid % 4, owner_id, '${day}T08:00:00.000Z', owner_id, '${day}T08:00:00.000Z' FROM companies WHERE status = 'zakaznik' AND ico LIKE '990%';`);
if (import.meta.url === `file://${encodeURI(process.argv[1])}`) console.log(demoMix(new Date().toISOString().slice(0, 10)).join('\n'));
