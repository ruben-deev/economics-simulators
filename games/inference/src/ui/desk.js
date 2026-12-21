// Both the planning view and last month's report use the same signed ledger.
import { t } from '../../../../shared/i18n.js';
import { num, pct } from '../../../../shared/format.js';
import { POLICY, OPTIONS, PROJECTS, ratio, totalOf } from '../model/config.js';
import { projectAvailable, step } from '../model/engine.js';
import { differences, compareMonth, replay, budget } from '../model/analysis.js';
import { say, usd, valueName, explainValue } from './render.js';

const itemLabel = (key) =>
  ({
    ebitda: 'EBITDA',
    ebit: 'EBIT',
    fcf: 'FCF',
    promptBill: say('Входной текст', 'Input text'),
    outputBill: say('Ответы', 'Answers'),
    contractBill: say('Договоры', 'Contracts'),
    cacheDiscount: say('Скидка за кеш', 'Cache savings'),
    nightRebate: say('Скидки ночью', 'Night discounts'),
    batchDiscount: say('Пакетные скидки', 'Batch discounts'),
    credits: say('Возвраты клиентам', 'Service credits'),
    network: say('Сеть и запросы', 'Network & requests'),
    processing: say('Обработка платежей', 'Payment fees'),
    energyUse: say('Энергия под нагрузкой', 'Active power'),
    cloudCost: say('Часы в облаке', 'Cloud usage'),
    standby: say('Готовность облака', 'Cloud standby'),
    payroll: say('Команда и офис', 'Team & office'),
    racks: say('Стойки', 'Racks'),
    idlePower: say('Питание в простое', 'Base power'),
    stack: say('Поддержка моделей', 'Model operations'),
    sales: say('Продажи', 'Sales'),
    support: say('Сервис', 'Service'),
    cm: say('Вклад', 'Contribution'),
    rentCost: say('Аренда карт', 'GPU leases'),
    deltaAR: say('Изменение долгов клиентов', 'Receivables change'),
    draw: say('Кредит / погашение', 'Draw / repayment'),
    startCash: say('В начале', 'Opening balance'),
    endCash: say('В конце', 'Closing balance'),
    capex: say('Покупка карт', 'GPU purchases'),
  })[key] || t(key);
const dollarsExact = (v, n = 0) => usd(Math.abs(v) < 0.5 * 10 ** -n ? 0 : v, n);
const posClass = (v) => (v < 0 ? 'down' : v > 0 ? 'up' : 'neutral');
const colored = (v, n = 0) => `<b class="${posClass(v)}">${v > 0 ? '+' : ''}${dollarsExact(v, n)}</b>`;
const message = (label, val) => `<div class="readout"><span>${label}</span><b>${val}</b></div>`;
const lineDef = [
  ['promptBill', 1],
  ['outputBill', 1],
  ['contractBill', 1],
  ['cacheDiscount', -1],
  ['nightRebate', -1],
  ['batchDiscount', -1],
  ['credits', -1],
  ['revenue', 0],
  ['cloudCost', -1],
  ['energyUse', -1],
  ['network', -1],
  ['processing', -1],
  ['cm', 0],
  ['rentCost', -1],
  ['racks', -1],
  ['standby', -1],
  ['idlePower', -1],
  ['stack', -1],
  ['payroll', -1],
  ['support', -1],
  ['commercial', -1],
  ['research', -1],
  ['upkeep', -1],
  ['ebitda', 0],
  ['dep', -1],
  ['ebit', 0],
  ['interest', -1],
  ['tax', -1],
  ['profit', 0],
];

export const ledgerRows = (r) =>
  lineDef.map(([key, sign]) => ({ key, v: r[key] * (sign || 1), subtotal: sign === 0 }));
export function profitBridge(r, base) {
  return ledgerRows(r)
    .filter((x) => !x.subtotal)
    .map(({ key, v }) => ({ key, change: v - (base ? base[key] : 0) * lineDef.find((a) => a[0] === key)[1] }))
    .filter((x) => Math.abs(x.change) > 1e-8)
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
}
function ledgerTable(r, unit) {
  const scale = {
    success: r.success * 1000,
    task: r.filled * 1000,
    request: r.requests * 1000,
    tokens: r.input + r.output,
    hour: r.hours,
    total: 1,
  }[unit];
  const places = unit === 'total' ? 0 : unit === 'tokens' ? 4 : 3;
  const lines = ledgerRows(r).filter((x) => x.subtotal || Math.abs(x.v) > 0.001 || x.key === 'nightRebate');
  const row = ({ key, v, subtotal }) => `<div class="moneyline ${subtotal ? 'sumline' : ''}">
    <span>${itemLabel(key)}</span><b class="${v < 0 ? 'down' : subtotal ? 'up' : ''}">${scale ? dollarsExact(v / scale, places) : '—'}</b>
    <small>${r.revenue > 0 ? pct(v / r.revenue, 1) : '—'}</small></div>`;
  const fixed = lines.findIndex((x) => x.key === 'cm') + 1;
  const tail = lines.slice(fixed, -1).map(row).join('');
  return `<div class="moneyline linehead"><span>${say('Статья', 'Item')}</span><span>USD</span><span>${say('Доля¹', 'Share¹')}</span></div>
    ${lines.slice(0, fixed).map(row).join('')}
    ${unit === 'total' ? tail : `<details class="expenses"><summary>${say('Постоянные расходы и налоги', 'Fixed charges & tax')} <b>${scale ? dollarsExact((r.profit - r.cm) / scale, places) : '—'}</b></summary>${tail}</details>`}
    ${row(lines[lines.length - 1])}
    <p class="fine">${say('¹ Доля выручки. Вклад покрывает аренду, команду и прочие постоянные расходы.', '¹ Share of net revenue. Contribution pays for leases, staff and other fixed expenses.')}</p>`;
}

