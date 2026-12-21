import { createRng, between } from '../../../../shared/rng.js';
import { SEGMENTS, cap, totalOf, ratio } from './config.js';
import { taskUnit, shiftLoad, tariff } from './work.js';

// Independent streams: opening a forecast or changing a price never advances
// the market. Regimes, hardware release dates and workloads depend only on seed.
export function marketAt(seed, month, forecast = false) {
  const scenario = createRng('industry-' + seed);
  const climate = between(scenario, 0.64, 1.42);
  const releases = [10 + Math.floor(scenario() * 5), 23 + Math.floor(scenario() * 5)];
  const models = [7 + Math.floor(scenario() * 4), 20 + Math.floor(scenario() * 5)];
  const gen = releases.filter((x) => x <= month).length;
  const version = models.filter((x) => x <= month).length;
  const cycle = Math.sin(month / 3 + scenario() * 6);
  const t = month - 1;
  const index = Math.pow(0.992, t) * Math.pow(0.8, gen);
  const speed = [1, 1.76, 2.95][gen];
  const supply = 1 + 0.15 * cycle + 0.19 * (climate - 1);
  // Both prices are USD per physical GPU hour. Translate work to hours once.
  const spot = 4.5 * index * supply * speed;
  const rent = 1.98 * index * speed * supply;
  const unit = 31000 * Math.pow(0.992, t) * [1, 1.42, 1.92][gen];
  const wave = Math.floor(scenario() * 5);
  const shift = between(scenario, 0.7, 1.33);
  // A common monthly order cycle, plus independent segment noise. Stress
  // budgets hold the cycle at one extreme. They are not confidence limits.
  const cycleRng = createRng('orders-' + seed + '-' + month);
  const shock = forecast
    ? forecast === 'soft'
      ? -1
      : forecast === 'rush'
        ? 1
        : 0
    : between(cycleRng, -1, 1);
  const mixShock = forecast ? shock : between(cycleRng, -1, 1);
  const rows = SEGMENTS.map((seg, i) => {
    const rng = createRng([seed, month, i].join('|'));
    const noise = (1 + shock * 0.18) * (forecast ? 1 : between(rng, 0.86, 1.14));
    const launch = 5 + Math.floor(scenario() * 23);
    const expansion = i === wave && month >= launch ? 2.1 : 1;
    const context = (1 + t * (i === 3 ? 0.032 : 0.009)) * (i === wave && expansion > 1 ? 1.34 : 1);
    const volume =
      seg.market *
      Math.pow(1 + seg.growth * climate, t) *
      expansion *
      between(scenario, 0.62, 1.46) *
      noise *
      (1 + 0.075 * Math.sin(month * 0.82 + i));
    // New unattended workflows in retail segments have a first-pass
    // acceptance test. Ordinary jobs remain available at the old standard.
    const threshold = i === wave && seg.quality < 5 ? 0.9 : 0;
    return {
      volume,
      context,
      launch: i === wave ? launch : 0,
      threshold,
      screened: threshold ? (expansion - 1) / expansion : 0,
    };
  });
  // Buyers have different budgets. The current offer is observable,
  // the accepted six-month price is then fixed regardless of later bids.
  const budget = between(scenario, 0.41, 0.82);
  const tender = between(createRng('tender-' + seed + '-' + month), 0.4, 1.14);
  const quote = (month === 1 ? budget : 0.3 * budget + 0.7 * tender) * index;
  // Geographic mix and willingness to reschedule drift independently of
  // monthly demand surprises. Expose both in the decision preview.
  const mix = createRng('clock-' + seed);
  const local = Math.sin(between(mix, 0, 6.28) + t / 4);
  const organic = cap(between(mix, 0.42, 1.66) + 0.26 * local, 0.28, 1.95);
  const hurdle = cap(between(mix, 0.02, 0.37) - 0.08 * local - 0.09 * mixShock, 0.01, 0.51);
  const pool = between(mix, 0.3, 1.82) * (1 + 0.22 * cycle) * (1 + 0.4 * mixShock);
  const enterpriseUse = forecast
    ? 0.86 + 0.34 * shock
    : between(createRng('usage-' + seed + '-' + month), 0.52, 1.2);
  return {
    month,
    releases,
    models,
    gen,
    version,
    speed,
    index,
    spot,
    rent,
    unit,
    rows,
    power: 0.107 * (1 + 0.22 * cycle),
    shift,
    quote,
    organic,
    hurdle,
    pool,
    enterpriseUse,
    supply,
  };
}

