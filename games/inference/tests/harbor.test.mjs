import test from 'node:test';
import assert from 'node:assert/strict';
import { setLang, setStrings } from '../../../shared/i18n.js';
import { STRINGS } from '../src/strings.js';
import { newCampus, step } from '../src/model/engine.js';
import { decisionTraces, exportRun, readRun, valueBridge } from '../src/model/analysis.js';
import { harborData } from '../src/ui/campus.js';
import { exchangeFloor, newsRank14, poolSplit14 } from '../src/ui/exchange.js';
import { rematchBridge } from '../src/ui/journey.js';

setStrings(STRINGS);
const near=(a,b)=>assert.ok(Math.abs(a-b)<.00001);
const sum=a=>a.reduce((x,y)=>x+y,0);

test('Only the displayed plan can settle. Comparison shows each pending item and its lease terms',()=>{
  const s=newCampus('play-83');
  const r=step(s,{rent:8,night:15},true).report;
  const draw=scene=>exchangeFloor(s,r,{key:'edits',scene},null,'','ru',true);
  setLang('ru');
  const base=draw('base'),plan=draw('plan');
  assert.match(base,/8 GPU<\/b>/);
  assert.match(plan,/16 GPU<\/b>/);
  assert.match(base,/152,9K/);
  assert.doesNotMatch(base,/data-action="play"/);
  assert.match(base,/data-scene="plan" class="xplay return141"/);
  assert.match(plan,/data-action="play"/);
  for(const view of [base,plan]){
    for(const k of ['night','rent'])assert.ok(view.includes('data-x="undo:'+k+'"'));
    assert.match(view,/data-action="reset"/);
    assert.equal(view.match(/class="pair141"/g).length,4);
  }
  const after=step(s,r.d).state;
  const t=decisionTraces(after)[0],next=step(after,{},true).report;
  for(const scene of ['last','shadow']){
    const html=exchangeFloor(after,next,{key:'trace-'+t.id,scene,trace:t.id},s,'','en',true);
    assert.doesNotMatch(html,/data-action="play"/);
  }
});

test('Compare production to requested work, excluding unproductive cloud hours and pending GPUs',()=>{
  const r=step(newCampus('play-83'),{burst:8,buy:16},true).report;
  const data=harborData(r);
  assert.ok(data.paid>data.cloud);
  assert.equal(data.banks.find(b=>b.type===2).date,3);
  for(const w of r.windows){
    const split=poolSplit14(r,w);
    near(split[0],w.base);
    near(split[1],0);
    near(split[2],w.burst);
    near(sum(split),sum(w.asked));
  }
  // 8 G1 GPUs owned and 8 G2 leased do not supply identical throughput.
  const mixed={banks:[{type:0,gen:1,units:8},{type:1,gen:2,units:8}]};
  const parts=poolSplit14(mixed,{capacity:1440*2.76,base:276,burst:5,demand:297,used:281});
  [100,176,5,16].forEach((v,i)=>near(parts[i],v));
});

test('A widening, correctable loss beats a minor reversal. Repeats lose prominence and new gains also count',()=>{
  const frame={revenue:2200000,profit:620000};
  const event=(month,values,flip14=false)=>({month,flip14,alternative:{month:32},active:true,
    total:sum(values),points:values.map(profit=>({profit}))});
  const price=event(30,[-68000,-130000,-157000]);
  const minor=event(12,[-1000,-1000,10000],true);
  const score=(a,n=0)=>newsRank14(a,32,frame,n);
  assert.ok(score(price,2)>score(minor));
  assert.ok(score(event(30,[68000,130000,157000]),2)>score(minor));
  assert.ok(score(price,2)<score(price));
  assert.equal(score({...price,gap:'live'}),0);
});

test('An imported 14.0 run retains its entire history and the valuation bridge reconciles',()=>{
  const s=newCampus('play-83');
  const {state:one,report:a}=step(s,{rent:8});
  const b=step(s,{burst:8}).report;
  for(const version of ['14.0.0','14.1.0']) {
    const previous=JSON.stringify({...JSON.parse(exportRun(one)),version});
    assert.deepEqual(readRun(previous),one);
  }
  near(sum(Object.values(valueBridge(b,a))),a.equityValue-b.equityValue);
  for(const l of ['ru','en']){
    setLang(l);
    const html=rematchBridge(a,b);
    assert.match(html,/EBIT/);
    assert.doesNotMatch(html,/undefined|NaN|Infinity/);
  }
});

test('Current-month earnings and rejected sales are distinct on pilot-debut-1',()=>{
  const s=newCampus('pilot-debut-1');
  setLang('ru');
  for(const [key,n,profit] of [['burst',0,6160],['rent',8,4631],['burst',4,9648]]){
    const r=step(s,{[key]:n},true).report;
    assert.equal(Math.round(r.profit),profit);
    const html=exchangeFloor(s,r,{key},null,'','ru',true).replace(/\s/g,'');
    assert.ok(html.includes('Чистаяприбыль')&&html.includes('$'+profit));
    if(n===8)assert.ok(html.includes('Отказовменьше'));
  }
});
