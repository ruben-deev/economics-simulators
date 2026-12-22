import test from 'node:test';
import assert from 'node:assert/strict';
import {setLang,setStrings} from '../../../shared/i18n.js';
import {STRINGS} from '../src/strings.js';
import {step,createInitialState,projectAvailable} from '../src/model/engine.js';
import {decisionGap,replay,readRun,exportRun,budget} from '../src/model/analysis.js';
import {PROJECTS,OPTIONS} from '../src/model/config.js';
import {priceBridge} from '../src/ui/business.js';
import {businessQuestion} from '../src/ui/attention.js';
import {agendaFor,brief,briefing,receipt,topicFor} from '../src/ui/guide.js';
import {gapExplanation} from '../src/ui/desk.js';
import {usd} from '../src/ui/render.js';

setStrings(STRINGS);
const seed='2026-w52';
const languages=['ru','en'];
const text=x=>x.replace(/<[^>]*>/g,'').replace(/\s|,(?=\d{3})/g,'');
const opening=[{burst:24},{night:15},{project:2},{},{}];

test('The opening explains flexible orders and prices the actual 8 GPU reserve until it is edited',()=>{
  const s=createInitialState(seed);
  const plan=burst=>step(s,{burst},true).report;
  const intro=plan(8);
  assert.equal(Math.round(intro.loss),17678);
  assert.equal(plan(24).loss,0);
  for(const lang of languages) {
    setLang(lang);
    const opening=briefing(s,intro);
    assert.match(opening,/разбор документов|document processing/);
    assert.match(opening,/несколько решений|several decisions/);
    const header=r=>brief(s,null,r,'burst',true).match(/class="current-case">([\s\S]*?)<\/div>/)[1];
    assert.ok(opening.includes(usd(intro.loss)));
    assert.ok(header(intro).includes(usd(intro.loss)));
    assert.ok(!header(intro).includes(usd(plan(0).loss)));
    assert.match(header(plan(24)),/мощности хватает|covers forecast/);
    assert.match(header(plan(0)),/не хватает GPU|exceeds capacity/);
  }
});

test('A reversal is explained before Details using two actual plans and two forecasts',()=>{
  const s=replay(seed,opening.slice(0,1));
  const {state:next,report:r}=step(s,opening[1]);
  const {expected:a,observed:b}=decisionGap(s,r);
  assert.deepEqual([a.profit,b.profit,a.revenue,b.revenue].map(Math.round),[-1853,4456,-5204,3491]);
  assert.deepEqual([a.b.dayRejected,a.r.dayRejected,b.b.dayRejected,b.r.dayRejected].map(x=>+x.toFixed(2)),[0,0,7.37,3.12]);
  for (const lang of languages) {
    setLang(lang);
    const [main,detail]=receipt(next,s).split('<details>');
    assert.match(main,/class="discovery"/);
    assert.match(text(main),/46090.*69751.*−\$1853.*\+\$4456.*7[.,]37.*3[.,]12.*−\$5204.*\+\$3491/);
    assert.match(detail,/Отказы днём · база|Daytime rejections · base/);
    assert.ok(detail.includes(gapExplanation(s,r).reason));
    const start=createInitialState(seed);
    const miss=gapExplanation(start,step(start,{night:30}).report);
    assert.match(miss.insight,/7[,.]70.*8[,.]60/);
    assert.equal(gapExplanation(s,step(s,{}).report).insight,'');
    assert.equal(gapExplanation(start,step(start,{}).report).insight,'');
  }
});

test('The agenda uses the inherited plan. No objective function, future demand or edited forecast selects a topic',()=>{
  let s=replay(seed,opening);
  const kinds=new Set();
  for(let n=6;n<=36;n++) {
    const r=step(s,{},true).report;
    const {regular,issue,primary,secondary}=agendaFor(s);
    kinds.add(issue);
    const valid=k=>k!=='project'||Object.keys(PROJECTS).some(name=>projectAvailable(s,name,r.market));
    const forbid=new Set(['profit','equityValue','fcf','ebitda']);
    const observable=new Proxy(r,{get(x,k){assert.ok(!forbid.has(k),k);return x[k];}});
    const screen=businessQuestion(s,observable,regular,valid);
    assert.deepEqual(screen,{issue,primary,secondary});
    assert.ok(OPTIONS[primary] && OPTIONS[secondary] && primary!==secondary);
    assert.equal(topicFor(s,step(s,{input:35,burst:64},true).report),primary);
    assert.equal(topicFor(s,r,secondary),secondary);
    if(n===6) {
      assert.equal(issue,'due');
      assert.equal(primary,'rent');
      // Buying wins on the six-month objective here. Lease expiry is
      // still today's question, even when renewal isn't the best action.
      const best=k=>Math.max(...OPTIONS[k].map(v=>budget(s,{[k]:v}).profit));
      assert.ok(best('buy')>best(primary) && best('buy')>best(secondary));
    }
    const restored=agendaFor(readRun(exportRun(s),seed));
    assert.deepEqual([restored.issue,restored.primary,restored.secondary],[issue,primary,secondary]);
    s=step(s,n===7?{rent:32}:{}).state;
  }
  assert.ok(kinds.size>=6);
});

test('Switching tabs keeps both edits in the plan. Forecast comparison stays available outside the suggested topics',()=>{
  const s=replay(seed,opening), prior=replay(seed,opening.slice(0,-1));
  const r=step(s,{rent:8,sales:2},true).report;
  const a=agendaFor(s);
  for(const lang of languages) {
    setLang(lang);
    for(const k of [a.primary,a.secondary]) {
      const html=brief(s,prior,r,k,true);
      const pair=html.match(/class="peak-tools"[^>]+>(.*?)<\/div>/s)[1];
      assert.ok(pair.includes(`data-pick="${k}" aria-pressed="true"`));
      assert.equal((pair.match(/✓/g)||[]).length,2);
      assert.match(html,/data-action="topics"/);
      assert.match(html,/data-drill="scenarios"/);
    }
    assert.equal(topicFor(s,r,'output'),'output');
  }
});


test('Price, volume and costs reconcile to the effect of this tariff at the other active settings',()=>{
  const s=replay(seed,opening);
  for(const key of ['input','output']) for(const v of OPTIONS[key]) {
    const plan={rent:32,night:30};
    const base=step(s,plan,true).report;
    const r=step(s,{...plan,[key]:v},true).report;
    const {volume,yieldChange,expense}=priceBridge(r,base);
    assert.ok(Math.abs(volume+yieldChange-(r.revenue-base.revenue))<1e-6);
    assert.ok(Math.abs(volume+yieldChange-expense-(r.profit-base.profit))<1e-6);
    assert.ok(Math.abs(volume-base.revenue*(r.filled/base.filled-1))<1e-6);
  }
});

test('A pending delivery can turn a fleet question into a one-month bridge',()=>{
  const s=replay(seed,[...opening,{},{buy:24}]);
  const r=step(s,{},true).report;
  const {issue,primary,secondary}=agendaFor(s);
  assert.equal(r.pendingUnits,24);
  assert.ok(r.loss>0 || r.cloudCost+r.standby>r.rentCost);
  assert.deepEqual([issue,primary,secondary],['transit','burst','night']);
  for(const key of [primary,secondary]) {
    const prior=replay(seed,[...opening,{}]);
    for(const lang of languages) {
      setLang(lang);
      const html=brief(s,prior,r,key,true);
      assert.match(html,/М9 прибудут 24 GPU|24 GPUs arrive in M9/);
    }
  }
});
