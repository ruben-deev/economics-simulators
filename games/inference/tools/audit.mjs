// Reproduce the 2.0 audit with identical market codes. No DOM or hidden draws.
import assert from 'node:assert/strict';
import { median } from '../../../shared/tools/measure.js';
import { step } from '../src/model/engine.js';
import { replay, budget } from '../src/model/analysis.js';
import { OPTIONS } from '../src/model/config.js';
import { ANCHORS, play } from './anchors.mjs';
import { openings, run } from './release.mjs';
import { topicFor } from '../src/ui/guide.js';

const seeds = Array.from({ length: 120 }, (_, i) => 'check-20-' + (i + 1));
const results = [];
const selections = {};
const greedy = (s) => {
  const key = topicFor(s, step(s, {}, true).report);
  const options = OPTIONS[key]
    .map((v) => ({ v, projection: budget(s, { [key]: v }) }))
    .filter((x) => !x.projection.stop);
  const next = options.sort((a, b) => b.projection.profit - a.projection.profit)[0]?.v ?? s.policy[key] ?? 0;
  const row = (selections[key] ??= { offered: 0, changed: 0 });
  row.offered++;
  if (next !== (s.policy[key] ?? 0)) row.changed++;
  return { [key]: next };
};
const score = (s) => s.history[s.month - 1].equityValue;
for (const seed of seeds) {
  const fleet = play(seed, ANCHORS.fleet);
  assert.equal(fleet.month, 36);
  const moves = fleet.history.map((r) => r.d);
  const s = replay(seed, moves.slice(0, 26));
  const quote = (p) => step(s, { ...moves[26], night: 30, batchDeal: 0, input: p, output: p }, true).report;
  const low = quote(65),
    high = quote(200);
  assert.ok(high.added <= low.added, seed);
  for (const [i, x] of high.segments.entries())
    assert.ok(x.added <= low.segments[i].added, seed + ' ' + x.id);
  const end = replay(seed, moves.slice(0, 35));
  const base = step(end, { ...moves[35], buy: 0 }).report;
  const order = step(end, { ...moves[35], buy: 8 }).report;
  const evDiff = order.ev - base.ev;
  assert.ok(order.cash >= 0 && evDiff > 0 && evDiff < order.capex);
  assert.ok(Math.abs(evDiff - order.pendingValue + base.pendingValue) < 1e-6);
  const guided = score(run(seed, greedy));
  const best = Math.max(score(fleet), score(play(seed, ANCHORS.cloud)), score(play(seed, ANCHORS.pro)));
  const switched = score(play(seed, { ...ANCHORS.fleet, own: 0 }));
  results.push({
    low: low.added,
    high: high.added,
    evDiff,
    capex: order.capex,
    guided,
    beatsAll: guided >= best,
    close: Math.abs(score(fleet) - switched) < 0.05 * score(fleet),
  });
}
const med = (field) => median(results.map((x) => x[field]));
console.log({
  codes: seeds.length,
  openings: openings(seeds),
  low: med('low'),
  high: med('high'),
  capex: med('capex'),
  evDiff: med('evDiff'),
  guided: med('guided'),
  beatsAll: results.filter((x) => x.beatsAll).length,
  close: results.filter((x) => x.close).length,
});
console.table(selections);
