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
  const offline = pathToFileURL(path.resolve('games/inference/dist/inference-ai-simulator-v1.0.0.html')).href;
  const errors = [];
  for (const [width, lang, target] of [
    [1440, 'ru', url],
    [390, 'en', offline],
    [1024, 'en', url],
    [360, 'ru', offline],
  ]) {
    const p = await browser.newPage({ viewport: { width, height: 900 }, locale: lang });
    p.setDefaultTimeout(4000);
    p.on('pageerror', (err) => {
      errors.push(err.message);
      console.error(err.message);
    });
    await p.route('https://**', (route) => route.abort());
    await p.goto(target + '?lang=' + lang + '&code=2026-w52');
    await p.waitForSelector('[data-action=play]');

    const check = async (k) => {
      const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (over > 1) errors.push([width, k, over]);
    };
    await check('start');
    await p.click('[data-policy=night] [data-policy-value="30"]');
    for (const k of ['infra', 'product', 'deals', 'lab', 'tariffs']) {
      await p.click('[data-group=' + k + ']');
      await check(k);
    }
    await p.selectOption('[data-select=input]', '110');
    await p.selectOption('[data-select=input]', '100');
    await p.click('[data-action=lang]');
    await p.click('[data-action=lang]');
    await p.click('[data-action=play]');
    await p.click('[data-action=toggle]');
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
      assert.match(lines[lines.length - 1], /\|36\|#/);

      const download = p.waitForEvent('download');
      await p.click('[data-action=download]');
      const file = await download;
      await p.click('[data-tab=compare]');
      await p.setInputFiles('#import-log', await file.path());
      await p.waitForSelector('#legend0 span:nth-child(2)');
      await p.click('[data-tab=result]');
      const pic = p.waitForEvent('download');
      await p.click('[data-action=share]');
      assert.match((await pic).suggestedFilename(), /\.png$/);
      await p.click('[data-action=replay]');
      await p.waitForSelector('[data-action=play]');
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
