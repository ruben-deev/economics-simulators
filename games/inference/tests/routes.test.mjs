import test from 'node:test';
import assert from 'node:assert/strict';
import { setLang, setStrings } from '../../../shared/i18n.js';
import { STRINGS } from '../src/strings.js';
import { createInitialState, step } from '../src/model/engine.js';
import { POLICY, SEGMENTS } from '../src/model/config.js';
import { marketAt, marketRows } from '../src/model/market.js';
import { taskUnit } from '../src/model/work.js';
import { exportRun, readRun, budget, replay, purchaseQuotes } from '../src/model/analysis.js';
import { lesson13, lesson28 } from '../src/model/practice.js';
import { brief, briefing } from '../src/ui/guide.js';
import { hallStatus, roomDetails, twinHall } from '../src/ui/center.js';
import { purchasePanel } from '../src/ui/desk.js';
import { race } from '../tools/routes.mjs';

setStrings(STRINGS);
const near = (a,b) => assert.ok(Math.abs(a-b) < 1e-6, a+' vs '+b);
const start = () => replay(lesson13.seed, lesson13.moves);

test('Different routes can win the same 36-month contest on different outside markets', () => {
  for (const [portfolio, code] of [54,60,66,51].entries()) {
    const scores = race('routes-nine-'+code);
    assert.ok(scores.every((x,j)=>j===portfolio || scores[portfolio]>x));
    assert.ok(scores[portfolio]>2100000);
  }
});

test('Routine work changes the price benchmark and task mix for firms and agents, never the SLA quote', () => {
  const seed = 'routes-nine-54', s = createInitialState(seed);
  const m = marketAt(seed, 1, true);
  assert.ok(m.industry.routine > .9);
  assert.equal(m.industry.routine, marketAt(seed, 1).industry.routine);
  assert.equal(m.rows[2].routine, 0);
  const d = {...POLICY, portfolio:0};
  const r = marketRows(s, m, d, {}, 0, null);
  const bespoke = structuredClone(m);
  for(const x of bespoke.rows) x.routine=0;
  const control = marketRows(s, bespoke, d, {}, 0, null);
  for(const i of [1,3]) {
    assert.ok(r.offers[i].baseline.bill < control.offers[i].baseline.bill);
    assert.ok(r.offers[i].u.retry < control.offers[i].u.retry);
  }
  assert.deepEqual(r.offers[0], control.offers[0]);
  const charges = [0,1,2,3].map(portfolio=>step(s,{portfolio,deal:3,rent:128},true).report);
  for(const x of charges) assert.deepEqual(x.deal,charges[0].deal);
});

test('The strictest customer no longer gates all new work. A retry never changes first-pass coverage', () => {
  const seed='blind-eight-a-3', s=createInitialState(seed), m=marketAt(seed,36,true);
  const offer = (portfolio, upper) => {
    const trial=structuredClone(m);
    trial.rows[4].threshold=upper;
    return marketRows(s,trial,{...POLICY,portfolio},{},2,null).offers[4];
  };
  const full=offer(0,.90), mid=offer(0,.92), strict=offer(0,.98);
  assert.equal(full.coverage,1);
  assert.ok(1 > mid.coverage && mid.coverage > strict.coverage && strict.coverage>0);
  near(strict.coverage,(1-strict.u.retry-m.rows[4].minimum)/(.98-m.rows[4].minimum));
  assert.ok(full.demand>mid.demand && mid.demand>strict.demand);
  near(strict.coverage,offer(1,.98).coverage);
  assert.ok(offer(1,.98).u.success>strict.u.success);
  assert.equal(offer(2,.98).coverage,1);
  const before=marketAt(seed,1,true);
  const original=marketRows(s,before,POLICY,{},0,null).offers[4];
  before.rows[4].threshold=.9;
  near(marketRows(s,before,POLICY,{},0,null).offers[4].demand,original.demand);
});

test('Outcome fee includes the expected Pro call once and the invoice reconciles', () => {
  for (const seg of SEGMENTS) {
    const unit = (portfolio,billing=0)=>taskUnit(seg,{...POLICY,billing,portfolio});
    const lite=unit(0), pro=unit(2), combo=unit(1,1);
    near(combo.successFee,1.32*lite.perRequest+lite.retry*pro.perRequest);
    near(combo.bill,combo.successFee*combo.success);
    near(combo.bill,combo.promptBill+combo.outputBill);
    near(combo.retryBill,0);
    near(combo.requests,1+lite.retry);
    near(combo.hours,lite.hours/lite.requests+lite.retry*pro.hours/pro.requests);
  }
});

