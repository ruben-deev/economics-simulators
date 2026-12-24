import { openingValue, available } from './growth.js';
import { createInitialState, step, finalScore, projectAvailable } from './engine.js';
import {
  OPTIONS,
  SWITCHES,
  switchReady,
  ACTIONS,
  PROJECTS,
  VERSION,
  optionsFor,
  totalOf,
} from './config.js';
import { safeGameCode } from '../../../../shared/challenge.js';

export function factors(prev, r) {
  const signs = {
    revenue: 1,
    variable: -1,
    rentCost: -1,
    fixed: -1,
    support: -1,
    commercial: -1,
    research: -1,
    upkeep: -1,
    dep: -1,
    interest: -1,
    tax: -1,
  };
  return Object.entries(signs).map(([key, sign]) => ({
    key,
    delta: sign * (r[key] - (prev ? prev[key] : 0)),
  }));
}

// Sequential bridge. Change earnings and newly commissioned assets,
// then the evidence weight. A resale floor and forced sale are explicit.
export function valueBridge(prev, r) {
  const START = openingValue(r);
  const openingBook = START - (r.cash - r.fcf - r.loan);
  const a = prev || {
    cash: START - openingBook,
    book: openingBook,
    margin: 0,
    multiple: 1 / 0.16,
    rampValue: 0,
    evidence: 0,
    franchise: openingBook,
    salvage: 0,
    pendingCost: 0,
    pendingValue: 0,
    overhang: 0,
    ar: 0,
    debt: 0,
    ev: openingBook,
    equityValue: START,
  };
  const book = (x) => x.book - x.pendingCost;
  const earnings = (x) => Math.max(0, x.margin) * 12 * 0.79;
  const floor = (x) => Math.max(0, x.salvage - x.franchise);
  const distress = (x) => x.equityValue - (x.ev + x.cash + x.ar - x.debt);
  return {
    earnings: a.evidence * (earnings(r) - earnings(a)) * a.multiple,
    ramp: a.evidence * (r.rampValue - a.rampValue),
    fleet: (1 - a.evidence) * (book(r) - book(a)),
    evidence: (r.evidence - a.evidence) * (r.operating + r.rampValue - book(r)),
    floor: floor(r) - floor(a),
    pipeline: r.pendingValue - a.pendingValue,
    leases: a.overhang - r.overhang,
    cash: r.cash - a.cash,
    ar: r.ar - a.ar,
    debt: a.debt - r.debt,
    sale: distress(r) - distress(a),
  };
}

export function differences(state, r) {
  const old = { ...state.policy, ...ACTIONS };
  return Object.keys(old)
    .filter((k) => old[k] !== r.d[k])
    .map((k) => ({ key: k, before: old[k], after: r.d[k] }));
}

// Reprice the same external draw; do not add single-change effects together.
export function compareMonth(state, r, forecast) {
  const rerun = (patch) => step(state, { ...r.d, ...patch }, forecast).report;
  const changes = differences(state, r).map((x) => {
    const alt = rerun({ [x.key]: x.before });
    return { ...x, profit: r.profit - alt.profit, cash: r.cash - alt.cash };
  });
  const plain = r.d.night ? rerun({ night: 0 }) : r;
  const baseDay = plain.dayRejected;
  const displaced = r.moved;
  return {
    changes,
    nightProfit: r.profit - plain.profit,
    nightUtil: r.utilization - plain.utilization,
    refill: Math.max(0, Math.min(baseDay, displaced, displaced + r.daySold - plain.daySold)),
  };
}

export function replay(seed, decisions) {
  let s = createInitialState(seed);
  for (const d of decisions) {
    if (s.done) break;
    s = step(s, d).state;
  }
  return s;
}