function moneyFlow(r) {
  const flows = [
    ['startCash', r.cash - r.fcf - r.loan],
    ['profit', r.profit],
    ['dep', r.dep],
    ['deltaAR', -r.deltaAR],
    ['cfo', r.cfo],
    ['capex', -r.capex],
    ['fcf', r.fcf],
    ['draw', r.loan],
    ['endCash', r.cash],
  ];
  return (
    flows
      .map(([k, v]) =>
        message(
          itemLabel(k),
          ['cfo', 'fcf', 'startCash', 'endCash'].includes(k) ? dollarsExact(v) : colored(v),
        ),
      )
      .join('') +
    `<p class="fine">${say('Долги клиентов растут, когда вы уже заработали деньги, но ещё их не получили. Амортизация уменьшает прибыль, а деньги уходят при покупке.', 'Receivables grow when customers pay after you earn the revenue. Depreciation reduces profit. Purchases use cash.')}</p>` +
    message(say('Клиенты должны', 'Receivables'), dollarsExact(r.ar)) +
    message(t('debt'), dollarsExact(r.debt)) +
    message('ROIC', pct(r.roic, 1)) +
    `<button class="impact-strip" data-pane="value">${t('equityValue')} <strong>${dollarsExact(r.equityValue)} ↗</strong></button>`
  );
}

function changeTable(r, base, caption) {
  const rows = profitBridge(r, base);
  const delta = r.profit - base.profit;
  const max = Math.max(1, ...rows.map((x) => Math.abs(x.change)));
  return `<p class="fine">${caption}</p>${message(say('Было', 'Baseline'), dollarsExact(base.profit))}
  ${rows
    .filter((x) => Math.abs(x.change) >= 0.5)
    .map(
      (x) => `<div class="bridge-line">
  <span>${itemLabel(x.key)}</span><div class="bridge-bar"><i style="width:${(50 * Math.abs(x.change)) / max}%;${x.change < 0 ? 'right:50%;background:#ff888d' : 'left:50%'}"></i></div>${colored(x.change)}</div>`,
    )
    .join('')}
  ${message(say('Изменение прибыли', 'Profit change'), colored(delta))}
  ${message(say('Стало', 'New profit'), dollarsExact(r.profit))}
  ${message(say('Изменение денег', 'Cash impact'), colored(r.cash - base.cash))}
  <p class="fine">${say('Зелёный цвет означает рост прибыли, в том числе за счёт экономии. Суммы округлены до доллара.', 'Green raises profit, including cost savings. Amounts rounded to dollars.')}</p>`;
}

function volumeTable(s, r, forecast) {
  const cf = compareMonth(s, r, forecast);
  const million = (v) => num(v, 2) + say(' млн', 'M');
  const pairs = [
    [say('Было ночью', 'Organic night'), r.organic],
    [say('Перешло с дня', 'Shifted from day'), r.moved],
    [say('Новый спрос ночью', 'Additional night demand'), r.added],
    [say('Допродано днём ≈', 'Refilled daytime ≈'), cf.refill],
    [say('Весь спрос', 'All demand'), r.tasks],
    [say('Не поместилось', 'Turned away'), r.tasks - r.filled],
    [say('Приняли задач', 'Admitted'), r.filled],
    [say('Повторные попытки', 'Extra attempts'), r.retries],
    [say('Выполнено успешно', 'Solved'), r.success],
  ];
  return (
    pairs.map(([label, v]) => message(label, million(v))).join('') +
    message(say('Скидки прежним клиентам', 'Existing volume discounted'), dollarsExact(r.cannibalized)) +
    message(say('Прибыль к полной цене ночью', 'Profit vs full night price'), colored(cf.nightProfit)) +
    message(t('loss'), dollarsExact(r.loss)) +
    `<p class="fine">${say('Перенос меняет время работы. Новый спрос увеличивает объём. Упущенная выручка показывает отклонённые заказы до расходов.', 'Shifted tasks change time slots. New tasks expand demand. Lost sales value rejected jobs before costs.')}</p>`
  );
}

