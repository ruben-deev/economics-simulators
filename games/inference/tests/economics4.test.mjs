import test from 'node:test';
import assert from 'node:assert/strict';
import { setLang, setStrings } from '../../../shared/i18n.js';
import { STRINGS } from '../src/strings.js';
import { POLICY, SEGMENTS } from '../src/model/config.js';
import { step, createInitialState, valuation } from '../src/model/engine.js';
import { replay, investmentEffect, exportRun, readRun, debrief, budget } from '../src/model/analysis.js';
import { industryCycle, marketAt, marketRows } from '../src/model/market.js';
import { taskUnit } from '../src/model/work.js';
import { calendar, pairedTest } from '../tools/strategy.mjs';
import { cueFor, investmentTrail } from '../src/ui/desk.js';
import { brief, receipt } from '../src/ui/guide.js';
import { industryPanel } from '../src/ui/render.js';

setStrings(STRINGS);
const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-5, `${x} vs ${y}`);
const last = (s) => s.history.at(-1);
const same = 'review-30-132';
const run = calendar(same);

test('Temporarily lower sales cannot raise the multiple or reward lower earnings', () => {
  const r = last(run);
  const low = run.history.map((x) =>
    x.month >= 25 && x.month <= 30 ? { ...x, revenue: x.revenue * 0.1 } : x,
  );
  const changed = valuation(low, r);
  near(changed.equityValue, r.equityValue);
  near(r.multiple, 6.25);
  for (let m = 24; m < 36; m++) {
    const weak = low.map((x, j) => (j === m ? { ...x, ebit: x.ebit - 10000 } : x));
    const value = valuation(weak, r);
    near(r.margin - value.margin, (10000 * (m < 30 ? 1 : 3)) / 24);
    assert.ok(value.equityValue < r.equityValue);
  }
  const check = pairedTest(same);
  assert.ok(check.complete && !check.weakerFinish);
});

test('A commissioned asset gets credit only for months absent from EBIT', () => {
  const start = replay(
    same,
    run.history.slice(0, 33).map((x) => x.d),
  );
  let a = start,
    b = start;
  for (let m = 34; m <= 36; m++) {
    const d = run.history[m - 1].d;
    a = step(a, d).state;
    b = step(b, { ...d, buy: m === 34 ? 8 : 0 }).state;
    if (m < 36) near(last(a).rampValue, last(b).rampValue);
  }
  near(last(b).pendingValue, last(a).pendingValue);
  near(last(b).rampValue - last(a).rampValue, (8 * last(b).market.unit * 0.94 * 7) / 8);
  near(
    last(b).franchise - last(a).franchise,
    last(b).operating - last(a).operating + last(b).rampValue - last(a).rampValue,
  );
});

test('Metered and tested demand have separate buyers. Costs follow actual admitted jobs, excluding SLAs', () => {
  const s = createInitialState('MIX');
  const d = { ...POLICY, billing: 1, night: 30, batchDeal: 25 };
  const m = marketAt(s.seed, 1);
  const mixed = marketRows(s, m, d, { cache: true }, 0, null);
  for (const [i, o] of mixed.offers.entries()) {
    const n = mixed.rows.filter((x) => x.i === i);
    const verified = n.reduce((v, r) => v + r.tasks * r.mix, 0);
    near(verified, o.resultShare * (o.added + o.demand));
    assert.ok(verified <= o.verifiable * (o.regular + o.latent) + 1e-8);
    assert.ok(o.demand + o.added - verified <= (1 - o.verifiable) * (o.regular + o.latent) + 1e-8);
    assert.ok(n.every((x) => x.mix >= 0 && x.mix <= 1));
  }
  for (const row of m.rows) row.verifiable = 0;
  const noChecks = marketRows(s, m, d, {}, 0, null);
  const metered = marketRows(s, m, { ...d, billing: 0 }, {}, 0, null);
  assert.deepEqual(noChecks.rows, metered.rows);
  const r = step(s, { ...d, deal: 4, burst: 0 }).report;
  near(
    r.verification,
    r.segments.reduce((v, x) => v + x.checked * x.checkCost, 0),
  );
  assert.ok(r.verification > 0 && r.checked < r.filled);
  assert.equal(step(s, { ...d, billing: 0 }).report.verification, 0);
  const flat = step(s, { billing: 1, deal: 2, rent: 128 }).report;
  const corp = flat.segments[1];
  near(corp.checked, (corp.filled - flat.contractWork) * corp.resultShare);
  for (const x of r.segments) {
    near(x.unit.perSuccess, x.resultShare * x.outcomePerSuccess + (1 - x.resultShare) * x.tokenPerSuccess);
  }
});

