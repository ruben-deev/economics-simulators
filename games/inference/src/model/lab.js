import { SEGMENTS, routeFor, ratio, cap, totalOf, PROJECTS, HOURS } from './config.js';
import { taskUnit } from './work.js';

// Three controlled workloads. A job is the unit of delivery even when
// execution makes several calls. All expected work uses the production kernel.
const variableFields = [
  'input',
  'output',
  'prefill',
  'decode',
  'hours',
  'requests',
  'retry',
  'fallback',
  'promptBill',
  'outputBill',
  'cacheDiscount',
  'retryBill',
  'bill',
];
export function difficult(s, effort) {
  return {
    ...s,
    lab: true,
    think: effort,
    quality: 6,
    input: s.input * 1.35,
    output: 475,
    lite: 0.39,
    pro: 0.67,
    rho: 0.68,
  };
}

export function workflow(s, d, tech, generation, context, count) {
  const sums = Object.fromEntries(variableFields.map((k) => [k, 0]));
  let success = 1,
    reach = 1,
    steps = 0,
    latency = 0,
    first = 1;
  // The outcome quote covers the original brief and a fixed number of actions.
  // Re-reading our own intermediate trace cannot inflate the customer's quote.
  const fee =
    count *
    taskUnit({ ...s, lab: true, tool: true }, { ...d, billing: 1 }, tech, generation, context).successFee;
  for (let i = 0; i < count; i++) {
    // The trace grows even when most of the prefix is served from KV.
    const extra = i * (s.output + 840);
    const input = s.input * context + extra;
    const job = {
      ...s,
      lab: true,
      tool: true,
      input,
      reuse: i === 0 ? s.reuse : Math.min(0.91, 1 - (s.output + 840) / input),
      lite: Math.min(0.91, s.lite + 0.14),
      pro: Math.min(0.96, s.pro + 0.035),
      think: i === 0 ? d.effort : 0,
    };
    const part = taskUnit(job, { ...d, billing: 0 }, tech, generation, 1);

    for (const k of variableFields) sums[k] += reach * part[k];
    steps += reach;
    first *= 1 - part.retry;
    // Time to the end of a full trace, including decoding intermediate
    // responses and an assumed 220 ms for each tool/check round trip.
    latency += part.sequenceTime + 220;
    success *= part.success;

    // A check catches 70% of terminal step errors. The rest can propagate
    // and consume subsequent calls without delivering a valid final result.
    reach *= part.success + (1 - part.success) * 0.3;
  }
  if (d.billing) {
    const bill = fee * success,
      share = ratio(sums.promptBill, sums.promptBill + sums.outputBill);
    Object.assign(sums, {
      bill,
      promptBill: bill * share,
      outputBill: bill * (1 - share),
      cacheDiscount: 0,
      retryBill: 0,
    });
  }
  return {
    ...sums,
    steps,
    first,
    success,
    successFee: fee,
    latency,
    hit: s.reuse,
    perSuccess: ratio(sums.bill, success),
    perRequest: ratio(sums.bill, sums.requests),
  };
}

// Production and bench use the same normalized work in G1 hours.
export function workloadFactor(tech, batch = false) {
  return (tech.batch ? (batch ? 0.67 : 0.82) : 1) * (batch ? 0.81 : 1);
}

export function labProject(r) {
  const key = Object.keys(PROJECTS)[r.d.project - 1];
  if (!key) return r;
  const tech = { ...r.tech, [key]: true };
  if ((key === 'quant' && !r.d.compression) || (key === 'cache' && !r.d.caching)) tech[key] = false;
  return { ...r, tech, generation: r.generation + Number(key === 'upgrade') };
}

