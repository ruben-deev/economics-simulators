import test from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/rng.js';
import { SEEDS } from '../../../shared/tools/measure.js';
import { ACTIONS, OPTIONS, POLICY, SEGMENTS, HOURS, START, totalOf } from '../src/model/config.js';
import { taskUnit, shiftLoad, dispatch, tariff } from '../src/model/work.js';
import { marketAt, marketRows } from '../src/model/market.js';
import { createInitialState, step, finalScore, scheduleBatch } from '../src/model/engine.js';
import { ledgerRows, profitBridge } from '../src/ui/desk.js';
import { openings } from '../tools/release.mjs';
import {
  budget,
  valueBridge,
  factors,
  financeCsv,
  debrief,
  replay,
  compareMonth,
  exportRun,
  readRun,
} from '../src/model/analysis.js';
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
  near(cache.decode, pro.decode * 1.08);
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
      near(
        r.equityValue - (prev?.equityValue ?? START),
        totalOf(Object.values(valueBridge(prev, r)), (v) => v),
      );
      near(r.cloudCost, r.cloud * r.market.spot);
      near(r.variable, r.network + r.processing + r.verification + r.energyUse + r.cloudCost);
      near(
        r.revenue,
        r.promptBill +
          r.outputBill +
          r.contractBill -
          r.cacheDiscount -
          r.nightRebate -
          r.batchDiscount -
          r.credits,
      );
      near(
        r.profit,
        totalOf(
          ledgerRows(r).filter((x) => !x.subtotal),
          (x) => x.v,
        ),
      );
      near(
        r.profit - (prev?.profit || 0),
        totalOf(profitBridge(r, prev), (x) => x.change),
      );
      assert.ok(r.nightRebate + 1e-6 >= r.cannibalized && r.cannibalized >= -1e-6);
      assert.ok(r.batchWait >= 0 && r.batchWait <= 18 + 1e-7);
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
        assert.ok(w.provisioned + 1e-7 >= w.used + w.held);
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
  const s = createInitialState('замер-59');
  const expansion = { buy: 32, night: 30 };
  const a = step(s, expansion).report;
  const b = step(s, { ...expansion, deal: 2 }).report;
  assert.ok(a.cash > 0 && b.cash < 0);
  assert.ok(b.profit > a.profit && b.revenue > a.revenue && b.deltaAR > a.deltaAR);
  assert.ok(step(s, { ...expansion, deal: 2, loan: 200000 }).report.cash > 0);
});

test('Пакет ждёт свободного окна до 18 часов. Цена и объём привязаны к поступлению', () => {
  const rows = scheduleBatch(
    [
      { w: 3, want: 10 },
      { w: 0, want: 9 },
      { w: 1, want: 10 },
      { w: 3, tasks: 12, want: 6, batch: true, bill: 43 },
    ],
    10,
    0,
    0,
  );
  const parts = rows.filter((x) => x.batch);
  assert.deepEqual(
    parts.map((x) => [x.w, x.slot, x.lag, x.want, x.tasks, x.bill]),
    [
      [3, 0, 1, 1, 2, 43],
      [3, 2, 3, 5, 10, 43],
    ],
  );
  for (let w = 0; w < 4; ++w)
    assert.ok(
      totalOf(
        rows.filter((x) => (x.slot ?? x.w) === w),
        (x) => x.want,
      ) <= 10,
    );
});
test('Зарезервированный простой занимает реальные часы. В счёте учтены минимум и превышение', () => {
  const a = dispatch([{ want: 5, reserved: true, hold: 3 }, { want: 10 }], 10, 0, 0);
  assert.equal(a.held, 3);
  assert.equal(a.used, 7);
  const short = dispatch([{ want: 5, reserved: true, hold: 3 }], 6, 0, 0);
  assert.equal(short.held, 1);
  let under = 0,
    over = 0;
  for (const seed of SEEDS) {
    const r = step(createInitialState(seed), { rent: 64, deal: 3 }).report;
    const q = r.market.enterpriseUse;
    near(r.contractBill, r.deal.fee * (Math.max(0.9, q) + Math.max(0, q - 1) * 0.25));
    if (q < 0.9) {
      under++;
      assert.ok(r.held > 0);
    }
    if (q > 1) {
      over++;
      near(r.held, 0);
    }
  }
  assert.ok(under && over);
});
test('На общих рынках у каждого стартового тарифа есть выигрышные случаи, бездействие рискованно', () => {
  const wins = openings(SEEDS);
  assert.ok(wins.forecast.every(Boolean) && wins.actual.every(Boolean));
  const values = SEEDS.map(
    (seed) =>
      finalScore(
        replay(
          seed,
          Array.from({ length: 36 }, () => ({})),
        ),
      ).equityValue,
  );
  assert.ok(values.some((x) => x > START) && values.some((x) => x < START));
});
test('Откат одного изменения сверяет деньги, прибыль и стоимость. CSV воспроизводит каждую строку', () => {
  const s = replay('NIGHT', [{ night: 15 }, {}, { input: 90 }, { night: 30 }]);
  const d = debrief(s).find((x) => x.month === 1 && x.key === 'night');
  const alt = replay('NIGHT', [{}, {}, { input: 90 }, { night: 30 }]);
  near(d.profit, s.history[0].profit - alt.history[0].profit);
  near(d.cash, s.history[0].cash - alt.history[0].cash);
  near(d.delta, finalScore(s).equityValue - finalScore(alt).equityValue);
  const [head, ...lines] = financeCsv(s)
    .trim()
    .split('\r\n')
    .map((x) => x.split(','));
  assert.equal(lines.length, 4);
  lines.forEach((v, i) => {
    assert.equal(v.length, head.length);
    assert.ok(v.every((n) => n && Number.isFinite(Number(n))));
    near(Number(v[head.indexOf('profit')]), s.history[i].profit);
    near(Number(v[head.indexOf('plan_night')]), s.history[i].d.night);
  });
});

