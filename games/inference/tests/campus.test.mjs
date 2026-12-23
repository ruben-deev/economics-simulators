import test from 'node:test';
import assert from 'node:assert/strict';
import { newCampus, newFoundry, step } from '../src/model/engine.js';
import { decisionTraces, exportRun, readRun, replay, replayPath } from '../src/model/analysis.js';
import { exchangeFloor, addedUtilization, newsRank14 } from '../src/ui/exchange.js';
import { setLang, setStrings } from '../../../shared/i18n.js';
import { STRINGS } from '../src/strings.js';

setStrings(STRINGS);
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-5,`${x} ≠ ${y}`);
// Actions from the UI walkthrough. No strategy search or access to future outcomes.
const choices={
  1:{rent:8,batchDeal:25,project:2},3:{burst:8,live:1},7:{rent:16,project:1},
  9:{burst:24,project:5},13:{rent:40,agent:1,project:3},16:{buy:16},18:{project:4},
  21:{project:5},25:{rent:40,effort:256},27:{agent:3,output:110},30:{output:80},
};
const at=n=>replay(newCampus('play-83'),Array.from({length:n},(_,i)=>choices[i+1]||{}));
const draw=(s,r,key,extra={},lang='ru')=>{
  setLang(lang);
  return exchangeFloor(s,r,{key,...extra},s.month?at(s.month-1):null,'',lang,true);
};

test('Same M1 volume, different lease exposure, marginal use and latency',()=>{
  const s=at(0);
  const a=step(s,{burst:8},true).report,b=step(s,{rent:8},true).report;
  near(a.filled,b.filled);
  assert.equal(a.filled.toFixed(1),'74.1');
  near(a.loss+b.loss,0);
  assert.equal(Math.round(a.segments[0].ttft),650);
  assert.equal(Math.round(b.segments[0].ttft),198);
  assert.equal(Math.round(b.rentCost*12/100),1529);
  near(addedUtilization(b).extra,2*b.utilization-1);
  near(addedUtilization(a).compute,addedUtilization(b).extra);
  assert.ok(addedUtilization(a).paid>addedUtilization(a).compute);
  for(const lang of ['ru','en']){
    const html=draw(s,b,'rent',{},lang);
    assert.match(html,/152[.,]9K/);
    assert.match(html,/480/);
    assert.match(html,/35[.,]0%/);
    assert.doesNotMatch(html,/undefined|NaN|Infinity/);
  }
});
test('Scope is based on the complete plan, including uninstalled GPUs and services',()=>{
  const s=at(12);
  const estimate=step(s,{project:3,agent:1,rent:40},true).report;
  const actual=step(s,choices[13]).report;
  assert.deepEqual(estimate.schedule,actual.schedule);
  const q=estimate.schedule.at(-1);
  assert.deepEqual(q.tests,['kernels','long']);
  assert.equal(q.start,18);
  const committed=step(s,{buy:40,agent:1}).state;
  const delayed=step(committed,{project:3}).state;
  assert.deepEqual(delayed.projects.at(-1).tests,q.tests);
  assert.equal(delayed.projects.at(-1).start,19);
  const running=step(s,{project:3}).state;
  const changed=step(running,{agent:1,rent:40}).state;
  assert.equal(changed.projects.at(-1).start,18);
  assert.deepEqual(step(changed).state.projects,changed.projects);
  assert.equal(running.projects.at(-1).start,16);
});
test('V3 migration interrupts decoder, preserves its work and charges the pairing only once',()=>{
  const s=at(20);
  assert.equal(s.projects.at(-1).start,24);
  const planned=step(s,choices[21],true).report;
  const actual=step(s,choices[21]).state;
  assert.deepEqual(actual.projects,planned.schedule);
  assert.deepEqual(actual.projects.slice(-2).map(p=>p.start),[30,26]);
  assert.deepEqual(actual.projects.at(-2).tests,['kernels','stream','precision','pair']);
  assert.deepEqual(step(actual).state.projects,actual.projects);
  assert.match(draw(s,planned,'project'),/M24 → M30/);
  const old=step(newFoundry(s.seed),choices[1]).state;
  assert.deepEqual(readRun(exportRun(old)),old);
  assert.equal(replayPath(actual,old),null);
  assert.deepEqual(readRun(exportRun(actual)),actual);
});
test('Dispatch conserves work and lost sales. A reversal gets a same-month map comparison',()=>{
  const s=at(31);
  for(const r of s.history){
    let loss=0;
    for(const w of r.windows){
      near(w.mix.reduce((a,b)=>a+b),w.used);
      near(w.asked.reduce((a,b)=>a+b),w.demand);
      near(w.used,w.base+w.burst);
      near(w.lost.reduce((a,b)=>a+b),w.loss);
      assert.ok(w.chain<=w.used+.0001);
      loss+=w.loss;
    }
    near(loss,r.loss);
    near(r.cash,(s.history[r.month-2]?.cash??802000)+r.fcf+r.loan);
    near(r.profit,r.revenue-r.variable-r.fixed-r.upkeep-r.research-r.commercial-r.rentCost-r.support-r.dep-r.interest-r.tax);
  }
  const t=decisionTraces(s).find(t=>t.id==='27-agent');
  assert.ok(t.flip14 && t.points.at(-1).profit<0 && t.points.at(-2).profit>0);
  assert.ok(newsRank14({...t,month:30},31)>newsRank14({...t,month:13,flip14:false,shock14:true},31));
  const r=step(s,{},true).report;
  assert.match(draw(s,r,'overview'),/data-x="trace-27-agent"/);
  const html=draw(s,r,'trace-27-agent',{trace:t.id,scene:'shadow'},'en');
  assert.match(html,/Actual − replay/);
  assert.match(html,/data-view="shadow"/);
  assert.doesNotMatch(html,/undefined|NaN|Infinity/);
});
