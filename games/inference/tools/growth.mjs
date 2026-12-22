// node games/inference/tools/growth.mjs [markets]. Uses only closed history,
// published terms and the player's one-month forecast. No browser or telemetry.
import { newService, step, finalScore } from '../src/model/engine.js';
import { available, CHANNELS } from '../src/model/growth.js';
import { agendaFor } from '../src/ui/guide.js';
import { optionsFor } from '../src/model/config.js';
import { median } from '../../../shared/tools/measure.js';

const count = Number(process.argv[2] || 100);
const samples = Array.from({ length: count }, (_, i) => 'audit-' + (i + 1));
const strategies = [
  'idle',
  'retail',
  'cloud',
  'lease',
  'own',
  'mixed',
  'ownFlex',
  'cloudFlex',
  'refresh',
  'oneTopic',
];
function plan(s, kind) {
  if (kind === 'idle') return {};
  const m = s.month + 1,
    full = kind !== 'retail';
  if (kind === 'oneTopic') {
    const k = agendaFor(s).primary;
    let best = -Infinity,
      move = {};
    for (const v of optionsFor(k, s)) {
      const r = step(s, { [k]: v }, true).report;
      if (r.cash >= 0 && r.profit > best) {
        best = r.profit;
        move = { [k]: v };
      }
    }
    return move;
  }
  const d = {
    dev: 1,
    corp: +full,
    agent: +full,
    burst: m === 1 ? 8 : full && available(s, 'corp') ? 64 : 24,
    portfolio: full && available(s, 'corp') ? 3 : 0,
    project: m === 3 ? 2 : m === 10 || m === 24 ? 5 : 0,
  };
  if ((kind === 'lease' || kind === 'mixed') && [4, 16, 28].includes(m)) d.rent = 24;
  if (['own', 'ownFlex'].includes(kind) && [3, 15].includes(m)) Object.assign(d, { buy: 16, loan: 500000 });
  if (kind === 'refresh' && [3, 15, 27].includes(m)) {
    d.buy = 24;
    if (s.cash < step(s, d, true).report.capex + 250000) d.loan = 500000;
  }
  const flexible = ['mixed', 'retail', 'cloudFlex', 'ownFlex', 'refresh'].includes(kind);
  if (m > 6 && flexible) d.burst = s.policy.burst;
  if (m >= 6 && m % 3 === 0 && flexible) {
    let best = -Infinity,
      opt = {};
    for (const price of [50, 65, 80, 100, 125, 145])
      for (const burst of [0, 8, 24, 64, 160]) {
        const x = { ...d, input: price, output: price, burst },
          f = step(s, x, true).report;
        if (f.cash >= 0 && f.profit > best) {
          opt = x;
          best = f.profit;
        }
      }
    return { ...d, ...opt };
  }
  return d;
}
function play(seed, kind) {
  let s = newService(seed);
  const dates = {};
  while (!s.done) {
    for (const k of [...Object.keys(CHANNELS), 'billing', 'deal'])
      if (!dates[k] && available(s, k)) dates[k] = s.month + 1;
    s = step(s, plan(s, kind)).state;
  }
  return { value: Math.round(finalScore(s).equityValue), sold: s.cash < 0, dates };
}
const stops = optionsFor('burst', newService());
for (const forecast of [true, false]) {
  const histogram = {};
  for (const seed of samples) {
    const s = newService(seed);
    const best = stops
      .map((burst) => step(s, { burst }, forecast).report)
      .sort((a, b) => b.profit - a.profit)[0].d.burst;
    histogram[best] = (histogram[best] || 0) + 1;
  }
  console.log(forecast ? 'forecast' : 'actual', stops.join('/'), histogram);
}
const rows = {};
for (const kind of strategies) {
  const results = (rows[kind] = samples.map((seed) => play(seed, kind)));
  console.log(
    kind,
    JSON.stringify({
      survived: results.filter((x) => !x.sold).length,
      median: median(results.map((x) => x.value)),
      above: results.filter((x) => x.value > 1050000).length,
      months: Object.fromEntries(
        ['dev', 'corp', 'agent', 'deal', 'billing'].map((k) => [
          k,
          median(results.map((x) => x.dates[k] || 37)),
        ]),
      ),
    }),
  );
}
const wins = Object.fromEntries(strategies.map((k) => [k, 0]));
for (const i of samples.keys())
  wins[strategies.reduce((x, y) => (rows[x][i].value > rows[y][i].value ? x : y))]++;
console.log('wins', wins);
