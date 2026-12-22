import { SEGMENTS, ratio, cap, totalOf, PROJECTS, HOURS } from './config.js';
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
  // The standard trace, open tender cycles and agent runtime pilots are
  // public to everyone on the same market, including smaller operators.
  return {
    scale: cap((m.month - 22) / 5, 0, 1),
    reason: cap((m.month - 24) / 4, 0, 1),
    chain: cap((m.month - 26) / 5, 0, 1),
  };
}

// Model new cohorts as optional deployments competing for a customer's
// existing work. They do not become free recurring standard API volume.
export function labOrders(state, m, d, tech, g, rows, offers, workloads) {
  if (!state.lab || m.month < 23) return;
  const epoch = offerEpoch(m);
  const { routine, automation, urgent } = m.industry;
  const core = rows.slice();
  function add(i, kind, pool, token, verified, reservation, minimum, elastic, check, wait, replace) {
    const old = offers[i];
    if (!pool || d[SEGMENTS[i].id] === 0) return;
    const share = d.billing ? m.rows[i].verifiable : 0;
    const quality = cap((token.success - minimum) / (0.98 - minimum), 0, 1);
    const batch = i === 4 && !!d.batchDeal;
    // The customer's outside option moves with the two operators' offers.
    const rival = state.rivals[i === 1 || i === 3 ? 1 : 0];
    const external = 0.7 + 0.3 * cap(rival.price / m.index, 0.6, 1.6);
    const offPeak = (SEGMENTS[i].profile[0] * Math.max(0, d.night - (batch ? d.batchDeal : 0))) / 100;
    // Buyers with costly downstream review screen code on the first pass.
    // Distributed acceptance limits keep each improvement valuable even to
    // a small Lite provider. The service still bills actual completed work.
    const first = 1 - token.retry;
    const eligible = cap((first - (i === 1 ? 0.7 : 0.45)) / (i === 1 ? 0.24 : 0.31), 0, 1);
    const fit = kind === 'reason' ? 0.045 + 0.955 * eligible * (0.5 + 0.5 * quality) : 0.04 + 0.96 * quality;
    const loyalty = state.reputation[i] * (d.sales === ([1, 3].includes(i) ? 2 : 1) ? 1.3 : 1);
    // Buyer compares the full invoice per finished job with its alternative,
    // including the cost of waiting. More computation helps only if it pays.
    const take = (u) => {
      const quote = (u.perSuccess * (1 - offPeak)) / (reservation * external);
      const penalty = 1 + urgent * Math.max(0, u.latency / wait - 0.35) ** 1.4;
      const value = (fit * loyalty) / penalty;
      return value / (value + Math.pow(quote, elastic) + 0.32);
    };
    const count = pool * ((1 - share) * take(token) + share * take(verified));
    const mix = ratio(pool * share * take(verified), count);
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
    const original = core.filter((x) => x.i === i);
    const previous = totalOf(original, (x) => x.tasks);
    const moved = Math.min(previous * 0.45, count * replace);
    const fraction = 1 - ratio(moved, previous);
    for (const x of original) {
      x.tasks *= fraction;
      x.want *= fraction;
    }
    for (const k of ['demand', 'moved', 'base', 'added']) old[k] *= fraction;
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
    const t = taskUnit(short, { ...d, billing: 0 }, tech, g, q.context);
    const b = taskUnit(short, { ...d, billing: 1 }, tech, g, q.context);
    const target = (i ? 1080 : 590) * m.index * (1 + 0.25 * routine) * (i ? 1 / (1 - d.batchDeal / 100) : 1);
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
    );
  }
  if (epoch.reason)
    for (const i of [0, 1]) {
      const s = difficult(workloads[i], d.effort),
        q = m.rows[i];
      const t = taskUnit(s, { ...d, billing: 0 }, tech, g, q.context),
        b = taskUnit(s, { ...d, billing: 1 }, tech, g, q.context);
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
      );
    }
  if (epoch.chain && d.agent > 1) {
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