export function journal(s) {
  return s.history.map((r, i) => {
    const prev = s.history[i - 1];
    const edits = differences({ policy: prev?.d || POLICY }, r);
    const events = [];
    if (prev && r.owned > prev.owned)
      events.push(say('Поставка', 'Delivered') + ' +' + (r.owned - prev.owned) + ' GPU');
    const expired = (prev?.rented ?? 32) + r.d.rent - r.rented;
    if (expired) events.push(say('Аренда истекла', 'Lease ended') + ' −' + expired);
    for (const x of s.projects) if (x.start === r.month) events.push(t(x.name) + ' ✓');
    if (prev?.deal?.end === r.month - 1) events.push(say('Конец договора', 'Contract ended'));
    if (r.market.releases.includes(r.month)) events.push('GPU G' + (r.market.gen + 1));
    if (r.market.models.includes(r.month))
      events.push(say('Модель', 'Model') + ' V' + (r.market.version + 1));
    const wave = r.market.rows.findIndex((row) => row.launch === r.month);
    if (wave >= 0) events.push(t(r.segments[wave].id) + ' ×2.1');
    return { r, edits, events };
  });
}
export function chartLabels() {
  return {
    equityValue: t('equityValue'),
    profit: t('profit'),
    revenue: t('revenue'),
    utilization: t('utilization'),
    cash: t('cash'),
    cmHour: say('Вклад на GPU·ч', 'CM per GPU h'),
    tasks: say('Спрос, млн', 'Demand, M'),
    loss: t('loss'),
    cloudCost: say('Расходы на облако', 'Cloud usage cost'),
    owned: say('Собственные GPU', 'Owned GPUs'),
    rented: say('Арендованные GPU', 'Leased GPUs'),
  };
}
export function chartValue(k, v) {
  if (k === 'utilization') return pct(v, 0);
  if (['tasks', 'owned', 'rented'].includes(k)) return num(v, k === 'tasks' ? 1 : 0);
  return usd(v, k === 'cmHour' ? 2 : undefined);
}
export function journalLegend() {
  return `<p class="fine"><span class="decision-marker">┊</span> ${say('Решение', 'Decision')} · <span class="event-marker">◆</span> ${say('Событие', 'Event')}</p>`;
}
function timeline(s, metric = 'equityValue') {
  if (!s.month) return noteEmpty();
  const names = controlNames();
  return `<select data-metric aria-label="${t('chart')}">${Object.entries(chartLabels())
    .map(([k, label]) => `<option value="${k}" ${k === metric ? 'selected' : ''}>${label}</option>`)
    .join('')}</select>
 <canvas id="diary-chart" class="trend"></canvas>${journalLegend()}
 <p class="fine">${say('Выберите месяц, чтобы разобрать изменения.', 'Pick a month to inspect the changes.')}</p>
 ${journal(s)
   .reverse()
   .map(({ r, edits, events }) => {
     const move = edits.map((x) => names[x.key] + ' ' + readSetting(x.key, x.after)).join(' · ');
     return `<button class="journal-row" data-journal="${r.month}"><b>M${r.month}</b><span>${move ? '<i class="decision-marker">┊</i> ' + move : say('Без изменений', 'Unchanged')}${events.length ? ' <em>◆ ' + events.join(' · ') + '</em>' : ''}</span><b>${chartValue(metric, r[metric])} ↗</b></button>`;
   })
   .join('')}`;
}
function noteEmpty() {
  return `<p class="fine">${say('Здесь появятся сыгранные месяцы, решения и их последствия.', 'Played months, decisions and their outcomes will appear here.')}</p>`;
}
const deskKeys = () => ({
  unit: say('Юнит-экономика', 'Unit economics'),
  scenarios: say('Варианты', 'Options'),
  effect: say('Факторы', 'Drivers'),
  flow: say('Спрос', 'Demand'),
  pnl: 'P&L',
  cash: say('Деньги', 'Cash'),
  value: say('Стоимость', 'Value'),
  history: say('История', 'History'),
});
// The player can set any available policy directly from this comparison.
function scenarioTable(start, r, key, fact) {
  const valid = (k) =>
    !(k === 'deal' && start.deal?.end >= r.month) &&
    !(k === 'project' && !Object.keys(PROJECTS).some((n) => projectAvailable(start, n, r.market)));
  const names = controlNames();
  if (!valid(key)) key = 'night';
  const options = OPTIONS[key].filter(
    (v) =>
      !v ||
      (key === 'project'
        ? projectAvailable(start, Object.keys(PROJECTS)[v - 1], r.market)
        : key !== 'loan' || (v < 0 ? start.debt > 0 : start.debt < 2400000)),
  );
  const n = Math.min(6, 37 - r.month);
  const rows = options
    .map((v) => {
      const d = { ...r.d, [key]: v };
      const f = fact ? null : budget(start, d, n);
      const stress = (kind) => {
        const alt = budget(start, d, n, kind);
        return alt.stop
          ? `<span class="down">${say('Продажа', 'Sale')} M${alt.rows[alt.rows.length - 1].month}</span>`
          : cell(alt.profit);
      };
      const one = fact ? step(start, d).report : f.rows[0];
      const picked = r.d[key] === v;
      const cell = (x) => `<span class="${x < 0 ? 'down' : ''}">${usd(x)}</span>`;
      return `<button class="scenario" ${fact ? 'disabled' : `data-try="${key}" data-option="${v}"`} aria-pressed="${picked}">
   <b>${picked ? '✓ ' : ''}${readSetting(key, v)}</b>${fact ? `<span>${pct(one.utilization, 0)}</span>${cell(one.profit)}${cell(one.cash)}` : cell(one.profit) + stress('soft') + stress('rush')}</button>`;
    })
    .join('');
  const caption = fact
    ? say(
        'Пересчёт одного месяца при фактическом спросе. Галочка показывает ваш ход.',
        'Replay at actual demand. The check marks your decision.',
      )
    : say(
        `Строка меняет план. Сначала прибыль за месяц, дальше сумма за ${n} мес. при слабом и сильном спросе. Сценарии включают ночной спрос и резерв. Разовые заказы не повторяются.`,
        `Choose a row to update your plan. Monthly profit, then cumulative profit over ${n} mo at low and high demand, including night and reserved demand. Orders do not repeat.`,
      );
  return `<select data-options aria-label="${say('Сравнить варианты', 'Compare options')}">${Object.keys(
    names,
  )
    .filter(valid)
    .map((k) => `<option value="${k}" ${k === key ? 'selected' : ''}>${names[k]}</option>`)
    .join('')}</select>
  <div class="scenario linehead"><span>${say('Решение', 'Choice')}</span><span>${fact ? say('Загр.', 'Load') : 'M' + r.month}</span><span>${fact ? t('profit') : n + say('м −18%', 'm −18%')}</span><span>${fact ? t('cash') : n + say('м +18%', 'm +18%')}</span></div>${rows}<p class="fine">${caption}</p>`;
}
const unitKeys = () => ({
  success: say('1 000 решённых задач', '1,000 successful tasks'),
  task: say('1 000 принятых задач', '1,000 accepted tasks'),
  request: say('1 000 запросов', '1,000 requests'),
  tokens: say('1 млн токенов', '1M tokens'),
  hour: say('1 час GPU', '1 GPU-hour'),
});
export function deskView(s, prior, pred, key, view) {
  const fact = view.fact && s.month > 0;
  const month = fact ? Math.min(view.month || s.month, s.month) : pred.month;
  const r = fact ? s.history[month - 1] : pred;
  const start = !fact
    ? s
    : month === s.month
      ? prior
      : replay(
          s.seed,
          s.history.slice(0, month - 1).map((x) => x.d),
        );
  const pane = view.pane || 'unit',
    unit = view.unit || 'success';
  const changes = differences(start, r);
  const old = step(start, {}, !fact).report;
  const base = fact && !changes.length && month > 1 ? s.history[month - 2] : old;
  const cmp =
    base !== old ? say('К прошлому месяцу', 'Vs last month') : say('Без изменений плана', 'Unchanged plan');
  let body = '';
  if (pane === 'unit') {
    const cover = r.cm > 0 ? (r.filled * (r.cm - r.profit - r.tax)) / r.cm : null;
    body =
      `<select aria-label="${say('Единица расчёта', 'Unit')}" data-desk-unit>${Object.entries(unitKeys())
        .map(([k, v]) => `<option value="${k}" ${k === unit ? 'selected' : ''}>${v}</option>`)
        .join('')}</select>` +
      ledgerTable(r, unit) +
      message(say('Вклад за час GPU', 'Contribution / GPU h'), usd(r.cmHour, 2)) +
      message(
        say('Для безубыточности', 'Break-even tasks'),
        cover != null ? num(cover, 1) + say(' млн', 'M') : '—',
      ) +
      `<p class="fine">${say('При текущем составе заказов и вкладе на задачу.', 'Assumes the current mix and contribution per task.')}</p>`;
  } else if (pane === 'scenarios')
    body = scenarioTable(start, r, view.optionKey || (fact && changes[0]?.key) || key || 'night', fact);
  else if (pane === 'history') body = timeline(s, view.metric);
  else if (pane === 'pnl') body = ledgerTable(r, 'total');
  else if (pane === 'cash') body = moneyFlow(r);
  else if (pane === 'value') {
    body =
      (changes.length
        ? message(say('К прежнему плану', 'Vs unchanged plan'), colored(r.equityValue - old.equityValue))
        : '') + explainValue(r, s.history[month - 2]);
  } else if (pane === 'flow') body = volumeTable(start, r, !fact);
  else {
    const comparisons = { plan: say('Если ничего не менять', 'Unchanged plan') };
    if (start.month) comparisons.prev = say('Прошлый месяц', 'Previous month');
    if (fact) comparisons.forecast = say('Прогноз до хода', 'Before the turn');
    for (const c of changes) comparisons[c.key] = say('Без решения · ', 'Without · ') + t(c.key);
    comparisons.alt = r.d.night
      ? say('Без ночной скидки', 'Full night price')
      : say('Скидка 30% ночью', '30% off at night');
    let which = view.comparison;
    if (!Object.prototype.hasOwnProperty.call(comparisons, which))
      which = changes.length ? 'plan' : start.month ? 'prev' : 'alt';
    let check = old;
    if (which === 'prev') check = start.history[start.month - 1];
    if (which === 'forecast') check = step(start, r.d, true).report;
    if (which === 'alt') check = step(start, { ...r.d, night: r.d.night ? 0 : 30 }, !fact).report;
    const change = changes.find((x) => x.key === which);
    if (change) check = step(start, { ...r.d, [which]: change.before }, !fact).report;
    body =
      `<select data-comparison aria-label="${say('С чем сравнить', 'Compare against')}">${Object.entries(
        comparisons,
      )
        .map(([k, v]) => `<option value="${k}" ${k === which ? 'selected' : ''}>${v}</option>`)
        .join('')}</select>` +
      changeTable(
        r,
        check,
        which === 'prev'
          ? say('Все причины изменения с прошлого месяца.', 'All changes since last month.')
          : which === 'forecast'
            ? say('Влияние фактического спроса при том же плане.', 'Demand surprise with the same plan.')
            : say(
                'Оба варианта на одном рынке. Влияние отдельных решений не складывается.',
                'Both options face the same market. Individual effects can overlap.',
              ),
      );
  }
  const compareLabel =
    changes.length || base !== old
      ? `<span>${cmp} · ${dollarsExact(base.profit)}</span><strong>Δ ${say('прибыли', 'profit')} ${colored(r.profit - base.profit)} ↗</strong>`
      : `<span>${say('Прибыль', 'Profit')} · ${dollarsExact(r.profit)}</span><strong>${say('Сравнить варианты', 'Compare plans')} ↗</strong>`;
  const history = fact
    ? `<div class="history-nav"><button data-month="${month - 1}" ${month <= 1 ? 'disabled' : ''}>‹</button>
    <select aria-label="${say('Месяц отчёта', 'Report month')}" data-history>${s.history.map((x) => `<option value="${x.month}" ${x.month === month ? 'selected' : ''}>M${x.month} · ${pane === 'value' ? say('Стоимость', 'Value') : say('Прибыль', 'Profit')} ${dollarsExact(pane === 'value' ? x.equityValue : x.profit)}</option>`).join('')}</select>
    <button data-month="${month + 1}" ${month >= s.month ? 'disabled' : ''}>›</button></div>`
    : '';
  return `<aside class="ledger"><div class="desk-heading"><b>${say('Аналитика', 'Analytics')}</b>
    <div>${s.done ? '' : `<button data-period="plan"  aria-pressed="${!fact}">${t('next')} ${pred.month}</button>`}${s.month ? `<button data-period="fact" aria-pressed="${!!fact}">${t('actual')} ${fact ? month : s.month}</button>` : ''}</div></div>
    ${history}<div class="desk-nav">${Object.entries(deskKeys())
      .map(([k, v]) => `<button data-pane="${k}" aria-pressed="${pane === k}">${v}</button>`)
      .join('')}</div>
    ${!['effect', 'scenarios', 'history', 'value'].includes(pane) ? `<button class="impact-strip" data-pane="${changes.length || base !== old ? 'effect' : 'scenarios'}">${compareLabel}</button>` : ''}
    ${body}
    ${s.done ? '' : `<button class="quiet" data-action="full">${say('Все отчёты и графики', 'All reports and charts')} · M${month} →</button>`}</aside>`;
}

