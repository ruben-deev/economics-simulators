// Paired plans. No future draws, UI state, rankings or telemetry.
import { newLab, step, finalScore } from '../src/model/engine.js';
import { median } from '../../../shared/tools/measure.js';
import { benchmark } from '../src/model/lab.js';
import { pathToFileURL } from 'node:url';
export function control(m) {
  return {
    burst: m === 1 ? 8 : 24,
    live: 1,
    corp: 1,
    agent: m >= 27 ? 3 : 1,
    portfolio: 3,
    project: { 3: 2, 10: 5, 13: 1, 14: 3, 17: 4, 24: 5 }[m] || 0,
    rent: { 4: 8, 16: 24, 28: 48 }[m] || 0,
    loan: m === 14 ? 500000 : 0,
    input: m >= 17 ? 65 : 100,
    output: m >= 17 ? 65 : 100,
    effort: 256,
  };
}
export function run(seed, kind = 'control') {
  let s = newLab(seed);
  while (!s.done) {
    const m = s.month + 1,
      d = control(m);
    if (kind === 'volume' || kind === 'list') {
      // Small model serving short, interactive and deferrable work.
      Object.assign(d, {
        portfolio: 0,
        corp: 0,
        agent: 0,
        effort: 0,
        loan: 0,
        project: { 3: 2, 10: 5, 14: 3, 24: 5 }[m] || 0,
        rent: { 4: 8, 16: 16, 28: 24 }[m] || 0,
      });
      if (m >= 23)
        Object.assign(
          d,
          kind === 'volume'
            ? { input: 50, output: 50, batchDeal: 25 }
            : { input: 100, output: 100, batchDeal: 0 },
        );
    }
    if (kind === 'light') {
      Object.assign(d, {
        portfolio: 0,
        live: 0,
        corp: 0,
        agent: 0,
        rent: 0,
        loan: 0,
        effort: 0,
        burst: m === 1 ? 8 : 24,
        project: m === 17 ? 0 : d.project,
      });
      if (m >= 23) Object.assign(d, { input: 50, output: 50 });
    }
    if (['mass', 'reason', 'chain', 'long', 'verified', 'verifiedShort', 'verifiedPlain'].includes(kind)) {
      if (m >= 23 && kind === 'mass') Object.assign(d, { input: 50, output: 50, agent: 1, effort: 0 });
      if (kind === 'reason') Object.assign(d, { agent: 1, effort: 1024 });
      if (kind === 'chain') d.effort = 0;
      if (kind.startsWith('verified') && m >= 27) {
        d.billing = 1;
        d.agent = kind === 'verifiedShort' || m < 30 ? 3 : 6;
        if (kind === 'verifiedPlain') d.caching = 0;
      }
      if (kind === 'long' && m >= 30) d.agent = 6;
    }
    if (
      (kind === 'noCache' && m === 13) ||
      (kind === 'noQuant' && m === 14) ||
      (kind === 'noDraft' && m === 17) ||
      (kind === 'none' && [13, 14, 17].includes(m))
    )
      d.project = 0;
    if (kind === 'direct') {
      d.effort = 0;
      d.agent = 1;
    }
    if (kind === 'deep') {
      d.effort = 3072;
      d.agent = 1;
    }
    if (kind === 'lateBuy' || kind === 'lateLease') {
      if (m === 25) {
        d.loan = 500000;
        if (kind === 'lateBuy') d.buy = 16;
      }
      if (m === 27 && kind === 'lateLease') d.rent = 16;
      if (m === 28) d.rent = 32;
    }
    if (kind === 'buy' || kind === 'lease') {
      d.rent = m === 28 ? 24 : m === 16 ? 24 : 0;
      if (kind === 'buy' && m === 3) d.buy = 8;
      if (kind === 'lease' && [5, 17, 29].includes(m)) d.rent = 8;
    }
    s = step(s, d).state;
  }
  return s;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const n = Number(process.argv[2] || 100);
  const kinds = [
    'control',
    'direct',
    'reason',
    'deep',
    'chain',
    'long',
    'mass',
    'light',
    'volume',
    'list',
    'verified',
    'verifiedShort',
    'verifiedPlain',
    'noCache',
    'noQuant',
    'noDraft',
    'none',
    'buy',
    'lease',
    'lateBuy',
    'lateLease',
  ];
  const results = Object.fromEntries(kinds.map((kind) => [kind, []]));
  for (let i = 1; i <= n; i++)
    for (const kind of kinds) {
      const s = run('audit-' + i, kind);
      const r = s.history.at(-1);
      results[kind].push({
        score: finalScore(s).equityValue,
        survived: s.cash >= 0,
        success: r.success,
        bench: benchmark(r).solved,
      });
    }
  for (const kind of kinds) {
    const a = results[kind],
      b =
        results[
          {
            volume: 'list',
            buy: 'lease',
            lateBuy: 'lateLease',
            verifiedPlain: 'verified',
            verified: 'verifiedShort',
            reason: 'direct',
            chain: 'direct',
            deep: 'reason',
            long: 'control',
          }[kind] || 'control'
        ];
    const delta = a.map((r, i) => r.score - b[i].score);
    console.log(
      kind,
      'survive',
      a.filter((r) => r.survived).length,
      'median $',
      Math.round(median(a.map((r) => r.score))),
      'M successes at exit',
      Math.round(median(a.map((r) => r.success))),
      'beats ref',
      delta.filter((x) => x > 1).length,
      'median diff',
      Math.round(median(delta)),
    );
  }
}
