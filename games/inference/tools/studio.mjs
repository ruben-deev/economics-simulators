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
const pilot = !!process.env.PILOT;
const moves = pilot
  ? {
      1: { burst: 8 },
      2: { night: 15 },
      3: { project: 2 },
      4: { dev: 1, rent: 8 },
      6: { output: 125 },
      7: { burst: 24 },
      8: { corp: 1, portfolio: 3, buy: 16 },
      10: { project: 5 },
      13: { rent: 16 },
      14: { input: 80, output: 80, loan: 200000 },
      16: { burst: 64 },
      17: { agent: 1, rent: 24 },
      19: { project: 3 },
      24: { project: 5 },
      25: { input: 50, output: 50 },
      26: { input: 65, rent: 24 },
      27: { loan: -200000 },
      29: { burst: 24 },
      30: { rent: 16 },
    }
  : {
      1: { burst: 8 },
      2: { night: 15 },
      3: { project: 2, rent: 8 },
      4: { live: 1, service: 2 },
      5: { portfolio: 3 },
      6: { output: 125 },
      7: { corp: 1, burst: 24 },
      8: { buy: 16, loan: 200000 },
      10: { project: 5 },
      13: { rent: 16, agent: 1, service: 1 },
      14: { input: 80, output: 80, loan: 200000 },
      16: { burst: 64 },
      17: { rent: 24 },
      19: { project: 3 },
      24: { project: 5 },
      25: { input: 50, output: 50 },
      26: { input: 65, rent: 24 },
      27: { loan: -200000 },
      29: { burst: 24 },
      30: { rent: 16 },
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
      [390, 844],
      [768, 1024],
      [1280, 720],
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
            '.plant-bar,.fleet-impact,.fleet-panel,.plan-scroll,.turn-dock,.pilot-math,.current-case,.outlook,.brief-text,.control-rail,.receipt,.ledger,.answers,.hall strong,.follow .choice',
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
    const saved = () =>
      page.evaluate((k) => JSON.parse(localStorage.getItem(k)), pilot ? 'inference-v10' : 'inference-v10.1');
    await page.goto(url + (pilot ? '?pilot=1&' : '?neo=1&') + 'code=2026-w52&lang=' + lang);
    await shot('intro');
    await click('[data-action=start]');
    for (let m = 1; m <= 36; m++) {
      const current = await el('.plan-scroll').getAttribute('data-month');
      assert.equal(+current, m);
      if ([1, 2, 3, 4, 5, 6, 8, 10, 13, 16, 23, 24, 26, 29, 31, 36].includes(m)) await shot('m' + m);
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
      if (m === 2) {
        const position = async () => Math.round((await el('#shift-work').boundingBox()).y);
        const top = await position();
        await el('#shift-work').fill('30');
        assert.ok(Math.abs((await position()) - top) < 3);
        await click('[data-drill=scenarios]');
        assert.equal(await page.locator('[data-options] option').count(), 2);
        if (lang === 'ru') await click('[data-sheet-close]');
      }
      if (m === 4) {
        await click('.choice [data-pair-open]');
        assert.equal(await page.locator('[data-pair-key]').count(), 2);
        if (lang === 'ru') await click('[data-sheet-close]');
      }
      if (!pilot && [3, 8, 16, 29].includes(m)) {
        if (lang === 'ru') await click('[data-sheet-open=right]');
        if (await el('.small-nav').isVisible()) await click('.small-nav');
        await click('[data-pane=fleet]');
        await shot('fleet' + m);
        assert.ok((await page.locator('.plant-bar').count()) > 0);
        if (lang === 'ru') await click('[data-sheet-close]');
      }
      if (m === 26) {
        const receipt = (await el('.receipt').innerText()).replace(/[\s,]/g, '');
        if (pilot)
          for (const n of ['4481', '3350', '47160', '63094']) assert.ok(receipt.includes(n), receipt);
        if (lang === 'ru') await click('[data-sheet-open=right]');
        if (await el('.small-nav').isVisible()) await click('.small-nav');
        await click('[data-pane=clients]');
        await shot('clients');
        await click('[data-pane=pnl]');
        if (lang === 'ru') await click('[data-sheet-close]');
      }
      if (m === 16) {
        await click('.guide-links [data-action=full]');
        await click('[data-action=guide]');
      }
      for (const [key, value] of Object.entries(moves[m] || {})) {
        if ((await el('.choice').getAttribute('data-current')) !== key) {
          await click('[data-action=topics]');
          await click('[data-topic=' + key + ']');
        }
        const select = el('select[data-select=' + key + ']');
        if (await select.count()) await select.selectOption('' + value);
        else await click(`.choice [data-policy=${key}] [data-policy-value="${value}"]`);
        assert.equal((await saved()).plan[key], value);
      }
      if (m === 7) {
        assert.equal(await el('[data-dial=burst]').evaluate((x) => getComputedStyle(x).display), 'none');
        assert.equal(await el('[data-select=burst]').inputValue(), '24');
      }
      if (m === 7) assert.match(await el('.turn-dock .plan-net').innerText(), /8 → 24 GPU/);
      if (!pilot && m === 8) {
        if (lang === 'ru') await click('[data-sheet-open=right]');
        assert.equal(await page.locator('.fleet-impact').count(), 1);
        await shot('risk');
        if (lang === 'ru') await click('[data-sheet-close]');
      }
      if (!pilot && m === 13) assert.equal(await page.locator('.launch-note[data-pick=agent]').count(), 1);
      if ([1, 3, 4, 7, 8, 13, 17].includes(m)) await shot('edit' + m);
      if (m === 8) {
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
    assert.equal(Math.round(end.history.at(-1).equityValue), pilot ? 13553715 : 10017441);
    await page.waitForSelector('.opportunity [data-restart]', { timeout: 65000 });
    await shot('end');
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
