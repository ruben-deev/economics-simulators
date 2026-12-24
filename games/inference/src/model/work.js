import { cap, ratio, totalOf } from './config.js';

// One logical task, at most two attempts. With probability rho the failed
// case is the same blind spot. Otherwise a second model gets a fresh draw.
export function taskUnit(seg, d, tech = {}, generation = 0, context = 1) {
  const premium = d.portfolio === 2 || (d.portfolio === 3 && seg.quality >= 5);
  const fallback = d.portfolio === 1;
  const prompt = seg.input * context;
  const hit = tech.cache ? seg.reuse : 0;
  const attempt = (large) => {
    // The full fleet uses a more conservative precision on Pro. Lite-only
    // mode leaves both the premium route and every Pro fallback untouched.
    const compressed = tech.quant && (!large || d.compression !== 2);
    const error = large ? 0.003 + 0.0016 * seg.quality : 0.007 + 0.0025 * seg.quality;
    // Saturation limits the full-precision model first. Quantisation
    // loses accuracy from that attainable rate, even in later generations.
    const full = cap((large ? seg.pro : seg.lite) + generation * (large ? 0.032 : 0.055), 0.1, 0.985);
    const raw = Math.max(0.1, full - (compressed ? error : 0));
    // Deliberation precedes the first answer. A capped fraction of errors
    // can be resolved even at a very long budget. No extra sample is drawn.
    const think=seg.think || 0;
    const gain= (1-raw)*(large?.74:.56)*(1-Math.exp(-think/(large?860:620)));
    const success=raw+gain;
    const answer=seg.output * (1 - generation * 0.075);
    const output = answer+think;
    const tokens = prompt + output;
    const rate = ((large ? 0.96 : 0.3) * d.input) / 100;
    const outRate = ((large ? 3.5 : 1.1) * d.output) / 100;
    // KV occupancy throttles concurrent sequences at long context. Prepaid
    // input hits still consume memory during decode. Hours per million tasks.
    const kv = 1 + Math.max(0, tokens / (large ? 3000 : 4800) - 1) * (compressed ? (large ? 0.48 : 0.32) : 0.68);
    // Reserving KV blocks reduces room for active batches. With little
    // prefix reuse, page lookups and displaced sequences can cost more
    // than the saved prefill. The 8% factor is a simulation assumption.
    const overhead = ((1 + generation * 0.12) * (tech.cache ? 1.08 : 1)) / (compressed ? (large ? 1.2 : 1.44) : 1);
    const prefill = (((prompt * (1 - hit)) / (large ? 3500 : 13200)) * overhead * 1e6) / 3600;
    // Long speculative runs amortize verification. Tool responses are
    // less predictable, and a dense batch already saturates the GPU.
    const accel = seg.lab
      ? 1 + (.11 + .52*seg.reuse + .67*think/(think+540)) *
        (seg.tool?.38:1)*(tech.batch?.7:1) - (tech.batch?.06:0)
      : 1.07 + seg.reuse * .63;
    const decode =
      ((output / (large ? 710 : 2550)) * kv * overhead * 1e6) /
      3600 /
      (tech.draft ? accel : 1);
    return {
      success,raw,
      waitForAnswer:think*(large?9:5)/(tech.draft?accel:1),
      sequenceTime:output*(large?9:5)/(tech.draft?accel:1),
      answerFee:answer*outRate,
      prefill,
      decode,
      output,
      promptBill: prompt * rate,
      outputBill: output * outRate,
      list: prompt * rate + output * outRate,
      bill: prompt * (1 - 0.85 * hit) * rate + output * outRate,
    };
  };
  const first = attempt(premium);
  const second = attempt(premium || fallback);
  const retry = 1 - first.success;
  const success = first.success + retry * second.success * (1 - seg.rho * (fallback ? 0.55 : 1));
  const sum = (k) => first[k] + retry * second[k];
  const prefill = sum('prefill'),
    decode = sum('decode');
  // A guaranteed escalation has a posted outcome fee including the
  // expected Pro call. The actual retry is never billed twice.
  const feePart = (k) => {
    const field=seg.think && k==='outputBill'?'answerFee':k;
    const quotedRetry = seg.think ? 1-first.raw : retry;
    return first[field] * 1.32 + (fallback ? quotedRetry * second[field] : 0);
  };
  const successFee = feePart('promptBill') + feePart('outputBill');
  const bill = d.billing ? successFee * success : sum('bill');
  return {
    success,
    retry,
    fallback: fallback ? retry : 0,
    requests: 1 + retry,
    input: prompt * (1 + retry),
    output: sum('output'),
    prefill,
    decode,
    hours: prefill + decode,
    bill,
    promptBill: d.billing ? feePart('promptBill') * success : sum('promptBill'),
    outputBill: d.billing ? feePart('outputBill') * success : sum('outputBill'),
    cacheDiscount: d.billing ? 0 : sum('list') - bill,
    retryBill: d.billing ? 0 : retry * second.bill,
    successFee,
    perSuccess: bill / success,
    perRequest: bill / (1 + retry),
    hit,
    ...(seg.tool&&{sequenceTime:sum('sequenceTime')+1.65*prefill+(70+(tech.draft?45:0))*(1+retry)}),
    latency: 70 + 1.65 * prefill + (tech.draft ? 45 : 0) + first.waitForAnswer,
  };
}

