// Pass a checkout of the reference release as the first argument.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { replay } from '../src/model/analysis.js';

if (!process.argv[2]) throw new Error('Expected the root of a reference checkout');
const reference = resolve(process.argv[2],'games/inference/src/model/analysis.js');
const { replay: original } = await import(pathToFileURL(reference));
// Keys are zero-based. Each scenario is replayed with identical decisions
// in both builds, including the month in which a forced sale occurs.
const plans = [
  {},
  {0:{burst:24,project:2}},
  {0:{night:30},1:{burst:24},6:{rent:32},11:{project:2,sales:2},18:{rent:32},27:{output:35}},
  {0:{burst:24,project:1},2:{billing:1},4:{buy:16},5:{batchDeal:25,deal:2},
    7:{loan:500000},9:{project:5},14:{input:80,output:110},16:{project:3},
    20:{compression:1},23:{rent:8},26:{night:15},29:{sales:2}},
];
let reports=0, finished=0;
for (let i=1;i<=100;i++) {
  for (const [j,plan] of plans.entries()) {
    const seed='audit-'+i;
    const run = engine => engine(seed,Array.from({length:36},(_,m)=>({...plan[m]})));
    const current=run(replay);
    assert.deepEqual(current.history,run(original).history,seed+' plan '+j);
    reports+=current.history.length;
    if(current.month===36) finished++;
  }
}
console.log({pairs:100*plans.length, reports, reachedMonth36:finished});
