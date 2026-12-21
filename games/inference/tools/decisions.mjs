// node games/inference/tools/decisions.mjs 240 audit-six
// The same strategy apart from its billing rule. No future order draws.
import { play, ANCHORS } from './anchors.mjs';
import { finalScore } from '../src/model/engine.js';
import { pathToFileURL } from 'node:url';

export function thresholds(n, prefix) {
  const limits = Array.from({length:11}, (_, i) => i/10);
  const counters = limits.map(threshold => ({ threshold, above:0, close:0, exits:0 }));
  const switches = [];
  const score = s => Math.round(finalScore(s).equityValue);
  for (let i=0; i<n; i++) {
    const seed = prefix === 'audit-six' ?
      prefix + (i<120?'-a-':'-b-') + (i%120+1) : prefix + '-' + (i+1);
    const runs = Object.keys(ANCHORS).map(k => play(seed,ANCHORS[k]));
    const best = Math.max(...runs.map(score));
    const h = runs[1].history;
    switches.push(h.filter((r,j) => j && r.d.billing !== h[j-1].d.billing).length);
    for (const row of counters) {
      const s = play(seed, {...ANCHORS.fleet, fixedRate:true,
        billFor:industry => +(industry.automation >= row.threshold)});
      row.above += score(s) > best;
      row.close += score(s) >= .95*best;
      row.exits += s.cash < 0;
    }
  }
  switches.sort((a,b)=>a-b);
  return { prefix, n, medianSwitches:(switches[Math.floor(n/2)]+switches[Math.floor((n-1)/2)])/2, counters };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  console.log(JSON.stringify(thresholds(Number(process.argv[2] || 24),process.argv[3] || 'check-seven')));