// Reprice identical test inputs on a saturated reference node. No idle time,
// demand, prices, financing, SLA, routing by current traffic or newer chips.
export function benchmark(r, profile = 'mix') {
  const tech = r.tech || {},
    g = r.generation || 0;
  const d = {
    portfolio: r.d.portfolio,
    compression: r.d.compression,
    billing: 0,
    input: 100,
    output: 100,
    effort: 1024,
  };
  let prefill = 0,
    decode = 0,
    success = 0;
  const add = (u, w) => {
    prefill += w * u.prefill;
    decode += w * u.decode;
    success += w * u.success;
  };
  if (profile === 'hard') add(taskUnit(difficult(SEGMENTS[0], 1024), d, tech, g), 1);
  else if (profile === 'chain') add(workflow(SEGMENTS[3], d, tech, g, 1.5, 6), 1);
  else
    SEGMENTS.forEach((s, i) =>
      add(taskUnit({ ...s, lab: true }, d, tech, g), [0.45, 0.1, 0.2, 0.05, 0.2][i]),
    );
  const hours = (prefill + decode) * workloadFactor(tech);
  const solved = (16 * HOURS * 4 * success) / hours;
  return {
    solved,
    quality: success,
    cost: (16 * HOURS * 4 * 2) / solved,
    prompt: prefill / (prefill + decode),
  };
}

export function offerEpoch(m) {
  // v15: a common market for all providers. Faster chips make short jobs
  // economical, new weights and auditable workflows expand delegation.
  if(m.atlas){
    const {automation,routine}=m.industry;
    return {
      scale: cap((m.speed-1)*.52 + routine*.2,0,1),
      reason: cap(.12 + .37*m.version + .14*automation,0,1),
      chain: cap(.08 + .22*m.version + .38*automation + .08*m.gen,0,1)
    };
  }
  // The standard trace, open tender cycles and agent runtime pilots are
  // public to everyone on the same market, including smaller operators.
  return {
    scale: cap((m.month - 22) / 5, 0, 1),
    reason: cap((m.month - 24) / 4, 0, 1),
    chain: cap((m.month - 26) / 5, 0, 1),
  };
}

// A market has a finite inventory of workflows. Buyers with repeatable
// validation can delegate more steps. Urgent and routine jobs tend to
// stay modular. No term depends on our chosen service or available GPUs.
export function chainMarket(m) {
  const { automation, routine, urgent } = m.industry;
  const integrated = 0.30 + 0.48 * automation + 0.18 * (1 - urgent) - 0.21 * routine;
  const actions = m.rows[3].volume * (0.54 + 1.44 * automation) * (1 - 0.55 * routine);
  const unit = 14000 * m.index * (0.65 + automation);
  return [3, 6].map((steps) => ({
    steps,
    pool: actions / steps * (steps === 3 ? 1 - integrated : integrated) *
      (!m.atlas && steps === 6 && m.month < 30 ? 0 : offerEpoch(m).chain),
    // A verified handoff saves coordination, but never creates more jobs.
    reservation: steps * unit * (steps === 3 ? 1 : 1 + 0.30 * automation),
    wait: 22000 + steps * 6800,
  }));
}

// Customers compare time and cost per success, including an outside
// option of keeping their current process. The two rival bids are posted
// before our quote. Their realized volume, never their bid, depends on it.
function allocateWork(state, i, kind, pool, weights, reference, share, score, check) {
  const group = +(i === 1 || i === 3);
  const bids = state.rivals.map((r,j) => {
    const fit = j === group ? 1 : 0.5;
    const efficiency = r.byClient?.[group] || 1;
    const quote = { ...reference, perSuccess: reference.perSuccess * r.price,
      latency: reference.latency / Math.sqrt(efficiency) };
    return fit * r.reputation * score(quote, 1, 0);
  });
  const outside = 1 + bids[0] + bids[1];
  const checked = share / (outside + weights[1]);
  const free = (1 - share) / (outside + weights[0]) + checked;
  const won = pool * ((1 - share) * weights[0] / (outside + weights[0]) + checked * weights[1]);
  const rivals = bids.map(b => pool * free * b);
  return { kind, pool, won, rivals, idle: pool * free,
    checked: pool * checked * weights[1], hours: reference.hours, bill: reference.bill, check };
}

