// Optional browser regression. Serve the repository with npm start first.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const lines = [];
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
  const url = (process.env.AUDIT_ROOT || 'http://127.0.0.1:8080') + '/games/inference/';
  const offline = pathToFileURL(path.resolve('games/inference/dist/inference-ai-simulator-v3.0.0.html')).href;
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
    await p.goto(target + '?lang=' + lang + '&code=2026-w52');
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
      assert.ok(pos.y + pos.height <= (width < 400 ? 740 : 800), locator + ' below fold at ' + width);
    };
    await check('briefing');
    await frame('[data-action=start]');
    await tap('lang');
    await tap('lang');
    await tap('start');
    await check('start');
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
    await p.click('[data-try=night][data-option="15"]');
    assert.equal(await p.locator('#shift-work').inputValue(), '15');
    await pane('unit');
    await p.selectOption('[data-desk-unit]', 'hour');
    await p.click('.expenses summary');
    await back();
    await sheet('left');
    await p.click('[data-undo=night]');
    const dial = p.locator('[data-dial=input]');
    await dial.press('ArrowRight');
    assert.equal(await dial.getAttribute('aria-valuetext'), '110%');
    await p.locator('[data-setting=input].planned.opened').waitFor();
    assert.equal(await p.locator('.expenses').getAttribute('open'), '');
    await p.click('[data-undo=input]');
    await p.click('[data-pick=night]');
    await p.click('[data-drill=pnl]');
    assert.ok((await p.locator('.moneyline').count()) > 14);
    await pane('flow');
    await pane('cash');
    await pane('value');
    await p.locator('.value-bridge summary').click();
    assert.equal(await p.locator('.value-bridge details[open]').count(), 1);
    await pane('unit');
    await back();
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
      lines.push(await p.locator('#result-line').inputValue());
      assert.match(lines[lines.length - 1], /^INFERENCE·3\|v3\.0\.0\|.+\|36\|#/);

      assert.match(
        await p.locator('#result-url').inputValue(),
        /raw\.githack\.com\/ruben-deev\/economics-simulators\/[0-9a-f]{12,40}\/games\/inference\/index\.html\?lang=(en|ru)&code=2026-w52$/,
      );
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
      await p.click('[data-tab=result]');
      const pic = p.waitForEvent('download');
      await p.click('[data-action=share]');
      assert.match((await pic).suggestedFilename(), /\.png$/);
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
          await p.click('[data-pick=night]');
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
    await p.close();
  }
  assert.deepEqual(errors, []);
  assert.equal(lines[0], lines[1]);
  console.log('OK', lines[0]);
  await browser.close();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
