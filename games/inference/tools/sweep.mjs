import { ANCHORS, measure } from './anchors.mjs';
import { OPTIONS } from '../src/model/config.js';
for (const [name, a] of Object.entries(ANCHORS)) {
  console.log(name);
  for (const k of [
    'price',
    'portfolio',
    'billing',
    'night',
    'batchDeal',
    'sales',
    'service',
    'burst',
    'own',
    'tech',
  ]) {
    const values =
      {
        price: [0.65, 0.8, 0.9, 1, 1.1, 1.25, 1.45, 1.7],
        own: [0, 0.5, 1],
        tech: [[], [5], [2], [1], [4], [3], [5, 2], [5, 2, 1], [5, 2, 4]],
      }[k] || OPTIONS[k];
    const group = Object.fromEntries(values.map((v) => [String(v) || '-', { ...a, adaptive: false, [k]: v }]));
    const out = measure(group);
    console.log(
      k,
      Object.entries(out)
        .map(([v, r]) => v + '=' + Math.round(r.median / 1e6))
        .join(' '),
    );
  }
}
