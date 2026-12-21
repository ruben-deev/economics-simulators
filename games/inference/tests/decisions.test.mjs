import test from 'node:test';
import assert from 'node:assert/strict';
import { setLang, setStrings } from '../../../shared/i18n.js';
import { STRINGS } from '../src/strings.js';
import { createInitialState, step, finalScore } from '../src/model/engine.js';
import { marketAt } from '../src/model/market.js';
import { budget, exportRun, pairedBudget, readRun, replay, reviewDecisions, reviewEvidence,
  valueBridge } from '../src/model/analysis.js';
import { agendaFor, brief, briefing } from '../src/ui/guide.js';
import { pairOptions, trialPair } from '../src/ui/desk.js';
import { lesson29 } from '../tools/lesson.mjs';

setStrings(STRINGS);
const near = (x,y) => assert.ok(Math.abs(x-y)<1e-5, x+' vs '+y);
const lesson = () => replay(lesson29.seed,lesson29.moves);

test('M29 ranks capacity first and preserves the pricing experiment when explicitly chosen', () => {
  const s = lesson(), logged = exportRun(s);
  assert.equal(s.month,28);
  assert.equal(s.policy.output,35);
  const a = agendaFor(s);
  assert.deepEqual([a.primary,a.secondary],['buy','rent']);
  assert.ok(a.focus.gain > 1e6);
  const r = step(s,{output:65,buy:64},true).report;
  assert.deepEqual(trialPair(s,r,'output',a.primary), lesson29.pair);
  assert.deepEqual(agendaFor(readRun(logged)),a);
  assert.equal(exportRun(s),logged);
});

test('Two positive plans can interact negatively. They are repriced, not summed', () => {
  const s = lesson();
  const {rows:[base,a,b,ab],interaction} = pairedBudget(s,{},lesson29.pair);
  assert.deepEqual([a,b,ab].map(x=>Math.round(x.profit-base.profit)), [67094,1107880,685930]);
  assert.ok(a.profit>base.profit && ab.profit<b.profit);
  assert.equal(Math.round(ab.profit-b.profit),-421950);
  near(interaction,(ab.profit-b.profit)-(a.profit-base.profit));
  assert.ok(b.fcf < a.fcf && b.rows[0].capex>3000000);
  assert.equal(ab.rows[2].owned-base.rows[2].owned,64);
  assert.equal(ab.rows.slice(1).some(r=>r.d.buy),false);
  for (const f of [base,a,b,ab]) {
    const scenarios = [true,'soft','rush'].map(v=>budget(s,f.d,6,v));
    near(f.floor,Math.min(...scenarios.map(x=>x.minCash)));
    near(f.fcf,scenarios[0].fcf);
    near(f.profit,scenarios[0].profit);
  }
  const short = pairedBudget(s,{night:15},lesson29.pair,1);
  assert.equal(short.months,1);
  for (const f of short.rows) assert.equal(f.rows[0].d.night,15);
  near(short.interaction,0);
});

test('Paired view is bilingual, keeps four executable plans and does not change the journal', () => {
  const s=lesson(), old=exportRun(s), prior=replay(s.seed,lesson29.moves.slice(0,-1));
  const r=step(s,{output:65,buy:64},true).report;
  for (const lang of ['ru','en']) {
    setLang(lang);
    const html=brief(s,prior,r,'output',true,{pane:'scenarios',pair:lesson29.pair});
    assert.equal((html.match(/data-apply-pair=/g)||[]).length,4);
    assert.ok(html.includes('data-apply-pair="3" aria-pressed="true"'));
    assert.match(html,/Эффект меняет знак|The effect reverses/);
    assert.match(briefing(s,r),/35%/);
    assert.doesNotMatch(html,/undefined|NaN|Infinity|\[object Object\]/);
  }
  assert.equal(exportRun(s),old);
});

