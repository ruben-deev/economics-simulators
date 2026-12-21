import { play, ANCHORS } from './anchors.mjs';
import { marketAt } from '../src/model/market.js';
import { step, createInitialState, finalScore } from '../src/model/engine.js';
import { OPTIONS } from '../src/model/config.js';
import { pathToFileURL } from 'node:url';

// A fixed route over 36 months, or a fresh quote at a specific position.
// Neither search uses realised demand to make a decision.
export function race(seed, sales = 2, own = 1) {
  return OPTIONS.portfolio.map(portfolio => {
    const s = play(seed, { ...ANCHORS.fleet, own, sales, portfolio });
    return Math.round(finalScore(s).equityValue);
  });
}
export function quotes(s) {
  return OPTIONS.portfolio.map(portfolio => {
    let best = -Infinity;
    for (const input of OPTIONS.input) for (const output of OPTIONS.output)
      for (const sales of OPTIONS.sales) for (const billing of OPTIONS.billing) {
        const {report:r} = step(s, { portfolio, input, output, sales, billing }, true);
        if (r.cash >= 0) best = Math.max(best, r.profit);
      }
    return Math.round(best);
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // CSV fields: seed, launch segment, strictest requirement, routine share
  // (M1/M18/M36), equity by route (grid: M1 profit), winning route index.
  const [, , prefix = 'routes-nine', n = 80, start = 1, mode = 'race', own = '1'] = process.argv;
  if (!['race','retail','grid'].includes(mode) || ![0, 0.5, 1].includes(+own))
    throw new Error('Expected race|retail|grid and a purchase share of 0, 0.5 or 1');
  for (let i = +start; i < +start + +n; i++) {
    const seed = prefix + '-' + i;
    const m = marketAt(seed, 36, true), wave = m.rows.findIndex(r=>r.launch);
    const scores = mode === 'grid' ? quotes(createInitialState(seed)) : race(seed, mode === 'retail' ? 1 : 2, +own);
    console.log([seed, wave, m.rows[wave].threshold, ...[1,18,36].map(month=>marketAt(seed,month,true).industry.routine.toFixed(3)), ...scores, scores.indexOf(Math.max(...scores))].join(','));
  }
}
