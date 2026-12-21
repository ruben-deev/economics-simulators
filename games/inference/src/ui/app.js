import { t, getLang, setLang, setStrings, detectLang, tx } from '../../../../shared/i18n.js';
import { num, pct } from '../../../../shared/format.js';
import { syncPolicy } from '../../../../shared/controls.js';
import { resultString, loadRecords, addRecord } from '../../../../shared/records.js';
import {
  safeGameCode,
  urlGameCode,
  weeklySeedToPlay,
  challengeCode,
  markWeeklyPlayed,
} from '../../../../shared/challenge.js';
import { lbMount, lbEndpoint } from '../../../../shared/leaderboard.js';
import { watchTables } from '../../../../shared/tables.js';
import { drawLineChart, legendHtml } from '../../../../shared/charts.js';
import { drawShareCard, shareCardImage } from '../../../../shared/sharecard.js';
import { mountScrollTop, relabelScrollTop } from '../../../../shared/scrolltop.js';
import { STRINGS } from '../strings.js';
import { VERSION, START, OPTIONS, decisionsFor, totalOf, ratio } from '../model/config.js';
import { createInitialState, step, finalScore } from '../model/engine.js';
import { budget, compareMonth, exportRun, financeCsv, readRun, replay, debrief } from '../model/analysis.js';
import {
  forwardPanel,
  say,
  usd,
  signed,
  note,
  title,
  stat,
  lineItem,
  gridTable,
  tabs,
  groupKeys,
  levers,
  valueName,
  reportPanel,
  directors,
} from './render.js';

import { deskView, journal, chartLabels, chartValue, journalLegend } from './desk.js';
import { twinHall } from './center.js';
import { brief, briefing, roomPanel, receipt, topicMenu, topicFor, topicGroups } from './guide.js';
const JUMP_PANELS = { infra: 'group', units: 'tab', market: 'tab' };
const SAVE = 'inference-v3',
  TOP = 'inference-top-v3',
  TAG = 'INFERENCE·3';
const byId = (id) => document.getElementById(id);
const button = (key, label = t(key), css = '') =>
  `<button class="btn ${css}" data-action="${key}">${label}</button>`;
const langName = () => (getLang() === 'ru' ? 'English' : 'Русский');
const newSeed = () => Math.random().toString(36).slice(2, 10).toUpperCase();
const lastOf = (s) => s.history[s.month - 1];
const score = (s) => finalScore(s).equityValue;
let view = {};
let game,
  plan,
  other,
  modal = '',
  tab = 'load',
  decisionGroup = 'tariffs',
  actual = false,
  guided = false,
  topic = null,
  intro = false,
  hall = 2,
  draftPlant,
  submitted = false;
let impacts = null,
  card,
  prior,
  stored = true;
const gameLine = () =>
  resultString({ tag: TAG, version: VERSION, seed: game.seed, score: score(game), turns: game.month });
// Pin the tested 3.0 market and rules. Cached branch assets may belong to a prior version.
const previewBase =
  'https://raw.githack.com/ruben-deev/economics-simulators/cdff7dce229b/games/inference/index.html';
const isSite = () => location.hostname === 'ruben-deev.github.io';
const gameUrl = () =>
  (isSite() || location.hostname === 'raw.githack.com' ? location.origin + location.pathname : previewBase) +
  '?lang=' +
  getLang() +
  '&code=' +
  encodeURIComponent(game.seed);

function saveRun() {
  try {
    localStorage.setItem(
      SAVE,
      JSON.stringify({ log: exportRun(game), submitted, plan, guided, topic, intro }),
    );
    stored = true;
  } catch {
    stored = false;
  }
}
function begin(seed) {
  other = game.done && game.seed === seed ? game : null;
  game = createInitialState(seed || newSeed());
  if (urlGameCode()) {
    const url = new URL(location.href);
    url.searchParams.set('code', game.seed);
    try {
      window.history.replaceState(null, '', url);
    } catch {
      /* file */
    }
  }
  plan = decisionsFor(game);
  impacts = prior = null;
  actual = submitted = false;
  showWelcome();
  tab = 'load';
  decisionGroup = 'tariffs';
  modal = '';
  saveRun();
  render();
  window.scrollTo(0, 0);
}
function showWelcome() {
  view = {};
  guided = intro = true;
  topic = 'night';
}
function headerHtml(r) {
  const values = [
    [t('month'), (actual ? r.month : game.month + 1) + ' / 36'],
    [t('cash'), usd(actual ? r.cash : game.cash)],
    [t('equityValue'), usd(actual ? r.equityValue : score(game))],
  ];
  if (game.month)
    values.push([
      t('profit') + ' M' + (actual ? r.month : game.month),
      signed(actual ? r.profit : lastOf(game).profit),
    ]);
  return `<div class="brand"><div class="chip"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
    <div><div class="brand-title">INFERENCE</div><div class="brand-sub">AI Infrastructure Economics</div></div></div>
    <div id="kpis" class="kpis">${values.map(([k, v]) => `<div class="kpi"><div class="k-label">${k}</div><div class="k-value">${v}</div></div>`).join('')}</div>
    <div class="topbar-actions">${game.done ? '' : button('guide', say('По одному решению', 'One question at a time'))}${button('menu', say('Партия', 'Game'))}${button('lang', getLang() === 'ru' ? 'EN' : 'RU')}
    ${game.done ? button('newGame', t('newGame'), 'primary') : button('play', t('play') + ' →', 'primary')}</div>`;
}
function summary(r, baseline) {
  const change = baseline ? r.profit - baseline.profit : 0;
  return `<section class="summary panel"><div class="between"><b>${t(actual ? 'actual' : 'next')} · M${r.month}</b>
    ${game.month && !game.done ? button('toggle', actual ? t('next') + ' M' + (game.month + 1) : t('actual') + ' M' + game.month, 'small') : ''}</div>
    <div class="inf-stats">${stat(t('revenue'), usd(r.revenue))}${stat(t('profit'), signed(r.profit))}${stat('FCF', signed(r.fcf))}${stat(say('Остаток денег', 'Closing cash'), usd(r.cash))}</div>
    ${baseline && Math.round(change) ? lineItem(say('Прибыль против прежнего плана', 'Profit vs unchanged plan'), signed(change)) : ''}
    ${r.cash < 0 ? `<div class="danger">${say('Кассовый разрыв. При отрицательном остатке бизнес продаётся за долги.', 'Cash shortfall. A negative closing balance forces a sale.')}</div>` : ''}</section>`;
}

