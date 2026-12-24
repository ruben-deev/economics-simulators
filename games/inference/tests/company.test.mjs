import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dispatch } from '../src/model/work.js';
import { newAtlas, replayAtlas, saveAtlas, restoreAtlas, planningDesk } from '../src/model/atlas.js';
import { step } from '../src/model/engine.js';
import { routeFor } from '../src/model/config.js';
import { cohort, profileTest, unprotected, workMix, workOf } from '../src/model/company.js';

const seed='fjord-15';
const sum=(a,f)=>a.reduce((n,x)=>n+f(x),0);
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-6,x+' != '+y);

test('partial transfer after hold, cloud, headroom and batch scheduling',()=>{
  const rows=[{i:1,reserved:true,want:20,hold:10},{i:0,want:80},{i:2,want:20},{i:4,want:60,batch:true}];
  const run=(p,cap=80)=>{
    const a=structuredClone(rows);
    const w=dispatch(a,cap,20,2,p);
    near(w.used+w.held,Math.min(190,cap+20));
    near(w.held,10);
    near(a[0].used,20);
    assert.ok(w.provisioned<=cap+20&&w.burst<=20);
    near(w.used,sum(a,x=>x.used));
    assert.ok(a.every(x=>x.used<=x.want&&x.used>=0));
    assert.ok(a[0].used+a[1].used+a[2].used+w.held<=(cap+20)*.84+1e-6);
    return a.map(x=>x.used);
  };
  const b=run(0);
  near(b[1],43.2);near(b[2],10.8);near(b[3],16);
  near(run(1)[1],48.6);near(run(1)[2],5.4);
  near(run(5)[3],38);near(run(5)[1],25.6);
  assert.deepEqual(run(2),b);
  assert.deepEqual(run(1,240),run(0,240));
  const alone=[{i:0,want:92}];
  dispatch(alone,50,0,0,1);near(alone[0].used,50);
});
test('discounted catalogues gain work in production, neutral on free capacity, journal persists',()=>{
  const s=newAtlas(seed),a=step(s,{batchDeal:25,protect:5}).state;
  const r=a.history[0],b=unprotected(a,r);
  assert.ok(r.batchShift>0&&r.segments[4].filled>b.segments[4].filled);
  assert.ok(r.segments[0].filled<b.segments[0].filled);
  near(r.tasks,b.tasks);
  assert.equal(Math.round(r.profit-b.profit),23);
  const x=step(a,{rent:16}).state;
  assert.equal(x.policy.protect,5);
  const t=x.history[1],u=unprotected(x,t);
  assert.deepEqual({...t,d:u.d},u);
  const v=restoreAtlas(saveAtlas(x,{protect:1},{moves:[r.d],plan:{protect:0}}));
  assert.deepEqual(v.s,x);assert.equal(v.plan.protect,1);
  assert.deepEqual(v.previous.moves,[r.d]);
  assert.throws(()=>restoreAtlas('{"version":"15.0.0","moves":[]}'));
  assert.equal(unprotected(a,t),null);
});
test('partial recovery with no extra refusal penalty, inactive quality tends to initial prior',()=>{
  const history=early=>replayAtlas(seed,Array.from({length:7},(_,i)=>({input:65,output:65,rent:i===(early?0:5)?32:0}))).history;
  const late=history(false),early=history(true);
  const share=r=>cohort(r,0,'all').share;
  near(late[5].segments[0].filled,late[5].segments[0].tasks);
  assert.ok(share(late[5])<share(late[6])&&share(late[6])<share(early[6]));
  const s=replayAtlas(seed,[{rent:16},{},{live:1,protect:3},{}]);
  assert.equal(s.policy.protect,3);
  const closed=step(s,{live:0}).state;
  assert.equal(closed.policy.protect,0);
  assert.ok(Math.abs(closed.reputation[2]-1)<Math.abs(s.reputation[2]-1));
  assert.equal(closed.base[2],0);
  assert.ok(step(closed,{live:1}).report.segments[2].tasks>0);
});
test('one book, contractual holds, mixed GPU, measured profile and signed contributions',()=>{
  const s=replayAtlas(seed,[{rent:32,night:30,batchDeal:25},{route1:2,route3:2},{corp:1},{project:1},
    {deal:3,protect:2},{effort:256},{burst:12},{},{},{agent:3},{agent:6,protect:4},{rent:16,protect:1},{billing:1,rent:32}]);
  assert.ok(s.history.some(r=>r.deal?.guaranteed));
  assert.ok(s.history.some(r=>r.d.agent===6&&r.products.chain));
  assert.ok(s.history.some(r=>r.d.billing));
  for(const r of s.history){
    near(sum(workMix(r),x=>x.cm),r.cm);
    near(sum(workMix(r),x=>x.work),sum(r.windows,w=>w.used));
    near(r.cm,sum(r.segments,a=>a.cm));
    for(const w of r.windows){
      near(sum(w.mix,v=>v),w.used);
      near(w.used,w.base+w.cloudHours*r.market.speed);
      assert.ok(w.held+w.used<=w.provisioned+1e-6);
      assert.ok(w.provisioned<=r.capacity+r.d.burst*180*r.market.speed+1e-6);
    }
    const b=unprotected(s,r);
    if(b){
      near(r.tasks,b.tasks);
      near(sum(r.windows,w=>w.held),sum(b.windows,w=>w.held));
      near(sum(r.windows,w=>w.used),sum(b.windows,w=>w.used));
      near(sum(r.segments[1].book.profile,x=>x.reserved?x.work:0),sum(b.segments[1].book.profile,x=>x.reserved?x.work:0));
    }
    for(const [i,a] of r.segments.entries()){
      const parts=['api','scale','reason','x3','x6'].map(k=>cohort(r,i,k));
      near(sum(parts,p=>p.pool),a.book.pool);
      near(sum(parts,p=>p.won),a.tasks);
      near(sum(parts,p=>p.filled),a.filled);
      near(sum(parts,p=>p.cm),a.cm);
      if(!a.filled)continue;
      const u=profileTest(r,i,routeFor(r.d,i).portfolio,r.d.effort,r.tech,r.generation);
      near(u.quality,a.success/a.filled);near(u.work,workOf(a)/a.success);
      near(u.bill,sum(a.book.profile,x=>x.bill*x.count)/a.success/1000);
    }
  }
});
test('F8 boundary in standalone and module',()=>{
  const desk=planningDesk(newAtlas(seed),{protect:5,input:50});
  assert.doesNotMatch(JSON.stringify(desk),/"(volume|next|releases|models|nextChecks|profit|demand|utilization|elastic|target|launch|filled)"/);
  const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
  assert.doesNotMatch(read('src/ui/company.js'),/marketAt\(|step\(|offerEpoch\(|\.elastic|\.releases|\.nextChecks/);
  const html=read('dist/inference-company-v16.0.0.html');
  assert.match(html,/inference-v16/);
  assert.doesNotMatch(html,/inference-v15|__lbEndpoint|sendBeacon|fetch\(|<script[^>]+src=/);
});

test('a loss cannot turn into a positive percentage when contributions cancel',async()=>{
  const {companyUI}=await import('../src/ui/company.js');
  const s=newAtlas(seed),last=step(s).report;
  const [a,,,,b]=last.segments;
  a.cm=100;b.cm=-100;last.cm=0;
  a.book.profile=[{kind:'api',work:10,cm:100}];
  b.book.profile=[{kind:'scale',work:15,cm:-100}];
  const ui=companyUI({s,plan:s.policy,order:[0,4],last,prior:[],view:{map:'company'},
    n:String,pc:v=>v*100+'%',label:String,money:v=>'$'+v,productName:String,
    L:a=>a,note:String,date:()=>'',action:(_,content)=>String(content)});
  const html=ui.companyMap();
  assert.match(html,/loss16/);
  assert.match(html,/\$-100/);
  assert.doesNotMatch(html,/NaN|Infinity|-100%/);
});
