// Smyšlený ceník a podíly hmotností pro zkušební data.
const PRICES = { share_1: [89, 18], share_2: [95, 21], share_5: [109, 27], share_10: [139, 41], share_20: [189, 66], share_30: [249, 98], pickup: [null, 450, 1000], middle: [null, 650, 1550], truck: [null, 1300, 3500], point: [null, 11] };
const SHARES = [[45, 30, 18, 5, 2, 0], [25, 25, 25, 15, 7, 3], [8, 12, 22, 25, 20, 13]];
export const demoPrices = () => [...Object.entries(PRICES).map(([id, [price, cost, holds]]) => `UPDATE pricelist SET price=${price ?? 'NULL'}, cost=${cost}, capacity=${holds ?? 'NULL'} WHERE id='${id}';`),
  ...SHARES.map((s, i) => `UPDATE companies SET discount=ifnull(discount, 10 + rowid % 40), ${['1', '2', '5', '10', '20', '30'].map((k, j) => `share_${k}=${s[j]}`).join(', ')} WHERE status='zakaznik' AND rowid % 3 = ${i};`)];