function trends(s) {
  const alt = other;
  const labels = chartLabels();
  const key = view.metric || 'equityValue';
  return `<section class="panel">${title(t('chart') + ' · ' + s.seed)}
    <div class="row">${button('download')}${button('csv', 'CSV')}<label class="btn">${t('importLog')}<input type="file" id="import-log" accept=".json" hidden></label></div>
    ${note(say('Загрузи JSON ходов с тем же кодом. Счёт пересчитается локально.', 'Choose a move log with the same code. Scores are recomputed locally.'))}
    ${alt ? lineItem(say('Вторая партия', 'Other run'), usd(score(alt))) : ''}
    ${alt?.sourceVersion && alt.sourceVersion !== VERSION ? note(say(`Ходы из v${alt.sourceVersion} пересчитаны по правилам v${VERSION}.`, `Moves from v${alt.sourceVersion} replayed under v${VERSION} rules.`)) : ''}
    <select data-metric aria-label="${t('chart')}">${Object.entries(labels)
      .map(([k, label]) => `<option value="${k}" ${k === key ? 'selected' : ''}>${label}</option>`)
      .join('')}</select>
    <div class="legend" id="legend0"></div><canvas class="trend" id="trend0"></canvas>${journalLegend()}
    <div class="chart-probe"></div>
    ${gridTable(
      [t('month'), t('decision'), 'GPU', t('profit'), ...(alt ? [say('Вторая партия', 'Other run')] : [])],
      s.history.map((x, i) => {
        const route = (y) =>
          valueName('portfolio', y.d.portfolio) +
          ' · ' +
          valueName('night', y.d.night) +
          ' · ' +
          valueName('billing', y.d.billing) +
          '<br>' +
          t('input') +
          ' ' +
          y.d.input +
          '% · ' +
          t('output') +
          ' ' +
          y.d.output +
          '%' +
          '<br>' +
          t('burst') +
          ' ' +
          y.d.burst +
          ' · ' +
          t('service') +
          ' ' +
          valueName('service', y.d.service) +
          '<br>' +
          valueName('sales', y.d.sales) +
          ' · Batch ' +
          y.d.batchDeal +
          '%' +
          ['buy', 'rent', 'loan']
            .filter((k) => y.d[k])
            .map((k) => '<br>' + t(k) + ' ' + valueName(k, y.d[k]))
            .join('') +
          (y.d.project ? '<br>' + valueName('project', y.d.project) : '') +
          (y.d.deal ? '<br>' + t('deal') + ' ' + valueName('deal', y.d.deal) : '');
        const b = alt && alt.history[i];
        return [
          `<button class="quiet" data-journal="${x.month}">M${x.month} ↗</button>`,
          route(x),
          x.owned + ' + ' + x.rented,
          signed(x.profit),
          ...(alt ? [b ? route(b) + '<br>' + (b.owned + b.rented) + ' GPU · ' + signed(b.profit) : '—'] : []),
        ];
      }),
    )}</section>`;
}
function paintTrends() {
  const diary = byId('diary-chart');
  if (!diary && !byId('trend0')) return;
  const rows = journal(game);
  const markers = rows.flatMap(({ edits }, i) => (edits.length ? [i] : []));
  const rounds = rows.flatMap(({ events }, i) => (events.length ? [i] : []));
  const options = (key) => ({ markers, rounds, zeroLine: true, format: (x) => chartValue(key, x) });
  if (diary) {
    const key = view.metric || 'equityValue';
    drawLineChart(
      diary,
      [{ label: chartLabels()[key], data: game.history.map((r) => r[key]) }],
      options(key),
    );
  }
  const canvas = diary || byId('trend0');
  const key = view.metric || 'equityValue';
  const runs = diary ? [game] : [game, other].filter(Boolean);
  if (!diary) {
    const series = runs.map((s, j) => ({
      label: j ? say('Сравнение', 'Other run') : say('Вы', 'You'),
      data: s.history.map((r) => r[key]),
    }));
    byId('legend0').innerHTML = legendHtml(series);
    drawLineChart(canvas, series, options(key));
  }
  // Shared chart plot insets: 52 px for Y labels, 10 px at right.
  const length = Math.max(...runs.map((s) => s.month));
  const probe = canvas.parentElement.querySelector('.chart-probe');
  const inspect = (index) => {
    if (!probe) return;
    const values = runs.map((s) => (s.history[index] ? chartValue(key, s.history[index][key]) : '—'));
    const info = rows[index];
    const moves = info
      ? [...info.edits.map((x) => t(x.key) + ' ' + valueName(x.key, x.after)), ...info.events]
      : [];
    probe.innerHTML = `<button class="journal-row" ${info ? `data-journal="${index + 1}"` : 'disabled'}><b>M${index + 1}</b><span>${moves.join(' · ') || say('Без изменений', 'Unchanged')}</span><b>${values.join(' / ')}${info ? ' ↗' : ''}</b></button>`;
  };
  const at = (e) =>
    Math.min(
      length - 1,
      Math.max(0, Math.round(((e.offsetX - 52) / Math.max(1, canvas.clientWidth - 62)) * (length - 1))),
    );
  inspect(game.month - 1);
  canvas.onpointermove = (e) => {
    if (e.pointerType === 'mouse') inspect(at(e));
  };
  canvas.onclick = (e) => {
    const i = at(e);
    inspect(i);
    if (diary) document.querySelector(`[data-journal="${i + 1}"]`)?.click();
  };
}

