// Compare identical legal openings. The planner can compose two decisions.
// No strategy can inspect actual future orders, prices or future agendas.
import { newService, newCloud, newLab, step, finalScore } from '../src/model/engine.js';
import { budget, replay } from '../src/model/analysis.js';
import { agendaFor } from '../src/ui/guide.js';
import { pairOptions, controlNames } from '../src/ui/desk.js';
import { setStrings } from '../../../shared/i18n.js';
import { STRINGS } from '../src/strings.js';
import { median } from '../../../shared/tools/measure.js';
setStrings(STRINGS);
const count = Number(process.argv[2] || 16);
const first = [{ burst: 8 }, { night: 15 }, { project: 2 }, { rent: 8 }, {}];

// A deliberately simple infrastructure policy. Review prices and overflow
// quarterly, stage the next pool, and budget for its receivables. Same M1–5.
function expand(s) {
  const m = s.month + 1;
  const d = {
    live: 1,
    dev: 1,
    corp: 1,
    agent: 1,
    portfolio: 3,
    service: m === 6 ? 2 : 1,
    project: m === 10 || m === 24 ? 5 : 0,
  };
  if (m === 6) d.rent = 16;
  if (m === 15) d.rent = 32;
  if (m === 27) d.rent = 56;
  if (m % 3) return d;
  let best = -Infinity,
    picked = d;
  for (const price of [50, 65, 80, 100, 125, 145])
    for (const burst of [0, 8, 24, 64, 160]) {
      const x = { ...d, input: price, output: price, burst },
        f = step(s, x, true).report;
      if (f.cash >= 0 && f.profit > best) {
        best = f.profit;
        picked = x;
      }
    }
  return picked;
}
function plan(s, policy) {
  if (policy === 'build') return expand(s);
  const r = step(s, {}, true).report;
  const keys = policy === 'agenda' ? [agendaFor(s).primary] : Object.keys(controlNames());
  let top = budget(s, {}),
    chosen = {},
    previous;
  for (let pass = 0; pass < (policy === 'pair' ? 2 : 1); pass++) {
    const basis = chosen;
    for (const k of keys) {
      if (k in basis) continue;
      for (const v of pairOptions(s, r, k)) {
        if (v === r.d[k]) continue;
        const d = { ...basis, [k]: v },
          f = budget(s, d);
        if (!f.stop && (top.stop || f.value > top.value)) {
          top = f;
          chosen = d;
        }
      }
    }
    if (previous === chosen || !Object.keys(chosen).length) break;
    previous = chosen;
  }
  return chosen;
}
function play(opening, kind) {
  let s = opening;
  while (!s.done) s = step(s, plan(s, kind)).state;
  return Math.round(finalScore(s).equityValue);
}
for (const start of process.env.LAB?[newLab]:[newService, newCloud]) {
  const results = [];
  for (let i = 1; i <= count; i++) {
    const s = replay(start('audit-' + i), first);
    const scores = ['agenda', 'single', 'pair', 'build'].map((k) => play(s, k));
    results.push(scores);
    console.log(start.name, i, ...scores);
  }
  console.log(
    start.name,
    'summary',
    JSON.stringify({
      count,
      medians: [0, 1, 2, 3].map((j) => median(results.map((x) => x[j]))),
      agenda90: results.filter(([a, b]) => a >= b * 0.9).length,
      single90: results.filter(([, a, b]) => a >= b * 0.9).length,
      buildWins: results.filter(([, a, , b]) => b > a).length,
      buildBeatsPair: results.filter(([, , a, b]) => b > a).length,
      pairWins: results.filter(([, a, b]) => b > a).length,
    }),
  );
}
