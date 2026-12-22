import test from 'node:test';
import assert from 'node:assert/strict';
import {setLang,setStrings} from '../../../shared/i18n.js';
import {STRINGS} from '../src/strings.js';
import {step} from '../src/model/engine.js';
import {replay,decisionGap,budget,delayComparison,exportRun,readRun} from '../src/model/analysis.js';
import {receipt,agendaFor,brief} from '../src/ui/guide.js';
import {deskView,gapExplanation} from '../src/ui/desk.js';
import {usd} from '../src/ui/render.js';

setStrings(STRINGS);
const seed='2026-w52';
const languages=['ru','en'];
const start=moves=>replay(seed,moves);
const clean=html=>html.replace(/<[^>]+>/g,'').replace(/\s/g,'');
const opening=[{burst:24},{night:15},{project:2},{},{}];
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-6,`${x} ≠ ${y}`);

test('Profit rose, but the higher rate cost $11,400. Revenue per thousand reconciles to unit economics',()=>{
  const prior=start([{output:80}]), prev=prior.history[0];
  const {state,report:r}=step(prior,{output:145});
  const base=step(prior,{}).report;
  assert.deepEqual([prev.profit,r.profit,base.profit,r.profit-base.profit].map(Math.round),[24092,33025,44425,-11400]);
  for(const lang of languages) {
    setLang(lang);
    const top=receipt(state,prior).split('<details>')[0];
    const numbers=clean(top).replaceAll(',','');
    assert.match(numbers,/24092.*33025.*\+37%.*80%→145%.*44425.*−\$11400/);
    const unit=lang==='ru'?'$1,67 → $2,43':'$1.67 → $2.43';
    assert.ok(top.includes(unit));
    assert.ok(gapExplanation(prior,r).headline.why.includes(unit));
    const report=deskView(state,prior,r,'output',{pane:'unit',fact:true,unit:'task'});
    assert.ok(report.includes(usd(r.revenue*1000/(r.filled*1e6),3)));
    assert.ok(deskView(state,prior,r,'output',{pane:'effect',fact:true}).includes(unit));
  }
});

test('A decision may cushion a decline, and a group of edits is compared with one common baseline',()=>{
  for(const [prior,d,impact] of [[start([{},{}]),{night:30},1980],[start([{}]),{input:90,output:110},-2308]]) {
    const {state,report:r}=step(prior,d);
    const old=step(prior,{}).report;
    assert.equal(Math.round(r.profit-old.profit),impact);
    assert.ok((r.profit-prior.history.at(-1).profit)*impact<0);
    for(const lang of languages) {
      setLang(lang);
      const top=receipt(state,prior).split('<details>')[0];
      assert.ok(top.includes(usd(old.profit,0)) && top.includes(usd(impact,0)));
      if (impact>0) assert.ok(top.includes('+'+usd(impact,0)));
      else assert.match(top,/Все изменения|Combined changes/);
    }
  }
});

test('An unchanged first month compares actual to the forecast in the receipt, ledger and archive',()=>{
  const prior=start([]), forecast=step(prior,{},true).report;
  const {state,report:r}=step(prior);
  const gap=decisionGap(prior,r);
  assert.equal(gap.expected.b,null);
  assert.equal(gap.observed.b,null);
  near(gap.gap,r.profit-forecast.profit);
  const later=step(state).state;
  for(const lang of languages) {
    setLang(lang);
    const main=receipt(state,prior);
    assert.doesNotMatch(main,/30%|NaN|undefined/);
    for(const current of [state,later]) {
      const ledger=deskView(current,null,r,'night',{fact:true,month:1,pane:'effect'});
      assert.match(ledger,/value="forecast" selected/);
      assert.doesNotMatch(ledger,/value="alt"|30%|NaN|undefined/);
      assert.ok(ledger.includes(usd(forecast.profit,0)));
      assert.ok(ledger.includes(usd(r.profit-forecast.profit,0)));
    }
  }
});

test('Lease timing is signed, uses the same calendar window, and is tied to the selected quantity',()=>{
  const s=start(opening), now=budget(s,{rent:32}), t=delayComparison(s,now,'rent');
  assert.deepEqual([t.from,t.through,t.now,t.later,t.delta].map(Math.round),[6,11,456414,480652,24238]);
  const agenda=agendaFor(s);
  assert.equal(agenda.primary,'rent');
  near(agenda.focus.delay,-t.delta);
  const later=step(s).state;
  assert.equal(Math.round(delayComparison(later,budget(later,{rent:32}),'rent').delta),-85139);
  for(const lang of languages) {
    setLang(lang);
    const html=brief(s,start(opening.slice(0,-1)),now.rows[0],'rent',true);
    assert.match(clean(html).replaceAll(',',''),/M6–11.*M6\$456414.*M7\$480652.*\+\$24238/);
    const smaller=budget(s,{rent:8});
    const result=delayComparison(s,smaller,'rent');
    const desk=deskView(s,null,smaller.rows[0],'rent',{pane:'scenarios',horizon:6});
    assert.ok(desk.includes(usd(result.later,0)) && !desk.includes(usd(t.later,0)));
  }
});

test('Other edits take effect now and orders do not repeat. Respect forced exits and M36',()=>{
  const s=start(opening);
  const edits={project:1,input:90,loan:200000,buy:8};
  const now=budget(s,{...edits,rent:32});
  const check=delayComparison(s,now,'rent');
  const first=step(s,edits,true);
  const next=budget(first.state,{rent:32},5);
  near(check.later,first.report.profit+next.profit);
  assert.equal(next.rows[0].d.buy,0);
  assert.equal(next.rows[0].d.input,90);
  assert.equal(next.rows[0].rented,32);
  assert.equal(delayComparison(s,budget(s,{}),'rent'),null);
  const end=start(Array(34).fill({}));
  assert.equal(delayComparison(end,budget(end,{rent:8}),'rent').through,36);
  const final=step(end).state;
  assert.equal(delayComparison(final,budget(final,{rent:8}),'rent'),null);
  const fail=budget(start([]),{buy:64,rent:32});
  assert.ok(fail.stop);
  assert.equal(delayComparison(start([]),fail,'rent'),null);
  const restored=readRun(JSON.stringify({...JSON.parse(exportRun(s)),version:'9.4.0'}));
  assert.deepEqual(restored,s);
  assert.deepEqual(delayComparison(restored,budget(restored,{rent:32}),'rent'),delayComparison(s,budget(s,{rent:32}),'rent'));
});
