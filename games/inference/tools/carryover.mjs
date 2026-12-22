// Paired counterfactuals, same policies and same market draws.
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const [prefix='play',n='100',root='.']=process.argv.slice(2);
const get = p=>import(pathToFileURL(resolve(root,p)));
const {newLab,step,finalScore}=await get('src/model/engine.js');
const {control}=await get('tools/lab-strategies.mjs');
function open(seed,cache){
  let s=newLab(seed);
  while(!s.done&&s.month<29){
    const m=s.month+1,d=control(m);
    if(!cache&&m===13)d.project=0;
    s=step(s,d).state;
  }
  return s;
}
function close(s,d){
  while(!s.done)s=step(s,d).state;
  return Math.round(finalScore(s).equityValue);
}
const counts={paired:0,flips3:0,flips6:0,portfolios:0,maxBudget:[0,0,0,0],maxOverall:[0,0,0,0],all:0};
for(let i=1;i<=+n;i++){
  const seed=prefix+'-'+i;
  const [yes,no]=[true,false].map(flag=>open(seed,flag));
  if(!yes.done&&!no.done){
    counts.paired++;
    for(const agent of [3,6]){
      const compare=s=>[0,1].map(billing=>close(s,{agent,billing}));
      const [a,b]=compare(yes),[c,d]=compare(no);
      if((a-b)*(c-d)<0)counts['flips'+agent]++;
    }
  }
  if(yes.done)continue;
  for(const agent of [1,3,6])for(const billing of [0,1]){
    let best=-1,win;
    for(const portfolio of [0,1,2,3]){
      const scores=[0,256,1024,3072].map(effort=>close(yes,{portfolio,effort,billing,agent}));
      counts.all+=4;
      counts.portfolios++;
      if(scores[3]>Math.max(...scores.slice(0,3)))counts.maxBudget[portfolio]++;
      const top=Math.max(...scores);
      if(top===best) win=-1;
      if(top>best){
        best=top;
        win=scores[3]>Math.max(...scores.slice(0,3))?portfolio:-1;
      }
    }
    if(win>=0)counts.maxOverall[win]++;
  }
}
console.log(root,prefix,counts);
