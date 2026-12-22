import test from 'node:test';
import assert from 'node:assert/strict';
import { newLab, step, finalScore } from '../src/model/engine.js';
import { exportRun, readRun, replay, replayPath, investmentEffect, factors } from '../src/model/analysis.js';
import { marketRows } from '../src/model/market.js';
import { chainMarket } from '../src/model/lab.js';
import { totalOf } from '../src/model/config.js';
import { control, run } from '../tools/lab-strategies.mjs';
import { agendaFor, brief } from '../src/ui/guide.js';
import { investmentTrail } from '../src/ui/desk.js';
import { seconds, labPanel, workloadDelta } from '../src/ui/lab.js';
import { setLang, setStrings } from '../../../shared/i18n.js';
import { STRINGS } from '../src/strings.js';

setStrings(STRINGS);
const near = (x,y)=>assert.ok(Math.abs(x-y)<1e-6,`${x} ≠ ${y}`);
const start = (seed,months,old=false)=>{
  let state=newLab(seed,old);
  while(!state.done && state.month<months) state=step(state,control(state.month+1)).state;
  return state;
};

test('11.0 imports retain their exact economics through replay, saves and alternatives',()=>{
  const past=start('2026-w52',36,true), current=start('2026-w52',36);
  assert.equal(Math.round(finalScore(past).equityValue),12368111);
  assert.equal(JSON.parse(exportRun(past)).version,'11.0.0');
  assert.deepEqual(readRun(exportRun(past)),past);
  assert.equal(replayPath(past,current),null);
  for(const seed of ['2026-w52','play-48','stereo-a']) {
    assert.deepEqual(start(seed,22,true).history,start(seed,22).history);
  }
  for(const n of [0,12,22,29,30,35])for(const full of [past,current]){
    const log=JSON.parse(exportRun(full)); log.moves=log.moves.slice(0,n);
    let s=readRun(JSON.stringify(log));
    while(!s.done)s=step(s,control(s.month+1)).state;
    assert.deepEqual(s,full);
  }
  const s=start('2026-w52',29,true);
  for(const billing of [0,1]){
    const [a,b]=[3,6].map(agent=>step(s,{billing,agent},true).report);
    const change=workloadDelta(b,a,'agent');
    if(!billing)assert.deepEqual([change.cm,change.other].map(Math.round),[66991,-82935]);
    assert.equal(Math.round(change.net),billing?28583:-12596);
  }
});

test('Three vendors and unconverted orders clear each cohort once, even when our service is closed',()=>{
  for(const seed of ['play-5','play-25','play-6','2026-w52']) {
    const s=start(seed,29);
    for(const billing of [0,1])for(const agent of [0,1,3,6]){
      const r=step(s,{agent,billing,night:45,batchDeal:25,deal:3},true).report;
      const {offers,rows}=marketRows(s,r.market,r.d,r.tech,r.generation,r.deal);
      const [short,long]=chainMarket(r.market);
      const {routine,automation}=r.market.industry;
      near(3*short.pool+6*long.pool,.8*r.market.rows[3].volume*(.54+1.44*automation)*(1-.55*routine));
      for(const [i,o] of offers.entries()){
        if(!o.awards)continue;
        const regular=rows.filter(x=>x.i===i&&!x.kind&&!x.reserved);
        near(totalOf(regular,x=>x.tasks),o.demand+o.added);
        near(totalOf(regular,x=>x.tasks*x.mix),(o.demand+o.added)*o.resultShare);
        let replaced=0;
        for(const a of o.awards){
          near(a.pool,a.won+a.idle+a.rivals[0]+a.rivals[1]);
          assert.ok(a.pool>=a.won && a.won>=a.fresh && a.fresh>=0);
          assert.ok(a.rivals.every(x=>x>=0));
          if(i===3 && agent!==a.steps)near(a.won,0);
          replaced+=a.displaced;
        }
        const rest=o.regular-o.demand-o.contracted-o.rivals[0]-o.rivals[1]-replaced;
        assert.ok(rest>=-1e-6);
        near(totalOf(rows.filter(x=>x.i===i&&x.kind),x=>x.tasks),totalOf(o.awards,x=>x.won));
      }
      near(totalOf(factors(s.history.at(-1),r),x=>x.delta),r.profit-s.history.at(-1).profit);
      near(r.cash,s.cash+r.fcf+r.loan);
      near(r.cm,r.revenue-r.variable);
      near(r.prefill+r.decode,totalOf(r.windows,w=>w.used));
      near(r.contractWork,r.segments[1].tasks-offers[1].demand-offers[1].added-totalOf(offers[1].awards,a=>a.won));
    }
  }
});
test('Rival economics respond this month without changing the technology or redrawing the market',()=>{
  const s=start('play-10',29);
  const a=step(s,{agent:1,effort:256}).report;
  const b=step(s,{agent:6,effort:256}).report;
  const c=step(s,{agent:1,effort:1024}).report;
  for(const other of [b,c]){
    assert.deepEqual(a.market,other.market);
    for(const j of [0,1]) {
      assert.notEqual(a.rivals[j].util,other.rivals[j].util);
      assert.notEqual(a.rivals[j].profit,other.rivals[j].profit);
    }
  }
  assert.deepEqual(b,step(s,{agent:6,effort:256}).report);
});

