import { createRng, between } from '../../../../shared/rng.js';
import { SEGMENTS, routeFor, cap, totalOf, ratio } from './config.js';
import { labOrders, workloadFactor } from './lab.js';
import { taskUnit, shiftLoad, tariff } from './work.js';

// Public changes in the mix of customers. Structured jobs have acceptance
// tests. Consumer traffic is harder to verify. Data centre supply has its
// own cycle, independent of both local demand and the player's decisions.
export function industryCycle(seed, month) {
  const rand = createRng('contracts-' + seed);
  const dates = [1, 8 + Math.floor(rand() * 7), 21 + Math.floor(rand() * 7)];
  const cycles = dates.map((start, i) => ({
    start,
    automation: between(rand, 0, 1),
    business: i ? between(rand, 0.45, 1.65) : 1,
    retail: i ? between(rand, 0.55, 1.8) : 1,
    cloud: i ? between(rand, 0.68, 1.8) : 1,
  }));
  // Repetition depends on whether the service processes templated or
  // bespoke prompts. Vary this independently of verifiability.
  for (const phase of cycles) phase.reuse = 0.035 + 1.48 * rand() ** 1.7;
  // The mix of jobs with a strict latency target changes independently.
  for (const phase of cycles) phase.urgent = rand() ** 2;
  // Some corporate workflows are narrow enough for a small specialist
  // model. Their prevalence and the current mix of orders vary separately.
  const workflow = createRng('workflow-' + seed);
  const scope = cap((workflow() - 0.32) * 1.8, 0, 1);
  for (const phase of cycles) phase.routine = cap(scope * (0.48 + 0.86 * workflow()), 0, 1);
  const i = dates.filter((m) => m <= month).length - 1;
  const phase = cycles[i];
  const next = cycles[i + 1];
  const weight = Math.min(1, (month - phase.start + 1) / 3);
  const trend = (k) => phase[k] * weight + (cycles[i - 1] || phase)[k] * (1 - weight);
  return {
    ...phase,
    automation: trend('automation'),
    retail: trend('retail'),
    business: trend('business'),
    cloud: trend('cloud'),
    urgent: trend('urgent'),
    reuse: trend('reuse'),
    routine: trend('routine'),
    target: i && weight < 1 ? phase : null,
    next: next && next.start <= month + 5 ? next : null,
  };
}

