// Ukázkové košíky: skuteční dopravci a služby na českém trhu, smyšlené ceny, pořadí a zastoupení.
// Samostatné spuštění přepíše jen nabídky ukázkových kontrol: node scripts/demo-checkout.mjs 1,2,5 > soubor.sql (čísla e-shopů zákazníků)
const BOX = 'Výdejní místo / box', HOME = 'Na adresu', OUR = 'Zásilkovna';
const PICKUP = [['Balíkovna', BOX, 45, 65, 0.9], ['PPL', BOX, 49, 69, 0.7], ['AlzaBox', 'Box', 49, 69, 0.5], ['DPD', BOX, 55, 75, 0.35], ['GLS', BOX, 55, 75, 0.25]];
const ADDRESS = [['PPL', HOME, 85, 119, 0.8], ['Balíkovna', HOME, 75, 95, 0.55], ['DPD', HOME, 89, 125, 0.55], ['GLS', HOME, 89, 119, 0.4], ['Česká pošta', 'Balík Do ruky', 99, 139, 0.35]];
export const RIVALS = ['Balíkovna', 'PPL', 'DPD', 'GLS', 'Česká pošta', 'AlzaBox'];

/** Dvě kontroly jednoho e-shopu (starší a novější). U zákazníka je Zásilkovna vždy, jinde výjimečně. */
export function demoChecks(n, customer) {
  let s = n * 7919 + 17; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 5; i++) rnd();
  const price = (a, b) => { const v = a + Math.floor(rnd() * (b - a + 1)); return v - (v % 10) + (v % 10 < 5 ? 5 : 9); };
  const some = (all, min) => { const rest = all.map((o) => [o, rnd()]).sort((a, b) => a[1] - b[1]).map(([o]) => o), on = rest.filter((o) => rnd() < o[4]); return (on.length < min ? rest.slice(0, min) : on).map(([c, m, a, b]) => ({ carrier: c, method: m, price: price(a, b), ours: 0 })); };
  const pickup = some(PICKUP, 1).slice(0, 3), address = some(ADDRESS, 1).slice(0, 3), we = customer || rnd() < 0.2;
  if (we) pickup.splice(rnd() < 0.55 ? 0 : 1, 0, { carrier: OUR, method: BOX, price: price(49, 75), ours: 1 });
  if (we && rnd() < 0.6) address.splice(rnd() < 0.5 ? 0 : 1, 0, { carrier: OUR, method: HOME, price: price(79, 109), ours: 1 });
  let first = rnd() < 0.7 ? [...pickup, ...address] : [...address, ...pickup];
  if (rnd() < 0.35) first = [{ carrier: 'Osobní odběr', method: 'Prodejna', price: 0, ours: 0 }, ...first];
  if (we && rnd() < 0.3) first.find((o) => o.ours).price = 0;
  first = first.map((o) => ({ ...o, logo: o.carrier !== 'Osobní odběr' && rnd() < 0.8 ? 1 : 0 }));
  const later = first.map((o) => (o.price && rnd() < 0.3 ? { ...o, price: o.price + (rnd() < 0.5 ? -10 : 10) } : o)), i = later.findIndex((o) => o.ours);
  if (i > 0 && rnd() < 0.5) [later[i - 1], later[i]] = [later[i], later[i - 1]]; else if (rnd() < 0.3 && later.length > 3) later.splice(later.findLastIndex((o) => !o.ours), 1);
  return [first, later].map((list) => list.map((o, p) => ({ position: p + 1, ...o, presentation: p === 0 && rnd() < 0.5 ? 'Předvybraná možnost' : o.ours && rnd() < 0.2 ? 'Sobotní doručení' : null })));
}

if (import.meta.url === `file://${encodeURI(process.argv[1])}`) {
  const customers = new Set((process.argv[2] ?? '').split(',').map(Number)), id = (k, n) => k + String(n).padStart(4, '0'), q = (v) => (v == null ? 'NULL' : typeof v === 'number' ? v : `'${v}'`);
  for (let n = 1; n <= 24; n++) demoChecks(n, customers.has(n)).forEach((offers, k) => {
    const o = id('o', 2 * n - 1 + k);
    console.log(`DELETE FROM offers WHERE observation_id='${o}' AND EXISTS (SELECT 1 FROM observations WHERE id='${o}' AND eshop_id='${id('e', n)}');`);
    console.log(`INSERT INTO offers (observation_id, position, carrier, method, price, ours, logo, presentation) VALUES ${offers.map((f) => `('${o}',${[f.position, f.carrier, f.method, f.price, f.ours, f.logo, f.presentation].map(q)})`).join(',')};`);
  });
  console.log("UPDATE carriers SET carrier=CASE carrier WHEN 'RychloBox' THEN 'Balíkovna' WHEN 'Modrý kurýr' THEN 'PPL' WHEN 'Poštovní balík' THEN 'Česká pošta' WHEN 'Expres Doma' THEN 'DPD' ELSE carrier END WHERE company_id IN (SELECT id FROM companies WHERE ico LIKE '990%');");
}
