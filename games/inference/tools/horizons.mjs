// Fixed before looking at results. All managers start identically, revisit
// only the same prices and cloud caps at M4, M7, ... and see public data.
import { pathToFileURL } from 'node:url';
import { createInitialState, step, finalScore } from '../src/model/engine.js';
import { START } from '../src/model/config.js';
import { budget } from '../src/model/analysis.js';

const prices = [100,90,80,65,110];
const caps = [24,8,64];
export const grid = prices.flatMap(price => caps.map(burst => ({input:price,output:price,burst})));
const cloudOnly = caps.map(burst=>({burst}));

export function choose(s, horizon, menu=grid) {
  const forecasts = menu.map(d => ({ d, f:budget(s,d,horizon,true) }));
  // Avoid a forecast forced sale. If every plan fails, delay the sale,
  // then choose the best remaining cash position.
  forecasts.sort(({f:a},{f:b})=> a.stop !== b.stop ? Number(a.stop)-Number(b.stop) :
    a.stop ? b.rows.length-a.rows.length || b.minCash-a.minCash : b.profit-a.profit);
  return forecasts[0].d;
}

export function quarter(seed, horizon, menu=grid) {
  let s = createInitialState(seed);
  while (!s.done) {
    const d = !s.month ? {project:2,burst:24}
      : horizon && s.month%3===0 ? choose(s,horizon,menu) : {};
    s = step(s,d).state;
  }
  return {value:finalScore(s).equityValue, alive:s.cash>=0 && s.month===36};
}

const median = values => {
  const v=values.slice().sort((a,b)=>a-b);
  return (v[Math.floor(v.length/2)] + v[Math.floor((v.length-1)/2)])/2;
};
export function compare(prefix,n=100) {
  const keys=['fixed','cloud','m1','m3','m6','m12'];
  const runs=Array.from({length:n},(_,i)=>{
    const seed=prefix+(i+1);
    return {seed, fixed:quarter(seed,0), cloud:quarter(seed,1,cloudOnly),
      ...Object.fromEntries([1,3,6,12].map(h=>['m'+h,quarter(seed,h)]))};
  });
  const result=keys.map(k=>{
    const count=f=>runs.filter(f).length;
    return {plan:k, median:Math.round(median(runs.map(r=>r[k].value))),
      alive:count(r=>r[k].alive), aboveStart:count(r=>r[k].value>START),
      beatsFixed:count(r=>r[k].value>r.fixed.value),
      beatsOne:count(r=>r[k].value>r.m1.value),tiesOne:count(r=>r[k].value===r.m1.value),
      pairedDelta:Math.round(median(runs.map(r=>r[k].value-r.m1.value)))};
  });
  return {prefix,n,result};
}
if(process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  for(const prefix of ['audit-','horizon92-'])console.log(JSON.stringify(compare(prefix)));
