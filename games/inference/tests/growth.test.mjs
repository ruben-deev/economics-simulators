import test from 'node:test';
import assert from 'node:assert/strict';
import { setLang, setStrings } from '../../../shared/i18n.js';
import { STRINGS } from '../src/strings.js';
import { available, CHANNELS, recordOf, SEED_CAPITAL } from '../src/model/growth.js';
import { optionsFor, decisionsFor, PROJECTS } from '../src/model/config.js';
import { step, newService, projectAvailable, finalScore } from '../src/model/engine.js';
import {
  replay,
  budget,
  exportRun,
  readRun,
  equityPath,
  replayPath,
  pairedBudget,
  valueBridge,
  financeCsv,
  reviewDecisions,
} from '../src/model/analysis.js';
import { agendaFor, brief, topicMenu, roomPanel } from '../src/ui/guide.js';
import { deskView, pairOptions, journal } from '../src/ui/desk.js';
import { portfolioLedger, growthIssue } from '../src/ui/studio.js';

setStrings(STRINGS);
const seed = '2026-w52';
const service = (moves) => replay(newService(seed), moves);
const first = [{ burst: 8 }, { night: 15 }, { project: 2 }];

test('Pilot has exactly one decision across the plan, hall, menu, comparisons, and saved log', () => {
  const s = newService(seed),
    r = step(s, { burst: 6, night: 30, project: 2, buy: 8, loan: 200000, dev: 1 }, true).report;
  assert.equal(finalScore(s).equityValue, SEED_CAPITAL);
  assert.deepEqual(r.d, { ...decisionsFor(s), burst: 6 });
  assert.equal(r.owned, 8);
  assert.equal(r.rented, 0);
  assert.equal(r.segments.filter((x) => x.tasks).length, 2);
  assert.deepEqual(pairOptions(s, r, 'input'), []);
  assert.equal(agendaFor(s).primary, 'burst');
  assert.equal(agendaFor(s).secondary, null);
  for (const lang of ['ru', 'en']) {
    setLang(lang);
    const html = brief(s, null, r, 'burst', true);
    assert.doesNotMatch(
      html,
      /data-(?:pick|fleet|drill|options|pane|dial|pair-open)|data-action="(?:topics|full)"/,
    );
    assert.equal(html.match(/data-policy-value/g).length, 6);
    assert.equal(topicMenu(s, r).match(/data-topic/g).length, 1);
    assert.equal(roomPanel(r, 2, s).match(/data-plant/g).length, 1);
    assert.doesNotMatch(html, /undefined|NaN/);
    const m2 = service(first.slice(0, 1)),
      p = step(m2, {}, true).report;
    assert.doesNotMatch(
      brief(m2, s, p, 'night', true),
      /data-fleet|data-pair-open|data-action="full"|data-dial|data-pick="buy"/,
    );
    assert.doesNotMatch(
      deskView(m2, s, p, 'night', { pane: 'scenarios' }),
      /value="buy"|value="project"|value="billing"/,
    );
  }
  const bad = JSON.parse(exportRun(service(first)));
  bad.moves[0].dev = 1;
  assert.throws(() => readRun(JSON.stringify(bad)));
  const opening = first.map((x) => ({ ...x }));
  opening[0].burst = 6;
  assert.deepEqual(readRun(exportRun(service(opening))), service(opening));
  const bridge = valueBridge(null, r);
  assert.ok(Math.abs(Object.values(bridge).reduce((a, b) => a + b, 0) - r.equityValue + SEED_CAPITAL) < 0.01);
});

test('Successes determine access. A paused channel loses its recurring orders, not its track record', () => {
  const slow = service([{}, {}, {}]),
    fast = service(first);
  assert.ok(!available(slow, 'dev') && available(fast, 'dev'));
  const r = step(fast, { dev: 1 }, true).report,
    base = step(fast, {}, true).report;
  assert.equal(r.payroll - base.payroll, 23000);
  assert.equal(base.segments[0].filled, 0);
  assert.ok(r.segments[0].filled > 0);
  const started = step(fast, { dev: 1 }).state;
  assert.equal(step(started, {}).report.d.dev, 1);
  const paused = step(started, { dev: 0, night: 45 }).state;
  assert.equal(paused.base[0], 0);
  assert.equal(paused.history.at(-1).segments[0].tasks, 0);
  assert.ok(available(paused, 'dev'));
  assert.ok(financeCsv(paused).includes('plan_dev'));
  const f = pairedBudget(fast, {}, [
    ['dev', 1],
    ['rent', 8],
  ]);
  assert.equal(f.rows[3].profit, budget(fast, { dev: 1, rent: 8 }).profit);
  assert.ok(f.rows[1].profit < f.rows[0].profit || f.rows[1].rows[0].profit < f.rows[0].rows[0].profit);
});

test('Orders, one-year leases and credit can be combined before the service scales', () => {
  const s = service(first.slice(0, 2));
  const d = { rent: 8, buy: 16, loan: 200000, project: 2 };
  const a = step(s, d).state;
  assert.equal(a.debt, 200000);
  assert.equal(a.leases[0].end, 14);
  assert.equal(a.fleet[1].start, 5);
  assert.equal(a.projects[0].start, 5);
  const b = budget(s, d, 13);
  assert.equal(b.rows[1].owned, 8);
  assert.equal(b.rows[2].owned, 24);
  assert.equal(b.rows[11].rented, 8);
  assert.equal(b.rows[12].rented, 0);
  assert.ok(step(s, { buy: 64 }).state.done);
  assert.ok(!step(s, { buy: 40, loan: 1000000 }).state.done);
});