export function contractOffer(m, option) {
  const size = option > 2 ? option - 2 : option;
  const guaranteed = option > 2;
  const tasks = (size === 1 ? 9 : 23) * Math.pow(1.025, m.month - 1);
  // Fixed Pro workload (no silent downgrade after signing). Bigger buyers
  // negotiate a lower unit price. Six monthly invoices on 60 day terms.
  const fee = tasks * (4600 * 0.96 + 530 * 3.5) * m.quote * (size === 1 ? 1 : 0.86);
  return { tasks, fee: fee * (guaranteed ? 0.9 : 1), start: m.month, end: m.month + 5, size, guaranteed };
}

export function marketRows(state, m, d, tech, generation, deal) {
  const rows = [],
    offers = [];
  SEGMENTS.forEach((s, i) => {
    const { volume, context } = m.rows[i];
    const u = taskUnit(s, d, tech, generation, context);
    const baseline = taskUnit(
      s,
      { input: 100, output: 100, portfolio: 3, billing: 0 },
      {},
      m.version,
      context,
    );
    const price = u.perSuccess / baseline.perSuccess;
    // A company can buy accelerators itself. Only the enterprise segment
    // has enough scale to bear the fixed engineering expense.
    // Enterprise procurement compares our price per success with amortised
    // replacement hardware, energy at 56% utilisation, staff and integration.
    const hostCost =
      ((baseline.hours / m.speed) * (m.unit / (36 * 720 * 0.56) + m.power * 1.12)) / baseline.success + 3400;
    const build = i === 1 ? cap(0.06 + 0.009 * m.month + 0.26 * (u.perSuccess / hostCost - 1), 0, 0.85) : 0;
    const addressable = volume * (1 - build);
    const sales = (d.sales === 1 && [0, 2, 4].includes(i)) || (d.sales === 2 && [1, 3].includes(i));
    const discount = i === 4 ? d.batchDeal / 100 : 0;
    const assurance = s.quality >= 5 || i === 2 ? [0.75, 1, 1.14][d.service] : 1;
    const loyalty =
      assurance *
      state.reputation[i] *
      (1 + (sales ? 0.53 : 0)) *
      (d.billing && [1, 3].includes(i) ? 1.14 : 1);
    const weight =
      loyalty *
      Math.pow(u.success / baseline.success, s.quality * 1.8) *
      Math.pow(tariff(price, discount), -s.elastic);
    const rivals = state.rivals.map(
      (r, j) =>
        Math.pow(r.price, -s.elastic) *
        r.reputation *
        (j === 0 ? (s.quality <= 3 ? 1.6 : 0.81) : s.quality >= 5 ? 1.72 : 0.85),
    );
    // Separate deferrable projects BEFORE allocating normal demand. Losing
    // customers to a high list price cannot create bargain hunters.
    const outside = rivals[0] + rivals[1] + 0.72 * Math.pow(m.index, -s.elastic);
    const latent = addressable * Math.min(0.42, 0.19 * s.flex * m.pool * m.shift);
    const regular = addressable - latent;
    const screened = m.rows[i].screened;
    const qualifies = 1 - u.retry >= m.rows[i].threshold;
    const pro = screened
      ? taskUnit(s, { input: 100, output: 100, portfolio: 2, billing: 0 }, {}, m.version, context)
      : baseline;
    const bid = tariff(u.perSuccess / pro.perSuccess, discount);
    const proWeight = qualifies
      ? loyalty * Math.pow(u.success / pro.success, s.quality * 1.8) * Math.pow(bid, -s.elastic)
      : 0;
    const share = (w, cut) => w / (w + outside * Math.pow(1 - cut, s.elastic));
    const win = (cut) => (1 - screened) * share(weight, cut) + screened * share(proWeight, cut);
    const target = regular * win(0);
    const eligible = qualifies ? 1 : 1 - screened;
    const effective = qualifies
      ? (1 - screened) * tariff(price, discount) + screened * bid
      : tariff(price, discount);
    // Recurring traffic reprices gradually but a price spike loses paid usage
    // immediately. Large contracts displace part of the retail business.
    const existing =
      state.base[i] *
      Math.min(
        1,
        Math.pow(state.prices[i] / effective, s.elastic),
        Math.pow((m.index * 1.16) / effective, s.elastic * 0.68),
      );
    const demand = Math.min(
      regular * eligible,
      Math.max(0, 0.54 * target + 0.46 * existing - (deal && i === 1 ? deal.tasks * 0.32 : 0)),
    );
    const afterHours = s.profile[0] * m.organic;
    const base = s.profile.map(
      (x, w) => demand * (w === 0 ? afterHours : (x * (1 - afterHours)) / (1 - s.profile[0])),
    );
    const night = Math.max(0, d.night / 100 - discount) / (1 - discount);
    // Customers have different minimum discounts. Adoption is a smooth
    // cumulative curve, zero at full price, with no free volume on retries.
    const response = (x) => 1 / (1 + Math.exp((m.hurdle - x) / 0.052));
    const willing = (response(night) - response(0)) / (1 - response(0));
    const moved = (demand - base[0]) * s.flex * Math.min(1, m.shift * (0.14 * night + 0.76 * willing));
    // An incremental buyer compares the discounted cost per success
    // against rival on-demand quotes. Already-discounted batch work
    // responds only to the extra saving. Unconverted projects stay idle.
    const added = latent * willing * win(night);
    const loads = shiftLoad(base, moved, Math.max(0, added));
    offers.push({
      target,
      latent,
      regular,
      demand,
      build,
      hostCost,
      base: base[0],
      moved,
      added: Math.max(0, added),
      price: effective,
      qualifies,
      // Attribute demand outside our recurring, new and contracted volume
      // between the two rivals and the rest of the market.
      rivals: rivals.map(
        (x) => (Math.max(0, regular - demand - (i === 1 && deal ? deal.tasks : 0)) * x) / outside,
      ),
      baseline: {
        hours: (1 - screened) * baseline.hours + screened * pro.hours,
        bill: (1 - screened) * baseline.bill + screened * pro.bill,
      },
      u,
    });
    loads.forEach((tasks, w) => {
      const batch = i === 4 && discount > 0;
      const factor = (tech.batch ? (batch ? 0.67 : 0.82) : 1) * (batch ? 0.81 : 1);
      const bill = tariff(u.bill, w === 0 ? Math.max(discount, d.night / 100) : discount);
      rows.push({ i, w, tasks, bill, u, batch, factor, want: tasks * u.hours * factor });
    });
  });
  if (deal) {
    const u = taskUnit(SEGMENTS[1], { portfolio: 2, input: 100, output: 100, billing: 0 }, tech, generation);
    SEGMENTS[1].profile.forEach((share, w) => {
      const tasks = deal.tasks * share * (deal.guaranteed ? m.enterpriseUse : 1);
      const factor = tech.batch ? 0.82 : 1;
      rows.push({
        i: 1,
        w,
        tasks,
        bill:
          (deal.fee / deal.tasks) *
          (deal.guaranteed && m.enterpriseUse > 1 ? (1 + 1.25 * (m.enterpriseUse - 1)) / m.enterpriseUse : 1),
        hold: deal.guaranteed
          ? deal.tasks * share * Math.max(0, 0.9 - m.enterpriseUse) * u.hours * factor
          : 0,
        minimum: deal.guaranteed ? deal.fee * share * Math.max(0, 0.9 - m.enterpriseUse) : 0,
        u,
        factor,
        reserved: true,
        want: tasks * u.hours * factor,
      });
    });
  }
  return { rows, offers };
}

