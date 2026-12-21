import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, step, finalScore } from '../src/model/engine.js';
import { budget, exportRun, policyWindow, readRun, replay, revisitPolicy } from '../src/model/analysis.js';
import { marketAt } from '../src/model/market.js';
import { OPTIONS, POLICY, SEGMENTS } from '../src/model/config.js';
import { taskUnit } from '../src/model/work.js';
import { agendaFor, topicFor, brief } from '../src/ui/guide.js';
import { setLang, setStrings } from '../../../shared/i18n.js';
import { STRINGS } from '../src/strings.js';
import { ANCHORS, play } from '../tools/anchors.mjs';

setStrings(STRINGS);
const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-5, x + ' vs ' + y);
const equity = (s) => finalScore(s).equityValue;

test('Late sales opportunity replaces a service question with no upside, without modifying the plan', () => {
  const moves = [{}, {burst:64}, {}, {project:2}, {}, {}, {rent:64}, {}, {buy:48}, {project:5},
    {}, {batchDeal:50}, {input:90}, {}, {}, {rent:64}, {deal:3}, {}, {rent:8}];
  const s = replay('audit-five-b-15', moves);
  const old = exportRun(s);
  const base = budget(s, {});
  const r = base.rows[0];
  const agenda = agendaFor(s);
  assert.equal(agenda.regular, 'service');
  assert.equal(agenda.primary, 'sales');
  assert.ok(OPTIONS.service.every(service => budget(s, { service }).profit <= base.profit));
  assert.ok(budget(s, {sales:2}).profit - base.profit > 50000);
  assert.equal(topicFor(s, r, 'service'), 'service');
  assert.deepEqual(agendaFor(readRun(old, s.seed)), agenda);
  assert.equal(topicFor(s, step(s, {sales:2}, true).report), agenda.primary);
  for (const lang of ['ru', 'en']) {
    setLang(lang);
    const html = brief(s, replay(s.seed, moves.slice(0, -1)), r, agenda.primary, true);
    assert.ok(html.includes('data-next="true" data-pick="' + agenda.secondary + '"'));
    assert.match(html, /<details class="why-now">/);
    assert.doesNotMatch(html, /NaN|undefined|Infinity/);
  }
  assert.equal(exportRun(s), old);
});

test('Lite-only compression never downgrades Pro, including retries and reserved work', () => {
  const base = replay('small-model', [{project:3}, {}, {}]);
  const reports = OPTIONS.compression.map(compression =>
    step(base, { compression, portfolio:2, deal:3, rent:128 }, true).report);
  const [off, both, lite] = reports;
  near(lite.prefill, off.prefill);
  near(lite.decode, off.decode);
  near(lite.contractRevenue, off.contractRevenue);
  near(lite.profit, off.profit);
  assert.ok(lite.segments[1].unit.success > both.segments[1].unit.success);
  const seg = SEGMENTS[3];
  const units = OPTIONS.compression.map(compression => taskUnit(seg,
    {...POLICY, portfolio:1, compression}, {quant:!!compression}));
  assert.ok(units[2].hours < units[0].hours && units[2].hours > units[1].hours);
  assert.ok(units[2].success > units[1].success);
  const next = step(base, {compression:2}).state;
  assert.equal(step(next).report.d.compression, 2);
  assert.equal(readRun(exportRun(next), next.seed).policy.compression, 2);
  for (const compression of [0,1,2]) {
    const r = step(next, {compression}).report;
    near(r.upkeep, 5900);
    near(r.research, 0);
    near(r.prefill + r.decode, r.windows.reduce((v,w) => v + w.used,0));
  }
});

test('Legacy v5 work is repriced using the current engine and does not inherit new choices', () => {
  const s = replay('old-five', [{project:3}, {}, {}, {compression:0}, {compression:1}]);
  const data = JSON.parse(exportRun(s));
  data.version = '5.0.0';
  near(equity(readRun(JSON.stringify(data), s.seed)), equity(s));
  delete data.moves[4].compression;
  assert.throws(() => readRun(JSON.stringify(data),s.seed));
});

test('Verification work uses public context and automation, with no check bills for metered work', () => {
  const seed = 'checks';
  for (const m of [1,11,24,36]) {
    const market = marketAt(seed, m);
    const row = market.rows[3];
    near(row.checkCost, 255 * (0.25 + 4.5 * (1 - market.industry.automation) ** 2) * Math.sqrt(row.context) * market.industry.checks / 2);
    near(marketAt(seed,m,true).rows[3].checkCost,row.checkCost);
  }
  const s = createInitialState(seed);
  assert.equal(step(s,{billing:0}).report.verification,0);
  assert.ok(step(s,{billing:1}).report.verification > 0);
});

test('Postgame timing isolates three months, subsequent orders, return date and monthly reversal', () => {
  const s = play('audit-five-a-2', ANCHORS.fleet);
  const log = exportRun(s);
  const x = revisitPolicy(s);
  assert.ok(x && x.reversal && x.month + 2 < x.end);
  const short = policyWindow(s, x, x.month + 2);
  const long = policyWindow(s, x, x.end);
  const start = x.month - 1;
  near(x.shortDelta, equity(short.run) - equity(s));
  near(x.delta, equity(long.run) - equity(s));
  near(x.actual, short.run.history.slice(start,start+3)
    .reduce((n,r) => n + r.profit - s.history[r.month-1].profit,0));
  assert.ok(x.monthly[x.reversal-x.month].profit < 0);
  assert.ok(x.monthly[x.reversal-x.month-1].profit >= 0);
  for (const r of short.run.history) {
    const expected = {...s.history[r.month-1].d};
    if (r.month >= x.month && r.month < x.month+3) expected[x.key] = x.after;
    assert.deepEqual(r.d, expected);
  }
  assert.equal(exportRun(s),log);
});
