// Run from the repository root with "node games/inference/tools/choices.mjs [count] [prefix]".
// Every experiment starts at the same state and keeps later orders fixed.
import { play, ANCHORS } from './anchors.mjs';
import { createInitialState, step, finalScore } from '../src/model/engine.js';
import { replay } from '../src/model/analysis.js';
import { switchReady } from '../src/model/config.js';

const count = Number(process.argv[2] || 120);
const prefix = process.argv[3] || 'choices-5-';
// Locked before the 5.0 trials, fitted only on the earlier audit's 24
// training codes. It reads no prices, traffic, launches or cash.
function fixedSchedule(seed) {
  return replay(
    seed,
    Array.from({ length: 36 }, (_, i) => {
      const m = i + 1;
      return {
        input: m < 12 ? 80 : m < 25 ? 65 : 50,
        output: m < 12 ? 90 : m < 25 ? 65 : 50,
        billing: 1,
        night: 0,
        batchDeal: 25,
        service: 1,
        burst: 64,
        sales: 2,
        portfolio: 3,
        project: { 1: 2, 2: 1, 3: 4, 10: 5, 24: 5 }[m] || 0,
        rent: { 7: 64, 13: 64, 19: 32, 25: 64, 31: 64 }[m] || 0,
      };
    }),
  );
}
const stats = {
  calendarWins: 0,
  calendarSales: 0,
  leaders: [0, 0, 0],
  offers: 0,
  profit: [0, 0, 0, 0, 0],
  equity: [0, 0, 0, 0, 0],
  lowBid: [0, 0, 0],
  highBid: [0, 0, 0],
  service: [0, 0, 0],
  retained: [0, 0, 0],
  bestMonthly: [0, 0, 0],
  changedService: 0,
  caching: 0,
  reverse: 0,
  turnOff: 0,
  viable: 0,
  first: {},
};
const score = (s) => finalScore(s).equityValue;
const best = (xs) => xs.indexOf(Math.max(...xs));
const won = (xs, x) => xs[best(x)]++;
for (let i = 1; i <= count; i++) {
  const seed =
    prefix === 'audit4' ? (i <= 120 ? 'control-four-' + i : 'verify-four-' + (i - 120)) : prefix + i;
  const fleet = play(seed, ANCHORS.fleet);
  const variants = [0, 1, 2].map((service) => play(seed, { ...ANCHORS.fleet, service }));
  const plans = fleet.history.map((x) => x.d);
  won(stats.service, variants.map(score));
  won(
    stats.retained,
    [0, 1, 2].map((service) =>
      score(
        replay(
          seed,
          plans.map((d) => ({ ...d, service })),
        ),
      ),
    ),
  );
  const players = { fleet, cloud: play(seed, ANCHORS.cloud), pro: play(seed, ANCHORS.pro) };
  const values = Object.values(players).map(score);
  const fixed = fixedSchedule(seed);
  if (score(fixed) > Math.max(...values)) stats.calendarWins++;
  if (fixed.cash < 0) stats.calendarSales++;
  values.forEach((v, j) => {
    if (v === Math.max(...values)) stats.leaders[j]++;
  });
  for (const [k, run] of Object.entries({ ...players, priority: variants[2] })) {
    let s = createInitialState(seed);
    const plan = run.history.map((x) => x.d);
    let useful = false,
      flip = false,
      active = false;
    const seen = new Set();
    for (let j = 0; j < plan.length; j++) {
      const d = plan[j],
        turn = step(s, d);
      if (k === 'fleet') {
        const options = [0, 1, 2].map((service) => step(s, { ...d, service }, true).report.profit);
        const choice = best(options);
        stats.bestMonthly[choice]++;
        if (j >= 18) seen.add(choice);
        if (switchReady(s, 'caching')) {
          active = true;
          const diff = (forecast) =>
            step(s, { ...d, caching: 1 }, forecast).report.cm -
            step(s, { ...d, caching: 0 }, forecast).report.cm;
          if (diff(true) > 5000 && diff(false) > 0) useful = true;
          if (diff(true) < -5000 && diff(false) < 0) {
            stats.turnOff++;
            if (useful) flip = true;
          }
        }
      }
      if (j % 6 === 0 && plan.length >= j + 6) {
        const outcomes = [0, 1, 2, 3, 4].map((deal) => {
          let x = s,
            profit = 0;
          for (let t = j; t < j + 6 && !x.done; t++) {
            const result = step(x, { ...plan[t], deal: t === j ? deal : 0 });
            profit += result.report.profit;
            x = result.state;
          }
          return { profit, value: score(x), sale: x.cash < 0 };
        });
        if (outcomes.every((x) => !x.sale)) {
          const p = best(outcomes.map((x) => x.profit));
          stats.offers++;
          stats.profit[p]++;
          won(
            stats.equity,
            outcomes.map((x) => x.value),
          );
          const rate = turn.report.market.reserveRate;
          if (rate < 1 || rate > 1.2) stats[rate < 1 ? 'lowBid' : 'highBid'][p === 0 ? 0 : p < 3 ? 1 : 2]++;
          stats.first[p] ??= {
            seed,
            k,
            month: j + 1,
            rate,
            delta: Math.round(outcomes[p].profit - outcomes[0].profit),
          };
        }
      }
      s = turn.state;
    }
    if (k === 'fleet') {
      if (active) stats.caching++;
      if (flip) stats.reverse++;
      if (seen.size > 1) stats.changedService++;
      if (s.cash >= 0) stats.viable++;
    }
  }
}
console.log(JSON.stringify({ prefix, count, ...stats }, null, 2));