test('New market conditions are announced in advance and ramp over three months on all paths', () => {
  const from = Array.from({ length: 36 }, (_, i) => industryCycle(same, i + 1));
  const starts = from.filter((x, i) => x.start === i + 1);
  assert.equal(starts.length, 3);
  for (const { start } of starts.slice(1)) {
    const target = from[start - 6].next;
    assert.equal(target.start, start);
    const before = from[start - 2];
    for (const key of ['business', 'retail', 'cloud', 'reuse', 'automation']) {
      near(from[start - 1][key], (before[key] * 2) / 3 + target[key] / 3);
      near(from[start + 1][key], target[key]);
    }
    assert.deepEqual(marketAt(same, start, true).industry, marketAt(same, start).industry);
  }
  const seg = SEGMENTS[3];
  assert.ok(taskUnit({ ...seg, reuse: 0 }, POLICY, { cache: true }).hours > taskUnit(seg, POLICY).hours);
  assert.ok(taskUnit(seg, POLICY, { cache: true }).hours < taskUnit(seg, POLICY).hours);
});

test('Project cost, cumulative cash, cancellation and timing reconcile with independent replays', () => {
  const snapshot = exportRun(run);
  const x = investmentEffect(run, 10);
  const moves = run.history.map((x) => x.d);
  const skip = moves.map((d, i) => (i === 9 ? { ...d, project: 0 } : d));
  const alt = replay(same, skip);
  const later = replay(
    same,
    skip.map((d, i) => (i === 10 ? { ...d, project: 5 } : d)),
  );
  near(x.delta, last(run).equityValue - last(alt).equityValue);
  near(x.deferred.delta, last(run).equityValue - last(later).equityValue);
  assert.equal(x.launch, 12);
  assert.equal(x.points.length, 27);
  let cash = 0;
  x.points.forEach((pt) => {
    const i = pt.month - 1;
    cash += run.history[i].fcf - alt.history[i].fcf;
    near(pt.monthly, run.history[i].profit - alt.history[i].profit);
    near(pt.fcf, cash);
  });
  assert.equal(x.recovery, x.points.find((x) => x.fcf >= 0)?.month ?? null);
  const early = investmentEffect(run, 10, 'project', 10);
  assert.equal(early.deferred, null);
  assert.equal(early.points.length, 1);
  assert.equal(investmentEffect(run, 1).busy, true);
  assert.equal(investmentEffect(run, 1).deferred, null);
  assert.equal(investmentEffect(run, 10, 'project', 9), null);
  const e = debrief(run).find((x) => x.key === 'project' && x.month === 10);
  near(e.investment.deferred.delta, x.deferred.delta);
  assert.equal(exportRun(run), snapshot);
  const old = JSON.parse(snapshot);
  old.version = '3.0.0';
  near(last(readRun(JSON.stringify(old), same)).equityValue, last(run).equityValue);
});

test('Billing, deal, market and investment explanations follow the selected option in both languages', () => {
  for (const lang of ['ru', 'en']) {
    setLang(lang);
    const s = createInitialState('FIRST-TRY');
    const r = step(s, { deal: 4, billing: 1, project: 1 }, true).report;
    assert.match(cueFor(s, r, 'deal'), /XL/);
    const page = brief(s, null, r, 'project', true);
    assert.match(page, /Скидка на вход действует только при оплате за токены|Only metered input gets the discount/);
    assert.match(page, /против отсрочки|vs one-month delay/);
    const old = replay(
      same,
      run.history.slice(0, 11).map((x) => x.d),
    );
    const launch = step(old, run.history[11].d).state;
    assert.match(receipt(launch, old), /launch-link/);
    const trail = investmentTrail(launch, 12);
    assert.match(trail, /pay-bars/);
    assert.match(trail, /Стоимость к варианту с отсрочкой до М11|vs delaying until M11/);
    const notice = run.history.find((x) => x.market.industry.next);
    const panel = industryPanel(notice, true);
    assert.match(panel, /data-market-pick="billing"/);
    assert.doesNotMatch(trail + page + panel, /NaN|undefined|Infinity/);
    assert.ok(budget(old, {}, 6).rows.length === 6);
  }
});