test('Localized card holds all other edits fixed, and labels profiles, latency and inaccessible services',()=>{
  const prior=start('play-5',28),s=step(prior,control(29)).state;
  const completed=run('2026-w52');
  const gap=investmentEffect(completed,10);
  assert.ok(gap.unavailable.some(x=>x.service==='agent'&&x.month===13));
  assert.deepEqual(investmentEffect(completed,10,'project',12).unavailable,[]);
  for(const lang of ['ru','en']){
    setLang(lang);
    assert.match(seconds(62000),/^62/);
    assert.match(seconds(120000),/мин|min/);
    assert.match(seconds(3600000),/ч|hr/);
    assert.match(investmentTrail(completed,36),lang==='ru'?/Без вложения недоступно/:/Unavailable without investment/);
    for(const [month,pattern] of [[16,/API/],[17,/Сложные|Hard tasks/],[21,/Агент|Agent/]]){
      const x=start('2026-w52',month-1);
      const html=labPanel(x,step(x,{},true).report,'portfolio',{});
      assert.match(html,pattern);
      assert.match(html,/×/);
    }
    for(const billing of [0,1]){
      const [a,b]=[3,6].map(agent=>step(s,{agent,billing},true).report);
      const change=workloadDelta(b,a,'agent');
      near(change.cm+change.other,b.cm-a.cm);
      assert.equal(change.net>0,!!billing);
      const html=brief(s,prior,b,'agent',true);
      assert.match(html,lang==='ru'?/прочие заказы/:/other work/);
      assert.doesNotMatch(html,/undefined|NaN|Infinity/);
      assert.ok(html.includes(Math.abs(change.net/1000).toFixed(1).replace('.',lang==='ru'?',':'.')+'K'));
    }
  }
});

test('An inherited cash surplus does not cause a scripted loan prompt. Late questions follow the order book',()=>{
  const sequences=new Set();
  for(let i=1;i<=12;i++){
    let s=start('play-'+i,31);
    const sequence=[];
    while(!s.done){
      const r=step(s,{},true).report;
      const key=agendaFor(s).primary;
      if(r.cash>=150000)assert.notEqual(key,'loan');
      sequence.push(key);
      assert.equal(agendaFor(replay(s,s.history.map(x=>x.d))).primary,key);
      s=step(s,control(s.month+1)).state;
    }
    sequences.add(sequence.join(':'));
  }
  assert.ok(sequences.size>4);
});

test('The next plan reports the actual agent test, including failure and newly qualified API',()=>{
  let s=newLab('icefield-54');
  while(s.month<26)s=step(s,{burst:8,project:s.month===9?5:s.month===12?1:0}).state;
  for(const lang of ['ru','en']){
    setLang(lang);
    for(const portfolio of [1,2]){
      const current=step(s,{portfolio}).state;
      const r=step(current,{},true).report;
      const html=brief(current,s,r,agendaFor(current).primary,true);
      assert.match(html,portfolio===2?/Тест агентов пройден|Agent test passed/:/из требуемых 80%|vs 80% required/);
      assert.doesNotMatch(html,/undefined|NaN/);
    }
  }
});
