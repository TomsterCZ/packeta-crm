// Ziskovost firmy: ceník CSO × sleva firmy × podíly hmotností. Počítá se jen tady, náklady z ceníku k obchodníkům neodcházejí.
import { BANDS, perDay } from '../public/js/perf.js';

export const readPrices = async (db) => new Map((await db.prepare('SELECT * FROM pricelist').all()).results.map((r) => [r.id, r]));
/** Nejlevnější složení malých a velkých aut, která za den odvezou zásilky firmy. Jezdí celá auta, takže cena na zásilku nikdy neklesne pod plné auto. */
export function pickupFor(prices, daily) {
  const [van, truck] = ['pickup', 'truck'].map((id) => { const r = prices.get(id); return r?.cost == null ? null : { cost: r.cost, holds: r.capacity ?? Infinity }; }), need = (car, n) => (n <= 0 ? 0 : Math.max(1, Math.ceil(n / car.holds)));
  if (!van && !truck) return { cost: 0, vans: 0, trucks: 0 };
  if (!daily) return null;
  const all = truck ? need(truck, daily) : 0, counts = !truck ? [0] : !van ? [all] : [0, all - 1, all];
  return counts.map((trucks) => { const vans = van ? need(van, trucks ? daily - trucks * truck.holds : daily) : 0; return { cost: trucks * (truck?.cost ?? 0) + vans * (van?.cost ?? 0), vans, trucks }; }).reduce((a, b) => (b.cost < a.cost ? b : a));
}
export function profitability(prices, c) {
  // Cena denního svozu se dělí zásilkami firmy za den. Bez objemu nejde svoz na zásilku rozpočítat, a tedy ani zisk.
  const daily = perDay(c.ours), cars = pickupFor(prices, daily), extra = (prices.get('point')?.cost ?? 0) + (!cars ? NaN : cars.cost ? cars.cost / daily : 0);
  const rows = BANDS.map(([id]) => { const p = prices.get(id), price = p?.price == null || c.discount == null ? null : p.price * (1 - c.discount / 100); return { id, share: c[id] ?? null, price, profit: price == null || p.cost == null || Number.isNaN(extra) ? null : price - p.cost - extra }; });
  const used = rows.filter((r) => r.share > 0), share = used.reduce((n, r) => n + r.share, 0);
  // Vážený průměr; když podíly nedávají 100 %, dělí se jejich součtem.
  const mean = (k) => (share > 0 && used.every((r) => r[k] != null) ? used.reduce((n, r) => n + r.share * r[k], 0) / share : null), price = mean('price'), profit = mean('profit'), all = (v) => (v == null || c.ours == null ? null : v * c.ours);
  return { rows, daily, cars: cars && daily ? { vans: cars.vans, trucks: cars.trucks } : null, share, price, profit, margin: price > 0 && profit != null ? profit / price : null, revenue: all(price), total: all(profit) };
}
