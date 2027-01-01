// Zásilky/m - cíl, fakt a Plnění MTD. Jediné místo výpočtu: používá ho server (seznam, souhrny) i prohlížeč (Objem prodejů).
export const daysIn = (month) => new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).getUTCDate();
export const monthEnd = (month) => `${month}-${daysIn(month)}`;
/** Cíl platí, dokud nezačne platit jiný: bez vlastního cíle má měsíc poslední dřívější. */
export const targetFor = (rows, month) => rows.filter((r) => r.month <= month && r.target != null).reduce((a, b) => (a && a.month > b.month ? a : b), null)?.target ?? null;
/** Skutečnost k datu proti části cíle, která na uplynulé dny měsíce připadá. forecast = kolik vyjde za celý měsíc stejným tempem. */
export function perf(month, target, actual, asOf) {
  const days = daysIn(month), day = asOf ? Number(asOf.slice(8, 10)) : 0;
  const due = target == null || actual == null || !day ? null : (target * day) / days;
  return { month, target, actual, as_of: actual == null ? null : asOf, due, value: due ? actual / due : null, forecast: actual == null || !day ? null : Math.round((actual * days) / day) };
}
export const monthPerf = (rows, month) => { const row = rows.find((r) => r.month === month) ?? null; return { ...perf(month, targetFor(rows, month), row?.actual ?? null, row?.actual_date), row }; };
export const currentPerf = (rows, day) => monthPerf(rows, day.slice(0, 7));
/** Plnění za minulý celý měsíc. */
export const lastPerf = (rows, day) => monthPerf(rows, new Date(Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 2, 1)).toISOString().slice(0, 7));
export const yearPerf = (rows, year) => Array.from({ length: 12 }, (_, i) => monthPerf(rows, `${year}-${String(i + 1).padStart(2, '0')}`));
/** Odhad našeho podílu: naše zásilky za měsíc proti odhadu všech zásilek firmy. goal = totéž pro platný cíl. */
export function marketShare(rows, day, total, ours) {
  const goal = targetFor(rows, day.slice(0, 7));
  return { ours: ours ?? null, total: total ?? null, value: ours != null && total > 0 ? ours / total : null, goal: goal != null && total > 0 ? goal / total : null };
}
/** Podíl za více firem počítá jen s těmi, u kterých známe obě čísla. */
export function sumShare(list) { const both = list.filter((m) => m.value != null), add = (k) => both.reduce((n, m) => n + m[k], 0); return { value: both.length ? add('ours') / add('total') : null, count: both.length }; }
/** Souhrn za více firem nebo měsíců. Do plnění vstupuje jen to, co má cíl i skutečnost. */
export function sumPerf(list) {
  const add = (rows, k) => rows.reduce((s, p) => s + (p[k] ?? 0), 0), both = list.filter((p) => p.value != null), due = add(both, 'due');
  return { target: add(list, 'target'), actual: add(list, 'actual'), value: due ? add(both, 'actual') / due : null, missing: list.filter((p) => p.target != null && p.actual == null).length };
}
/** Součet měsíce za víc firem: kde bychom dnes měli být, když cíl přibývá rovnoměrně, a kolik vyjde za celý měsíc stejným tempem. */
export function monthTotal(list, day) {
  const s = sumPerf(list), month = day.slice(0, 7), pace = s.target ? Math.round((s.target * Number(day.slice(8, 10))) / daysIn(month)) : null;
  return { ...s, month, pace, forecast: list.reduce((n, p) => n + (p.forecast ?? p.actual ?? 0), 0), with_target: list.filter((p) => p.target > 0).length };
}
/** Obvyklá sleva podle velikosti: přímka proložená slevami proti řádu zásilek. Pod pět firem ji počítat nemá smysl. */
export function usualDiscount(rows) {
  const p = rows.filter((r) => r.ours > 0).map((r) => [Math.log10(r.ours), r.discount]), n = p.length; if (n < 5) return null;
  const mx = p.reduce((s, [x]) => s + x, 0) / n, my = p.reduce((s, [, y]) => s + y, 0) / n, sxx = p.reduce((s, [x]) => s + (x - mx) ** 2, 0); if (sxx < 0.01) return null;
  const k = p.reduce((s, [x, y]) => s + (x - mx) * (y - my), 0) / sxx; return (ours) => Math.max(0, Math.min(100, my + k * (Math.log10(ours) - mx)));
}
/** Hmotnosti v ceníku a podílech firmy: id je zároveň řádek ceníku i sloupec firmy. Třetí údaj: kolik místa v autě zásilka zabere, v jednokilových zásilkách (horní hranice hmotnosti). */
export const BANDS = [['share_1', '0–1 kg', 1], ['share_2', '1–2 kg', 2], ['share_5', '2–5 kg', 5], ['share_10', '5–10 kg', 10], ['share_20', '10–20 kg', 20], ['share_30', '20–30 kg', 30]];
/** Pracovní den v rozvrhu = 21 svozů za měsíc při pěti dnech v týdnu, tedy 4,2 na každý den. schedule: pravidla všech svozů firmy oddělená |; bez rozvrhu každý pracovní den. */
export const PICKUP_DAYS = 21;
export const pickupsPerMonth = (schedule) => (schedule ? schedule.split('|').reduce((n, r) => n + (r.split('BYDAY=')[1]?.split(',').length ?? 0), 0) * (PICKUP_DAYS / 5) : 0) || PICKUP_DAYS;
/** Kolik zásilek připadá na jeden svoz. */
export const perPickup = (month, schedule) => (month > 0 ? month / pickupsPerMonth(schedule) : null);
/** Ziskovost za víc firem: marže je celkový zisk děleno celkové tržby. */
export function sumProfit(list) { const known = list.filter((p) => p.total != null), add = (k) => known.reduce((n, p) => n + p[k], 0), revenue = add('revenue'); return { total: known.length ? add('total') : null, margin: revenue > 0 ? add('total') / revenue : null }; }
