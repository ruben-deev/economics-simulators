import test from 'node:test';
import assert from 'node:assert/strict';
import { setLang, setStrings } from '../../../shared/i18n.js';
import { STRINGS } from '../src/strings.js';
import { createInitialState, step } from '../src/model/engine.js';
import { POLICY } from '../src/model/config.js';
import { marketAt, marketRows } from '../src/model/market.js';
import { budget, exportRun, pairedBudget, readRun, replay, reviewDecisions, reviewEvidence,
  revisitPolicy, valueBridge } from '../src/model/analysis.js';
import { lesson31 } from '../src/model/practice.js';
import { agendaFor, brief, briefing } from '../src/ui/guide.js';
import { ANCHORS, play } from '../tools/anchors.mjs';

setStrings(STRINGS);
const near = (x, y) => assert.ok(Math.abs(x-y) < 1e-5, x+' vs '+y);
const opening = () => replay(lesson31.seed, lesson31.moves);
const idle = n => Array.from({length:n}, () => ({}));

test('M31. Profit favours buying, equity favours leasing. The forecast never looks at actual demand', () => {
  const s = opening(), log = exportRun(s);
  assert.equal(s.month,30);
  const a = agendaFor(s);
  assert.deepEqual([a.primary,a.secondary],['buy','rent']);
  assert.deepEqual([a.conflict.earnings.key,a.conflict.worth.key],['buy','rent']);
  assert.equal(a.conflict.through,36);
  const { rows } = pairedBudget(s, {}, lesson31.pair);
  const [,buy,rent] = rows;
  near(a.conflict.earnings.profit, buy.profit);
  near(a.conflict.worth.equity, rent.value);
  assert.equal(Math.round(buy.profit-rent.profit),7734);
  assert.equal(Math.round(rent.value-buy.value),1189007);
  const real = d => budget(s,d,6,false);
  assert.equal(Math.round(real(rent.d).value-real(buy.d).value),1166033);
  assert.ok(real(rent.d).profit < real(buy.d).profit);
  assert.ok(rent.rows.at(-1).overhang>0);
  for (const n of [1,6]) {
    const { rows } = pairedBudget(s, {}, lesson31.pair, n);
    for (const x of rows) for (const y of rows) {
      const bridge = valueBridge(x.rows.at(-1), y.rows.at(-1));
      near(Object.values(bridge).reduce((a,b) => a+b,0), y.value-x.value);
    }
  }
  assert.equal(exportRun(s),log);
  assert.deepEqual(readRun(log.replace('11.1.0','8.0.0')),s);
});

test('Both languages distinguish interim and final equity, with a direct route to the trade-off', () => {
  const s = opening(), prior = replay(s.seed,lesson31.moves.slice(0,-1));
  const r = step(s,{},true).report;
  const show = view => brief(s,prior,r,'output',true,{pane:'scenarios',...view});
  for (const lang of ['ru','en']) {
    setLang(lang);
    const pair = show({pair:lesson31.pair});
    assert.match(pair,/data-capital/);
    assert.match(pair,/class="equity-contrast" data-reversal="true"/);
    assert.equal((pair.match(/class="equity-cell"/g)||[]).length,4);
    assert.match(pair,/Итог М36|Final equity in M36/);
    assert.match(show({pair:lesson31.pair, horizon:1}),/Оценка на М31|Equity at M31/);
    assert.match(show({measure:'value'}),/data-measure="value" aria-pressed="true"/);
    assert.match(briefing(s,r),/64 GPU/);
    assert.doesNotMatch(pair,/NaN|undefined|Infinity/);
  }
});

