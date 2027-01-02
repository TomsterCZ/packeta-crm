import test from 'node:test';
import assert from 'node:assert/strict';
import { compare, edge, waiting, advice } from '../public/js/quality.js';
import { occurrences, parse, rebase, text, monthly } from '../public/js/recurrence.js';
import { perf, targetFor, yearPerf, sumPerf, sumProfit, BANDS } from '../public/js/perf.js';
import { publicRecord } from '../src/register.js';
import { share, compareOffers, fold } from '../src/lib.js';

test('měsíční schůzka 31. dne použije v kratším měsíci poslední den', () => {
  assert.deepEqual(occurrences('FREQ=MONTHLY;INTERVAL=1;BYMONTHDAY=31', '2027-01-31', '2027-04-30'), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
});
test('opakování: dny v týdnu, n-tý a poslední den, denně, ročně', () => {
  const o = (r, a, b) => occurrences('FREQ=' + r, a, b);
  assert.deepEqual(o('WEEKLY;INTERVAL=2;BYDAY=MO', '2027-01-04', '2027-02-01'), ['2027-01-04', '2027-01-18', '2027-02-01']);
  assert.deepEqual(o('WEEKLY;INTERVAL=2;BYDAY=TU,FR', '2027-01-06', '2027-01-22'), ['2027-01-08', '2027-01-19', '2027-01-22'], 'první týden jen od prvního termínu');
  assert.deepEqual(o('MONTHLY;INTERVAL=1;BYDAY=-1TU', '2026-12-29', '2027-03-31'), ['2026-12-29', '2027-01-26', '2027-02-23', '2027-03-30']);
  assert.deepEqual(o('MONTHLY;INTERVAL=3;BYDAY=2WE', '2027-01-13', '2027-07-31'), ['2027-01-13', '2027-04-14', '2027-07-14']);
  assert.deepEqual(o('DAILY;INTERVAL=3', '2027-02-27', '2027-03-06'), ['2027-02-27', '2027-03-02', '2027-03-05']);
  assert.deepEqual(o('YEARLY;INTERVAL=1', '2028-02-29', '2030-12-31'), ['2028-02-29', '2029-02-28', '2030-02-28']);
  assert.equal(o('DAILY;INTERVAL=1', '2016-01-01', '2027-01-01').length, 4019);
});
test('opakování: ověření, popis a posun podle prvního termínu', () => {
  for (const bad of ['', 'tyden', 'FREQ=WEEKLY;INTERVAL=1', 'FREQ=WEEKLY;INTERVAL=0;BYDAY=MO', 'FREQ=WEEKLY;INTERVAL=1;BYDAY=MO,MO', 'FREQ=MONTHLY;INTERVAL=1;BYMONTHDAY=32', 'FREQ=MONTHLY;INTERVAL=1;BYDAY=5TU', 'FREQ=DAILY;INTERVAL=1;BYDAY=MO']) assert.equal(parse(bad), null, bad);
  assert.equal(text('FREQ=WEEKLY;INTERVAL=2;BYDAY=WE,FR'), 'Každé 2 týdny ve středu a pátek'); assert.equal(text('FREQ=MONTHLY;INTERVAL=1;BYDAY=-1TU'), 'Každý měsíc poslední úterý'); assert.equal(text('FREQ=MONTHLY;INTERVAL=5;BYDAY=2WE'), 'Každých 5 měsíců druhou středu');
  assert.equal(text('FREQ=WEEKLY;INTERVAL=1;BYDAY=MO,TU,WE,TH,FR,SA'), 'Každý týden v pondělí až sobotu');
  assert.deepEqual(monthly('2026-12-29').map((r) => text(r)), ['Každý měsíc poslední úterý', 'Každý měsíc 29. den']);
  assert.equal(rebase('FREQ=WEEKLY;INTERVAL=2;BYDAY=TU', '2026-12-29', '2027-01-01'), 'FREQ=WEEKLY;INTERVAL=2;BYDAY=FR'); assert.equal(rebase('FREQ=WEEKLY;INTERVAL=1;BYDAY=TU,FR', '2026-12-29', '2027-01-04'), 'FREQ=WEEKLY;INTERVAL=1;BYDAY=TU,FR');
});
test('podíl: známý, neznámý celek a rozpor', () => {
  assert.equal(share(10000, 3500).value, 0.35);
  assert.equal(share(null, 3500).value, null);
  assert.deepEqual(share(3000, 3500), { value: null, conflict: true });
});
test('porovnání košíku pozná pořadí, cenu, novou i zmizelou možnost', () => {
  const o = (position, carrier, price, ours = 0) => ({ position, carrier, method: 'box', price, currency: 'CZK', ours });
  const c = compareOffers([o(1, 'My', 60, 1), o(2, 'A', 70), o(3, 'B', 80)], [o(1, 'A', 65), o(2, 'My', 60, 1), o(3, 'C', 90)]);
  assert.deepEqual(c.map((x) => x.kind), ['cena', 'poradi', 'nova', 'zmizela']);
  assert.match(c[0].text, /70 Kč → 65 Kč/); assert.match(c[1].text, /1\. → 2\./);
});
test('hledání bez diakritiky', () => assert.equal(fold('Žluťoučký'), 'zlutoucky'));

test('objem: převzatý cíl, výhled a souhrn roku', () => {
  const rows = [{ month: '2026-10', target: 310, actual: 310, actual_date: '2026-10-31' }, { month: '2026-11', target: null, actual: 150, actual_date: '2026-11-15' }, { month: '2026-12', target: 620 }];
  assert.equal(targetFor(rows, '2026-09'), null); assert.equal(targetFor(rows, '2026-11'), 310); assert.equal(targetFor(rows, '2027-05'), 620);
  const y = yearPerf(rows, 2026), s = sumPerf(y); assert.equal(y.length, 12); assert.equal(y[10].forecast, 300); assert.equal(y[10].due, 155); assert.equal(y[11].value, null);
  assert.equal(s.actual, 460); assert.equal(s.target, 1240); assert.equal(s.value, 460 / 465); assert.equal(perf('2026-11', 0, 5, '2026-11-30').value, null);
});

test('svoz: nejlevnější složení tří aut a nejnižší cena na zásilku', async () => {
  const { pickupFor } = await import('../src/profit.js'), at = (o) => new Map(Object.entries(o)), list = { pickup: { cost: 450, capacity: 400 }, middle: { cost: 1400, capacity: 1500 }, truck: { cost: 3200, capacity: 4500 } }, f = (n, p = at(list)) => { const r = pickupFor(p, n); return r && [r.cost, r.vans, r.middles, r.trucks]; };
  assert.deepEqual(f(1), [450, 1, 0, 0]); assert.deepEqual(f(401), [900, 2, 0, 0]); assert.deepEqual(f(1300), [1400, 0, 1, 0]); assert.deepEqual(f(1900), [1850, 1, 1, 0]); assert.deepEqual(f(4500), [3200, 0, 0, 1]); assert.deepEqual(f(6000), [4600, 0, 1, 1]);
  // Kontrola proti úplnému výpočtu, i s jinými cenami, než jsou v ceníku.
  for (const cars of [list, { pickup: { cost: 300, capacity: 250 }, middle: { cost: 700, capacity: 900 }, truck: { cost: 2900, capacity: 3000 } }, { pickup: { cost: 100, capacity: 300 }, middle: { cost: 900, capacity: 1000 }, truck: { cost: 2000, capacity: 2600 } }]) {
    const step = 50, N = 1200, best = [0]; for (let i = 1; i <= N; i++) best[i] = Math.min(...Object.values(cars).map((c) => c.cost + best[Math.max(0, i - c.capacity / step)]));
    for (let i = 1; i <= N; i++) assert.equal(f(i * step, at(cars))[0], best[i], `${i * step} zásilek`);
  }
  for (let n = 1; n < 3e6; n = Math.ceil(n * 1.3)) { const [cost, v, m, t] = f(n); assert.ok(v * 400 + m * 1500 + t * 4500 >= n, 'všechno se odveze'); assert.ok(cost / n >= 3200 / 4500 - 1e-9, 'ani obří firma nejde pod plné auto'); }
  assert.deepEqual(f(999, at({ pickup: { cost: 450, capacity: null } })), [450, 1, 0, 0]); assert.deepEqual(f(5000, at({ truck: { cost: 3200, capacity: 4500 } })), [6400, 0, 0, 2]); assert.deepEqual(f(5, at({})), [0, 0, 0, 0]); assert.equal(f(null), null);
});

test('ziskovost: ceník, sleva, podíly hmotností, poplatek u každé zásilky a denní svoz', async () => {
  const { profitability } = await import('../src/profit.js'), prices = new Map([['share_1', { price: 100, cost: 20 }], ['share_2', { price: 200, cost: 90 }], ['share_5', { price: 300, cost: null }], ['pickup', { cost: 50 }], ['point', { cost: 15 }]]);
  const p = profitability(prices, { discount: 50, share_1: 75, share_2: 25, ours: 210 }); assert.deepEqual([p.rows[0].price, p.rows[0].profit, p.rows[1].profit, p.rows[2].profit], [50, 11, -13, null]); assert.deepEqual([p.share, p.price, p.profit, p.total, p.revenue, p.margin], [100, 62.5, 5, 1050, 13125, 0.08]);
  assert.equal(profitability(prices, { discount: 50, share_1: 30, share_2: 10, ours: 210 }).profit, 5, 'neúplné podíly se přepočtou'); assert.equal(profitability(prices, { discount: 50, share_1: 75, share_5: 25, ours: 1 }).total, null, 'chybí náklad');
  assert.equal(profitability(prices, { discount: 50, share_1: 100, ours: 21 }).profit, -35, 'jedna zásilka denně nese celý svoz'); for (const ours of [0, null]) { const none = profitability(prices, { discount: 50, share_1: 100, ours }); assert.deepEqual([none.price, none.profit, none.total], [50, null, null]); }
  const big = new Map([['share_1', { price: 100, cost: 0 }], ['share_10', { price: 100, cost: 0 }], ['pickup', { cost: 100, capacity: 100 }]]), heavy = profitability(big, { discount: 0, share_10: 100, ours: 2100 }), light = profitability(big, { discount: 0, share_1: 100, ours: 2100 });
  assert.deepEqual([light.units, light.cars.vans, light.profit, heavy.units, heavy.cars.vans, heavy.profit], [100, 1, 99, 1000, 10, 90], 'desetikilové zásilky naplní desetkrát víc aut');
  const on = (...days) => days.map((d) => `FREQ=WEEKLY;INTERVAL=1;BYDAY=${d}`).join('|'), plan = (schedule) => { const x = profitability(big, { discount: 0, share_1: 100, ours: 420, schedule }); return [+x.each.toFixed(4), x.cars.vans, +x.profit.toFixed(4)]; };
  assert.deepEqual([plan(null), plan(on('MO,TU,WE,TH,FR')), plan(on('MO,WE,FR')), plan(on('MO,TU,WE,TH,FR,SA')), plan(on('MO,WE,FR', 'MO,WE,FR'))], [[20, 1, 95], [20, 1, 95], [33.3333, 1, 97], [16.6667, 1, 94], [16.6667, 1, 94]], 'počet svozů vychází z rozvrhu');
  assert.equal(profitability(prices, { discount: null, share_1: 100, ours: 5 }).price, null); assert.equal(profitability(prices, { discount: 0, share_1: 100, ours: null }).total, null); assert.equal(profitability(prices, { discount: 0 }).profit, null); assert.equal(p.rows.length, BANDS.length);
  assert.deepEqual(sumProfit([{ total: 10, revenue: 100 }, { total: null, revenue: null }, { total: 30, revenue: 100 }]), { total: 40, margin: 0.2 }); assert.deepEqual(sumProfit([]), { total: null, margin: null });
});

test('rejstřík: jen platné zápisy, bez osobních údajů navíc', () => {
  const m = (jmeno, prijmeni, o = {}) => ({ fyzickaOsoba: { jmeno, prijmeni, datumNarozeni: '1970-01-01' }, nazevAngazma: 'Člen', clenstvi: { funkce: { nazev: 'předseda' } }, ...o });
  const r = publicRecord({ zaznamy: [{ primarniZaznam: true, spisovaZnacka: [{ soud: 'KSBR', oddil: 'C', vlozka: 12 }], zakladniKapital: [{ datumVymazu: '2001-01-01', vklad: { typObnos: 'KORUNY', hodnota: '1;00' } }, { vklad: { typObnos: 'KORUNY', hodnota: '200000;00' } }], statutarniOrgany: [{ clenoveOrganu: [m('JANA', 'NOVÁ-MALÁ'), m('Starý', 'Člen', { datumVymazu: '2020-01-01' })] }] }] });
  assert.deepEqual(r, { file_number: 'C 12, Krajský soud v Brně', capital: 200000, people: [{ name: 'Jana Nová-Malá', position: 'předseda' }] }); assert.deepEqual(publicRecord(null), { people: [] });
});

test('ukázkové košíky: u zákazníka je Zásilkovna, pořadí je souvislé', async () => {
  const { demoChecks } = await import('../scripts/demo-checkout.mjs');
  for (let n = 1; n <= 40; n++) for (const list of demoChecks(n, true)) { assert.ok(list.some((o) => o.ours && o.carrier === 'Zásilkovna')); assert.deepEqual(list.map((o) => o.position), list.map((_, i) => i + 1)); assert.ok(list.every((o) => o.price >= 0 && o.price < 160)); assert.equal(new Set(list.map((o) => o.carrier + o.method)).size, list.length); }
});

test('asistent: propustí jen známé akce s platnými hodnotami a najde osobu i firmu', async () => {
  const { normalize, matchPerson, shortlist } = await import('../src/assistant.js');
  const firms = [{ id: 'a', name: 'Knihobot', ico: '05400651', status: 'jednani', size_month: 5 }, { id: 'b', name: 'Žlutý kůň s.r.o.', ico: '12345678' }];
  const r = normalize('```json\n' + JSON.stringify({ akce: [{ typ: 'ukol', firma: 1, nazev: 'poslat ceník', termin: '2027-02-30' }, { typ: 'smazat', firma: 1 }, { typ: 'constructor' }, { typ: 'stav', firma: 1, hodnota: 'toString' }, { typ: 'zasilky', firma: 9, hodnota: '5000' }, { typ: 'zasilky', firma: 1, hodnota: -3 }, { typ: 'objem', firma: 1, cil: null, fakt: 0, x: 1 }, { typ: 'objem', firma: 1 }, null], odpoved: '' }) + '\n```', firms);
  assert.deepEqual(r.actions.map((a) => [a.type, a.company?.id ?? null]), [['ukol', 'a'], ['zasilky', null], ['objem', 'a']]); assert.equal(r.actions[0].due, null); assert.equal(r.actions[0].title, 'Poslat ceník'); assert.equal(r.actions[1].value, 5000);
  assert.deepEqual(normalize('nevím', firms), { actions: [], reply: null });
  const people = [{ id: 1, name: 'Jana Nováková' }, { id: 2, name: 'Petr Svoboda' }, { id: 3, name: 'Pavel Svoboda' }];
  assert.equal(matchPerson('paní Novákovou', people).id, 1); assert.equal(matchPerson('Svoboda', people), null); assert.equal(matchPerson('Petr Svoboda', people).id, 2); assert.equal(matchPerson(null, people), null);
  const many = [...Array(400)].map((_, i) => ({ id: 'x' + i, name: 'Firma ' + i, ico: String(1e7 + i) })); assert.ok(shortlist([...many, firms[1]], 'schůzka u Žlutého koně', null, 50).some((c) => c.id === 'b')); assert.equal(shortlist(many, '', 'x399', 50)[0].id, 'x399');
});

test('náš podíl: naše zásilky proti odhadu celku, bez jednoho z čísel podíl není', async () => {
  const { marketShare, sumShare } = await import('../public/js/perf.js'), m = (month, actual, actual_date, target = null) => ({ month, actual, actual_date, target });
  const a = marketShare([m('2026-11', 300, '2026-11-30'), m('2026-12', 100, '2026-12-10', 620)], '2026-12-15', 1000, 310); assert.deepEqual([a.ours, a.value, a.goal], [310, 0.31, 0.62]);
  assert.equal(marketShare([m('2026-11', 300, '2026-11-30')], '2026-12-15', 1000, null).value, null); for (const total of [null, 0]) assert.equal(marketShare([], '2026-12-15', total, 300).value, null);
  assert.deepEqual(sumShare([{ value: 0.5, ours: 50, total: 100 }, { value: 0.1, ours: 90, total: 900 }, { value: null, ours: null, total: 5000 }]), { value: 0.14, count: 2 }); assert.equal(sumShare([]).value, null);
});

test('stav smlouvy: chybí, skončila, končí, navazuje, na neurčito, teprve začne', async () => {
  const { contractState } = await import('../public/js/contracts.js'), day = '2026-12-30', st = (...docs) => { const r = contractState(docs.map(([valid_from, valid_to], i) => ({ id: i, valid_from, valid_to })), day); return [r.state, r.end, r.current]; };
  assert.deepEqual(st(), ['chybi', null, null]); assert.deepEqual(st(['2025-01-01', '2026-12-29'], ['2024-01-01', '2024-12-31']), ['skoncila', '2026-12-29', 0]); assert.deepEqual(st(['2026-01-01', '2026-12-30']), ['konci', '2026-12-30', 0]);
  assert.deepEqual(st(['2026-01-01', '2027-03-30']), ['konci', '2027-03-30', 0]); assert.deepEqual(st(['2026-01-01', '2027-03-31']), ['plati', '2027-03-31', 0]); assert.deepEqual(st(['2026-01-01', '2027-01-31'], ['2027-02-01', '2028-01-31']), ['plati', '2028-01-31', 0]);
  assert.deepEqual(st(['2026-01-01', '2027-01-31'], ['2027-02-05', '2028-01-31']), ['konci', '2027-01-31', 0]); assert.deepEqual(st(['2026-01-01', null], ['2026-01-01', '2027-01-31']), ['plati', null, 0]); assert.deepEqual(st(['2027-02-01', null]), ['budouci', '2027-02-01', 0]);
});

test('měsíc celkem: tempo k dnešku, výhled a firmy s cílem', async () => {
  const { monthTotal, perf } = await import('../public/js/perf.js'), t = monthTotal([perf('2026-12', 310, 100, '2026-12-10'), perf('2026-12', 620, null, null), perf('2026-12', null, 31, '2026-12-31')], '2026-12-10');
  assert.deepEqual([t.target, t.actual, t.pace, t.forecast, t.with_target, t.missing, t.value], [930, 131, 300, 341, 2, 1, 1]); assert.equal(monthTotal([], '2026-12-10').pace, null);
});

test('asistent: firmu pozná ve skloňování, z překlepu, z hlasu, podle osoby i přezdívky', async () => {
  const { mentioned, resolve, aliasKey, shortName } = await import('../src/names.js');
  const F = [['a', 'Knihobot (Bookbot s.r.o.)'], ['b', 'Albatros Media a.s.', ['Hana Veselá']], ['c', 'Footshop a.s.'], ['d', 'Knihy Dobrovský (DOBROVSKÝ s.r.o.)'], ['e', 'dm drogerie markt s.r.o.'], ['f', 'Vilgain (dříve Aktin) (Vilgain s.r.o.)'], ['g', 'Temu (Whaleco Technology Limited)'], ['h', 'Super zoo (Plaček Pet Products s.r.o.)'], ['i', 'Martinus, s.r.o.', [], ['slovaci']]].map(([id, name, people = [], aliases = []], i) => ({ id, name, ico: String(10000000 + i), shops: [], people, aliases }));
  for (const [t, id] of [['volal jsem do Knihobota', 'a'], ['knihy bot chce ceník', 'a'], ['s Albatrosem', 'b'], ['ve futšopu', 'c'], ['v Dobrovském', 'd'], ['dm drogerie', 'e'], ['vilgejn', 'f'], ['super zů', 'h'], ['mluvil jsem s paní Veselou', 'b'], ['Slováci chtějí slevu', 'i'], ['IČO 10000002', 'c']]) assert.equal(mentioned(F, t)[0]?.c.id, id, t);
  for (const t of ['co mám dnes za úkoly', 'k tomu ještě poslat ceník do pátku', 'zavolat zítra']) assert.deepEqual(mentioned(F, t), [], t);
  assert.equal(resolve(F, 'Luxor'), null); assert.equal(aliasKey('zákazník'), null); assert.equal(aliasKey('ti Slováci'), 'tislovaci'); assert.equal(shortName('TIPA,spol. s r.o.'), 'TIPA');
});

test('minulý měsíc: i přes přelom roku a jen z uložených čísel', async () => {
  const { lastPerf } = await import('../public/js/perf.js'), rows = [{ month: '2026-12', target: 200, actual: 150, actual_date: '2026-12-31' }, { month: '2027-01', target: 100, actual: 5, actual_date: '2027-01-02' }];
  assert.deepEqual([lastPerf(rows, '2027-01-02').month, lastPerf(rows, '2027-01-02').value], ['2026-12', 0.75]); assert.equal(lastPerf(rows, '2027-03-31').month, '2027-02'); assert.equal(lastPerf(rows, '2027-03-31').value, null);
});

test('obvyklá sleva roste s velikostí a bez dost údajů se nepočítá', async () => {
  const { usualDiscount } = await import('../public/js/perf.js'), rows = [[100, 10], [1000, 20], [10000, 30], [100000, 40], [1000000, 50]].map(([ours, discount]) => ({ ours, discount })), f = usualDiscount([...rows, { ours: null, discount: 99 }]);
  assert.equal(Math.round(f(10000)), 30); assert.equal(Math.round(f(1e9)), 80); assert.equal(f(1e-9) >= 0, true); assert.equal(usualDiscount(rows.slice(0, 4)), null); assert.equal(usualDiscount(rows.map((r) => ({ ...r, ours: 500 }))), null);
});
test('asistent: slevu bere jen v rozsahu 0 až 100 %', async () => {
  const { normalize } = await import('../src/assistant.js'), one = (hodnota) => normalize({ akce: [{ typ: 'sleva', firma: 1, hodnota }] }, [{ id: 'a', name: 'Knihobot', ico: '1' }]).actions[0]?.value;
  assert.deepEqual([one(20), one('35 %'), one('12,5'), one(0), one(101), one(null), one('hodně')], [20, 35, 12.5, 0, undefined, undefined, undefined]);
});

test('vyčerpaný denní limit AI má vlastní zprávu', async () => {
  const { aiLimit } = await import('../src/lib.js'); assert.match(aiLimit(new Error('AiError: 4006: you have used up your daily free allocation of 10,000 neurons')).message, /limit/); assert.equal(aiLimit(new Error('timeout')), false);
});

test('svoz jezdí aspoň obden, sobota je navíc', async () => {
  const { pickupError } = await import('../public/js/recurrence.js'), e = (d, n = 1) => pickupError(`FREQ=WEEKLY;INTERVAL=${n};BYDAY=${d}`);
  for (const d of ['MO,TU,WE,TH,FR', 'MO,TU,WE,TH,FR,SA', 'MO,WE,FR', 'TU,TH,SA', 'TU,TH,FR', 'MO,WE,TH']) assert.equal(e(d), '', d);
  for (const d of ['MO', 'MO,WE', 'TU,TH', 'MO,TU,FR', 'WE,SA', 'MO,WE,FR,SU']) assert.notEqual(e(d), '', d); assert.notEqual(e('MO,WE,FR', 2), ''); assert.notEqual(pickupError('FREQ=DAILY;INTERVAL=2'), '');
});

test('kvalita služby: srovnání je vážené zásilkami, pořadí podle toho, co je lepší, a doporučení sedí na rozvrh', () => {
  const q = (company_id, parcels, next_day, wait_hours) => ({ company_id, parcels, month: '2026-12', next_day, wait_hours }), peers = [q('a', 100, 90, 30), q('b', 300, 96, 20), q('c', 100, 92, 40)], r = compare([peers[0]], peers, 'a');
  assert.deepEqual([r.others.next_day, r.others.wait_hours, r.rank.next_day, r.rank.wait_hours, r.rank.damaged, r.count], [95, 25, 3, 2, null, 3]); assert.equal(compare([], peers, 'a'), null);
  assert.equal(edge('wait_hours', 30, 25), -1); assert.equal(edge('next_day', 94.5, 95), 0); assert.ok(waiting(['MO', 'WE', 'FR']) > waiting(['MO', 'TU', 'WE', 'TH', 'FR']) && waiting(['MO', 'TU', 'WE', 'TH', 'FR']) > waiting(['MO', 'TU', 'WE', 'TH', 'FR'], true));
  const say = (days, ours) => advice(r, `FREQ=WEEKLY;INTERVAL=1;BYDAY=${days}`, ours).map((x) => x.text); assert.match(say('MO,WE,FR', 500)[0], /^Přidat svoz v (úterý|čtvrtek)$/); assert.deepEqual(say('MO,TU,WE,TH,FR', 50000).slice(0, 2), ['Přidat sobotní svoz', 'Jezdit dvakrát denně']); assert.ok(!say('MO,TU,WE,TH,FR', 500).includes('Jezdit dvakrát denně'));
});

test('podklad pro zákazníka nikdy neobsahuje interní oddíl ani marži', async () => {
  globalThis.localStorage ??= { getItem: () => null }; globalThis.location ??= { hostname: '' }; globalThis.document ??= { addEventListener() {}, querySelector: () => null, cookie: '' };
  const { content, sheet, docx, pptx, slides } = await import('../public/js/handout.js'), a = { topic: 'Nová smlouva & ceny', starts_at: '2027-01-06T09:00' }, d = { company: { name: 'Firma <s.r.o.>' }, monthly: [{ month: '2026-12', perf: { target: 100, actual: 93, value: 0.93 } }], quality: null };
  const c = content(a, d, { 1: '• Smlouva končí\nMarže je 48 %\n\u0001volný text', 4: 'TAJNE cokoli', 7: 'TAJNE riziko', 17: 'TAJNE údaje', 11: 'TAJNE cíl', 6: 'naše marži pomůže\n- Sobotní svoz', 5: 'x '.repeat(900) }), all = [String(sheet(c)), ...[docx, pptx].map((f) => new TextDecoder().decode(f(c)))];
  assert.equal(c.left, 2); assert.deepEqual(c.blocks.map((b) => b.title), ['Výsledky', 'Otevřená témata', 'Vaše témata', 'Co je u nás nového', 'Návrhy']); assert.ok(!/\u0001/.test(JSON.stringify(c)) && !JSON.stringify(c).includes('\\u0001')); assert.ok(slides(c).length >= 6, 'dlouhý text se rozdělí');
  for (const t of all) { assert.ok(!/marž|TAJNE/i.test(t)); assert.ok(t.includes('Sobotní svoz') && t.includes('Nová smlouva &amp; ceny') && t.includes('Firma &lt;s.r.o.&gt;')); }
});