function resultView() {
  const h = game.history;
  if (!impacts) impacts = debrief(game);
  const best = impacts.filter((x) => x.delta > 1)[0],
    worst = impacts
      .slice()
      .reverse()
      .find((x) => x.delta < -1);
  const largest = h.reduce((a, b) => (a.loss > b.loss ? a : b));
  const selected = [best, worst].filter(Boolean);
  const passive = replay(
    game.seed,
    h.map(() => ({})),
  );
  const low = h.reduce((a, b) => (a.cash < b.cash ? a : b));
  const clean =
    selected.length || game.cash < 0
      ? null
      : replay(
          game.seed,
          h.map((x) => ({ ...x.d, night: 15 })),
        );
  return `<section class="panel final"><div class="between"><div>${title(game.cash < 0 ? say('Продажа за долги', 'Distressed sale') : t('equityValue'))}
    <strong class="big">${usd(score(game))}</strong></div>${button('replay')}</div>
    ${lineItem(say('Изменение к старту', 'Change since start'), signed(score(game) - START))}
    ${lineItem(say('Без вмешательства', 'Passive run') + ' · M' + passive.month + (passive.cash < 0 ? say(' · продажа', ' · forced sale') : ''), usd(score(passive)))}
    ${lineItem(say('Минимум на счёте', 'Lowest cash') + ' · M' + low.month, usd(low.cash))}
    ${lineItem(say('Суммарный FCF', 'Total FCF'), signed(totalOf(h, (x) => x.fcf)))}
    ${lineItem(say('Месяцев с прибылью', 'Profitable months'), h.filter((x) => x.profit > 0).length + ' / ' + h.length)}
    ${lineItem(say('Пик потерь от дефицита', 'Largest capacity loss') + ' · M' + largest.month, usd(largest.loss))}
    ${
      selected.length
        ? title(say('Что изменило итог', 'Decisions that moved the result')) +
          selected
            .map(
              (x) =>
                lineItem(
                  'M' +
                    x.month +
                    ' · ' +
                    t(x.key) +
                    ' · ' +
                    valueName(x.key, x.before) +
                    ' → ' +
                    valueName(x.key, x.after),
                  signed(x.delta),
                ) +
                note(
                  say(
                    `В М${x.month} прибыль изменилась на ${signed(x.profit)}, деньги на счёте на ${signed(x.cash)}.`,
                    `In M${x.month} profit changed by ${signed(x.profit)} and cash by ${signed(x.cash)}.`,
                  ) +
                    (x.sold
                      ? say(
                          ` Без этого решения пришлось бы продать бизнес в М${x.months}.`,
                          ` Without it the company would sell in M${x.months}.`,
                        )
                      : ''),
                ),
            )
            .join('') +
          note(
            say(
              'Итог минус повтор партии без этого решения. Остальные ходы те же. Политику отменяем до её следующей смены. Эффекты не складываются.',
              'Your result minus a replay without that move. Other moves stay fixed. A policy is undone until its next change. Effects overlap.',
            ),
          )
        : clean
          ? lineItem(
              say('Если бы скидка была 15% всю партию', 'With 15% off all nights'),
              signed(score(clean) - score(game)),
            )
          : ''
    }
    <div id="poster"></div><div class="row">${button('share', t('share'), 'primary')}${button('download')}${button('csv', 'CSV')}${button('records')}</div>
    <div class="row"><input id="result-url" readonly aria-label="URL" value="${gameUrl().replace(/&/g, '&amp;')}">${button('challengeLink', say('Скопировать ссылку на игру', 'Copy challenge link'))}</div>
    <div class="row"><input aria-label="Result" id="result-line" readonly value="${gameLine()}">${button('copy')}</div>
    ${note(say('Проверь чужую стратегию во вкладке «Сравнить».', 'Open Compare to test a rival strategy.'))}
    <div id="lb"></div></section>`;
}
function paintCard() {
  if (!byId('poster')) return;
  const h = game.history;
  const winner = (k) =>
    OPTIONS[k].map((v) => ({ v, n: h.filter((x) => x.d[k] === v).length })).sort((a, b) => b.n - a.n)[0].v;
  const change = impacts.slice().sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))[0];
  const tip = change ? change.month - 1 : null;
  const share = ratio(
    totalOf(h, (x) => x.owned),
    totalOf(h, (x) => x.owned + x.rented),
  );
  card = drawShareCard(
    {
      emoji: '',
      name: 'INFERENCE',
      sub: 'AI Infrastructure Economics Simulator',
      verdict: game.cash < 0 ? say('Продажа', 'Exit') : h.length + say(' месяцев', ' months'),
      hook1:
        (winner('portfolio') === 3
          ? say('Lite и Pro', 'Lite & Pro')
          : valueName('portfolio', winner('portfolio'))) +
        ' · ' +
        (winner('billing') ? say('за успех', 'per success') : say('за токены', 'by token')) +
        ' · ' +
        pct(share, 0) +
        say(' своих GPU', ' owned GPUs'),
      hook2: change
        ? 'M' +
          change.month +
          ' · ' +
          t(change.key) +
          ' ' +
          valueName(change.key, change.after) +
          ' · ' +
          (change.delta > 0 ? '+' : '') +
          usd(change.delta)
        : 'FCF ' + usd(totalOf(h, (x) => x.fcf)),
      outcomeLabel: t('equityValue'),
      endLabel: usd(score(game)),
      series: h.map((x) => x.equityValue),
      profits: h.map((x) => x.profit),
      pickTurn: tip,
      marks:
        change && tip < h.length - 4
          ? [{ turn: tip, color: '#60a5fa', text: 'M' + change.month + ' · ' + t(change.key) }]
          : [],
      legend: [
        say('Прибыль', 'Profit'),
        say('Ноль', 'Flat'),
        say('Убыток', 'Loss'),
        say('Ключевой ход', 'Key move'),
      ],
      button: say('Сыграть на том же рынке', 'Play the same market'),
      urlBold: '',
      urlNote: '',
    },
    window.innerWidth < 650,
  );
  const ctx = card.getContext('2d');
  const portrait = card.height > card.width;
  const x = portrait ? 540 : 456,
    w = portrait ? 970 : 690;
  const address = (
    isSite() || location.hostname === 'raw.githack.com' ? location.origin + location.pathname : previewBase
  ).replace(/^https:\/\//, '');
  ctx.save();
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  const size = portrait ? 17 : 12;
  for (let i = 0; i < 9; i++) {
    ctx.fillStyle = ['#65e8c1', '#6b9ff6', '#8995ff'][((i % 3) + Math.floor(i / 3)) % 3];
    ctx.fillRect(54 + (i % 3) * size, (portrait ? 42 : 36) + Math.floor(i / 3) * size, size - 3, size - 3);
  }
  ctx.textAlign = portrait ? 'center' : 'left';
  ctx.font = '700 ' + (portrait ? 27 : 18) + 'px system-ui,sans-serif';
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText(t('code') + ' · ' + game.seed, x, portrait ? 1297 : 556, w);
  ctx.font = (portrait ? 22 : 14) + 'px system-ui,sans-serif';
  ctx.fillStyle = '#afc3df';
  ctx.fillText(address, x, portrait ? 1332 : 582, w);
  ctx.restore();
  byId('poster').appendChild(card);
  lbMount({
    root: byId('lb'),
    t,
    money: (n) => usd(n),
    game: TAG,
    line: gameLine(),
    myScore: score(game),
    submitted,
    seed: game.seed,
    onSubmitted: () => {
      submitted = true;
      saveRun();
    },
  });
}

