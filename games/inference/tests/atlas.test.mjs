import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newAtlas, pilotReport, repriced, threshold, planningDesk, labUnit, saveAtlas, restoreAtlas } from '../src/model/atlas.js';
import { step } from '../src/model/engine.js';
import { decisionsFor } from '../src/model/config.js';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} vs ${b}`);
const seed='fjord-15';

test('Atlas: unit threshold and zero or negative unit margin',()=>{
  close(threshold(2,1.5,.8,120).needed,205.71428571428572);
  for(const p of [.8,.4])assert.equal(threshold(2,p,.8,120).needed,null);
  const r=pilotReport(seed);
  const d=decisionsFor(newAtlas(seed));
  const price=repriced(r,{...d,output:80});
  assert.ok(price.needed>price.volume);
  close(repriced(r,d).needed,r.sample.tokens);
  close(r.sample.gross-r.sample.credits-r.sample.cost,r.cm);
});
test('Atlas: preview returns commitments only, not order or future event fields',()=>{
  const s=newAtlas(seed),pilot=pilotReport(seed);
  assert.notEqual(step(s).report.tasks,pilot.tasks);
  const a=planningDesk(s,{buy:8,project:2});
  const b=planningDesk(s,{buy:8,project:2,input:50,night:30});
  assert.deepEqual({...a,d:b.d},b);
  assert.equal(a.p.fleet[1].start,3);
  assert.equal(a.projects[0].start,3);
  assert.doesNotMatch(JSON.stringify(a),/"(volume|next|releases|models|nextChecks|profit|demand|utilization|elastic|target|launch|filled)"/);
  assert.equal(s.history.length,0);
  assert.equal(s.fleet.length,1);
});
test('Atlas: closed customer books clear once and share one pool even before agent entry',()=>{
  let s=newAtlas(seed);
  for(const plan of [{burst:4,batchDeal:25},{burst:8,project:2},{live:1,rent:8},{},{portfolio:3},{corp:1,burst:24},{},{rent:32,project:1},{},{},{agent:3}]){
    s=step(s,plan).state;
    const r=s.history.at(-1);
    for(const [i,a] of r.segments.entries()){
      const {book}=a;
      const pool=r.market.rows[i].volume-book.displaced+book.products.reduce((n,p)=>n+p.pool,0);
      close(book.pool,pool);
      assert.ok(book.other>=-1e-7);
      close(a.tasks+book.rivals[0]+book.rivals[1]+book.other,pool);
      assert.ok(a.tasks+1e-6>=a.filled);
    }
    close(r.sample.gross-r.sample.credits-r.sample.cost,r.cm);
  }
  const r=s.history.at(-1);
  assert.ok(r.products.chain.tasks>0);
  assert.ok(r.segments[3].book.migrated>0);
  const saved=saveAtlas(s,{output:80,buy:8});
  const restored=restoreAtlas(saved);
  assert.deepEqual(restored.s,s);
  assert.equal(restored.plan.output,80);
  assert.throws(()=>restoreAtlas('{"version":"14.1.1"}'));
});
test('Atlas: an override affects only its route and incurs mixing overhead',()=>{
  const s=step(newAtlas(seed)).state;
  const a=step(s).report,b=step(s,{route1:2}).report;
  close(a.segments[0].unit.success,b.segments[0].unit.success);
  assert.ok(b.segments[1].unit.success>a.segments[1].unit.success);
  assert.equal(b.stack,23500);
  const desk=planningDesk(s,{route1:2});
  close(labUnit(desk,1,0,2).quality,b.segments[1].unit.success);
  assert.ok(labUnit(desk,3,6,2).time>labUnit(desk,3,3,2).time);
});
test('Atlas: offline bundle excludes old forecast tools and remote services',()=>{
  const html=readFileSync(new URL('../dist/inference-market-v15.0.0.html',import.meta.url),'utf8');
  assert.doesNotMatch(html,/__lbEndpoint|sendBeacon|fetch\(|<script[^>]+src=|src\/ui\/(exchange|app|guide)\.js|inference-v14/);
  const ui=readFileSync(new URL('../src/ui/atlas.js',import.meta.url),'utf8');
  assert.equal(ui.match(/\bstep\(/g).length,2); // close action and closed-period comparison
  assert.doesNotMatch(ui,/marketAt\(|offerEpoch\(|\.nextChecks|\.releases|\.launch\b|\.elastic\b/);
});
