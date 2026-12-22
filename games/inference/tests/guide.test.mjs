import test from 'node:test';
import assert from 'node:assert/strict';
import { setStrings, setLang, t } from '../../../shared/i18n.js';
import { num } from '../../../shared/format.js';
import { STRINGS } from '../src/strings.js';
import { step, createInitialState } from '../src/model/engine.js';
import { exportRun, readRun } from '../src/model/analysis.js';
import { topicFor, topicGroups, brief, briefing, receipt, roomPanel } from '../src/ui/guide.js';
import { journal, deskView } from '../src/ui/desk.js';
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
    assert.equal(topic, 'burst');
    const page = brief(s, null, r, topic, true);
    assert.match(page, /data-policy="burst"/);
    assert.match(brief(s,null,r,'night',true), /id="shift-work"/);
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
        assert.ok(text.includes(num(Math.abs(Math.round(value)))), seed + ' ' + night + ' ' + value);
      }
    }
  }
});

test('Lease changes the room immediately. Purchased hardware appears on delivery', () => {
  const s = initial();
  assert.match(roomPanel(step(s, { rent: 16 }, true).report, 2), /data-racks="5"/);
  let next = step(s, { buy: 32, loan: 500000 });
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
        const page = brief(s, prior, r, topic, true);
        assert.equal((page.match(/class="hall"/g) || []).length, 2);
        assert.ok(page.includes('data-current="' + topic + '"'));
        assert.ok(page.includes('setting opened attention " data-setting="' + topic + '"'));
        assert.doesNotMatch(page, /undefined|NaN|Infinity|\[object Object\]/);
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

test('План, принятые решения и архив объяснимы на обоих языках', () => {
  const s = initial(),
    plan = step(s, { input: 110, deal: 3 }, true).report;
  const { state: one } = step(s, plan.d);
  const { state: two } = step(one);
  const next = step(two, {}, true).report;
  for (const lang of ['ru', 'en']) {
    setLang(lang);
    const html = brief(s, null, plan, 'input', true);
    assert.match(html, /setting opened[^"]*planned" data-setting="input"/);
    assert.match(html, /data-undo="input"/);
    assert.match(html, /data-pick="deal"/);
    const after = brief(two, one, next, 'output', true);
    assert.match(after, /aria-valuetext="110%" data-dial="input"/);
    assert.doesNotMatch(after, /data-undo="input"/);
    assert.match(after, /data-pick="deal" disabled/);
    for (const pane of ['unit', 'scenarios', 'flow', 'pnl', 'cash', 'effect', 'history', 'value']) {
      for (const month of [0, 1, 2]) {
        const view = { pane, month, fact: !!month };
        const desk = deskView(two, one, next, 'input', view);
        assert.doesNotMatch(desk, /undefined|NaN|Infinity|\[object Object\]/);
        if (month) assert.match(desk, new RegExp('value="' + month + '" selected>M' + month));
        if (pane === 'scenarios') {
          assert.equal(desk.includes('data-try='), !month);
          assert.match(desk, /110%/);
        }
      }
    }
  }
});

test('Приоритеты зависят от рынка, все постоянные решения доступны на поздних ходах', () => {
  const questions = (code) => {
    let s = createInitialState(code);
    const topics = [];
    while (!s.done) {
      const forecast = step(s, {}, true).report;
      topics.push(topicFor(s, forecast));
      if (s.month>=5) for (const key of ['night','service','input','output','batchDeal','sales','billing','portfolio','burst'])
        assert.equal(topicFor(s,forecast,key),key);
      s = step(s).state;
    }
    return topics;
  };
  const names = questions('NIGHT');
  assert.deepEqual(names.slice(0,2),['burst','night']);
  assert.ok(new Set(names.slice(5)).size >= 3);
  assert.notDeepEqual(names, questions('замер-1'));
  assert.deepEqual(names, questions('NIGHT'));
});

test('Центр, правая колонка и мобильная строка сверяют весь план с прежними условиями', () => {
  setLang('ru');
  const prior = initial(),
    s = step(prior, { night: 15 }).state;
  const base = step(s, {}, true).report;
  for (const d of [{ night: 30 }, { night: 0 }, { night: 45, input: 110 }]) {
    const r = step(s, d, true).report;
    const page = brief(s, prior, r, 'night', true);
    assert.doesNotMatch(page,/quick-total/);
    const delta = num(Math.abs(Math.round(r.profit - base.profit)));
    for (const k of ['profit-explain', 'impact-strip']) {
      assert.ok(
        page
          .split('class="' + k + '"')[1]
          .split('</button>')[0]
          .includes(delta),
        k,
      );
    }
    const drivers = deskView(s, prior, r, 'night', { pane: 'effect' });
    assert.match(drivers, /value="plan" selected/);
    assert.ok(drivers.includes(delta));
    assert.match(drivers, /value="alt"/);
  }
});

test('История показывает ввод оборудования, запуск проекта и окончание аренды в верные месяцы', () => {
  setLang('en');
  let s = initial();
  for (let i = 1; i <= 7; i++) s = step(s, i === 1 ? { buy: 8, project: 2, night: 15 } : {}).state;
  const rows = journal(s);
  assert.equal(rows[0].edits.length, 3);
  assert.equal(rows[1].edits.length, 0);
  assert.equal(rows[2].events.filter((x) => x.includes('✓') || x.includes('Delivered')).length, 2);
  assert.ok(rows[6].events.some((x) => x.includes('Lease ended')));
  const desk = deskView(s, null, step(s, {}, true).report, 'night', { pane: 'history' });
  assert.equal((desk.match(/data-journal=/g) || []).length, 7);
});
