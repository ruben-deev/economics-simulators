// Test the same public decision rule on each topic, with no future shocks.
// The old calendar and new agenda are evaluated at identical prior states.
import { createInitialState, step, finalScore } from '../src/model/engine.js';
import { budget } from '../src/model/analysis.js';
import { OPTIONS, POLICY, SWITCHES, switchReady } from '../src/model/config.js';
import { agendaFor } from '../src/ui/guide.js';
import { sample } from './adaptation.mjs';

const n = Number(process.argv[2] || 20);
const out = { games: n * 2, schedule: {}, primary: {}, guided: [], scores: [], exits: 0 };
for (let i = 0; i < 2 * n; i++) {
  const seed = sample(i % n + (i >= n ? 120 : 0), 'audit');
  for (const track of ['schedule', 'primary']) {
    let s = createInitialState(seed);
    while (!s.done) {
      const { primary, secondary, regular } = agendaFor(s);
      const base = budget(s, {});
      const cache = new Map();
      const pick = (key) => {
        if (cache.has(key)) return cache.get(key);
        const compare = (b) => b.stop ? -1e12 + b.minCash : b.profit;
        let v = s.policy[key] ?? 0, best = compare(base);
        for (const option of OPTIONS[key]) {
          if (option === (s.policy[key] ?? 0)) continue;
          const val = compare(budget(s, { [key]: option }));
          if (val > best) { v = option; best = val; }
        }
        const result = { v, gain: best - compare(base) };
        cache.set(key, result);
        return result;
      };
      const key = track === 'schedule' ? regular : primary;
      const decision = pick(key);
      if (s.month >= 18) {
        const eligible = Object.keys(POLICY).filter((k) => !SWITCHES[k] || switchReady(s, k));
        const strong = !base.stop && eligible.some((k) => pick(k).gain >= 50000);
        for (const [label,keys] of [['regular',[regular]],['focus',[primary]],['both',[primary,secondary].filter(Boolean)]]) {
          const b = out[track][label] ??= { turns: 0, passed: 0, missed: 0 };
          b.turns++;
          if (keys.every((k) => pick(k).gain < 0.01)) { b.passed++; if (strong) b.missed++; }
        }
      }
      s = step(s, {[key]: decision.v}).state;
    }
    out[track === 'schedule' ? 'scores' : 'guided'].push(Math.round(finalScore(s).equityValue));
    out.exits += s.cash < 0;
  }
}
console.log(JSON.stringify(out, null, 2));
