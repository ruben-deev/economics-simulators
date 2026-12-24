import { createRng } from '../../../../shared/rng.js';
// Standing DC contract. Power, cooling and cross-connects for a
// full cabinet are paid even if only half the slots are populated.
export function siteTerms(seed) {
  const rand = createRng('site-' + seed);
  const rate = Math.round(190 + 335 * rand());
  return { rate, slots: 16, leaseFactor: 0.76 + 0.65 * rand() };
}
export function footprint(seed, owned) {
  const { rate, slots } = siteTerms(seed);
  const extra = Math.max(0, owned - 8);
  const cabinets = Math.ceil(extra / slots);
  const spare = cabinets * slots - extra;
  const monthly = rate * slots;
  return { rate, slots, cabinets, spare, monthly, cost: 8 * 136 + monthly * cabinets };
}
// A provider qualifies once, on observed, closed service periods.
// Pausing an endpoint does not erase its operational history.
const checks = new WeakMap();
export function readiness(s) {
  if (checks.has(s)) return checks.get(s);
  let live = 0,
    corp = 0,
    agent = 0,
    stable = 0;
  let delay = 0,
    fill = 0,
    score = 0;
  for (const r of s.history) {
    const dev = r.segments[0];
    delay = dev.ttft;
    fill = r.tasks ? r.filled / r.tasks : 0;
    score = r.segments[3].unit.success;

    if (!live && r.month >= 2 && dev.filled && dev.filled >= 0.95 * dev.tasks && delay <= 480) live = r.month;
    stable = fill >= 0.98 && r.d.service > 0 ? stable + 1 : 0;
    if (!corp && stable >= 2 && r.segments[1].unit.success >= 0.8) corp = r.month;
    const optimized =
      (r.cacheReady && r.d.caching) ||
      (r.compressionReady && (r.d.compression === 1 || (r.d.compression === 2 && r.d.portfolio === 0)));
    if (!agent && score >= 0.8 && (optimized || r.generation)) agent = r.month;
  }
  const result = { live, corp, agent, delay, fill, score, stable };
  checks.set(s, result);
  return result;
}
// Small-service rules. The record is rebuilt from closed reports only, never
// from forecasts, UI state or a local "experienced player" flag.
export const CLASSIC_CAPITAL = 2100000;
export const SEED_CAPITAL = 1050000;
export const CHANNELS = {
  live: { cost: 23000, segment: 2 },
  dev: { proof: 180, cost: 23000, segment: 0 },
  corp: { proof: 650, cost: 46000, segment: 1 },
  agent: { proof: 1600, cost: 43000, segment: 3 },
};
export const openingValue = (s) => (s.serviceMode ? SEED_CAPITAL : CLASSIC_CAPITAL);
export const channelCost = (d) =>
  25000 + Object.entries(CHANNELS).reduce((sum, [key, terms]) => sum + (d[key] ? terms.cost : 0), 0);
const records = new WeakMap();
export function recordOf(s) {
  if (records.has(s)) return records.get(s);
  const a = {
    success: 0,
    flexible: 0,
    retries: 0,
    credits: 0,
    prefill: 0,
    decode: 0,
    spend: 0,
    corporate: 0,
    reviewed: 0,
    quarters: 0,
  };
  for (const r of s.history) {
    for (const k of ['success', 'retries', 'credits', 'prefill', 'decode']) a[k] += r[k];
    a.flexible += r.segments[4].filled;
    a.spend += r.cloudCost + r.standby;
    a.corporate += Number(r.segments[1].filled > 0);
    a.reviewed += r.segments.reduce((n, x) => n + x.filled * x.verifiable, 0);
    a.quarters += Number(r.month % 3 === 0);
  }
  records.set(s, a);
  return a;
}

// The pilot pays for Lite and standard support. Adding a channel hires its
// integration team for as long as it stays open. Reserved deals stay binding.
export function available(s, k) {
  if (s.atlas && k==='protect') return true;
  if (s.atlas && (k.startsWith('route')||k==='effort'))return recordOf(s).retries>0;
  if (k==='effort')return !!s.lab && s.month>=24;
  if (!s.serviceMode) return !Object.prototype.hasOwnProperty.call(CHANNELS, k);
  if (k === 'burst') return true;
  if (s.exchange) {
    if (['night','batchDeal','buy','rent','loan','project','input','output','service'].includes(k)) return true;
    if (k==='portfolio') return recordOf(s).retries>0;
  }
  if (!s.month) return false;
  const a = recordOf(s);
  if (Object.prototype.hasOwnProperty.call(CHANNELS, k))
    return s.neo ? !!readiness(s)[k] : k !== 'live' && a.success >= CHANNELS[k].proof;
  switch (k) {
    case 'night':
      return a.flexible > 0;
    case 'buy':
    case 'rent':
    case 'loan':
    case 'project':
      return s.month >= 2 || s.cash < 150000;
    case 'input':
      return a.quarters >= 1;
    case 'output':
      return a.quarters >= 1 && a.retries > 0;
    case 'portfolio':
      return s.neo ? s.month >= 4 && a.retries > 0 : a.retries >= 55;
    case 'service':
      return s.neo ? s.month >= 3 : a.credits >= 10000 || a.quarters >= 2;
    case 'batchDeal':
      return a.flexible >= 150;
    case 'sales':
      return s.neo ? s.month >= 5 : a.success >= CHANNELS.corp.proof;
    case 'deal':
      return a.corporate >= 2;
    case 'billing':
      return a.reviewed >= 850;
    default:
      return true;
  }
}
export function traceReady(s, name) {
  if (!s.serviceMode) return true;
  if (!available(s, 'project')) return false;
  const a = recordOf(s);
  // A full year of API logs also provides traces for smaller fleets.
  if(s.lab && ((name==='quant' && s.month>=12 && a.retries>0) ||
     (name==='draft' && s.month>=16 && a.decode>0)))return true;
  return (
    name === 'batch' ||
    name === 'upgrade' ||
    (name === 'cache' && a.prefill >= 12000) ||
    (name === 'quant' && (s.neo ? a.decode >= 90000 : a.success >= 1050)) ||
    (name === 'draft' && a.decode >= 225000)
  );
}
