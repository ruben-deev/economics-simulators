import { exchangeFloor, exchangeReports } from './exchange.js';
import { brand14, campusArt, siteHit, mountHarbor } from './campus.js';
import { rackPlan } from './floorplan.js';
import { newCampus, newExchange, newFoundry } from '../model/engine.js';
import { t, getLang, setLang, setStrings, detectLang, tx } from '../../../../shared/i18n.js';
import { num } from '../../../../shared/format.js';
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
import { markMilestone } from '../../../../shared/metrics.js';
import { watchTables } from '../../../../shared/tables.js';
import { drawLineChart, legendHtml } from '../../../../shared/charts.js';
import { drawShareCard, shareCardImage } from '../../../../shared/sharecard.js';
import { mountScrollTop, relabelScrollTop } from '../../../../shared/scrolltop.js';
import { lessons } from '../model/practice.js';
import { STRINGS } from '../strings.js';
import { openingValue, available } from '../model/growth.js';
import { VERSION, optionsFor, decisionsFor, totalOf, ratio } from '../model/config.js';
import { createInitialState, newService, newCloud, newLab, step, finalScore } from '../model/engine.js';
import {
  budget,
  pairedBudget,
  compareMonth,
  exportRun,
  financeCsv,
  readRun,
  replay,
  debrief,
  restartAt,
  reviewDecisions,
  reviewEvidence,
  valueBridge,
  revisitPolicy,
  policyWindow,
} from '../model/analysis.js';
import {
  rateText,
  equityPanel,
  replayReadout,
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
  valueLabels,
  reportPanel,
  directors,
} from './render.js';

import { companyRecap } from './studio.js';
import { leversRail, purchasePanel, trialPair, pairOptions, controlNames, profitBridge, itemLabel, deskView, journal, chartLabels, chartValue, journalLegend } from './desk.js';
import { currentLab, companyProfile, rematchChoice, anotherMarket, companyStory, vsOriginal } from './journey.js';
import { companyPoster } from './poster.js';
import { twinHall, hallScene } from './center.js';
import { agendaFor, brief, briefing, roomPanel, receipt, topicMenu, topicFor, topicGroups } from './guide.js';
const JUMP_PANELS = { infra: 'group', units: 'tab', market: 'tab' };
// Each edition has its own save and ranking. The 10.0 pilot stays offline.
const classicMode = () => new URLSearchParams(location.search).has('classic');
const pilotMode = () => !classicMode() && new URLSearchParams(location.search).has('pilot');
const neoMode = () => new URLSearchParams(location.search).has('neo');
const oldLab = () => new URLSearchParams(location.search).has('lab11');
// The previous website issued unversioned challenge links. Keep those
// targets on the rules they were earned under, even after a restart.
const previousLab = () => {
  const q = new URLSearchParams(location.search);
  return q.has('v112') || (webGame && q.has('target') && !q.has('v12') && !q.has('v13') && !q.has('v14'));
};
const oldFoundry=()=>new URLSearchParams(location.search).has('v13');
const oldExchange=()=>new URLSearchParams(location.search).has('v12');
const startLab = seed => oldLab() || previousLab() ? newLab(seed,oldLab()) : oldExchange()?newExchange(seed):oldFoundry()?newFoundry(seed):newCampus(seed);
const slot = () => classicMode()?'v9':pilotMode()?'v10':neoMode()?'v10.1':oldLab()?'v11':previousLab()?'v11.1':oldExchange()?'v12':oldFoundry()?'v13':'v14';
const edition = s => s.campus?'14':s.foundry?'13':s.exchange?'12':s.legacy11?'11':s.lab?'11.1':s.neo?'10.1':s.serviceMode?'10':'9';
const scoreTag = () => 'INFERENCE·'+edition(game);
const rankedEdition = () => game.exchange ? webGame && !!lbEndpoint() : game.neo || !game.serviceMode;
const recordKey = () => 'inference-top-v'+edition(game);
let goal = null;
const saveKey = () => 'inference-'+slot()+(goal==null?'':'-challenge-'+urlGameCode()+'-'+goal);
const hasPilot = () => {try{return !!localStorage.getItem('inference-v10');}catch{return false}};
const byId = (id) => document.getElementById(id);
const button = (key, label = t(key), css = '') =>
  `<button class="btn ${css}" data-action="${key}">${label}</button>`;
const langName = () => (getLang() === 'ru' ? 'English' : 'Русский');
const newSeed = () => Math.random().toString(36).slice(2, 10).toUpperCase();
const lastOf = (s) => s.history[s.month - 1];
const score = (s) => finalScore(s).equityValue;
let view = {};
// Optional teaching file. It never writes to the player's save or records.
let exercise = null;
let retry = null;
// A second rematch races the company it branched from. Restoration always
// leads back to the untouched, rankable original, even after a reload.
const rematchBaseline = () => retry?.rival || retry?.origin;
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
  fundSize,
  submitted = false;
let impacts = null,
  card,
  prior,
  stored = true;
const rulesVersion = () => game.legacy11 ? '11.0.0' : game.campus ? VERSION : game.foundry ? '13.0.0' : game.exchange ? '12.0.0' : '11.2.0';
const gameLine = () =>
  resultString({ tag: retry ? scoreTag() + '·R' : exercise ? scoreTag() + '·M' + (exercise.moves.length + 1) : scoreTag(), version: rulesVersion(), seed: game.seed, score: score(game), turns: game.month });
// Local files have no public URL. Use a portable seed instead of linking
// players to a different release or sharing a local filesystem path.
const webGame = /^https?:$/.test(location.protocol);
const gameUrl = () =>
  exercise && webGame
    ? location.origin + location.pathname + '?lang=' + getLang() + '&practice=' + (exercise.moves.length + 1)
    : webGame
    ? location.origin + location.pathname + (game.legacy11?'?lab11=1&lang=':game.lab&&!game.exchange?'?v112=1&lang=':game.lab&&!game.foundry?'?v12=1&lang=':game.foundry&&!game.campus?'?v13=1&lang=':game.lab?'?lang=':game.neo?'?neo=1&lang=':game.serviceMode?'?pilot=1&lang=':'?classic=1&lang=') + getLang() + '&code=' + encodeURIComponent(game.seed)
    : game.seed;
const inviteText = () =>
  webGame ? say('Скопировать ссылку', 'Copy link') : say('Скопировать код партии', 'Copy game code');