test('Paid hours split into work, contract hold and queue buffer without double charging standby', () => {
  const s=createInitialState('FIRST-TRY');
  let warm=0;
  for(const service of [0,1,2]) for(const burst of [0,8,64]) for(const deal of [0,4]) {
    const r=step(s,{service,burst,deal},'soft').report;
    near(r.cloudCost,r.cloudWorkCost+r.cloudHeldCost+r.cloudBufferCost);
    near(r.standby,burst*r.market.spot*720*.047);
    for(const [i,w] of r.windows.entries()){
      near(w.paidHours,w.cloudHours+w.cloudHeld+w.cloudBuffer);
      assert.ok(w.cloudHeld>=0 && w.cloudBuffer>=0);
      if(!service) near(w.cloudBuffer,0);
      if(!deal) near(w.cloudHeld,0);
      if(w.cloudBuffer>0.01 && !w.cloudHours) {
        warm++;
        assert.ok(hallStatus(r,i).length);
        assert.match(roomDetails(r,i),/cloud-detail/);
        if(i===2||i===0) assert.match(twinHall(r,'probe'),/spare-price/);
      }
    }
  }
  assert.ok(warm>0);
});

test('Loan and smaller order protect liquidity. Preview never spends money or repeats an order', () => {
  const s=start(), log=exportRun(s);
  const {options:[bad,smaller,credit]}=purchaseQuotes(s,{buy:64},64);
  assert.ok(bad.f.stop && bad.floor<0);
  assert.equal(smaller.buy,40);
  assert.equal(smaller.loan,0);
  assert.equal(credit.draw,1000000);
  assert.ok(budget(s,{buy:64,loan:500000}).stop);
  assert.ok(smaller.floor>0 && credit.floor>0);
  assert.equal(Math.round(credit.f.profit-smaller.f.profit),94496);
  assert.ok(credit.f.fcf<smaller.f.fcf);
  near(credit.interest,60000);
  assert.ok(credit.f.rows.slice(1).every(r=>!r.loan && !r.capex));
  assert.equal(exportRun(s),log);
  assert.deepEqual(readRun(log),s);
  const capped=purchaseQuotes({...s,debt:2400000},{},64);
  assert.ok(capped.options.every(x=>!x.loan));
});

test('RU and EN allow comparing all four routes, with explicit controls for financed purchases', () => {
  const s=start(), prior=replay(s.seed,s.history.slice(0,-1).map(r=>r.d));
  for (const lang of ['ru','en']) {
    setLang(lang);
    const r=step(s,{buy:64},true).report;
    const funding=purchasePanel(s,r.d,64);
    assert.match(funding,/data-order="40" data-borrow="0"/);
    assert.match(funding,/data-order="64" data-borrow="1000000"/);
    assert.match(brief(s,prior,r,'buy',true),/data-funding/);
    const html=brief(s,prior,r,'portfolio',true);
    assert.equal((html.match(/data-route=/g)||[]).length,4);
    assert.doesNotMatch(html+funding,/undefined|NaN|Infinity/);
    if(lang==='en') assert.doesNotMatch(html+funding,/[А-Яа-яЁё]/);
  }
});


test('M28 bills a queue buffer only. Dropping cloud improves the month at the expense of the next five', () => {
  const s = replay(lesson28.seed, lesson28.moves);
  const [base, cut] = lesson28.plans.map(d => budget(s,d));
  const r = base.rows[0];
  assert.equal(s.month,27);
  near(r.cloudWorkCost,0);
  near(r.cloudHeldCost,0);
  assert.equal(Math.round(r.cloudBufferCost),26983);
  assert.equal(Math.round(r.standby),21388);
  assert.equal(Math.round(cut.rows[0].profit - r.profit),9630);
  assert.equal(Math.round(cut.profit - base.profit),-355384);
  for (const lang of ['ru','en']) {
    setLang(lang);
    for (const lesson of [lesson13, lesson28]) {
      const current = replay(lesson.seed, lesson.moves);
      const html = briefing(current,step(current,{},true).report);
      assert.match(html,new RegExp((current.month + 1) + ' / 36'));
      if (lang==='en') assert.doesNotMatch(html,/[А-Яа-яЁё]/);
    }
  }
});