// Model new cohorts as optional deployments competing for a customer's
// existing work. They do not become free recurring standard API volume.
export function labOrders(state, m, d, tech, g, rows, offers, workloads) {
  if (!state.lab || (!state.atlas && m.month < 23)) return;
  const epoch = offerEpoch(m);
  const { routine, automation, urgent } = m.industry;
  const core = rows.slice();
  const shared = !state.legacy11;
  // Account for substitutions once, after all cohorts have cleared.
  // Standard orders and agent jobs have different units.
  const posted = { portfolio: 3, input: 100, output: 100, billing: 0, effort: 256 };
  function add(i, kind, pool, token, verified, reservation, minimum, elastic, check, wait, replace, spec, length) {
    const old = offers[i];
    const open = d[SEGMENTS[i].id] !== 0 && (!length || length === d.agent);
    if (!pool || (!open && !shared)) return;
    const share = d.billing ? m.rows[i].verifiable : 0;
    const batch = i === 4 && !!d.batchDeal;
    const offPeak = (SEGMENTS[i].profile[0] * Math.max(0, d.night - (batch ? d.batchDeal : 0))) / 100;
    const loyalty = state.reputation[i] * (d.sales === ([1, 3].includes(i) ? 2 : 1) ? 1.3 : 1);
    // Code has to pass first-pass screening. Agent buyers care about
    // delivering the whole trace before the deadline.
    const fit = u => {
      const quality = cap((u.success - minimum) / (0.98 - minimum), 0, 1);
      const first = 1 - u.retry;
      const eligible = cap((first - (i === 1 ? 0.7 : 0.45)) / (i === 1 ? 0.24 : 0.31), 0, 1);
      return kind === 'reason' ? 0.045 + 0.955 * eligible * (0.5 + 0.5 * quality) : 0.04 + 0.96 * quality;
    };
    const waitCost = u => 1 + urgent * Math.max(0, u.latency / wait - 0.35) ** 1.4;
    let count, mix, award;
    if (shared) {
      const q = m.rows[i];
      const unit = length
        ? workflow(spec, posted, {}, m.version, q.context, length)
        : taskUnit(spec, posted, {}, m.version, q.context);
      const score = (u, affinity, cut) => {
        return affinity * fit(u) / waitCost(u) * (reservation / (u.perSuccess * (1 - cut))) ** elastic;
      };
      // The reference bid never inherits the player's night or batch discount.
      const cut = batch ? d.batchDeal / 100 + offPeak : offPeak;
      // Outcome pricing shifts the risk of a failed run to the seller.
      // Use the ordinary verification preference, scaled by run failure.
      const certainty = length ? 1 + (1 - token.success) * (2 * automation - 0.35) : 1;
      const bids = [token, verified].map((u,j) => open ? score(u, loyalty * (j ? certainty : 1), cut) : 0);
      award = allocateWork(state, i, kind, pool, bids, unit, share, score,
        length ? unit.steps * (42 + q.checkCost * 0.36) : 0);
      award.steps = length || 1;
      award.replace = replace;
      (old.awards ??= []).push(award);
      count = award.won;
      mix = ratio(award.checked, count);
      if (!count) return;
    } else {
      // 11.0 imports retain the original independent demand curve.
      const rival = state.rivals[i === 1 || i === 3 ? 1 : 0];
      const external = 0.7 + 0.3 * cap(rival.price / m.index, 0.6, 1.6);
      const take = u => {
        const quote = (u.perSuccess * (1 - offPeak)) / (reservation * external);
        const value = (fit(token) * loyalty) / waitCost(u);
        return value / (value + Math.pow(quote, elastic) + 0.32);
      };
      count = pool * ((1 - share) * take(token) + share * take(verified));
      mix = ratio(pool * share * take(verified), count);
    }
    const u = { ...token };
    for (const k of [
      'bill',
      'promptBill',
      'outputBill',
      'cacheDiscount',
      'retryBill',
      'perRequest',
      'perSuccess',
    ])
      u[k] += mix * (verified[k] - token[k]);
    let moved = 0;
    if (!shared) {
      const original = core.filter((x) => x.i === i);
      const previous = totalOf(original, (x) => x.tasks);
      moved = Math.min(previous * 0.45, count * replace);
      const fraction = 1 - ratio(moved, previous);
      for (const x of original) {
        x.tasks *= fraction;
        x.want *= fraction;
      }
      for (const k of ['demand', 'moved', 'base', 'added']) old[k] *= fraction;
    }
    const factor = workloadFactor(tech, batch);
    for (const [w, p] of SEGMENTS[i].profile.entries()) {
      const tasks = count * p;
      const discount = Math.max(batch ? d.batchDeal / 100 : 0, w === 0 ? d.night / 100 : 0);
      rows.push({
        i,
        w,
        kind,
        tasks,
        mix,
        u,
        batch,
        factor,
        want: tasks * u.hours * factor,
        bill: u.bill * (1 - discount),
        sla: wait,
        check,
        ...(award && {award}),
        removed: moved * p,
      });
    }
  }
  // Economical short prompts become viable at low all-in prices.
  for (const i of [0, 4]) {
    const s = workloads[i],
      q = m.rows[i];
    const short = {
      ...s,
      input: s.input * 0.58,
      output: s.output * 0.54,
      reuse: Math.min(0.8, s.reuse + 0.19),
    };
    const t = taskUnit(short, { ...routeFor(d,i), billing: 0 }, tech, g, q.context);
    const b = taskUnit(short, { ...routeFor(d,i), billing: 1 }, tech, g, q.context);
    const target = (i ? 1080 : 590) * m.index * (1 + 0.25 * routine) * (i && !shared ? 1 / (1 - d.batchDeal / 100) : 1);
    add(
      i,
      'scale',
      q.volume * epoch.scale * (0.34 + 0.85 * routine),
      t,
      b,
      target,
      0.66,
      4.4,
      0,
      s.sla,
      0.33,
      short,
    );
  }
  if (epoch.reason)
    for (const i of [0, 1]) {
      const s = difficult(workloads[i], d.effort),
        q = m.rows[i];
      const t = taskUnit(s, { ...routeFor(d,i), billing: 0 }, tech, g, q.context),
        b = taskUnit(s, { ...routeFor(d,i), billing: 1 }, tech, g, q.context);
      add(
        i,
        'reason',
        q.volume * epoch.reason * (i ? 0.27 : 0.105) * (1.3 - routine),
        t,
        b,
        (i ? 15200 : 7400) * m.index * (1 + 0.5 * automation),
        0.68,
        2.4,
        0,
        13500,
        1.2,
        difficult(workloads[i], posted.effort),
      );
    }
  if (shared && epoch.chain) {
    const q = m.rows[3], s = workloads[3];
    for (const {steps, pool, reservation, wait} of chainMarket(m)) {
      if (!pool) continue;
      const t = workflow(s, { ...routeFor(d,3), billing: 0 }, tech, g, q.context, steps);
      const b = d.billing ? workflow(s, routeFor(d,3), tech, g, q.context, steps) : t;
      add(3, 'chain', pool, t, b, reservation, 0.58, 1.9,
        t.steps * (42 + q.checkCost * 0.36), wait, steps * 0.61, s, steps);
    }
  } else if (epoch.chain && d.agent > 1) {
    const q = m.rows[3],
      s = workloads[3],
      count = d.agent;
    const t = workflow(s, { ...d, billing: 0 }, tech, g, q.context, count);
    const b = d.billing ? workflow(s, { ...d, billing: 1 }, tech, g, q.context, count) : t;
    const cost = t.steps * (42 + q.checkCost * 0.36);
    add(
      3,
      'chain',
      q.volume * epoch.chain * (0.12 + 0.32 * automation) * (1 - 0.55 * routine),
      t,
      b,
      (count === 3 ? 42500 : 105000) * m.index * (0.65 + automation),
      count === 3 ? 0.62 : 0.48,
      1.9,
      cost,
      7000 + count * 11200,
      count * 0.61,
    );
  }
  if (shared) for (const [i, offer] of offers.entries()) {
    if (!offer.awards) continue;
    // The independently contracted base and latent night projects are
    // outside this pool. Unused claims remain ordinary API calls.
    const book = offer.demand + Math.max(0, offer.regular - offer.demand - offer.contracted);
    const claims = totalOf(offer.awards, a => (a.pool - a.idle) * a.replace);
    const conversion = Math.min(1, ratio(book, claims));
    // Workflows reuse the API integration the buyer already operates.
    // Deduct migrations from the winning provider first. A buyer can
    // switch providers only once. Unattached buyers and any spillover
    // come out of the remaining books, including the outside market.
    const books = [offer.demand, ...offer.rivals];
    const local = books.map((volume,j) => Math.min(volume, totalOf(offer.awards,
      a => a.kind === 'chain' ? (j ? a.rivals[j-1] : a.won) * a.replace * conversion : 0)));
    const taken = totalOf(local,n=>n);
    const open = book - taken;
    const sharedFraction = cap(ratio(claims * conversion - taken, open), 0, 1);
    const keep = books.map((volume,j) => (volume - local[j]) * (1 - sharedFraction));
    const fraction = ratio(offer.demand - keep[0], offer.demand);
    for (const a of offer.awards) {
      a.displaced = (a.pool - a.idle) * a.replace * conversion;
      // If the player has no bid for a particular workflow, its
      // displacement is still reflected in the ordinary order book.
      a.ownLost = (offer.demand - keep[0]) * ratio(a.displaced, claims * conversion);
      a.calls = a.kind === 'reason' ? 2 : a.steps;
      a.fresh = a.won * (1 - a.replace * conversion / a.calls);
    }
    for (const x of rows) {
      if (x.i !== i) continue;
      if (x.kind) {
        const loss = x.kind === 'chain' ? offer.demand - keep[0] : x.award.ownLost;
        x.removed = loss * ratio(x.tasks, x.award.won);
        x.freshShare = ratio(x.award.fresh, x.award.won);
        delete x.award;
      } else {
        const preserve = x.w === 0 ? offer.added : 0;
        x.tasks -= (x.tasks - preserve) * fraction;
        x.want = x.tasks * x.u.hours * x.factor;
      }
    }
    for (const k of ['demand', 'moved', 'base', ...(state.atlas?['repeat']:[])]) offer[k] *= 1 - fraction;
    offer.rivals = keep.slice(1);
  }
}