// Move only existing daytime work. New price-sensitive work has its own pool.
// The same allocation and price functions serve the two-window regression.
export function shiftLoad(base, moved, added) {
  const day = totalOf(base.slice(1), (x) => x);
  const shift = cap(moved, 0, day);
  return base.map((n, i) => (i ? n * (1 - ratio(shift, day)) : n + shift + added));
}
export function admit(wanted, capacity) {
  return Math.min(wanted, Math.max(0, capacity));
}
export function tariff(list, discount) {
  return list * (1 - discount);
}

// Capacity in G1-equivalent GPU hours. Queue classes share residual headroom
// proportionally, so the order of the segment array cannot change economics.
export function dispatch(rows, capacity, burst, service, protect=0) {
  const limit = capacity + burst;
  const headroom = [0, 0.055, 0.16][service];
  const tiers = [
    rows.filter((x) => x.reserved),
    rows.filter((x) => !x.reserved && !x.batch),
    rows.filter((x) => !x.reserved && x.batch),
  ];
  let used = 0,
    held = 0;
  for (const [i, group] of tiers.entries()) {
    const wanted = totalOf(group, (x) => x.want);
    const room = (i === 1 ? limit * (1 - headroom) : limit) - used - held;
    const share = ratio(admit(wanted, room), wanted);
    for (const row of group) {
      row.used = row.want * share;
      used += row.used;
    }
    if (i === 0) {
      const promised = totalOf(group, (row) => row.hold || 0);
      held = admit(promised, limit - used);
      for (const row of group) row.held = (row.hold || 0) * ratio(held, promised);
    }
  }
  // Halfway from ordinary service to first refusal. Only synchronous
  // spot work can yield: batch already used any slack (including buffer)
  // across all four eligible slots. Never touch reservations or held time.
  if (protect) {
    const waiting = rows.filter(x => !x.reserved && x.i === protect-1 && x.want > x.used);
    const donors = tiers[1].filter(x => x.i !== protect-1);
    const unmet = totalOf(waiting, x => x.want - x.used);
    const movable = totalOf(donors, x => x.used);
    const shift = Math.min(unmet, movable) / 2;
    if (shift > 1e-9) {
      for (const x of waiting) x.used += shift * (x.want - x.used) / unmet;
      for (const x of donors) x.used -= shift * x.used / movable;
    }
  }
  const synchronous = totalOf(rows, (x) => (x.batch ? 0 : x.used));
  // Provisioned burst nodes can be kept warm as a latency buffer.
  const provisioned = Math.min(limit, Math.max(capacity, used + held, held + synchronous / (1 - headroom)));
  const pressure = ratio(synchronous, provisioned - held);
  const wait = ((32 * pressure * pressure) / Math.max(0.028, 1 - pressure)) * [1.32, 1, 0.62][service];
  return {
    capacity,
    provisioned,
    held,
    demand: totalOf(rows, (x) => x.want),
    used,
    base: Math.min(capacity, used),
    burst: Math.max(0, used - capacity),
    wait,
  };
}
