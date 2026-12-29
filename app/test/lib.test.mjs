import test from 'node:test';
import assert from 'node:assert/strict';
import { occurrences, parse, rebase, text, monthly } from '../public/js/recurrence.js';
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
  assert.match(c[0].text, /70 CZK → 65 CZK/); assert.match(c[1].text, /1\. → 2\./);
});
test('hledání bez diakritiky', () => assert.equal(fold('Žluťoučký'), 'zlutoucky'));
