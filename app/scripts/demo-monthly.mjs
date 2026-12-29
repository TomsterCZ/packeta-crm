// Smyšlené měsíční cíle a skutečnost pro zákazníky, kteří je ještě nemají (tři měsíce včetně aktuálního).
export function demoMonthly(day) {
  const [y, m, d] = day.split('-').map(Number), out = [];
  for (let k = 0; k < 3; k++) {
    const last = new Date(Date.UTC(y, m - k, 0)), days = last.getUTCDate(), month = last.toISOString().slice(0, 7), to = k ? days : d;
    out.push(`INSERT OR IGNORE INTO monthly (id, company_id, month, target, actual, actual_date, created_by, created_at, updated_by, updated_at)
SELECT lower(hex(randomblob(8))), id, '${month}', t, CAST(ROUND(t * ${to} / ${days}.0 * (0.78 + ((n * 7 + ${k * 11}) % 40) / 100.0)) AS INTEGER), '${month}-${String(to).padStart(2, '0')}', owner_id, '${day}T08:00:00.000Z', owner_id, '${day}T08:00:00.000Z'
FROM (SELECT c.id, c.owner_id, c.rowid n, (y.our_parcels * 9 / 1000 + 1) * 10 t FROM companies c JOIN yearly y ON y.company_id = c.id AND y.year = (SELECT MAX(year) FROM yearly z WHERE z.company_id = c.id AND z.our_parcels IS NOT NULL) WHERE c.status = 'zakaznik');`);
  }
  return out;
}