// Independent streams: opening a forecast or changing a price never advances
// the market. Regimes, hardware release dates and workloads depend only on seed.
export function marketAt(seed, month, forecast = false, sample = month) {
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
  const industry = industryCycle(seed, month);
  // A test may cover a single field, several tools or an entire workflow.
  // Validation requirements are published for the next order cycle. Use
  // a separate stream so changing this assumption never redraws demand.
  const checksAt = (block) => block ? [1, 2, 4, 8][Math.floor(4 * createRng('checks-' + seed + '-' + block)())] : 2;
  const block = Math.floor(t / 6);
  industry.checks = checksAt(block);
  industry.nextChecks = block < 5 ? { start: 7 + 6 * block, count: checksAt(block + 1) } : null;
  const spot = 4.5 * index * supply * speed * industry.cloud;
  const rent = 1.98 * index * speed * supply * (0.65 + 0.35 * industry.cloud);
  const unit = 31000 * Math.pow(0.992, t) * [1, 1.42, 1.92][gen];
  const wave = Math.floor(scenario() * 5);
  const shift = between(scenario, 0.7, 1.33);
  // A common monthly order cycle, plus independent segment noise. Stress
  // budgets hold the cycle at one extreme. They are not confidence limits.
  const cycleRng = createRng('orders-' + seed + '-' + sample);
  const shock = forecast
    ? forecast === 'soft'
      ? -1
      : forecast === 'rush'
        ? 1
        : 0
    : between(cycleRng, -1, 1);
  const mixShock = forecast ? shock : between(cycleRng, -1, 1);
  const rows = SEGMENTS.map((seg, i) => {
    const rng = createRng([seed, sample, i].join('|'));
    const noise = (1 + shock * 0.18) * (forecast ? 1 : between(rng, 0.86, 1.14));
    const launch = 5 + Math.floor(scenario() * 23);
    const expansion = i === wave && month >= launch ? 2.1 : 1;
    const context = (1 + t * (i === 3 ? 0.032 : 0.009)) * (i === wave && expansion > 1 ? 1.34 : 1);
    const volume =
      seg.market *
      ([1, 3].includes(i) ? industry.business : industry.retail) *
      Math.pow(1 + seg.growth * climate, t) *
      expansion *
      between(scenario, 0.62, 1.46) *
      noise *
      (1 + 0.075 * Math.sin(month * 0.82 + i));
    // New unattended workflows in retail segments have a first-pass
    // acceptance test. Ordinary jobs remain available at the old standard.
    // Some live and bulk integrations trigger irreversible actions. The
    // strictest buyers tolerate 2% instead of 10% errors. The same test
    // applies to every route before any retries.
    const strict = (i === 2 || i === 4) && createRng('assurance-' + seed)() >= 0.5;
    const threshold = i === wave && seg.quality < 5 ? (strict ? 0.98 : 0.9) : 0;
    // New customers have different first-pass requirements. The announced
    // target is the strictest buyer, not a cliff for the whole new market.
    const minimum = threshold ? 0.76 + 0.12 * createRng('tolerance-' + seed)() : 0;
    const routine = [1, 3].includes(i) ? industry.routine : 0;
    // At a fixed client budget routine jobs occur in larger volumes.
    // The effect is exogenous, independent of the player's chosen model.
    const scale = 1 + 1.45 * routine;
    // A verified result requires a shared acceptance test. Costs are USD
    // per million admitted tasks and include disputed or failed cases.
    const verifiable = cap([0.24, 0.5, 0.13, 0.48, 0.51][i] + 0.65 * industry.automation, 0, 0.99);
    // External acceptance tests get expensive on bespoke work. A long
    // trace also needs more validation than a short chat completion.
    const manual = (1 - industry.automation) ** 2;
    const checkCost = [48, 235, 32, 255, 74][i] * (0.25 + 4.5 * manual) * Math.sqrt(context) * industry.checks / 2;
    return {
      verifiable,
      checkCost,
      volume: volume * scale,
      minimum,
      routine,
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
    // A public bid for priority and uncertain volume. Freeze at signature.
    reserveRate: between(createRng('reservation-' + seed + '-' + month), 0.88, 1.32),
    enterpriseUse,
    industry,
    supply,
  };
}

export function contractOffer(m, option) {
  const size = option > 2 ? option - 2 : option;
  const guaranteed = option > 2;
  const tasks = (size === 1 ? 9 : 23) * Math.pow(1.025, m.month - 1);
  // Fixed Pro workload (no silent downgrade after signing). Bigger buyers
  // negotiate a lower unit price. Only the reserved minimum is prepaid.
  const fee = tasks * (4600 * 0.96 + 530 * 3.5) * m.quote * (size === 1 ? 1 : 0.86);
  const rate = guaranteed ? m.reserveRate : 1;
  return { tasks, fee: fee * rate, rate, start: m.month, end: m.month + 5, size, guaranteed };
}

export function marketRows(state, m, policy, tech, generation, deal) {
  const rows = [],
    offers = [], workloads=[];
  SEGMENTS.forEach((s, i) => {
    const d = routeFor(policy,i);
    const { volume, context, verifiable, checkCost } = m.rows[i];
    const routine = m.rows[i].routine;
    const benchmark = routine ? {
      ...s,
      lite: s.lite + (0.94 - s.lite) * routine,
      pro: s.pro + (0.98 - s.pro) * routine,
    } : s;
    const workload = { ...benchmark, reuse: s.reuse * m.industry.reuse, lab:state.lab };
    workloads.push(workload);
    const token = taskUnit(workload, d.billing ? { ...d, billing: 0 } : d, tech, generation, context);
    const outcome = d.billing ? taskUnit(workload, d, tech, generation, context) : token;
    const baseline = taskUnit(
      benchmark,
      { input: 100, output: 100, portfolio: 3, billing: 0 },
      {},
      m.version,
      context,
    );
    // Buyers compare offers with the mix of specialist and premium
    // services available on the market. No discount on the provider bill.
    if (routine) {
      const small = taskUnit(benchmark, { input: 100, output: 100, portfolio: 0, billing: 0 }, {}, m.version, context);
      for (const k of ['bill','hours','success']) baseline[k] += routine * (small[k] - baseline[k]);
      baseline.perSuccess = baseline.bill / baseline.success;
    }
    const eligibleShare = d.billing ? verifiable : 0;
    const discount = i === 4 ? d.batchDeal / 100 : 0;
    // Only latency-sensitive buyers pay attention to promised headroom.
    // Measured congestion still affects retention for everyone.
    const assurance = s.quality >= 5 || i === 2 ? 1 + m.industry.urgent * [-0.24, 0, 0.2][d.service] : 1;
    const sales = (d.sales === 1 && [0, 2, 4].includes(i)) || (d.sales === 2 && [1, 3].includes(i));
    const loyalty = assurance * state.reputation[i] * (1 + (sales ? 0.53 : 0));
    // Keep metered access for jobs without an agreed test. A known cost
    // per solved task is attractive when the buyer bears retry risk.
    const risk = [0.06, 0.14, 0.03, 0.17, 0.08][i];
    // An agreed, automated acceptance rule makes a fixed outcome fee
    // more attractive. With manual review customers bear dispute risk.
    const certainty = 1 + risk * (2 * m.industry.automation - 0.35);
    const relative = (unit) => unit.perSuccess / baseline.perSuccess;
    const blend = (mix) => {
      if (!mix) return token;
      const unit = { ...token };
      for (const k of [
        'bill',
        'promptBill',
        'outputBill',
        'cacheDiscount',
        'retryBill',
        'perSuccess',
        'perRequest',
      ])
        unit[k] += mix * (outcome[k] - token[k]);
      return unit;
    };
    const price = (1 - eligibleShare) * relative(token) + eligibleShare * relative(outcome);
    // A company can buy accelerators itself. Only the enterprise segment
    // has enough scale to bear the fixed engineering expense.
    // Enterprise procurement compares our price per success with amortised
    // replacement hardware, energy at 56% utilisation, staff and integration.
    const hostCost =
      ((baseline.hours / m.speed) * (m.unit / (36 * 720 * 0.56) + m.power * 1.12)) / baseline.success + 3400;
    const build =
      i === 1
        ? cap(0.06 + 0.009 * m.month + 0.26 * ((price * baseline.perSuccess) / hostCost - 1), 0, 0.85)
        : 0;
    const addressable = volume * (1 - build);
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
    const {minimum, threshold} = m.rows[i];
    const coverage = threshold ? cap((1 - token.retry - minimum) / (threshold - minimum), 0, 1) : 1;
    const qualifies = coverage === 1;
    const accessible = screened * coverage;
    const pro = screened
      ? taskUnit(s, { input: 100, output: 100, portfolio: 2, billing: 0 }, {}, m.version, context)
      : baseline;
    const bid = tariff((price * baseline.perSuccess) / pro.perSuccess, discount);
    // Each cohort chooses separately. A very cheap success quote cannot
    // attract unverifiable jobs or reprice the token customers.
    const share = (unit, cut, benefit) => {
      const vs = (reference) => {
        const rate = tariff(unit.perSuccess / reference.perSuccess, discount) * (1 - cut);
        const w = loyalty * benefit * (unit.success / reference.success) ** (s.quality * 1.8);
        return w / (w + outside * rate ** s.elastic);
      };
      return (1 - screened) * vs(baseline) + accessible * vs(pro);
    };
    const win = (cut) => {
      const checks = eligibleShare && eligibleShare * share(outcome, cut, certainty);
      return { checks, all: checks + (1 - eligibleShare) * share(token, cut, 1) };
    };
    const ordinary = win(0);
    const serving = !state.serviceMode || d[s.id] !== 0;
    const target = serving ? regular * ordinary.all : 0;
    const eligible = 1 - screened + accessible;
    const effective = ((1 - screened) * tariff(price, discount) + accessible * bid) / eligible;
    // Recurring traffic reprices gradually but a price spike loses paid usage
    // immediately. Large contracts displace part of the retail business.
    const existing =
      state.base[i] *
      Math.min(
        1,
        Math.pow(state.prices[i] / effective, s.elastic),
        Math.pow((m.index * 1.16) / effective, s.elastic * 0.68),
      );
    const integrated = state.atlas || (state.lab && !state.legacy11 && m.month >= 23);
    const contracted = i === 1 && deal ? Math.min(regular,deal.tasks*(state.atlas && deal.guaranteed?m.enterpriseUse:1)) : 0;
    const demand = !serving ? 0 : Math.min(
      integrated ? Math.min(regular - contracted, regular * eligible) : regular * eligible,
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
    const extra = win(night);
    const added = serving ? latent * willing * extra.all : 0;
    const verified = cap(
      demand * ratio(ordinary.checks, ordinary.all),
      Math.max(0, demand - regular * (1 - eligibleShare) * eligible),
      regular * eligibleShare * eligible,
    );
    const regularShare = ratio(verified, demand);
    const extraChecks = latent * willing * extra.checks;
    const resultShare = ratio(verified + extraChecks, demand + added);
    const u = blend(resultShare);
    const loads = shiftLoad(base, moved, Math.max(0, added));
    offers.push({
      ...(integrated && {contracted}),
      // Portion of ordinary orders requiring the installed base at this
      // price, before displacement. Not a headcount of returning buyers.
      ...(state.atlas && {repeat:Math.max(0,demand-Math.max(0,.54*target-(deal && i===1?deal.tasks*.32:0)))}),
      target,
      resultShare,
      tokenPerSuccess: token.perSuccess,
      verifiable,
      checkCost,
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
      coverage,
      // Attribute demand outside our recurring, new and contracted volume
      // between the two rivals and the rest of the market.
      rivals: rivals.map(
        (x) => (Math.max(0, regular - demand - (state.atlas?contracted:i === 1 && deal ? deal.tasks : 0)) * x) / outside,
      ),
      baseline: {
        hours: (1 - screened) * baseline.hours + screened * pro.hours,
        bill: (1 - screened) * baseline.bill + screened * pro.bill,
      },
      u,
    });
    if (integrated && added) {
      // Only standard calls migrate. Recompute the night price and
      // verified fraction after retaining all incremental night buyers.
      offers[i].reprice = x => {
        x.mix = ratio((x.tasks - added) * regularShare + extraChecks, x.tasks);
        x.u = blend(x.mix);
        x.bill = tariff(x.u.bill, Math.max(discount, d.night / 100));
        const o = offers[i];
        o.resultShare = ratio(o.demand * regularShare + extraChecks, o.demand + added);
        o.u = blend(o.resultShare);
      };
    }
    loads.forEach((tasks, w) => {
      const batch = i === 4 && discount > 0;
      const factor = workloadFactor(tech,batch);
      const mix = w === 0 ? ratio((tasks - added) * regularShare + extraChecks, tasks) : regularShare;
      const unit = blend(mix);
      const bill = tariff(unit.bill, w === 0 ? Math.max(discount, d.night / 100) : discount);
      rows.push({ i, w, tasks, bill, u: unit, mix, batch, factor, want: tasks * unit.hours * factor });
    });
  });
  const d=policy;
  labOrders(state,m,d,tech,generation,rows,offers,workloads);
  for (const [i,o] of offers.entries()) if (o.reprice) {
    o.reprice(rows[4 * i]);
    delete o.reprice;
  }
  if (deal) {
    const u = taskUnit(
      { ...SEGMENTS[1], lab:state.lab, reuse: SEGMENTS[1].reuse * m.industry.reuse },
      { portfolio: 2, input: 100, output: 100, billing: 0, compression: d.compression },
      tech,
      generation,
    );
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
    // Competing operators allocate R&D to the bottleneck in their own
    // order book. Retail and enterprise optimisations do not transfer.
    const efficiency = r.byClient || [1, 1];
    const workloads = [0, 0];
    let additional = 0, checks = 0, work = 0;
    offers.forEach((x, i) => {
      const group = [1, 3].includes(i) ? 1 : 0;
      for (const bid of x.awards || []) {
        const orders = bid.rivals[j];
        work += orders * bid.hours;
        workloads[group] += orders * bid.hours / efficiency[group];
        additional += orders * bid.bill;
        checks += orders * bid.check;
      }
      workloads[group] += (x.rivals[j] * x.baseline.hours) / efficiency[group];
    });
    const load = workloads[0] + workloads[1];
    const util = ratio(load, r.capacity);
    const revenue = ((additional + totalOf(offers, (x) => x.rivals[j] * x.baseline.bill)) * r.price) / Math.max(1, util);
    const profit = revenue * 0.88 - checks / Math.max(1,util) - (r.capacity * m.rent) / m.speed - 62000;
    const invest = Math.min(65000, Math.max(0, profit) * 0.26);
    const cash = r.cash + profit - invest;
    const focus = workloads[1] > workloads[0] ? 1 : 0;
    const byClient = efficiency.slice();
    byClient[focus] = Math.min(2.4, efficiency[focus] + invest / 2.4e6);
    const capacity = Math.max(
      18000,
      r.capacity * (cash < 0 ? 0.9 : cap(0.95 + (util - 0.65) * 0.3, 0.91, 1.19)),
    );
    const cost = ratio((r.capacity * m.rent) / m.speed + 62000 + checks / Math.max(1,util), Math.max(1, revenue / r.price));
    const ask = m.index * (j ? 1.13 : 0.89) * cap(0.87 + 0.22 * util, 0.76, 1.23);
    const price = 0.65 * r.price + 0.35 * cap(Math.max(ask, cost * 1.15), 0.22, 1.7);
    return {
      capacity,
      cash,
      profit,
      invest,
      price,
      byClient,
      focus,
      efficiency:
        ratio(
          work + totalOf(offers, (x) => x.rivals[j] * x.baseline.hours),
          load,
        ) || 1,
      util,
      reputation: cap(r.reputation * 0.8 + 0.2 * Math.min(1, 1 / Math.max(0.01, util)), 0.38, 1),
    };
  });
}