// A counterfactual keeps the original market and later decisions. Never
// silently move another order or fill in months after a forced sale.
// Reuse a closed prefix when appending one actual month. Report identity
// isolates different markets, replay branches and drafts from one another.
const investmentRuns = new WeakMap();
export function investmentEffect(state, month, key = 'project', through = state.month) {
  const i = month - 1;
  const paid = state.history[i];
  if (!['project', 'buy'].includes(key) || !paid?.d[key] || through < month || through > state.month)
    return null;
  const tail=state.history.at(-1);
  let cache = investmentRuns.get(tail);
  if (!cache) investmentRuns.set(tail, (cache = new Map()));
  const id = key + month;
  if (!cache.has(id)) {
    const log = state.history.map((x) => x.d);
    const removed = log.map((d, j) => (j === i ? { ...d, [key]: 0 } : d));
    const prior=investmentRuns.get(state.history.at(-2))?.get(id);
    const extend=(run,actions)=>run ? run.done ? run : step(run,actions.at(-1)).state : replay(state,actions);
    const without = extend(prior?.without,removed);
    let later = null;
    if (log[month] && !log[month][key]) {
      const delayed = removed.slice();
      delayed[month] = { ...delayed[month], [key]: paid.d[key] };
      later = extend(prior?.later,delayed);
    }
    cache.set(id, { without, later });
  }
  const { without, later } = cache.get(id);
  const name = key === 'buy' ? 'buy' : Object.keys(PROJECTS)[paid.d.project - 1];
  const launch = key==='buy' ? month+2 : (state.history[through-1]?.schedule?.find(x=>x.ordered===month)?.start ?? month+PROJECTS[name][1]);
  const cost = key === 'buy' ? paid.capex : paid.research;
  const points = [];
  let profit = 0,
    fcf = 0,
    recovery = null;
  for (let j = i; j < through && j < without.month; ++j) {
    const x = state.history[j],
      y = without.history[j];
    profit += x.profit - y.profit;
    fcf += x.fcf - y.fcf;
    if (fcf >= 0 && !recovery) recovery = j + 1;
    const impact = state.lab ? {
      revenue:x.revenue-y.revenue,discount:x.cacheDiscount-y.cacheDiscount,
      compute:x.cloudCost+x.standby+x.energyUse-y.cloudCost-y.standby-y.energyUse,
      success:x.success-y.success,
    } : {};
    points.push({ month: j + 1, monthly: x.profit - y.profit, profit, fcf,...impact });
  }
  // Only count services the original plan actually used. Exclude dates
  // after a forced sale, when there is no comparable operating business.
  const unavailable = run => {
    const gaps = [];
    for (const service of ['live','corp','agent','deal']) {
      const missed = run.history.slice(i, through).filter((r,j) => {
        const original = state.history[i+j].d[service];
        return original && !r.d[service] && !available({ ...run, month:i+j, history:run.history.slice(0,i+j) },service);
      });
      if (missed.length) gaps.push({ service, month:missed[0].month });
    }
    return gaps;
  };
  const current = state.history[through - 1];
  const lost = (run) => (run.month <= through && run.cash < 0 ? run.month : null);
  const delta = (run) => current.equityValue - run.history[Math.min(through, run.month) - 1].equityValue;
  return {
    key,
    name,
    month,
    cost,
    launch,
    points,
    recovery,
    unavailable:unavailable(without),
    sold: lost(without),
    delta: delta(without),
    deferred: through > month && later ? { unavailable:unavailable(later), delta: delta(later), sold: lost(later) } : null,
    busy: through > month && !!state.history[month].d[key],
  };
}

// Remove a decision until the next deliberate change of that same policy.
// The future action log stays fixed, including financing and the rivals' rules.
export function debrief(state) {
  const log = state.history.map((x) => x.d);
  const effects = [];
  let old = { ...createInitialState(state).policy, ...ACTIONS };
  log.forEach((d, i) => {
    for (const k of Object.keys(old)) {
      if (old[k] === d[k]) continue;
      const altered = log.slice();
      for (let j = i; j < log.length && log[j][k] === d[k]; j++) {
        altered[j] = { ...altered[j], [k]: old[k] };
        if (k in ACTIONS) break;
      }
      const other = replay(state, altered);
      // Changing early service can postpone a customer's qualification.
      // Don't attribute several changed decisions to a single switch.
      if (state.serviceMode && other.history.some((row,j)=>Object.keys(row.d).some(key=>row.d[key]!==altered[j][key]))) continue;
      effects.push({
        key: k,
        investment: investmentEffect(state, i + 1, k),
        month: i + 1,
        before: old[k],
        after: d[k],
        delta: finalScore(state).equityValue - finalScore(other).equityValue,
        months: other.month,
        sold: other.cash < 0,
        profit: state.history[i].profit - other.history[i].profit,
        cash: state.history[i].cash - other.history[i].cash,
      });
    }
    old = { ...d, ...ACTIONS };
  });
  effects.sort((a, b) => b.delta - a.delta);
  return effects;
}

