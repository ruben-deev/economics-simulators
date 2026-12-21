// Run from the repository root. "grid" is the slower paired 96-policy test.
import { pathToFileURL } from 'node:url';
import { ANCHORS, LEGACY, play } from './anchors.mjs';
import { replay } from '../src/model/analysis.js';
import { finalScore } from '../src/model/engine.js';
import { median } from '../../../shared/tools/measure.js';
import assert from 'node:assert/strict';

export const auditCodes = [
  ...Array.from({ length: 180 }, (_, i) => 'review-30-' + (i + 1)),
  ...Array.from({ length: 200 }, (_, i) => 'second-30-' + (i + 1)),
];
const fresh = Array.from({ length: 160 }, (_, i) => 'inference4-blind-' + (i + 1));
const score = (s) => finalScore(s).equityValue;

// The two fixed plans were selected on the same 36 separate focus-fit codes.
// Neither reads the market, deliveries, cash or the previous reports.
export function calendar(seed, refit = false) {
  const moves = Array.from({ length: 36 }, (_, i) => {
    const m = i + 1;
    const price = m < 12 ? 80 : m < 26 || refit ? 65 : 50;
    return {
      night: 0,
      batchDeal: 25,
      portfolio: 3,
      sales: 2,
      service: 1,
      burst: 160,
      input: refit ? (price === 80 ? 65 : 50) : price,
      output: price,
      billing: refit ? 0 : 1,
      rent: [7, 19, 31].includes(m) ? (refit ? 128 : m === 7 ? 32 : 64) : 0,
      project: m === 1 ? 2 : m === 2 ? (refit ? 4 : 1) : [10, 24].includes(m) ? 5 : 0,
    };
  });
  return replay(seed, moves);
}
const sum = (s, key, n = 36) => s.history.slice(-n).reduce((a, r) => a + r[key], 0);

export function pairedTest(seed) {
  const base = calendar(seed);
  const moves = base.history.map((r) => r.d);
  const other = replay(
    seed,
    moves.map((d, i) => (i >= 24 && i < 30 ? { ...d, sales: 0 } : d)),
  );
  const complete = base.month === 36 && other.month === 36 && base.cash >= 0 && other.cash >= 0;
  const weaker = ['revenue', 'profit', 'fcf'].every((k) => sum(other, k) < sum(base, k));
  const trap = complete && score(other) > score(base) && weaker;
  const delivery = (month) =>
    replay(
      seed,
      moves.map((d, i) => (i + 1 === month ? { ...d, buy: 8 } : d)),
    );
  const early = delivery(34),
    later = delivery(35);
  return {
    complete,
    trap,
    weakerFinish: trap && ['revenue', 'ebit'].every((k) => sum(other, k, 6) < sum(base, k, 6)),
    deliveryConflict: complete && sum(early, 'profit') > sum(later, 'profit') && score(early) < score(later),
    pausedDelta: Math.round(score(other) - score(base)),
  };
}

function evaluateMarkets(codes) {
  const rows = codes.map((seed) => {
    const pair = pairedTest(seed);
    const fixed = score(calendar(seed)),
      refit = score(calendar(seed, true));
    const legacy = Math.max(...Object.values(LEGACY).map((a) => score(play(seed, a))));
    const strategies = Object.values(ANCHORS).map((a) => score(play(seed, a)));
    const best = Math.max(...strategies);
    return { seed, ...pair, fixed, refit, legacy, best, strategies };
  });
  const n = (condition) => rows.filter(condition).length;
  return {
    markets: rows.length,
    completedPairs: n((x) => x.complete),
    trap: n((x) => x.trap),
    weakerFinish: n((x) => x.weakerFinish),
    deliveryConflict: n((x) => x.deliveryConflict),
    fixedBeatsLegacy: n((x) => x.fixed > x.legacy),
    fixedBeatsNew: n((x) => x.fixed > x.best),
    refitBeatsNew: n((x) => x.refit > x.best),
    wins: Object.fromEntries(
      Object.keys(ANCHORS).map((name, i) => [name, n((x) => x.strategies[i] === x.best)]),
    ),
    medians: Object.fromEntries(
      ['fixed', 'refit', 'legacy', 'best'].map((k) => [k, Math.round(median(rows.map((x) => x[k])))]),
    ),
    example: rows.find((x) => x.seed === 'review-30-132'),
  };
}

export function pairedGrid(seed) {
  const winners = [null, null];
  for (const portfolio of [3, 2])
    for (const cache of [true, false]) {
      const tech = cache ? [5, 2, 1, 4] : [5, 2, 4];
      for (const price of [0.65, 0.8, 0.9, 1, 1.1, 1.2, 1.25, 1.35, 1.45, 1.55, 1.7, 1.9])
        for (const billing of [0, 1]) {
          const value = Math.round(
            score(play(seed, { ...LEGACY.cloud, price, portfolio, billing, tech, burst: 64 })),
          );
          if (!winners[billing] || value > winners[billing].value)
            winners[billing] = { value, cache, portfolio, billing, price };
        }
    }
  return winners;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const blind = process.argv.includes('blind');
  if (process.argv.includes('grid')) {
    const rows = (blind ? fresh : auditCodes.slice(180)).map(pairedGrid);
    const best = rows.map(([a, b]) => (a.value >= b.value ? a : b));
    const outcomes = best.filter((x) => x.billing).length;
    console.log({
      markets: rows.length,
      outcomes,
      tokens: rows.length - outcomes,
      cache: best.filter((x) => x.cache).length,
      pro: best.filter((x) => x.portfolio === 2).length,
    });
    assert.ok(outcomes && outcomes < rows.length);
  } else {
    const results = evaluateMarkets(blind ? fresh : auditCodes);
    console.log(results);
    assert.equal(results.weakerFinish, 0);
  }
}
