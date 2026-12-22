// Optional browser regression. Serve the repository with npm start first.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { lesson13 } from '../src/model/practice.js';
import { exportRun, replay } from '../src/model/analysis.js';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const lines = [];
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
  const url = (process.env.AUDIT_ROOT || 'http://127.0.0.1:8080') + '/games/inference/';
  const offline = pathToFileURL(path.resolve('games/inference/dist/inference-ai-simulator-v10.1.0.html')).href;
  const errors = [];
  for (const [width, lang, target] of [
    [1440, 'ru', url],
    [390, 'en', offline],
    [1024, 'en', url],
    [360, 'ru', offline],
  ]) {
    const p = await browser.newPage({
      viewport: { width, height: width < 400 ? 740 : 900 },
      hasTouch: width < 400,
      locale: lang,
    });
    p.setDefaultTimeout(4000);
    p.on('pageerror', (err) => {
      errors.push(err.message);
      console.error(err.message);
    });
    await p.route('https://**', (route) => route.abort());
    await p.goto(target + '?classic=1&lang=' + lang + '&code=2026-w52');
    await p.waitForSelector('.briefing');
    assert.equal(await p.locator('[data-action=play]').count(), 0);
    const check = async (k) => {
      const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (over > 1) errors.push([width, k, over]);
    };
    const tap = (action) => p.click('[data-action=' + action + ']');
    const pricing = async (v) => p.click('[data-policy=night] [data-policy-value="' + v + '"]');
    const frame = async (locator) => {
      const pos = await p.locator(locator).boundingBox();
      assert.ok(pos.y >= 0 && pos.y + pos.height <= p.viewportSize().height, locator + ' below fold at ' + width);
    };
    await check('briefing');
    await frame('[data-action=start]');
    await tap('lang');
    await tap('lang');
    await tap('start');
    await check('start');
    await p.click('.peak-tools [data-pick=night]');
    await frame('[data-action=play]');
    const mobile = width < 986;
    const sheet = async (side) => {
      if (mobile) await p.click('[data-sheet-open=' + side + ']');
    };
    const back = async () => {
      if (mobile) await p.click('[data-sheet-close]');
    };
    const pane = async (k) => {
      await p.click('[data-pane=' + k + ']');
      await check(k);
    };
    await p.click('[data-drill=scenarios]');
    assert.equal(await p.locator('button.scenario').count(), 4);
    assert.equal(await p.locator('button.scenario small').count(), 4);
    const total = await p.locator('.scenario[aria-pressed=true]').innerText();
    await p.click('[data-horizon="1"]');
    assert.notEqual(await p.locator('.scenario[aria-pressed=true]').innerText(), total);
    await p.click('[data-horizon="6"]');
    assert.equal(await p.locator('.scenario[aria-pressed=true]').innerText(), total);
    await p.click('[data-try=night][data-option="15"]');
    assert.equal(await p.locator('#shift-work').inputValue(), '15');
    await p.click('.ledger [data-pair-open]');
    assert.equal(await p.locator('[data-apply-pair]').count(), 4);
    await p.selectOption('[data-pair-key="1"]', 'buy');
    await p.selectOption('[data-pair-value="1"]', '64');
    assert.equal(await p.locator('#shift-work').inputValue(), '15');
    await check('joint');
    await p.click('[data-apply-pair="3"]');
    assert.equal(await p.locator('[data-setting=buy].planned').count(),1);
    await p.click('[data-apply-pair="1"]');
    assert.equal(await p.locator('[data-setting=buy].planned').count(),0);
    await p.click('[data-pair-close]');
    await pane('unit');
    await p.selectOption('[data-desk-unit]', 'hour');
    await p.click('.expenses summary');
    await back();
    await sheet('left');
    await p.click('[data-undo=night]');
    if (!mobile) await p.click('.setting [data-pick=input]');
    const dial = p.locator('[data-dial=input]');
    await dial.press('ArrowRight');
    assert.equal(await dial.getAttribute('aria-valuetext'), '110%');
    await p.locator('[data-setting=input].planned.opened').waitFor();
    assert.equal(await p.locator('.expenses').getAttribute('open'), '');
    await p.click('[data-undo=input]');
    await p.click('.setting [data-pick=night]');
    await p.click('[data-drill=pnl]');
    assert.ok((await p.locator('.moneyline').count()) > 14);
    await pane('flow');
    await pane('cash');
    await pane('outlook');
    await p.click('[data-market-pick=billing]');
    assert.equal(await p.locator('[data-options]').inputValue(), 'billing');
    await back();
    await p.locator('.bill-split summary').click();
    assert.ok((await p.locator('.bill-split .readout').count()) >= 3);
    await sheet('right');
    await check('billing comparison');
    await pane('value');
    await p.locator('.value-bridge summary').click();
    assert.equal(await p.locator('.value-bridge details[open]').count(), 1);
    await pane('unit');
    await back();
    await tap('topics');
    await p.click('[data-topic=night]');
    const halls = p.locator('.hall');
    assert.equal(await halls.count(), 2);
    const lit = () => halls.last().locator('svg').getAttribute('data-lit');
    const before = await lit();
    const pos = await halls.first().boundingBox();
    const left = pos.x + pos.width / 2,
      mid = pos.y + pos.height / 2;
    if (width < 400) {
      const touch = await p.context().newCDPSession(p);
      const send = (type, x) =>
        touch.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y: mid }] });
      await send('touchStart', left);
      for (let j = 1; j <= 8; j++) await send('touchMove', left + (pos.width * 0.69 * j) / 8);
      await send('touchEnd');
      await touch.detach();
    } else {
      await p.mouse.move(left, mid);
      await p.mouse.down();
      await p.mouse.move(left + pos.width * 0.69, mid, { steps: 10 });
      await p.mouse.up();
    }
    assert.equal(await p.locator('#shift-work').inputValue(), '30');
    assert.ok(Number(await lit()) > Number(before));
    assert.equal(await p.locator('#overlay').isVisible(), false);
    await pricing(0);
    assert.equal(await lit(), before);
    await pricing(30);
    await halls.last().click();
    await p.click('#overlay [data-hall="1"]');
    await p.selectOption('[data-plant=rent]', '16');
    assert.equal(await p.locator('.room-view svg').getAttribute('data-racks'), '5');
    await tap('close');
    assert.equal(await p.locator('.extras').count(), 0);
    await halls.first().click();
    await p.selectOption('[data-plant=burst]', '24');
    await tap('applyRoom');
    assert.match(await p.locator('.extras').innerText(), /24/);
    await halls.first().click();
    await p.selectOption('[data-plant=burst]', '8');
    await tap('applyRoom');
    await p.reload();
    assert.equal(await p.locator('#shift-work').inputValue(), '30');
    await tap('full');
    for (const k of ['infra', 'product', 'deals', 'lab', 'tariffs']) {
      await p.click('[data-group=' + k + ']');
      await check(k);
    }
    await p.selectOption('[data-select=input]', '110');
    await p.selectOption('[data-select=input]', '100');
    await p.click('[data-action=lang]');
    await p.click('[data-action=lang]');
    await tap('guide');
    await tap('play');
    assert.match(await p.locator('.receipt').innerText(), /30%/);
    const feedback = (await p.innerText('.receipt')).replace(/[\s,]/g,'');
    assert.ok(feedback.includes('+$666') && feedback.includes('−$743'));
    assert.equal(await p.locator('.equity-path polyline').count(),2);
    await p.click('.equity-path');
    await p.locator('.ledger .value-bridge').waitFor();
    await back();
    assert.equal(await p.locator('.choice').getAttribute('data-current'), 'burst');
    await p.click('[data-fact-ledger]');
    await pane('history');
    await p.selectOption('[data-metric]', 'cash');
    await p.locator('#diary-chart').waitFor();
    await p.click('[data-journal="1"]');
    assert.equal(await p.locator('[data-history]').inputValue(), '1');
    await pane('effect');
    await p.selectOption('[data-comparison]', 'forecast');
    assert.ok((await p.locator('.bridge-line').count()) > 1);
    await pane('scenarios');
    assert.equal(await p.locator('.scenario[aria-pressed=true]:disabled').count(), 1);
    await p.click('[data-period=plan]');
    await back();
    await p.reload();
    await tap('topics');
    await p.click('[data-topic=night]');
    assert.equal(await p.locator('#shift-work').inputValue(), '30');
    await p.click('summary');
    await tap('inspect');
    for (const k of ['load', 'market', 'units', 'pnl', 'bridge', 'compare']) {
      await p.click('[data-tab=' + k + ']');
      await check(k);
    }
    await p.reload();
    await p.waitForSelector('[data-action=toggle]');
    if (width === 1440 || width === 390) {
      await p.click('[data-group=lab]');
      await p.click('[data-project="2"]');
      for (let i = 1; i < 36; i++) {
        if ((await p.locator('[data-action=play]').count()) === 0) break;
        await p.click('[data-action=play]');
      }
      await p.waitForSelector('#poster canvas');
      await check('final');
      await p.waitForSelector('[data-review-select]', {timeout:30000});
      assert.ok(await p.locator('[data-review-select] option').count() >= 10);
      await p.selectOption('[data-review-select]', 'rent');
      await p.click('[data-experiment=rent]');
      await p.waitForSelector('#first-difference:enabled');
      await p.click('[data-tab=result]');
      await check('review');
      lines.push(await p.locator('#result-line').inputValue());
      assert.match(lines[lines.length - 1], /^INFERENCE·9\|v10\.1\.0\|.+\|36\|#/);

      const invite = await p.locator('#result-url').inputValue();
      assert.equal(invite, target === offline ? '2026-w52' : url + '?classic=1&lang=' + lang + '&code=2026-w52');
      await p.click('[data-payback]');
      await p.locator('.payback .pay-bars').first().waitFor();
      await check('payback');
      await pane('history');
      await p.click('[data-journal="4"]');
      await p.locator('.payback .pay-bars').first().waitFor();
      await p.click('[data-tab=archive]');
      await p.selectOption('[data-history]', '1');
      await pane('effect');
      await p.selectOption('[data-comparison]', 'night');
      await p.click('[data-month="2"]');
      assert.equal(await p.locator('[data-history]').inputValue(), '2');
      await p.click('[data-tab=result]');
      const csv = p.waitForEvent('download');
      await tap('csv');
      assert.match((await csv).suggestedFilename(), /\.csv$/);
      const download = p.waitForEvent('download');
      await p.click('[data-action=download]');
      const file = await download;
      await p.click('[data-tab=compare]');
      await p.setInputFiles('#import-log', await file.path());
      await p.waitForSelector('#legend0 span:nth-child(2)');
      assert.equal(await p.locator('select[data-metric] option').count(), 11);
      await p.selectOption('[data-metric]', 'profit');
      await p.locator('#trend0').click();
      await p.locator('.chart-probe [data-journal]').waitFor();
      assert.ok(await p.locator('#first-difference').isDisabled());
      const run = JSON.parse(await readFile(await file.path(), 'utf8'));
      run.moves[35].input = 110;
      await p.setInputFiles('#import-log', {
        name: 'other.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(run)),
      });
      await p.click('#first-difference:enabled');
      assert.match(await p.locator('#first-difference').innerText(), /36/);
      assert.equal(await p.locator('.compare-pair strong').count(), 2);
      await check('divergent moves');
      await p.click('[data-tab=result]');
      const pic = p.waitForEvent('download');
      await p.click('[data-action=share]');
      assert.match((await pic).suggestedFilename(), /\.png$/);
      // Rewind a later decision, including offline. Replaying a suggestion
      // must survive refresh and never replace the original leaderboard entry.
      const readSave = () => p.evaluate(()=>JSON.parse(localStorage.getItem('inference-v9')));
      const savedRun = await readSave();
      const rank = () => p.evaluate(()=>localStorage.getItem('inference-top-v9'));
      const originalRank = await rank();
      await p.selectOption('[data-review-select]','rent');
      await p.click('[data-restart=rent]');
      await p.waitForSelector('.retry-line');
      const rev = await readSave();
      const at = rev.retry.month;
      assert.ok(at > 1);
      const old = JSON.parse(savedRun.log).moves;
      const recommended = JSON.parse(rev.retry.suggested).moves;
      assert.deepEqual(JSON.parse(rev.log).moves,old.slice(0,at-1));
      assert.deepEqual(rev.plan,recommended[at-1]);
      await p.reload();
      await p.locator('.choice[data-current=rent]').waitFor();
      assert.equal(await p.locator('.equity-path polyline').count(),3);
      await tap('play');
      assert.deepEqual(JSON.parse((await readSave()).log).moves,recommended.slice(0,at));
      for(let j=at; j<recommended.length; j++){
        if (await p.locator('[data-action=suggested]').count()) await tap('suggested');
        await tap('play');
      }
      await p.waitForSelector('.run-story');
      assert.deepEqual(JSON.parse((await readSave()).log).moves,recommended);
      assert.equal(await p.locator('.equity-path polyline').count(),3);
      assert.equal(await p.locator('#lb-send').count(),0);
      await p.locator('[data-gap-probe]').press('Home');
      assert.match(await p.innerText('[data-gap-readout]'),/M0.*\$0/s);
      await p.locator('[data-gap-probe]').press('End');
      assert.match(await p.innerText('[data-gap-readout]'),/M36/);
      await check('replay graph');
      assert.equal(await rank(),originalRank);
      await tap('restoreRun');
      assert.equal(await p.locator('.equity-path polyline').count(),2);
      assert.equal((await readSave()).log,savedRun.log);
      assert.equal((await readSave()).retry,null);
      await p.click('[data-action=replay]');
      await tap('start');
      await tap('full');
    }
    if (width === 360 || width === 1024) {
      await tap('guide');
      for (let i = 1; i < 36; i++) {
        if (i === 28) {
          await sheet('left');
          assert.equal(await p.locator('[data-dial=night]').getAttribute('aria-valuetext'), '30%');
          await p.click('.setting [data-pick=night]');
          await pricing(15);
          await p.reload();
          assert.equal(await p.locator('#shift-work').inputValue(), '15');
          await pricing(30);
          await p.click('[data-fact-ledger]');
          await p.selectOption('[data-history]', '1');
          await pane('scenarios');
          assert.match(await p.locator('.scenario[aria-pressed=true]').innerText(), /30%/);
          await p.click('.ledger [data-action=full]');
          assert.match(await p.locator('.summary').innerText(), /M1\b/);
          await tap('guide');
          await p.locator('[data-fleet=rent]').click();
          assert.equal(await p.locator('.choice').getAttribute('data-current'), 'rent');
        }
        assert.equal(await p.locator('.choice .hall').count(), 2);
        assert.equal(
          await p.locator('.setting.attention.opened').getAttribute('data-setting'),
          await p.locator('.choice').getAttribute('data-current'),
        );
        await check('guide' + i);
        await tap('play');
      }
      await p.waitForSelector('#poster canvas');
      await tap('replay');
      await tap('start');
      await tap('full');
    }
    await p.click('[data-group=infra]');
    await p.selectOption('[data-select=buy]', '64');
    await p.click('[data-action=play]');
    await p.waitForSelector('#poster canvas');
    if (mobile) {
      // Commission two projects and revisit both modes from the same
      // persistent decision rail. Test actual click targets, not snapshots.
      await tap('replay');
      await tap('start');
      const choose = async (k, n) => {
        await sheet('left');
        await p.click('[data-pick=' + k + ']');
        await p.selectOption('#guide-choice', String(n));
      };
      await choose('project', 1);
      await choose('deal', 3);
      await p.locator('.choice[data-current=deal] .mini-lab').waitFor();
      await tap('play');
      await choose('project', 3);
      await tap('play');
      await sheet('left');
      await p.click('[data-pick=caching]');
      await p.click('[data-policy=caching] [data-policy-value="0"]');
      await p.locator('.mode-impact').waitFor();
      await sheet('left');
      await p.locator('.setting.attention .row-cue').click();
      assert.equal(await p.locator('[data-options]').inputValue(), 'caching');
      await back();
      await tap('play');
      await tap('play');
      await sheet('left');
      await p.click('[data-pick=compression]');
      await p.click('[data-policy=compression] [data-policy-value="2"]');
      await p.reload();
      await p.locator('[data-policy=compression] [data-policy-value="2"][aria-pressed=true]').waitFor();
      await p.click('.why-now summary');
      await p.locator('.why-now[open] p').first().waitFor();
      await p.click('[data-policy=compression] [data-policy-value="0"]');
      await p.reload();
      await p.locator('[data-policy=compression] [data-policy-value="0"][aria-pressed=true]').waitFor();
      await sheet('left');
      await p.click('[data-pick=caching]');
      assert.equal(
        await p.locator('[data-policy=caching] [aria-pressed=true]').getAttribute('data-policy-value'),
        '0',
      );
      await p.click('[data-policy=caching] [data-policy-value="1"]');
      await check('re-enabled cache');
      await sheet('left');
      await p.click('.setting [data-pick=output]');
      const current = await p.locator('#guide-choice').inputValue();
      await p.click('.quick-steps [data-adjust="1"]');
      assert.notEqual(await p.locator('#guide-choice').inputValue(), current);
      await p.click('.quick-steps [data-adjust="-1"]');
      assert.equal(await p.locator('#guide-choice').inputValue(), current);
    }
    // Opening practice from an ongoing game keeps both its current draft
    // and scores untouched, including in file:// mode.
    await tap('menu');
    await p.click('.practice-list summary');
    const opened = p.waitForEvent('popup');
    await p.click('.practice-list a[href*="practice=31"]');
    const lesson = await opened;
    lesson.setDefaultTimeout(7500);
    lesson.on('pageerror', err => errors.push(err.message));
    await lesson.click('[data-action=start]');
    const contrast = lesson.locator('.equity-contrast[data-reversal=true]');
    assert.match((await contrast.innerText()).replace(/\D/g,''), /773[34]1189007/);
    await lesson.click('.equity-contrast summary');
    assert.ok(await contrast.locator('.readout').count() >= 5);
    await lesson.selectOption('[data-bridge="0"]','0');
    await lesson.selectOption('[data-bridge="1"]','3');
    assert.equal(await lesson.getAttribute('[data-apply-pair="0"]','aria-pressed'),'true');
    await lesson.click('[data-horizon="1"]');
    assert.match(await lesson.innerText('.value-date'), /31/);
    await lesson.click('[data-horizon="6"]');
    await lesson.click('[data-pair-close]');
    await lesson.click('[data-measure=value]');
    assert.match(await lesson.innerText('.value-date'), /36/);
    await lesson.click('[data-measure=profit]');
    await lesson.click('.ledger [data-pair-open]');
    assert.equal(await lesson.locator('[data-apply-pair]').count(),4);
    await lesson.close();
    await p.close();
  }
  // Reopen a known liquidity squeeze on a short screen. Choosing a quote
  // edits the draft, while playing a turn must clear both one-off actions.
  const small = await browser.newPage({ viewport: { width: 320, height: 568 }, hasTouch: true });
  small.on('pageerror', err => errors.push(err.message));
  small.setDefaultTimeout(7500);
  await small.context().setOffline(true);
  const position = replay(lesson13.seed, lesson13.moves);
  await small.goto(offline + '?classic=1&lang=ru&code=' + position.seed);
  await small.evaluate(log => localStorage.setItem('inference-v9', JSON.stringify({
    log, guided: true, topic: 'buy', plan: {buy:64}, intro: false,
  })), exportRun(position));
  const saved = () => small.evaluate(() => JSON.parse(localStorage.getItem('inference-v9')));
  await small.reload();
  await small.click('[data-funding]');
  const choices = small.locator('.funding [data-order]');
  assert.deepEqual(await choices.evaluateAll(buttons => buttons.map(b => [
    b.dataset.order, b.dataset.borrow, b.getBoundingClientRect().bottom <= innerHeight,
  ])), [['40','0',true],['64','1000000',true]]);
  await small.selectOption('#fund-size','8');
  assert.equal((await saved()).plan.buy,64);
  await small.selectOption('#fund-size','64');
  await small.click('[data-order="64"][data-borrow="1000000"]');
  await small.reload();
  await small.waitForSelector('.choice');
  assert.equal((await saved()).plan.loan,1000000);
  await small.click('[data-action=play]');
  const next = await saved();
  assert.equal(JSON.parse(next.log).moves.length,13);
  assert.equal(next.plan.loan,0);
  assert.equal(next.plan.buy,0);
  await small.click('[data-sheet-open=left]');
  await small.click('.setting [data-pick=portfolio]');
  for (const route of ['0','1','2','3']) {
    await small.click('[data-route="' + route + '"]');
    assert.equal((await saved()).plan.portfolio,Number(route));
    assert.equal(await small.getAttribute('.route-line[aria-pressed=true]', 'data-route'),route);
  }
  await small.close();
  assert.deepEqual(errors, []);
  assert.equal(lines[0], lines[1]);
  console.log('OK', lines[0]);
  await browser.close();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