// A decision the player left unchanged at a public market transition.
// Rank by the forecast available THEN. Only after selecting it replay the
// actual sequence of external shocks, investments and subsequent actions.
const alternativeRuns = new WeakMap();
export function revisitPolicy(state) {
  if (!state.done) return null;
  if (alternativeRuns.has(state)) return alternativeRuns.get(state);
  const moves = state.history.map((r) => r.d);
  let pick = null;
  for (const [i, r] of state.history.entries()) {
    if (!i || r.market.industry.start !== r.month || i + 3 > moves.length) continue;
    const start = replay(state, moves.slice(0, i));
    const base = budget(start, r.d, 3);
    if (base.stop) continue;
    for (const key of ['night', 'service', 'batchDeal', 'billing', 'sales', 'caching', 'compression']) {
      if (!available(start,key) || (SWITCHES[key] && !switchReady(start, key))) continue;
      const before = start.policy[key];
      // Respect any deliberate later change. A three-month comparison
      // only makes sense where the original policy lasted all three.
      if (moves.slice(i, i + 3).some((d) => d[key] !== before)) continue;
      for (const after of OPTIONS[key]) {
        if (after === before) continue;
        const alt = budget(start, { ...r.d, [key]: after }, 3);
        const forecast = alt.profit - base.profit;
        if (alt.stop || forecast <= (pick?.forecast ?? 1)) continue;
        pick = { month: r.month, key, before, after, forecast };
      }
    }
  }
  if (pick) {
    const { month, key, before } = pick;
    let end = month - 1;
    while (end < moves.length && moves[end][key] === before) end++;
    const long = policyWindow(state, pick, end);
    const short = end === month + 2 ? long : policyWindow(state, pick, month + 2);
    const evidence = replayBridge(state, { ...pick, run: short.run }, 3);
    const reversal = long.monthly.find((p, i, a) => i && p.profit < 0 && a[i - 1].profit >= 0);
    pick = {
      ...pick, ...long, ...evidence, shortDelta: short.delta,
      reversal: reversal?.month ?? null,
    };
  }
  alternativeRuns.set(state, pick);
  return pick;
}

// One temporary policy. Restore the recorded plan thereafter, even if the
// changed demand would lead a human to make different follow-up orders.
export function policyWindow(state, pick, until) {
  const { month, key, before, after } = pick;
  const moves = state.history.map((r) => r.d);
  let end = month - 1;
  while (end < Math.min(moves.length, until) && moves[end][key] === before) {
    moves[end] = { ...moves[end], [key]: after };
    end++;
  }
  const run = replay(state, moves);
  const monthly = run.history.slice(month - 1, end).map((r) => ({
    month: r.month,
    profit: r.profit - state.history[r.month - 1].profit,
  }));
  return {
    end: Math.min(end, run.month), run, monthly,
    delta: finalScore(run).equityValue - finalScore(state).equityValue,
  };
}

