import test from 'node:test';
import assert from 'node:assert/strict';
import { setStrings, setLang, t } from '../../../shared/i18n.js';
import { num } from '../../../shared/format.js';
import { STRINGS } from '../src/strings.js';
import { step, createInitialState } from '../src/model/engine.js';
import { exportRun, readRun } from '../src/model/analysis.js';
import { topicFor, topicGroups, brief, briefing, receipt, roomPanel } from '../src/ui/guide.js';
import { twinHall } from '../src/ui/center.js';

setStrings(STRINGS);
const initial = () => createInitialState('NIGHT');

test('The briefing precedes decisions and the same forecast powers both windows', () => {
  for (const lang of ['ru', 'en']) {
    setLang(lang);
    const s = initial(),
      r = step(s, {}, true).report;
    const start = briefing(s, r);
    assert.ok(start.includes(t('welcomeGoal')) && start.includes(t('welcomeRole')));
    assert.match(start, /data-action="start"/);
    assert.doesNotMatch(start, /data-action="play"|data-policy/);
    const topic = topicFor(s, r);
    assert.equal(topic, 'night');
    const page = brief(s, null, r, topic, true);
    assert.match(page, /id="shift-work"/);
    assert.ok(page.includes(twinHall(r, 'guide')));
    assert.equal((page.match(/data-policy="/g) || []).length, 1);
    assert.equal(s.month, 0);
  }
});

test('Night feedback compares actual results with the same market, even for full price', () => {
  for (const seed of ['NIGHT', 'замер-5', 'SHIFT']) {
    for (const night of [0, 15, 30, 45]) {
      const s = createInitialState(seed);
      const { state, report } = step(s, { night });
      const alternative = step(s, { night: night ? 0 : 30 }).report;
      const text = receipt(state, s);
      for (const value of [report.profit, alternative.profit, Math.abs(report.profit - alternative.profit)]) {
        assert.ok(text.includes(num(value)), seed + ' ' + night + ' ' + value);
      }
    }
  }
});

test('Lease changes the room immediately. Purchased hardware appears on delivery', () => {
  const s = initial();
  assert.match(roomPanel(step(s, { rent: 16 }, true).report, 2), /data-racks="5"/);
  let next = step(s, { buy: 32 });
  for (const count of [4, 4, 6]) {
    assert.ok(twinHall(next.report, 'test').includes(`data-racks="${count}"`));
    next = step(next.state);
  }
});

test('Both languages support all available decisions for a full run, including old move logs', () => {
  let s = initial(),
    prior = null;
  while (!s.done) {
    const r = step(s, {}, true).report;
    for (const lang of ['ru', 'en']) {
      setLang(lang);
      for (const k of Object.keys(topicGroups)) {
        const topic = topicFor(s, r, k);
        assert.doesNotMatch(brief(s, prior, r, topic, true), /undefined|NaN|Infinity|\[object Object\]/);
      }
    }
    prior = s;
    s = step(s).state;
  }
  assert.equal(s.month, 36);
  const old = JSON.parse(exportRun(s));
  old.version = '1.0.0';
  assert.deepEqual(readRun(JSON.stringify(old), s.seed), s);
});