export function productReport(rows) {
  const out = {};
  for (const x of rows) {
    if (!x.kind) continue;
    const r = (out[x.kind] ??= {
      tasks: 0,
      served: 0,
      solved: 0,
      attempts: 0,
      steps: 0,
      work: 0,
      removed: 0,
      check: 0,
      revenue: 0,
      cm: 0,
      accuracy: 0,
      delay: 0,
      deferral: 0,
      first: 0,
      input: 0,
      output: 0,
      checked: 0,
    });
    r.tasks += x.tasks;
    r.served += x.filled;
    r.solved += x.successes;
    r.attempts += x.filled * x.u.requests;
    r.input += x.filled * x.u.input;
    r.output += x.filled * x.u.output;
    r.checked += x.filled * x.mix;
    r.steps += x.filled * (x.u.steps || 1);
    r.work += x.used;
    r.removed += x.removed;
    if (x.freshShare !== undefined) r.fresh = (r.fresh || 0) + x.tasks * x.freshShare;
    r.check += x.verification;
    r.revenue += x.revenue;
    r.cm += x.revenue - x.variable;
    r.accuracy += x.filled * x.u.success;
    r.first += x.filled * (x.u.first ?? 1 - x.u.retry);
    const deferred = (x.lag || 0) * 6 * 3600000;
    r.delay += x.filled * (x.delay - deferred);
    r.deferral += x.filled * deferred;
  }
  for (const x of Object.values(out)) {
    for (const k of ['first','accuracy','delay','deferral']) x[k] = ratio(x[k], x.served);
  }
  return out;
}