function render() {
  const prediction = game.done ? lastOf(game) : step(game, plan, true).report;
  const simple = guided && !game.done;
  document.body.classList.toggle('sheet-open', simple && !!view.sheet);
  byId('header').hidden = byId('footer').hidden = simple;
  byId('game').classList.toggle('guided', simple);
  byId('game').classList.toggle('finished', game.done);
  if (simple) {
    topic = topicFor(game, prediction, topic);
    byId('header').innerHTML = byId('footer').innerHTML = '';
    const slots = ['.left-column', '.right-column'];
    const offsets = slots.map((k) => document.querySelector(k)?.scrollTop || 0);
    const stressOpen = document.querySelector('.stress')?.open;
    const expenseOpen = document.querySelector('.expenses')?.open;
    byId('game').innerHTML = intro
      ? briefing(game, prediction)
      : brief(game, prior, prediction, topic, stored, view);
    slots.forEach((k, i) => {
      const a = document.querySelector(k);
      if (a) a.scrollTop = offsets[i];
    });
    if (stressOpen && document.querySelector('.stress')) document.querySelector('.stress').open = true;
    if (expenseOpen && document.querySelector('.expenses')) document.querySelector('.expenses').open = true;
    renderModal();
    paintTrends();
    return;
  }
  const selected = actual ? Math.min(view.month || game.month, game.month) : prediction.month;
  const r = actual ? game.history[selected - 1] : prediction;
  const base = actual ? null : step(game, {}, true).report;
  const before = actual
    ? selected === game.month
      ? prior
      : replay(
          game.seed,
          game.history.slice(0, selected - 1).map((x) => x.d),
        )
    : game;
  const cf = compareMonth(before, r, !actual);
  byId('header').innerHTML = headerHtml(r);
  const reportTabs = [
    ...(game.done ? ['result', 'archive'] : []),
    'load',
    'units',
    'pnl',
    'bridge',
    'market',
    ...(game.month ? ['compare'] : []),
  ];
  const last = lastOf(game);
  const surprise = last && !actual && step(prior, last.d, true).report;
  const recap = surprise
    ? lineItem(
        'M' + game.month + ' · ' + say('прибыль сверх прогноза', 'profit vs forecast'),
        signed(last.profit - surprise.profit),
      )
    : '';
  const left = game.done
    ? ''
    : `<aside id="decisions" class="panel"><div class="between">${title(t('decision') + ' · M' + prediction.month)}${button('reset', t('reset'), 'small ghost')}</div>
    ${tabs(groupKeys, decisionGroup, 'group')}${levers(decisionGroup, game, prediction)}<div class="phone">${button('toReport', t('next') + ' ↓')}</div></aside>`;
  const detail =
    tab === 'result'
      ? resultView()
      : tab === 'archive'
        ? deskView(game, prior, last, 'night', { ...view, fact: true })
        : tab === 'compare'
          ? trends(game)
          : reportPanel(tab, r, game.history[r.month - 2], cf);
  byId('game').innerHTML =
    `<div id="reports">${last && !actual ? receipt(game, prior) : ''}${['result', 'archive'].includes(tab) ? '' : summary(r, base)}
    ${tabs(reportTabs, tab, 'tab')}${!actual && tab === 'load' ? twinHall(r, 'full') : ''}${detail}</div>${left}<div id="insights">${recap ? '<section class="panel">' + recap + '</section>' : ''}${directors(before, r)}
    ${!actual ? forwardPanel(budget(game, plan), budget(game, {})) : ''}
    <section class="panel">${title(say('Экономика GPU·ч', 'Per GPU-hour'))}
    ${lineItem(t('revenue'), usd(r.revenueHour, 2))}${lineItem(t('cm'), usd(r.cmHour, 2))}
    ${lineItem(say('Облако · G1 экв.', 'Cloud · G1 equiv.'), usd(r.market.spot / r.market.speed, 2))}
    ${lineItem(say('Аренда · G1 экв.', 'Lease · G1 equiv.'), usd(r.market.rent / r.market.speed, 2))}
    ${note(say('Аренду платишь круглосуточно, даже если машины стоят.', 'Leases are paid around the clock, even when idle.'))}</section></div>`;
  for (const node of document.querySelectorAll('[data-policy]')) {
    const key = node.dataset.policy;
    syncPolicy(document, { key, policy: OPTIONS[key].map((v) => ({ v, note: '' })) }, plan[key], tx);
    node
      .querySelectorAll('button')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.classList.contains('active'))));
  }
  byId('footer').innerHTML =
    (stored
      ? ''
      : note(say('Хранилище недоступно. Не закрывай вкладку.', 'Storage unavailable. Keep this tab open.'))) +
    `<div class="row">INFERENCE v${VERSION} · ${t('code')} ${game.seed} ${button('rules', t('welcomeMore'), 'small')} ${button('records', t('records'), 'small')}</div>${note(t('helpAuthor'))}`;
  paintCard();
  paintTrends();
  renderModal();
}