export function exportRun(s) {
  return JSON.stringify({
    game: 'INFERENCE',
    version: s.campus ? VERSION : s.foundry ? '13.0.0' : s.exchange ? '12.0.0' : s.legacy11 ? '11.0.0' : '11.2.0',
    ...(s.serviceMode && {mode:s.lab?'lab':s.neo?'neo':'service'}),
    seed: s.seed,
    moves: s.history.map((r) => r.d),
  });
}
export function readRun(raw, seed) {
  const x = JSON.parse(raw);
  if (
    !x ||
    x.game !== 'INFERENCE' ||
    ![VERSION, '14.1.0','14.0.0', '13.0.0', '12.0.0', '11.2.0', '11.1.0', '11.0.0', '10.1.0', '10.0.0', '9.4.1', '9.4.0', '9.3.0', '9.2.1', '9.2.0', '9.1.0', '9.0.0', '8.0.0', '7.0.0', '6.0.0', '5.0.0', '4.0.0', '3.0.0', '2.0.0', '1.1.0', '1.0.0'].includes(x.version) ||
    typeof x.seed !== 'string' ||
    x.seed !== safeGameCode(x.seed) ||
    !x.seed ||
    (seed && seed !== x.seed) ||
    !Array.isArray(x.moves) ||
    x.moves.length > 36 ||
    x.moves.some((d) => !d || typeof d !== 'object')
  )
    throw new Error('Invalid run');
  if (![VERSION, '14.1.0','14.0.0', '13.0.0', '12.0.0', '11.2.0', '11.1.0', '11.0.0', '10.1.0', '10.0.0', '9.4.1', '9.4.0', '9.3.0', '9.2.1', '9.2.0', '9.1.0', '9.0.0', '8.0.0', '7.0.0', '6.0.0', '5.0.0'].includes(x.version)) {
    x.moves = x.moves.map((d) => ({ caching: 1, compression: 1, ...d }));
  }
  if (x.mode !== undefined && !(x.mode==='service' && ['10.0.0','10.1.0','11.0.0','11.1.0','11.2.0','12.0.0','13.0.0','14.0.0','14.1.0',VERSION].includes(x.version) || x.mode==='neo' && ['10.1.0','11.0.0','11.1.0','11.2.0','12.0.0','13.0.0','14.0.0','14.1.0',VERSION].includes(x.version) || x.mode==='lab' && ['11.0.0','11.1.0','11.2.0','12.0.0','13.0.0','14.0.0','14.1.0',VERSION].includes(x.version))) throw Error('Invalid rules');
  const s = replay({seed:x.seed,campus:x.mode==='lab' && [VERSION,'14.1.0','14.0.0'].includes(x.version),foundry:x.mode==='lab' && [VERSION,'14.1.0','14.0.0','13.0.0'].includes(x.version),exchange:x.mode==='lab' && [VERSION,'14.1.0','14.0.0','13.0.0','12.0.0'].includes(x.version),serviceMode:x.mode==='service',neo:x.mode==='neo',lab:x.mode==='lab',legacy11:x.version==='11.0.0'}, x.moves);
  // Do not trust supplied scores, descriptions or numbers. Only allowed moves.
  if (
    s.month !== x.moves.length ||
    s.history.some((r, i) => Object.keys(r.d).some((k) => r.d[k] !== x.moves[i][k]))
  )
    throw new Error('Invalid move');
  return s;
}

// A forward budget uses public releases and explicit demand assumptions.
// Purchases, leases, debt draws and project starts are never repeated.
export function budget(state, plan, n = 6, scenario = true) {
  let s = state;
  const rows = [];
  while (!s.done && rows.length < n) {
    const next = step(s, rows.length ? {} : plan, scenario);
    rows.push(next.report);
    s = next.state;
  }
  return {
    rows,
    minCash: Math.min(...rows.map((r) => r.cash)),
    profit: totalOf(rows, (r) => r.profit),
    fcf: totalOf(rows, (r) => r.fcf),
    stop: s.cash < 0,
    value: finalScore(s).equityValue,
  };
}

// Defer one change, not the entire plan. Other orders execute once, now.
// Both alternatives include this month and close on the same calendar date.
export function delayComparison(state, now, key) {
  if (now.stop || now.rows.length<2) return null;
  const {month,d}=now.rows[0];
  const before=state.policy[key] ?? ACTIONS[key];
  if (d[key]===before) return null;
  const first=step(state,{...d,[key]:before},true);
  if (first.state.done) return {sale:month};
  const rest=budget(first.state,{[key]:d[key]},now.rows.length-1);
  if (rest.rows[0].d[key]!==d[key]) return null;
  const through=rest.rows.at(-1).month;
  if (rest.stop) return {sale:through};
  const later=first.report.profit+rest.profit;
  return {from:month,through,now:now.profit,later,delta:later-now.profit};
}

// Only numeric fields and fixed headers. The challenge code stays in the filename.
export function financeCsv(state) {
  const fields = [
    'month',
    'owned',
    'rented',
    'utilization',
    'hours',
    'cloud',
    'tasks',
    'filled',
    'requests',
    'success',
    'retries',
    'fallback',
    'input',
    'output',
    'organic',
    'moved',
    'added',
    'batchShift',
    'revenue',
    'loss',
    'nightRebate',
    'cannibalized',
    'credits',
    'cloudCost',
    'cloudWorkCost',
    'cloudBufferCost',
    'cloudHeldCost',
    'standby',
    'variable',
    'cm',
    'rentCost',
    'fixed',
    'commercial',
    'support',
    'research',
    'upkeep',
    'ebitda',
    'dep',
    'ebit',
    'interest',
    'tax',
    'profit',
    'deltaAR',
    'cfo',
    'capex',
    'fcf',
    'loan',
    'debt',
    'ar',
    'cash',
    'roic',
    'ev',
    'pendingUnits',
    'pendingCost',
    'pendingValue',
    'overhang',
    'rampValue',
    'recentEBIT',
    'annualEBIT',
    'reserveCash',
    'verification',
    'checked',
    'verifiable',
    'multiple',
    'margin',
    'growth',
    'equityValue',
    'revenueHour',
    'cmHour',
    'costPerMillion',
    'costPerSuccess',
  ];
  const decisions = Object.keys({ ...state.policy, ...ACTIONS });
  const millions = [
    'checked',
    'tasks',
    'filled',
    'requests',
    'success',
    'retries',
    'fallback',
    'input',
    'output',
    'organic',
    'moved',
    'added',
    'batchShift',
  ];
  const head = fields
    .map((k) => k + (millions.includes(k) ? '_millions' : ''))
    .concat(decisions.map((k) => 'plan_' + k));
  return (
    [head, ...state.history.map((x) => fields.map((k) => x[k]).concat(decisions.map((k) => x.d[k])))]
      .map((row) => row.join(','))
      .join('\r\n') + '\r\n'
  );
}

