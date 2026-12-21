// Fixed in advance. Compare on each identical seed, never take the best
// operator after seeing the market. play() uses available forecasts only.
import { play, ANCHORS } from './anchors.mjs';
import { replay } from '../src/model/analysis.js';
import { finalScore } from '../src/model/engine.js';
import { START } from '../src/model/config.js';
// Midpoint of the two central values for even sample sizes.
function median(values) {
  const sorted = [...values].sort((a,b) => a-b);
  return (sorted[Math.floor((values.length-1)/2)] + sorted[Math.floor(values.length/2)]) / 2;
}
const fixed = first => seed => replay(seed, [first, ...Array(35).fill({})]);
const policies = {
  passive: fixed({}),
  batching: fixed({project: 2}),
  batch24: fixed({project: 2, burst: 24}),
  ...Object.fromEntries(Object.entries(ANCHORS).map(([name, plan]) => [name, seed => play(seed, plan)])),
};
for (const prefix of ['audit-', 'inference91-check-']) {
  const seeds = Array.from({length: 100}, (_, i) => prefix + (i + 1));
  const results = Object.fromEntries(Object.entries(policies).map(([name, run]) => [name, seeds.map(seed => {
    const s = run(seed);
    return { alive: s.month === 36 && s.cash >= 0, score: finalScore(s).equityValue };
  })]));
  console.log(prefix, seeds.length);
  console.table(Object.entries(results).map(([strategy, rows]) => {
    const vs = key => rows.filter(({score},i) => score > results[key][i].score).length;
    return {
      strategy, alive: rows.filter(r => r.alive).length, aboveStart: rows.filter(r => r.score > START).length,
      median: Math.round(median(rows.map(r => r.score))), beatsPassive: vs('passive'), beatsBatch24: vs('batch24'),
    };
  }));
}
