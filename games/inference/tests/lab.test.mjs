import test from 'node:test';
import assert from 'node:assert/strict';
import { setLang, setStrings } from '../../../shared/i18n.js';
import { STRINGS } from '../src/strings.js';
import { SEGMENTS, optionsFor, totalOf } from '../src/model/config.js';
import { available, CHANNELS, siteTerms } from '../src/model/growth.js';
import { newLab, newCloud, step, finalScore } from '../src/model/engine.js';
import {
  exportRun,
  readRun,
  replay,
  replayPath,
  pairedBudget,
  budget,
  investmentEffect,
} from '../src/model/analysis.js';
import { benchmark, labProject, workflow, difficult } from '../src/model/lab.js';
import { taskUnit } from '../src/model/work.js';
import { control, run } from '../tools/lab-strategies.mjs';
import { ledgerRows, investmentTrail, pairOptions, deskView } from '../src/ui/desk.js';
import { topicMenu, brief, agendaFor } from '../src/ui/guide.js';
import { labPanel, labRecap } from '../src/ui/lab.js';
setStrings(STRINGS);
const code = '2026-w52';
const reference = run(code);
const before = (n) =>
  replay(
    reference,
    reference.history.slice(0, n - 1).map((x) => x.d),
  );
const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-6, `${x} ≠ ${y}`);
test('The original cloud, finance and replay rules remain independently playable', () => {
  const old = replay(newCloud(code), [{ burst: 8 }, { night: 15 }, { project: 2 }]);
  assert.deepEqual(readRun(exportRun(old).replace('11.1.0', '10.1.0')), old);
  assert.equal(available(old, 'effort'), false);
  assert.equal(replayPath(reference, old), null);
  assert.deepEqual(readRun(exportRun(reference)), reference);
  assert.equal(Math.round(finalScore(reference).equityValue), 11460676);
  const x = JSON.parse(exportRun(reference));
  x.moves[12].effort = 256;
  assert.throws(() => readRun(JSON.stringify(x)));
  assert.throws(() => readRun(exportRun(reference).replace('11.1.0', '10.1.0')));
});
test('One opening control. Bench, reasoning and longer chains appear progressively', () => {
  const first = newLab(code);
  assert.deepEqual(
    Object.keys(first.policy).filter((k) => available(first, k)),
    ['burst'],
  );
  assert.equal(labPanel(first, step(first).report, 'burst', {}), '');
  assert.ok(!topicMenu(before(24), reference.history[23]).includes('data-topic="effort"'));
  assert.deepEqual(optionsFor('effort', before(25)), [0, 256, 1024, 3072]);
  assert.deepEqual(optionsFor('agent', before(26)), [0, 1]);
  assert.deepEqual(optionsFor('agent', before(27)), [0, 1, 3]);
  assert.deepEqual(optionsFor('agent', before(30)), [0, 1, 3, 6]);
  assert.deepEqual(pairOptions(before(30), reference.history[29], 'agent'), [0, 1, 6]);
  assert.equal(agendaFor(before(25)).primary, 'effort');
  assert.equal(agendaFor(before(27)).primary, 'agent');
  assert.equal(agendaFor(before(30)).primary, 'agent');
});
test('Same software, identical trace and hardware. Project preview isolates a single launch', () => {
  const r = reference.history[12];
  const changed = {
    ...r,
    capacity: 1e6,
    owned: 100,
    rented: 48,
    month: 31,
    market: reference.history[34].market,
    d: { ...r.d, effort: 3072, input: 35, output: 200, agent: 6, night: 45, burst: 64, billing: 1 },
  };
  for (const kind of ['mix', 'hard', 'chain']) {
    const b = benchmark(r, kind);
    assert.deepEqual(b, benchmark(changed, kind));
    near(b.solved * b.cost, 16 * 720 * 2);
    assert.deepEqual(benchmark(labProject(r), kind), benchmark(reference.history[14], kind));
  }
  assert.ok(benchmark(reference.history[19], 'chain').solved > 2 * benchmark(r, 'chain').solved);
  const launch = investmentEffect(reference, 13);
  assert.equal(launch.launch, 15);
  assert.ok(launch.points[2].discount > 0);
});
test('Thinking improves the first answer with diminishing returns, increases latency and reduces retries', () => {
  const r = reference.history[31],
    d = { ...r.d, portfolio: 1 };
  const test = (e, billing = 0) =>
    taskUnit(difficult(SEGMENTS[0], e), { ...d, billing }, r.tech, r.generation);
  const [a, b, c, h] = [0, 256, 1024, 3072].map((x) => test(x));
  assert.ok(a.retry > b.retry && b.retry > c.retry && c.retry > h.retry);
  assert.ok(a.success < b.success && b.success < c.success && c.success < h.success);
  assert.ok((a.retry - b.retry) / 256 > (c.retry - h.retry) / 2048);
  assert.ok(a.decode < c.decode && a.latency < c.latency && a.requests > c.requests);
  assert.ok(c.perSuccess > a.perSuccess);
  near(test(0, 1).perSuccess, test(3072, 1).perSuccess);
  const fixed = before(30);
  const choices = [0, 256, 1024, 3072].map((e) => step(fixed, { agent: 1, effort: e }, true).report);
  assert.ok(choices[2].profit > choices[0].profit && choices[2].profit > choices[3].profit);
});
test('Long runs read a growing trace. A failed intermediate step is not a paid outcome', () => {
  const r = reference.history[31];
  const trace = (n, caching = 1, billing = 1) =>
    workflow(SEGMENTS[3], { ...r.d, billing }, { ...r.tech, cache: !!caching }, r.generation, 1.5, n);
  const a = trace(3),
    b = trace(6),
    c = trace(6, 0);
  assert.ok(b.steps < 6 && b.steps > 3 && b.success < a.success && b.input / b.steps > a.input / a.steps);
  assert.ok(b.prefill < c.prefill && b.latency < c.latency);
  near(b.bill, b.success * b.successFee);
  near(b.successFee, c.successFee);
  near(b.hours, b.prefill + b.decode);
  near(b.requests, b.steps + b.retry);
  assert.ok(trace(6, 1, 0).bill < trace(6, 0, 0).bill);
  const s = before(31);
  const r6 = step(s, { agent: 6 }).report,
    chain = r6.products.chain;
  assert.ok(chain.check > 0 && chain.removed > 0 && chain.solved < chain.served);
  assert.ok(r6.products.reason.solved < step(s, { agent: 1 }).report.products.reason.solved);
});
test('Contract staffing survives closing sales. Lease covers energy, hosting and funding', () => {
  const s = before(10);
  const on = step(s, { deal: 3 }).state;
  const off = step(on, { corp: 0 }).report;
  assert.ok(off.contractWork > 0 && off.segments[1].filled > 0);
  near(off.contractSupport, CHANNELS.corp.cost * 0.6);
  near(step(on, { corp: 1 }).report.payroll - off.payroll, 0.4 * CHANNELS.corp.cost);
  const { market: m } = off;
  assert.ok(
    m.rent >=
      (m.unit * (1 / 36 + (0.16 * 0.6) / 12)) / 720 + siteTerms(code).rate / 720 + 0.8 * m.power - 1e-8,
  );
});
test('Work, discounts, staffed services, checks and invoices reconcile including shifted batch traffic', () => {
  for (let i = 1; i <= 8; i++) {
    let s = newLab('audit-' + i);
    while (!s.done) {
      const m = s.month + 1;
      const { state, report: r } = step(s, {
        ...control(m),
        ...(m >= 26
          ? { night: 15, batchDeal: 25, agent: m >= 30 ? 6 : 3, billing: i % 2, effort: i % 2 ? 1024 : 256 }
          : {}),
      });
      near(
        r.profit,
        totalOf(
          ledgerRows(r).filter((x) => !x.subtotal),
          (x) => x.v,
        ),
      );
      near(r.cash, s.cash + r.profit + r.dep - r.deltaAR - r.capex + r.loan);
      near(
        r.prefill + r.decode,
        totalOf(r.windows, (w) => w.used),
      );
      near(
        r.cm,
        totalOf(r.segments, (x) => x.cm),
      );
      near(
        r.costPerMillion * (r.input + r.output),
        r.variable + r.rentCost + r.dep + r.owned * 720 * 0.34 * r.market.power + r.racks + r.standby,
      );
      near(
        r.promptBill +
          r.outputBill -
          r.cacheDiscount -
          r.batchDiscount -
          r.nightRebate +
          r.contractBill -
          r.credits,
        r.revenue,
      );
      assert.ok(r.success <= r.filled + 1e-7 && r.filled <= r.tasks + 1e-7);
      for (const w of r.windows) assert.ok(w.used + w.held <= w.provisioned + 1e-7);
      for (const x of Object.values(r.products))
        assert.ok(x.work <= r.prefill + r.decode + 1e-7 && x.solved <= x.served + 1e-7);
      s = state;
    }
  }
});
test('Compare, forecast and fact views use the same controls. No unlocalized text in the new panels', () => {
  for (const lang of ['ru', 'en']) {
    setLang(lang);
    for (const m of [13, 17, 23, 25, 27, 30, 35]) {
      const s = before(m),
        prior = before(m - 1),
        r = step(s, control(m), true).report;
      const k = agendaFor(s).primary;
      const html =
        brief(s, prior, r, k, true, { bench: 'chain' }) +
        deskView(s, prior, r, k, { pane: 'clients', fact: true }) +
        investmentTrail(s, s.month) +
        labRecap(s);
      assert.doesNotMatch(html, /undefined|NaN|Infinity|\[object Object\]/);
      if (m === 13) assert.match(html, /data-bench="chain"/);
      if (m === 25) assert.match(html, /data-policy="effort"/);
      if (lang === 'en') assert.doesNotMatch(labRecap(s), /[А-Яа-я]/);
    }
  }
});

