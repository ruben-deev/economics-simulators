import test from 'node:test';
import assert from 'node:assert/strict';
import { setLang, setStrings } from '../../../shared/i18n.js';
import { STRINGS } from '../src/strings.js';
import { newCloud, newService, step, createInitialState, finalScore } from '../src/model/engine.js';
import { readiness, footprint, available } from '../src/model/growth.js';
import {
  budget,
  replay,
  readRun,
  exportRun,
  replayPath,
  pairedBudget,
  equityPath,
  financeCsv,
} from '../src/model/analysis.js';
import { receipt, brief, briefing, topicMenu, agendaFor, roomPanel } from '../src/ui/guide.js';
import { usd } from '../src/ui/render.js';
import { cloudSignal, fleetLedger, cloudHypothesis, capacityTerms } from '../src/ui/cloud.js';
import { reportReady, pairOptions, deskView } from '../src/ui/desk.js';
const code = '2026-w52';
const opening = [{ burst: 8 }, { night: 15 }];
const m3 = { project: 2, rent: 8 };
const toM6 = [...opening, m3, { live: 1, service: 2 }, { portfolio: 3 }, { output: 125 }];
const played = (moves) => replay(newCloud(code), moves);
setStrings(STRINGS);

test('A provider sells two workloads through a single API, with only external overflow to set on M1', () => {
  const s = newCloud(code);
  const r = step(
    s,
    { live: 1, corp: 1, agent: 1, night: 30, buy: 24, loan: 200000, project: 2 },
    true,
  ).report;
  assert.deepEqual(
    r.segments.filter((x) => x.tasks > 0).map((x) => x.id),
    ['dev', 'bulk'],
  );
  assert.equal(s.cash, 802000);
  assert.equal(finalScore(s).equityValue, 1050000);
  assert.equal(r.owned, 8);
  assert.equal(r.rented, 0);
  assert.equal(r.d.live, 0);
  assert.equal(r.capex, 0);
  assert.equal(Math.round(r.loss), 30182);
  assert.deepEqual(
    Object.keys(r.d).filter((k) => available(s, k)),
    ['burst'],
  );
  assert.deepEqual(pairOptions(s, r, 'live'), []);
  for (const lang of ['ru', 'en']) {
    setLang(lang);
    const intro = briefing(s, r),
      start = brief(s, null, r, 'burst', true);
    assert.match(intro, /API/);
    assert.doesNotMatch(intro + start, /магазин|retailer|shopper|отзыв/i);
    assert.equal(1, topicMenu(s, r).match(/data-topic/g).length);
    assert.equal(1, roomPanel(r, 2, s).match(/data-plant/g).length);
    assert.doesNotMatch(start, /data-(?:pick|fleet|drill|options|pane|dial|pair-open)/);
  }
  assert.ok(!reportReady(s, 'fleet'));
  assert.ok(!reportReady(played([{}]), 'fleet'));
  assert.ok(reportReady(played(opening), 'fleet'));
});

test('A forecast cannot sign up a customer. Measured latency and fill can, and past evidence persists', () => {
  const start = played(opening),
    none = step(start, { project: 2 }),
    lease = step(start, m3);
  assert.deepEqual(
    [none, lease].map((x) => Math.round(x.report.segments[0].ttft)),
    [651, 411],
  );
  assert.equal(available(none.state, 'live'), false);
  assert.equal(available(lease.state, 'live'), true);
  assert.equal(lease.report.d.live, 0);
  assert.equal(readiness(lease.state).live, 3);
  assert.equal(readiness(start).live, 0);
  const f = budget(start, m3);
  assert.match(cloudHypothesis(start, f.rows[0], f, budget(start, {}), []), /M4/);
  assert.equal(available(start, 'live'), false);
  const active = step(lease.state, { live: 1 });
  assert.equal(active.report.payroll, 48000);
  assert.ok(active.report.segments[2].tasks > 0);
  const paused = step(active.state, { live: 0 });
  assert.equal(paused.report.payroll, 25000);
  assert.equal(paused.report.segments[2].tasks, 0);
  assert.ok(available(paused.state, 'live'));
  assert.ok(financeCsv(paused.state).includes('plan_live'));
  const massive = { ...none.state, history: none.state.history.map((r) => ({ ...r, success: 1e6 })) };
  assert.equal(available(massive, 'live'), false);
  assert.equal(available(massive, 'corp'), false);
  assert.equal(available(massive, 'agent'), false);
});

