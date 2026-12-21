import test from 'node:test';
import assert from 'node:assert/strict';
import { setLang, setStrings } from '../../../shared/i18n.js';
import { STRINGS } from '../src/strings.js';
import { START } from '../src/model/config.js';
import { createInitialState, step } from '../src/model/engine.js';
import { decisionGap, equityPath, replay, reviewDecisions, restartAt, exportRun,
  readRun, pairedBudget } from '../src/model/analysis.js';
import { lesson28, lesson31 } from '../src/model/practice.js';
import { brief, receipt } from '../src/ui/guide.js';
import { deskView } from '../src/ui/desk.js';
import { equityPanel, marketStory, usd } from '../src/ui/render.js';

setStrings(STRINGS);
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-5, a+' vs '+b);
const seed = '2026-w52';
const idle = n => Array(n).fill({});
const compact = html => html.replace(/[\s,\u00a0]/g,'');

test('First-turn surprise is a difference of two effects on the same initial conditions', () => {
  const s = createInitialState(seed);
  const { report, state } = step(s,{night:30});
  const gap = decisionGap(s,report);
  const amounts = r => [Math.round(r.profit),Math.round(r.cloud),+r.moved.toFixed(1),+r.added.toFixed(1)];
  assert.deepEqual(amounts(gap.expected),[666,3116,28.7,5.5]);
  assert.deepEqual(amounts(gap.observed),[-743,2115,24,3.9]);
  assert.equal(Math.round(gap.gap),-1409);
  for(const lang of ['ru','en']) {
    setLang(lang);
    const html = compact(receipt(state,s));
    assert.match(html,/\+\$666/);
    assert.ok(html.includes('−$743'));
    assert.match(html,/30%/);
    assert.match(html,/\$2115/);
    assert.match(html,/\$3116/);
    const archive=deskView(state,s,report,'night',{fact:true,pane:'effect'});
    assert.match(archive,/gap-archive/);
  }
});

test('Variance reconciles to net income with plan changes, fixed orders, or no edits', () => {
  let s=createInitialState(seed);
  for(const d of [{},{input:80, night:45, burst:64, project:2},{},{night:15, rent:8},{deal:3},{}]){
    const {state,report}=step(s,d);
    const {expected,observed,gap,drivers}=decisionGap(s,report);
    for(const z of [expected,observed]){
      near(z.profit,z.revenue+z.cloud+z.tax+z.other);
      if (s.month && !Object.keys(d).length) assert.equal(z.b,null);
      if (Object.keys(d).length) near(z.b.profit,step(s,{},z===expected).report.profit);
    }
    near(gap,drivers.reduce((sum,x)=>sum+x.delta,0));
    s=state;
  }
});

test('M28 bills warm queue protection even with zero actual cloud compute', () => {
  const s=replay(lesson28.seed,lesson28.moves);
  const r=step(s,{},true).report;
  assert.deepEqual([r.standby,r.cloudWorkCost,r.cloudHeldCost,r.cloudBufferCost,r.standby+r.cloudCost].map(Math.round),
    [21388,0,0,26983,48371]);
  for (const lang of ['ru','en']){
    setLang(lang);
    const html=compact(brief(s,null,r,'burst',true,{offset:s.month}));
    assert.match(html,/cloud-breakdown/);
    assert.match(html,/(Вычисления|Compute)<b>\$0/);
    assert.match(html,/(Защитаоточередей|Queuebuffer)<b>\$26983/);
    assert.match(html,/\$48371/);
    assert.doesNotMatch(html,/class="receipt"/);
  }
});

test('Two decisions gives comparable totals on every row, then the delta',()=>{
  const s=replay(lesson31.seed,lesson31.moves), pair=lesson31.pair;
  const r=step(s,{},true).report;
  const {rows}=pairedBudget(s,r.d,pair);
  for (const lang of ['ru','en']){
    setLang(lang);
    const html=deskView(s,null,r,'buy',{pane:'scenarios',pair});
    rows.forEach((f,i)=>{
      const row=html.split('data-apply-pair="'+i+'"')[1].split('</button>')[0];
      assert.equal((row.match(/pair-delta/g)||[]).length,i?3:0);
      for(const k of ['profit','value','fcf']){
        assert.ok(row.includes('<b>'+usd(f[k])+'</b>'));
        if(i)assert.ok(row.includes(usd(f[k]-rows[0][k])+'</small>'));
      }
      assert.ok(row.includes(usd(f.floor)));
    });
  }
});

test('A matched passive line stops at exit. A practice round shares its starting position',()=>{
  const s=replay(seed,[{project:2,burst:24},...idle(35)]);
  const path=equityPath(s);
  assert.equal(path.player[0],START);
  assert.equal(path.idle.at(-1),replay(seed,idle(36)).history.at(-1).equityValue);
  assert.equal(path.high,path.player[path.peak]);
  near(path.delta,path.player.at(-1)-path.idle.at(-1));
  assert.deepEqual(readRun(exportRun(s).replace('9.1.0','9.0.0')),s);
  const practice=equityPath(s,27);
  assert.equal(practice.player[0],practice.idle[0]);
  assert.equal(practice.player.length,10);
  const pathHtml=equityPanel(s,0,true);
  assert.equal((pathHtml.match(/<polyline/g)||[]).length,2);
  assert.match(pathHtml,/run-story/);
  for(const lang of ['ru','en']){
    setLang(lang);
    const html=marketStory(s,27,0,true);
    assert.match(html,/M21 → M27/);
    assert.match(html,/V3/);
    assert.doesNotMatch(html,/undefined|NaN|Infinity/);
  }
  const dead=Array.from({length:100},(_,i)=>'audit-'+(i+1)).find(code=>{
    const a=replay(code,idle(36)),b=replay(code,[{project:2,burst:24},...idle(35)]);
    return a.cash<0 && a.month<b.month;
  });
  assert.ok(dead);
  const test=equityPath(replay(dead,[{project:2,burst:24},...idle(35)]));
  assert.ok(test.passive.cash<0 && test.idle.length<test.player.length);
  assert.equal(test.idle.length,test.passive.month+1);
});

test('Rewind restores M10 before acting, preserves old orders and reproduces the recommended path',()=>{
  const s=replay(seed,[{project:2,burst:24},...idle(35)]);
  const original=exportRun(s);
  let move;
  for(const x of reviewDecisions(s,10)){
    if (x.month!==10) break;
    if (x.valid && x.key==='project' && x.after===5) {move=x;break;}
  }
  assert.ok(move);
  const pos=restartAt(s,move);
  assert.equal(pos.game.month,9);
  assert.equal(pos.topic,'project');
  assert.equal(pos.plan.project,5);
  assert.deepEqual(pos.game.history,s.history.slice(0,9));
  let next=step(pos.game,pos.plan).state;
  for(const x of move.run.history.slice(10)) next=step(next,x.d).state;
  assert.deepEqual(next,move.run);
  assert.equal(exportRun(s),original);
  assert.throws(()=>restartAt(s,{...move,valid:false}));
});