test('Legacy saves and no-intervention paths stay in their own economy', () => {
  const s = service(first),
    old = replay(seed, [{ night: 30, project: 2, buy: 8 }, {}]);
  const v9 = exportRun(old).replace('11.2.0', '9.4.1');
  assert.deepEqual(readRun(v9), old);
  assert.equal(equityPath(s).player[0], 1050000);
  assert.equal(equityPath(old).player[0], 2100000);
  assert.equal(replayPath(s, old), null);
  assert.deepEqual(equityPath(s).passive, service([{}, {}, {}]));
  assert.doesNotMatch(journal(s)[0].events.join(' '), /32/);
  assert.equal(readRun(exportRun(s)).serviceMode, true);
  assert.throws(() => readRun(exportRun(s).replace('11.2.0', '9.4.1')));
});

test('No forecast or new question consumes a future event or strands the player', () => {
  for (const code of [seed, 'ridge731', 'pine27', 'pacific2', 'audit-12', 'audit-56']) {
    let s = newService(code);
    const questions = [],
      known = new Set();
    while (!s.done) {
      const m = s.month + 1,
        a = agendaFor(s),
        r = step(s, {}, true).report;
      questions.push(a.issue);
      for (const k of Object.keys({ ...r.d })) {
        if (known.has(k)) assert.ok(available(s, k));
        if (available(s, k)) known.add(k);
      }
      for (const k of [a.primary, a.secondary].filter(Boolean)) {
        assert.ok(available(s, k));
        assert.ok(pairOptions(s, r, k).length > 0, code + ' ' + m + ' ' + k);
      }
      if (m === 1) assert.equal(known.size, 1);
      const d = {
        burst: m === 1 ? 8 : 24,
        dev: 1,
        corp: 1,
        agent: 1,
        portfolio: 3,
        rent: m > 2 && m < 18 ? 8 : 0,
        project: m === 3 ? 2 : m === 10 || m === 24 ? 5 : 0,
      };
      if (m % 6 === 1) {
        assert.doesNotMatch(portfolioLedger(s, r, false), /undefined|NaN/);
        assert.equal(agendaFor(s), a);
      }
      const next = step(s, d);
      if (next.report.d.project)
        assert.ok(projectAvailable(s, Object.keys(PROJECTS)[next.report.d.project - 1], r.market));
      for (const [k, c] of Object.entries(CHANNELS))
        if (next.report.d[k]) assert.ok(recordOf(s).success >= c.proof);
      s = next.state;
    }
    assert.ok(questions.filter((x) => x === 'due' || x === 'lead').length < 5);
    assert.deepEqual(readRun(exportRun(s)), s);
  }
});

test('Missed-opportunity search only offers feasible opening alternatives', () => {
  const stopped = service([{ burst: 4 }, { night: 15 }, { buy: 64 }]);
  const candidates = [...reviewDecisions(stopped)].filter((x) => x.month === 1);
  assert.ok(candidates.length);
  assert.ok(
    candidates.every((x) => x.key === 'burst' && optionsFor('burst', newService()).includes(x.after)),
  );
});

test('A material fleet return takes priority. A stable loss does not repeat the quarterly question', () => {
  const base = service([...first, ...Array.from({ length: 11 }, () => ({ dev: 1, burst: 24 }))]);
  const prev = base.history.at(-1),
    q = { issue: 'review', primary: 'output' };
  const s = {
    ...base,
    leases: [
      { end: base.month, units: 24 },
      { end: base.month + 2, units: 8 },
    ],
  };
  const f = { ...step(s, {}, true).report, cash: 320000, profit: prev.profit - prev.revenue };
  const expiry = growthIssue(s, f, q, () => true);
  assert.equal(expiry.issue, 'returned');
  assert.equal(expiry.returned, 24);

  function quarter(before) {
    const history = Array.from({ length: 18 }, (_, i) => ({
      ...prev,
      month: i + 1,
      success: 200,
      d: { ...prev.d, dev: 1 },
      prefill: 4000,
      decode: 2000,
      utilization: 0.56,
      segments: prev.segments.map((x, j) =>
        j === 4 ? { ...x, filled: 20 } : j ? x : { ...x, cm: i < 15 ? before : 10000 },
      ),
    }));
    const company = {
      ...base,
      month: 18,
      history,
      leases: [],
      deal: null,
      policy: { ...base.policy, dev: 1 },
    };
    return growthIssue(company, { ...f, month: 19 }, q, (k) => available(company, k));
  }
  assert.equal(quarter(45000).issue, 'cohort');
  assert.notEqual(quarter(10000).issue, 'cohort');
});

test('The cloud choice has different answers across markets', () => {
  const winners = new Set();
  for (let i = 1; i <= 100; i++) {
    const s = newService('audit-' + i);
    const rows = optionsFor('burst', s).map((burst) => step(s, { burst }, true).report);
    winners.add(rows.sort((a, b) => b.profit - a.profit)[0].d.burst);
  }
  assert.ok(winners.size >= 4);
});
