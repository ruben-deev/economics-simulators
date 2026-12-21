// Pair decisions on the same public markets. From the repository root:
// node games/inference/tools/adaptation.mjs 240 audit
import { play, ANCHORS } from './anchors.mjs';
import { createInitialState, step, finalScore } from '../src/model/engine.js';
import { switchReady, OPTIONS } from '../src/model/config.js';
import { revisitPolicy } from '../src/model/analysis.js';
import { pathToFileURL } from 'node:url';

export function sample(index, prefix) {
  if (prefix === 'audit') return 'audit-five-' + (index < 120 ? 'a-' : 'b-') + (index % 120 + 1);
  return prefix + (index + 1);
}
const score = (s) => finalScore(s).equityValue;
function compress(run, mode) {
  const plans = run.history.map((x) => ({ ...x.d }));
  const idle = plans.findIndex((d, i) => i >= 2 && !d.project);
  plans[idle].project = 3;
  let s = createInitialState(run.seed);
  const uses = [0, 0, 0];
  while (!s.done && s.month < plans.length) {
    const d = plans[s.month];
    if (switchReady(s, 'compression')) {
      if (mode === 'auto') {
        const predictions = OPTIONS.compression.map((compression) => step(s, { ...d, compression }, true).report);
        d.compression = predictions.reduce((a, b) => b.cash >= 0 && b.profit > a.profit ? b : a).d.compression;
      } else d.compression = mode;
      uses[d.compression]++;
    }
    s = step(s, d).state;
  }
  return { delta: score(s) - score(run), uses };
}

export function measure(n, prefix) {
  const out = { n, prefix, mixedWins: 0, close: 0, tokenWins: 0, tokenClose: 0, winners: [0, 0, 0],
    prices: [0, 0], switches: 0, quant: [0, 0, 0], used: [0, 0, 0], quantExample: [], declines: 0, flips: 0, duration: 0 };
  for (let i = 0; i < n; i++) {
    const seed = sample(i, prefix);
    const runs = ['fleet','cloud','pro'].map((k) => play(seed, ANCHORS[k]));
    const fleet = runs[0];
    const mixed = play(seed, { ...ANCHORS.fleet, billing: 1, fixedRate: true });
    const tokens = play(seed, { ...ANCHORS.fleet, billing: 0, fixedRate: true });
    const high = Math.max(...runs.map(score));
    out.tokenWins += score(tokens) > high;
    out.tokenClose += score(tokens) >= high * 0.95;
    out.mixedWins += score(mixed) > high;
    out.close += score(mixed) >= high * 0.95;
    out.winners[runs.map(score).indexOf(high)]++;
    for (const r of fleet.history) out.prices[r.d.billing]++;
    out.switches += new Set(fleet.history.map((r) => r.d.billing)).size > 1;
    for (const [j, mode] of [1, 2, 'auto'].entries()) {
      const experiment = compress(fleet, mode);
      out.quant[j] += experiment.delta > 0;
      if (experiment.delta > 0) out.quantExample[j] ??= seed;
      if (mode === 'auto') experiment.uses.forEach((v, k) => out.used[k] += v);
    }
    const alt = revisitPolicy(fleet);
    if (alt) {
      out.declines += alt.delta < 0;
      out.flips += alt.delta < 0 && alt.shortDelta > 0;
      out.duration += alt.end - alt.month + 1;
    }
  }
  return out;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  console.log(JSON.stringify(measure(Number(process.argv[2] || 24), process.argv[3] || 'check-six-'), null, 2));
