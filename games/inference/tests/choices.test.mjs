import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, step, finalScore } from '../src/model/engine.js';
import { contractOffer, marketAt } from '../src/model/market.js';
import { debrief, replay, readRun, exportRun, budget, revisitPolicy } from '../src/model/analysis.js';
import { switchReady } from '../src/model/config.js';
import { deskView } from '../src/ui/desk.js';
import { topicFor, brief } from '../src/ui/guide.js';
import { levers } from '../src/ui/render.js';
import { play, ANCHORS } from '../tools/anchors.mjs';
import { setLang, setStrings } from '../../../shared/i18n.js';
import { STRINGS } from '../src/strings.js';

setStrings(STRINGS);
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.00001, a + ' vs ' + b);
const code = 'markets-5-1';
const initial = () => createInitialState(code);

test('Minimum clears this month, excess joins ordinary receivables. No double counting at renewal', () => {
  let s = initial();
  const quotes = [true, false, 'rush', 'soft'].map((f) => contractOffer(marketAt(code, 1, f), 3));
  assert.deepEqual(quotes, [quotes[0], quotes[0], quotes[0], quotes[0]]);
  near(quotes[0].fee, contractOffer(marketAt(code, 1), 1).fee * quotes[0].rate);
  for (let m = 1; m <= 7; m++) {
    const { state, report: r } = step(s, { deal: m === 7 ? 1 : 3, rent: m === 1 ? 32 : 0 }, 'rush');
    assert.equal(r.deal.start, m === 7 ? 7 : 1);
    if (m < 7) {
      near(r.deal.fee, quotes[0].fee);
      near(r.reserveCash, 0.9 * quotes[0].fee);
      assert.ok(r.contractRevenue > r.reserveCash);
    } else near(r.reserveCash, 0);
    near(state.receivable[1], r.segments[1].revenue - r.reserveCash);
    near(state.receivable[0], s.receivable[1] + r.segments[3].revenue);
    near(r.cash, s.cash + r.profit + r.dep - r.capex + r.loan - r.ar + s.receivable[0] + s.receivable[1]);
    s = state;
  }
  const short = step(initial(), { deal: 4, burst: 0 }, 'soft').report;
  assert.ok(short.held > 0 && short.reserveCash <= short.contractRevenue);
});

test('All five contract choices have winning states under identical follow-up actions', () => {
  const wins = [];
  for (const [suffix, anchor, m] of [
    [1, 'fleet', 13],
    [11, 'fleet', 7],
    [3, 'pro', 13],
    [3, 'fleet', 1],
    [1, 'fleet', 1],
  ]) {
    const s = play('markets-5-' + suffix, ANCHORS[anchor]);
    const options = [0, 1, 2, 3, 4].map((deal) => {
      const run = replay(
        s.seed,
        s.history.slice(0, m + 5).map((x) => ({ ...x.d, deal: x.month === m ? deal : 0 })),
      );
      assert.equal(run.month, m + 5);
      return run.history.slice(-6).reduce((sum, r) => sum + r.profit, 0);
    });
    wins.push(options.indexOf(Math.max(...options)));
  }
  assert.deepEqual(wins, [0, 1, 2, 3, 4]);
});

test('Switches unlock on commissioning, persist, reverse, keep maintenance and survive replay', () => {
  let s = step(initial(), { project: 1, caching: 0 }).state;
  assert.equal(s.policy.caching, 1);
  assert.equal(switchReady(s, 'caching'), false);
  s = step(s, { project: 3 }).state;
  assert.equal(switchReady(s, 'caching'), true);
  const on = step(s),
    off = step(s, { caching: 0 });
  assert.ok(on.report.cacheDiscount > 0);
  near(off.report.cacheDiscount, 0);
  near(on.report.upkeep, 4500);
  near(on.report.upkeep, off.report.upkeep);
  assert.equal(step(off.state).report.d.caching, 0);
  assert.deepEqual(step(off.state, { caching: 1 }).report.research, 0);
  s = step(off.state).state;
  const normal = step(s, { compression: 0 }),
    small = step(s);
  assert.ok(normal.report.segments[1].unit.success > small.report.segments[1].unit.success);
  near(normal.report.upkeep, 10400);
  near(small.report.upkeep, normal.report.upkeep);
  const restored = readRun(exportRun(normal.state), code);
  assert.deepEqual(restored.policy, normal.state.policy);
  assert.equal(debrief(restored).filter((x) => ['compression', 'caching'].includes(x.key)).length, 2);
  assert.deepEqual(
    budget(restored, {}, 2).rows.map((r) => r.d.compression),
    [0, 0],
  );
});

test('Older moves replay with both technologies enabled by default, v5 omissions fail validation', () => {
  const state = replay(code, [{ project: 1 }, {}, {}]);
  const log = JSON.parse(exportRun(state));
  for (const x of log.moves) {
    delete x.caching;
    delete x.compression;
  }
  assert.throws(() => readRun(JSON.stringify(log), code));
  log.version = '4.0.0';
  near(finalScore(readRun(JSON.stringify(log), code)).equityValue, finalScore(state).equityValue);
});

test('Guide, full controls, scenarios and monthly replay offer only available switches in RU/EN', () => {
  const s = replay(code, [{ project: 1 }, { project: 3 }, {}, {}]),
    prior = replay(code, [{ project: 1 }, { project: 3 }, {}]);
  for (const lang of ['ru', 'en']) {
    setLang(lang);
    const p = step(initial(), {}, true).report;
    assert.notEqual(topicFor(initial(), p, 'caching'), 'caching');
    const r = step(s, {}, true).report;
    for (const key of ['caching', 'compression']) {
      assert.equal(topicFor(s, r, key), key);
      const html = brief(s, prior, r, key, true);
      assert.ok(html.includes('data-policy="' + key + '"') && html.includes('mode-impact'));
      assert.ok(levers('lab', s, r).includes('data-policy="' + key + '"'));
      assert.doesNotMatch(html, /undefined|NaN|Infinity/);
    }
    const a = deskView(s, prior, r, 'service', { pane: 'scenarios', horizon: 1 });
    const b = deskView(s, prior, r, 'service', { pane: 'scenarios', horizon: 6 });
    assert.notEqual(a, b);
    assert.ok(a.includes('data-horizon="1" aria-pressed="true"'));
    const early = deskView(s, prior, r, 'caching', { pane: 'scenarios', fact: true, month: 1 });
    assert.doesNotMatch(early, /value="caching"/);
  }
});

test('Postgame alternative only changes one previously untouched policy from a market shift', () => {
  const s = play(code, ANCHORS.fleet),
    alt = revisitPolicy(s);
  assert.ok(alt && alt.forecast > 0);
  assert.equal(revisitPolicy(initial()), null);
  const i = alt.month - 1;
  assert.equal(s.history[i].market.industry.start, alt.month);
  assert.equal(s.history[i - 1].d[alt.key], s.history[i].d[alt.key]);
  const start = replay(
    code,
    s.history.slice(0, i).map((r) => r.d),
  );
  near(alt.forecast, budget(start, alt.run.history[i].d, 3).profit - budget(start, s.history[i].d, 3).profit);
  near(alt.delta, finalScore(alt.run).equityValue - finalScore(s).equityValue);
  for (const r of alt.run.history) {
    const d = { ...s.history[r.month - 1].d };
    if (r.month >= alt.month && r.month <= alt.end) d[alt.key] = alt.after;
    assert.deepEqual(r.d, d);
  }
});