test('Payment terms reverse the economics of extending the SAME agent run', () => {
  const active = run('play-5');
  const s = replay(active,active.history.slice(0,29).map(x=>x.d));
  const pair = pairedBudget(
    s,
    {},
    [
      ['agent', 6],
      ['billing', 1],
    ],
    1,
  );
  const [short, long, verifiedShort, verifiedLong] = pair.rows;
  near(long.profit, budget(s, { agent: 6 }, 1).profit);
  assert.ok(long.profit < short.profit);
  assert.ok(verifiedLong.profit > verifiedShort.profit);
  assert.ok(pair.interaction > 0);
  assert.deepEqual(
    pair.rows.map((v) => v.rows[0].month),
    [30, 30, 30, 30],
  );
  for (const {
    rows: [r],
  } of pair.rows) {
    const chain = r.products.chain;
    near(chain.solved, chain.served * chain.accuracy);
    assert.ok(chain.delay > 10000);
  }
});

test('Three different products can create more value on different markets', () => {
  const results = ['audit-18', 'audit-62', 'audit-2'].map((seed) => {
    const candidates = ['volume', 'reason', 'verified'].map(
      (kind) => finalScore(run(seed, kind)).equityValue,
    );
    return candidates.indexOf(Math.max(...candidates));
  });
  assert.deepEqual(results, [0, 1, 2]);
});
