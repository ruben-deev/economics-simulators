import test from 'node:test';
import assert from 'node:assert/strict';
import { setLang, setStrings } from '../../../shared/i18n.js';
import { STRINGS } from '../src/strings.js';
import { step } from '../src/model/engine.js';
import { decisionGap, materialChange, replay, replayPath } from '../src/model/analysis.js';
import { agendaFor, receipt, topicFor } from '../src/ui/guide.js';
import { gapExplanation } from '../src/ui/desk.js';
import { equityPanel } from '../src/ui/render.js';

setStrings(STRINGS);
const seed = '2026-w52';
const moves = n => [{sales:2,project:2,burst:64,batchDeal:25}, ...Array(n-1).fill({})];

test('A forecast loss is still a loss. The headline compares actual months, with the forecast in details', () => {
  const prior = replay(seed,moves(22));
  const {state:s,report:r} = step(prior,{});
  const prev = prior.history.at(-1);
  assert.ok(prev.profit > 0 && r.profit < -80000 && r.filled < prev.filled*.55);
  const event = materialChange({...prev,profit:35000,revenue:373000,filled:77.4},
    {...r,profit:-120000,revenue:203000,filled:42.8});
  assert.equal(event.kind,'loss');
  assert.equal(Math.round(event.filled*100),-45);
  assert.equal(materialChange({...r,profit:1},{...r,profit:-1}),null);
  for (const lang of ['ru','en']) {
    setLang(lang);
    const [main,details] = receipt(s,prior).split('<details>');
    assert.match(main,/data-event="loss"/);
    assert.ok(main.includes(lang==='ru'?'Компания перешла в убыток':'The company swung to a loss'));
    assert.match(main,/M22 → M23[\s\S]*-47%[\s\S]*54%.*100%.*V3.*V1/);
    assert.ok(details.includes(lang==='ru'?'Прогноз и факт':'Forecast vs actual'));
    assert.doesNotMatch(main,/Главный вклад в отклонение|Largest variance driver/);
  }
  const agenda = agendaFor(s);
  assert.equal(agenda.primary,'input');
  assert.ok(agenda.focus.gain > 150000 && agenda.focus.months === 6);
  assert.equal(topicFor(s,step(s,{},true).report,'batchDeal'),'batchDeal');
});

test('Raising 30% to 45% can miss the incremental forecast but beat the total', () => {
  const prior = replay('audit-1',[{night:30}]);
  const {report:r} = step(prior,{night:45});
  const {observed,expected} = decisionGap(prior,r);
  assert.ok(observed.added < expected.added && observed.r.added > expected.r.added);
  setLang('ru');
  assert.match(gapExplanation(prior,r).why,/Прирост спроса.*30% до 45%.*4% ниже.*Всего новых задач 47,44 млн.*37,50 млн/);
  setLang('en');
  assert.match(gapExplanation(prior,r).why,/Extra demand.*30% to 45%.*4% below.*Total new tasks 47.44M.*37.50M/);
});

test('Three paths and the signed gap use only months observed in both runs', () => {
  const original = replay(seed,moves(36));
  const decisions = moves(36);
  decisions[9] = {project:5};
  const s = replay(seed,decisions);
  const path = replayPath(s,original);
  assert.equal(path.through,36);
  assert.deepEqual(path.gaps.slice(0,10),Array(10).fill(0));
  assert.ok(path.gaps[10]<0 && path.gaps[36]>0);
  for (const row of s.history) {
    assert.equal(path.gaps[row.month],row.equityValue-original.history[row.month-1].equityValue);
  }
  const html = equityPanel(s,0,true,original);
  assert.equal(html.match(/<polyline/g).length,3);
  assert.equal(html.match(/data-gap-month=/g).length,37);
  assert.match(html,/data-gap-readout/);
  const prefix = replay(seed,decisions.slice(0,13));
  assert.deepEqual(replayPath(prefix,original,9).gaps,path.gaps.slice(9,14));
  const sold = replay(seed,[{buy:64}]);
  assert.ok(sold.cash < 0);
  assert.equal(replayPath(s,sold).gaps.length,sold.month+1);
  assert.equal(replayPath(s,replay('other',moves(10))),null);
});
