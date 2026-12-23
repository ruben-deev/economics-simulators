// Offline-only end-to-end progression. Run from repository root.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { VERSION } from '../src/model/config.js';
import { readRun } from '../src/model/analysis.js';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const url = pathToFileURL(resolve(`games/inference/dist/inference-ai-simulator-v${VERSION}.html`)).href;
const out = process.env.SHOTS;
if (out) await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
const moves = {
  1: { burst: 8 },
  2: { burst: 24 },
  3: { project: 2 },
  4: { rent: 8 },
  5: { portfolio: 3 },
  6: { corp: 1, live: 1 },
  10: { project: 5 },
  13: { agent: 1, project: 1 },
  14: { loan: 500000, project: 3 },
  16: { rent: 24 },
  17: { input: 65, output: 65, project: 4 },
  24: { project: 5 },
  25: { effort: 256 },
  27: { agent: 3 },
  28: { rent: 48 },
};
const errors = [];
const sizes = process.env.FAST
  ? [
      [320, 640],
      [1280, 720],
    ]
  : [
      [320, 640],
      [360, 740],
      [375, 667],
      [390, 844],
      [412, 915],
      [768, 1024],
      [1280, 720],
      [1366, 768],
      [1440, 900],
    ];
try {
  for (const lang of ['ru', 'en']) {
    const page = await browser.newPage({
      offline: true,
      serviceWorkers: 'block',
      locale: lang,
      hasTouch: true,
    });
    await page.route(/^https?:/, (route) => {
      errors.push(route.request().url());
      return route.abort();
    });
    page.on('pageerror', (err) => {
      errors.push(err.stack);
      console.error(err.stack);
    });
    page.setDefaultTimeout(2800);
    const el = (q) => page.locator(q).first(),
      click = (q) => el(q).click();
    const shot = async (n) => {
      for (const [width, height] of sizes) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(45);
        const issues = await page.evaluate(() => {
          const o = [];
          if (document.documentElement.scrollWidth > innerWidth + 1) o.push('page scroll');
          for (const x of document.querySelectorAll(
            '.plant-bar,.fleet-impact,.fleet-panel,.plan-scroll,.turn-dock,.pilot-math,.current-case,.outlook,.brief-text,.control-rail,.receipt,.ledger,.answers,.hall strong,.lab-panel,.bench-chart,.lab-summary,.job-line,.job-preview,.product-ledger,.topic-grid,.topic-grid .topic,.follow .choice',
          )) {
            if (x.clientWidth > 0 && x.scrollWidth > x.clientWidth + 2)
              o.push(x.className + ' overflow ' + (x.scrollWidth - x.clientWidth));
          }
          const b = document.querySelector('[data-action=play]')?.getBoundingClientRect();
          if (b && (b.bottom > innerHeight + 1 || b.height < 40)) o.push('dock');
          const q = document.querySelector('.pilot-effect')?.getBoundingClientRect();
          if (q && q.bottom > b.top) o.push('first profit not visible');
          return o;
        });
        if (issues.length) errors.push([lang, n, width, ...issues]);
        if (out) await page.screenshot({ path: `${out}/${lang}-${width}-${n}.png` });
      }
      await page.setViewportSize(lang === 'ru' ? { width: 320, height: 640 } : { width: 1366, height: 768 });
      await page.evaluate(
        () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
      );
    };
    const saved = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), 'inference-v11.1');
    await page.goto(url + '?v112=1&code=2026-w52&lang=' + lang);
    await shot('intro');
    await click('[data-action=start]');
    for (let m = 1; m <= 36; m++) {
      if (process.env.LOG) console.log(lang, m, await el('.choice').getAttribute('data-current'));
      const current = await el('.plan-scroll').getAttribute('data-month');
      assert.equal(+current, m);
      if ([1, 2, 3, 4, 5, 6, 8, 10, 13, 16, 20, 23, 24, 25, 26, 27, 29, 30, 31, 33, 36].includes(m))
        await shot('m' + m);
      if(m===6){
        const mobile=page.viewportSize().width<986;
        if(mobile)await click('[data-sheet-open="left"]');
        const section='.left-column [data-group-name="input"]';
        if(!await el(section).evaluate(x=>x.open))await click(section+' summary');
        const groupNames=()=>page.locator('.control-rail [data-group-name]>summary').evaluateAll(nodes=>nodes.map(x=>x.firstChild.textContent.trim()));
        const names=await groupNames();
        for(const v of ['7','5'])for(const dial of ['input','output']){
          const slider=el('[data-dial='+dial+']');
          if(!await slider.isVisible())await click('.control-rail [data-pick='+dial+']');
          await slider.fill(v);
          assert.deepEqual(await groupNames(),names);
          assert.ok(!/undefined|NaN/.test(await el('.control-rail').innerText()));
          if(v==='7' && dial==='output')await page.screenshot(out?{path:`${out}/${lang}-two-dials.png`}:{});
        }
        if(mobile)await click('[data-sheet-close]');
      }
      if(m===30){
        await click('[data-action=topics]');
        await shot('menu');
        await click('[data-topic=agent]');
      }
      if (m === 1) {
        assert.equal(
          await page
            .locator(
              '[data-action=topics],[data-fleet],[data-pick],[data-drill],[data-pane],[data-policy=night]',
            )
            .count(),
          0,
        );
        await click('.hall');
        assert.equal(await page.locator('[data-plant]').count(), 1);
        await click('[data-action=close]');
      }
      for (const [key, value] of Object.entries(moves[m] || {})) {
        if ((await el('.choice').getAttribute('data-current')) !== key) {
          if (m === 2) {
            await click('.choice [data-pick=burst]');
          } else {
            await click('[data-action=topics]');
            await click('[data-topic=' + key + ']');
          }
        }
        const select = el('select[data-select=' + key + ']');
        if (await select.count()) await select.selectOption('' + value);
        else await click(`.choice [data-policy=${key}] [data-policy-value="${value}"]`);
        assert.equal((await saved()).plan[key], value);
      }
      if ([13, 14, 17, 20, 21, 24].includes(m)) {
        await click('.bench-head');
        if ([13, 17, 21].includes(m)) await shot('test' + m);
        await click('[data-bench=chain]');
        await shot('bench' + m);
        await click('[data-bench=hard]');
        await click('[data-bench=mix]');
      }
      if ([25, 27, 30].includes(m)) {
        if (m === 30) {
          await click('[data-policy=agent] [data-policy-value="6"]');
          await shot('six');
          await click('[data-policy=agent] [data-policy-value="3"]');
        }
        await shot('edit' + m);
        if (m === 30) {
          await click('.job-preview');
          await page.locator('.product-ledger .job-line').last().locator('summary').click();
          await shot('services');
          if (lang === 'ru') await click('[data-sheet-close]');
        }
      }
      if ([8, 27].includes(m)) {
        const log = await saved();
        await page.reload();
        assert.deepEqual((await saved()).plan, log.plan);
        await click('[data-action=lang]');
        await click('[data-action=lang]');
      }
      await click('[data-action=play]');
    }
    const done = await saved();
    const end = readRun(done.log);
    assert.equal(Math.round(end.history.at(-1).equityValue), 11460676);
    await page.waitForSelector('.run-story');
    await shot('end');
    await click('[data-action=analysis]');
    await page.waitForSelector('.opportunity [data-restart]', { timeout: 65000 });
    await shot('details');
    await el('.lab-summary').scrollIntoViewIfNeeded();
    await shot('recap');
    await click('.opportunity [data-restart]');
    assert.ok((await saved()).retry);
    await page.reload();
    await shot('retry');
    await click('[data-action=restoreRun]');
    assert.equal((await saved()).log, done.log);
    assert.equal(await page.evaluate(() => localStorage.getItem('inference-v9')), null);
    await page.close();
    console.log(lang, '36 months, restart and restore', Math.round(end.history.at(-1).equityValue));
  }
} finally {
  await browser.close();
}
assert.deepEqual(errors, []);