const controlNames = () => ({
  input: say('Цена входа', 'Input price'),
  output: say('Цена ответа', 'Output price'),
  night: t('night'),
  batchDeal: say('Пакетная скидка', 'Batch discount'),
  billing: say('Оплата', 'Bill for'),
  burst: say('Запас в облаке', 'Cloud limit'),
  service: say('Сервис', 'Headroom'),
  portfolio: say('Модели', 'Models'),
  sales: say('Клиенты', 'Sales'),
  buy: say('Купить карты', 'Buy GPUs'),
  rent: say('Аренда на год', 'Lease for 1 year'),
  loan: say('Кредит', 'Credit'),
  deal: say('Контракт', 'Contract'),
  project: say('Разработка', 'Engineering'),
});
const readSetting = (k, v) => {
  if (k === 'service') return ['0%', '5.5%', '16%'][v];
  if (k === 'billing') return v ? say('Успех', 'Success') : say('Токены', 'Tokens');
  if (k === 'portfolio') return ['Lite', 'Lite → Pro', 'Pro', say('По клиенту', 'By client')][v];
  if (k === 'sales')
    return [say('Без отдела', 'No team'), say('Массовый', 'Volume'), say('Бизнес', 'Enterprise')][v];
  return valueName(k, v);
};
export function cueFor(s, r, key) {
  const expiry = totalOf(s.leases, (x) => (x.end === s.month ? x.units : 0));
  const market = pct(r.market.index, 0);
  const night = num(r.organic, 1);
  const wait = num(Math.max(...r.windows.map((w) => w.wait)), 0);
  const extra = num(r.retries, 1);
  const empty = pct(1 - r.utilization, 0);
  const rate = usd(r.market.rent * 720, 0);
  const load = pct(ratio(r.segments[4].hours, r.hours), 0);
  const loss = usd(r.loss);
  const missed = pct(1 - ratio(r.success, r.filled), 1);
  const wave = r.market.rows.findIndex((x) => x.screened);
  const project =
    r.market.version > r.generation
      ? say(
          `Доступна модель V${r.market.version + 1}. Вы используете V${r.generation + 1}.`,
          `V${r.market.version + 1} is available. You run V${r.generation + 1}.`,
        )
      : say(
          `На ответы уходит ${pct(ratio(r.decode, r.prefill + r.decode), 0)} вычислений.`,
          `Decoding uses ${pct(ratio(r.decode, r.prefill + r.decode), 0)} of compute.`,
        );
  return {
    night: say(
      `Уже ночью ${night} млн задач. Скидка коснётся и их.`,
      `${night}M tasks already run at night. They get discounted too.`,
    ),
    rent: expiry
      ? say(`Аренда ${expiry} GPU истекла.`, `The lease on ${expiry} GPUs expired.`)
      : say(`Одна карта стоит ${rate} в месяц на год.`, `Each GPU costs ${rate}/mo for a year.`),
    buy: say(
      `G${r.market.gen + 1} за ${usd(r.market.unit)}. Поставка в М${r.month + 2}.`,
      `G${r.market.gen + 1} costs ${usd(r.market.unit)}. Delivery in M${r.month + 2}.`,
    ),
    burst: say(
      `Облако с резервом ${usd(r.standby + r.cloudCost)}. Отказы на ${loss}.`,
      `Cloud with standby ${usd(r.standby + r.cloudCost)}. Lost sales ${loss}.`,
    ),
    input: say(`Вход ${r.d.input}%. Индекс рынка ${market}.`, `Input ${r.d.input}%. Market index ${market}.`),
    output: say(
      `Ответ ${r.d.output}%. Индекс рынка ${market}.`,
      `Output ${r.d.output}%. Market index ${market}.`,
    ),
    service: say(
      `Пик очереди ${wait} мс. Возвраты ${usd(r.credits)}.`,
      `Peak wait ${wait} ms. Credits ${usd(r.credits)}.`,
    ),
    portfolio:
      wave >= 0
        ? say(
            `${t(r.segments[wave].id)} · с первой попытки ${pct(1 - r.segments[wave].unit.retry, 1)}, нужно 90%.`,
            `${t(r.segments[wave].id)} · first pass ${pct(1 - r.segments[wave].unit.retry, 1)}, need 90%.`,
          )
        : say(`Не решено ${missed} принятых задач.`, `${missed} of admitted tasks remain unsolved.`),
    billing: say(`${extra} млн повторных попыток.`, `${extra}M extra attempts.`),
    batchDeal: say(`Пакеты занимают ${load} часов GPU.`, `Batch uses ${load} of GPU time.`),
    project,
    loan: say(`На счёте к концу месяца ${usd(r.cash)}.`, `Cash at month end ${usd(r.cash)}.`),
    sales: say(
      `Клиенты должны ${usd(r.ar)}. Свободно ${empty} парка.`,
      `Receivables ${usd(r.ar)}. Idle capacity ${empty}.`,
    ),
    deal: say(
      `Предложение S · ${pct(r.market.quote / r.market.index, 0)} рынка. Простой ${empty}.`,
      `S offer · ${pct(r.market.quote / r.market.index, 0)} of market. Idle ${empty}.`,
    ),
  }[key];
}

