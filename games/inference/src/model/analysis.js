import { createInitialState, step, finalScore } from './engine.js';
import { POLICY, ACTIONS, VERSION, START, totalOf } from './config.js';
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

// Sequential bridge. Change earnings at the old multiple, then growth,
// then the evidence weight. A resale floor and forced sale are explicit.
export function valueBridge(prev, r) {
  const openingBook = START - (r.cash - r.fcf - r.loan);
  const a = prev || {
    cash: START - openingBook,
    book: openingBook,
    margin: 0,
    multiple: 1 / 0.16,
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
    growth: a.evidence * earnings(r) * (r.multiple - a.multiple),
    fleet: (1 - a.evidence) * (book(r) - book(a)),
    evidence: (r.evidence - a.evidence) * (r.operating - book(r)),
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

// Remove a decision until the next deliberate change of that same policy.
// The future action log stays fixed, including financing and the rivals' rules.
export function debrief(state) {
  const log = state.history.map((x) => x.d);
  const effects = [];
  let old = { ...POLICY, ...ACTIONS };
  log.forEach((d, i) => {
    for (const k of Object.keys(old)) {
      if (old[k] === d[k]) continue;
      const altered = log.slice();
      for (let j = i; j < log.length && log[j][k] === d[k]; j++) {
        altered[j] = { ...altered[j], [k]: old[k] };
        if (k in ACTIONS) break;
      }
      const other = replay(state.seed, altered);
      effects.push({
        key: k,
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

export function exportRun(s) {
  return JSON.stringify({
    game: 'INFERENCE',
    version: VERSION,
    seed: s.seed,
    moves: s.history.map((r) => r.d),
  });
}
export function readRun(raw, seed) {
  const x = JSON.parse(raw);
  if (
    !x ||
    x.game !== 'INFERENCE' ||
    ![VERSION, '2.0.0', '1.1.0', '1.0.0'].includes(x.version) ||
    typeof x.seed !== 'string' ||
    x.seed !== safeGameCode(x.seed) ||
    !x.seed ||
    (seed && seed !== x.seed) ||
    !Array.isArray(x.moves) ||
    x.moves.length > 36 ||
    x.moves.some((d) => !d || typeof d !== 'object')
  )
    throw new Error('Invalid run');
  const s = replay(x.seed, x.moves);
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
    'multiple',
    'margin',
    'growth',
    'equityValue',
    'revenueHour',
    'cmHour',
    'costPerMillion',
    'costPerSuccess',
  ];
  const decisions = Object.keys({ ...POLICY, ...ACTIONS });
  const millions = [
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