function renderModal() {
  const box = byId('overlay');
  box.hidden = !modal;
  for (const id of ['game', 'header', 'footer']) byId(id).inert = !!modal;
  if (!modal) {
    box.innerHTML = '';
    return;
  }
  let body = '';
  if (modal === 'room') {
    body = roomPanel(step(game, draftPlant, true).report, hall);
  } else if (modal === 'topics') {
    body =
      title(say('Что изменить в этом месяце?', 'What would you like to change this month?')) +
      topicMenu(game, step(game, plan, true).report);
  } else if (modal === 'menu') {
    body =
      title(t('code') + ' · ' + game.seed) +
      note(
        say(
          'Одинаковый код даёт те же внешние условия. Конкуренты реагируют на твои ходы.',
          'Same code, same outside market. Rivals react to your decisions.',
        ),
      ) +
      `<div class="row"><input id="seed" maxlength="64" aria-label="${t('code')}" placeholder="${t('code')}" value="${game.month ? '' : game.seed}">${button('newGame', t('newGame'), 'primary')}</div>
      <div class="row">${button('weekly', say('Неделя', 'Weekly') + ' · ' + challengeCode())}${button('replay')}</div>
      <div class="row"><input id="invite" readonly aria-label="URL" value="${gameUrl().replace(/&/g, '&amp;').replace(/"/g, '&quot;')}">${button('invite', say('Копировать ссылку', 'Copy link'))}</div>
      <div class="row">${button('records')}${button('rules', t('welcomeMore'))}${button('lang', langName())}
      ${window.__homeUrl ? `<a class="btn" href="../../index.html">${say('Все игры', 'All games')}</a>` : ''}</div>`;
  } else if (modal === 'records') {
    const rows = loadRecords(TOP);
    body =
      title(t('records')) +
      (rows.length
        ? gridTable(
            [t('code'), t('month'), t('equityValue')],
            rows.map((x) => [safeGameCode(x.seed), num(Number(x.turns)), usd(Number(x.score))]),
          )
        : note(say('Заверши первую партию.', 'Finish a run to set a record.'))) +
      '<div id="top"></div>';
  } else {
    body =
      title(t('welcomeMore')) +
      [
        t('welcomeRole') + ' ' + t('welcomeGoal'),
        say(
          'Один ход — один месяц. Измените любое число настроек в «Решениях». Синий показывает открытый вопрос, жёлтый ромб указывает на риск или возможность, зелёный выделяет правки.',
          'One turn per month. Change as many settings as you like in Decisions. Blue marks the open question, amber flags something to review, green marks edits.',
        ),
        say(
          'Прогноз не учитывает случайных колебаний спроса. После хода вы увидите, как решение повлияло на прибыль в реальных условиях месяца.',
          'Forecasts omit demand surprises. Edit freely before closing each month. Switch to Actual to inspect the last turn.',
        ),
        say(
          'Цены и настройки сохраняются. Заказы и заявки подаются один раз. Аренда действует год, контракт полгода, кредит до погашения. Поддержка проекта оплачивается после запуска.',
          'Prices and settings persist. Orders are placed once. Leases last a year, contracts six months, loans until repayment. Ongoing project costs start at launch.',
        ),
        say(
          'Корпорации платят через два месяца, агенты через один. При отрицательной кассе — срочная продажа за 28% стоимости операций с учётом чистого долга.',
          'Enterprise pays in two months, agents in one. Negative cash forces a sale at 28% of enterprise value adjusted for net debt.',
        ),
        say(
          'В зачёт идёт стоимость собственного капитала. Вкладка «Факторы» пересчитывает каждый новый выбор в тех же условиях.',
          'Equity value is your score. Drivers reruns each new decision under the same conditions.',
        ),
      ]
        .map(note)
        .join('') +
      note(t('helpAuthor')) +
      (window.__homeUrl
        ? `<a href="../../docs/inference/${getLang() === 'en' ? 'en/' : ''}economics.html" target="_blank" rel="noopener">${say('Формулы и источники', 'Formulas and sources')} ↗</a>`
        : '');
  }
  box.innerHTML = `<section class="panel dialog" role="dialog" aria-modal="true" aria-label="INFERENCE"><div class="between"><b>INFERENCE</b>${button('close', t('close') + ' ×', 'small')}</div>${body}</section>`;
  if (modal === 'records' && lbEndpoint())
    lbMount({ root: byId('top'), game: TAG, t, money: (n) => usd(n), viewOnly: true, seed: game.seed });
  box.querySelector('button').focus();
}