export function leversRail(s, r, key) {
  const names = controlNames(),
    edits = differences(s, r);
  const reason = cueFor(s, r, key);
  const row = (k) => {
    const vals = OPTIONS[k],
      v = r.d[k],
      idx = vals.indexOf(v),
      change = edits.find((x) => x.key === k);
    const slider = ['input', 'output', 'batchDeal', 'night', 'burst'].includes(k);
    const lock =
      (k === 'deal' && s.deal?.end >= r.month) ||
      (k === 'project' && !Object.keys(PROJECTS).some((n) => projectAvailable(s, n, r.market)));
    const value = lock
      ? k === 'deal'
        ? say('до М', 'until M') + s.deal.end
        : say('Нет доступных', 'None available')
      : readSetting(k, v);
    return `<div class="setting ${key === k ? 'opened' : ''} ${key === k ? 'attention' : ''} ${change ? 'planned' : ''}" data-setting="${k}">
   <button class="pick" data-pick="${k}" ${lock ? 'disabled' : ''} aria-pressed="${key === k}">
    <span>${names[k]}</span><b>${value} ${lock ? '' : '›'}</b>
   </button>
   ${slider ? `<input type="range" min="0" max="${vals.length - 1}" step="1" value="${idx}" aria-label="${names[k]}" aria-valuetext="${value}" data-dial="${k}" style="--fill:${(idx / (vals.length - 1)) * 100}%">` : ''}
   ${change ? `<button class="undo" data-undo="${k}">↶ ${say('Вернуть', 'Restore')} ${readSetting(k, change.before)}</button>` : ''}</div>`;
  };
  const pending = s.fleet
    .filter((x) => x.start >= r.month && x.start > 1)
    .map((x) => say(`+${x.units} карт в М${x.start}`, `+${x.units} GPUs in M${x.start}`));
  const leases = s.leases
    .filter((x) => x.end >= r.month)
    .map((x) => say(`${x.units} в аренде до М${x.end}`, `${x.units} leased through M${x.end}`));
  const payment =
    s.deal && s.deal.end >= r.month
      ? [
          say(
            `Контракт до М${s.deal.end}, оплата через 2 мес.`,
            `Contract through M${s.deal.end}, 2 mo payment lag`,
          ),
        ]
      : [];
  const tech = s.projects.map((x) => t(x.name) + (x.start > r.month ? ' · M' + x.start : ' ✓'));
  return `<aside class="control-rail"><div class="desk-heading"><b>${say('Решения', 'Decisions')}</b>${edits.length ? `<button data-action="reset">↶ ${t('reset')}</button>` : `<span>M${r.month}</span>`}</div>
   <div class="keycode"><span>● ${say('Выбрано', 'Selected')}</span><span>◆ ${say('Внимание', 'Review')}</span><span>● ${say('Изменено', 'Edited')}</span></div>
   <button class="cue" data-review>◆ ${reason} →</button>
   ${['night', 'input', 'output', 'batchDeal', 'burst', 'billing', 'portfolio', 'service', 'sales'].map(row).join('')}
   <h4>${say('Заказы и обязательства', 'Orders and commitments')}</h4>
   ${['buy', 'rent', 'deal', 'project', 'loan'].map(row).join('')}
   <div class="fine">${[...leases, ...pending, ...payment, ...tech].join(' · ')}</div>
  </aside>`;
}