// Four matched forecasts. All other edits stay in the plan. Failures are
// reported as such, never compared with six full months of operations.
export function pairedBudget(state, plan, pair, horizon = 6) {
  const [[a, av], [b, bv]] = pair;
  if (a === b || !optionsFor(a,state)?.includes(av) || !optionsFor(b,state)?.includes(bv))
    throw new RangeError('Two distinct decisions required');
  const months = Math.min(horizon, 36 - state.month);
  const rows = [0, 1, 2, 3].map((mask) => {
    const d = { ...plan, [a]: mask & 1 ? av : state.policy[a] ?? 0, [b]: mask & 2 ? bv : state.policy[b] ?? 0 };
    const f = budget(state, d, months);
    if (f.rows[0].d[a] !== d[a] || f.rows[0].d[b] !== d[b]) throw new RangeError('Unavailable decision');
    const floor = Math.min(f.minCash, budget(state, d, months, 'soft').minCash, budget(state, d, months, 'rush').minCash);
    return { ...f, floor, d };
  });
  const [base, left, right, both] = rows;
  const interaction = rows.some((r) => r.stop) ? null : both.profit - left.profit - right.profit + base.profit;
  return { rows, months, interaction };
}


// Scan single-decision changes against the player's actual trajectory.
// Yield between candidates so even a long journal stays playable offline.
// Each suffix starts with the original state, not a reconstruction that
// knows which customers or rival prices the new plan would have won.
export function* reviewDecisions(state, firstMonth = 1) {
  if (!state.done) return;
  const h = state.history;
  const offset = firstMonth - 1;
  let start = replay(state, h.slice(0, offset).map(r => r.d));
  const target = finalScore(state).equityValue;
  const orders = ['buy', 'rent', 'project', 'deal'];
  const keys = Object.keys({...state.policy,...ACTIONS});
  for (let i = offset; i < h.length; i++) {
    const row = h[i], d = row.d;
    for (const key of keys) {
      if (!available(start,key) || (SWITCHES[key] && !switchReady(start, key))) continue;
      if (key === 'deal' && start.deal?.end >= row.month) continue;
      const repeat = key in start.policy;
      let end = i + 1;
      if (repeat) while (end < h.length && h[end].d[key] === d[key]) end++;
      const canWait = orders.includes(key) && d[key] && h[i+1] && !h[i+1].d[key];
      const choices = canWait ? [...optionsFor(key,start), null] : optionsFor(key,start);
      for (const value of choices) {
        if (value === d[key]) continue;
        if (key === 'project' && value && !projectAvailable(start, Object.keys(PROJECTS)[value-1], row.market)) continue;
        const delayed = value === null;
        const after = value ?? 0;
        let run = start, valid = true;
        // A delayed order uses next month's quote, subject to availability.
        for (let j=i; j<h.length; j++) {
          const old = h[j].d;
          const move = j < end ? { ...old, [key]: after } :
            delayed && j === i+1 ? { ...old, [key]: d[key] } : old;
          const next = step(run, move);
          run = next.state;
          // Do not silently drop a later contract, project or a switch
          // made unavailable by removing its prerequisite.
          if ((state.serviceMode ? keys : ['deal','project','caching','compression']).some((k) => next.report.d[k] !== move[k]) ||
              (run.cash < 0 && (j + 1 < h.length || state.cash >= 0)) ||
              (j === i && key === 'loan' && next.report.loan === row.loan)) {
            valid = false;
            break;
          }
        }
        yield { month: i+1, key, before:d[key], after, delayed, end, valid,
          delta:valid ? finalScore(run).equityValue-target : null, run:valid ? run : null };
      }
    }
    start = step(start,d).state;
  }
}

