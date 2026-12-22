// Run from the repository root. Supply a checkout of 9.3.0 with --before.
// Example: node games/inference/tools/independence.mjs --before /tmp/v930 --markets 32
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createInitialState, step, finalScore, projectAvailable } from '../src/model/engine.js';
import { budget } from '../src/model/analysis.js';
import { OPTIONS, SWITCHES, PROJECTS, switchReady } from '../src/model/config.js';
import { agendaFor } from '../src/ui/guide.js';

const openings = {
  cloud:[{burst:24},{night:15},{project:2},{},{}],
  unchanged:[{},{},{},{},{}],
};
const arg = (key,d) => process.argv.includes('--'+key) ? process.argv[process.argv.indexOf('--'+key)+1] : d;
const measure=arg('measure','profit');
if (!['profit','value'].includes(measure)) throw Error('Expected --measure profit or value');
const score = f => f.stop ? -1e12 + f.minCash : f[measure];
function pick(s,keys) {
  const b = budget(s,{}), r=b.rows[0];
  let gain=score(b),plan={};
  for (const k of keys) {
    if ((SWITCHES[k] && !switchReady(s,k)) || (k==='deal' && s.deal?.end>=r.month)) continue;
    for (const v of OPTIONS[k]) {
      if (v===(s.policy[k]??0)) continue;
      if (k==='project' && v && !projectAvailable(s,Object.keys(PROJECTS)[v-1],r.market)) continue;
      if (k==='loan' && (v<0 ? !s.debt : s.debt>=2400000)) continue;
      const f=budget(s,{[k]:v});
      if (score(f)>gain+.000001) { gain=score(f);plan={[k]:v}; }
    }
  }
  return plan;
}

function run(seed,opening,themes) {
  let s=createInitialState(seed);
  const moves=[];
  while(!s.done) {
    const d=s.month<5 ? openings[opening][s.month] : pick(s,themes(s));
    moves.push(d);
    s=step(s,d).state;
  }
  return {value:finalScore(s).equityValue,survived:s.cash>=0 && s.month===36,moves};
}
const median = values => {
  const a=values.slice().sort((x,y)=>x-y);
  return a.length ? (a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2 : null;
};
function summarize(rows) {
  const all=rows.filter(x=>x.all);
  return Object.fromEntries(Object.keys(rows[0]).filter(k=>k!=='seed').map(k=>{
    const paired=all.filter(x=>x.all.value>0);
    return [k,{median:Math.round(median(rows.map(x=>x[k].value))),
      survived:rows.filter(x=>x[k].survived).length,
      at90:paired.filter(x=>x[k].value>=.9*x.all.value).length, denominator:paired.length,
      same:paired.filter(x=>x[k].value===x.all.value).length,
      medianPercent:paired.length?+(100*median(paired.map(x=>x[k].value/x.all.value))).toFixed(1):null}];
  }));
}

const before=arg('before',null);
const release = file=>import(pathToFileURL(resolve(before,'games/inference/src/'+file)));
if (before && (await release('model/config.js')).VERSION!=='9.3.0') throw Error('Expected the 9.3.0 source tree');
const prev=before ? (await release('ui/guide.js')).agendaFor : null;
const strategies={
  all:()=>Object.keys(OPTIONS), old:s=>[prev(s).primary], calendar:s=>[prev(s).regular],
  // A small, independent watch list using only the player's opening forecast.
  investigate:s=>{
    const {primary,secondary}=agendaFor(s);
    const r=step(s,{},true).report;
    const capacity=r.loss>1 || r.utilization>.85 || r.standby+r.cloudCost>.1*r.revenue;
    const growth=capacity ? (r.pendingUnits?'burst':'buy') : 'sales';
    const pricing=r.promptBill>=r.outputBill?'input':'output';
    return [...new Set([primary,secondary,growth,pricing,'project'].filter(Boolean))];
  },
  primary:s=>[agendaFor(s).primary], both:s=>[agendaFor(s).primary,agendaFor(s).secondary].filter(Boolean)
};
const count=+arg('markets',32), prefix=arg('prefix','audit-');
const kinds=arg('strategies',before?'all,old,calendar,primary,both,investigate':'all,primary,both,investigate').split(',');
if (!before && kinds.some(k=>k==='old'||k==='calendar')) throw Error('Use --before with a 9.3.0 checkout');
const opening=arg('opening','cloud');
// Hold the company fixed as well as the market. Replay the all-controls
// trajectory and count which menus contain its chosen edit in M6–30.
// Exclude unchanged months: doing nothing is possible in every menu.
function overlap(rows) {
  const hits={turns:0,edits:0,old:0,primary:0,both:0};
  for (const {seed,all} of rows) {
    let s=createInitialState(seed);
    for(const d of all.moves.slice(0,30)) {
      if(s.month>=5) {
        hits.turns++;
        const key=Object.keys(d)[0];
        if (key) {
          hits.edits++;
          for (const k of ['old','primary','both']) if(strategies[k](s).includes(key)) hits[k]++;
        }
      }
      s=step(s,d).state;
    }
  }
  return hits;
}

const rows=arg('read',null) ? JSON.parse((await import('node:fs')).readFileSync(arg('read'))) :
  Array.from({length:count},(_,i)=>{
  const seed=prefix+(i+1);
  return {seed,...Object.fromEntries(kinds.map(k=>[k,run(seed,opening,strategies[k])]))};
});
if(arg('out',null)) (await import('node:fs')).writeFileSync(arg('out'),JSON.stringify(rows));
console.log(JSON.stringify({opening,prefix,count:rows.length,measure,results:summarize(rows)}));
if (before && rows[0].all && process.argv.includes('--overlap')) console.log(JSON.stringify(overlap(rows)));