test('Locked deals, switches and duplicate levers are excluded. A sale truncates the comparison', () => {
  const s=createInitialState('audit-lock');
  const start=step(s,{deal:1}).state;
  const r=step(start,{},true).report;
  for (const k of ['caching','compression','deal']) assert.deepEqual(pairOptions(start,r,k),[]);
  assert.throws(()=>pairedBudget(start,{},[['deal',1],['buy',8]]));
  assert.throws(()=>pairedBudget(start,{},[['output',35],['output',65]]));
  const risk=pairedBudget(s,{},[['buy',64],['night',45]]);
  assert.ok(risk.rows[1].stop && risk.rows[1].minCash<0);
  assert.equal(risk.interaction,null);
  const late=replay(lesson29.seed,[...lesson29.moves,...Array.from({length:7},()=>({}))]);
  assert.equal(late.month,35);
  assert.equal(pairedBudget(late,{},lesson29.pair).months,1);
});

test('Upcoming test count is public, impacts verification only and does not draw new workloads', () => {
  const counts=new Set();
  for(let m=1;m<=36;m++){
    const current=marketAt('audit-seven',m,true);
    const {checks,nextChecks}=current.industry;
    assert.ok([1,2,4,8].includes(checks));
    counts.add(checks);
    assert.equal(marketAt('audit-seven',m).industry.checks,checks);
    if(nextChecks)assert.equal(marketAt('audit-seven',nextChecks.start).industry.checks,nextChecks.count);
    else assert.ok(m>=31);
  }
  assert.ok(counts.size>=2);
  for(let m=1;m<=6;m++)assert.equal(marketAt('audit-seven',m).industry.checks,2);
});

test('Review covers late pricing, missed purchases, leases, contracts and delayed projects on the original market', () => {
  const s=replay(lesson29.seed,[...lesson29.moves,{output:65},{},{output:50},{buy:32},{},{},{},{}]);
  const logged=exportRun(s);
  assert.equal(s.month,36);
  const seen=new Set(), deferred=new Set();
  let selected, conflicts=0;
  for(const x of reviewDecisions(s)){
    if(!x.valid){conflicts++;continue;}
    seen.add(x.key);
    if(x.delayed)deferred.add(x.key);
    if(x.month===29 && x.key==='output' && x.after===35)selected=x;
    if(x.month===32 && x.key==='buy' && x.delayed){
      assert.equal(x.run.history[31].d.buy,0);
      assert.equal(x.run.history[32].d.buy,32);
    }
    assert.equal(x.run.month,s.month);
  }
  for(const k of ['burst','portfolio','loan','deal','rent','buy','project','input','output'])assert.ok(seen.has(k));
  assert.ok(conflicts>0);
  for(const k of ['project','buy','rent'])assert.ok(deferred.has(k));
  assert.equal(selected.end,30);
  const moved=s.history.map(x=>x.d);
  for(const i of [28,29])moved[i]={...moved[i],output:35};
  const manual=replay(s.seed,moved);
  near(selected.delta,finalScore(manual).equityValue-finalScore(s).equityValue);
  const evidence=reviewEvidence(s,selected);
  assert.equal(evidence.through,34);
  assert.equal(Math.round(evidence.forecast),-67094);
  const expected=manual.history.slice(28,34).reduce((n,r)=>n+r.profit-s.history[r.month-1].profit,0);
  near(evidence.actual,expected);
  near(Object.values(valueBridge(s.history.at(-1),manual.history.at(-1))).reduce((a,b)=>a+b,0),selected.delta);
  assert.equal(exportRun(s),logged);
});

test('A 6.0 log is recomputed under current rules. Incomplete runs and early sales never get fictitious later months', () => {
  const x = lesson();
  const raw=JSON.parse(exportRun(x));
  raw.version='6.0.0';
  assert.deepEqual(readRun(JSON.stringify(raw)),x);
  assert.deepEqual([...reviewDecisions(x)],[]);
  const early=step(createInitialState('sold'),{buy:64}).state;
  assert.ok(early.done);
  const alt=Array.from(reviewDecisions(early)).find(z=>z.key==='buy' && !z.after);
  assert.equal(alt.run.month,1);
  assert.equal(reviewEvidence(early,alt).through,1);
});