function advance() {
  if (game.done) return;
  prior = game;
  game = step(game, plan).state;
  if (game.month === 1) markWeeklyPlayed(TAG, game.seed);
  plan = decisionsFor(game);
  topic = null;
  view = { unit: view.unit, segment: view.segment, pane: view.pane, metric: view.metric };
  actual = game.done;
  tab = game.done ? 'result' : 'load';
  if (game.done) addRecord(TOP, { seed: game.seed, score: score(game), turns: game.month, line: gameLine() });
  saveRun();
  render();
  window.scrollTo(0, 0);
}
function revise(key, v) {
  if (game.done) return;
  view.fact = false;
  view.comparison = null;
  plan[key] = v;
  actual = false;
  if (tab === 'compare') tab = 'load';
  saveRun();
  render();
}
function jumpTo(id) {
  (id === 'reports' ? document.querySelector('#reports>.inf-tabs') : byId(id))?.scrollIntoView({
    block: 'start',
  });
}

async function onClick(e) {
  if (e.target === byId('overlay')) {
    modal = '';
    renderModal();
    return;
  }
  const b = e.target.closest('button');
  if (!b) return;
  const x = b.dataset;
  if (x.journal) {
    if (game.done) tab = 'archive';
    else guided = true;
    view = {
      ...view,
      fact: true,
      month: Number(x.journal),
      pane:
        { equityValue: 'value', cash: 'cash', tasks: 'flow', loss: 'flow', cmHour: 'unit', cloudCost: 'pnl' }[
          view.metric || 'equityValue'
        ] || 'effect',
      comparison: 'prev',
      sheet: 'right',
    };
    actual = game.done;
    render();
    const right = document.querySelector('.right-column');
    if (right) {
      right.scrollTop = 0;
      window.scrollTo(0, 0);
    } else jumpTo('reports');
    return;
  }
  if (x.review !== undefined) x.drill = 'scenarios';
  if (x.fleet) x.pick = x.fleet;
  if (x.sheetOpen || x.sheetClose !== undefined) {
    view.sheet = x.sheetOpen || '';
    const workspace = document.querySelector('.workspace');
    workspace.dataset.sheet = view.sheet;
    document.body.classList.toggle('sheet-open', !!view.sheet);
    paintTrends();
    return;
  }
  if (x.try && !game.done) {
    topic = x.try;
    view.optionKey = null;
    revise(topic, Number(x.option));
    return;
  }
  if (x.pane || x.period || x.month || x.drill || x.drivers || x.factLedger !== undefined) {
    if (x.pane) view.pane = x.pane;
    if (x.month) {
      view.optionKey = null;
      view.month = Number(x.month);
      view.comparison = null;
    }
    if (x.drill) {
      view.optionKey = null;
      view.pane = x.drill;
      view.sheet = 'right';
      view.month = null;
      view.fact = x.drill === 'value' && !!game.month;
      view.comparison = null;
    }
    if (x.period) {
      view.optionKey = null;
      view.month = null;
      view.fact = x.period === 'fact';
      view.comparison = null;
    }
    if (x.drivers || x.factLedger !== undefined) {
      guided = true;
      view.month = null;
      view.pane = 'effect';
      view.fact = x.factLedger !== undefined;
      view.comparison = x.drivers;
      view.sheet = 'right';
    }
    render();
    const right = document.querySelector('.right-column');
    if (right) right.scrollTop = 0;
    return;
  }
  if (x.client !== undefined) {
    view.segment = Number(x.client);
    topic = 'portfolio';
    render();
    return;
  }
  if (x.undo) {
    const k = x.undo;
    topic = k;
    revise(k, game.policy[k] ?? 0);
    return;
  }
  if (x.pick) {
    topic = x.pick;
    view.optionKey = null;
    view.sheet = '';
    view.fact = false;
    view.comparison = null;
    saveRun();
    render();
    window.scrollTo(0, 0);
    return;
  }
  if (x.hall !== undefined && !game.done) {
    if (modal !== 'room') draftPlant = { ...plan };
    hall = Number(x.hall);
    modal = 'room';
    renderModal();
    return;
  }
  if (x.topic && !game.done && Object.prototype.hasOwnProperty.call(topicGroups, x.topic)) {
    view.sheet = '';
    view.fact = false;
    view.comparison = null;
    view.optionKey = null;
    topic = x.topic;
    modal = '';
    saveRun();
    render();
    window.scrollTo(0, 0);
    return;
  }
  if (x.policyValue !== undefined) {
    const key = b.parentNode.dataset.policy;
    revise(key, Number(x.policyValue));
    document.querySelector(`[data-policy="${key}"] [aria-pressed=true]`)?.focus({ preventScroll: true });
    return;
  }
  if (x.project !== undefined) {
    revise('project', Number(x.project));
    return;
  }
  if (x.jump) {
    if (JUMP_PANELS[x.jump] === 'group' && !game.done) {
      decisionGroup = x.jump;
      actual = false;
      render();
      jumpTo('decisions');
    } else {
      tab = x.jump === 'infra' ? 'load' : x.jump;
      render();
      jumpTo('reports');
    }
    return;
  }
  if (x.tab) {
    tab = x.tab;
    if (tab === 'result') view.month = null;
    render();
    if (tab === 'compare') jumpTo('reports');
    return;
  }
  if (x.group) {
    decisionGroup = x.group;
    actual = false;
    render();
    return;
  }
  const action = x.action;
  if (!action) return;
  if (['rules', 'records', 'menu', 'topics', 'close'].includes(action)) {
    modal = action === 'close' ? '' : action;
    renderModal();
    return;
  }
  if (action === 'start') {
    intro = false;
    saveRun();
    render();
    window.scrollTo(0, 0);
  }
  if (action === 'applyRoom' && modal === 'room') {
    view.fact = false;
    view.comparison = null;
    plan = draftPlant;
    modal = '';
    actual = false;
    saveRun();
    render();
    return;
  }
  if (action === 'lang') {
    setLang(getLang() === 'ru' ? 'en' : 'ru');
    relabelScrollTop();
    render();
  }
  if (action === 'toReport') {
    actual = false;
    tab = 'load';
    render();
    jumpTo('reports');
  }
  if (['full', 'guide', 'inspect'].includes(action) && !game.done) {
    view.sheet = '';
    guided = action === 'guide';
    decisionGroup = topicGroups[topic] || 'tariffs';
    if (action === 'inspect') view.month = null;
    actual = action === 'inspect' || (action === 'full' && view.fact && !!game.month);
    tab =
      action === 'inspect'
        ? 'bridge'
        : {
            unit: 'units',
            pnl: 'pnl',
            effect: 'bridge',
            cash: 'pnl',
            value: 'pnl',
            flow: 'load',
            history: game.month ? 'compare' : 'load',
          }[view.pane] || 'load';
    saveRun();
    render();
    if (actual) jumpTo('reports');
    else window.scrollTo(0, 0);
  }
  if (action === 'toggle') {
    actual = !actual;
    view.month = null;
    view.fact = actual;
    render();
  }
  if (action === 'reset') {
    view.fact = false;
    view.comparison = null;
    plan = decisionsFor(game);
    actual = false;
    saveRun();
    render();
  }
  if (action === 'play') advance();
  if (['newGame', 'replay', 'weekly'].includes(action)) {
    if (
      !game.done &&
      game.month &&
      !confirm(say('Начать заново и заменить текущую партию?', 'Start over and replace this run?'))
    )
      return;
    begin(
      action === 'weekly'
        ? challengeCode()
        : action === 'replay'
          ? game.seed
          : safeGameCode(byId('seed')?.value),
    );
  }
  if (action === 'download' || action === 'csv') {
    const csv = action === 'csv';
    const a = document.createElement('a');
    a.href = URL.createObjectURL(
      new Blob([csv ? financeCsv(game) : exportRun(game)], { type: csv ? 'text/csv' : 'application/json' }),
    );
    a.download = 'inference-' + game.seed + (csv ? '.csv' : '.json');
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  if (action === 'share') await shareCardImage(card, 'inference-' + game.seed + '.png', gameUrl());
  if (action === 'copy' || action === 'invite' || action === 'challengeLink') {
    const field = byId(
      action === 'copy' ? 'result-line' : action === 'challengeLink' ? 'result-url' : 'invite',
    );
    field.select();
    try {
      await navigator.clipboard.writeText(field.value);
      b.textContent = '✓';
    } catch {
      if (document.execCommand('copy')) b.textContent = '✓';
    }
  }
}

export function init() {
  setStrings(STRINGS);
  setLang(detectLang());
  const seed = urlGameCode();
  let saved = null;
  try {
    const data = JSON.parse(localStorage.getItem(SAVE));
    if (data) {
      saved = readRun(data.log, seed);
      submitted = !!data.submitted;
      guided = data.guided !== false;
      topic = data.topic || null;
      intro = !saved.month && (data.intro ?? data.guided === undefined);
      plan = decisionsFor(saved, data.plan || {});
    }
  } catch {
    saved = null;
  }
  game = saved || createInitialState(seed || weeklySeedToPlay(TAG) || newSeed());
  if (!saved) plan = decisionsFor(game);
  if (!saved) showWelcome();
  if (game.month)
    prior = replay(
      game.seed,
      game.history.slice(0, -1).map((x) => x.d),
    );
  if (game.done) {
    tab = 'result';
    actual = true;
  }
  watchTables();
  mountScrollTop();
  render();
  document.addEventListener('click', onClick);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!modal && view.sheet) {
        view.sheet = '';
        render();
        return;
      }
      modal = '';
      renderModal();
    }
  });
  enableLoadDrag();
  document.addEventListener('change', async (e) => {
    const f = e.target;
    if (f.matches('[data-metric]')) {
      view.metric = f.value;
      render();
      document.querySelector('[data-metric]')?.focus({ preventScroll: true });
      return;
    }
    if (f.matches('[data-options]')) {
      if (!view.fact && !game.done) {
        topic = f.value;
        view.optionKey = null;
        saveRun();
      } else view.optionKey = f.value;
      render();
      document.querySelector('[data-options]')?.focus({ preventScroll: true });
      return;
    }
    if (f.matches('[data-history]')) {
      view.month = Number(f.value);
      view.comparison = null;
      render();
      document.querySelector('[data-history]')?.focus({ preventScroll: true });
      return;
    }
    if (f.matches('[data-sample],[data-desk-unit],[data-comparison]')) {
      const attr = f.matches('[data-sample]')
        ? 'sample'
        : f.matches('[data-desk-unit]')
          ? 'desk-unit'
          : 'comparison';
      if (attr === 'sample') view.segment = Number(f.value);
      if (attr === 'desk-unit') view.unit = f.value;
      if (attr === 'comparison') view.comparison = f.value;
      render();
      document.querySelector('[data-' + attr + ']')?.focus({ preventScroll: true });
      return;
    }
    if (f.dataset.plant && modal === 'room') {
      const key = f.dataset.plant;
      draftPlant[key] = Number(f.value);
      const top = byId('overlay').querySelector('.dialog').scrollTop;
      renderModal();
      byId('overlay').querySelector('.dialog').scrollTop = top;
      byId('overlay').querySelector(`[data-plant="${key}"]`).focus({ preventScroll: true });
      return;
    }
    if (f.dataset.select) {
      revise(f.dataset.select, Number(f.value));
      byId('guide-choice')?.focus({ preventScroll: true });
      return;
    }
    if (f.id === 'import-log' && f.files[0]) {
      try {
        if (f.files[0].size > 100000) throw new Error('Size');
        const raw = await f.files[0].text();
        const parsed = readRun(raw, game.seed);
        parsed.sourceVersion = JSON.parse(raw).version;
        if (!parsed.month) throw new Error('Empty');
        other = parsed;
        render();
      } catch {
        alert(say('Нужен файл ходов той же версии с кодом ', 'Choose a matching run file for ') + game.seed);
        f.value = '';
      }
    }
  });
  window.addEventListener('resize', paintTrends);
}

