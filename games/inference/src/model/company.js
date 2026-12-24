import { SEGMENTS, totalOf, ratio } from './config.js';
import { taskUnit } from './work.js';
import { workflow, difficult, workloadFactor } from './lab.js';
import { step } from './engine.js';
import { replayAtlas } from './atlas.js';

export const workTypes=['api','scale','reason','chain'];
export const workOf=a=>totalOf(a.book.profile,x=>x.work);
export const workMix=r=>workTypes.map(k=>{
  const part=r.segments.flatMap(a=>a.book.profile.filter(x=>x.kind===k));
  return {kind:k,work:totalOf(part,x=>x.work),cm:totalOf(part,x=>x.cm)};
});

// The residual book includes ordinary calls and any reserved orders.
// An unsold product still has a measured pool and competitor volumes.
function profileRows(r,i,key){
  return r.segments[i].book.profile.filter(x=>key==='all'||(x.kind==='chain'?'x'+r.d.agent:x.kind)===key);
}
export function cohort(r,i,key){
  const a=r.segments[i],b=a.book;
  const id=p=>p.kind==='chain'?'x'+p.steps:p.kind;
  const p=b.products.find(p=>id(p)===key);
  const pool=key==='all'?b.pool:key==='api'?b.pool-totalOf(b.products,p=>p.pool):p?.pool||0;
  const won=key==='all'?a.tasks:key==='api'?a.tasks-totalOf(b.products,p=>p.won):p?.won||0;
  const rows=profileRows(r,i,key);
  const filled=totalOf(rows,x=>x.count),cm=totalOf(rows,x=>x.cm);
  return {pool,won,filled,cm,share:ratio(won,pool),unit:ratio(cm,filled)/1000};
}

const comparisons=new WeakMap();
export function unprotected(s,r){
  if(!r?.d.protect||s.history[r.month-1]!==r)return null;
  if(!comparisons.has(r)){
    const before=replayAtlas(s.seed,s.history.slice(0,r.month-1).map(t=>t.d));
    comparisons.set(r,step(before,{...r.d,protect:0}).report);
  }
  return comparisons.get(r);
}

// Replay only completed orders, not the market. Hold their quantities,
// context, billing mix and original price schedule fixed across routes.
export function profileTest(r,i,route,effort,tech,generation,key='all'){
  const rows=profileRows(r,i,key),counted=totalOf(rows,x=>x.count);
  const seg=SEGMENTS[i],q=r.market.rows[i];
  const base={...seg,lab:true,reuse:seg.reuse*r.market.industry.reuse};
  const normal={...base,lite:seg.lite+(.94-seg.lite)*q.routine,pro:seg.pro+(.98-seg.pro)*q.routine};
  let work=0,bill=0,cost=0,time=0,solved=0;
  for(const row of rows){
    const {count,kind,mix,reserved}=row;
    const d={...r.d,effort,portfolio:reserved?2:route};
    const spec=reserved?base:kind==='scale'?{...normal,input:seg.input*.58,output:seg.output*.54,
      reuse:Math.min(.8,normal.reuse+.19)}:kind==='reason'?difficult(normal,effort):normal;
    const unit=billing=>kind==='chain'?workflow(spec,{...d,billing},tech,generation,q.context,r.d.agent)
      :taskUnit(spec,{...d,billing},tech,generation,reserved?1:q.context);
    const u=unit(0),batch=i===4&&!!d.batchDeal;
    const discount=Math.max(row.night?d.night:0,batch?d.batchDeal:0)/100;
    const fee=reserved?row.bill:((1-mix)*u.bill+(mix?mix*unit(1).bill:0))*(1-discount);
    const hours=u.hours*workloadFactor(tech,batch);
    const checks=mix*q.checkCost+(u.steps||0)*(42+q.checkCost*.36);
    solved+=count*u.success;
    time+=count*(u.latency+(tech.batch?90:0));
    work+=count*hours;
    bill+=count*fee;
    cost+=count*(hours*2+u.requests*63+fee*.04+checks);
  }
  return {quality:ratio(solved,counted),time:ratio(time,counted),work:ratio(work,solved),
    cost:ratio(cost,solved)/1000,bill:ratio(bill,solved)/1000};
}

export function turningPoints(history,initial){
  const categories=[['buy','rent','burst'],['project','portfolio','effort','compression','caching',...SEGMENTS.map((_,i)=>'route'+i)],
    ['protect','agent','corp','live','billing','batchDeal']];
  const used=new Set();
  return categories.map((keys,category)=>{
    const entries=history.map((r,j)=>{
      const old=history[j-1]?.d||initial;
      const changes=keys.filter(k=>r.d[k]!==(['project','buy','rent'].includes(k)?0:old[k]??(k.startsWith('route')?-1:0)));
      // Rank product decisions by the actual workload at stake on either
      // side of that decision, never by a hypothetical financial gain.
      const affected=new Set();
      for(const [i,t] of SEGMENTS.entries()){
        if(changes.includes(t.id)||changes.includes('billing')||
           (i===4&&changes.includes('batchDeal'))||
           (changes.includes('protect')&&[old.protect,r.d.protect].includes(i+1)))affected.add(i);
      }
      const weight=totalOf([...affected],i=>Math.max(workOf(r.segments[i]),j?workOf(history[j-1].segments[i]):0));
      const size=category===0?r.capex+r.d.rent*r.market.rent*720*12+Math.abs(r.d.burst-old.burst)*r.market.spot*720*.047:
        category===1?r.research:weight;
      return {r,category,changes,size};
    }).filter(e=>e.changes.length&&!used.has(e.r)).sort((a,b)=>b.size-a.size);
    if(entries.length)used.add(entries[0].r);
    return entries[0];
  }).filter(Boolean);
}
