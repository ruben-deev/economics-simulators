import { available, CHANNELS, CLASSIC_CAPITAL } from './growth.js';
// USD, hours and millions of logical tasks. Windows are 6 h × 30 days.
export const VERSION = '14.1.1';
export const START = CLASSIC_CAPITAL;
export const HOURS = 180;
export const cap = (v, a, b) => Math.min(b, Math.max(a, v));
export const totalOf = (arr, fn) => arr.reduce((n, x) => n + fn(x), 0);
export const ratio = (x, y) => (y > 0 ? x / y : 0);

export const SEGMENTS = [
  // market, growth, prompt, completion, success (Lite, Pro), error correlation,
  // reuse, price elasticity, quality sensitivity, delay tolerance, movable, load
  ['dev', 272, 0.028, 1350, 360, 0.72, 0.88, 0.42, 0.2, 2.8, 2, 1800, 0.35, [0.16, 0.25, 0.35, 0.24]],
  ['corp', 62, 0.037, 4600, 530, 0.48, 0.92, 0.63, 0.49, 1.7, 6, 1250, 0.13, [0.06, 0.34, 0.45, 0.15]],
  ['live', 368, 0.025, 820, 185, 0.86, 0.94, 0.36, 0.34, 2.2, 3, 480, 0.01, [0.09, 0.19, 0.32, 0.4]],
  ['agent', 61, 0.061, 3200, 790, 0.29, 0.84, 0.71, 0.58, 2.1, 5, 2100, 0.24, [0.16, 0.26, 0.38, 0.2]],
  ['bulk', 96, 0.031, 5200, 300, 0.8, 0.93, 0.38, 0.08, 3.7, 1, 9000, 0.83, [0.24, 0.22, 0.33, 0.21]],
].map(([id, market, growth, input, output, lite, pro, rho, reuse, elastic, quality, sla, flex, profile]) => ({
  id,
  market,
  growth,
  input,
  output,
  lite,
  pro,
  rho,
  reuse,
  elastic,
  quality,
  sla,
  flex,
  profile,
}));

// Project costs are expensed once. Maintenance begins at launch.
export const PROJECTS = {
  cache: [80000, 2, 4500],
  batch: [54000, 2, 2900],
  quant: [115000, 3, 5900],
  draft: [148000, 3, 8500],
  upgrade: [96000, 2, 6200],
};
export const POLICY = {
  caching: 1,
  compression: 1,
  night: 0,
  batchDeal: 0,
  portfolio: 3,
  billing: 0,
  input: 100,
  output: 100,
  service: 1,
  burst: 8,
  sales: 0,
};
export const ACTIONS = { buy: 0, rent: 0, loan: 0, deal: 0, project: 0 };
export const OPTIONS = {
  caching: [0, 1],
  compression: [0, 1, 2],
  night: [0, 15, 30, 45],
  batchDeal: [0, 25, 50],
  portfolio: [0, 1, 2, 3],
  billing: [0, 1],
  input: [35, 50, 65, 80, 90, 100, 110, 125, 145, 170, 200],
  output: [35, 50, 65, 80, 90, 100, 110, 125, 145, 170, 200],
  service: [0, 1, 2],
  burst: [0, 8, 24, 64, 160],
  sales: [0, 1, 2],
  buy: [0, 8, 16, 24, 32, 40, 48, 56, 64],
  rent: [0, 8, 16, 24, 32, 40, 48, 56, 64, 128],
  loan: [-500000, -200000, 0, 200000, 500000, 1000000],
  deal: [0, 1, 2, 3, 4],
  project: [0, 1, 2, 3, 4, 5],
};
const PILOT_CAPS = [0,2,4,6,8,12];
const SERVICE_CAPS = [...PILOT_CAPS,24,64,160];
export function optionsFor(key,s) {
  if(s?.atlas){
    if(key==='protect')return [0,1,2,3,4,5];
    if(key.startsWith('route'))return [-1,0,1,2];
    if(key==='agent')return [0,1,3,6];
    if(key==='effort')return [0,256,1024,3072];
  }
  if(key==='effort')return s?.lab && s.month>=24?[0,256,1024,3072]:[0];
  if(key==='agent'&&s?.lab && s.month>=26)return s.month>=29?[0,1,3,6]:[0,1,3];
  if (s?.serviceMode && key==='burst') return s.month ? SERVICE_CAPS : PILOT_CAPS;
  return Object.prototype.hasOwnProperty.call(CHANNELS,key) ? [0,1] : OPTIONS[key];
}
// A paid project unlocks a persistent operating policy in its launch month.
export const SWITCHES = { caching: 'cache', compression: 'quant' };
export function switchReady(state, key) {
  return state.projects.some((x) => x.name === SWITCHES[key] && x.start <= state.month + 1);
}
// An override only changes execution, never the pool of work or the tariff.
export function routeFor(d,i) {
  return d['route'+i]>=0 ? {...d,portfolio:d['route'+i]} : d;
}
export function mixedRoute(d) {
  return [1,3].includes(d.portfolio) || SEGMENTS.some((_,i)=>d['route'+i]>=0 && d['route'+i]!==d.portfolio);
}
export function decisionsFor(state, input = {}) {
  const d = { ...state.policy, ...ACTIONS };
  for (const k of Object.keys(d))
    if (available(state,k) && (!SWITCHES[k] || switchReady(state, k)) && optionsFor(k,state).includes(input[k])) d[k] = input[k];
  if(d.protect && d[SEGMENTS[d.protect-1].id]===0)d.protect=0;
  return d;
}