// Two operators face the same pool of customers. Capacity is leased; losses
// freeze expansion. Each invests out of gross cash flow and prices for load.
export function react(rivals, offers, m) {
  return rivals.map((r, j) => {
    const load = totalOf(offers, (x) => x.rivals[j] * x.baseline.hours) / r.efficiency;
    const util = ratio(load, r.capacity);
    const revenue = (totalOf(offers, (x) => x.rivals[j] * x.baseline.bill) * r.price) / Math.max(1, util);
    const profit = revenue * 0.88 - (r.capacity * m.rent) / m.speed - 62000;
    const invest = Math.min(65000, Math.max(0, profit) * 0.26);
    const cash = r.cash + profit - invest;
    const efficiency = Math.min(2.4, r.efficiency + invest / 2.4e6);
    const capacity = Math.max(
      18000,
      r.capacity * (cash < 0 ? 0.9 : cap(0.95 + (util - 0.65) * 0.3, 0.91, 1.19)),
    );
    const cost = ratio((r.capacity * m.rent) / m.speed + 62000, Math.max(1, revenue / r.price));
    const ask = m.index * (j ? 1.13 : 0.89) * cap(0.87 + 0.22 * util, 0.76, 1.23);
    const price = 0.65 * r.price + 0.35 * cap(Math.max(ask, cost * 1.15), 0.22, 1.7);
    return {
      capacity,
      cash,
      profit,
      invest,
      price,
      efficiency,
      util,
      reputation: cap(r.reputation * 0.8 + 0.2 * Math.min(1, 1 / Math.max(0.01, util)), 0.38, 1),
    };
  });
}