test('Three like-for-like replays separate market surprises from the impact of later decisions', () => {
  const s = replay('control-four-1',[
    {batchDeal:25,billing:1,input:80,output:90,burst:64,sales:2,project:2},
    {project:1},{project:4},{},{},{},{rent:64},...idle(29),
  ]);
  let pick;
  for (const x of reviewDecisions(s,2)) {
    if (x.key === 'project' && x.after === 3 && x.month === 2) { pick=x; break; }
  }
  const b = reviewEvidence(s,pick);
  assert.deepEqual([b.forecast,b.held,b.actual].map(Math.round),[29479,27641,-25825]);
  near(b.forecast+b.marketEffect+b.followEffect,b.actual);
  assert.equal(b.through,7);
  const start = step(createInitialState(s.seed),s.history[0].d).state;
  const alt = p => budget(start,{project:p},6,false);
  near(alt(3).value-alt(1).value,b.heldValue);
  near(pick.run.history[6].equityValue-s.history[6].equityValue,b.actualValue);
});

test('Short policy review uses the same three months for forecast, held and actual', () => {
  const s = play('audit-eight-a-10',ANCHORS.fleet), b = revisitPolicy(s);
  const i = b.month - 1;
  const start = replay(s.seed,s.history.slice(0,i).map(r=>r.d));
  const original = s.history[i].d, alt = {...original,[b.key]:b.after};
  assert.equal(b.through,i+3);
  assert.ok(b.held>0 && b.actual<0);
  near(b.held,budget(start,alt,3,false).profit-budget(start,original,3,false).profit);
  near(b.forecast+b.marketEffect+b.followEffect,b.actual);
});

test('Practice starts the scan at the first editable month. Deferring orders preserves the quote date', () => {
  const s = replay(lesson31.seed,[...lesson31.moves,{buy:64},...idle(5)]);
  const all = [...reviewDecisions(s,31)];
  assert.equal(Math.min(...all.map(x=>x.month)),31);
  const delayed = all.find(x => x.valid && x.delayed && x.key==='buy');
  const held = reviewEvidence(s,delayed);
  near(held.actual,held.held);
  near(held.followEffect,0);
  const sold = replay('sale-bridge',[{buy:64}]);
  const avoid = [...reviewDecisions(sold)].find(x=>x.valid && x.key==='buy' && !x.after);
  const short = reviewEvidence(sold,avoid);
  assert.equal(short.through,1);
  assert.equal(short.forecast,null);
  assert.equal(short.held,null);
  assert.equal(short.followEffect,null);
});

test('Published first-pass threshold covers only the new market. Lite-only compression protects Pro', () => {
  const seed = 'audit-eight-a-4', s = createInitialState(seed);
  const m = marketAt(seed,36,true);
  assert.equal(m.rows[2].threshold,0.98);
  assert.equal(marketAt(seed,1,true).rows[2].threshold,0.98);
  assert.equal(marketAt(seed,11,true).rows[2].screened,0);
  const offer = (portfolio,compression) =>
    marketRows(s,m,{...POLICY,portfolio,compression},{quant:true},2,null).offers[2];
  const normal = offer(2,2), compressed = offer(2,1);
  assert.ok(normal.qualifies && !compressed.qualifies);
  assert.ok(compressed.demand>0 && compressed.demand<normal.demand);
  assert.equal(offer(1,2).qualifies,false);
  assert.equal(marketAt('audit-seven-a-7',36,true).rows[2].threshold,0.9);
});

test('Strong demand can force a sale even when the central cash forecast is positive', () => {
  const moves = [{night:15},{burst:24},{},{project:2},{},{batchDeal:50},{burst:160},
    {buy:40},{sales:2},{billing:1},{output:145},{night:0},{project:5}];
  const s = replay('audit-eight-b-19',moves), d = {buy:32};
  const base = budget(s,d,1), fast = budget(s,d,1,'rush');
  assert.ok(base.minCash>0 && fast.stop && step(s,d).state.cash<0);
  const html = brief(s,replay(s.seed,moves.slice(0,-1)),base.rows[0],'buy',true);
  assert.match(html,/liquidity-risk/);
  assert.match(html,/distress" data-action="play"/);
  assert.ok(!budget(s,{...d,loan:200000},1,'rush').stop);
});
