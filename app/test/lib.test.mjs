import test from 'node:test';
import assert from 'node:assert/strict';
import { occurrences, share, compareOffers, fold } from '../src/lib.js';

test('měsíční schůzka 31. dne použije v kratším měsíci poslední den', () => {
  assert.deepEqual(occurrences({ frequency: 'mesic', first_date: '2027-01-31' }, '2027-04-30'), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
});
test('čtrnáctidenní schůzka respektuje poslední termín', () => {
  assert.deepEqual(occurrences({ frequency: 'ctrnact', first_date: '2027-01-04', last_date: '2027-02-01' }, '2027-12-31'), ['2027-01-04', '2027-01-18', '2027-02-01']);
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