test('Overflow explains the jobs actually saved. Later launch decisions use the latest latency', () => {
  const opening = newCloud('neva72');
  const playedM1 = step(opening, { burst: 12 }).state;
  const late = played([...toM6, { live: 0 }, {}, {}]);
  const forecast = step(late, {}, true).report;
  for (const lang of ['ru', 'en']) {
    setLang(lang);
    const msg = receipt(playedM1, opening);
    assert.match(msg, /(?:Облако помогло|Overflow let you).*13[.,]60.*25[.,]17/);
    const signal = cloudSignal(late, forecast, 'live');
    assert.match(signal, /[МM]9 ·/);
    assert.ok(signal.includes(String(Math.round(late.history.at(-1).segments[0].ttft))));
  }
});

test('Enterprise reliability, model tests and long contexts are separate. Signed commitments survive a pause', () => {
  const business = played(toM6);
  const sales = step(business, { sales: 2 }, true).report;
  setLang('en');
  assert.match(brief(business, played(toM6.slice(0,-1)), sales, 'sales', true), /both services off/);
  assert.equal(readiness(business).corp, 6);
  assert.ok(!available(played(toM6.slice(0, -1)), 'corp'));
  assert.ok(!available(business, 'agent'));
  assert.equal(available(business, 'deal'), false);
  const setup = [...toM6, { burst: 24, corp: 1 }, { buy: 16, loan: 200000 }];
  const ready = played(setup);
  assert.ok(available(ready, 'deal'));
  const signed = step(ready, { deal: 3 }).state;
  const paused = step(signed, { corp: 0, deal: 2 });
  assert.equal(paused.report.d.deal, 0);
  assert.deepEqual(paused.report.deal, signed.deal);
  assert.ok(paused.report.contractRevenue > 0);
  const up = played([...setup, {}, { project: 5 }, {}, {}]);
  assert.equal(readiness(up).agent, 12);
  assert.ok(!available(played([...setup, {}, {}, {}, {}]), 'agent'));
  assert.ok(step(up, { agent: 1 }).report.segments[3].tasks > 0);
});

test('An order pays upfront, uses existing slots first and begins colocation only on arrival', () => {
  const s = played(opening);
  const a = budget(s, { buy: 8 }, 3),
    b = budget(s, { buy: 16 }, 3);
  assert.equal(a.rows[0].owned, 8);
  assert.equal(a.rows[1].owned, 8);
  assert.equal(a.rows[0].racks, 8 * 136);
  assert.equal(a.rows[0].capex, a.rows[0].market.unit * 8);
  const r = a.rows[2];
  assert.equal(r.site.spare, 8);
  assert.equal(b.rows[2].site.spare, 0);
  assert.equal(r.site.cabinets, 1);
  assert.equal(r.racks, b.rows[2].racks);
  assert.equal(r.racks, 8 * 136 + r.site.monthly);
  const pending = step(s, { buy: 8 }).state;
  const next = budget(pending, { buy: 8 }, 3);
  assert.equal(next.rows[2].site.spare, 0);
  assert.equal(next.rows[2].racks, r.racks);
  assert.match(capacityTerms(pending, next.rows[0]), /\$0/);
  const rent = budget(s, { rent: 16 }, 13);
  assert.equal(rent.rows[0].racks, 8 * 136);
  assert.equal(rent.rows[0].rentCost, 16 * 720 * rent.rows[0].market.rent);
  assert.equal(rent.rows[11].rented, 16);
  assert.equal(rent.rows[12].rented, 0);
  assert.equal(footprint(code, 32).cabinets, 2);
  assert.notEqual(footprint(code, 32).monthly, footprint('audit-2', 32).monthly);
  assert.equal(
    pairedBudget(s, {}, [
      ['buy', 8],
      ['rent', 8],
    ]).rows[3].profit,
    budget(s, { buy: 8, rent: 8 }).profit,
  );
});

test('Productive hours include idle fleet charges and never divide a standby bill by zero', () => {
  setLang('en');
  const start = played(toM6);
  for (const limit of [0, 24]) {
    const r = step(start, { burst: limit, corp: 1 }, true).report;
    const html = fleetLedger(start, r, false);
    const hours = (field) => r.windows.reduce((v, w) => v + w[field], 0);
    assert.ok(html.includes('Cost per busy GPU hour'));
    assert.ok(
      html.includes(usd((r.racks + r.energyUse + r.idlePower + r.rentCost + r.dep) / hours('base'), 2)),
    );
    if (limit) {
      assert.ok(hours('burst') > 0);
      assert.ok(html.includes(usd((r.cloudCost + r.standby) / hours('burst'), 2)));
    } else assert.ok(html.includes('No work'));
  }
});

