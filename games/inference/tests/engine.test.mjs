import test from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/rng.js';
import { SEEDS } from '../../../shared/tools/measure.js';
import { ACTIONS, OPTIONS, POLICY, SEGMENTS, HOURS, START, totalOf } from '../src/model/config.js';
import { taskUnit, shiftLoad, dispatch, tariff } from '../src/model/work.js';
import { marketAt } from '../src/model/market.js';
import { createInitialState, step, finalScore } from '../src/model/engine.js';
import { factors, debrief, replay, compareMonth, exportRun, readRun } from '../src/model/analysis.js';
import { measure } from '../tools/anchors.mjs';

const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-6, `${x} ≠ ${y}`);
test('Два окна, одинаковые распределитель и тариф в задаче и в основной игре', () => {
  function trial(discount, moved, added, refill) {
    const demand = shiftLoad([4, 10], moved, added);
    demand[1] += refill;
    const sold = demand.map((want) => dispatch([{ want }], 10, 0, 0).used);
    const profit = sold[0] * (tariff(100, discount) - 20) + sold[1] * (100 - 20) - 1050;
    return [profit, (sold[0] + sold[1]) / 20];
  }
  assert.deepEqual(trial(0, 0, 0, 0), [70, 0.7]);
  assert.deepEqual(trial(0.3, 3, 2, 0), [-40, 0.8]);
  assert.deepEqual(trial(0.3, 3, 2, 2), [120, 0.9]);
});

test('В полной модели скидка увеличивает загрузку, но знак прибыли зависит от рынка', () => {
  const results = SEEDS.map((seed) => {
    const s = createInitialState(seed);
    const r = step(s, { night: 30 }).report,
      base = step(s).report;
    const cf = compareMonth(s, r, false);
    near(cf.nightProfit, r.profit - base.profit);
    near(r.tasks, base.tasks + r.added);
    assert.ok(r.nightRebate >= r.cannibalized && r.cannibalized > 0);
    assert.ok(r.moved > 0 && r.added > 0 && cf.refill <= r.moved);
    return cf;
  });
  assert.ok(results.some((x) => x.nightUtil > 0 && x.nightProfit < 0));
  assert.ok(results.some((x) => x.nightProfit > 0 && x.refill > 0));
});

test('Дешёвый запрос агента дороже за успех. Ошибки связаны, переход на Pro меняет результат', () => {
  const seg = SEGMENTS[3];
  const [lite, fallback, pro] = [0, 1, 2].map((portfolio) => taskUnit(seg, { ...POLICY, portfolio }));
  assert.ok(lite.perRequest < pro.perRequest && lite.perSuccess > pro.perSuccess);
  assert.ok(fallback.success > lite.success && fallback.hours > lite.hours);
  near(fallback.fallback, 1 - seg.lite);
  near(taskUnit({ ...seg, rho: 1 }, { ...POLICY, portfolio: 0 }).success, seg.lite);
  const improved = taskUnit(seg, POLICY, {}, 1);
  assert.ok(improved.input + improved.output < pro.input + pro.output && improved.success > pro.success);
  const cache = taskUnit(seg, POLICY, { cache: true });
  assert.ok(cache.bill < pro.bill && cache.prefill < pro.prefill);
  near(cache.decode, pro.decode);
  near(
    taskUnit(seg, { ...POLICY, billing: 1 }, { cache: true }).bill,
    taskUnit(seg, { ...POLICY, billing: 1 }).bill,
  );
});

test('Клиент XL вытесняет розницу, на свободном парке может быть выгоден', () => {
  const s = createInitialState('замер-1');
  for (const [d, positive] of [
    [{}, false],
    [{ rent: 64 }, true],
  ]) {
    const base = step(s, d).report,
      r = step(s, { ...d, deal: 2 }).report;
    assert.equal(r.profit > base.profit, positive);
  }
  const first = step(s, { deal: 2 }).state;
  const again = step(first, { deal: 1 }).report;
  assert.equal(again.deal.size, 2);
  assert.equal(again.d.deal, 0);
  assert.equal(replay(s.seed, [{ deal: 2 }, {}, {}, {}, {}, {}, {}]).deal, null);
  assert.ok(first.history[0].fcf < 0 && first.history[0].profit > 0);
});

test('Поставка, срок аренды, поддержка, разовые решения и замена поколения', () => {
  const seed = 'test';
  const s = replay(seed, [{ buy: 8, rent: 8, project: 1, night: 15 }, {}, {}]);
  const [a, b, c] = s.history;
  assert.equal(a.owned, 32);
  assert.equal(b.owned, 32);
  assert.equal(c.owned, 40);
  assert.ok(a.capex > 0 && b.capex === 0 && c.dep > b.dep);
  assert.ok(a.research > 0 && !b.upkeep && c.upkeep > 0);
  assert.equal(c.d.night, 15);
  for (const k of Object.keys(ACTIONS)) assert.equal(c.d[k], 0);
  const long = replay(seed, [{ rent: 8 }, ...Array(12).fill({})]);
  assert.equal(long.history[11].rented, 8);
  assert.equal(long.history[12].rented, 0);
  const release = marketAt(seed, 1).releases[0];
  const h = replay(seed, Array(release).fill({})).history;
  assert.ok(h[release - 1].salvage < h[release - 2].salvage * 0.9);
});