// Compare the SAME two plans three ways. Change external draws first,
// then restore the logged decisions, including the end of a policy.
// The second increment includes interactions with those later decisions.
function replayBridge(state, x, n) {
  const i = x.month - 1;
  const start = replay(state, state.history.slice(0, i).map((r) => r.d));
  const observed = state.history.slice(i, i + n);
  const revised = x.run.history.slice(i, i + n);
  const hold = (changed, scenario) => {
    let run = start;
    const rows = [];
    for (let j = 0; j < n && !run.done; j++) {
      const d = !j ? (changed ? revised : observed)[0].d :
        changed && x.delayed && j === 1 ? { [x.key]: x.before } : {};
      const next = step(run, d, scenario);
      // A delayed order might lose eligibility. Never count that as a saving.
      if (j === 1 && x.delayed && changed && next.report.d[x.key] !== x.before) return [];
      run = next.state;
      rows.push(next.report);
    }
    return run.cash < 0 ? [] : rows;
  };
  const measure = (a, b) => a.length !== n || b.length !== n ? { profit: null, value: null } : {
    profit: totalOf(a, r => r.profit) - totalOf(b, r => r.profit),
    value: a.at(-1).equityValue - b.at(-1).equityValue,
  };
  const planned = measure(hold(true, true), hold(false, true));
  const frozen = measure(hold(true, false), hold(false, false));
  const logged = measure(revised, observed);
  const difference = (a, b) => a == null || b == null ? null : a - b;
  return {
    through: i + n, forecast: planned.profit, held: frozen.profit, actual: logged.profit,
    marketEffect: difference(frozen.profit, planned.profit),
    followEffect: difference(logged.profit, frozen.profit),
    forecastValue: planned.value, heldValue: frozen.value, actualValue: logged.value,
  };
}

export function reviewEvidence(state, x) {
  const i = x.month - 1;
  const full = x.run.history.slice(i);
  const baseline = state.history.slice(i);
  const diff = (k) => totalOf(full, r => r[k]) - totalOf(baseline, r => r[k]);
  return {
    ...replayBridge(state, x, Math.min(6, state.month - i)),
    fcf: diff('fcf'), profit: diff('profit'),
    cashLow: Math.min(...full.map(r => r.cash)), baseLow: Math.min(...baseline.map(r => r.cash)),
    cashNow: full[0].cash - baseline[0].cash,
    value: x.run.history.at(-1).equityValue,
  };
}

// Quotes are computed only when the player opens the financing comparison.
// A feasible quote survives the whole horizon in all three public scenarios.
export function purchaseQuotes(state, plan, units) {
  const months = Math.min(6, 36 - state.month);
  const quote = (buy, loan) => {
    const d = { ...plan, buy, loan };
    const f = budget(state, d, months);
    const floor = Math.min(f.minCash, ...['soft', 'rush'].map(k => budget(state, d, months, k).minCash));
    const interest = totalOf(f.rows, r => r.interest);
    return { buy, loan, draw: f.rows[0].loan, interest, floor, f };
  };
  const full = quote(units, 0);
  const options = [full];
  if (full.floor < 0) {
    const smaller = OPTIONS.buy.filter(v => v < units).reverse();
    for (const v of smaller) {
      const row = quote(v, 0);
      if (row.floor >= 0 || !v) {
        options.push(row);
        break;
      }
    }
    for (const v of OPTIONS.loan.filter(x => x > 0)) {
      const row = quote(units, v);
      if (row.draw <= 0) break;
      if (row.floor >= 0) {
        options.push(row);
        break;
      }
      if (row.draw < v) break;
    }
  } else if (units) {
    // When the order is already affordable, show the cost of doing nothing.
    options.push(quote(0, 0));
  }
  return { months, options };
}