test('Fjord64: an expected sales dip, a real decline and a two-month slide ask different questions', () => {
  const changes = {
    1: { burst: 8 },
    2: { night: 15 },
    3: { rent: 16, night: 0 },
    4: { live: 1 },
    8: { burst: 12 },
    11: { project: 5 },
    15: { rent: 16 },
    22: { project: 5 },
    27: { rent: 8, sales: 1 },
    32: { input: 65 },
  };
  let s = newCloud('fjord64'),
    prior;
  const seen = [];
  for (let m = 1; m <= 36; m++) {
    if (m >= 28 && m <= 30) {
      const a = agendaFor(s);
      seen.push(a.issue);
      const r = step(s, {}, true).report;
      for (const lang of ['ru', 'en']) {
        setLang(lang);
        const html = brief(s, prior, r, a.primary, true);
        assert.doesNotMatch(html, /undefined|NaN/);
        if (m === 29) {
          const last = s.history.at(-1);
          const effect = last.profit - step(prior, { ...last.d, sales: 0 }).report.profit;
          assert.ok(html.includes(usd(effect)));
          assert.match(html, /Окупается ли отдел|sales team paying/);
        }
        if (m === 30) assert.match(html, /За что выставлять|What should you bill/);
      }
    }
    prior = s;
    s = step(s, changes[m] || {}).state;
  }
  assert.deepEqual(seen, ['customers', 'salesReturn', 'outcomes']);
  assert.equal(Math.round(finalScore(s).equityValue), 5408960);
});

test('Three economic editions replay independently, including 10.0 and 9.4.1 journals', () => {
  const s = played(toM6),
    legacy = replay(newService(code), [...opening, m3, { dev: 1 }]);
  const classic = replay(createInitialState(code), [{ burst: 24 }, { night: 15 }]);
  for (const [x, version] of [
    [s, '10.1.0'],
    [legacy, '10.0.0'],
    [classic, '9.4.1'],
  ]) {
    const log = JSON.parse(exportRun(x));
    assert.deepEqual(readRun(JSON.stringify({ ...log, version })), x);
  }
  assert.equal(replayPath(s, legacy), null);
  assert.equal(replayPath(s, classic), null);
  assert.equal(equityPath(s).passive.neo, true);
  assert.throws(() => readRun(exportRun(s).replace('10.1.0', '10.0.0')));
  assert.throws(() => readRun(exportRun(s).replace('"neo"', '"service"')));
  const bad = JSON.parse(exportRun(s));
  bad.moves[0].live = 1;
  assert.throws(() => readRun(JSON.stringify(bad)));
});

test('The question, the plant and the plan stay actionable across changing workloads', () => {
  for (const seed of [
    code,
    'inference',
    'audit-2',
    'audit-15',
    'audit-19',
    'audit-53',
    'audit-77',
    'audit-88',
  ]) {
    let s = newCloud(seed);
    const seen = new Set();
    while (!s.done) {
      const m = s.month + 1;
      const r = step(s, {}, true).report;
      const a = agendaFor(s);
      for (const k of [a.primary, a.secondary].filter(Boolean)) {
        assert.ok(available(s, k), seed + ' M' + m + ' ' + k);
        assert.ok(pairOptions(s, r, k).length > 0);
      }
      for (const k of Object.keys(r.d)) {
        if (seen.has(k)) assert.ok(available(s, k));
        if (available(s, k)) seen.add(k);
      }
      if (m >= 3 && m % 3 === 0) {
        const f = step(s, { rent: 8 }, true).report;
        const html = fleetLedger(s, f, false) + deskView(s, null, f, a.primary, { pane: 'fleet' });
        assert.doesNotMatch(html, /undefined|NaN|Infinity|M37\b.*(?:available|доступ)/);
      }
      s = step(s, {
        burst: m === 1 ? 8 : 24,
        rent: [3, 15, 27].includes(m) ? 16 : 0,
        live: 1,
        corp: 1,
        agent: 1,
        portfolio: 3,
        service: m % 5 === 0 ? 2 : 1,
        project: m === 3 ? 2 : [10, 24].includes(m) ? 5 : 0,
      }).state;
    }
    assert.deepEqual(readRun(exportRun(s)), s);
  }
});
