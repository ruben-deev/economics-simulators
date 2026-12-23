import test from 'node:test';
import assert from 'node:assert/strict';
import { setLang, setStrings } from '../../../shared/i18n.js';
import { STRINGS } from '../src/strings.js';
import { newLab, newExchange, newFoundry, step } from '../src/model/engine.js';
import { replay, exportRun, readRun, replayPath, investmentEffect } from '../src/model/analysis.js';
import { exchangeOptions, exchangeCalendar, basketTest, dispatchCases, closingFacts, exchangeFloor, exchangeReports } from '../src/ui/exchange.js';
import { available } from '../src/model/growth.js';
setStrings(STRINGS);
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-5,`${x} ≠ ${y}`);
const edits={1:{rent:8,batchDeal:25,project:2},3:{burst:8,live:1},7:{rent:16},10:{project:5},11:{project:1},13:{rent:40,project:3},15:{portfolio:3},16:{agent:1},17:{project:4},18:{billing:1,rent:48},22:{night:15},24:{buy:64,project:5},25:{effort:256},27:{agent:3},30:{agent:6},31:{input:65,output:65},34:{output:100,burst:24,agent:3}};
const moves=Array.from({length:36},(_,i)=>edits[i+1]||{});
test('Opening decisions coexist. Saved 11.2 positions retain their own rules.',()=>{
  const s=newExchange('play-83'),old=newLab(s.seed);
  const a=step(s,moves[0],true).report;
  for(const k of ['input','output','night','batchDeal','burst','service','rent','buy','project','loan'])assert(available(s,k),k);
  for(const k of ['live','agent','corp','billing','effort'])assert(!available(s,k),k);
  assert.deepEqual(exchangeOptions(s,a,'project'),[0,2]);
  assert(!available(old,'rent'));
  const prev=step(old,moves[0]).state;
  assert.equal(prev.history[0].d.rent,0);
  assert.deepEqual(readRun(exportRun(prev)),prev);
  assert.equal(replayPath(s,prev),null);
  const events=exchangeCalendar(s,a);
  assert(events.some(x=>x.key==='rent'&&x.date===13));
  assert(events.some(x=>x.key==='project'&&x.date===3));
  assert(events.some(x=>x.key==='seg2'&&x.date===9));
  const publicNotice=replay(s,moves.slice(0,5));
  const signals=exchangeCalendar(publicNotice,step(publicNotice,{},true).report);
  assert(signals.some(x=>x.key==='seg3'&&x.date===11&&x.detail.includes('47%')));
  const [lhs,rhs]=basketTest(s,a);
  near(lhs.solved,rhs.solved);
  near(lhs.bill,rhs.bill);
  assert(rhs.work<lhs.work);
  near(rhs.latency-lhs.latency,90);
  assert.deepEqual(dispatchCases(s,a).cases.map(x=>x.cash),['soft','rush'].map(kind=>step(s,moves[0],kind).report.cash));
  assert.equal(s.month,0);
});
test('The same combination of batching and an interactive service reverses rank across markets',()=>{
  const values=code=>[0,1,2,3].map(mask=>{
    const a=replay(newFoundry(code),[{rent:8,batchDeal:25,project:mask&1?2:0},{},{burst:8,live:mask&2?1:0},{},{},{}]);
    return Math.round(a.history.at(-1).equityValue);
  });
  assert.deepEqual(values('play-83'),[5246719,5102963,4825401,5558763]);
  assert.deepEqual(values('play-34'),[3756842,3057969,3386655,2843958]);
});
test('Actual results, cash, physical loads, launches and alternative histories stay separate',()=>{
  let s=newExchange('play-83');
  for(const [i,d] of moves.entries()){
    const prior=s;
    const {state,report:r}=step(s,d);
    s=state;
    for(const w of r.windows)near(w.mix.reduce((a,b)=>a+b,0),w.used);
    near(r.segments.reduce((a,b)=>a+b.cm,0),r.cm);
    near(r.cash,prior.cash+r.fcf+r.loan);
    const f=closingFacts(s,prior);
    near(f.delta,r.profit-step(prior,{}).report.profit);
    if(i===14)assert(f.opened.some(x=>x.key==='agent'));
    if(i===21)assert(f.estimate<0&&f.delta>0);
    if(i===26)assert(r.products.chain.cm>r.cm-f.baseline.cm&&f.delta>0);
    if(i===29)assert(f.delta<0);
    if(i===30)assert(r.filled>f.baseline.filled&&f.delta<0);
    if([5,14,24,33].includes(i)){
      const rebuilt=readRun(exportRun(s));
      assert.deepEqual(investmentEffect(s,1),investmentEffect(rebuilt,1));
    }
  }
  assert.equal(Math.round(s.history.at(-1).equityValue),49703738);
  assert.deepEqual(readRun(exportRun(s)),s);
});
test('Both languages render trading, project, product and reporting surfaces without a recommended lever',()=>{
  for(const lang of ['ru','en']){
    setLang(lang);
    for(const n of [1,6,15,25,34]){
      const prior=replay(newExchange('play-83'),moves.slice(0,Math.max(0,n-2)));
      const s=n===1?prior:step(prior,moves[n-2]).state;
      const r=step(s,moves[n-1],true).report;
      const check=html=>{
        assert(!/(?:undefined|NaN|\[object Object\]|>seg\d |data-topic=|data-pick=)/.test(html),n+' '+lang+' '+html.match(/.{0,50}(?:undefined|NaN|\[object Object\]|>seg\d ).{0,45}/)?.[0]);
      };
      for(const key of ['project','test','seg0','seg3','events','fleet','price','products','cash','trial','risk','value',...(s.month?['month']:[])]){
        const html=exchangeFloor(s,r,{key},prior,'',lang,true);
        assert.equal(html.match(/class="xzone"/g).length,4);
        check(html);
      }
      if(n===34)for(const report of ['pnl','load','market','units','bridge','invest','value'])check(exchangeReports(s,{report}));
    }
  }
});
