// End-to-end economic regression. Run from the repository root with Node 18+.
// Public controls only. None of the decision rules can see future demand.
import { SEEDS, median } from '../../../shared/tools/measure.js';
import { createInitialState, step, finalScore } from '../src/model/engine.js';
import { START, OPTIONS } from '../src/model/config.js';
import { topicFor } from '../src/ui/guide.js';
import { ANCHORS, play } from './anchors.mjs';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

export const sets = {
  unseen3: Array.from({ length: 180 }, (_, i) => 'v3-out-of-sample-' + i),
  confirm: Array.from({ length: 128 }, (_, i) => 'ui-final-' + i),
  common: SEEDS,
  holdout: Array.from({ length: 144 }, (_, i) => 'holdout-' + i),
  fresh: Array.from({ length: 256 }, (_, i) => 'v2-blind-' + i),
};
const highest = (rows) => rows.reduce((a, b) => (a[1] >= b[1] ? a : b))[0];
export function guidedMove(s) {
  const topic = topicFor(s, step(s, {}, true).report);
  const list = OPTIONS[topic].map((v) => {
    const f = step(s, { [topic]: v }, true).report;
    return [v, f.cash >= 0 ? f.profit : -Infinity];
  });
  return { [topic]: highest(list) };
}
export function openings(seeds) {
  const result = { forecast: [0, 0, 0, 0], actual: [0, 0, 0, 0], same: 0 };
  for (const seed of seeds) {
    const s = createInitialState(seed);
    const win = (flag) =>
      highest(OPTIONS.night.map((night, i) => [i, step(s, { night }, flag).report.profit]));
    const f = win(true),
      a = win(false);
    result.forecast[f]++;
    result.actual[a]++;
    result.same += Number(f === a);
  }
  return result;
}
export function run(seed, move) {
  let s = createInitialState(seed);
  while (!s.done) s = step(s, move(s)).state;
  return s;
}
export function evaluate(seeds) {
  const policies = {
    passive: (seed) => run(seed, () => ({})),
    fixed: (seed) => run(seed, () => ({ night: 15, batchDeal: 25, sales: 2, burst: 64, billing: 1 })),
    guided: (seed) => run(seed, guidedMove),
    ...Object.fromEntries(Object.entries(ANCHORS).map(([k, a]) => [k, (seed) => play(seed, a)])),
  };
  const data = {};
  for (const [name, fn] of Object.entries(policies)) {
    data[name] = seeds.map((seed) => {
      const s = fn(seed);
      for (const r of s.history) {
        assert.ok(Math.abs(r.cloudCost - r.cloud * r.market.spot) < 1e-6);
        assert.ok(Math.abs(r.prefill + r.decode - r.windows.reduce((t, w) => t + w.used, 0)) < 1e-5);
      }
      return {
        seed,
        score: finalScore(s).equityValue,
        sold: s.cash < 0,
        operating: s.history.slice(-6).reduce((a, r) => a + r.ebit, 0) > 0,
      };
    });
  }
  return Object.fromEntries(
    Object.entries(data).map(([k, rs]) => [
      k,
      {
        median: Math.round(median(rs.map((r) => r.score))),
        above: rs.filter((r) => r.score > START).length,
        sold: rs.filter((r) => r.sold).length,
        sustainable: rs.filter((r) => r.operating && !r.sold && r.score > START).length,
        wins: rs.filter((r, i) => Object.values(data).every((a) => r.score >= a[i].score)).length,
      },
    ]),
  );
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  for (const name of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(sets)) {
    const seeds = sets[name];
    console.log(name, seeds.length, JSON.stringify(openings(seeds)));
    console.table(evaluate(seeds));
  }
}
