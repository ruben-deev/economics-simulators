import test from 'node:test';
import assert from 'node:assert/strict';
import { setLang, setStrings } from '../../../shared/i18n.js';
import { STRINGS } from '../src/strings.js';
import { createInitialState, step, finalScore } from '../src/model/engine.js';
import { decisionGap, replay, readRun, exportRun } from '../src/model/analysis.js';
import { brief, receipt } from '../src/ui/guide.js';
import { gapExplanation, cueFor } from '../src/ui/desk.js';

setStrings(STRINGS);
test('A smaller discount loss does not explain away an unexpected company loss', () => {
  const start = createInitialState('inference');
  const {state,report} = step(start,{night:30});
  const {expected,observed} = decisionGap(start,report);
  assert.deepEqual([expected.r.profit,observed.r.profit,expected.profit,observed.profit,
    observed.b.profit,observed.r.revenue-expected.r.revenue].map(Math.round),
    [7982,-4341,-22699,-20447,16106,-16027]);
  for (const lang of ['ru','en']) {
    setLang(lang);
    const gap = gapExplanation(start,report);
    assert.ok(gap.surprise && gap.effect && !gap.headline);
    const [main, details] = receipt(state,start).split('<details>');
    const visible = main.replace(/<[^>]+>|[\s,]/g,'');
    assert.match(visible,/\+\$7982.*−\$4341.*\$16027.*\+\$16106.*30%.*−\$22699.*−\$20447/s);
    assert.match(main,lang==='ru'?/Выручка.*ниже прогноза.*Без скидки/s:/Revenue.*below forecast.*At full price/s);
    assert.match(details,/gap-table/);
    assert.doesNotMatch(main,/\$9[\s,]358/);
    assert.doesNotMatch(cueFor(start,{...report,loss:0,filled:report.tasks},'burst'),/Отказы|Lost revenue/);
  }
});

test('A 9.2 save and a single M10 edit reproduce the two reference equity values', () => {
  const moves = Object.assign(Array(36).fill({}),{
    0:{night:30},1:{burst:24},6:{rent:32},11:{project:2,sales:2},18:{rent:32},27:{output:35}
  });
  for (const target of [2187454,3554523]) {
    if(target===3554523) moves[9]={project:5};
    const s = replay('2026-w52',moves);
    for (const version of ['9.2.0','9.2.1','9.3.0','9.4.0']) {
      const old = {...JSON.parse(exportRun(s)),version};
      assert.deepEqual(readRun(JSON.stringify(old)),s);
    }
    assert.equal(Math.round(finalScore(s).equityValue),target);
  }
});

test('Distressed sales and bankruptcies have different final proceeds', () => {
  for(const [seed,sold,bankrupt] of [['2026-w52',true,false],['inference',false,true]]) {
    const s=replay(seed,[{buy:64}]);
    const score=finalScore(s);
    assert.ok(s.done && s.cash<0);
    assert.deepEqual([score.sold,score.bankrupt],[sold,bankrupt]);
  }
});

test('The project quote keeps the lead time and recurring charge in their own units', () => {
  const s = createInitialState('inference');
  const {report} = step(s,{project:2},true);
  for (const lang of ['ru','en']) {
    setLang(lang);
    const quote = brief(s,null,report,'project',true).replace(/[\s,]/g,'');
    assert.match(quote,lang==='ru'
      ? /\$54000\.Через2мес\..*\$2900вмесяц/
      : /\$54000upfront\.Maintenancestartsin2monthsat\$2900permonth/);
  }
});
