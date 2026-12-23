import test from 'node:test';
import assert from 'node:assert/strict';
import { newExchange, newFoundry, step } from '../src/model/engine.js';
import { decisionTraces, exportRun, investmentEffect, readRun, replay, replayPath } from '../src/model/analysis.js';
import { exchangeFloor, fleetHourCost } from '../src/ui/exchange.js';
import { setLang, setStrings } from '../../../shared/i18n.js';
import { STRINGS } from '../src/strings.js';

setStrings(STRINGS);
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-5,`${x} ≠ ${y}`);
const moves={
  1:{rent:8,batchDeal:25,project:2},3:{burst:8,live:1},7:{rent:16},9:{burst:24},
  10:{project:5},13:{rent:40},14:{project:3},17:{burst:64},18:{project:4},20:{burst:24},21:{input:80},
  24:{buy:32,project:5},27:{effort:256},28:{effort:1024,output:110},30:{output:80},34:{input:65},
};
const game=n=>replay(newFoundry('play-83'),Array.from({length:n},(_,i)=>moves[i+1]||{}));

test('Prior edition remains independent. Lease liability, tariff details and busy-hour costs',()=>{
  const s=newFoundry('play-83'), prior=newExchange(s.seed);
  const old=step(prior,moves[1]).state;
  assert.deepEqual(readRun(exportRun(old)),old);
  assert.equal(JSON.parse(exportRun(old)).version,'12.0.0');
  assert.equal(replayPath(game(1),old),null);
  const r=step(s,{rent:8},true).report;
  const terms=fleetHourCost(s,r);
  near(terms.lease,r.rentCost);
  assert.equal(Math.round(12*terms.lease/100),1529);
  near(terms.hour(terms.cross)[1],terms.hour(terms.cross)[2]);
  for(const lang of ['ru','en']){
    setLang(lang);
    const html=exchangeFloor(s,r,{key:'rent'},null,'',lang,true);
    assert.match(html,/152[.,]9K/);
    assert.match(html,/M1–12/);
    assert.doesNotMatch(html,/Profit · low|Прибыль · спад|NaN|undefined/);
  }
});

test('Priority interrupts integration without losing work. Launch, upkeep and reporting use revised dates',()=>{
  const start=game(15);
  assert.equal(start.projects.at(-1).start,18);
  const diverted=step(start,{project:1}).state;
  assert.equal(start.projects.at(-1).start,18);
  assert.equal(diverted.projects.at(-2).start,20);
  assert.equal(diverted.projects.at(-1).start,18);
  const resumed=replay(diverted,[...diverted.history.map(r=>r.d),{},{},{},{}]);
  assert.equal(resumed.history[17].cacheReady,true);
  assert.equal(resumed.history[18].compressionReady,false);
  assert.equal(resumed.history[19].compressionReady,true);
  near(resumed.history[19].upkeep-resumed.history[18].upkeep,5900);
  assert.equal(investmentEffect(resumed,14).launch,20);
  assert.equal(investmentEffect(resumed,14,'project',15).launch,18);
  assert.deepEqual(readRun(exportRun(resumed)),resumed);
});

test('Decision history excludes future months, keeps the old tariff until revision, separates orders from recurring settings',()=>{
  const s=game(33);
  const tracks=decisionTraces(s), x=tracks.find(t=>t.id==='30-output');
  assert.deepEqual(x.points.map(p=>Math.round(p.profit/100)),[-26,58,131,196]);
  assert.deepEqual(x.alternative.history.slice(-4).map(r=>r.d.output),[110,110,110,110]);
  assert.equal(tracks.find(t=>t.id==='28-output').alternative.history.at(-1).d.output,80);
  const r=tracks.find(t=>t.id==='1-rent');
  assert.equal(r.alternative.history[6].d.rent,16);
  const hidden=tracks.find(t=>t.id==='20-burst');
  assert.equal(hidden.points[2].month,22);
  assert.ok(hidden.points[2].profit<0&&s.history[21].profit>s.history[20].profit);
  assert.ok(hidden.points[2].cloud<0&&hidden.points[2].revenue<0);
  near(x.total,x.points.reduce((v,p)=>v+p.profit,0));
  const next=step(s,moves[34]).state;
  assert.equal(decisionTraces(next).find(t=>t.id===x.id).points.length,5);
  assert.equal(decisionTraces(s).find(t=>t.id===x.id).points.length,4);
  const saved=readRun(exportRun(next));
  assert.deepEqual(decisionTraces(saved).find(t=>t.id===x.id).points,decisionTraces(next).find(t=>t.id===x.id).points);
  for(const [i,row] of next.history.entries()){
    near(row.cash,(i?next.history[i-1].cash:802000)+row.fcf+row.loan);
    near(row.profit,row.revenue-row.variable-row.fixed-row.upkeep-row.research-row.commercial-row.rentCost-row.support-row.dep-row.interest-row.tax);
    for(const w of row.windows)near(w.mix.reduce((v,n)=>v+n,0),w.used);
  }
});