// Compare like with like. Re-price BOTH plans on each demand draw. With no
// edits, compare the actual plan against its pre-turn forecast, even in M1.
export function decisionGap(start, actual) {
  const edits = differences(start, actual);
  const pair = (r, forecast) => {
    const b = edits.length ? step(start, {}, forecast).report : null;
    const diff = key => r[key] - (b?.[key] ?? 0);
    const cloud = diff('standby') + diff('cloudCost');
    return {
      r, b, profit: diff('profit'), moved: diff('moved'), added: diff('added'),
      filled: diff('filled'), cannibalized: diff('cannibalized'),
      revenue: diff('revenue'), cloud: -cloud, tax: -diff('tax'),
      other: -diff('variable') - diff('fixed') + cloud - diff('rentCost') -
        diff('support') - diff('commercial') - diff('research') - diff('upkeep') -
        diff('dep') - diff('interest'),
    };
  };
  const expected = pair(step(start, actual.d, true).report, true);
  const observed = pair(actual, false);
  const drivers = ['revenue', 'cloud', 'other', 'tax'].map(key =>
    ({key, delta: observed[key] - expected[key]})).sort((a,b) => Math.abs(b.delta)-Math.abs(a.delta));
  return { edits, expected, observed, drivers, gap: observed.profit - expected.profit };
}

// Compare two actual reports before looking at forecast error. Thresholds
// choose the headline only. They never enter prices, demand or valuation.
export function materialChange(prev, r) {
  if (!prev) return null;
  const change = k => prev[k] > 0 ? r[k] / prev[k] - 1 : null;
  const revenue = change('revenue'), filled = change('filled');
  const profit = r.profit - prev.profit;
  const crossing = prev.profit >= 0 && r.profit < 0;
  const major = Math.max(25000, Math.abs(prev.revenue)*.15);
  const kind = crossing && (profit <= -5000 || r.profit < -5000) ? 'loss'
    : revenue != null && revenue <= -.2 && prev.revenue-r.revenue >= 10000 ? 'revenue'
    : filled != null && filled <= -.25 && prev.filled-r.filled >= 1 ? 'volume'
    : profit <= -major ? 'profit'
    : prev.profit < 0 && r.profit >= 0 && profit >= 10000 ? 'recovery' : null;
  if (!kind) return null;
  const driver = factors(prev,r).sort((a,b) => Math.sign(profit)*(b.delta-a.delta))[0];
  return { kind, revenue, filled, profit, driver };
}

// Only replay elapsed months. Practice starts with the supplied position.
// A sold company has an exit value, but no reports beyond its exit.
const pathCache = new WeakMap();
export function equityPath(s, offset = 0) {
  if (offset < 0 || offset > s.month || !Number.isInteger(offset)) throw new RangeError('Bad start month');
  const cached = pathCache.get(s);
  if (cached?.offset === offset) return cached;
  const passive = replay(s, s.history.map((r,i) => i < offset ? r.d : {}));
  const path = game => [game.history[offset-1]?.equityValue ?? openingValue(s),
    ...game.history.slice(offset).map(r => r.equityValue)];
  const player = path(s), idle = path(passive);
  const high = Math.max(...player);
  const result = {
    offset, player, idle, passive, high, peak: offset + player.indexOf(high),
    delta: player.at(-1) - idle.at(-1),
    drawdown: high ? (high-player.at(-1))/high : 0,
  };
  pathCache.set(s, result);
  return result;
}

// Only compare observed months. Neither a forced sale nor a longer source
// run licenses extrapolating one path to the end of the other.
export function replayPath(s, origin, offset = 0) {
  if (!origin || !!s.campus!==!!origin.campus || !!s.foundry!==!!origin.foundry || !!s.exchange!==!!origin.exchange || s.seed !== origin.seed || !!s.legacy11!==!!origin.legacy11 || !!s.lab!==!!origin.lab || !!s.neo!==!!origin.neo || !!s.serviceMode !== !!origin.serviceMode || offset > origin.month) return null;
  const {player} = equityPath(s,offset);
  const through = Math.min(s.month,origin.month);
  const original = [origin.history[offset-1]?.equityValue ?? openingValue(s),
    ...origin.history.slice(offset,through).map(r=>r.equityValue)];
  const gaps = original.map((v,i)=>player[i]-v);
  const peak = Math.max(...gaps);
  const low = Math.min(...gaps);
  return {original, gaps, through, offset, peak, low, bestMonth:offset+gaps.indexOf(peak)};
}

// Prefill just the disputed month. Never auto-play the user's later turns.
export function restartAt(state, choice) {
  if (!state.done || !choice?.valid || choice.run.seed !== state.seed || !!choice.run.campus!==!!state.campus || !!choice.run.foundry!==!!state.foundry || !!choice.run.exchange!==!!state.exchange || !!choice.run.legacy11!==!!state.legacy11 || !!choice.run.lab!==!!state.lab || !!choice.run.neo!==!!state.neo || !!choice.run.serviceMode !== !!state.serviceMode ||
      choice.month < 1 || choice.month > state.month) throw new RangeError('Invalid replay');
  const prefix = state.history.slice(0,choice.month-1).map(r => r.d);
  const game = replay(state, prefix);
  return { game, plan: {...choice.run.history[game.month].d}, topic: choice.key };
}