function routeLab(r, segment) {
  const x = r.segments[segment],
    u = x.unit;
  const before = 1000,
    again = Math.round(before * u.retry),
    ok = Math.round(before * u.success);
  const icon = (v, k, n) => `<div><b>${v}</b><span>${k}</span><small>${n}</small></div>`;
  const rate = (n) => usd(n / 1000, 2);
  return `<section class="mini-lab">
   <select aria-label="${t('segment')}" data-sample>${r.segments.map((x, i) => `<option value="${i}" ${segment === i ? 'selected' : ''}>${t(x.id)}</option>`).join('')}</select>
   <div class="chain">${icon('1 000', say('задач', 'tasks'), num(u.input / u.requests) + ' ' + say('на входе', 'in'))}<i>→</i>
   ${icon('+' + again, say('повторов', 'retries'), u.fallback ? 'Lite → Pro' : say('та же модель', 'same model'))}<i>→</i>
   ${icon(ok, say('решено', 'solved'), pct(u.success, 1))}</div>
   <div class="dual"><span>${say('1 000 запросов', '1,000 requests')} <b>${rate(u.perRequest)}</b></span>
   <span>${say('1 000 успехов', '1,000 successes')} <b>${rate(u.perSuccess)}</b></span></div>
   ${message(say('В т. ч. за повторы на 1 000 успехов', 'Retry fees per 1,000 successes'), rate(u.retryBill / u.success))}
   <div class="fine">${say('Счёт клиента до скидок по времени и возвратов. Без контрактов.', 'Retail bill before time discounts and credits.')}</div></section>`;
}
function clientele(r) {
  const max = Math.max(1, ...r.segments.map((x) => Math.abs(x.cm)));
  return `<section class="mix"><div class="fine">${say('Вклад по клиентам · после переменных затрат', 'Contribution by segment after variable costs')}</div>
    ${r.segments.map((x, i) => `<button data-client="${i}" title="${say('Посмотреть экономику задачи', 'See task economics')}"><span>${t(x.id)}</span><i><em style="width:${(100 * Math.abs(x.cm)) / max}%;background:${x.cm < 0 ? '#ff9290' : '#59d6bb'}"></em></i><b>${usd(x.cm)} ↗</b></button>`).join('')}</section>`;
}
export function decisionScene(s, r, key, view, alt, future, without) {
  if (['billing', 'portfolio', 'input', 'output'].includes(key)) return routeLab(r, view.segment ?? 3);
  if (key === 'sales') return clientele(r);
  if (key === 'service' || key === 'batchDeal') {
    const batch = key === 'batchDeal';
    const note = batch
      ? say(
          `Перенесено ${num(r.batchShift, 1)} млн · ожидание ${num(r.batchWait, 1)} ч`,
          `${num(r.batchShift, 1)}M moved · wait ${num(r.batchWait, 1)} h`,
        )
      : say(
          `Возвраты клиентам ${usd(r.credits)} · отказы ${usd(r.loss)}`,
          `Credits ${usd(r.credits)} · lost sales ${usd(r.loss)}`,
        );
    return `<div class="mini-lab"><div class="fine">${batch ? say('Загрузка после переноса', 'Load after scheduling') : say('Задержка в очереди', 'Queue delay')}</div>
    <div class="slots">${r.windows
      .map(
        (w, i) => `<button data-hall="${i}">
     <small>${['00–06', '06–12', '12–18', '18–24'][i]}</small><b>${batch ? pct(w.base / w.capacity, 0) : num(w.wait) + say(' мс', ' ms')}</b>
     <i style="width:${Math.min(100, batch ? (100 * w.base) / w.capacity : w.wait / 6)}%"></i></button>`,
      )
      .join('')}</div>
    ${note}</div>`;
  }
  if (key === 'deal' || key === 'project' || key === 'loan' || key === 'buy') {
    const lead = !r.d[key]
      ? 0
      : key === 'deal'
        ? 2
        : key === 'project' && r.d.project
          ? PROJECTS[Object.keys(PROJECTS)[r.d.project - 1]][1]
          : key === 'buy'
            ? 2
            : 0;
    const label =
      key === 'deal'
        ? say('Первая оплата', 'First payment')
        : key === 'buy'
          ? say('Доставка', 'Delivery')
          : say('Запуск', 'Launch');
    const each = future.rows;
    let impact = '';
    if (lead && future.rows[lead] && without.rows[lead] && ['project', 'buy'].includes(key)) {
      const a = without.rows[lead],
        b = future.rows[lead];
      const usage = (x) => ratio(x.prefill + x.decode, x.success);
      impact = `<div class="launch-impact"><b>${say('После запуска', 'After launch')} · M${b.month}</b>
      ${message(say('Часы G1 на млн успехов', 'G1 hours / M successes'), num(usage(a), 1) + ' → ' + num(usage(b), 1))}
      ${message(say('Изменение расходов на облако', 'Cloud usage cost change'), dollarsExact(b.cloudCost - a.cloudCost))}
      ${message(say('Изменение выручки', 'Revenue change'), colored(b.revenue - a.revenue))}
      ${message(say('Прибыль за месяц запуска', 'Launch month profit impact'), colored(b.profit - a.profit))}
      <p class="fine">${say('Сравнение с тем же планом без этой заявки.', 'Same plan without this order as baseline.')}</p></div>`;
    }
    const max = Math.max(1, ...each.map((x) => Math.abs(x.cash)));
    return `<div class="mini-lab"><div class="between"><b>${say('Деньги на конец месяца', 'Closing cash')}</b>
    <span>${lead ? label + ' · M' + (r.month + lead) : say('План', 'Plan')}</span></div>
    <div class="horizon">${each.map((w, i) => `<div class="${lead && lead === i ? 'launch' : ''}" title="${dollarsExact(w.cash)}"><span>${usd(w.cash)}</span><i style="height:${Math.max(3, (43 * Math.abs(w.cash)) / max)}px;background:${w.cash < 0 ? '#ff888d' : lead && i === lead ? '#6cf1d2' : '#669bfc'}"></i><b>M${w.month}</b></div>`).join('')}</div>
    <div class="fine">${
      key === 'deal' && r.d.deal
        ? say(
            `Заказ ${usd(r.contractRevenue)} · изменение остальных продаж ${usd(r.revenue - r.contractRevenue - alt.revenue)}`,
            `Order ${usd(r.contractRevenue)} · other sales change ${usd(r.revenue - r.contractRevenue - alt.revenue)}`,
          )
        : say(
            `Минимум на счёте ${usd(future.minCash)}. При текущих ценах и настройках.`,
            `Cash low ${usd(future.minCash)} with unchanged settings.`,
          )
    }</div>${impact}</div>`;
  }
  return '';
}