test('Одинаковая скидка не привлекает больше новых задач при повышении конечной цены', () => {
  for (const seed of SEEDS) {
    const s = createInitialState(seed);
    for (const month of [1, 27, 36]) {
      const m = marketAt(seed, month, true);
      const clear = (price, batchDeal = 0) =>
        marketRows(
          s,
          m,
          { ...POLICY, night: 30, input: price, output: price, batchDeal },
          {},
          m.version,
          null,
        );
      const low = clear(65),
        high = clear(200);
      for (const [i, x] of high.offers.entries()) {
        assert.ok(x.added < low.offers[i].added);
        assert.ok(x.demand <= x.regular && x.added <= x.latent);
        near(x.regular + x.latent, m.rows[i].volume * (1 - x.build));
        near(
          totalOf(
            high.rows.filter((y) => y.i === i),
            (y) => y.tasks,
          ),
          x.demand + x.added,
        );
      }
      const batch = clear(100, 50).offers[4];
      near(batch.moved, 0);
      near(batch.added, 0);
    }
  }
});

test('До поставки оценивается право на заказ, после неё только работающий парк', () => {
  const first = step(createInitialState('NIGHT'), { buy: 8 });
  const second = step(first.state),
    third = step(second.state);
  assert.equal(first.report.pendingUnits, 8);
  assert.equal(second.report.pendingUnits, 8);
  assert.equal(third.report.pendingUnits, 0);
  assert.equal(third.report.owned, 40);
  near(first.report.pendingCost, first.report.capex);
  near(third.report.pendingValue, 0);
  near(third.report.pendingCost, 0);
  const start = first.report.market.releases[0];
  const before = replay(
    'NIGHT',
    Array.from({ length: start - 2 }, () => ({})),
  );
  const order = step(before, { buy: 8 });
  assert.ok(step(order.state).report.pendingValue < order.report.pendingValue);
  const s = replay(
    'NIGHT',
    Array.from({ length: 35 }, () => ({})),
  );
  assert.equal(s.month, 35);
  const a = step(s).report,
    b = step(s, { buy: 8 }).report;
  near(b.ev - a.ev, b.pendingValue);
  near(b.equityValue - a.equityValue, b.pendingValue - b.capex);
  near(b.pendingValue, (0.94 * b.capex) / (1 + 0.16 / 12) ** 2);
  near(a.dep, b.dep);
  near(a.capacity, b.capacity);
  assert.ok(b.ev > a.ev && a.equityValue > b.equityValue);
});

test('Слабый и сильный рынки меняют нагрузку без подглядывания в состоявшийся ход', () => {
  const s = createInitialState('NIGHT');
  const d = { night: 30, buy: 8, deal: 3 };
  const actual = step(s, d);
  const low = budget(s, d, 6, 'soft'),
    mid = budget(s, d),
    high = budget(s, d, 6, 'rush');
  assert.ok(low.rows[0].tasks < mid.rows[0].tasks && mid.rows[0].tasks < high.rows[0].tasks);
  for (const f of [low, mid, high]) {
    assert.equal(f.minCash, Math.min(...f.rows.map((x) => x.cash)));
    assert.equal(f.rows.filter((x) => x.capex > 0).length, 1);
    assert.equal(f.rows[0].deal.fee, f.rows[1].deal.fee);
  }
  assert.deepEqual(actual, step(s, d));
});

test('Для нового применения проверяется первый ответ. Fallback улучшает итог, но не первый ответ', () => {
  let cases = 0;
  for (const seed of SEEDS) {
    const m = marketAt(seed, 36, true),
      i = m.rows.findIndex((x) => x.screened > 0);
    if (i < 0) continue;
    cases++;
    const offer = (portfolio) =>
      marketRows(createInitialState(seed), m, { ...POLICY, portfolio }, {}, 2, null).offers[i];
    const a = offer(0),
      b = offer(1),
      pro = offer(2);
    assert.equal(a.qualifies, b.qualifies);
    assert.ok(b.u.success >= a.u.success);
    assert.equal(pro.qualifies, true);
  }
  assert.ok(cases > 0);
});