// Keep the active slider and the captured pointer targets mounted while the
// engine re-prices each stop. A tap opens the room. A horizontal drag shifts
// flexible customers by changing the night discount, never by creating capacity.
function enableLoadDrag() {
  let drag;
  const root = byId('game');
  const end = () => {
    drag = null;
    root.classList.remove('moving');
  };
  root.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0 || !e.target.closest('.hall') || !byId('shift-work')) return;
    const pair = e.target.closest('.twin');
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, pair, v: plan.night, width: pair.clientWidth / 2 };
  });
  root.addEventListener('pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x;
    if (!drag.active) {
      if (Math.abs(dx) < 7) return;
      if (Math.abs(dx) < Math.abs(e.clientY - drag.y)) return end();
      drag.active = true;
      drag.pair.setPointerCapture(e.pointerId);
      root.classList.add('moving');
    }
    const slider = byId('shift-work');
    if (!slider) return end();
    slider.value = drag.v + 15 * Math.round((3 * dx) / drag.width);
    if (Number(slider.value) !== plan.night) slider.dispatchEvent(new Event('input', { bubbles: true }));
  });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
    root.addEventListener(event, (e) => {
      if (event === 'lostpointercapture' && drag?.pair !== e.target) return;
      if (drag?.id === e.pointerId) end();
    });
  root.addEventListener('input', (e) => {
    const slider = e.target;
    const dial = slider.dataset.dial;
    if (!dial && slider.id !== 'shift-work') return;
    const k = dial || 'night';
    const value = dial ? OPTIONS[k][Number(slider.value)] : Number(slider.value);
    plan[k] = value;
    topic = k;
    view.optionKey = null;
    view.fact = false;
    view.comparison = null;
    const r = step(game, plan, true).report;
    const preview = document.createElement('div');
    preview.innerHTML = brief(game, prior, r, topic, stored, view);
    const live = root.querySelector('.choice');
    const fresh = preview.querySelector('.choice');
    if (live.querySelector('.stress')?.open) fresh.querySelector('.stress').open = true;
    if (dial) {
      // Preserve pointer capture; only update text, fill and adjacent controls.
      const rail = root.querySelector('.control-rail');
      const next = preview.querySelector('.control-rail');
      for (const row of rail.querySelectorAll('.setting')) {
        const target = next.querySelector(`[data-setting="${row.dataset.setting}"]`);
        row.className = target.className;
        row.querySelector('.pick').replaceWith(target.querySelector('.pick'));
        row.querySelector('.undo')?.remove();
        if (target.querySelector('.undo')) row.append(target.querySelector('.undo'));
      }
      for (const sel of ['.cue', '.desk-heading'])
        rail.querySelector(sel).replaceWith(next.querySelector(sel));
      slider.style.setProperty('--fill', (Number(slider.value) / Number(slider.max)) * 100 + '%');
      slider.setAttribute(
        'aria-valuetext',
        next.querySelector(`[data-dial="${k}"]`).getAttribute('aria-valuetext'),
      );
      live.replaceWith(fresh);
    } else {
      const control = live.querySelector('.switchboard');
      control.style.setProperty('--power', (value / 45) * 100 + '%');
      slider.setAttribute('aria-valuetext', value + '%');
      for (const b of control.querySelectorAll('button'))
        b.setAttribute('aria-pressed', String(Number(b.dataset.policyValue) === value));
      for (const room of live.querySelectorAll('.hall')) {
        const match = fresh.querySelector(`[data-hall="${room.dataset.hall}"]`);
        room.setAttribute('aria-label', match.getAttribute('aria-label'));
        room.replaceChildren(...match.childNodes);
      }
      for (const sel of [
        ...(live.querySelector('.why-now') ? ['.why-now'] : []),
        '.outlook',
        '.feedback',
        '.fleet-strip',
        '.control-rail',
      ])
        root.querySelector(sel).replaceWith(preview.querySelector(sel));
    }
    if (root.querySelector('.expenses')?.open && preview.querySelector('.expenses'))
      preview.querySelector('.expenses').open = true;
    for (const sel of ['.ledger', '.sheet-return', '.turn-dock'])
      root.querySelector(sel).replaceWith(preview.querySelector(sel));
    paintTrends();
    saveRun();
  });
}