function saveRun() {
  if (exercise) return;
  try {
    localStorage.setItem(
      saveKey(),
      JSON.stringify({ log: exportRun(game), submitted, plan, guided, topic, intro,
        ...(game.campus && { sawGameIntro: !intro }),
        retry: retry && { origin: exportRun(retry.origin), suggested: retry.suggested ? exportRun(retry.suggested) : null,
          free:!!retry.free, rival:retry.rival ? exportRun(retry.rival) : undefined,
          month: retry.month, submitted: retry.submitted } }),
    );
    stored = true;
  } catch {
    stored = false;
  }
}
// Keep the completed run and its submission flag until explicitly restored.
// An assisted retry cannot displace the player's original score.
function retryBanner() {
  if (!retry) return '';
  if(retry.free)return `<div class="retry-line" data-offer="false"><span>${say('Реванш без зачёта','Unranked rematch')} · M${retry.month}</span>
    ${button('restoreRun', say('К оригиналу','Restore original'), 'small')}</div>`;
  const next = retry.suggested.history[game.month];
  const same = next && Object.keys(next.d).every(k => next.d[k] === plan[k]);
  return `<div class="retry-line" data-offer="${!!(!game.done && next && !same)}"><span>${say('Переигровка без зачёта','Unranked replay')} · M${retry.month}
    </span>
    ${!game.done && next ? same ? `<small>${say('План из разбора можно менять.', 'You can edit the suggested plan.')}</small>` :
      button('suggested', say('Взять план', 'Use suggestion')+' M'+next.month, 'small') : ''}
    ${button('restoreRun', say('К оригиналу','Restore original'), 'small')}</div>`;
}
function loadPosition(state, draft, focus) {
  game = state;
  prior = game.month ? replay(game, game.history.slice(0,-1).map(r=>r.d)) : null;
  plan = draft || decisionsFor(game);
  impacts = null;
  view = {};
  tab = game.done ? 'result' : 'load';
  actual = game.done;
  guided = !game.done;
  intro = false;
  modal = '';
  topic = focus || null;
  decisionGroup = topicGroups[topic] || 'tariffs';
  saveRun();
  render();
  window.scrollTo(0,0);
}
function begin(seed, fast=false) {
  const sameChallenge=goal!=null && game.seed===seed;
  if(!sameChallenge)goal=null;
  retry = null;
  other = game.done && game.seed === seed ? game : null;
  game = (game.lab ? startLab : game.neo ? newCloud : game.serviceMode ? newService : createInitialState)(seed || newSeed());
  if (urlGameCode()) {
    const url = new URL(location.href);
    url.searchParams.set('code', game.seed);
    if(game.lab && !game.exchange && !game.legacy11) url.searchParams.set('v112','1');
    if(!sameChallenge) url.searchParams.delete('target');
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
  if ((game.serviceMode && other) || fast) intro=false;
  if(fast && !game.exchange)markRun('start');
  tab = 'load';
  decisionGroup = 'tariffs';
  modal = '';
  saveRun();
  render();
  window.scrollTo(0, 0);
}
// The title is independent of the first month's report and decisions.
function harborWelcome(report) {
  const draft = decisionsFor(game);
  const continuing = game.month || view.key || Object.keys(draft).some(k => plan[k] !== draft[k]);
  const start = continuing
    ? say('Продолжить игру · М','Resume game · M') + report.month
    : say('Начать игру','Start game');
  const lease = usd(report.market.rent, 2);
  const cloud = usd(report.market.spot, 2);
  return `<section class="first141" aria-labelledby="first-title">
    <div class="first-nav">
      <div>${brand14}<span>INFERENCE<small>${say('Экономическая игра','Economic strategy game')}</small></span></div>
      <button data-action="lang">${langName()}</button>
    </div>
    <div class="first-hero">
      <div class="first-lead">
        <h1 id="first-title" tabindex="-1">${say('Ты запускаешь ИИ-сервис','You’re starting an AI company')}</h1>
        <p>${say('В твоём дата-центре восемь видеокарт (GPU). Магазины через твой API создают описания товаров, службы поддержки отвечают в чатах. Они платят за объём текста на входе и на выходе. Ты выбираешь модели, назначаешь цены и решаешь, когда расширяться.', 'You own eight GPUs. Stores use your API to write product descriptions. Support teams use it to answer chats. They pay for the text they send and the replies your models generate. You set prices, choose models and decide when to expand.')}</p>
        <p class="first-goal">${say('У тебя три года, чтобы вырастить компанию и продать её как можно дороже.', 'You have three years to build the company and sell it for the highest price you can.')}</p>
        <button data-action="firstMap">${start}<span aria-hidden="true">→</span></button>
        <div class="first-pace">${say('Один ход — месяц. В партии 36 ходов.', 'One turn per month. 36 turns in a game.')}</div>
      </div>
      <div class="first-picture" aria-hidden="true">${campusArt(report,-1,true)}</div>
    </div>
    ${goalCaption()}
    <div class="first-story">
      <section>
        <h2>${say('Зачем играть','Why play')}</h2>
        <p>${say('Чтобы разобраться, как зарабатывают на ИИ. Почему заказов стало больше, а прибыли меньше? Когда выгоднее ускорить модель, чем купить ещё восемь видеокарт?', 'Find out how AI companies make money. Why can more orders mean less profit? When does speeding up a model beat buying eight more graphics cards?')}</p>
        <p>${say('После партии можно вернуться к спорному ходу, поступить иначе и сравнить результат на том же рынке.', 'After the game, go back to a decision, try a different move and compare the results on the same market.')}</p>
      </section>
      <section>
        <h2>${say('В чём подвох','The catch')}</h2>
        <p>${say(`Час работы видеокарты в аренде стоит <b>${lease}</b>, в облаке — <b>${cloud}</b>. ${report.market.spot>report.market.rent?'Почему же облако иногда обходится дешевле?':'Какой вариант в итоге обойдётся дешевле?'}`, `One hour on a leased graphics card costs <b>${lease}</b>. The same hour in the cloud costs <b>${cloud}</b>. ${report.market.spot>report.market.rent?'So how can the cloud sometimes cost less?':'Which one will cost less overall?'}`)}</p>
        <p>${say('За аренду платишь круглосуточно целый год. В облаке — за часы работы и резерв. А что, если дополнительные видеокарты нужны всего на пару часов в день?', 'A lease bills you around the clock for a year. In the cloud, you pay for hours used plus a standby fee. What if you only need extra capacity for two hours a day?')}</p>
      </section>
    </div>
    <div class="first-guide">
      <p><b>${say('Первый ход можно сделать без изменений.','You can leave the first plan as it is.')}</b> ${say('Просто нажми «Закрыть М1». Увидишь, какие заказы удалось выполнить, сколько они принесли и на что ушли деньги.', 'Select “Close M1” without edits. You’ll see which orders you served, how much you earned and where the money went.')}</p>
      <p><b>${say('Что такое инференс?','What is inference?')}</b> ${say('Когда уже обученная нейросеть получает вопрос и пишет ответ, это и есть инференс. На твоих видеокартах он происходит миллионы раз в месяц.', 'Every time a trained AI model reads a question and generates an answer, that’s inference. Your graphics cards do this millions of times a month.')}</p>
      <details>
        <summary>${say('Подробнее о правилах и счёте','More about the rules and scoring')}</summary>
        <p><b>${say('Как сделать ход.','Taking a turn.')}</b> ${say('На карте видно, когда не хватает видеокарт (GPU). Меняй цены и мощности, сравнивай прогноз с вариантом «До правок». До закрытия месяца план можно менять сколько угодно.', 'The map shows when you run out of graphics cards (GPUs). Change prices or capacity and compare with “Before edits”. You can revise your plan until you close the month.')}</p>
        <p><b>${say('За что платят.','What you sell.')}</b> ${say('Текст измеряют в токенах — коротких фрагментах слов. Ты отдельно назначаешь цену за текст запроса и за ответ. Со временем сможешь предложить клиентам ИИ-агентов, которые решают задачу за несколько шагов.', 'Text is measured in tokens, small pieces of words. Set separate prices for reading prompts and generating replies. Later you can offer AI agents that complete a task in several steps.')}</p>
        <p><b>${say('Как считается результат.','Your score.')}</b> ${say('Покупатель смотрит на прибыль за последние полгода и год. К оценке бизнеса прибавляют деньги на счету и то, что должны клиенты, затем вычитают долги компании. Если к концу любого месяца денег останется меньше нуля, партия закончится досрочно.', 'The buyer looks at operating profits over six and twelve months. Cash and unpaid invoices add to the value of the business. Debt reduces it. If cash is negative at the end of any month, the game ends early.')}</p>
        <p>${say('Это учебная игра. Компании вымышлены, цены и спрос заданы игровой моделью.', 'This is an educational game. The companies are fictional. Prices and demand come from the game model.')}</p>
      </details>
    </div>
  </section>`;
}

function showWelcome() {
  view = {};
  guided = true; intro = !game.exchange || (game.campus && !exercise);
  topic = null;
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
  return `<div class="brand">${game.campus?brand14:'<div class="chip"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>'}
    <div><div class="brand-title">INFERENCE</div><div class="brand-sub">AI Infrastructure Economics</div></div></div>
    <div id="kpis" class="kpis">${values.map(([k, v]) => `<div class="kpi"><div class="k-label">${k}</div><div class="k-value">${v}</div></div>`).join('')}</div>
    <div class="topbar-actions">${lbEndpoint() && rankedEdition() && !exercise ? `<button type="button" class="btn trophy" data-action="records" aria-label="${t('lbTitle')}" title="${t('lbTitle')}">🏆</button>` : ''}${game.done ? `<button type="button" class="btn back-head" data-top aria-label="${say('Наверх', 'Back to top')}">↑</button>` : button('guide', say('К плану', 'Back to plan'))}${button('menu', say('Партия', 'Game'))}${button('lang', getLang() === 'ru' ? 'EN' : 'RU')}
    ${game.done ? currentLab(game) ? (tab==='result' && !view.analysis?'':button('endStory',say('К итогу','Back to result'))) : button('newGame', t('newGame'), 'primary') : button('play', t('play') + ' →', 'primary')}</div>`;
}
function summary(r, baseline) {
  const change = baseline ? r.profit - baseline.profit : 0;
  return `<section class="summary panel"><div class="between"><b>${t(actual ? 'actual' : 'next')} · M${r.month}</b>
    ${game.month && !game.done ? button('toggle', actual ? t('next') + ' M' + (game.month + 1) : t('actual') + ' M' + game.month, 'small') : ''}</div>
    <div class="inf-stats">${stat(t('revenue'), usd(r.revenue))}${stat(t('profit'), signed(r.profit))}${stat('FCF', signed(r.fcf))}${stat(say('Остаток денег', 'Closing cash'), usd(r.cash))}</div>
    ${baseline && Math.round(change) ? lineItem(say('Прибыль к прежнему плану', 'Net income vs previous plan'), signed(change)) : ''}
    ${r.cash < 0 ? `<div class="danger">${say('Если в конце месяца на счёте останется минус, придётся продать компанию.', 'Negative cash at month-end forces a sale.')}</div>` : ''}</section>`;
}

const comparisonRun = () => view.alternative || other;
function trends(s) {
  const alt = comparisonRun();
  const labels = chartLabels();
  const key = view.metric || 'equityValue';
  return `<section class="panel">${title(t('chart') + ' · ' + s.seed)}
    <div class="row">${button('download')}${button('csv', 'CSV')}<label class="btn">${t('importLog')}<input type="file" id="import-log" accept=".json" hidden></label></div>
    ${note(say('Загрузи JSON с ходами на том же рынке. Игра пересчитает результат на твоём устройстве.', 'Import a JSON decision log for the same market. Scores are recalculated on your device.'))}
    ${alt ? lineItem(view.alternative ? say('Другой план', 'Alternative plan') : say('Вторая партия', 'Other run'), usd(score(alt))) : ''}
    ${view.alternative && other ? `<button class="btn small" data-original>${say('Снова сравнить партии', 'Compare runs again')}</button>` : ''}
    ${alt?.sourceVersion && alt.sourceVersion !== rulesVersion() ? note(say(`Ходы из v${alt.sourceVersion} пересчитаны по правилам v${rulesVersion()}.`, `Moves from v${alt.sourceVersion} replayed under v${rulesVersion()} rules.`)) : ''}
    <select data-metric aria-label="${t('chart')}">${Object.entries(labels)
      .map(([k, label]) => `<option value="${k}" ${k === key ? 'selected' : ''}>${label}</option>`)
      .join('')}</select>
    <div class="legend" id="legend0"></div><canvas class="trend" id="trend0"></canvas>${journalLegend()}
    ${alt ? `<button class="btn small" id="first-difference"></button>` : ''}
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
          (y.cacheReady ? '<br>' + valueName('caching', y.d.caching) : '') +
          (y.compressionReady ? '<br>' + valueName('compression', y.d.compression) : '') +
          (y.lab && y.month>=25?'<br>'+t('effort')+' '+valueName('effort',y.d.effort):'') +
          (y.lab && y.d.agent?'<br>'+t('agent')+' '+valueName('agent',y.d.agent):'') +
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
  const alt = !diary && comparisonRun();
  const rival = alt ? journal(alt) : [];
  const allRows = Array.from({ length: Math.max(rows.length, rival.length) }, (_, i) => [rows[i], rival[i]]);
  const markers = allRows.flatMap((pair, i) => (pair.some((x) => x?.edits.length) ? [i] : []));
  const firstDifference = rival.length
    ? allRows.findIndex(([a, b]) => !a || !b || Object.keys(a.r.d).some((k) => a.r.d[k] !== b.r.d[k]))
    : -1;
  const rounds = allRows.flatMap((pair, i) => (pair.some((x) => x?.events.length) ? [i] : []));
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
  const runs = diary ? [game] : [game, alt].filter(Boolean);
  if (!diary) {
    const series = runs.map((s, j) => ({
      label: j ? say('Сравнение', 'Other run') : say('Ты', 'You'),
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
    if (rival.length) {
      const pair = allRows[index];
      const keys =
        pair[0] && pair[1] ? Object.keys(pair[0].r.d).filter((k) => pair[0].r.d[k] !== pair[1].r.d[k]) : [];
      probe.innerHTML = `<div class="compare-pair">${pair
        .map((row, j) => {
          const title = j
            ? view.alternative
              ? say('Другой план', 'Alternative')
              : say('Соперник', 'Other run')
            : say('Ты', 'You');
          const changes =
            row?.edits
              .filter((x) => !keys.includes(x.key))
              .map((x) => t(x.key) + ' ' + valueName(x.key, x.after)) || [];
          const changed = row?.edits.some((x) => keys.includes(x.key));
          const contrast = keys.map((k) => t(k) + ' · ' + valueName(k, row.r.d[k])).join(' / ');
          return `<div><b>M${index + 1} · ${title}</b><b>${values[j]}</b>
          ${contrast ? `<strong>${contrast}</strong>` : ''}
          <span>${!row ? '—' : changes.length ? changes.join(' · ') : changed ? say('Изменено в этом месяце', 'Changed this month') : say('План без изменений', 'Plan unchanged')}</span>
          <span>${row?.events.join(' · ') || ''}</span></div>`;
        })
        .join('')}</div>
      <button class="journal-row" ${info ? `data-journal="${index + 1}"` : 'disabled'}>
        <b>M${index + 1}</b><span>${say('Твой отчёт', 'Your report')} ↗</span>
        <b>${info && pair[1] ? 'Δ ' + chartValue(key, info.r[key] - pair[1].r[key]) : '—'}</b></button>`;
      return;
    }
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
  const jump = byId('first-difference');
  if (jump) {
    jump.disabled = firstDifference < 0;
    jump.textContent =
      firstDifference < 0
        ? say('Решения совпадают', 'Identical moves')
        : say('Первое расхождение · M', 'First difference · M') + (firstDifference + 1) + ' ↓';
    jump.onclick = () => {
      if (firstDifference < 0) return;
      inspect(firstDifference);
      probe.scrollIntoView({ block: 'center' });
    };
  }
  inspect(firstDifference >= 0 ? firstDifference : Math.max(0, game.month - 1));
  canvas.onpointermove = (e) => {
    if (e.pointerType === 'mouse') inspect(at(e));
  };
  canvas.onclick = (e) => {
    const i = at(e);
    inspect(i);
    if (diary) document.querySelector(`[data-journal="${i + 1}"]`)?.click();
  };
}

function replayImpact(info, range) {
  const dollars = n => n == null ? say('Нет пары','N/A') :
    `<span class="${n > 0 ? 'up' : n < 0 ? 'down' : 'neutral'}">${n > 0 ? '+' : ''}${usd(n,0)}</span>`;
  const flips = (a,b) => a != null && b != null && Math.round(a)*Math.round(b) < 0;
  const reason = flips(info.held,info.actual)
    ? say('После следующих решений выигрыш сменился потерей или наоборот.', 'Later decisions reversed the impact.')
    : flips(info.forecast,info.held) ? say('При фактическом спросе эффект сменил знак.', 'Actual demand reversed the impact.') : '';
  const row = (label, amount, shift) => `<div class="replay-row">
    <span>${label}</span><b>${dollars(amount)}</b>
    ${shift === undefined ? '' : `<small>${say('изменение','change')} ${dollars(shift)}</small>`}</div>`;
  return `<section class="replay-impact">
    <strong>${say('Δ прибыли','Profit change')} · ${range}</strong>
    ${row(say('Прогноз до хода','Original forecast'),info.forecast)}
    ${row(say('Фактический спрос','Actual demand'),info.held,info.marketEffect)}
    ${row(say('С учётом следующих ходов','With later moves'),info.actual,info.followEffect)}
    ${reason ? `<div class="flip-note">${reason}</div>` : ''}
    <details><summary>${say('Как менялся эффект','How to read the comparison')}</summary>
      ${note(say('Сравниваем альтернативу с твоим решением. Сначала подставляем фактический спрос, затем учитываем следующие ходы в обоих планах. Изменение в каждой строке считаем от предыдущей.','Each row compares the alternative with your decision. First we use actual demand, then apply your later decisions to both plans. Changes are relative to the preceding row.'))}
      ${[info.forecast,info.held,info.actual].includes(null) ? note(say('Нет пары — один из планов недоступен или приводит к продаже компании. После продажи расчёт заканчивается.', 'N/A means one plan is unavailable or forces a sale. The comparison ends at the sale.')) : ''}
      <b>${say('Δ стоимости','Equity change')} · M${info.through}</b>
      ${lineItem(say('Прогноз','Forecast'),dollars(info.forecastValue))}
      ${lineItem(say('Фактический спрос','Actual demand'),dollars(info.heldValue))}
      ${lineItem(say('С учётом следующих ходов','With later moves'),dollars(info.actualValue))}
    </details>
  </section>`;
}

function revisitPanel() {
  const x = revisitPolicy(game);
  if (!x) return '';
  const label = t(x.key) + ' · ' + valueName(x.key, x.before) + ' → ' + valueName(x.key, x.after);
  const limit = Math.max(...x.monthly.map((p) => Math.abs(p.profit)), 1);
  const canReturn = x.end > x.month + 2;
  const period = `M${x.month}–${x.month + 2}`;
  const range = `M${x.month}–${x.end}`;
  return `<section class="revisit">
    <b>${say('Что было бы при другом плане', 'What if you changed the plan?')} · M${x.month}</b>
    <p>${label}</p>
    ${replayImpact(x, period)}
    <b>${say('Вклад в прибыль по месяцам', 'Monthly profit impact')}</b>
    <div class="profit-ribbon">${x.monthly.map((p) => `<button type="button" class="${p.profit < 0 ? 'loss' : ''}" style="--size:${Math.max(3, 48 * Math.abs(p.profit) / limit)}%" data-retain="${p.month}" aria-pressed="${p.month === x.end}" aria-label="M${p.month} · ${usd(p.profit, 0)}" title="M${p.month} · ${usd(p.profit, 0)}"><i></i></button>`).join('')}</div>
    <div class="between"><span>M${x.month}</span><span>M${x.end}</span></div>
    ${x.reversal ? `<button type="button" class="quiet reversal" data-retain="${x.reversal}">${say(`М${x.reversal} · Почему снизилась прибыль?`, `M${x.reversal} · Why did net income fall?`)} ↘</button>` : ''}
    ${canReturn ? lineItem(say('Стоимость при возврате к плану в М', 'Equity if you switch back in M') + (x.month + 3) + ' · Δ', signed(x.shortDelta)) : ''}
    ${lineItem(say('Стоимость, если оставить ', 'Equity if you keep ') + range + ' · Δ', signed(x.delta))}
    <label class="return-month">${say('Оставить изменение по', 'Keep this change through')} <select data-until>${x.monthly.map((p) => `<option value="${p.month}" ${p.month === x.end ? 'selected' : ''}>M${p.month}</option>`).join('')}</select></label>
    <div class="return-effect" aria-live="polite"></div>
    <button class="btn small" data-revisit>${say('Сравнить траектории', 'Compare paths')} ↗</button>
    ${canReturn ? `<button class="btn small" data-retain="${x.month + 2}">${say('На 3 месяца', 'For 3 months')}</button>` : ''}
    </section>`;
}

// This is a local, inspectable branch. It never writes to the challenge log.
function inspectReturn(until) {
  const picker = document.querySelector('[data-until]');
  if (!picker) return;
  const pick = revisitPolicy(game);
  const month = Number(until || view.retain || picker.value);
  view.retain = month;
  const windowRun = month === pick.end ? pick : policyWindow(game, pick, month);
  picker.value = String(month);
  for (const b of document.querySelectorAll('.profit-ribbon button'))
    b.setAttribute('aria-pressed', String(Number(b.dataset.retain) === month));
  const drivers = profitBridge(windowRun.run.history[month - 1], game.history[month - 1]);
  const top = drivers.slice(0, 2).map((x) => lineItem(itemLabel(x.key), signed(x.change))).join('');
  const rest = totalOf(drivers.slice(2), (x) => x.change);
  document.querySelector('.return-effect').innerHTML =
    lineItem(say('Прибыль М', 'Profit M') + month + ' · Δ', signed(windowRun.monthly.at(-1).profit)) +
    `<div class="return-drivers">${top}${Math.abs(rest) >= 0.5 ? lineItem(say('Остальные статьи', 'Other items'), signed(rest)) : ''}</div>` +
    lineItem(say('Изменение итоговой стоимости', 'Change in final equity'), signed(windowRun.delta)) +
    (windowRun.run.cash < 0 ? note(say('Досрочная продажа в М', 'Forced sale in M') + windowRun.run.month) : '');
}


// Compare the original exercise choices under realized demand, with
// orders placed once. Keep this separate from the player's actual moves.
function directExerciseReport(start) {
  const purchase = exercise.topic === 'buy';
  const months = Math.min(6, game.month - start.month);
  const spread = forecast => {
    const [a,b] = exercise.plans.map(d => budget(start,d,months,forecast));
    const delta = k => a.stop || b.stop ? say('Продажа','Sale') : signed(b[k] - a[k]);
    return [signed(b.rows[0].profit - a.rows[0].profit), delta('profit'), delta('fcf'), delta('value')];
  };
  const expected = spread(true), realized = spread(false);
  const labels = [say('Прибыль М','Profit M') + (start.month+1),
    say('Прибыль за период','Period profit'), 'FCF', t('equityValue')];
  return `<section class="revisit exercise-recap"><b>${say('Тренировка','Exercise')} · M${start.month+1}–M${start.month+months}</b>
    <p>${purchase
      ? say('64 GPU с кредитом $1 млн вместо 40 за свои деньги','64 GPUs with a $1M loan instead of 40 for cash')
      : say('Отключение облака при лимите 64 GPU','Removing the 64-GPU cloud allowance')}</p>
    <div class="exercise-line"><span></span><b>${say('Прогноз','Forecast')}</b><b>${say('Факт','Actual')}</b></div>
    ${labels.map((label,i)=>`<div class="exercise-line"><span>${label}</span><span>${expected[i]}</span><span>${realized[i]}</span></div>`).join('')}
    ${note(say('Сравнение исходных планов без дальнейших правок. Ниже — разбор твоих решений.',
      'This comparison holds each starting plan fixed. Your decision history follows below.'))}</section>`;
}
function exerciseReport(start) {
  if (exercise.plans) return directExerciseReport(start);
  const { rows, months } = pairedBudget(start, {}, exercise.pair, Math.min(6, game.month - start.month));
  const labels = start.month === 30
    ? [say('База','Base'),say('Купить','Buy'),say('Арендовать','Lease'),say('Оба','Both')]
    : [say('База','Base'),say('Цена','Price'),say('Купить','Buy'),say('Оба','Both')];
  const realized = rows.map(x => budget(start, x.d, months, false));
  const change = (a,b,k) => a.stop || b.stop ? say('Продажа','Sale') : signed(a[k] - b[k]);
  const compare = (title, first, second, key) =>
    `<div class="exercise-line"><span>${title}</span>${change(rows[first],rows[second],key)}${change(realized[first],realized[second],key)}</div>`;
  const lease = start.month === 30;
  const rowsOfInterest = lease
    ? compare(say('Прибыль','Profit'),2,1,'profit') + compare(say('Стоимость','Equity'),2,1,'value')
    : compare(say('Цена отдельно','Price alone'),1,0,'profit') + compare(say('После покупки','After buying'),3,2,'profit');
  const head = `<div class="exercise-line"><span></span><b>${say('Прогноз','Forecast')}</b><b>${say('Факт','Actual')}</b></div>`;
  return `<section class="revisit exercise-recap"><b>${say('Тренировка','Exercise')} · M${start.month+1}–M${start.month+months}</b>
    <p>${lease ? say('Аренда вместо покупки 64 GPU','Lease 64 GPUs instead of buying') :
      say('Как рост цены с 35% до 65% повлиял на прибыль','Net income impact of raising the rate from 35% to 65%')}</p>
    ${head}${rowsOfInterest}
    <details><summary>${say('Три варианта в сравнении с базой','Three alternatives vs the base case')}</summary>
      ${['profit','value'].map(k => `<h4>${k === 'value' ? say('Стоимость','Equity') : say('Прибыль','Profit')}</h4>${head}${[1,2,3].map(i => compare(labels[i],i,0,k)).join('')}`).join('')}
    </details>
    ${note(say('В этом сравнении планы фиксированы. В разборе ниже учтены все твои ходы.', 'These plans stay fixed. The review below includes all your later decisions.'))}</section>`;
}

import { labRecap } from './lab.js';
// The link carries only a market, an unverified integer target and a locale.
// A separate slot prevents an invitation from overwriting the regular game.
function readGoal(seed) {
  const raw=new URLSearchParams(location.search).get('target');
  return seed && !exercise && ['v11.1','v12','v13','v14'].includes(slot()) && /^(0|[1-9]\d{0,14})$/.test(raw) ? Number(raw) : null;
}
function contestUrl(s) {
  // A local preview cannot challenge players on a different production build.
  if(s.exchange&&!webGame)return s.seed+'~'+Math.round(score(s));
  const url = new URL(webGame ? location.origin+location.pathname : 'https://ruben-deev.github.io/economics-simulators/games/inference/');
  url.searchParams.set('lang',getLang());
  url.searchParams.set('code',s.seed);
  url.searchParams.set(s.campus?'v14':s.foundry?'v13':s.exchange?'v12':'v112','1');
  url.searchParams.set('target',String(Math.round(score(s))));
  return url.href;
}
function goalCaption(final=false) {
  if(goal==null || !currentLab(game))return '';
  const label=say('Вызов друга','Friend challenge');
  return `<div class="goal-line">${label} · ${game.seed} <b>${usd(goal,0)}</b>
    ${final ? signed(Math.round(score(game))-goal) : ''}
    <small>${say('Сумму указал друг. Рейтинг её не подтверждает.','Your friend supplied this target. It’s separate from the leaderboard.')}</small></div>`;
}
function closingScene(){
  if(!impacts)impacts=debrief(game);
  const s=game;
  const {r,name,focus}=companyProfile(s);
  const fork=rematchChoice(s), next=anotherMarket(s);
  const win=s.foundry?impacts.filter(x=>x.delta>0).sort((a,b)=>b.delta-a.delta)[0]:null;
  const {about,turn}=companyStory(s,win?[win]:impacts,retry);
  const mark=retry ? vsOriginal(s,rematchBaseline(),retry.month):'';
  const display=game.cash<0 ? score(game)?say('Вынужденная продажа','Forced sale'):say('Банкротство','Bankruptcy'):t('equityValue');
  const path=equityPanel(s,0,true,rematchBaseline(),false,true);
  const growth=openingValue(s);
  const span=s.month===36?say('3 года','3 years'):'M'+s.month;
  const scale=s.cash<0 ? '' : ` · ×${num(score(s)/growth,1)}`;
  return `<div class="closing">
    <section class="summary-story">
      <div class="skyline"><div>
        <div class="end-market">${span} · <span>${s.seed}</span></div>
        <h1 class="run-story">${name}</h1>
        <p>${focus} · <span style="white-space:nowrap">${r.owned+r.rented===8?'':'8 → '}${r.owned+r.rented} GPU</span></p>
        </div>${s.campus?campusArt(r,-1,true):s.foundry?rackPlan(s,r,2,'finish'):hallScene(r,0,'finish')}</div>
      <div class="story-core">
        <div class="exit-price" data-exit="${game.cash<0}"><span>${display}${scale}</span><strong>${fullValue(s)}</strong></div>
        ${path}
        ${goalCaption(true)}
        <p>${about}</p>
        ${mark&&!s.campus?`<p class="comparison-note">${mark}</p>`:''}
        <p class="turn-line">${turn}</p>
      </div>
    </section>
    <aside class="continuations">
      ${mark&&s.campus?`<section class="comparison-note"><div class="end-market">${say('Реванш с М','Rematch from M')}${retry.month}</div>${mark}</section>`:''}
      <section class="again">
        <div class="end-market">${say('Тот же рынок','Same market')} · <span>${s.seed}</span></div>
        <p>${fork.prompt}</p>
        ${s.foundry?'<b>'+say('Результат для сравнения ','Your target ')+fullValue(s)+'</b>':''}
        ${button('rematch',say('Реванш с М','Replay from M')+fork.month+' →','primary')}
        ${s.foundry?button('replay',say('Тот же рынок с М1','Same market from M1'),'small'):''}
        ${retry?button('restoreRun',say('К исходной компании','Restore original'),'small'):''}
      </section>
      <section class="next-opening">
        <div class="end-market">${say('Другой рынок','New market')} · ${next.code}</div>
        <h2>${next.idea}</h2><p>${next.terms}</p>
        ${button('another',say('Начать с 8 GPU','Start with 8 GPUs')+' →')}
      </section>
      <div class="social-row">
        ${button('challengeLink',say('Вызвать друга','Challenge a friend'))}
        ${button('poster',say('Карточка PNG','Result card')+' ↗')}
      </div>
    </aside>
    <div class="finish-actions">
      ${button('analysis',say('Решения и упущенные возможности','Decisions and missed opportunities')+' ↗')}
      ${button('reports',say('Отчёты и экспорт','Reports and exports')+' ↗')}
      ${lbEndpoint() && rankedEdition() && !retry?button('world','🏆 '+say('Рейтинг','Leaderboard')):button('records')}
    </div>
    <div class="poster-wrap" ${view.poster?'':'hidden'}>
      <div id="poster"></div>
      ${button('share',say('Поделиться карточкой','Share result card')+' · PNG','primary')}
      <div class="row"><input id="result-url" readonly aria-label="${say('Ссылка на вызов','Challenge URL')}" value="${contestUrl(s).replaceAll('&','&amp;')}">
      ${button('challengeLink',s.exchange&&!webGame?inviteText():say('Скопировать ссылку','Copy link'))}</div>
      ${note(s.exchange&&!webGame?say('Друг может ввести этот код в меню «Партия» своей копии INFERENCE той же версии. В нём только рынок и твой результат.','A friend can enter this code in Game in their copy of the same version of INFERENCE. It includes the market and your score only.'):say('В ссылке только код рынка, язык и сумма. Твои ходы останутся при тебе.','The link includes the market, language and target. Your moves stay private.'))}
    </div>
    <div id="lb"></div>
  </div>`;
}
const fullValue = s => usd(score(s),0);


function resultView() {
  const offset = exercise?.moves.length || 0;
  const start = exercise && replay(exercise.seed, exercise.moves);
  const h = game.history.slice(offset);
  if (!impacts) impacts = debrief(game).filter(x => x.month > offset);
  const best = impacts.filter((x) => x.delta > 1)[0],
    worst = impacts
      .slice()
      .reverse()
      .find((x) => x.delta < -1);
  const largest = h.reduce((a, b) => (a.loss > b.loss ? a : b));
  const selected = [best, worst].filter(Boolean);
  const rescue = impacts.find(x=>x.sold && x.delta>0);
  const turningPoint = rescue && game.cash>=0 ? say(
    `Без решения «${t(rescue.key)}» в М${rescue.month} при тех же дальнейших ходах денег не хватило бы в М${rescue.months}.`,
    `Without your M${rescue.month} decision on ${t(rescue.key).toLowerCase()}, cash would have run out in M${rescue.months} with the same later moves.`)
    : '';
  const low = h.reduce((a, b) => (a.cash < b.cash ? a : b));
  const clean =
    selected.length || game.cash < 0 || exercise || game.serviceMode
      ? null
      : replay(
          game,
          h.map((x) => ({ ...x.d, night: 15 })),
        );
  return `<section class="panel final">${retryBanner()}${equityPanel(game,offset,true,rematchBaseline())}<div class="between finish-total" data-exit="${game.cash<0}"><div>${title(game.cash < 0 ? score(game) ? say('Вынужденная продажа', 'Forced sale') : say('Банкротство', 'Bankruptcy') : t('equityValue'))}
    <strong class="big">${usd(score(game),0)}</strong></div>
    ${lbEndpoint() && rankedEdition() && !exercise && !retry ? button('world', '🏆 ' + say('Рейтинг','Leaderboard'), 'small') : ''}
    ${button('replay')}</div>
    ${exercise ? `<p>${say('Тренировка','Practice')} · M${offset+1}–M${game.month}</p>` : ''}
    <section class="revisit" id="best-replay"></section>
    ${labRecap(game)}${game.serviceMode?note(companyRecap(game)):''}
    ${turningPoint ? note(turningPoint) : ''}
    ${lineItem(say('Изменение к старту', 'Change since start'), signed(score(game) - (start ? score(start) : openingValue(game))))}
    ${lineItem(say('Минимальный остаток', 'Lowest cash balance') + ' · M' + low.month, usd(low.cash))}
    ${lineItem(say('Свободный денежный поток (FCF)', 'Total free cash flow (FCF)'), signed(totalOf(h, (x) => x.fcf)))}
    ${lineItem(say('Месяцев с прибылью', 'Profitable months'), h.filter((x) => x.profit > 0).length + ' / ' + h.length)}
    ${lineItem(say('Максимум упущенной выручки', 'Peak revenue lost to capacity limits') + ' · M' + largest.month, usd(largest.loss))}
    ${
      selected.length
        ? title(say('Какие решения изменили стоимость компании', 'What changed your equity value')) +
          note(say('Первая сумма — эффект решения против отмены. Для вложений вторая показывает, сколько стоил бы месяц ожидания.', 'The first amount compares final equity with skipping the decision. For investments, the second compares acting now with waiting a month.')) +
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
                (x.investment
                  ? lineItem(
                      say('Эффект старта сейчас вместо М', 'Starting now vs waiting until M') + (x.month + 1),
                      x.investment.deferred
                        ? signed(x.investment.deferred.delta) +
                            (x.investment.deferred.sold ? say(' · продажа', ' · forced sale') : '')
                        : x.investment.busy
                          ? say('Занято', 'Already booked')
                          : '—',
                    )
                  : '') +
                note(
                  say(
                    `В М${x.month} изменение прибыли составило ${signed(x.profit)}, остатка денег — ${signed(x.cash)}.`,
                    `In M${x.month}, net income changed by ${signed(x.profit)} and cash by ${signed(x.cash)}.`,
                  ) +
                    (x.sold
                      ? say(
                          ` Без этого решения пришлось бы продать бизнес в М${x.months}.`,
                          ` Without this decision, you would have been forced to sell in M${x.months}.`,
                        )
                      : ''),
                ),
            )
            .join('') +
          note(
            say(
              'Прежняя настройка действует до следующей правки. Эффекты могут пересекаться, их нельзя складывать.',
              'The old setting stays in place until your next edit. Effects can overlap, so don’t add them up.',
            ),
          )
        : clean
          ? lineItem(
              say('При ночной скидке 15% с первого месяца', 'With a 15% overnight discount from month one'),
              signed(score(clean) - score(game)),
            )
          : ''
    }
    ${h.some((x) => x.capex || x.research) ? `<button class="btn" data-payback>${say('Окупаемость вложений', 'Investment payback')} ↗</button>` : ''}
    ${exercise ? exerciseReport(start) : ''}
    <section class="revisit" id="decision-review"></section>
    ${exercise ? '' : revisitPanel()}
    <div id="poster"></div><div class="row">${button('share', t('share'), 'primary')}${button('download')}${button('csv', 'CSV')}${button('records')}</div>
    <div class="row"><input id="result-url" readonly aria-label="${t('code')}" value="${(currentLab(game)?contestUrl(game):gameUrl()).replace(/&/g, '&amp;')}">${button('challengeLink', inviteText())}</div>
    <div class="row"><input aria-label="${say('Строка результата','Result code')}" id="result-line" readonly value="${gameLine()}">${button('copy')}</div>
    ${note(say('Сравни стратегии на одном рынке во вкладке «Сравнить».', 'Open Compare to review two strategies on the same market.'))}
    <div id="lb"></div></section>`;
}
// Keep the monetary outcome first and the caption short even on a portrait card.
function cardAction(change) {
  const { key, after } = change;
  if (key === 'project')
    return [
      '',
      say('Кеш', 'Cache'),
      say('Группировка', 'Batching'),
      t('quant'),
      say('Генерация', 'Decoding'),
      say('Новая модель', 'Model update'),
    ][after];
  const labels = {
    live:t('live'),dev:t('dev'),corp:t('corp'),agent:t('agent'),effort:t('effort'),
    rent: say('Аренда', 'Lease'),
    buy: say('Покупка', 'Buy'),
    batchDeal: say('Пакетная скидка', 'Batch discount'),
    deal: say('Договор', 'Contract'),
    night: say('Ночь', 'Night'),
    burst: say('Облако', 'Cloud'),
    service: say('Резерв SLA', 'SLA headroom'),
    input: t('input'),
    output: t('output'),
    loan: t('loan'),
    sales: say('Продажи', 'Sales'),
    portfolio: say('Модели', 'Models'),
  };
  if (key === 'billing')
    return after ? say('Смешанная оплата', 'Mixed billing') : say('За токены', 'Token billing');
  if (key === 'service') return labels.service + ' ' + valueName('service', after);
  return (labels[key] ? labels[key] + ' ' : '') + valueName(key, after);
}

function paintCard() {
  if (!byId('poster')) return;
  if(currentLab(game) && !exercise) {
    card=companyPoster(game,!!retry);
  } else {
  const h = game.history.slice(exercise?.moves.length || 0);
  const winner = (k) =>
    optionsFor(k,game).map((v) => ({ v, n: h.filter((x) => x.d[k] === v).length })).sort((a, b) => b.n - a.n)[0].v;
  const change = impacts.slice().sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))[0];
  const tip = change ? change.month - 1 - (exercise?.moves.length || 0) : null;
  const share = ratio(
    totalOf(h, (x) => x.owned),
    totalOf(h, (x) => x.owned + x.rented),
  );
  card = drawShareCard(
    {
      emoji: '',
      name: retry ? say('INFERENCE · повтор','INFERENCE · replay') : exercise ? 'INFERENCE · M' + (exercise.moves.length + 1) : 'INFERENCE',
      sub: 'AI Infrastructure Economics Simulator',
      verdict: game.cash < 0 ? score(game) ? say('Вынужденная продажа','Forced sale') : say('Банкротство','Bankruptcy')
        : say(`Месяцев — ${h.length}`,`${h.length} ${h.length===1?'month':'months'}`),
      hook1:
        (winner('portfolio') === 3
          ? say('Lite и Pro', 'Lite & Pro')
          : valueName('portfolio', winner('portfolio'))) +
        ' · ' +
        (winner('billing') ? say('результат + токены', 'outcome + token fees') : say('за токены', 'by token')) +
        ' · ' +
        rateText(share, 0) +
        say(' своих GPU', ' owned GPUs'),
      hook2: change
        ? (change.delta > 0 ? '+' : '') +
          usd(change.delta) +
          ' · M' +
          change.month +
          ' · ' +
          cardAction(change)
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
        say('Без прибыли', 'Break-even'),
        say('Убыток', 'Loss'),
        say('Ключевой ход', 'Key move'),
      ],
      button: say('Сыграть на том же рынке', 'Try the same market'),
      urlBold: '',
      urlNote: '',
    },
    window.innerWidth < 650,
  );
  const ctx = card.getContext('2d');
  const portrait = card.height > card.width;
  const x = portrait ? 540 : 456,
    w = portrait ? 970 : 690;
  const address = exercise
    ? say('Партия → Тренировки','Game → Practice') + ' · M' + (exercise.moves.length + 1)
    : webGame
    ? location.host + location.pathname
    : 'INFERENCE v' + rulesVersion() + ' · ' + say('Введи код в меню «Партия»', 'Enter the market code in Game');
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
  }
  byId('poster').appendChild(card);
  if (exercise || retry || !rankedEdition()) return;
  const finishedRun = game;
  lbMount({
    root: byId('lb'),
    t,
    money: (n) => usd(n,0),
    game: scoreTag(),
    line: gameLine(),
    myScore: score(game),
    submitted,
    seed: game.seed,
    onSubmitted: () => {
      if (game !== finishedRun) {
        if (retry?.origin === finishedRun) {
          retry.submitted = true;
          saveRun();
        }
        return;
      }
      submitted = true;
      saveRun();
    },
  });
}

function revealDecision() {
  const list = document.querySelector('.left-column');
  const current = list?.querySelector('.setting.attention');
  if (!current || !list.clientHeight) return;
  const frame = list.getBoundingClientRect();
  const box = current.getBoundingClientRect();
  if (box.top < frame.top + 10 || box.bottom > frame.bottom - 12) {
    list.scrollTop += box.top - frame.top - list.clientHeight * 0.35;
  }
}

function render() {
  view.offset = exercise?.moves.length || 0;
  view.origin = rematchBaseline();
  view.challenge=goalCaption();
  document.documentElement.classList.toggle('plant-root',!!game.foundry);
  document.body.classList.toggle('campus-mode',!!game.campus);
  document.body.classList.toggle('plant-mode',!!game.foundry);
  view.fork = retry?.free ? retry.month : 0;
  view.retryBanner = retryBanner() || (goal!=null && !game.done ? `<div class="race-goal">${say('Цель друга','Friend’s target')} · ${usd(goal,0)}</div>` : '');
  view.retryStart = game.month+1 === retry?.month;
  const prediction = game.done ? lastOf(game) : step(game, plan, true).report;
  const trading = game.exchange && !game.done;
  document.body.classList.toggle('xactive',!!trading);
  byId('game').classList.toggle('exchange',!!trading);
  const simple = (trading || guided) && !game.done;
  document.body.classList.toggle('is-planning', simple && !intro && !trading);
  if (game.campus) document.title = 'INFERENCE · ' + say('Экономическая игра об ИИ', 'Economic strategy game about AI');
  const firstScreen = trading && game.campus && intro && !exercise && !retry;
  byId('game').classList.toggle('first-open', !!firstScreen);
  document.body.classList.toggle('sheet-open', simple && !firstScreen && (!!view.sheet || (game.campus && view.side==='inspect')));
  byId('header').classList.toggle('story-header', game.done && tab === 'result');
  byId('header').hidden = byId('footer').hidden = simple;
  byId('game').classList.toggle('guided', simple);
  byId('game').classList.toggle('finished', game.done);
  const showEnd=game.done && !exercise && currentLab(game) && tab==='result' && !view.analysis;
  byId('game').classList.toggle('story-mode',showEnd);
  byId('header').classList.toggle('closing-nav',showEnd);
  if(firstScreen){
    byId('header').innerHTML=byId('footer').innerHTML='';
    byId('game').innerHTML=harborWelcome(prediction);
    mountHarbor();
    renderModal();
    return;
  }
  if(trading){
    const scrollers=['.xcontext','.xleft','.xright'];
    const offsets=scrollers.map(k=>document.querySelector(k)?.scrollTop||0);
    byId('header').innerHTML=byId('footer').innerHTML='';
    view.key=view.key||topic||(game.foundry?'overview':'seg0');
    if(view.key==='month'&&!game.month)view.key='seg0';
    byId('game').innerHTML=exchangeFloor(game,prediction,view,prior,view.retryBanner,getLang(),stored);
    mountHarbor();
    scrollers.forEach((k,i)=>{document.querySelector(k).scrollTop=(i!==1 && view.changed)?0:offsets[i]});
    const rail=document.querySelector('.xleft');
    rail.classList.toggle('xoverflow',rail.scrollHeight>rail.clientHeight+1);
    rail.scrollTop=offsets[1];
    if(game.foundry && view.changed && view.side==='inspect')document.querySelector('.xright').scrollTop=0;
    view.changed=false;
    renderModal();
    return;
  }
  if(showEnd){
    byId('header').innerHTML=headerHtml(prediction);
    byId('game').innerHTML=closingScene();
    mountHarbor();
    byId('footer').innerHTML=(stored?'':note(say('Не удалось сохранить игру.','Your game could not be saved.')))+
      `INFERENCE v${rulesVersion()} · ${button('rules',t('welcomeMore'),'small')}`;
    paintCard();
    renderModal();
    return;
  }
  if (simple) {
    topic = topicFor(game, prediction, topic);
    byId('header').innerHTML = byId('footer').innerHTML = '';
    const slots = ['.left-column', '.right-column'];
    const scroller = document.querySelector('.plan-scroll');
    const sameMonth = Number(scroller?.dataset.month) === prediction.month;
    const sameTopic = sameMonth && scroller.querySelector('.choice')?.dataset.current === topic;
    const scroll = sameTopic ? scroller.scrollTop : 0;
    const controlY = sameTopic ? scroller.querySelector('.quick-steps')?.getBoundingClientRect().top : null;
    const receiptOpen = sameMonth && scroller.querySelector('.receipt details')?.open;
    const groups = sameMonth && game.lab ? [...document.querySelectorAll('.left-column details[data-group-name][open]')].map(e=>e.dataset.groupName) : [];
    const offsets = slots.map((k) => document.querySelector(k)?.scrollTop || 0);
    const whyOpen = document.querySelector('.choice')?.dataset.current === topic && document.querySelector('.why-now')?.open;
    const stressOpen = document.querySelector('.stress')?.open;
    const expenseOpen = document.querySelector('.expenses')?.open;
    byId('game').innerHTML = intro
      ? briefing(game, prediction, goalCaption())
      : brief(game, prior, prediction, topic, stored, view);
    for(const group of groups){
      const expanded=document.querySelector(`.left-column details[data-group-name="${group}"]`);
      if(expanded)expanded.open=true;
    }
    if (whyOpen && document.querySelector('.why-now')) document.querySelector('.why-now').open = true;
    slots.forEach((k, i) => {
      const a = document.querySelector(k);
      if (a) a.scrollTop = i === 1 && !sameMonth ? 0 : offsets[i];
    });
    revealDecision();
    if (stressOpen && document.querySelector('.stress')) document.querySelector('.stress').open = true;
    if (expenseOpen && document.querySelector('.expenses')) document.querySelector('.expenses').open = true;
    const updated = document.querySelector('.plan-scroll');
    if (updated) {
      if (receiptOpen && updated.querySelector('.receipt details')) updated.querySelector('.receipt details').open = true;
      // Keep the row under the player's finger during consecutive +/- taps.
      if (sameTopic && (updated.querySelector('.quick-steps') || game.serviceMode && game.month===1)) {
        for (const style of ['tight','defer-plant','short-receipt','path-after'])
          updated.classList.toggle(style,scroller.classList.contains(style));
      } else fitForecast(updated);
      updated.scrollTop = scroll;
      if (controlY != null) {
        const control=updated.querySelector('.quick-steps');
        if (control) {
          const delta=control.getBoundingClientRect().top-controlY;
          if (scroll+delta<0) control.style.paddingTop=-(scroll+delta)+'px';
          updated.scrollTop=Math.max(0,scroll+delta);
        }
      }
    }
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
          game,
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
        'M' + game.month + ' · ' + say('прибыль к прогнозу', 'net income vs forecast'),
        signed(last.profit - surprise.profit),
      )
    : '';
  const left = game.done
    ? ''
    : game.serviceMode ? `<aside id="decisions">${leversRail(game,prediction,topic)}</aside>`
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
    `<div id="reports">${!game.done ? retryBanner() + (last && game.month > view.offset ? equityPanel(game,view.offset,false,rematchBaseline()) : '') : ''}${last && !actual && game.month > view.offset && !view.retryStart ? receipt(game, prior) : ''}${['result', 'archive'].includes(tab) ? '' : summary(r, base)}
    ${tabs(reportTabs, tab, 'tab')}${currentLab(game)&&game.done&&tab==='archive'?`<div class="row">${button('download')}${button('csv','CSV')}</div>`:''}${!actual && tab === 'load' ? twinHall(r, 'full') : ''}${detail}</div>${left}<div id="insights">${recap ? '<section class="panel">' + recap + '</section>' : ''}${directors(game.done ? game : before, r)}
    ${!actual ? forwardPanel(budget(game, plan), budget(game, {})) : ''}
    <section class="panel">${title(say('Экономика GPU·ч', 'Per GPU-hour'))}
    ${lineItem(t('revenue'), usd(r.revenueHour, 2))}${lineItem(t('cm'), usd(r.cmHour, 2))}
    ${lineItem(say('Облако · G1 экв.', 'Cloud · G1 equiv.'), usd(r.market.spot / r.market.speed, 2))}
    ${lineItem(say('Аренда · G1 экв.', 'Lease · G1 equiv.'), usd(r.market.rent / r.market.speed, 2))}
    ${note(say('За аренду платишь круглосуточно, даже в простое.', 'Lease payments continue when GPUs sit idle.'))}</section></div>`;
  for (const node of document.querySelectorAll('[data-policy]')) {
    const key = node.dataset.policy;
    syncPolicy(document, { key, policy: optionsFor(key,game).map((v) => ({ v, note: '' })) }, plan[key], tx);
    node
      .querySelectorAll('button')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.classList.contains('active'))));
  }
  byId('footer').innerHTML =
    (stored
      ? ''
      : note(say('Не удалось сохранить игру. Не закрывай вкладку.', 'Couldn’t save. Keep this tab open.'))) +
    `<div class="row">INFERENCE v${rulesVersion()} · ${t('code')} ${game.seed} ${button('rules', t('welcomeMore'), 'small')} ${button('records', t('records'), 'small')}</div>${note(t('helpAuthor'))}`;
  inspectReturn();
  if (byId('decision-review')) showReview(game);
  paintCard();
  paintTrends();
  renderModal();
}

function renderModal() {
  const box = byId('overlay');
  let resume='';
  if(game.exchange && modal==='menu'){
    try{
      const data=JSON.parse(localStorage.getItem(game.campus?'inference-v13':game.foundry?'inference-v12':'inference-v11.1'));
      const prev=data?.log&&readRun(data.log);
      if(prev && !prev.done && prev.seed!==game.seed)resume=`<a class="btn" href="?${game.campus?'v13':game.foundry?'v12':'v112'}=1&amp;lang=${getLang()}">${say('Продолжить ','Resume ')}${game.campus?'13.0':game.foundry?'12.0':'11.2'} · ${safeGameCode(prev.seed)} M${prev.month+1}</a>`;
    } catch { /* leave earlier saves untouched */ }
  }
  const versionQuery='lang='+getLang()+'&amp;code='+encodeURIComponent(game.seed);
  box.hidden = !modal;
  for (const id of ['game', 'header', 'footer']) byId(id).inert = !!modal;
  if (!modal) {
    box.innerHTML = '';
    return;
  }
  let body = '';
  if(modal==='ledger'){
    body=exchangeReports(game,view);
  } else if (modal === 'room') {
    body = roomPanel(step(game, draftPlant, true).report, hall, game);
  } else if (modal === 'funding') {
    body = purchasePanel(game, plan, fundSize);
  } else if (modal === 'topics') {
    body =
      title(say('Что изменить в этом месяце?', 'What do you want to change?')) +
      topicMenu(game, step(game, plan, true).report);
  } else if (modal === 'menu' && exercise) {
    body = title(say('Практика','Practice') + ' · M' + (exercise.moves.length + 1)) + note(say('Тренировка не влияет на основную партию и рекорды.','Practice leaves your save and scores intact.')) + button('replay');
  } else if (modal === 'menu') {
    body =
      title(t('code') + ' · ' + game.seed) +
      (game.campus && !game.done && !retry ? button('firstShow',say('Как играть','How to play')) : '') +
      note(
        say(
          'Код задаёт внешние условия рынка. Конкуренты реагируют на твои решения.',
          'The market code fixes external conditions. Competitors respond to your decisions.',
        ),
      ) +
      `<div class="row"><input id="seed" maxlength="64" aria-label="${t('code')}" placeholder="${t('code')}" value="${game.month ? '' : game.seed}">${button('newGame', t('newGame'), 'primary')}</div>
      <div class="row">${button('weekly', say('Рынок недели', 'Weekly challenge') + ' · ' + challengeCode())}${button('replay')}</div>
      <div class="row">${resume}${game.campus?`<a class="btn" href="?v13=1&amp;${versionQuery}">13.0</a>`:game.foundry?`<a class="btn" href="?${versionQuery}">INFERENCE 14</a>`:''}${(game.foundry?`<a class="btn" href="?v12=1&amp;${versionQuery}">12.0</a><a class="btn" href="?v112=1&amp;${versionQuery}">11.2</a>`:`<a class="btn" href="?${versionQuery}">INFERENCE 14</a>`)}<a class="btn" href="?${game.lab&&!game.legacy11?'neo=1&amp;':'v112=1&amp;'}${versionQuery}">${game.lab&&!game.legacy11?say('Открыть 10.1','Open 10.1'):'INFERENCE · 11.2'}</a>
      ${game.lab && !game.legacy11?`<a class="btn" href="?lab11=1&amp;${versionQuery}">11.0</a>`:''}
      ${game.neo?`<a class="btn" href="?classic=1&amp;${versionQuery}">9.4.1</a>`:''}
      ${game.neo && hasPilot()?`<a class="btn" href="?pilot=1&amp;${versionQuery}">${say('Продолжить 10.0','Resume 10.0')}</a>`:''}</div>
      <details class="practice-list"><summary>${say('Тренировки без зачёта','Practice rounds')}</summary>
        <a class="btn" target="_blank" rel="noopener" href="?practice=13&amp;lang=${getLang()}">M13 · ${say('Меньше GPU или кредит?', 'Fewer GPUs or a loan?')} ↗</a>
        <a class="btn" target="_blank" rel="noopener" href="?practice=28&amp;lang=${getLang()}">M28 · ${say('Из чего складывается счёт за облако?', 'What’s on the cloud bill?')} ↗</a>
        <a class="btn" target="_blank" rel="noopener" href="?practice=29&amp;lang=${getLang()}">M29 · ${say('Цена или новые GPU?', 'Reprice or expand?')} ↗</a>
        <a class="btn" target="_blank" rel="noopener" href="?practice=31&amp;lang=${getLang()}">M31 · ${say('Купить или арендовать?', 'Buy or lease?')} ↗</a>
        ${note(say('Тренировка откроется в новой вкладке. Твоя партия и рекорды сохранятся.', 'Practice opens in a new tab and keeps your save and scores intact.'))}</details>
      <div class="row"><input id="invite" readonly aria-label="${t('code')}" value="${gameUrl().replace(/&/g, '&amp;').replace(/"/g, '&quot;')}">${button('invite', inviteText())}</div>
      <div class="row">${game.exchange&&rankedEdition()?button('records',say('Рейтинг и рекорды','Leaderboard & records')):button('records')}${button('rules', t('welcomeMore'))}${button('lang', langName())}
      ${window.__homeUrl ? `<a class="btn" href="../../index.html">${say('Все игры', 'All games')}</a>` : ''}</div>`;
  } else if (modal === 'records') {
    const rows = loadRecords(recordKey());
    body =
      (lbEndpoint() && rankedEdition() && !exercise ? title(t('lbTitle')) + '<div id="top"></div>' : '') +
      title(say('Рекорды на устройстве','On this device')) +
      (rows.length
        ? gridTable(
            [t('code'), t('month'), t('equityValue')],
            rows.map((x) => [safeGameCode(x.seed), num(Number(x.turns)), usd(Number(x.score))]),
          )
        : note(say('Заверши первую партию.', 'Finish a run to set a record.')));
  } else if (game.exchange) {
    body=title(say('36 месяцев на рынке ИИ','36 months in AI'))+
      (game.campus && !game.done && !exercise && !retry ? button('firstShow',say('Как играть','How to play')) : '') +
      note(say('Цель — поднять стоимость собственного капитала. Клиенты платят за токены. Расходы зависят от времени на GPU, включая повторы и проверку. Плата за аренду идёт и ночью, даже без заказов.','Grow the equity value of your company. Customers pay for tokens. GPU time includes retries and verification. Leases cost money even when the GPUs sit idle.'))+
      note(game.campus?say('Сверху — спрос по клиентам. Снизу — работа своих GPU, аренды и облака, штриховка — отказы. Черта внизу отмечает мощность парка, пунктир сверху — спрос до правок. Обе шкалы в эквиваленте G1. Цвет клиента не привязан к типу машин. При сравнении сначала вернись к плану. Для отмены открой «Правки».','The top bar shows demand by customer. The lower bar shows owned, leased and cloud work, with hatching for rejected demand. The solid line marks fleet capacity and the dashed line shows demand before edits. Both use G1 equivalents. No customer has dedicated machines. Return to the plan before closing. Use Edits to undo changes.'):say('Цвета на карте показывают, кто занял GPU. Полосы за белой чертой — облако и отказы. Нажми на время суток или группу клиентов, чтобы проверить загрузку и цены.','Colors show who uses the GPUs. Past the white line are cloud work and lost orders. Select a time slot or a customer group for usage and pricing.'))+
      (game.campus?note(say('Одна команда внедряет проекты по очереди. Новая заявка идёт первой. Проверки учитывают услуги последних трёх месяцев, текущий план и оплаченные GPU. Подготовку к миграции можно начать за три месяца до выхода модели. После выхода нужен хотя бы месяц на проверку весов.','One team deploys projects in sequence, newest first. Testing covers the last three months of service, your draft and hardware orders. Migration prep opens three months before release. Testing the released weights takes at least one month.')):game.foundry?note(say('У тебя одна команда интеграции. Каждый новый проект идёт первым и сдвигает остальные. Время на проверки зависит от парка и услуг за последние три месяца. В «Следе решений» можно сравнить бизнес с тем же рынком без одной правки.', 'One team integrates all releases. Starting a project pushes existing work back. Testing depends on your hardware and services over the last three months. Decision history replays the same market without one edit.')):'')+
      note(say('Сравни сроки поставки и разработки с календарём рынка. Объём рынка — оценка всех заказов у всех поставщиков. Твоя доля зависит от цены, скорости и качества. Сценарии спроса помогают оценить риск. Денег не хватит — придётся продать компанию.','Compare lead times with the market calendar. Market size estimates orders across all providers. Price, speed and quality affect your share. Stress-test cash against different demand levels. Running out of cash forces a sale.'))+
      note(say('За месяц можно менять несколько условий. Тарифы и лимиты сохраняются. Оформляй новые закупки, аренду и разработки по мере необходимости. После хода нажми на результат, чтобы сравнить его с прежним планом на том же рынке.','Change several terms in a month. Rates and limits carry over. Place new orders for GPUs, leases and engineering as needed. After closing, select the result to compare plans in the same market.'));
  } else {
    body = game.serviceMode && game.month<6 ?
      title(t('welcomeMore')) + note(t('welcomeGoal')) +
      note(say('GPU выполняют заказы. Их свободное время сгорает. За лимит облака платишь даже при простое, за работу — по часам. Сравни, сколько выручки спасёшь и что останется от неё после расходов.',
        'Unused GPU time expires. You pay to keep cloud GPUs available, plus an hourly rate for use. Compare recovered sales with what you keep after costs.')) +
      note(game.neo?say('Твой неоклауд продаёт доступ к модели через API. При перегрузке можно докупить часы в другом облаке. Скорость ответа, надёжность и качество модели определяют, какие ещё услуги можно предложить.', 'Your cloud serves model requests over an API. When traffic peaks, you can buy GPU hours from another provider. Latency, reliability and model quality determine which services you can offer.'):say('Клиенты судят о сервисе по числу успешно решённых задач. Когда у тебя появится спрос от нового сегмента, решишь, стоит ли содержать команду для него.',
        'Customers look at how many tasks you’ve solved. When a new market opens up, you decide whether to pay for a team to support it.')) +
      (game.month ? note(say('Цены и лимиты действуют, пока ты их не изменишь. В месяц можно принять несколько решений.', 'Prices and caps stay in effect until changed. You can combine decisions each month.')) : '') :
      title(t('welcomeMore')) +
      [
        t('welcomeRole') + ' ' + t('welcomeGoal'),
        ...(game.neo?[say('В «Парке» видны свободные места, сроки аренды и условия запуска новых услуг. Сверх первых восьми собственных GPU оплачиваешь стойки на 16 мест с момента поставки. Даже за неполную стойку платишь целиком.', 'Open Fleet to check rack space, lease expirations and service requirements. Beyond your first eight GPUs, you pay for entire 16-GPU racks from delivery, even if some slots are empty.')]:[]),
        say('Время GPU нельзя накопить. За свои и арендованные GPU платишь даже ночью. В облаке оплачиваешь готовность и часы использования, в том числе резерв от очередей. На графиках G1 — мощность одного GPU первого поколения.',
          'Unused GPU time expires. Owned and leased GPUs cost money even when idle. In the cloud, you pay a standby fee and an hourly rate, including capacity held to prevent queues. G1 is the capacity of one first-generation GPU.'),
        say(
          'Один ход — месяц. В «Решениях» можно менять несколько параметров за ход. Синим отмечен открытый вопрос, жёлтым ромбом — что ещё стоит проверить, зелёным — твои изменения.',
          'Each turn covers one month. Edit as many settings as you like in Decisions. Blue marks the open question. The amber diamond suggests another angle to check. Green marks your edits.',
        ),
        say(
          'Спрос может отличаться от прогноза. После хода сравни прибыль с прогнозом, а эффект решения — с альтернативным планом на том же рынке.',
          'Demand can differ from the forecast. After each turn, compare net income with the forecast and your decision with the alternative under the same conditions.',
        ),
        say(
          'Цены и настройки действуют до следующей правки. Заказы размещаешь один раз. Аренда действует год, контракт — полгода, кредит — до погашения. За сопровождение проекта платишь после запуска.',
          'Prices and settings carry over. Orders are one-time commitments. Leases last a year, contracts six months, and loans until repayment. Project maintenance starts at launch.',
        ),
        say(
          'В «Двух решениях» выбери один из четырёх планов или сравни любые два без изменения настроек. Подсказка о стоимости появляется, когда максимум прибыли и максимум стоимости дают разные планы.',
          'Combine shows four plans. Select a row to apply it or compare any two without changing your settings. An amber prompt flags cases where the most profitable plan produces less equity value.',
        ),
        say(
          'Корпоративные клиенты платят через два месяца, кроме аванса за резерв. За задачи агентов деньги поступают через месяц. Если на счёте минус, компанию продадут за 28% стоимости операций. К этой сумме прибавят деньги и дебиторскую задолженность и вычтут долг.',
          'Enterprise payments arrive two months later, except for prepaid capacity. Agent workloads pay after one month. Negative cash forces a sale at 28% of enterprise value, plus cash and receivables less debt.',
        ),
        say(
          'Твой результат — стоимость собственного капитала. В оценке у среднего EBIT за 6 и 12 месяцев равный вес. В «Окупаемости» сравни запуск проекта с отказом или отсрочкой на месяц.',
          'Your score is equity value. The valuation gives equal weight to average EBIT over six and twelve months. Payback compares investing now with skipping the investment or waiting one month.',
        ),
      ]
        .map(note)
        .join('') +
      note(t('helpAuthor')) +
      (window.__homeUrl
        ? `<a href="../../docs/inference/${getLang() === 'en' ? 'en/' : ''}economics.html" target="_blank" rel="noopener">${say('Формулы и источники', 'Formulas and sources')} ↗</a>`
        : '');
  }
  box.innerHTML = `<section class="panel dialog${modal === 'ledger'?' xledger':''}${modal === 'funding' ? ' funding-dialog' : ''}" role="dialog" aria-modal="true" aria-label="INFERENCE"><div class="between"><b>INFERENCE</b>${button('close', t('close') + ' ×', 'small')}</div>${body}</section>`;
  if (rankedEdition() && !exercise && modal === 'records' && lbEndpoint())
    lbMount({ root: byId('top'), game: scoreTag(), t, money: (n) => usd(n,0), viewOnly: true, seed: game.seed });
  box.querySelector('button').focus();
}

// Same anonymous funnel as the other four games. The seed only deduplicates
// locally. A restored save, practice round or assisted run adds no new start.
function markRun(milestone) {
  if (!rankedEdition() || retry || exercise || !lbEndpoint() || !webGame ||
      ['localhost','127.0.0.1','[::1]'].includes(location.hostname)) return;
  markMilestone('INFERENCE', milestone, game.neo ? edition(game)+':'+game.seed : game.seed);
}

function advance() {
  if (game.done) return;
  prior = game;
  game = step(game, plan).state;
  if (!exercise && !retry && game.month === 1) markWeeklyPlayed(scoreTag(), game.seed);
  if (game.month === 5) markRun('turn5');
  if (game.done) markRun('finale');
  plan = decisionsFor(game);
  topic = null;
  view = { ...(game.exchange&&{key:game.foundry?'overview':view.key,profile:view.profile,changed:true}),unit: view.unit, segment: view.segment, pane: view.pane, metric: view.metric, measure: view.measure, horizon: view.horizon };
  actual = game.done;
  tab = game.done ? 'result' : 'load';
  if (!exercise && !retry && game.done) addRecord(recordKey(), { seed: game.seed, score: score(game), turns: game.month, line: gameLine() });
  saveRun();
  render();
  window.scrollTo(0, 0);
}
function revise(key, v) {
  if (game.done || !available(game,key)) return;
  if (view.pane === 'investments') view.pane = 'scenarios';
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
  const x = game.campus && b.classList.contains('plant14') ? {x:siteHit(b,e)} : b.dataset;
  if(game.exchange && !game.done){
    if(game.campus && x.scene){
      if(x.scene==='plan'&&(view.key?.startsWith('trace-')||view.key==='month')){view.key='overview';view.side=''}
      if(x.scene==='base'&&view.focus==null&&view.slot==null){view.key='edits';view.changed=true}
      if(x.scene==='last'&&!view.trace&&view.focus==null&&view.slot==null){view.key='month';view.changed=true}
      if(x.scene==='plan'&&view.scene==='base'&&view.key==='edits'){view.key='overview';view.side=''}
      view.scene=x.scene;
      if(x.scene==='plan'||x.scene==='base')view.trace=null;
      render();return;
    }
    if(x.jump12){
      const rail=b.closest('.xleft');
      const target=rail.querySelector('section [data-x="'+x.jump12+'"]');
      if(target)rail.scrollTop+=target.getBoundingClientRect().top-rail.getBoundingClientRect().top-rail.querySelector('.xrail').offsetHeight-6;
      return;
    }
    if(x.period12||x.report12){
      if(x.period12)view.period=Number(x.period12);
      if(x.report12)view.report=x.report12;
      renderModal();return;
    }
    if(x.x || x.xset || x.profile12 || x.drill==='value'){
      const k=x.x||x.xset||x.drill;
      const mobile=matchMedia('(max-width: 1039px)').matches;
      if(k==='reports'){
        modal='ledger';view.period=game.month;
        renderModal();return;
      }
      if(k==='dismiss'){
        view.side='';
        if(game.campus && !game.month && ['burst','rent','output'].includes(view.key)){
          view.key='overview';
          view.changed=true;
        }
        render();return;
      }
      if(game.campus){
        if(!view.side&&k===view.key&&(b.classList.contains('shift14')||b.classList.contains('source14'))){
          view.slot=null;view.focus=null;view.key='overview';view.changed=true;render();return;
        }
        if(k?.startsWith('trace-')){view.trace=k.slice(6);view.scene='last';view.focus=null;view.slot=null}
        else if(k==='month'&&game.month){view.trace=null;view.scene='last';view.focus=null;view.slot=null}
        else if(/^seg[0-4]$/.test(k)){view.focus=+k[3];view.slot=null}
        else if(/^slot[0-3]$/.test(k)){view.slot=+k[4];view.focus=null}
        else if(k!=='reports'){
          if(k!=='trail'){view.scene='plan';view.trace=null;}
          view.focus=null;view.slot=null;
        }
        if(x.xset){view.scene='plan';view.trace=null;}
      }
      if(k==='edit'){view.side='edit';render();return;}
      if(k?.startsWith('undo:')){
        const name=k.slice(5);
        revise(name,decisionsFor(game)[name]);return;
      }
      if(game.foundry && !game.campus && /^slot[0-3]$/.test(k)){
        const index=+k[4];
        if(mobile && b.classList.contains('xzone') && index!==view.slot){
          view.slot=index;render();return;
        }
        view.slot=index;
      }
      if(x.profile12){view.profile=x.profile12;render();return}
      view.changed=view.key!==k||!!(game.foundry&&x.xset==='project');
      view.key=k;
      view.side=(game.campus ? matchMedia('(max-width: 899px)').matches : mobile) ? (b.classList.contains('xstep')?'edit':'inspect') : '';
      if(game.campus && ['edit','dismiss'].includes(k))view.side='';
      if(x.xset){
        const d=decisionsFor(game,{...plan,[k]:Number(x.v)});
        plan=step(game,d,true).report.d;
        saveRun();
      }
      render();return;
    }
  }
  if (x.bench !== undefined) {
    view.bench=x.bench;
    render();
    if(x.bench)document.querySelector('.lab-panel')?.scrollIntoView({block:'nearest'});
    return;
  }
  if (x.terminal !== undefined) {
    Object.assign(view,{horizon:6,measure:'value'});
    x.drill='scenarios';
  }
  if (x.top !== undefined) {
    document.querySelector('.plan-scroll')?.scrollTo(0,0);
    window.scrollTo(0, 0);
    return;
  }
  if (x.retain !== undefined) {
    inspectReturn(x.retain);
    return;
  }
  if (x.action==='rematch' && game.done && currentLab(game) && !exercise) {
    const fork=rematchChoice(game);
    const start=replay(game,game.history.slice(0,fork.month-1).map(x=>x.d));
    retry={origin:retry?.origin || game, rival:retry ? game : null, month:fork.month, free:true, submitted:retry?.submitted??submitted};
    other=rematchBaseline();
    submitted=false;
    loadPosition(start,decisionsFor(start),fork.key);
    return;
  }
  if (x.action==='another' && game.done && currentLab(game)){
    begin(anotherMarket(game).code,true);
    return;
  }
  if (x.action==='poster' && game.done) {
    const box=document.querySelector('.poster-wrap');
    view.poster=box.hidden;
    box.hidden=!view.poster;
    if(view.poster)jumpTo('poster');
    return;
  }
  if(['analysis','reports','endStory'].includes(x.action) && game.done){
    tab=x.action==='reports'?'archive':'result';
    view={analysis:x.action==='analysis'};
    actual=true;
    render();
    window.scrollTo(0,0);
    return;
  }
  if (x.restart) {
    const pick = reviews.get(game)?.best.get(x.restart);
    if (!pick?.valid || !game.done) return;
    const pos = restartAt(game,pick);
    retry = { origin: retry?.origin || game, month: pick.month, suggested: pick.run,
      submitted: retry?.submitted ?? submitted };
    other = retry.origin;
    submitted = false;
    loadPosition(pos.game, pos.plan, pos.topic);
    return;
  }
  if (x.action === 'restoreRun' && retry) {
    const { origin, submitted: sent } = retry;
    other = game;
    retry = null;
    submitted = sent;
    loadPosition(origin);
    return;
  }
  if (x.action === 'suggested' && retry?.suggested && !game.done) {
    const next = retry.suggested.history[game.month];
    if (next) {
      plan = step(game, next.d, true).report.d;
      view = {};
      actual = false;
      saveRun();
      render();
    }
    return;
  }
  if (x.experiment || x.revisit !== undefined || x.original !== undefined) {
    view.alternative = x.experiment ? reviews.get(game).best.get(x.experiment).run : x.revisit !== undefined
      ? policyWindow(game, revisitPolicy(game), Number(document.querySelector('[data-until]').value)).run
      : null;
    tab = 'compare';
    view.metric = 'equityValue';
    render();
    jumpTo('reports');
    if (view.alternative) byId('first-difference')?.click();
    return;
  }
  if (x.payback !== undefined) {
    tab = 'archive';
    view = { ...view, fact: true, month: game.month, pane: 'investments' };
    render();
    jumpTo('reports');
    return;
  }
  if (x.marketPick || x.drill || x.period || x.pick || x.pane || x.fleet || x.drivers || x.factLedger !== undefined)
    view.pair = null;
  if (x.marketPick) {
    topic = topicFor(game, step(game, plan, true).report, x.marketPick);
    if (topic !== x.marketPick && x.marketPick === 'project') topic = 'input';
    view.optionKey = topic;
    if (topic === 'portfolio') view.segment = null;
    view.pane = 'scenarios';
    view.sheet = x.marketPick === 'billing' ? 'right' : '';
    view.fact = false;
    saveRun();
    render();
    return;
  }
  if (x.journal) {
    if (game.done) tab = 'archive';
    else guided = true;
    const eventMonth = Number(x.journal);
    const launch =
      game.projects.some((p) => p.start === eventMonth) ||
      (eventMonth > 1 && game.fleet.some((f) => f.start === eventMonth));
    view = {
      ...view,
      fact: true,
      month: eventMonth,
      investment: null,
      pane: launch
        ? 'investments'
        : {
            equityValue: 'value',
            cash: 'cash',
            tasks: 'flow',
            loss: 'flow',
            cmHour: 'unit',
            cloudCost: 'pnl',
          }[view.metric || 'equityValue'] || 'effect',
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
    if (view.sheet === 'left') revealDecision();
    document.body.classList.toggle('sheet-open', !!view.sheet);
    paintTrends();
    return;
  }
  if (x.capital !== undefined && !game.done) {
    const { earnings, worth } = agendaFor(game).conflict;
    const pair = earnings && earnings.key !== worth.key
      ? [earnings, worth].map(({ key, value }) => [key, value]) : null;
    Object.assign(view, { pair, bridge: null, optionKey: worth.key, measure: 'value',
      pane: 'scenarios', fact: false, sheet: 'right', horizon: 6 });
    render();
    document.querySelector('.right-column').scrollTop = 0;
    return;
  }
  if (x.measure === 'value' || x.measure === 'profit') {
    view.measure = x.measure;
    render();
    document.querySelector('[data-measure][aria-pressed=true]')?.focus({ preventScroll: true });
    return;
  }
  if (x.funding !== undefined && !game.done) {
    fundSize = plan.buy || 32;
    modal = 'funding';
    renderModal();
    return;
  }
  if (x.order !== undefined && modal === 'funding' && !game.done) {
    modal = '';
    view.pair = null;
    plan.loan = Number(x.borrow);
    topic = 'buy';
    revise('buy', Number(x.order));
    document.querySelector('[data-funding]')?.focus({ preventScroll: true });
    return;
  }
  if (x.route !== undefined && !game.done) {
    view.pair = null;
    revise('portfolio', Number(x.route));
    document.querySelector('.quotes [aria-pressed=true]')?.focus({ preventScroll: true });
    return;
  }
  if (x.pairOpen !== undefined && !game.done) {
    const agenda = agendaFor(game);
    const focus = b.closest('.ledger') ? view.optionKey || topic : topic;
    const companion = focus === agenda.primary ? agenda.secondary : agenda.primary;
    const r = step(game, plan, true).report;
    view.bridge = null;
    view.pair = trialPair(game, r, focus, companion);
    Object.assign(view, { pane: 'scenarios', fact: false, sheet: 'right', horizon: 6 });
    render();
    document.querySelector('.right-column').scrollTop = 0;
    return;
  }
  if (x.pairClose !== undefined) {
    view.pair = null;
    render();
    return;
  }
  if (x.applyPair !== undefined && view.pair && !game.done) {
    const mask = Number(x.applyPair);
    view.pair.forEach(([k, v], i) => { plan[k] = mask & (1 << i) ? v : game.policy[k] ?? 0; });
    saveRun();
    render();
    document.querySelector('[data-apply-pair="'+mask+'"]')?.focus({ preventScroll: true });
    return;
  }
  if (x.horizon) {
    view.bridge = null;
    view.horizon = Number(x.horizon);
    render();
    document.querySelector('[data-horizon][aria-pressed=true]')?.focus({ preventScroll: true });
    return;
  }
  if (x.try && !game.done) {
    topic = x.try;
    view.optionKey = null;
    revise(topic, Number(x.option));
    return;
  }
  if (x.pane || x.period || x.month || x.drill || x.drivers || x.factLedger !== undefined) {
    if (x.pane) {
      if (x.pane === 'scenarios' && view.pane === 'investments' && !game.done) {
        view.fact = false;
        view.month = null;
      }
      view.pane = x.pane;
      view.investment = null;
    }
    if (x.pane === 'investments' && !view.fact && !game.done && game.month) {
      view.fact = true;
      view.month = null;
    }
    if (x.month) {
      view.optionKey = null;
      view.month = Number(x.month);
      view.investment = null;
      view.comparison = null;
    }
    if (x.drill) {
      if (!game.done && !guided) {
        guided = true;
        actual = false;
      }
      view.optionKey = null;
      view.pane = x.drill;
      view.investment = x.investment;
      view.sheet = 'right';
      view.month = null;
      view.fact = (['value', 'investments'].includes(x.drill) || x.closed !== undefined) && !!game.month;
      view.comparison = null;
    }
    if (x.period) {
      view.optionKey = null;
      view.month = null;
      view.fact = x.period === 'fact';
      if (!view.fact && view.pane === 'investments') view.pane = 'scenarios';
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
  if (x.pick && game.serviceMode && !guided && !game.done) { guided=true; actual=false; }
  if (x.pick) {
    if (view.pane === 'investments') view.pane = 'scenarios';
    topic = x.pick;
    if(x.testlab!==undefined)view.bench='mix';
    view.optionKey = null;
    view.sheet = '';
    view.fact = false;
    view.comparison = null;
    saveRun();
    render();
    window.scrollTo(0, 0);
    if(x.testlab!==undefined)document.querySelector('.lab-panel')?.scrollIntoView({block:'nearest'});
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
    const target = x.adjust
      ? document.querySelector(`.quick-steps [data-adjust="${x.adjust}"]:enabled`) || byId('guide-choice')
      : document.querySelector(`[data-policy="${key}"] [aria-pressed=true]`);
    target?.focus({ preventScroll: true });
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
    if (tab === 'result') {view.month = null; view.analysis=false;window.scrollTo(0,0);}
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
  if (game.campus && !game.done && !exercise && !retry) {
    if (action === 'firstShow') {
      modal = '';
      intro = true;
      render();
      window.scrollTo(0,0);
      byId('first-title').focus({preventScroll:true});
      return;
    }
    if (intro && action === 'firstMap') {
      intro = false;
      modal = '';
      // Starting a game opens the draft. Only closing M1 counts as a turn.
      saveRun();
      render();
      window.scrollTo(0,0);
      const target = document.querySelector(view.side === 'inspect' ? '.inspector14 .xcontext' : '.mast14');
      if (target) { target.tabIndex = -1; target.focus({preventScroll:true}); }
      return;
    }
  }
  if (action === 'world') {
    jumpTo('lb');
    byId('lb-name')?.focus({preventScroll:true});
    return;
  }
  if (['rules', 'records', 'menu', 'topics', 'close'].includes(action)) {
    modal = action === 'close' ? '' : action;
    renderModal();
    return;
  }
  if (action === 'start') {
    if (intro && !game.month) markRun('start');
    intro = false;
    if (exercise && game.month === exercise.moves.length && game.seed === exercise.seed) {
      if (exercise.pair) {
        view = { pane: 'scenarios', sheet: 'right', pair: exercise.pair.map((x) => x.slice()) };
      } else if (exercise.topic === 'buy') {
        fundSize = exercise.plans[1].buy;
        modal = 'funding';
      }
    }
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
  if (action==='inspect' && game.serviceMode && !game.done) {
    Object.assign(view,{pane:'effect',fact:true,sheet:'right',month:null,comparison:null,pair:null});
    render();
    return;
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
            outlook: 'market',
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
  if(action==='play'&&game.campus&&view.scene&&view.scene!=='plan'){
    view.scene='plan';view.trace=null;view.side='';render();return;
  }
  if (action === 'reset') {
    if(game.campus)Object.assign(view,{scene:'plan',key:'overview',side:'',focus:null,slot:null,trace:null});
    view.fact = false;
    view.comparison = null;
    plan = decisionsFor(game);
    actual = false;
    saveRun();
    render();
  }
  if (action === 'play') {if(game.exchange && !game.month)markRun('start');advance()}
  if (['newGame', 'replay', 'weekly'].includes(action)) {
    if (exercise) {
      if (game.done || confirm(say('Вернуться к началу упражнения?', 'Restart this exercise?'))) location.reload();
      return;
    }
    if (
      !game.done &&
      game.month &&
      !confirm(say('Начать заново и заменить текущую партию?', 'Start over and replace this run?'))
    )
      return;
    const invite=game.exchange && action==='newGame' && byId('seed')?.value.trim().match(/^([^~]+)~([0-9]{1,15})$/);
    if(invite&&safeGameCode(invite[1])===invite[1]){
      const url=new URL(location.href);
      url.searchParams.set('lang',getLang());
      url.searchParams.set('code',invite[1]);
      url.searchParams.set(game.campus?'v14':game.foundry?'v13':'v12','1');
      url.searchParams.set('target',invite[2]);
      location.href=url.href;
      return;
    }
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
  if (action === 'share') {
    const link=currentLab(game)?contestUrl(game):gameUrl();
    const challenge = currentLab(game) ? say(
      `Моя компания в INFERENCE · ${fullValue(game)}. Сможешь обойти меня на этом рынке?`,
      `My INFERENCE company finished at ${fullValue(game)}. Can you beat me on the same market?`)+'\n'+link : link;
    const status=await shareCardImage(card,'inference-'+game.seed+'.png',challenge);
    if(status==='saved')b.textContent=say('PNG сохранён','PNG saved');
  }
  if (action === 'copy' || action === 'invite' || action === 'challengeLink') {
    const field = byId(
      action === 'copy' ? 'result-line' : action === 'challengeLink' ? 'result-url' : 'invite',
    );
    if (action==='challengeLink' && currentLab(game) && !exercise) {
      try {
        await navigator.clipboard.writeText(contestUrl(game));
        b.textContent=game.exchange&&!webGame?say('Код скопирован','Code copied'):say('Ссылка скопирована','Link copied');
        return;
      } catch {
        const panel=document.querySelector('.poster-wrap');
        if(panel){panel.hidden=false;view.poster=true;}
        field.scrollIntoView({block:'center'});
      }
    }
    field.select();
    try {
      await navigator.clipboard.writeText(field.value);
      b.textContent = '✓';
    } catch {
      if (document.execCommand('copy')) b.textContent = '✓';
    }
  }
}

// Track the usable height as browser controls move, including in older WebKit.
// Pinch zoom should magnify the page without resizing the decision layout.
// Fit the decision before the dock. On shorter screens, move secondary
// information below the forecast or into the existing receipt details.
function fitForecast(plan) {
  const forecast = plan?.querySelector('.profit-explain[data-drivers=plan]') || plan?.querySelector('.outlook');
  const receipt = plan?.querySelector('.receipt');
  if (!forecast || !receipt || receipt.querySelector('details[open]')) return;
  const reserve = plan.querySelector('.job-preview,.bench-head')?51:(plan.querySelector('.quick-steps') || plan.closest('.follow')) && !plan.querySelector('.profit-explain[data-drivers=plan]') ? 45 : 0;
  const crowded = () => forecast.getBoundingClientRect().bottom + 4 + reserve >
    plan.getBoundingClientRect().top + plan.clientHeight + plan.scrollTop;
  plan.classList.remove('tight','defer-plant','short-receipt','path-after');
  for (const style of ['tight','defer-plant','short-receipt','path-after']) {
    if (!crowded()) break;
    if (style==='path-after') {
      if(plan.dataset.race==='true')break;
      // Only move the full chart below the decision if the four main
      // figures themselves would be outside the usable viewport.
      const strip=plan.querySelector('.outlook');
      if (!strip || strip.getBoundingClientRect().bottom+3+(plan.querySelector('.job-preview,.bench-head')?51:0)<=
        plan.getBoundingClientRect().top + plan.clientHeight + plan.scrollTop) break;
    }
    plan.classList.add(style);
  }
}

function syncViewportHeight() {
  const visual = window.visualViewport;
  if (visual && Math.abs(visual.scale - 1) > 0.01) return;
  const height = Math.floor(visual?.height || window.innerHeight);
  if (height > 0) document.documentElement.style.setProperty('--screen-height', height + 'px');
  fitForecast(document.querySelector('.plan-scroll'));
  const rail=document.querySelector('.xfloor .xleft');
  if(rail)rail.classList.toggle('xoverflow',rail.scrollHeight>rail.clientHeight+1);
}

export function init(lesson = null) {
  syncViewportHeight();
  window.addEventListener('resize', syncViewportHeight);
  window.visualViewport?.addEventListener('resize', syncViewportHeight);
  const practice = new URLSearchParams(location.search).get('practice');
  exercise = lesson || lessons.find(x => String(x.moves.length + 1) === practice) || null;
  setStrings(STRINGS);
  setLang(detectLang());
  const seed = urlGameCode();
  goal=readGoal(seed);
  let saved = null;
  try {
    const data = exercise ? null : JSON.parse(localStorage.getItem(saveKey()));
    if (data) {
      saved = readRun(data.log, seed);
      if ('v'+edition(saved)!==slot()) throw Error('Wrong save slot');
      if (data.retry) {
        const {origin, suggested, month, submitted: sent} = data.retry;
        const original = readRun(origin,saved.seed);
        const free=data.retry.free===true;
        const recommendation = free ? null : readRun(suggested,saved.seed);
        if (edition(original)!==edition(saved) || !original.done || !Number.isInteger(month) ||
            month<1 || month>saved.month+1 || (!free && (edition(recommendation)!==edition(saved) ||
            month>recommendation.month))) throw Error('Invalid retry');
        const rival=free && data.retry.rival ? readRun(data.retry.rival,saved.seed) : null;
        if(rival && (!rival.done || edition(rival)!==edition(saved) || month>rival.month)) throw Error('Invalid comparison');
        retry = { origin:original, rival, suggested:recommendation, free, month, submitted:!!sent };
        other = rematchBaseline();
      }
      submitted = !!data.submitted;
      guided = data.guided !== false;
      topic = data.topic || null;
      // Old 14.x saves always have intro=false, even for an untouched draft.
      intro = !saved.month && (saved.campus ? !data.sawGameIntro : (data.intro ?? data.guided === undefined));
      plan = decisionsFor(saved, data.plan || {});
    }
  } catch {
    saved = null;
    retry = other = null;
  }
  game = exercise ? replay(exercise.seed, exercise.moves) :
    saved || (classicMode()?createInitialState:pilotMode()?newService:neoMode()?newCloud:startLab)(seed || weeklySeedToPlay('INFERENCE·'+slot().slice(1)) || newSeed());
  if (!saved) plan = decisionsFor(game);
  if (!saved) showWelcome();
  if(game.exchange && (!game.campus || exercise || retry || game.month))intro=false;
  if (exercise) topic = exercise.topic || exercise.pair[0][0];
  if (game.month)
    prior = replay(
      game,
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
      if(!modal&&game.exchange&&view.side){view.side='';render();return;}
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
    if (f.matches('[data-bridge]') && view.pair && !game.done) {
      const index = Number(f.dataset.bridge);
      const picks = Array.from(document.querySelectorAll('[data-bridge]'), el => Number(el.value));
      if (picks[0] === picks[1]) picks[1 - index] = Number(f.querySelector('[selected]').value);
      view.bridge = picks;
      render();
      document.querySelector('[data-bridge="'+index+'"]')?.focus({ preventScroll: true });
      return;
    }
    if (f.matches('[data-pair-key],[data-pair-value]') && view.pair && !game.done) {
      view.bridge = null;
      const field = f.matches('[data-pair-key]') ? 'key' : 'value';
      const index = Number(f.getAttribute('data-pair-' + field));
      if (field === 'value') view.pair[index][1] = Number(f.value);
      else {
        const r = step(game, plan, true).report;
        const values = pairOptions(game, r, f.value);
        view.pair[index] = [f.value, values.includes(r.d[f.value]) ? r.d[f.value] :
          values.find((x) => x > (game.policy[f.value] ?? 0)) ?? values.at(-1)];
      }
      render();
      document.querySelector('[data-pair-'+field+'="'+index+'"]')?.focus({ preventScroll: true });
      return;
    }
    if (f.matches('[data-review-select]')) {
      const current = reviews.get(game);
      current.selected = f.value;
      showReview(game);
      document.querySelector('[data-review-select]')?.focus({ preventScroll: true });
      return;
    }
    if (f.matches('[data-until]')) {
      inspectReturn(f.value);
      return;
    }
    if (f.matches('[data-metric]')) {
      view.metric = f.value;
      render();
      document.querySelector('[data-metric]')?.focus({ preventScroll: true });
      return;
    }
    if (f.matches('[data-options]')) {
      // Browsing another comparison is not an edit of the plan.
      view.optionKey = f.value;
      render();
      document.querySelector('[data-options]')?.focus({ preventScroll: true });
      return;
    }
    if (f.matches('[data-history]')) {
      view.investment = null;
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
    if (f.id === 'fund-size' && modal === 'funding') {
      fundSize = Number(f.value);
      renderModal();
      byId('fund-size').focus({ preventScroll: true });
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
        if (edition(parsed)!==edition(game)) throw Error('Incompatible start');
        parsed.sourceVersion = JSON.parse(raw).version;
        if (!parsed.month) throw new Error('Empty');
        view.alternative = false;
        other = parsed;
        render();
      } catch {
        alert(say('Выбери файл ходов для рынка ', 'Choose a compatible decision log for market ') + game.seed);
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
    if (retry && slider.matches('[data-gap-probe]')) {
      const month = Number(slider.value);
      const panel = slider.closest('.retry-diff');
      const readout = panel.querySelector('[data-gap-readout]');
      readout.innerHTML = replayReadout(game,rematchBaseline(),month);
      slider.setAttribute('aria-valuetext',readout.textContent);
      for (const bar of panel.querySelectorAll('[data-gap-month]'))
        bar.classList.toggle('selected',Number(bar.dataset.gapMonth) === month);
      return;
    }
    const dial = slider.dataset.dial;
    if (dial && !guided) {
      topic=dial;
      revise(dial,optionsFor(dial,game)[Number(slider.value)]);
      return;
    }
    if (!dial && slider.id !== 'shift-work') return;
    const k = dial || 'night';
    const value = dial ? optionsFor(k,game)[Number(slider.value)] : Number(slider.value);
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
    if (live.dataset.current === k && live.querySelector('.why-now')?.open) fresh.querySelector('.why-now').open = true;
    if (dial) {
      // Preserve pointer capture; only update text, fill and adjacent controls.
      const rail = root.querySelector('.control-rail');
      const next = preview.querySelector('.control-rail');
      for (const row of rail.querySelectorAll('.setting')) {
        const target = next.querySelector(`[data-setting="${row.dataset.setting}"]`);
        row.className = target.className;
        row.querySelector('.pick').replaceWith(target.querySelector('.pick'));
        row.querySelector('.row-cue')?.remove();
        if (target.querySelector('.row-cue'))
          row.querySelector('.pick').after(target.querySelector('.row-cue'));
        row.querySelector('.undo')?.remove();
        if (target.querySelector('.undo')) row.append(target.querySelector('.undo'));
      }
      rail.querySelector('.desk-heading').replaceWith(next.querySelector('.desk-heading'));
      slider.style.setProperty('--fill', (Number(slider.value) / Number(slider.max)) * 100 + '%');
      slider.setAttribute(
        'aria-valuetext',
        next.querySelector(`[data-dial="${k}"]`).getAttribute('aria-valuetext'),
      );
      if(game.serviceMode) {
        rail.querySelector('.book')?.replaceWith(next.querySelector('.book'));
        if(game.lab) {
          rail.querySelectorAll('details>.row-cue').forEach(e=>e.remove());
          const note=next.querySelector('details>.row-cue');
          if(note)rail.querySelector('.setting.attention')?.closest('details')?.append(note);
        }
        // Moving a summary removes it from the preview. Match the group
        // instead of indexing the shrinking list on every slider event.
        for (const group of rail.querySelectorAll('details[data-group-name]')) {
          const label = next.querySelector(`details[data-group-name="${group.dataset.groupName}"] > summary`);
          if (label) group.querySelector('summary').replaceWith(label);
        }
      }
      if (live.dataset.current !== k) live.closest('.plan-scroll').scrollTop = 0;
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
        ...(live.querySelector('.peak-tools') ? ['.peak-tools'] : []),
        '.current-case',
        '.outlook',
        '.feedback',
        '.pair-prompt',
        '.fleet-strip',
        '.control-rail',
      ])
        root.querySelector(sel)?.replaceWith(preview.querySelector(sel));
    }
    if (root.querySelector('.expenses')?.open && preview.querySelector('.expenses'))
      preview.querySelector('.expenses').open = true;
    for (const sel of ['.ledger', '.sheet-return', '.turn-dock'])
      root.querySelector(sel)?.replaceWith(preview.querySelector(sel));
    fitForecast(root.querySelector('.plan-scroll'));
    paintTrends();
    saveRun();
  });
}

// The exhaustive review runs after painting the result and never blocks
// sharing, restarting or loading an opponent's journal.
const reviews = new WeakMap();
function showReview(state) {
  const panel = byId('decision-review');
  const lead = byId('best-replay');
  if (game !== state || !panel) return;
  if (!reviews.has(state)) {
    const scan = reviewDecisions(state, (exercise?.moves.length || 0) + 1);
    const stats = { best:new Map(), count:0, month:0, complete:false };
    reviews.set(state, stats);
    const slice = () => {
      if (state !== game) {reviews.delete(state);return;}
      const end = performance.now() + 10;
      do {
        const { value:x, done } = scan.next();
        if (done) {
          stats.complete = true;
          showReview(state);
          return;
        }
        stats.month = x.month;
        if (!x.valid) continue;
        stats.count++;
        if (!stats.best.has(x.key) || stats.best.get(x.key).delta < x.delta)
          stats.best.set(x.key,x);
      } while (performance.now() < end);
      const bar = byId('review-progress');
      if (bar) bar.value = stats.month;
      setTimeout(slice,0);
    };
    setTimeout(slice,0);
  }
  const stats = reviews.get(state);
  if (!stats.complete) {
    lead.innerHTML = `<b>${say('Сравниваем с другими решениями…','Replaying your alternatives…')}</b>
      <progress id="review-progress" value="${stats.month}" max="${state.month}"></progress>`;
    return;
  }
  const ranked = [...stats.best.values()].sort((a,b) => b.delta-a.delta);
  if (!ranked.length) {
    lead.innerHTML = say('Нет сопоставимых вариантов.', 'No comparable alternatives.');
    return;
  }
  const x = stats.best.get(stats.selected) || ranked[0];
  const info = reviewEvidence(state,x);
  const names = controlNames();
  const timeline = x.end > x.month ? `M${x.month}–M${x.end}` : 'M'+x.month;
  const decision = x.delayed ? valueName(x.key,x.before) + say(' · отложить до М',' · defer to M') + (x.month+1)
    : valueName(x.key,x.before) + ' → ' + valueName(x.key,x.after);
  const picker = ranked.map((item) => `<option value="${item.key}" ${item === x ? 'selected':''}>${names[item.key]} · M${item.month} · ${item.delta>0?'+':''}${usd(item.delta)}</option>`).join('');
  const labels = valueLabels();
  const causes = Object.entries(valueBridge(lastOf(state),lastOf(x.run)))
    .filter(([,v])=>Math.abs(v)>=0.5).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1]));
  const range = `M${x.month}–M${info.through}`;
  const result = state.cash < 0 ? say('Стоимость на момент продажи','Equity at sale') : say('Итоговая стоимость','Final equity');
  const opportunity = ranked[0];
  const playFrom = pick => `<button type="button" class="btn primary restart-month" data-restart="${pick.key}">
    ${say(`Переиграть с М${pick.month}`,`Replay from month ${pick.month}`)} →</button>`;
  const bestMove = opportunity.delayed ? say('Отложить на месяц','Defer one month') :
    valueName(opportunity.key,opportunity.before)+' → '+valueName(opportunity.key,opportunity.after);
  const win = opportunity.delta >= .5;
  lead.innerHTML = `<div class="opportunity">
    <strong>${win ? say('Упущенная возможность','Biggest missed opportunity') :
      say('Ни одна из проверенных замен не повысила стоимость','None of the alternatives increased equity value')}</strong>
    ${win ? `<p>M${opportunity.month} · ${names[opportunity.key]} · ${bestMove}</p>
      <p>${result} <b>${usd(score(state))} → ${usd(score(opportunity.run))}</b> · ${signed(opportunity.delta)}</p>
      ${playFrom(opportunity)}
      <small>${say('Расчёт сохраняет остальные ходы. В переигровке ты можешь их изменить.','The estimate holds all other decisions fixed. You can change them in the replay.')}</small>` : ''}
    </div>`;
  panel.innerHTML = `<b>${say('Если изменить одно решение','Change one decision')}</b>
    <p class="fine">${say(`Проверено вариантов — ${num(stats.count)}. Для каждого решения показана замена с наибольшей итоговой стоимостью.`,`We tested ${num(stats.count)} alternatives. Each row shows the option with the highest final equity for that decision.`)}</p>
    <select data-review-select aria-label="${say('Сравнить решения','Explore decisions')}">${picker}</select>
    <p>${timeline} · ${names[x.key]} · <strong>${decision}</strong></p>
    ${lineItem(result,usd(score(state))+' → '+usd(info.value))}
    ${lineItem(say('Изменение стоимости','Equity change'),signed(x.delta))}
    <div class="return-drivers">${causes.map(([k,v])=>lineItem(labels[k] || k,signed(v))).join('')}</div>
    ${replayImpact(info,range)}
    ${lineItem(say('Δ FCF до М','Δ FCF through M')+state.month,signed(info.fcf))}
    ${lineItem(say('Минимальный остаток с М','Lowest cash balance from M')+x.month,usd(info.baseLow)+' → '+usd(info.cashLow))}
    ${x.delta>0 && info.forecast!=null && info.forecast<0 ? note(say('Прогноз обещал меньшую прибыль, но при переигровке итоговая стоимость выросла.', 'The forecast showed lower net income, but the replay ended with higher equity.')):''}
    ${x === opportunity && win ? '' : playFrom(x)}
    <button class="btn small" data-experiment="${x.key}">${say('Сравнить траектории','Compare paths')} ↗</button>
    <details><summary>${say('Что именно пересчитано','How the replay works')}</summary>
    ${note(say('Прогноз сохраняет план на срок до шести месяцев. В переигровке меняем одно решение до следующей его правки, остальные ходы оставляем. Проверяем и пропущенные покупки, аренду, проекты, контракты, а также отсрочку на месяц по новой цене. Исключаем несовместимые заказы и более раннюю продажу. Если компания продана досрочно, сравнение заканчивается в месяце продажи.', 'The forecast holds your plan fixed for up to six months. The replay changes one decision until you edit it again and keeps other decisions intact. We test purchases, leases, projects and contracts you skipped, plus one-month delays at the new price. We exclude conflicting orders and earlier forced sales. If you sold early, the comparison ends in the month of sale.'))}</details>`;
}
