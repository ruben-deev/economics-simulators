import { createInitialState, step, finalScore } from './engine.js';
import { POLICY, ACTIONS, VERSION, totalOf } from './config.js';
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
    ![VERSION, '1.0.0'].includes(x.version) ||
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

// A forward budget uses public releases and the midpoint demand curve only.
// Purchases, leases, debt draws and project starts are never repeated.
export function budget(state, plan, n = 6) {
  let s = state;
  const rows = [];
  while (!s.done && rows.length < n) {
    const next = step(s, rows.length ? {} : plan, true);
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
