// Ziskovost firmy: ceník CSO × sleva firmy × podíly hmotností. Počítá se jen tady, náklady z ceníku k obchodníkům neodcházejí.
import { BANDS, perPickup } from '../public/js/perf.js';

export const readPrices = async (db) => new Map((await db.prepare('SELECT * FROM pricelist').all()).results.map((r) => [r.id, r]));
const CARS = { pickup: 'vans', middle: 'middles', truck: 'trucks' };
/** Nejlevnější složení malých, středních a velkých aut, která odvezou zásilky firmy připadající na jeden svoz. load = náklad přepočtený na jednokilové zásilky. Jezdí celá auta, takže cena na zásilku nikdy neklesne pod nejvýhodnější plné auto. */
export function pickupFor(prices, load) {
  const none = { vans: 0, middles: 0, trucks: 0 }, cars = Object.entries(CARS).flatMap(([id, key]) => { const r = prices.get(id); return r?.cost == null ? [] : [{ key, cost: r.cost, holds: r.capacity ?? Infinity }]; }).sort((a, b) => a.cost / a.holds - b.cost / b.holds);
  if (!cars.length) return { cost: 0, ...none };
  if (!load) return null;
  // Většinu odveze nejvýhodnější auto; zbytek do tří jeho plných jízd se zkusí rozdělit mezi ostatní všemi způsoby.
  const need = (car, n) => (n <= 0 ? 0 : Math.max(1, Math.ceil(n / car.holds))), left = (car, count, n) => (count ? n - count * car.holds : n), [best, second, third] = cars, all = need(best, load); let out = null;
  const take = (...counts) => { const cost = counts.reduce((n, k, i) => n + (k ? k * cars[i].cost : 0), 0); if (!out || cost < out.cost) out = { cost, holds: counts.reduce((n, k, i) => n + (k ? k * cars[i].holds : 0), 0), ...none, ...Object.fromEntries(counts.map((k, i) => [cars[i].key, k])) }; };
  take(all); if (second) for (let a = all - 1; a >= Math.max(0, all - 3); a--) { const rest = left(best, a, load), most = need(second, rest); take(a, most); if (third) for (let b = most - 1; b >= 0; b--) take(a, b, need(third, left(second, b, rest))); }
  return out;
}
export function profitability(prices, c) {
  const share = BANDS.reduce((n, [id]) => n + (c[id] ?? 0), 0), each = perPickup(c.ours, c.pickups_month);
  // Auta se plní jednokilovými zásilkami, těžší zabere místa víc. Cena svozu se dělí podle zabraného místa. Bez objemu a podílů ji rozpočítat nejde, a tedy ani marži.
  const units = each && share > 0 ? (each * BANDS.reduce((n, [id, , kg]) => n + (c[id] ?? 0) * kg, 0)) / share : null, cars = pickupFor(prices, units), perUnit = !cars ? NaN : cars.cost ? cars.cost / units : 0, point = prices.get('point')?.cost ?? 0;
  const rows = BANDS.map(([id, , kg]) => { const p = prices.get(id), price = p?.price == null || c.discount == null ? null : p.price * (1 - c.discount / 100); return { id, share: c[id] ?? null, price, profit: price == null || p.cost == null || Number.isNaN(perUnit) ? null : price - p.cost - point - perUnit * kg }; }), used = rows.filter((r) => r.share > 0);
  // Vážený průměr; když podíly nedávají 100 %, dělí se jejich součtem.
  const mean = (k) => (share > 0 && used.every((r) => r[k] != null) ? used.reduce((n, r) => n + r.share * r[k], 0) / share : null), price = mean('price'), profit = mean('profit'), all = (v) => (v == null || c.ours == null ? null : v * c.ours);
  return { rows, each, units, cars: cars?.cost && units ? { vans: cars.vans, middles: cars.middles, trucks: cars.trucks, full: Number.isFinite(cars.holds) ? units / cars.holds : null } : null, share, price, profit, margin: price > 0 && profit != null ? profit / price : null, revenue: all(price), total: all(profit) };
}
