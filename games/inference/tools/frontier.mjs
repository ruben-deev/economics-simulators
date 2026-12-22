// No future draws. Per-product coordinate search (not a global optimum).
// node tools/frontier.mjs <prefix> <count> <first> <root> [fixed|stress]
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const [prefix='play',count='10',first='1',root='.',mode='adaptive']=process.argv.slice(2);
const get = p=>import(pathToFileURL(resolve(root,p)));
const {newLab,step,finalScore}=await get('src/model/engine.js');
const {optionsFor}=await get('src/model/config.js');
const {control,run}=await get('tools/lab-strategies.mjs');
function plan(s,agent,specialty){
  let d={agent, effort:agent===1?1024:agent?256:0},profit=-Infinity;
  if(specialty==='volume')Object.assign(d,{portfolio:0,input:50,output:50,corp:0,live:1});
  if(specialty==='reason')Object.assign(d,{agent:1,corp:1,live:1});
  if(specialty==='agent')Object.assign(d,{corp:1,live:1});
  // Optimize independent rates and capacity. Revisit after a stack change.
  const test = trial=>{
    const r=step(s,trial,true).report;
    if(r.cash>=0 && r.profit>profit){d=trial;profit=r.profit}
  };
  for(let i=0;i<2;i++){
    for(const keys of [['portfolio','billing'],['input'],['output'],['burst'],['effort']]){
      if(!agent&&keys[0]==='effort') continue;
      if(specialty==='volume'&&keys[0]==='portfolio') {
        for(const billing of [0,1])test({...d,billing});
        continue;
      }
      const base=d;
      for(const x of optionsFor(keys[0],s)){
        if(specialty==='volume'&&['input','output'].includes(keys[0])&&x>65)continue;
        const attempt={...base,[keys[0]]:x};
        if(!keys[1]){
          if(keys[0]==='effort'&&agent===1&&!x)continue;
          test(attempt);
        }else for(const y of [0,1])test({...attempt,[keys[1]]:y});
      }
    }
    const base=d;
    if(!i)for(const rent of [0,16,48,128])for(const burst of [0,24,160])test({...base,rent,burst});
  }
  if(specialty){
    for(const k of ['sales','batchDeal','night','compression','caching']){
      const base=d;
      for(const v of optionsFor(k,s))test({...base,[k]:v});
    }
  }
  return {d,profit};
}
function outcome(s){
  const r=s.history.at(-1),v=finalScore(s);
  return {v:Math.round(v.equityValue),m:s.month,ok:s.cash>=0,curve:[12,24,29,33,36].map(m=>Math.round(s.history[m-1]?.equityValue)||0),
    gpu:r.rented+r.owned,profit:Math.round(r.profit),solved:Math.round(r.success),mix:Object.fromEntries(Object.entries(r.products).map(([k,x])=>[k,Math.round(x.cm)])),
    moves:s.history.filter(r=>r.month>=30&&r.month%3===0).map(({d})=>[d.input,d.output,d.burst,d.rent,d.portfolio,d.billing,d.effort,d.agent])};
}
for(let i=+first;i<+first+(+count);i++){
  const seed=prefix+'-'+i;
  const results={seed};
  if(mode==='fixed'){
    for(const k of ['control','volume','light','mass','reason','deep','direct','verified','verifiedShort','long','noCache','buy','lease'])results[k]=outcome(run(seed,k));
    for(const [k,d] of Object.entries({idle:{},repeat:{project:2,burst:24},cheap:{project:2,burst:24,input:35,output:35}})){
      let s=newLab(seed);while(!s.done)s=step(s,d).state;
      results[k]=outcome(s);
    }
  }else if(mode==='repeat'){
    let start=newLab(seed);
    while(!start.done && start.month<29) start=step(start,control(start.month+1)).state;
    if(start.done)continue;
    for(const [key,d] of Object.entries({
      unchanged:{}, high:{agent:6,portfolio:1,billing:1,input:200,output:200,burst:160,effort:1024,sales:2},
      low:{agent:6,portfolio:3,billing:0,input:35,output:35,burst:160,effort:0},
      dual:{agent:3,portfolio:0,billing:0,input:35,output:200,effort:3072,burst:64},
      renew:{agent:6,portfolio:3,billing:1,input:65,output:65,burst:64,effort:1024,rent:16},
    })){
      let s=start;
      while(!s.done)s=step(s,d).state;
      results[key]=outcome(s);
    }
  }else if(mode==='paths'){
    for(const key of ['volume','reason','agent']){
      let s=newLab(seed);
      while(!s.done){
        const m=s.month+1;
        let d={};
        if(m<=22){
          d=control(m);
          if(key==='volume')d.agent=0;
          if(key==='volume')Object.assign(d,{corp:0,loan:0,portfolio:0,rent:m===4?8:m===16?16:0});
        }else if([23,26,28,30,33,36].includes(m)){
          const options=key==='volume'?[0]:key==='reason'||m<27?[1]:m<30?[3]:[3,6];
          d=options.map(a=>plan(s,a,key)).sort((x,y)=>y.profit-x.profit)[0].d;
        }else if(m===24)d.project=5;
        s=step(s,d).state;
      }
      results[key]=outcome(s);
      if(process.env.LOGS)results[key].log=s.history.map(x=>x.d);
    }
  }else{
    let start=newLab(seed);
    while(!start.done && start.month<29) start=step(start,control(start.month+1)).state;
    if(start.done)continue;
    for(const key of [0,1,3,6,'mix']){
      let s=start;
      while(!s.done){
        const d=(s.month+1)%3 ? {} : (key==='mix'?[0,1,3,6]:[key]).map(a=>plan(s,a)).sort((x,y)=>y.profit-x.profit)[0].d;
        s=step(s,d).state;
      }
      results[key]=outcome(s);
    }
  }
  console.log(JSON.stringify(results));
}