test('Рынок не зависит от игрока, конкуренты и последствия решений зависят', () => {
  const s = createInitialState('2026-w52');
  const untouched = JSON.stringify(s);
  const a = step(s, { night: 30, input: 50 }).state,
    b = step(s).state;
  assert.equal(JSON.stringify(s), untouched);
  assert.deepEqual(a.history[0].market, b.history[0].market);
  assert.notDeepEqual(a.rivals, b.rivals);
  assert.deepEqual(step(a).report.market, step(b).report.market);
  assert.deepEqual(step(s).state, b);
  const result = replay(s.seed, [{ night: 15 }, {}, { night: 30 }, {}, {}]);
  const changes = debrief(result);
  const alt = replay(s.seed, [{}, {}, { night: 30 }, {}, {}]);
  near(
    changes.find((x) => x.month === 1).delta,
    finalScore(result).equityValue - finalScore(alt).equityValue,
  );
});

test('Повтор пересчитывает результат и отклоняет несовместимые или неверные ходы', () => {
  const s = replay('AB', [{ rent: 16, project: 1 }, { night: 45 }]);
  const data = exportRun(s);
  assert.deepEqual(readRun(data, 'AB'), s);
  assert.throws(() => readRun(data, 'OTHER'));
  const x = JSON.parse(data);
  x.score = 1e12;
  assert.deepEqual(readRun(JSON.stringify(x)), s);
  x.moves[0].buy = -16;
  assert.throws(() => readRun(JSON.stringify(x)));
  assert.throws(() => readRun('{"game":"<svg>"}'));
});

test('Просрочка ликвидности завершает партию, долг не создаёт стоимость', () => {
  const s = createInitialState('AB');
  const a = step(s).report,
    b = step(s, { loan: 500000 }).report;
  assert.ok(b.cash > a.cash && b.equityValue <= a.equityValue);
  const bust = step(s, { buy: 64 }).state;
  assert.ok(bust.done && bust.cash < 0);
  assert.throws(() => step(bust));
});

test('Физический баланс, P&L, денежный поток и мост прибыли на 96 траекториях', () => {
  const random = createRng('audit');
  for (let i = 0; i < 96; i++) {
    let s = createInitialState('audit-' + i);
    while (!s.done) {
      const d = Object.fromEntries(
        Object.entries(OPTIONS).map(([k, opts]) => [k, opts[Math.floor(random() * opts.length)]]),
      );
      if (random() < 0.9) d.buy = 0;
      if (random() < 0.76) d.rent = 0;
      const { state, report: r } = step(s, d);
      const prev = s.history[s.month - 1];
      for (const [k, v] of Object.entries(r)) if (typeof v === 'number') assert.ok(Number.isFinite(v), k);
      near(
        r.profit - (prev ? prev.profit : 0),
        totalOf(factors(prev, r), (x) => x.delta),
      );
      near(r.cash, s.cash + r.profit + r.dep - r.deltaAR - r.capex + r.loan);
      near(
        r.cm,
        totalOf(r.segments, (x) => x.cm),
      );
      near(
        r.revenue,
        totalOf(r.segments, (x) => x.revenue),
      );
      near(
        r.prefill + r.decode,
        totalOf(r.windows, (x) => x.used),
      );
      near(
        r.hours,
        totalOf(r.windows, (x) => x.baseHours + x.cloudHours),
      );
      assert.ok(r.success <= r.filled + 1e-8 && r.filled <= r.tasks + 1e-8 && r.requests >= r.filled - 1e-8);
      for (const w of r.windows) {
        near(w.base + w.burst, w.used);
        assert.ok(w.base <= w.capacity + 1e-7 && w.cloudHours <= d.burst * HOURS + 1e-7);
        assert.ok(w.paidHours + 1e-7 >= w.cloudHours && w.paidHours <= d.burst * HOURS + 1e-7);
        assert.ok(w.used <= w.demand + 1e-7 && w.base >= 0);
      }
      s = state;
    }
  }
});

test('У каждой из трёх опор есть победы при одинаковых рынках', () => {
  const rows = Object.values(measure());
  for (const x of rows) {
    assert.ok(x.inPlus(START) > SEEDS.length / 2);
    assert.ok(x.scores.some((v, i) => rows.every((y) => x === y || v > y.scores[i])));
  }
});

test('План учитывает заказ один раз и включает ввод через два месяца', async () => {
  const { budget } = await import('../src/model/analysis.js');
  const s = createInitialState('2026-w52');
  const b = budget(s, { buy: 8, night: 30 });
  assert.equal(b.rows.length, 6);
  assert.deepEqual(
    b.rows.map((x) => x.owned),
    [32, 32, 40, 40, 40, 40],
  );
  assert.ok(b.rows.every((r) => r.d.night === 30));
  assert.equal(b.rows.filter((x) => x.capex > 0).length, 1);
  near(b.fcf, b.rows[5].cash - s.cash);
  assert.equal(s.month, 0);
});

test('Рост выручки и прибыли может привести к продаже за долги из-за отсрочки', () => {
  const s = createInitialState('замер-1');
  const expansion = { buy: 32, rent: 32 };
  const a = step(s, expansion).report;
  const b = step(s, { ...expansion, deal: 2 }).report;
  assert.ok(a.cash > 0 && b.cash < 0);
  assert.ok(b.profit > a.profit && b.revenue > a.revenue && b.deltaAR > a.deltaAR);
  assert.ok(step(s, { ...expansion, deal: 2, loan: 200000 }).report.cash > 0);
});
