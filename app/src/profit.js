// Ziskovost firmy: ceník CSO × sleva firmy × podíly hmotností. Počítá se jen tady, náklady z ceníku k obchodníkům neodcházejí.
import { BANDS } from '../public/js/perf.js';

export const readPrices = async (db) => new Map((await db.prepare('SELECT * FROM pricelist').all()).results.map((r) => [r.id, r]));
export function profitability(prices, c) {
  const extra = (prices.get('pickup')?.cost ?? 0) + (prices.get('point')?.cost ?? 0);
  const rows = BANDS.map(([id]) => { const p = prices.get(id), price = p?.price == null || c.discount == null ? null : p.price * (1 - c.discount / 100); return { id, share: c[id] ?? null, price, profit: price == null || p.cost == null ? null : price - p.cost - extra }; });
  const used = rows.filter((r) => r.share > 0), share = used.reduce((n, r) => n + r.share, 0), full = share > 0 && used.every((r) => r.profit != null);
  // Vážený průměr; když podíly nedávají 100 %, dělí se jejich součtem.
  const mean = (k) => (full ? used.reduce((n, r) => n + r.share * r[k], 0) / share : null), price = mean('price'), profit = mean('profit'), all = (v) => (v == null || c.ours == null ? null : v * c.ours);
  return { rows, share, price, profit, margin: price > 0 ? profit / price : null, revenue: all(price), total: all(profit) };
}