export function linkExplanation(s, r, alt, key, future, without) {
  const diff = r.profit - alt.profit;
  const gain = future.profit - without.profit;
  const running = future.rows.length;
  const next = running > 1 && running === without.rows.length && !future.stop && !without.stop;
  const active = r.d[key] !== alt.d[key];
  const more =
    key === 'night' && active
      ? `<div class="request-split"><span>${say('Перенос', 'Moved')} <b>${num(r.moved, 1)}${say(' млн', 'M')}</b></span><span>${say('Новые', 'New')} <b>${num(r.added, 1)}${say(' млн', 'M')}</b></span><span>${say('Скидки', 'Discounts')} <b>${usd(r.nightRebate)}</b></span></div>`
      : '';
  const multi = differences(s, r).length > 1;
  const base = multi
    ? say('Весь план', 'All edits')
    : key === 'night' && active
      ? say(`Скидка ${alt.d.night}% → ${r.d.night}%`, `Discount ${alt.d.night}% → ${r.d.night}%`)
      : say('К прежнему плану', 'Vs unchanged plan');
  const individual =
    multi && active
      ? `<button class="profit-explain single-impact" data-drivers="${key}">${say('Только', 'Only')} · ${controlNames()[key]} ${colored(r.profit - step(s, { ...r.d, [key]: s.policy[key] ?? 0 }, true).report.profit)} ↗</button>`
      : '';
  const sums =
    active || multi || differences(s, r).length
      ? `<button class="profit-explain" data-drivers="plan">${base} · ${colored(diff)} ${next ? say(`· за ${running} мес. `, `· ${running} mo `) + colored(gain) : ''} ↗</button>`
      : '';
  const warning = future.stop
    ? `<div class="danger">${say(`При таком плане деньги закончатся в М${future.rows[future.rows.length - 1].month}.`, `Cash runs out in M${future.rows[future.rows.length - 1].month} on this plan.`)} <button class="quiet" data-pick="loan">${t('loan')} →</button></div>`
    : '';
  const lag =
    key === 'buy' && r.d.buy
      ? 2
      : key === 'project' && r.d.project
        ? PROJECTS[Object.keys(PROJECTS)[r.d.project - 1]][1]
        : 0;
  const late =
    r.month + lag > 36
      ? `<div class="danger">${say('Запуск после конца партии. Затраты возникнут сейчас.', 'Launch falls after month 36. You still pay now.')}</div>`
      : '';
  const order =
    key === 'buy' && r.d.buy
      ? `<div class="fine">${say('Оплата сейчас', 'Pay now')} ${usd(r.capex)} · ${say('стоимость заказа в EV', 'order in EV')} ${usd(r.pendingValue - alt.pendingValue)}</div>`
      : key === 'rent' && r.d.rent
        ? `<div class="fine">${say('Обязательство на год', 'Total lease commitment')} ${usd(r.market.rent * r.d.rent * 720 * 12)} · ${say('после М36', 'after M36')} ${usd(r.market.rent * r.d.rent * 720 * Math.max(0, r.month + 11 - 36))}</div>`
        : '';
  const n = Math.min(6, 37 - r.month);
  const stress = ['soft', 'rush'].map((kind) => budget(s, r.d, n, kind));
  const payoff = (f) =>
    f.stop
      ? `<span class="down">${say('Продажа', 'Sale')} M${f.rows[f.rows.length - 1].month}</span>`
      : usd(f.profit);
  const stressLine = `<details class="stress"><summary>${say('Спрос', 'Demand')} ${num(stress[0].rows[0].tasks, 1)}–${num(stress[1].rows[0].tasks, 1)}${say(' млн', 'M')} · ${say('минимум денег', 'cash low')} ${usd(Math.min(future.minCash, ...stress.map((x) => x.minCash)))}</summary>
  <div class="stress-grid"><b>${n} ${say('мес.', 'mo')}</b><b>−18%</b><b>${say('План', 'Plan')}</b><b>+18%</b>
  <span>${t('profit')}</span>${[stress[0], future, stress[1]].map((f) => `<span>${payoff(f)}</span>`).join('')}
  <span>${say('Мин. денег', 'Cash low')}</span>${[stress[0], future, stress[1]].map((f) => `<span class="${f.minCash < 0 ? 'down' : ''}">${usd(f.minCash)}</span>`).join('')}</div>
  <p class="fine">${say('Три сценария при неизменном плане. Меняются объём рынка, готовность ждать до ночи и использование резерва. Факт может выйти за эти границы.', 'Three scenarios at unchanged policies. Market size, willingness to wait and reserved usage vary. Actual results can fall outside this range.')}</p></details>`;
  return sums + individual + warning + late + order + more + stressLine;
}
