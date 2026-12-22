import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setLang, setStrings } from '../../../shared/i18n.js';
import {STRINGS} from '../src/strings.js';
import {newLab,step,finalScore} from '../src/model/engine.js';
import {readRun,exportRun,replay,debrief} from '../src/model/analysis.js';
import {companyProfile,rematchChoice,companyStory,vsOriginal,anotherMarket} from '../src/ui/journey.js';
import {channelQuote} from '../src/ui/studio.js';
import {equityPanel,signed,valueName,gapLabel} from '../src/ui/render.js';
import {brief} from '../src/ui/guide.js';
setStrings(STRINGS);
const load=name=>readRun(readFileSync(new URL('../examples/11.1/play-'+name+'.json',import.meta.url),'utf8'));
const cut=(s,n)=>replay(s,s.history.slice(0,n).map(x=>x.d));
const price=s=>Math.round(finalScore(s).equityValue);
const agent=load('83-agents'),lite=load(83);

test('Existing journals reproduce their companies, incl. the distinction between agent API and workflows',()=>{
  const volume=load(34),platform=load(85);
  assert.deepEqual([volume,lite,platform,agent].map(price),[29682686,85819198,315481796,75601189]);
  for(const s of [volume,lite,platform,agent])assert.deepEqual(readRun(exportRun(s)),s);
  assert.deepEqual(cut(lite,27),cut(agent,27));
  assert.equal(price(replay(agent,agent.history.map(({d})=>({...d,agent:Math.min(d.agent,1)})))),19255558);
  const a=rematchChoice(agent);
  assert.deepEqual([a.month,a.key],[28,'agent']);
  assert.equal(rematchChoice(lite).key,'effort');
  assert.equal(rematchChoice(volume).key,'rent');
  assert.equal(companyProfile(lite).runs,false);
  assert.equal(companyProfile(agent).runs,true);
  assert.equal(companyProfile(platform).runs,true);
  for(const lang of ['ru','en']){
    setLang(lang);
    const story=companyStory(agent,debrief(agent));
    assert.match(story.about,/86%/);
    assert.ok(story.turn.includes('28'));
    assert.doesNotMatch(JSON.stringify([story,a]),/85[.,]82|19[.,]26|85819198|19255558/);
    assert.match(vsOriginal(lite,agent,28),/32/);
    assert.doesNotMatch(gapLabel(cut(lite,31),agent),/Обгон|Took the lead/);
    assert.match(gapLabel(cut(lite,32),agent),/Обгон|Took the lead/);
    const frame=equityPanel(cut(lite,32),0,false,agent,true,false,28);
    assert.match(frame,/M27 → M32/);
    assert.equal(frame.match(/polyline/g).length,2);
    assert.doesNotMatch(frame,/75[.,]60|85[.,]82/);
    assert.equal(equityPanel(lite,0,true,agent).match(/polyline/g).length,3);
  }
});

test('Switching formats isolates the agent decision with all other edits retained',()=>{
  const s=cut(agent,29);
  for(const lang of ['ru','en'])for(const to of [0,1,6]){
    setLang(lang);
    const d={agent:to,burst:64,billing:1,output:90};
    const a=step(s,d,true).report,b=step(s,{...d,agent:3},true).report;
    const table=channelQuote(s,a,'agent');
    const page=brief(s,cut(s,28),a,'agent',true);
    for(const html of [table,page]){
      assert.ok(html.includes(valueName('agent',3)+' → '+valueName('agent',to)));
      assert.ok(html.includes(signed(a.cash-b.cash)));
      assert.ok(html.includes(signed(a.profit-b.profit)));
    }
    assert.equal(a.payroll-b.payroll,to?0:-43000);
  }
});

test('A sale offers a neutral restart. New-market quotes come from the opening forecast',()=>{
  const s=replay(newLab('play-34'),[{},{},{buy:64}]);
  assert.ok(s.done && s.cash<0);
  assert.equal(rematchChoice(s).month,1);
  assert.equal(rematchChoice(s).key,null);
  assert.match(companyStory(s,debrief(s)).turn,/64 GPU/);
  const m=anotherMarket(s);
  assert.notEqual(m.code,s.seed);
  const r=step(newLab(m.code),{},true).report;
  assert.equal(m.price,r.market.spot);
  assert.equal(m.loss,r.loss);
  assert.equal(m.code,anotherMarket(load(34)).code);
});