// For each actual edit keep a shadow business, with the same market draws.
// Accept the next explicit revision of a policy, but retain path dependence:
// installed base, churn, competitors, cash and eligibility evolve separately.
// The WeakMap is keyed only by closed reports. Drafts never advance a trace.
const traceBook = new WeakMap();
export function decisionTraces(state) {
  const h=state.history;
  if(!state.foundry||!h.length)return [];
  if(traceBook.has(h.at(-1)))return traceBook.get(h.at(-1)).traces;
  let idx=h.length-1;
  while(idx>0&&!traceBook.has(h[idx-1]))idx--;
  let {real,traces}=traceBook.get(h[idx-1])||{real:createInitialState(state),traces:[]};
  for(;idx<h.length;idx++){
    const a=h[idx];
    const edits=differences(real,a).map(x=>({...x,month:a.month,id:a.month+'-'+x.key,
      alternative:real,points:[],fcf:0,total:0,active:true}));
    traces=traces.concat(edits).map(t=>{
      if(t.alternative.done)return t;
      const active=t.month===a.month || (t.active && !(t.key in ACTIONS) && a.d[t.key]===t.after);
      const move=active?{...a.d,[t.key]:t.before}:a.d;
      const {state:alternative,report:b}=step(t.alternative,move);
      const gap=t.gap||Object.keys(move).find(k=>b.d[k]!==move[k]);
      const profit=a.profit-b.profit;
      const point={month:a.month,profit,revenue:a.revenue-b.revenue,cloud:a.cloudCost+a.standby-b.cloudCost-b.standby,
        served:a.filled-b.filled,solved:a.success-b.success,fcf:a.fcf-b.fcf,equity:a.equityValue-b.equityValue,
        mix:a.segments.map((x,j)=>x.filled-b.segments[j].filled)};
      const points=t.points.concat(point);
      const total=t.total+profit, fcf=t.fcf+point.fcf;
      const first=points[0],prev=t.points.at(-1);
      const threshold=Math.max(1500,Math.abs(a.revenue)*.003);
      const flipped=first.profit*profit<0 && Math.abs(first.profit)>500 && Math.abs(profit)>threshold;
      const turn=flipped && prev.profit*profit<=0;
      const masked=idx>0 && a.profit>h[idx-1].profit && profit < -threshold;
      const launch=a.schedule.some(p=>p.start===a.month&&p.ordered===t.month)&&t.key==='project';
      const weight=(turn?6:flipped?3:1)*(masked?1.7:1)*(launch?3:1);
      const reversal=t.reversal||((first.profit>500&&flipped)?a.month:0);
      return {...t,points,alternative,gap,active,total,fcf,reversal,masked,turn,launch,
        ...(state.campus&&{
          flip14:!!prev&&prev.profit*profit<0&&Math.abs(profit)>1500&&Math.abs(prev.profit)>300,
          shock14:!!prev&&(Math.abs(profit-prev.profit)>Math.max(threshold*3,Math.abs(prev.profit)*.55)||
            (prev.cloud<=1&&point.cloud>threshold&&profit<0))
        }),
        score:Math.abs(profit)*weight/(1+Math.max(0,points.length-3)*.65)};
    });
    real=step(real,a.d).state;
    traceBook.set(a,{real,traces});
  }
  return traces;
}

// Choose an observed turning point. Never run a search over possible moves.
export function turningPoint(state){
  const traces=decisionTraces(state).filter(x=>!x.gap&&x.points.length>0&&x.alternative.month===state.month);
  const delta=t=>t.points.at(-1).equity;
  const losses=traces.filter(t=>delta(t)<-1000&&t.alternative.cash>=0);
  const turns=losses.filter(t=>t.reversal && t.points.at(-1).month>=t.reversal && delta(t)<-Math.max(15000,.004*state.history.at(-1).equityValue));
  const order=(a,b)=>delta(a)-delta(b);
  const error=turns.sort(order)[0]||losses.sort(order)[0];
  const win=traces.filter(t=>delta(t)>1000).sort(order).at(-1);
  return {error,win};
}
