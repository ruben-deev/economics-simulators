import { SEEDS, runPolicy, line } from '../../../shared/tools/measure.js';
import { START, PROJECTS } from '../src/model/config.js';
import { createInitialState, step, finalScore, projectAvailable } from '../src/model/engine.js';
import { marketAt } from '../src/model/market.js';
import { pathToFileURL } from 'node:url';

export const LEGACY = {
  cloud: {
    portfolio: 3,
    billing: 0,
    night: 15,
    batchDeal: 25,
    service: 1,
    burst: 24,
    sales: 2,
    price: 1.1,
    own: 0,
    tech: [5, 2, 1],
  },
  fleet: {
    portfolio: 3,
    billing: 1,
    night: 15,
    batchDeal: 25,
    service: 1,
    burst: 24,
    sales: 1,
    price: 1,
    own: 1,
    tech: [5, 2, 4],
  },
  pro: {
    portfolio: 2,
    billing: 1,
    night: 15,
    batchDeal: 25,
    service: 1,
    burst: 24,
    sales: 2,
    price: 1.1,
    own: 0.5,
    tech: [5, 2, 4],
  },
};
// These operators have the same menu of tariffs and engineering projects.
// Each candidate tariff is evaluated with its own peak capacity plan.
// Keeping the 3.0 definitions above makes the original audit reproducible.
const flexible = { ...LEGACY.cloud, adaptive: true, tech: [5, 2, 4, 1], price: 1, burst: 64 };
export const ANCHORS = {
  cloud: { ...flexible, own: 0 },
  fleet: { ...flexible, own: 1 },
  pro: { ...flexible, own: 0.5, portfolio: 2 },
};
const nearest = (n) =>
  [35, 50, 65, 80, 90, 100, 110, 125, 145, 170, 200].sort((a, b) => Math.abs(a - n) - Math.abs(b - n))[0];

export function play(seed, a) {
  let s = createInitialState(seed);
  while (!s.done) {
    const m = marketAt(seed, s.month + 1, true);
    const price = nearest(m.index * 100 * a.price);
    const project =
      a.tech.find(
        (n) =>
          (!a.adaptive || n !== 1 || m.industry.reuse > 0.65) &&
          projectAvailable(s, Object.keys(PROJECTS)[n - 1], m),
      ) || 0;
    // Size each candidate for its own forecast peak. A tariff change
    // affects workload as well as revenue. Never look at realised demand.
    const provision = (input, billing) => {
      const d = { ...a, input, output: price, project, billing };
      const r = step(s, d, true).report;
      const peak = Math.max(...r.windows.map((w) => w.demand));
      const gap = (peak * 0.91 - r.capacity) / (m.speed * 180);
      if (gap > 5 && !s.fleet.some((x) => x.start > m.month)) {
        const blocks = Math.min(64, Math.ceil(gap / 8) * 8);
        d.buy =
          s.month < 26 && a.own && s.cash > 800000 + blocks * m.unit * a.own
            ? Math.min(blocks, Math.max(8, Math.round((blocks * a.own) / 8) * 8))
            : 0;
        d.rent = blocks - d.buy;
      }
      return { d, report: d.buy || d.rent ? step(s, d, true).report : r };
    };
    let choice = provision(price, a.billFor ? a.billFor(m.industry) : a.billing);
    if (a.adaptive && !a.fixedRate) {
      for (const input of new Set([price, nearest(price * 0.85), nearest(price * 1.18)]))
        for (const billing of [0, 1]) {
          if (input === price && billing === a.billing) continue;
          const trial = provision(input, billing);
          if (trial.report.profit > choice.report.profit) choice = trial;
        }
    }
    const {
      d,
      report: { cash },
    } = choice;
    if (cash < 350000) d.loan = 500000;
    else if (s.debt > 0 && cash > 1100000) d.loan = -500000;
    s = step(s, d).state;
  }
  return s;
}
export function measure(anchors = ANCHORS, seeds = SEEDS) {
  return Object.fromEntries(
    Object.entries(anchors).map(([k, a]) => [k, runPolicy((seed) => finalScore(play(seed, a)), seeds)]),
  );
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const seeds = process.argv.includes('--holdout')
    ? Array.from({ length: 144 }, (_, i) => 'holdout-' + i)
    : SEEDS;
  const results = measure(ANCHORS, seeds);
  for (const [k, r] of Object.entries(results)) console.log(line(k, r, START));
  console.log(
    'Лидерство',
    Object.fromEntries(
      Object.entries(results).map(([k, r]) => [
        k,
        r.scores.filter((x, i) => x === Math.max(...Object.values(results).map((b) => b.scores[i]))).length,
      ]),
    ),
  );
}
