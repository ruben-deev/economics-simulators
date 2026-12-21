// node games/inference/tools/value.mjs audit-eight 120 20
// Independent single-move screen. No realised market draws enter a choice.
import { play, ANCHORS } from './anchors.mjs';
import { createInitialState, step, finalScore, projectAvailable } from '../src/model/engine.js';
import { OPTIONS, POLICY, PROJECTS, SWITCHES, switchReady } from '../src/model/config.js';
import { budget } from '../src/model/analysis.js';
import { agendaFor } from '../src/ui/guide.js';

const prefix = process.argv[2] || 'audit-eight';
const markets = Number(process.argv[3] || 120);
const guided = Number(process.argv[4] || 20);
const keys = [...Object.keys(POLICY), 'project', 'rent', 'buy', 'deal'];
const book = Object.fromEntries(Object.keys(ANCHORS).map(k => [k,{ wins:0, near:0, exits:0 }]));
const check = { months:0, exits:0, prompts:0, before:0, missedValue:0, missedProfit:0, maxValueGap:0, maxProfitGap:0 };

function operator(seed) {
  let s = createInitialState(seed);
  while (!s.done) {
    const {primary,secondary,conflict} = agendaFor(s);
    const base = budget(s, {});
    const market = base.rows[0].market;
    const pool = [{ key:null, d:{}, ...base }];
    for (const key of new Set(s.month < 18 ? [primary] : [...keys,primary])) {
      if (SWITCHES[key] && !switchReady(s,key)) continue;
      if (key === 'deal' && s.deal?.end >= market.month) continue;
      for (const v of OPTIONS[key]) {
        if (v === (s.policy[key] ?? 0)) continue;
        if (key === 'project' && v && !projectAvailable(s, Object.keys(PROJECTS)[v-1], market)) continue;
        const d = { [key]:v };
        pool.push({ key, d, ...budget(s,d) });
      }
    }
    const profit = x => x.stop ? -1e12 + x.minCash : x.profit;
    const best = pool.reduce((a,b) => b.key === primary && profit(b) > profit(a) ? b : a);
    if (s.month >= 18 && !base.stop) {
      const pair = [null,primary,secondary];
      const shown = pair.slice();
      if (conflict && ['soft','rush'].every(kind => !budget(s,{},1,kind).stop)) {
        shown.push(conflict.worth.key);
        check.prompts++;
      }
      const top = (field, allowed) => Math.max(...pool.filter(x =>
        !x.stop && (!allowed || allowed.includes(x.key))).map(x => x[field]));
      const gap = (field, allowed) => Math.round(top(field) - top(field,allowed));
      const value = gap('value',shown), income = gap('profit',pair);
      check.months++;
      check.before += gap('value',pair) >= 100000;
      check.missedValue += value >= 100000;
      check.missedProfit += income >= 50000;
      check.maxValueGap = Math.max(check.maxValueGap,value);
      check.maxProfitGap = Math.max(check.maxProfitGap,income);
    }
    s = step(s,best.d).state;
  }
  check.exits += s.cash < 0;
}

for (const set of ['a','b']) {
  for (let i=1; i<=Math.max(markets,guided); i++) {
    const seed = `${prefix}-${set}-${i}`;
    if (i <= markets) {
      const scores = Object.entries(ANCHORS).map(([k,a]) => {
        const s = play(seed,a);
        book[k].exits += s.cash < 0;
        return [k,Math.round(finalScore(s).equityValue)];
      });
      const top = Math.max(...scores.map(([,v]) => v));
      for (const [k,v] of scores) {
        book[k].wins += v === top;
        book[k].near += v >= .95*top;
      }
    }
    if (i <= guided) operator(seed);
  }
}
console.log(JSON.stringify({ prefix, markets:2*markets, guided:2*guided, book, check },null,2));
