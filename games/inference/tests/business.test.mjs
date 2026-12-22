import test from 'node:test';
import assert from 'node:assert/strict';
import { setLang, setStrings } from '../../../shared/i18n.js';
import { STRINGS } from '../src/strings.js';
import { OPTIONS } from '../src/model/config.js';
import { createInitialState, step } from '../src/model/engine.js';
import { replay, decisionGap } from '../src/model/analysis.js';
import { briefing, brief, topicFor, receipt } from '../src/ui/guide.js';
import { deskView, relativeValue } from '../src/ui/desk.js';
import { usd } from '../src/ui/render.js';
import { cashTiming, incomeBridge, businessPreview } from '../src/ui/business.js';

setStrings(STRINGS);
const target='2026-w52';
const languages=['ru','en'];
const text = html => html.replace(/<[^>]*>/g,'').replace(/\s/g,'');

test('First question is about capacity. It never assumes that demand will be lost on every market.', () => {
  const wins={night:{},burst:{}};
  let shortage=0;
  for (let i=1;i<=100;i++) {
    const s=createInitialState('audit-'+i);
    const r=step(s,{},true).report;
    if(r.windows[2].loss>1) shortage++;
    for(const lang of languages) {
      setLang(lang);
      const intro=briefing(s,r);
      assert.match(intro,/API/);
      assert.ok(intro.includes(usd(r.payroll+r.rentCost)));
      assert.equal(/Днём мощности не хватает|you could lose/.test(intro),r.windows[2].loss>=1);
    }
    for (const k in wins) {
      const best=OPTIONS[k].map(v=>({v,profit:step(s,{[k]:v},true).report.profit}))
        .sort((a,b)=>b.profit-a.profit)[0].v;
      wins[k][best]=(wins[k][best]||0)+1;
    }
  }
  assert.equal(shortage,72);
  assert.deepEqual(wins,{night:{0:43,15:38,30:18,45:1},burst:{0:17,8:18,24:32,64:33}});
});

test('The next decision follows the first one. Development links back to payment at launch.', () => {
  const end=replay(target,[{night:30}]);
  assert.equal(topicFor(end,step(end,{},true).report),'burst');
  let s=createInitialState(target), prior=null;
  for(const [key,plan] of [['burst',{burst:24}],['night',{night:15}],['project',{project:2}],['billing',{}],['rent',{}]]) {
    const r=step(s,plan,true).report;
    assert.equal(topicFor(s,r),key);
    for(const lang of languages) {
      setLang(lang);
      const html=brief(s,prior,r,key,true);
      assert.doesNotMatch(html,/undefined|NaN|\[object Object\]/);
      assert.ok(html.indexOf('class="current-case"')<html.indexOf('class="outlook"'));
      if (key==='project') assert.match(businessPreview(s,r,key),/M5/);
    }
    prior=s;
    s=step(s,plan).state;
  }
  assert.match(receipt(s,prior),/data-investment="project3"/);
});

test('The receipt and cash statement distinguish sales on credit, payments, and delivery',()=>{
  let prior=createInitialState(target);
  for(const plan of [{burst:24},{night:15},{buy:8},{deal:1}]) {
    const {state,report:r}=step(prior,plan);
    for(const lang of languages){
      setLang(lang);
      const table=text(deskView(state,prior,r,'burst',{pane:'cash',fact:true}));
      for(const due of state.receivable) assert.ok(table.includes(text(usd(due,0))));
      if (r.month===1) assert.match(cashTiming(prior,r),/клиенты заплатят|customers pay/);
      if (r.capex) {
        const html=receipt(state,prior);
        assert.match(html,/М5|M5/);
        assert.ok(html.includes(usd(r.capex)));
      }
    }
    prior=state;
  }
});

test('With multiple edits, hold the other changes fixed. The profit bridge reconciles separately.',()=>{
  const prior=replay(target,[{burst:24}]);
  const {state,report:r}=step(prior,{night:15,project:2});
  const gap=decisionGap(prior,r);
  const old=gap.observed.b;
  for(const lang of languages) {
    setLang(lang);
    const details=text(receipt(state,prior));
    for (const {key,before} of gap.edits) {
      const delta=r.profit-step(prior,{...r.d,[key]:before}).report.profit;
      assert.ok(details.includes(text(usd(delta,0))));
    }
    const prev=prior.history[0];
    const bridge=text(incomeBridge(prev,r,old,gap.edits));
    for(const delta of [r.profit-old.profit,old.profit-prev.profit]) assert.ok(bridge.includes(text(usd(delta))));
    assert.ok(Math.abs((r.profit-prev.profit)-(old.profit-prev.profit)-gap.observed.profit)<1e-6);
  }
});

test('The gap to an unchanged plan is separate from the change in company value',()=>{
  const moves=[{burst:24,night:15},{},{project:2}];
  const s=replay('inference',moves);
  const own=s.history[2];
  const origin=replay('inference',moves.slice(0,2).concat({}));
  for(const lang of languages) {
    setLang(lang);
    const gap=text(relativeValue(s,own,{})).replace(/,/g,'');
    for (const figure of ['+$180181','−$271194','−$417939','−$451375','−$37542','+$4107'])
      assert.ok(gap.includes(figure),figure);
    assert.ok(text(relativeValue(s,own,{origin})).includes(text(usd(own.equityValue-origin.history[2].equityValue,0))));
    assert.equal(relativeValue(s,own,{origin:replay('inference',[{buy:64}])}),'');
  }
});
