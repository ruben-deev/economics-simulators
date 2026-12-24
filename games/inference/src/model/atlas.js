import { newCampus, preparePlant, step } from './engine.js';
import { SEGMENTS, cap, routeFor, ratio, decisionsFor, PROJECTS } from './config.js';
import { workflow, difficult, workloadFactor } from './lab.js';
import { taskUnit } from './work.js';

export const ATLAS_VERSION='16.0.0';

export function newAtlas(seed){
  const state=newCampus(seed);
  state.atlas=true;
  state.policy.protect=0;
  SEGMENTS.forEach((_,i)=>state.policy['route'+i]=-1);
  return state;
}

// A separate order sample under opening terms. It is never booked into
// company cash, qualification, the valuation window, or rival history.
export function pilotReport(seed){
  const report=step(newAtlas(seed),{},false,'pilot').report;
  return {...report,month:0};
}

export function planningDesk(s,plan){
  const x=preparePlant(s,plan);
  const {m,p,d}=x;
  const loan=cap(d.loan,-s.debt,2400000-s.debt);
  const fixed=x.fixed+x.commercial+x.support+x.upkeep+p.rentCost;
  // Only current supplier terms cross the UI boundary. In particular no
  // customer volumes, future events, mix shocks or launch dates.
  return {...x,m:{month:m.month,speed:m.speed,gen:m.gen,version:m.version,
    spot:m.spot,unit:m.unit,rent:m.rent,power:m.power,index:m.index,
    quote:m.quote,reserveRate:m.reserveRate,checks:m.industry.checks,
    rows:m.rows.map(({checkCost,context,verifiable,routine})=>({checkCost,context,verifiable,routine})),
    reuse:m.industry.reuse},
    recurring:fixed,loan,interest:(s.debt+loan)*.01,order:d.buy*m.unit+x.research};
}

export function threshold(oldPrice,newPrice,cost,volume){
  const before=oldPrice-cost,after=newPrice-cost;
  return {before,after,needed:after>0&&before>0?volume*before/after:null};
}
export function repriced(r,d){
  const s=r.sample;
  if(!s.tokens)return null;
  const old=(s.gross-s.credits)/s.tokens;
  const price=(s.input*d.input/r.d.input+s.output*d.output/r.d.output-s.credits)/s.tokens;
  const cost=s.cost/s.tokens;
  return {old,price,cost,volume:s.tokens,...threshold(old,price,cost,s.tokens)};
}

// Fixed laboratory unit: no allocation, queues or aggregate sales.
export function labUnit(x,i,kind,route,project=false){
  const {m}=x, q=m.rows[i], seg=SEGMENTS[i];
  const d={...routeFor(x.d,i),portfolio:route};
  const name=project&&Object.keys(PROJECTS)[d.project-1];
  const tech=name?{...x.tech,[name]:true}:x.tech;
  const g=x.generation+Number(name==='upgrade');
  const spec={...seg,lab:true,reuse:seg.reuse*m.reuse,
    lite:seg.lite+(.94-seg.lite)*q.routine,pro:seg.pro+(.98-seg.pro)*q.routine};
  const chain=kind>1;
  const u=chain?workflow(spec,d,tech,g,q.context,kind)
    :taskUnit(kind===1?difficult(spec,d.effort):spec,d,tech,g,q.context);
  const batch=i===4&&!!d.batchDeal;
  const hours=u.hours*workloadFactor(tech,batch);
  const fee=u.bill*(batch?1-d.batchDeal/100:1);
  const checks=(d.billing?q.checkCost:0)+(chain?u.steps*(42+q.checkCost*.36):0);
  const cost=hours*2+u.requests*63+fee*.04+checks;
  return {quality:u.success,first:u.first??1-u.retry,hours,fee,cost,checks,
    time:u.latency+(tech.batch?90:0),unit:cost/u.success,price:fee/u.success};
}

export function changedOrders(s,d){
  const base=decisionsFor(s);
  return Object.keys(base).filter(k=>base[k]!==d[k]);
}

export function replayAtlas(seed,moves){
  let s=newAtlas(seed);
  for(const d of moves)s=step(s,d).state;
  return s;
}

export function saveAtlas(s,plan,previous=null){
  return JSON.stringify({version:ATLAS_VERSION,seed:s.seed,moves:s.history.map(r=>r.d),plan,previous});
}
export function restoreAtlas(raw){
  const data=JSON.parse(raw);
  if(data?.version!==ATLAS_VERSION || !/^[a-zA-Z0-9-]{1,48}$/.test(data.seed) ||
     typeof data.seed!=='string' || !Array.isArray(data.moves) || data.moves.length>36)
    throw Error('Invalid run');
  const s=replayAtlas(data.seed,data.moves);
  const p=data.previous;
  const previous=p && Array.isArray(p.moves) && p.moves.length<=36
    ?{moves:replayAtlas(data.seed,p.moves).history.map(r=>r.d),plan:p.plan,anchor:p.anchor!==false}:null;
  return {s,plan:decisionsFor(s,data.plan),previous};
}
