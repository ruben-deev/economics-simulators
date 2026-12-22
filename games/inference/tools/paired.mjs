// Run from games/inference. Optional fourth argument points to an archived version.
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const [mode='both',prefix='play',n='100',root='.']=process.argv.slice(2);
const get = p=>import(pathToFileURL(resolve(root,p)));
const {newLab,step,finalScore}=await get('src/model/engine.js');
const {optionsFor}=await get('src/model/config.js');
const {control}=await get('tools/lab-strategies.mjs');
const {agendaFor}=await get('src/ui/guide.js');
const median=a=>{const b=a.slice().sort((x,y)=>x-y);return (b[Math.floor((b.length-1)/2)]+b[Math.floor(b.length/2)])/2};
const score=s=>Math.round(finalScore(s).equityValue);
function open(seed) {
  let s=newLab(seed);
  while(!s.done&&s.month<29)s=step(s,control(s.month+1)).state;
  return s;
}
function play(s,agent) {
  const variable=['both','tokens','price'].includes(mode);
  const cloud=['both','tokens','cloud'].includes(mode);
  while(!s.done){
    const m=s.month+1,base={agent,billing:+(mode!=='tokens'),effort:256};
    let plan=base,profit=-Infinity;
    if(m%3===0)for(const price of variable?optionsFor('input',s):[s.policy.input])
      for(const burst of cloud?optionsFor('burst',s):[s.policy.burst]){
        const d={...base,burst,input:price,output:price};
        const r=step(s,d,true).report;
        if(r.cash>=0&&r.profit>profit){profit=r.profit;plan=d;}
      }
    s=step(s,plan).state;
  }
  return score(s);
}
const a=[],b=[],questions=new Set(),counts={};
let same=0,survive=0;
for(let i=1;i<=+n;i++){
  let s=open(prefix+'-'+i);
  if(s.done)continue;
  if(mode==='review'){
    const next=d=>step(s,{...control(30),...d}).report;
    const eq=JSON.stringify(next({agent:1,effort:0}).rivals)===JSON.stringify(next({agent:6,effort:1024}).rivals);
    const topics=[];
    while(!s.done){
      if(s.month>=31)topics.push(agendaFor(s).primary);
      s=step(s,control(s.month+1)).state;
    }
    if(s.cash<0)continue;
    survive++;same+=+eq;questions.add(topics.join(' '));
    counts[topics.at(-1)]=(counts[topics.at(-1)]||0)+1;
    continue;
  }
  a.push(play(s,3));b.push(play(s,6));
}
console.log(prefix,mode,mode==='review'?{survive,same,timelines:questions.size,counts}:
 {pairs:a.length,longWins:b.filter((v,i)=>v>a[i]).length,ties:a.filter((v,i)=>v===b[i]).length,short:median(a),long:median(b),diff:median(b.map((v,i)=>v-a[i]))});
