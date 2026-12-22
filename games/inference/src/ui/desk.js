// Both the planning view and last month's report use the same signed ledger.
import { t } from '../../../../shared/i18n.js';
import { num } from '../../../../shared/format.js';
import {
  optionsFor,
  OPTIONS,
  PROJECTS,
  SEGMENTS,
  ratio,
  totalOf,
  SWITCHES,
  switchReady,
} from '../model/config.js';
import { contractOffer } from '../model/market.js';
import { projectAvailable, step } from '../model/engine.js';
import { factors, purchaseQuotes, investmentEffect, differences, decisionGap, materialChange, compareMonth, replay, budget, delayComparison, pairedBudget, valueBridge, equityPath } from '../model/analysis.js';
import { rateText, say, usd, signed, valueName, marketPosition, marketStory, explainValue, valueLabels, firstPassGate, industryPanel } from './render.js';

export const itemLabel = (key) =>
  ({
    ebitda: 'EBITDA',
    ebit: 'EBIT',
    fcf: say('Свободный денежный поток (FCF)', 'Free cash flow (FCF)'),
    promptBill: say('Входящие токены', 'Input tokens'),
    outputBill: say('Исходящие токены', 'Output tokens'),
    contractBill: say('Договоры', 'Contracts'),
    cacheDiscount: say('Скидка за кеш', 'Cache discounts'),
    nightRebate: say('Скидки ночью', 'Night discounts'),
    batchDiscount: say('Пакетные скидки', 'Batch discounts'),
    credits: say('Компенсации клиентам', 'Service credits'),
    network: say('Сеть и запросы', 'Network & requests'),
    verification: say('Проверка результата', 'Outcome verification'),
    processing: say('Обработка платежей', 'Payment fees'),
    energyUse: say('Энергия под нагрузкой', 'Active power'),
    cloudCost: say('Часы в облаке', 'Cloud usage'),
    standby: say('Готовность облака', 'Cloud standby'),
    payroll: say('Команда и офис', 'Team & office'),
    racks: say('Стойки', 'Racks'),
    idlePower: say('Энергия в простое', 'Idle power'),
    stack: say('Поддержка моделей', 'Model operations'),
    sales: say('Продажи', 'Sales'),
    support: t('support'),
    cm: say('Маржинальная прибыль', 'Contribution margin'),
    rentCost: say('Аренда GPU', 'GPU leases'),
    deltaAR: say('Изменение дебиторской задолженности', 'Change in receivables'),
    draw: say('Кредит / погашение', 'Draw / repayment'),
    startCash: say('В начале', 'Opening balance'),
    endCash: say('В конце', 'Closing balance'),
    capex: say('Покупка GPU', 'GPU purchases'),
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
  ['verification', -1],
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
// Served tasks, successes and requests are stored in millions.
const thousands = millions => millions * 1000;
const revenuePerThousand = r => r.filled ? r.revenue/thousands(r.filled) : 0;
function ledgerTable(r, unit) {
  const scale = {
    success: thousands(r.success),
    task: thousands(r.filled),
    request: thousands(r.requests),
    tokens: r.input + r.output,
    hour: r.hours,
    total: 1,
  }[unit];
  const places = unit === 'total' ? 0 : unit === 'tokens' ? 4 : 3;
  const lines = ledgerRows(r).filter((x) => x.subtotal || Math.abs(x.v) > 0.001 || x.key === 'nightRebate');
  const row = ({ key, v, subtotal }) => `<div class="moneyline ${subtotal ? 'sumline' : ''}">
    <span>${itemLabel(key)}</span><b class="${v < 0 ? 'down' : subtotal ? 'up' : ''}">${scale ? dollarsExact(v / scale, places) : '—'}</b>
    <small>${r.revenue > 0 ? rateText(v / r.revenue, 1) : '—'}</small></div>`;
  const fixed = lines.findIndex((x) => x.key === 'cm') + 1;
  const tail = lines.slice(fixed, -1).map(row).join('');
  return `<div class="moneyline linehead"><span>${say('Статья', 'Item')}</span><span>USD</span><span>${say('Доля¹', 'Share¹')}</span></div>
    ${lines.slice(0, fixed).map(row).join('')}
    ${unit === 'total' ? tail : `<details class="expenses"><summary>${say('Постоянные расходы и налоги', 'Fixed charges & tax')} <b>${scale ? dollarsExact((r.profit - r.cm) / scale, places) : '—'}</b></summary>${tail}</details>`}
    ${row(lines[lines.length - 1])}
    <p class="fine">${say('¹ Доля выручки. Из маржинальной прибыли оплачиваешь аренду, команду и другие постоянные расходы.', '¹ Share of net revenue. Contribution margin covers leases, payroll and other fixed costs.')}</p>`;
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
    flows.filter(([,v])=>!r.serviceMode || r.month>3 || v)
      .map(([k, v]) =>
        message(
          itemLabel(k),
          ['cfo', 'fcf', 'startCash', 'endCash'].includes(k) ? dollarsExact(v) : colored(v),
        ),
      )
      .join('') +
    (r.serviceMode && r.month<=3 ? `<p class="fine">${say('Амортизация снижает прибыль. Деньги за GPU ты заплатил при покупке.','Depreciation reduces profit. You paid for the GPUs when you bought them.')}</p>` :
    `<p class="fine">${say('Агенты приносят выручку сейчас, а деньги поступят через месяц. Компании платят через два месяца. Резерв оплачивают сразу.', 'You book revenue as you serve requests. Customers pay one month later for agent workloads and two months later for enterprise work. They prepay for reserved capacity.')}</p>` +
    message(say('Клиенты должны', 'Receivables'), dollarsExact(r.ar)) +
    message(say('Клиенты заплатят в М','Customers pay in M')+(r.month+1),dollarsExact(r.ar-Math.max(0,r.segments[1].revenue-r.reserveCash))) +
    message(say('Клиенты заплатят в М','Customers pay in M')+(r.month+2),dollarsExact(Math.max(0,r.segments[1].revenue-r.reserveCash))) +
    message(t('debt'), dollarsExact(r.debt)) +
    message(say('Доходность капитала за год (ROIC)','Annualized ROIC'), r.book+r.ar>0 ? rateText(r.roic, 1) : say('Нет базы','No capital base')) +
    `<button class="impact-strip" data-pane="value">${t('equityValue')} <strong>${dollarsExact(r.equityValue)} ↗</strong></button>`)
  );
}

function changeTable(r, base, caption) {
  const rows = profitBridge(r, base);
  const delta = r.profit - base.profit;
  const max = Math.max(1, ...rows.map((x) => Math.abs(x.change)));
  return `<p class="fine">${caption}</p>${message(say('Прибыль в базе сравнения', 'Baseline net income'), dollarsExact(base.profit))}
  ${rows
    .filter((x) => Math.abs(x.change) >= 0.5)
    .map(
      (x) => `<div class="bridge-line">
  <span>${itemLabel(x.key)}</span><div class="bridge-bar"><i style="width:${(50 * Math.abs(x.change)) / max}%;${x.change < 0 ? 'right:50%;background:#ff888d' : 'left:50%'}"></i></div>${colored(x.change)}</div>`,
    )
    .join('')}
  ${message(say('Изменение прибыли', 'Profit change'), colored(delta))}
  ${message(say('Прибыль по плану', 'Plan net income'), dollarsExact(r.profit))}
  ${message(say('Изменение денег', 'Cash impact'), colored(r.cash - base.cash))}
  <p class="fine">${say('Зелёным отмечен прирост прибыли, включая экономию. Суммы округлены до доллара.', 'Green marks gains, including cost savings. Figures are rounded to the nearest dollar.')}</p>`;
}

function volumeTable(s, r, forecast) {
  const cf = compareMonth(s, r, forecast);
  const million = (v) => num(v, 2) + say(' млн', 'M');
  const pairs = [
    [say('Было ночью', 'Organic night'), r.organic],
    [say('Перешло с дня', 'Shifted from day'), r.moved],
    [say('Новый спрос ночью', 'Additional night demand'), r.added],
    [say('Дополнительные продажи днём ≈', 'Daytime backfill ≈'), cf.refill],
    [say('Весь спрос', 'All demand'), r.tasks],
    [say('Отклонено', 'Rejected'), r.tasks - r.filled],
    [say('Принято в работу', 'Accepted'), r.filled],
    [say('Повторные попытки', 'Retries'), r.retries],
    [say('Выполнено успешно', 'Solved'), r.success],
  ];
  return (
    pairs.map(([label, v]) => message(label, million(v))).join('') +
    message(say('Скидки на прежние заказы', 'Discounts on existing orders'), dollarsExact(r.cannibalized)) +
    message(say('Прибыль к варианту без ночной скидки', 'Net income vs full overnight price'), colored(cf.nightProfit)) +
    message(t('loss'), dollarsExact(r.loss)) +
    `<p class="fine">${say('Перенос меняет время выполнения заказов, новый спрос увеличивает их число. Упущенная выручка — стоимость отклонённых заказов до вычета расходов.', 'Rescheduling changes when jobs run. New demand adds jobs. Lost revenue values the rejected jobs before costs.')}</p>`
  );
}

export function journal(s) {
  return s.history.map((r, i) => {
    const prev = s.history[i - 1];
    const edits = differences({ policy: prev?.d || createInitialState(s).policy }, r);
    const events = [];
    if (prev && r.owned > prev.owned)
      events.push(say('Поставка', 'Delivered') + ' +' + (r.owned - prev.owned) + ' GPU');
    const expired = (prev?.rented ?? (s.serviceMode ? 0 : 32)) + r.d.rent - r.rented;
    if (expired) events.push(say('Аренда истекла', 'Lease ended') + ' −' + expired);
    for (const x of s.projects) if (x.start === r.month) events.push(t(x.name) + ' ✓');
    if (prev?.deal?.end === r.month - 1) events.push(say('Конец договора', 'Contract ended'));
    if (r.month > 1 && r.market.industry.start === r.month) events.push(say('Смена спроса', 'Demand shift'));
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
    cmHour: say('Маржинальная прибыль на GPU·ч', 'Contribution per GPU-hour'),
    tasks: say('Спрос, млн', 'Demand, M'),
    loss: t('loss'),
    cloudCost: say('Расходы на облако', 'Cloud usage cost'),
    owned: say('Собственные GPU', 'Owned GPUs'),
    rented: say('Арендованные GPU', 'Leased GPUs'),
  };
}
export function chartValue(k, v) {
  if (k === 'utilization') return rateText(v, 0);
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
 <p class="fine">${say('Выбери месяц для разбора.', 'Select a month to inspect the changes.')}</p>
 ${journal(s)
   .reverse()
   .map(({ r, edits, events }) => {
     const move = edits.map((x) => names[x.key] + ' ' + readSetting(x.key, x.after)).join(' · ');
     return `<button class="journal-row" data-journal="${r.month}"><b>M${r.month}</b><span>${move ? '<i class="decision-marker">┊</i> ' + move : say('Без изменений', 'Unchanged')}${events.length ? ' <em>◆ ' + events.join(' · ') + '</em>' : ''}</span><b>${chartValue(metric, r[metric])} ↗</b></button>`;
   })
   .join('')}`;
}
function noteEmpty() {
  return `<p class="fine">${say('После первого хода здесь появятся решения и их результаты.', 'Your decisions and results appear here after the first turn.')}</p>`;
}
const deskKeys = () => ({
  fleet:say('Парк','Fleet'),
  clients:say('Услуги','Services'),
  unit: say('Юнит-экономика', 'Unit economics'),
  scenarios: say('Варианты', 'Options'),
  effect: say('Факторы', 'Drivers'),
  flow: say('Спрос', 'Demand'),
  pnl: 'P&L',
  cash: say('Деньги', 'Cash'),
  value: say('Оценка бизнеса', 'Valuation'),
  history: say('История', 'History'),
  investments: say('Окупаемость', 'Payback'),
  outlook: say('Рынок', 'Market'),
});
// The player can set any available policy directly from this comparison.
function valueDate(month) {
  return month === 36 ? say('Итог М36', 'Final equity in M36') :
    say(`Оценка на М${month}`, `Equity at M${month}`);
}

// Fix the end date, keep all other edits and show the two absolute totals.
// A forced sale is not comparable to a complete forecast.
function leaseTiming(s,future) {
  const timing=delayComparison(s,future,'rent');
  if (!timing) return '';
  if (timing.sale) return `<div class="fine lease-timing">${say(
    `При переносе аренды на месяц придётся продать компанию в М${timing.sale}.`,
    `Waiting a month to lease forces a sale in M${timing.sale}.`)}</div>`;
  const {from,through,now,later,delta}=timing;
  return `<div class="live-bill lease-timing">
    <div>${say('Прибыль','Net income')} M${from}–${through} · ${say('старт аренды','lease start')}</div>
    <div><span>M${from} <b>${dollarsExact(now)}</b></span> → <span>M${from+1} <b>${dollarsExact(later)}</b></span></div>
    ${say('Эффект отсрочки на месяц','Impact of waiting one month')} ${colored(delta)}</div>`;
}

function scenarioTable(start, r, key, fact, horizon, measure = 'profit') {
  const valid = (k) => available(start,k) &&
    (!SWITCHES[k] || switchReady(start, k)) &&
    !(k === 'deal' && start.deal?.end >= r.month) &&
    !(k === 'project' && !Object.keys(PROJECTS).some((n) => projectAvailable(start, n, r.market)));
  const names = controlNames();
  if (!valid(key)) key = start.serviceMode ? 'burst':'night';
  const options = optionsFor(key,start).filter(
    (v) =>
      !v ||
      (key === 'project'
        ? projectAvailable(start, Object.keys(PROJECTS)[v - 1], r.market)
        : key !== 'loan' || (v < 0 ? start.debt > 0 : start.debt < 2400000)),
  );
  const limit = Math.min(6, 37 - r.month);
  const n = (horizon ?? (start.serviceMode && start.month===1 ? 1 : 6)) === 1 ? 1 : limit;
  const baseline = fact ? null : budget(start, r.d, n);
  const cell = (x) => `<span class="${x < 0 ? 'down' : ''}">${usd(x)}</span>`;
  const cellFor = (f) =>
    f.stop ? `<span class="down">${say('Продажа', 'Sale')} M${f.rows.at(-1).month}</span>` : cell(f[measure]);
  const rows = options
    .map((v) => {
      const d = { ...r.d, [key]: v };
      const picked = r.d[key] === v;
      const label = `<b>${picked ? '✓ ' : ''}${readSetting(key, v)}</b>`;
      if (fact) {
        const one = step(start, d).report;
        return `<button class="scenario" disabled aria-pressed="${picked}">${label}<span>${rateText(one.utilization, 0)}</span>${cell(one.profit)}${cell(one.cash)}</button>`;
      }
      const mid = picked ? baseline : budget(start, d, n);
      const low = budget(start, d, n, 'soft'),
        high = budget(start, d, n, 'rush');
      const delta = picked
        ? say('В плане', 'Selected')
        : mid.stop || baseline.stop
          ? mid.stop ? say('Вынужденная продажа','Forced sale') : say('Без продажи','Avoids forced sale')
          : 'Δ ' + colored(mid[measure] - baseline[measure]);
      const floor = Math.min(low.minCash, mid.minCash, high.minCash);
      const divergence = !picked && !baseline.stop && !mid.stop && n>1 &&
        (mid.profit-baseline.profit)*(mid.value-baseline.value)<0;
      const other = measure==='value'?'profit':'value';
      const tradeoff = divergence ? `<small>${other==='profit' ? t('profit')+' M'+r.month+'–'+(r.month+n-1) : say('Стоимость','Equity')+' M'+(r.month+n-1)} · Δ ${colored(mid[other]-baseline[other])}</small>` : '';
      return `<button class="scenario" data-try="${key}" data-option="${v}" aria-pressed="${picked}">
      ${label}${cellFor(low)}${cellFor(mid)}${cellFor(high)}
      <small><span>${delta}</span><span>${say('Мин. остаток', 'Min. cash')} ${cell(floor)}</span></small>${tradeoff}</button>`;
    })
    .join('');
  const period = fact
    ? ''
    : `<div class="horizon-picker scenario-metrics">
      <button data-measure="profit" aria-pressed="${measure === 'profit'}">${say('Прибыль','Profit')}</button>
      <button data-measure="value" aria-pressed="${measure === 'value'}">${say('Стоимость','Value')}</button>
      ${[...new Set([1, limit])]
        .map(
          (v) => `<button data-horizon="${v}" aria-pressed="${v === n}">${v} ${say('мес.', 'mo')}</button>`,
        )
        .join('')}</div>
      ${measure === 'value' ? `<div class="value-date">${valueDate(r.month + n - 1)} · ${say('стоимость собственного капитала','equity value')}</div>` : ''}`;
  const caption = fact
    ? say(
        'Сравнение за месяц при фактическом спросе. Галочка отмечает твой выбор.',
        'Each option uses actual demand for that month. The check mark shows your choice.',
      )
    : say(
        'Нажми строку, чтобы изменить план. Δ — разница с текущим планом при базовом спросе. Минимальный остаток учитывает три сценария. Разовые заказы не повторяются.',
        'Select a row to update the plan. Δ compares it with the current plan at base demand. Minimum cash is the lowest balance across three scenarios. One-time orders do not recur.',
      );
  return `<select data-options aria-label="${say('Сравнить варианты', 'Compare options')}">${Object.keys(
    names,
  )
    .filter(valid)
    .map((k) => `<option value="${k}" ${k === key ? 'selected' : ''}>${names[k]}</option>`)
    .join('')}</select>
  ${period}${key==='rent' && baseline && r.d.rent ? leaseTiming(start,baseline) : ''}<div class="scenario linehead"><span>${say('Решение', 'Choice')}</span><span>${fact ? say('Загр.', 'Load') : '−18%'}</span><span>${fact ? t('profit') : say('База', 'Base')}</span><span>${fact ? t('cash') : '+18%'}</span></div>${rows}<p class="fine">${caption}</p>`;
}
const unitKeys = () => ({
  success: say('1 000 решённых задач', '1,000 successful tasks'),
  task: say('1 000 принятых задач', '1,000 accepted tasks'),
  request: say('1 000 запросов', '1,000 requests'),
  tokens: say('1 млн токенов', '1M tokens'),
  hour: say('1 час GPU', '1 GPU-hour'),
});
export function investmentTrail(s, through, focus) {
  const effects = [];
  for (let month = through; month > 0; --month) {
    for (const key of ['project', 'buy']) {
      const item = investmentEffect(s, month, key, through);
      if (item) effects.push(item);
    }
  }
  if (!effects.length)
    return `<p class="fine">${say('После оплаты здесь появятся проекты и покупки GPU. До оплаты смотри прогноз в «Вариантах».', 'Projects and GPU purchases appear here after payment. For forecasts, open Options.')}</p>`;
  const time = (x) => (x.sold ? say(`Продажа в М${x.sold}`, `Sold in M${x.sold}`) : '');
  return (
    `<p class="fine">M${through} · ${say('Отмена убирает вложение, отсрочка сдвигает его на месяц. Остальные заявки повторяем, если они доступны. Эффекты могут пересекаться.', 'Cancellation skips the investment. Delay moves it back one month. We replay later orders where possible. Effects can overlap.')}</p>` +
    effects
      .sort((a, b) => {
        const rank = (x) => (focus === x.key + x.month ? 2 : Number(x.launch === through));
        return rank(b) - rank(a);
      })
      .map((x, i) => {
        const last = x.points.at(-1);
        const blocked = (path, label) => path?.unavailable?.length
          ? `<p class="fine">${label} · ${path.unavailable.map(g=>t(g.service)+' (M'+g.month+')').join(', ')}. ${say('Эффект включает потерю этих заказов.', 'The difference includes the lost business.')}</p>` : '';
        const peak = Math.max(1, ...x.points.map((v) => Math.abs(v.fcf)));
        const label = x.key === 'buy' ? s.history[x.month - 1].d.buy + ' GPU' : t(x.name);
        const bars = x.points
          .map((v) => {
            const height = (Math.abs(v.fcf) / peak) * 48;
            return `<i title="M${v.month} · ${dollarsExact(v.fcf)}" style="height:${height}%;bottom:${v.fcf < 0 ? 50 - height : 50}%;background:${v.fcf < 0 ? '#ff9489' : '#59e2bc'}"></i>`;
          })
          .join('');
        return `<details class="payback" ${!i ? 'open' : ''}>
        <summary>M${x.month} · ${label}<span>FCF ${colored(last.fcf)}</span></summary>
        <div class="fine">${say('Оплата', 'Paid')} ${dollarsExact(x.cost)} · ${say('Запуск', 'Live')} M${x.launch}</div>
        ${s.lab && through>=x.launch && !x.sold?`<div class="fine">M${through} · ${say('Выручка','Revenue')} ${colored(last.revenue)} · ${say('Облако и энергия','Cloud and power cost')} ${signed(last.compute)}${x.name==='cache'?' · '+say('Скидка за кеш','Cache discounts')+' '+usd(last.discount):''}</div>`:''}
        <div class="pay-bars" aria-hidden="true">${bars}</div>
        <div class="between fine"><span>M${x.month}</span><span>${say('Накопленный FCF', 'Cumulative FCF')}</span><span>M${last.month}</span></div>
        ${message(say('Δ прибыли за М', 'Net income change in M') + last.month, colored(last.monthly))}
        ${message(say('Δ прибыли с оплаты', 'Net income change since payment'), colored(last.profit))}
        ${message(say('Δ денежного потока', 'Cash flow impact'), colored(last.fcf))}
        ${message(say('Окупилось впервые', 'First cash payback'), x.recovery ? 'M' + x.recovery : say('Пока нет', 'Pending'))}
        ${x.sold ? `<p class="fine">${say('Без вложения пришлось бы продать бизнес в М', 'Skipping the investment forces a sale in M')}${x.sold}. ${say('Сравнение заканчивается в месяце продажи.', 'The comparison ends in the month of sale.')}</p>` : ''}
        ${blocked(x, say('Без вложения недоступно', 'Unavailable without investment'))}
        ${blocked(x.deferred, say('При отсрочке недоступно', 'Unavailable if delayed'))}
        ${message(say('Эффект вложения против отмены', 'Equity vs cancellation'), colored(x.delta))}
        ${
          x.deferred
            ? message(
                say('Эффект старта сейчас вместо М', 'Equity vs delaying until M') + (x.month + 1),
                colored(x.deferred.delta),
              ) +
              (x.deferred.sold
                ? `<p class="fine">${say('При переносе', 'If delayed')} · ${time(x.deferred)}</p>`
                : '')
            : `<p class="fine">${through === 36 && x.month === 36 ? say('При отсрочке первый платёж выйдет за пределы партии.', 'A delay would move the order past month 36.') : x.busy ? say('Перенос невозможен без изменения следующей заявки.', 'Delaying would displace the next order.') : say('Для сравнения с переносом нужен ещё один месяц.', 'One more month is needed to compare a delay.')}</p>`
        }
        <details><summary>${say('По месяцам', 'Month by month')}</summary>
          <div class="pay-point fine"><b>M</b><span>Δ ${say('прибыли', 'profit')}</span><span>Σ FCF</span></div>
          ${x.points.map((v) => `<div class="pay-point"><b>${v.month}</b>${colored(v.monthly)}${colored(v.fcf)}</div>`).join('')}
        </details></details>`;
      })
      .join('')
  );
}

function unitRevenueLine(prev,r) {
  const unit=x=>usd(revenuePerThousand(x),2);
  return say('Выручка за 1 000 задач','Revenue per 1,000 tasks')+' '+unit(prev)+' → '+unit(r);
}

function monthlyHeadline(start, r) {
  const prev = start.history.at(-1);
  const change = materialChange(prev,r);
  if (!change) return null;
  const {kind, revenue, filled, driver} = change;
  const reason = {
    loss: say('Компания перешла в убыток', 'The company swung to a loss'),
    recovery: say('Компания вышла из убытка', 'The company is no longer losing money'),
    revenue: say('Резко упала выручка', 'Revenue fell sharply'),
    volume: say('Обслужили меньше задач', 'Fewer tasks served'),
    profit: say('Резко снизилась прибыль', 'Net income fell sharply'),
  };
  const growth = x => x == null ? '' : ' (' + (x > 0 ? '+' : '') + rateText(x,0) + ')';
  const comparison = `M${prev.month} → M${r.month}`;
  const volume = say('Обслужено задач','Tasks served')+' '+num(prev.filled,1)+' → '+num(r.filled,1)+say(' млн','M')+growth(filled);
  const sales = t('revenue')+' '+usd(prev.revenue)+' → '+usd(r.revenue)+growth(revenue);
  const facts = [sales, volume];
  if (driver.key !== 'revenue' && Math.abs(driver.delta) >= 5000)
    facts.push(say('Вклад в изменение прибыли','Profit driver')+' · '+t(driver.key)+' '+colored(driver.delta));
  if (filled <= -.1 && revenue >= 0 && prev.filled && r.filled) {
    facts.push(unitRevenueLine(prev,r));
  } else if (revenue <= -.1 || filled <= -.1) facts.push(marketPosition(r));
  return { kind, lead:`<b>${reason[kind]}</b> · ${comparison}<br>${t('profit')} ${usd(prev.profit)} → ${usd(r.profit)}`,
    why:facts.join('<br>') };
}

// Compare like with like: the same edit versus the same previous policy,
// first under expected demand and then under the realized demand draw.
function decisionInsight(edits,a,b,drivers,gap) {
  if (!edits.length) return '';
  const flipped=Math.round(a.profit)*Math.round(b.profit)<0;
  if (!flipped && Math.abs(gap)<Math.max(4000,Math.abs(a.profit)*.5)) return '';
  const driver=drivers.find(x=>x.delta*gap>0);
  if (!driver) return '';
  const qty=v=>num(v,2)+say(' млн','M');
  const diff=(label,key)=>label+' '+colored(a[key])+' → '+colored(b[key])+'.';
  const night=edits.length===1 && edits[0].key==='night';
  const benefit=x=>x.b.dayRejected-x.r.dayRejected;
  const more=b.b.tasks>a.b.tasks;
  const pressure=b.b.dayRejected-a.b.dayRejected;
  if(driver.key==='revenue') {
    const sales=diff(say('Δ выручки','Revenue impact'),'revenue');
    if(night && b.moved>.005 && benefit(b)>.005 && pressure>.005 && benefit(b)-benefit(a)>.005 && gap>0) {
      const expected=a.b.dayRejected<.005
        ? (more ? say('Спрос превысил прогноз. Днём не хватило GPU.', 'Demand beat the forecast. Daytime capacity ran short.')
          : say('По прогнозу днём хватало GPU.', 'We expected enough capacity during the day.'))
        : say(`Без скидки ждали ${qty(a.b.dayRejected)} отказов днём.`,`We expected ${qty(a.b.dayRejected)} daytime rejections under the old rate.`);
      return expected+' '+say(`Перенос на ночь сократил отказы с ${num(b.b.dayRejected,2)} до ${qty(b.r.dayRejected)}.`,
        `Shifting work overnight cut daytime rejections from ${qty(b.b.dayRejected)} to ${qty(b.r.dayRejected)}.`)+' '+sales;
    }
    if(night && b.moved>.005 && benefit(b)>=0 && benefit(a)-benefit(b)>.005 && gap<0) {
      return (b.b.dayRejected<.005 ? say('Днём хватило бы места и при прежнем тарифе. Скидку получили и прежние клиенты.',
        'Daytime demand would have fit at the previous rate. Existing night customers got the discount too.')
        : say(`Перенос на ночь освободил место для ${qty(benefit(b))} задач вместо ${qty(benefit(a))}.`,
          `Moving work overnight saved ${qty(benefit(b))} daytime orders vs ${qty(benefit(a))} forecast.`))+' '+sales;
    }
    const units=b.filled-a.filled;
    if(Math.abs(units)>=.005 && gap*units>0) {
      const constraint=Math.abs(pressure)>.005 && Math.sign(benefit(b)-benefit(a))===Math.sign(units);
      if (constraint && edits.length===1 && edits[0].key==='burst' && benefit(b)>.005 && benefit(a)>.005)
        return say(`Облако помогло принять ещё ${qty(benefit(b))} дневных задач. Ожидали ${qty(benefit(a))}.`,
          `Overflow let you serve ${qty(benefit(b))} more daytime jobs. You expected ${qty(benefit(a))}.`)+' '+sales;
      const what=constraint ? say(`Дневные отказы по старому плану · прогноз ${qty(a.b.dayRejected)}, при фактическом спросе ${qty(b.b.dayRejected)}. По новому плану — ${qty(b.r.dayRejected)}.`,
            `Daytime rejections on the old plan · ${qty(a.b.dayRejected)} forecast, ${qty(b.b.dayRejected)} at actual demand. New plan · ${qty(b.r.dayRejected)}.`)
        : say(`Изменение числа выполненных задач · прогноз ${qty(a.filled)}, факт ${qty(b.filled)}.`,
            `Change in tasks served · ${qty(a.filled)} forecast, ${qty(b.filled)} actual.`);
      return what+' '+sales;
    }
    // Realized revenue per task includes discounts, service credits and mix.
    // Avoid attributing its movement to a particular tariff without evidence.
    if ([a.r,a.b,b.r,b.b].every(x=>x.filled>0)) {
      const rate=revenuePerThousand;
      const change=x=>rate(x.r)-rate(x.b);
      if (Math.abs(change(b)-change(a))>=.005)
        return say('Δ выручки за 1 000 задач','Revenue impact per 1,000 tasks')+
          ' '+colored(change(a),2)+' → '+colored(change(b),2)+'. '+sales;
    }
    return say('С прежним планом выручка составила бы ','The previous plan would have generated ')+
      dollarsExact(b.b.revenue)+say(', с новым ',', the new plan ')+dollarsExact(b.r.revenue)+'. '+sales;
  }
  if(driver.key==='cloud') {
    const forecast=a.b.standby+a.b.cloudCost, observed=b.b.standby+b.b.cloudCost;
    const stable = Math.round(observed)===Math.round(forecast);
    const context = stable
      ? Math.round(b.r.cloud)!==Math.round(a.r.cloud)
        ? say(`В облаке оплачено ${num(b.r.cloud)} GPU·ч при прогнозе ${num(a.r.cloud)}.`,
              `Billed cloud usage reached ${num(b.r.cloud)} GPU-hours vs ${num(a.r.cloud)} forecast.`)
        : say(`Облако по старому плану · ${dollarsExact(observed)}.`,`Cloud bill under the old plan · ${dollarsExact(observed)}.`)
      : say(`Счёт за облако по старому плану · прогноз ${dollarsExact(forecast)}, при фактическом спросе ${dollarsExact(observed)}.`,
            `The old plan would have cost ${dollarsExact(observed)} in cloud fees vs ${dollarsExact(forecast)} forecast.`);
    return context+' '+(b.r.serviceMode && a.cloud<0 && b.cloud<0
        ? say(`Доплата по новому плану · прогноз ${dollarsExact(-a.cloud)}, факт ${dollarsExact(-b.cloud)}.`,
              `Extra cloud spend under the new plan · ${dollarsExact(-a.cloud)} forecast, ${dollarsExact(-b.cloud)} actual.`)
        : diff(say('Экономия','Savings'),'cloud'));
  }
  if(driver.key==='tax') return diff(say('Влияние налога на прибыль','Tax impact on profit'),'tax');
  const direction=more ? say('выше','above') : say('ниже','below');
  const pct=a.b.tasks ? Math.round(Math.abs(b.b.tasks/a.b.tasks-1)*100) : 0;
  return (pct ? say(`Спрос при прежнем плане на ${pct}% ${direction} прогноза. `,
    `Demand under the old plan was ${pct}% ${direction} forecast. `):'')+
    diff(say('Экономия на расходах без облака и налогов','Savings excluding cloud and tax'),'other');
}


// A month-over-month change and a decision's incremental effect can
// point in opposite directions. Both comparisons use the same actual P&L.
function opposingResults(prev,r,a,b,edits,comparison,headline) {
  if (!prev || !b.b) return '';
  const trend=r.profit-prev.profit;
  if (Math.round(trend)*Math.round(b.profit)>=0) return '';
  const pct=prev.profit>0 && r.profit>=0 ? Math.round(100*trend/prev.profit) : 0;
  const change=pct ? (pct>0?'+':'')+num(pct)+'%' : colored(trend);
  const oldRate=edits.length===1 && ['input','output','night','batchDeal'].includes(edits[0].key);
  const base=oldRate ? say('Прибыль по старому тарифу','Profit at the previous rate') : say('Прибыль по прежнему плану','Profit under the previous plan');
  const volume=prev.filled && r.filled && r.filled<=.9*prev.filled && r.revenue>=prev.revenue
    ? `<p class="receipt-impact">${say('Обслужено задач','Tasks served')} −${rateText(1-r.filled/prev.filled,0)}<br>${unitRevenueLine(prev,r)}</p>` : '';
  const title=headline?.kind==='loss' ? say('Компания перешла в убыток','The company swung to a loss') :
    headline?.kind==='recovery' ? say('Компания вышла из убытка','Back in profit') : t('profit');
  return `<div class="profit-contrast"><b>${title} · M${prev.month} → M${r.month}</b><br>${dollarsExact(prev.profit)} → ${dollarsExact(r.profit)} (${change})
    <p class="discovery"><b>${comparison}</b><br>${base} <b>${dollarsExact(b.b.profit)}</b><br>${say('Эффект','Impact')} ${colored(b.profit)} · ${say('прогноз','forecast')} ${colored(a.profit)}</p>${volume}</div>`;
}

export function gapExplanation(start, r) {
  const { edits, expected: a, observed: b, drivers, gap } = decisionGap(start,r);
  const effect = !!b.b;
  const night = edits.some(x => x.key === 'night');
  const topic = !edits.length ? t('profit')
    : edits.length > 1 ? say('Все изменения', 'Combined changes')
    : edits[0].key === 'project' ? readSetting('project',edits[0].after)
    : controlNames()[edits[0].key] + ' · ' + readSetting(edits[0].key, edits[0].after);
  const labels = {
    revenue: t('revenue'), cloud: say('Экономия на облаке', 'Cloud savings'),
    other: say('Остальные расходы', 'Other costs'), tax: t('tax'),
  };
  const quantity = n => num(n,2) + say(' млн','M');
  const changeQty = n => (n >= .005 ? '+' : '') + quantity(n);
  const against = start.policy.night;
  const singleNight = night && edits.length === 1;
  const incremental = singleNight && against > 0;
  // Levels use actual and expected results for the same plan. Differences
  // compare two plans within each demand draw. Never mix their drivers.
  const miss = r.profit - a.r.profit;
  const surprise = a.r.profit >= 0 && r.profit < 0;
  const driver = factors(a.r,r).sort((x,y)=>Math.sign(miss)*(y.delta-x.delta))[0];
  const higher = driver.key === 'revenue' ? driver.delta>0 : driver.delta<0;
  const amount = dollarsExact(Math.abs(driver.delta));
  const volume = a.r.filled ? Math.round((r.filled/a.r.filled-1)*100) : 0;
  const reason = Math.abs(miss)<.5 ? say('Прибыль совпала с прогнозом.','Net income matched the forecast.') :
    t(driver.key) + say(` на ${amount} ${higher?'выше':'ниже'} прогноза.`,
      ` ${['variable','fixed','rentCost','commercial'].includes(driver.key)?'were':'was'} ${amount} ${higher?'above':'below'} forecast.`) +
    (driver.key==='revenue' && volume && !surprise ? say(` Обслужено на ${Math.abs(volume)}% ${volume>0?'больше':'меньше'} задач.`,
      ` You served ${Math.abs(volume)}% ${volume>0?'more':'fewer'} tasks.`) : '');
  const company = `<div class="company-result"><b>M${r.month} · ${t('profit')}</b>
    <span>${say('Прогноз','Forecast')} ${colored(a.r.profit)} → ${say('факт','actual')} ${colored(r.profit)}</span></div>`;
  const comparison = singleNight
    ? say(`Скидка ${r.d.night}% против ${against}%`, `${r.d.night}% off vs ${against}%`)
    : edits.length===1 && edits[0].key in start.policy
      ? controlNames()[edits[0].key] + ' · ' + readSetting(edits[0].key,edits[0].before) + ' → ' + readSetting(edits[0].key,edits[0].after)
      : topic;
  const lead = effect ? `<b>${comparison}</b> · ${say('Δ прибыли','Δ net income')}<br>
    ${say('Прогноз','Forecast')} ${colored(a.profit)} → ${say('факт','actual')} ${colored(b.profit)}` : company;
  const why = [];
  if (singleNight && a.added >= .005) {
    const diff = (b.added/a.added-1)*100;
    if (Math.abs(diff)>=0.5) {
      const what = incremental
        ? say(`Прирост спроса от повышения скидки с ${against}% до ${r.d.night}%`,
          `Extra demand from raising the discount from ${against}% to ${r.d.night}%`)
        : say('Новый спрос от скидки','New demand from the discount');
      why.push(what + say(` на ${num(Math.abs(diff))}% ${diff < 0 ? 'ниже' : 'выше'} прогноза.`,
        ` was ${num(Math.abs(diff))}% ${diff < 0 ? 'below' : 'above'} forecast.`));
    }
  }
  if (incremental) why.push(say(`Всего новых задач ${quantity(b.r.added)} при прогнозе ${quantity(a.r.added)}.`,
    `Total new tasks ${quantity(b.r.added)} vs ${quantity(a.r.added)} forecast.`));
  if (effect && Math.abs(b.cloud-a.cloud) >= 1 && a.cloud >= 0 && b.cloud >= 0 && (night || drivers[0].key === 'cloud'))
    why.push(say(`На облаке сэкономили ${dollarsExact(b.cloud)} вместо ${dollarsExact(a.cloud)}.`,
      `Cloud savings were ${dollarsExact(b.cloud)} vs ${dollarsExact(a.cloud)} forecast.`));
  if (!effect) why.push(reason);
  if (!why.length && Math.abs(gap) >= .5) {
    const top = drivers[0];
    const label = top.key==='cloud' ? say('Облако','Cloud') : labels[top.key];
    const direction = top.delta>0;
    why.push(top.key==='revenue'
      ? say(`Эффект решения на выручку оказался на ${dollarsExact(Math.abs(top.delta))} ${direction?'выше':'ниже'} прогноза.`,
        `The change in revenue from this decision was ${dollarsExact(Math.abs(top.delta))} ${direction?'above':'below'} forecast.`)
      : say(`${label} · изменение расходов из-за решения на ${dollarsExact(Math.abs(top.delta))} ${direction?'ниже':'выше'} прогноза.`,
        `${label} · the change in costs was ${dollarsExact(Math.abs(top.delta))} ${direction?'below':'above'} forecast.`));
  }
  const planNote = !effect ? '' : singleNight && !against
    ? say(`Без скидки прибыль составила бы ${colored(b.b.profit)}.`, `At full price, net income would have been ${colored(b.b.profit)}.`)
    : say(`При альтернативном плане прибыль составила бы ${colored(b.b.profit)}.`,
      `Net income under the alternative would have been ${colored(b.b.profit)}.`);
  const relief = surprise && singleNight && !against && b.profit<0 && gap>=1
    ? say(`Скидка обошлась на ${dollarsExact(gap)} дешевле, чем ожидалось.`,
      `The discount cost ${dollarsExact(gap)} less than expected.`) : '';
  const row = (name,left,right,format=colored) =>
    `<div><span>${name}</span><span>${format(left)}</span><span>${format(right)}</span></div>`;
  const heading = effect ? say('Влияние на прибыль','Net income impact') : t('profit');
  const separate = edits.length < 2 ? '' : `<section class="income-bridge"><b>${say('Вклад каждого решения в прибыль', 'Net income by decision')}</b>
    ${edits.map(x => {
      const without = step(start,{...r.d,[x.key]:x.before}).report;
      return message(controlNames()[x.key]+' · '+readSetting(x.key,x.after),colored(r.profit-without.profit));
    }).join('')}
    <p>${say('Каждая строка сравнивает факт с тем же месяцем без одного изменения. Эффекты пересекаются, складывать их нельзя.', 'Each row compares actual results with the same month without that change. Effects can overlap, so the rows may not add up.')}</p></section>`;
  const detail = `${separate}<div class="gap-table">
    ${row(say('Компания','Company'),t('next'),t('actual'),v=>v)}
    ${row(t('revenue'),a.r.revenue,r.revenue,v=>dollarsExact(v))}
    ${row(t('profit'),a.r.profit,r.profit)}
    ${effect ? row(say('Прибыль альтернативы','Alternative net income'),a.b.profit,b.b.profit) : ''}
    ${row(say('Задачи','Tasks'),say('Прогноз','Forecast'),say('Факт','Actual'),v=>v)}
    ${night ? row(say('Перенос на ночь','Shifted to night'),a.r.moved,b.r.moved,quantity) +
      row(say('Всего новых','Total new'),a.r.added,b.r.added,quantity) : ''}
    ${row(say('Всего обслужено','Total served'),a.r.filled,b.r.filled,quantity)}
    ${effect ? row(singleNight ? say('База · скидка ','Base · discount ')+against+'%' : say('К прежнему плану','Vs previous plan'),
      say('Прогноз','Forecast'),say('Факт','Actual'),v=>v) +
      (night ? row(say('Δ переноса','Δ shifted'),a.moved,b.moved,changeQty) +
        row(say('Δ новых','Δ new'),a.added,b.added,changeQty) +
        row(say('Отказы днём · база','Daytime rejections · base'),a.b.dayRejected,b.b.dayRejected,quantity) +
        row(say('Отказы днём · план','Daytime rejections · plan'),a.r.dayRejected,b.r.dayRejected,quantity) : '') +
      row(say('Δ обслуженных','Δ served'),a.filled,b.filled,changeQty) : ''}
    ${row(say('Вклад в прибыль','Profit drivers'),say('Прогноз','Forecast'),say('Факт','Actual'),v=>v)}
    ${Object.keys(labels).map(k=>row(k==='cloud' && !effect ? say('Облако','Cloud') : labels[k],a[k],b[k])).join('')}
    ${effect ? row(heading,a.profit,b.profit) : ''}
    </div><p class="fine">${say('Прибыль к прогнозу','Net income vs forecast')} ${colored(miss)}.
    ${effect ? say('Эффект решения к прогнозу','Decision impact vs forecast') + ' ' + colored(gap) + '.' : ''} ${effect ? say('В каждом столбце сравниваем два плана при одинаковых внешних условиях.','Each column compares the two plans under the same market conditions.')
      : say('Один план при прогнозном и фактическом спросе.','The same plan under forecast and actual demand.')}
    ${say('Экономия со знаком плюс.','Savings are positive.')}</p>`;
  const headline = monthlyHeadline(start,r);
  const insight = decisionInsight(edits,a,b,drivers,gap);
  const contrast=opposingResults(start.history.at(-1),r,a,b,edits,comparison,headline);
  const reversal=Math.round(a.profit)*Math.round(b.profit)<0;
  return { lead, contrast, reversal, insight, why: why.join(' '), detail, company, reason, effect, surprise, planNote, relief, edits, base: b.b, headline };
}

// A condensed statement for the unopened ledger. Every line reconciles
// to the same revenue and profit as the full P&L, including prepaid work.
function businessSummary(r) {
  const cloud = r.standby + r.cloudCost;
  if (r.serviceMode && r.month<=3) return `<section class="summary-pnl">
    ${message(t('revenue'),dollarsExact(r.revenue))}
    ${message(say('Облако','Cloud'),dollarsExact(-cloud))}
    ${message(say('Остальные расходы и налог','Other costs and tax'),dollarsExact(r.profit-r.revenue+cloud))}
    <button class="impact-strip" data-pane="pnl">${t('profit')} · P&L ↗ ${colored(r.profit)}</button>
    <p class="fine">${say('Стоимость на старте равна деньгам и стоимости GPU. В первые полгода покупатели всё больше смотрят на прибыль.', 'Your starting value is cash plus the cost of your GPUs. Buyers put more weight on earnings as you build a six-month record.')}</p>
  </section>`;
  const charges = r.revenue - cloud - r.rentCost - r.payroll - r.ebit;
  return `<section class="summary-pnl">
    ${message(t('revenue'),dollarsExact(r.revenue))}
    ${message(say('Облако с резервом','Cloud incl. standby'),dollarsExact(-cloud))}
    ${message(say('Аренда GPU','GPU leases'),dollarsExact(-r.rentCost))}
    ${message(itemLabel('payroll'),dollarsExact(-r.payroll))}
    ${message(say('Прочие расходы и амортизация','Other expenses incl. depreciation'),dollarsExact(-charges))}
    ${message(say('Проценты и налог','Interest and tax'),dollarsExact(-r.interest-r.tax))}
    <button class="impact-strip" data-pane="pnl">${t('profit')} · P&L ↗ ${colored(r.profit)}</button>
    <button class="impact-strip" data-pane="cash">${say('Изменение остатка','Change in cash')} ↗ ${colored(r.fcf+r.loan)}</button>
    <button class="impact-strip" data-pane="value">${say('Оценка компании','Equity value')} ↗ <b>${dollarsExact(r.equityValue)}</b></button>
    <p class="fine">${say('В первые полгода оценка всё меньше зависит от стоимости GPU и всё больше от прибыли. Деньги на счёте и долги клиентов повышают оценку, кредиты снижают.', 'Over six months, earnings gradually replace the book value of your GPUs in the valuation. Add cash and receivables to enterprise value, then subtract debt.')}</p>
  </section>`;
}

// This compares the two lines on the chart within the same month.
// The existing bridge below it compares the player's two successive months.
export function relativeValue(s,r,view) {
  const offset = view.offset || 0;
  if (r.month<=offset) return '';
  const other = view.origin || equityPath(s,offset).passive;
  const ref = other.history[r.month-1];
  if (!ref) return ''; // no made-up reports after an early sale
  const gap = r.equityValue - ref.equityValue;
  const prev = s.history[r.month-2], before = other.history[r.month-2];
  const old = prev && before ? prev.equityValue - before.equityValue : 0;
  if (Math.abs(gap)<.5 && Math.abs(old)<.5) return '';
  const then = prev && before ? valueBridge(before,prev) : {};
  const drivers = Object.entries(valueBridge(ref,r)).map(([k,v])=>[k,v-(then[k]||0)])
    .sort((a,b)=>Math.abs(b[1])-Math.abs(a[1]));
  const labels = valueLabels();
  const heading = view.origin ? say('К исходной партии','Vs. original run') :
    say('Разница с игрой без вмешательства','Value added vs. no changes');
  const profit = drivers[0][0]==='earnings';
  const baseline = view.origin ? say('в исходной партии','in the original run') : say('без вмешательства','with no changes');
  const explanation = profit ? say(
    `Средняя операционная прибыль за месяц у тебя ${usd(r.margin)}, ${baseline} — ${usd(ref.margin)}. В М${r.month} вес прибыли в оценке составляет ${rateText(r.evidence,0)}.`,
    `Your monthly operating profit averages ${usd(r.margin)} vs. ${usd(ref.margin)} ${baseline}. Earnings carry ${rateText(r.evidence,0)} of the weight in M${r.month}.`) : '';
  return `<section class="income-bridge value-comparison">
    <b>${heading} · M${r.month-1} → M${r.month}</b>
    <div>${colored(old)} → ${colored(gap)}</div>
    ${Math.abs(drivers[0][1])>=.5 ? message(labels[drivers[0][0]],colored(drivers[0][1])) : ''}
    ${explanation?`<p>${explanation}</p>`:''}
    <details><summary>${say('Как изменилась разница','Change in the gap')} · ${colored(gap-old)}</summary>
      ${drivers.filter(([,v])=>Math.abs(v)>=.5).map(([k,v])=>message(labels[k],colored(v))).join('')}
    </details></section>`;
}

// Only the quotes standing at the beginning of the month are comparable.
// The closing report already contains next month's rival bids.
function quoteBars(start,r){
  if(!start.lab || start.legacy11)return '';
  const rates=[
    [say('Входящие','Your input'),r.d.input/100],
    [say('Исходящие','Your output'),r.d.output/100],
    ['Flux',start.rivals[0].price],['Meridian',start.rivals[1].price],
    [say('Рынок','Market'),r.market.index],
  ];
  const top=Math.max(1,...rates.map(x=>x[1]));
  return `<div class="quote-bars"><b>${say('Тарифы в М','Rates in M')}${r.month} · ${say('к стартовым','vs launch')}</b>
    ${rates.map(([name,v])=>`<div><span>${name}</span><i style="--width:${v/top*100}%"></i><b>${rateText(v,0)}</b></div>`).join('')}</div>`;
}

export function reportReady(s,k) {
  if(k==='fleet') return s.neo && s.month>=2;
  if(k==='clients')return s.neo?s.month>=3:s.serviceMode && available(s,'dev');
  if (!s.serviceMode || s.done) return true;
  if (k==='investments') return s.projects.length>0 || s.fleet.length>1;
  return s.month >= ({summary:0, pnl:1, effect:1, scenarios:1, cash:1, flow:1, unit:3, history:3, value:3, outlook:6}[k] ?? 0);
}
export function deskView(s, prior, pred, key, view) {
  const fact = (view.fact || view.pane === 'investments') && s.month > 0;
  const month = fact ? Math.min(view.month || s.month, s.month) : pred.month;
  const r = fact ? s.history[month - 1] : pred;
  const start = !fact
    ? s
    : month === s.month && prior
      ? prior
      : replay(
          s,
          s.history.slice(0, month - 1).map((x) => x.d),
        );
  const pane = (reportReady(s,view.pane) && view.pane) || (fact ? 'pnl' : s.neo && s.month>=2?'fleet':'summary'),
    unit = view.unit || 'success';
  const changes = differences(start, r);
  const old = step(start, {}, !fact).report;
  const unchanged = fact && !changes.length;
  const base = unchanged ? step(start,r.d,true).report : old;
  const cmp =
    unchanged ? say('Прогноз до хода', 'Original forecast') : say('Без изменений плана', 'Unchanged plan');
  let body = '';
  if (pane === 'summary') body = businessSummary(r);
  else if (pane==='fleet') body=fleetLedger(start,r,fact);
  else if (pane==='clients') body=productLedger(r)+portfolioLedger(s,r, fact);
  else if (pane === 'unit') {
    const cover = r.cm > 0 ? (r.filled * (r.cm - r.profit - r.tax)) / r.cm : null;
    body =
      `<select aria-label="${say('Единица расчёта', 'Unit')}" data-desk-unit>${Object.entries(unitKeys())
        .map(([k, v]) => `<option value="${k}" ${k === unit ? 'selected' : ''}>${v}</option>`)
        .join('')}</select>` +
      ledgerTable(r, unit) +
      message(say('Маржинальная прибыль на GPU·ч', 'Contribution per GPU-hour'), usd(r.cmHour, 2)) +
      message(
        say('Безубыточный объём', 'Break-even volume'),
        cover != null ? num(cover, 1) + say(' млн', 'M') : '—',
      ) +
      `<p class="fine">${say('При текущем составе заказов и марже на задачу.', 'At the current mix and contribution per task.')}</p>`;
  } else if (pane === 'scenarios' && !fact && view.pair)
    body = pairPanel(start, r, view.pair, view.horizon, view.bridge);
  else if (pane === 'scenarios')
    body = (fact || (s.serviceMode && s.month<3) ? '' : `<button class="pair-open" data-pair-open>⇄ ${say('Сравнить два решения', 'Combine two decisions')} ↗</button>`) + scenarioTable(
      start,
      r,
      view.optionKey || (fact && changes[0]?.key) || key || 'night',
      fact,
      view.horizon,
      view.measure,
    );
  else if (pane === 'outlook') body = quoteBars(start,r) + industryPanel(r, !s.done && !fact && (!s.serviceMode || ['portfolio','billing','sales','batchDeal'].every(k=>available(s,k))));
  else if (pane === 'investments') body = investmentTrail(s, fact ? month : s.month, view.investment);
  else if (pane === 'history') body = timeline(s, view.metric);
  else if (pane === 'pnl') body = ledgerTable(r, 'total') +
    `<details class="cloud-detail"><summary>${say('Из чего складывается счёт за облако?', 'Cloud bill breakdown')} · ${usd(r.cloudCost + r.standby)}</summary>
      ${message(say('Вычисления', 'Compute'),usd(r.cloudWorkCost))}
      ${message(say('Защита от очередей', 'Queue buffer'),usd(r.cloudBufferCost))}
      ${message(say('Резерв по контракту', 'Unused contract capacity'),usd(r.cloudHeldCost))}
      ${message(say('Готовность', 'Standby fee'),usd(r.standby))}
    </details>`;
  else if (pane === 'cash') body = moneyFlow(r);
  else if (pane === 'value') {
    body =
      (changes.length
        ? message(say('К плану на начало М', 'Vs. plan at start of M')+r.month, colored(r.equityValue - old.equityValue))
        : '') + (fact ? relativeValue(s,r,view) + marketStory(s,month,view.offset,true) : '') + explainValue(r, s.history[month - 2]);
  } else if (pane === 'flow') body = volumeTable(start, r, !fact);
  else {
    const comparisons = { plan: say('Если ничего не менять', 'Unchanged plan') };
    if (start.month) comparisons.prev = say('Прошлый месяц', 'Previous month');
    if (fact) comparisons.forecast = say('Прогноз до хода', 'Original forecast');
    for (const c of changes) comparisons[c.key] = say('Без решения · ', 'Without · ') + t(c.key);
    if (r.d.night) comparisons.alt = say('Без ночной скидки', 'Full night price');
    else if (start.policy.night) comparisons.alt = say(`Прежняя скидка ${start.policy.night}%`,`Previous discount of ${start.policy.night}%`);
    let which = view.comparison;
    if (!Object.prototype.hasOwnProperty.call(comparisons, which))
      which = unchanged ? 'forecast' : !changes.length && start.month ? 'prev' : 'plan';
    let check = old;
    if (which === 'prev') check = start.history[start.month - 1];
    if (which === 'forecast') check = unchanged ? base : step(start, r.d, true).report;
    if (which === 'alt') check = step(start, { ...r.d, night: r.d.night ? 0 : start.policy.night }, !fact).report;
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
          ? say('Изменение прибыли с прошлого месяца по статьям.', 'Changes in net income since last month, by line item.')
          : which === 'forecast'
            ? say('Сравниваем факт с прогнозом для одного и того же плана.', 'Actual results vs forecast for the same plan.')
            : say(
                'Оба плана рассчитаны на одном рынке. Влияние отдельных решений может пересекаться.',
                'Both plans face the same market. Individual effects can overlap.',
              ),
      );
  }
  if (pane === 'effect' && fact) {
    const gap = gapExplanation(start,r);
    body = `${gap.contrast || (gap.headline ? `<div class="month-alert">${gap.headline.lead}<p>${gap.headline.why}</p></div>` : '')}
      <details class="gap-archive"><summary>${say('Прогноз и факт','Forecast vs actual')} · M${month}</summary>
      ${gap.effect ? gap.company + '<p>'+gap.reason+'</p>' : ''}<p>${gap.lead}</p>${gap.insight ? `<p>${gap.insight}</p>` : ''}<p>${gap.why}</p>${gap.detail}</details>` + body;
  }
  const compareLabel =
    changes.length || base !== old
      ? `<span>${cmp} · ${dollarsExact(base.profit)}</span><strong>Δ ${say('прибыли', 'profit')} ${colored(r.profit - base.profit)} ↗</strong>`
      : `<span>${say('Прибыль', 'Profit')} · ${dollarsExact(r.profit)}</span><strong>${say('Сравнить варианты', 'Compare plans')} ↗</strong>`;
  const history = fact
    ? `<div class="history-nav"><button data-month="${month - 1}" ${month <= 1 ? 'disabled' : ''}>‹</button>
    <select aria-label="${say('Месяц отчёта', 'Report month')}" data-history>${s.history.map((x) => `<option value="${x.month}" ${x.month === month ? 'selected' : ''}>M${x.month} · ${pane === 'value' ? say('Стоимость', 'Value') : say('Прибыль', 'Profit')} ${usd(pane === 'value' ? x.equityValue : x.profit)}</option>`).join('')}</select>
    <button data-month="${month + 1}" ${month >= s.month ? 'disabled' : ''}>›</button></div>`
    : '';
  return `<aside class="ledger" data-joint="${!!(view.pair && !fact && pane === 'scenarios')}"><div class="desk-heading"><b>${say('Аналитика', 'Analytics')}</b>
    <div>${s.done ? '' : `<button data-period="plan"  aria-pressed="${!fact}">${t('next')} ${pred.month}</button>`}${s.month ? `<button data-period="fact" aria-pressed="${!!fact}">${t('actual')} ${fact ? month : s.month}</button>` : ''}</div></div>
    ${history}${s.serviceMode&&pane==='scenarios'?`<button class="small-nav" data-pane="pnl">← ${say('К отчётам','Reports')}</button>`:''}<div class="desk-nav" data-compact="${!!s.serviceMode && pane==='scenarios'}">${Object.entries(deskKeys()).filter(([k])=>reportReady(s,k))
      .map(([k, v]) => `<button data-pane="${k}" aria-pressed="${pane === k}">${v}</button>`)
      .join('')}</div>
    ${(pane !== 'summary' || changes.length) && !['effect', 'scenarios', 'history', 'value', 'investments', 'outlook'].includes(pane) ? `<button class="impact-strip" data-pane="${changes.length || base !== old ? 'effect' : 'scenarios'}">${compareLabel}</button>` : ''}
    ${fact && ['effect', 'value'].includes(pane) && (r.research || r.capex || s.projects.some((x) => x.start === month) || s.fleet.some((x) => x.start === month && month > 1)) ? `<button class="impact-strip" data-pane="investments">${say('Запуск и окупаемость', 'Launch and payback')} ↗</button>` : ''}
    ${body}
    ${s.done || (s.serviceMode && s.month<12) ? '' : `<button class="quiet" data-action="full">${say('Все отчёты и графики', 'All reports and charts')} · M${month} →</button>`}</aside>`;
}

import { createInitialState } from '../model/engine.js';
import { fleetLedger,capacityTerms,cloudHypothesis } from './cloud.js';
import { growingBook, portfolioLedger } from './studio.js';
import { productLedger } from './lab.js';
import { available, CHANNELS } from '../model/growth.js';
export const controlNames = () => ({
  live:t('live'),dev:t('dev'),corp:t('corp'),agent:t('agent'),effort:t('effort'),
  input: t('input'),
  output: t('output'),
  night: t('night'),
  batchDeal: say('Пакетная скидка', 'Batch discount'),
  billing: say('Оплата', 'Billing'),
  burst: say('Лимит облака', 'Cloud limit'),
  service: t('service'),
  portfolio: say('Модели', 'Models'),
  sales: t('sales'),
  buy: say('Купить GPU', 'Buy GPUs'),
  rent: say('Аренда на год', 'Lease for 1 year'),
  loan: say('Кредит', 'Credit'),
  deal: say('Контракт', 'Contract'),
  caching: t('caching'),
  compression: t('compression'),
  project: say('Разработка', 'Engineering'),
});
const readSetting = (k, v) => {
  if (k === 'billing') return v ? say('За проверенный результат', 'Per verified success') : say('Токены', 'Tokens');
  if (k === 'portfolio') return ['Lite', 'Lite → Pro', 'Pro', say('По сегменту', 'By segment')][v];
  return valueName(k, v);
};
export function cueFor(s, r, key) {
  if(key==='agent'&&s.lab&&r.month>=27)return say('Каждый шаг читает растущий контекст. Сверь цену успеха и стоимость проверок.', 'Each step reads a longer context. Check billing per success and the cost of verification.');
  if (key==='effort') return say('При оплате за токены клиент платит и за обдумывание. При оплате за успех ты берёшь эти затраты на себя.', 'Token pricing bills for reasoning. On a fixed fee per success you carry the extra cost.');
  if (key==='corp' && r.lab && r.deal) return say('До конца контракта на поддержку уйдёт минимум $27,6 тыс. в месяц.', 'Contract support costs at least $27.6K a month until expiry.');
  if (CHANNELS[key] && !s.policy[key]) return say('Можно принимать заказы с этого месяца. Проверь, хватит ли GPU в пик.',
    'You can start this month. Check whether the extra traffic fits at peak times.');
  if (CHANNELS[key]) return say('Команда обходится в ','Support costs ')+usd(CHANNELS[key].cost)+say(' в месяц. Приостановив приём, потеряешь постоянные заказы.',' a month. Pausing erases recurring demand.');
  if (SWITCHES[key]) {
    const other = step(s, { ...r.d, [key]: r.d[key] ? 0 : 1 }, true).report;
    const gain = (r.profit - other.profit) * (r.d[key] ? 1 : -1);
    const delta = (gain >= 0 ? '+' : '') + usd(gain);
    const share = rateText(r.market.industry.reuse * SEGMENTS[3].reuse, 0);
    return key === 'caching'
      ? say(
          `Повторные префиксы у агентов — ${share}. Влияние кеша на прибыль за месяц — ${delta}.`,
          `Agent prefix reuse is ${share}. Monthly net income impact of caching: ${delta}.`,
        )
      : say(
          `${r.d.compression === 2 ? 'Только Lite' : 'Обе модели'} против полной точности · ${delta} за месяц.`,
          `${r.d.compression === 2 ? 'Lite only' : 'Both models'} vs. full precision · ${delta}/mo.`,
        );
  }
  const expiry = totalOf(s.leases, (x) => (x.end === s.month ? x.units : 0));
  const market = rateText(r.market.index, 0);
  const night = num(r.organic, 1);
  const wait = num(Math.max(...r.windows.map((w) => w.wait)), 0);
  const extra = num(r.retries, 1);
  const empty = rateText(1 - r.utilization, 0);
  const rate = usd(r.market.rent * 720, 0);
  const load = rateText(ratio(r.segments[4].hours, r.hours), 0);
  const loss = usd(r.loss);
  const missed = rateText(1 - ratio(r.success, r.filled), 1);
  const wave = r.market.rows.findIndex((x) => x.screened);
  const quote = r.deal || contractOffer(r.market, 1);
  const bid = rateText(quote.fee / (quote.tasks * (4600 * 0.96 + 530 * 3.5) * r.market.index), 0);
  const dealLabel = valueName('deal', quote.size + (quote.guaranteed ? 2 : 0));
  const project =
    r.market.version > r.generation
      ? say(
          `На рынке V${r.market.version + 1}, у тебя V${r.generation + 1}.`,
          `V${r.market.version + 1} is available. You run V${r.generation + 1}.`,
        )
      : say(
          `На ответы уходит ${rateText(ratio(r.decode, r.prefill + r.decode), 0)} вычислений.`,
          `Decoding uses ${rateText(ratio(r.decode, r.prefill + r.decode), 0)} of compute.`,
        );
  return {
    night: say(
      `Ночью уже выполняется ${night} млн задач. На них тоже действует скидка.`,
      `${night}M tasks already run overnight. They also get the discount.`,
    ),
    rent: expiry
      ? say(`Аренда ${expiry} GPU истекла.`, `The lease on ${expiry} GPUs expired.`)
      : say(`Аренда — ${rate} за GPU в месяц на год.`, `A one-year lease costs ${rate} per GPU per month.`),
    buy: say(
      `G${r.market.gen + 1} за ${usd(r.market.unit)}. Поставка в М${r.month + 2}.`,
      `G${r.market.gen + 1} costs ${usd(r.market.unit)}. Delivery in M${r.month + 2}.`,
    ),
    burst: say(
      `Облако ${usd(r.standby + r.cloudCost)}. ${r.loss>=.5 ? 'Упущено '+loss : r.tasks-r.filled<1e-8 ? 'Все задачи обслужены' : 'Потери выручки менее $1'}. `,
      `Cloud ${usd(r.standby + r.cloudCost)}. ${r.loss>=.5 ? 'Lost revenue '+loss : r.tasks-r.filled<1e-8 ? 'All tasks served' : 'Under $1 in lost revenue'}. `,
    ),
    input: say(`Твой тариф ${r.d.input}%, рынок ${market}.`, `Your rate ${r.d.input}%, market ${market}.`),
    output: say(
      `Твой тариф ${r.d.output}%, рынок ${market}.`,
      `Your rate ${r.d.output}%, market ${market}.`,
    ),
    service: say(
      `Для ${rateText(r.market.industry.urgent, 0)} пользователей чатов и компаний важна скорость. Ожидание в пик — ${wait} мс.`,
      `${rateText(r.market.industry.urgent, 0)} of chat and enterprise customers are latency-sensitive. Peak wait is ${wait} ms.`,
    ),
    portfolio:
      wave >= 0
        ? say(
            `${t(r.segments[wave].id)} · допуск к ${rateText(r.segments[wave].coverage, 1)} задач с порогом точности.`,
            `${t(r.segments[wave].id)} · eligible for ${rateText(r.segments[wave].coverage, 1)} of accuracy-screened jobs.`,
          )
        : say(`У компаний ${rateText(r.market.industry.routine,0)} типовых задач. Доля нерешённых — ${missed}.`, `Routine work accounts for ${rateText(r.market.industry.routine,0)} of enterprise tasks. ${missed} remain unsolved.`),
    billing: r.d.billing
      ? say(
          `Проверка ${num(r.checked, 1)} млн задач обойдётся в ${usd(r.verification)}.`,
          `Checking ${num(r.checked, 1)}M jobs costs ${usd(r.verification)}.`,
        )
      : say(
          `Проверить можно ${rateText(r.verifiable, 0)} задач. Повторов — ${extra} млн.`,
          `${rateText(r.verifiable, 0)} of tasks can be verified. Expect ${extra}M retries.`,
        ),
    batchDeal: say(`На пакеты уходит ${load} времени GPU.`, `Batch work uses ${load} of GPU time.`),
    project:
      r.d.project === 1
        ? say(
            `Доля повторных префиксов у агентов — ${rateText(r.market.industry.reuse * SEGMENTS[3].reuse, 0)}. Резерв памяти добавит 8% нагрузки.`,
            `Agent prefix reuse is ${rateText(r.market.industry.reuse * SEGMENTS[3].reuse, 0)}. Memory overhead adds 8% to the workload.`,
          )
        : project,
    loan: say(`На счёте к концу месяца ${usd(r.cash)}.`, `Cash at month end ${usd(r.cash)}.`),
    sales: say(
      `Свободно ${empty} парка. Компании платят через два месяца, агенты — через один.`,
      `${empty} of GPUs are idle. Enterprise customers pay after two months, agent users after one.`,
    ),
    deal: quote.guaranteed
      ? say(
          `${dealLabel} · сейчас ${usd(r.reserveCash)}. Простой резерва ${num(r.held)} ч G1.`,
          `${dealLabel} · ${usd(r.reserveCash)} now. Idle reserve ${num(r.held)} G1 h.`,
        )
      : say(
          `Цена ${dealLabel} — ${bid} от рыночной. При резервировании клиент платит ${rateText(r.market.reserveRate, 0)} от фиксированной ставки.`,
          `The ${dealLabel} contract pays ${bid} of the market price. The reserved rate is ${rateText(r.market.reserveRate,0)} of the fixed rate.`,
        ),
  }[key];
}

export const leverGroups=(s)=>[
      [say('Мощность','Capacity'),['burst','night','buy','rent','loan']],
      [say('Услуги API','API services'),['live','dev','corp','agent','effort','sales','deal']],
      [say('Тарифы','Pricing'),['input','output','batchDeal','billing']],
      [say('Технологии','Engineering'),['project','portfolio','service',...Object.keys(SWITCHES).filter(k=>switchReady(s,k))]],
    ];

export function leversRail(s, r, key, nextTopic) {
  const names = controlNames(),
    edits = differences(s, r);
  const reason = cueFor(s, r, key);
  const row = (k) => {
    if (!available(s,k)) return '';
    const vals = optionsFor(k,s),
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
   <button class="pick" data-next="${k === nextTopic}" data-pick="${k}" ${lock ? 'disabled' : ''} aria-pressed="${key === k}">
    <span>${k === nextTopic ? '◆ ' : ''}${names[k]}</span><b>${value} ${lock ? '' : '›'}</b>
   </button>
   ${key === k && !s.lab ? `<button class="row-cue" data-review>◆ ${reason} ↗</button>` : ''}
   ${slider ? `<input type="range" min="0" max="${vals.length - 1}" step="1" value="${idx}" aria-label="${names[k]}" aria-valuetext="${value}" data-dial="${k}" style="--fill:${(idx / (vals.length - 1)) * 100}%">` : ''}
   ${change ? `<button class="undo" data-undo="${k}">↶ ${say('Вернуть', 'Restore')} ${readSetting(k, change.before)}</button>` : ''}</div>`;
  };
  const pending = s.fleet
    .filter((x) => x.start >= r.month && x.start > 1)
    .map((x) => say(`+${x.units} GPU в М${x.start}`, `+${x.units} GPUs in M${x.start}`));
  const leases = s.leases
    .filter((x) => x.end >= r.month)
    .map((x) => say(`${x.units} в аренде до М${x.end}`, `${x.units} leased through M${x.end}`));
  const payment =
    s.deal && s.deal.end >= r.month
      ? [
          say(
            `Контракт до М${s.deal.end} · ${s.deal.guaranteed ? 'минимум авансом' : 'оплата через 2 мес.'}`,
            `Contract through M${s.deal.end} · ${s.deal.guaranteed ? 'minimum prepaid' : '2 mo payment lag'}`,
          ),
        ]
      : [];
  let version=1;
  const tech = s.projects.map((x) => {
    const k = Object.keys(SWITCHES).find((key) => SWITCHES[key] === x.name);
    return (
      (s.serviceMode && x.name==='upgrade'?'V'+(++version):t(x.name)) + (x.start > r.month ? ' · M' + x.start : k && !r.d[k] ? say(' · выкл.', ' · off') : ' ✓')
    );
  });
  if (s.serviceMode) {
    const groups=leverGroups(s);
    return `<aside class="control-rail">
      <div class="desk-heading"><b>${say('Решения','Decisions')}</b>${edits.length?`<button data-action="reset">↶ ${t('reset')}</button>`:'M'+r.month}</div>
      ${groups.map(([name,group])=>{
        const keys=group.filter(k=>available(s,k));
        if(!keys.length) return '';
        const selected=keys.includes(key),count=edits.filter(x=>keys.includes(x.key)).length;
        return `<details data-group-name="${group[0]}" ${selected||count?'open':''}><summary>${name} <small>${count ? '✓ '+count : keys.length}</small></summary>${keys.map(row).join('')}${selected && s.lab?`<button class="row-cue" data-review>◆ ${reason} ↗</button>`:''}${s.legacy11 && s.month>=12 && group[0]==='project'?`<button class="impact-strip" data-pick="portfolio" data-testlab>${say('Бенчмарк','Benchmark')} · 16 GPU ↗</button>`:''}</details>`;
      }).join('')}
      <div class="fine">${[...leases.slice(0,1),...pending,...payment,...tech].join(' · ')}</div>
      ${leases.length>1 ? `<details><summary>${say('График возврата GPU','Lease schedule')}</summary>${leases.join('<br>')}</details>`:''}${growingBook(s,r)}
    </aside>`;
  }
  return `<aside class="control-rail"><div class="desk-heading"><b>${say('Решения', 'Decisions')}</b>${edits.length ? `<button data-action="reset">↶ ${t('reset')}</button>` : `<span>M${r.month}</span>`}</div>
   <div class="keycode"><span>● ${say('Открыто', 'Open')}</span><span>◆ ${say('Сравнить', 'Compare')}</span><span>● ${say('Изменено', 'Edited')}</span></div>
   ${['burst', 'night', 'input', 'output', 'batchDeal', 'billing', 'portfolio', 'service', 'sales'].map(row).join('')}
   ${Object.keys(SWITCHES)
     .filter((k) => switchReady(s, k))
     .map(row)
     .join('')}
   <h4>${say('Заказы и обязательства', 'Orders and commitments')}</h4>
   ${['buy', 'rent', 'deal', 'project', 'loan'].map(row).join('')}
   <div class="fine">${[...leases, ...pending, ...payment, ...tech].join(' · ')}</div>
  </aside>`;
}

// Keep the plan intact when quoting another route. Each quote runs the
// full dispatch, including contract priority, repeats and queue penalties.
function routeQuotes(s, r) {
  const ordinary = rateText(r.market.industry.routine, 0);
  const line = (cols) => cols.map(v=>`<span>${v}</span>`).join('');
  const head = [say('Модель','Route'),say('Решено, млн','Solved, M'),say('Облако','Cloud'),t('profit')];
  return `<section class="mini-lab quotes">
    <strong>${say('Четыре варианта на одном рынке', 'Four routes on the same market')} · M${r.month}</strong>
    <p class="fine">${r.market.industry.routine < 0.005
      ? say('На сложных задачах компаний и агентов сравни затраты на повторы Lite с ценой вызова Pro.',
          'Compare the cost of Lite retries with calling Pro for complex enterprise and agent tasks.')
      : say(`У компаний ${ordinary} типовых задач. Lite реже ошибается на них, а клиенты ориентируются на цены малых моделей.`,
          `Routine work accounts for ${ordinary} of enterprise tasks. Lite makes fewer mistakes on those tasks, and buyers compare its price with smaller models.`)}</p>
    <div class="route-line fine">${line(head)}</div>
    ${OPTIONS.portfolio.map(portfolio=>{
      const active = portfolio === r.d.portfolio;
      const x = active ? r : step(s,{...r.d, portfolio},true).report;
      return `<button type="button" class="route-line" data-route="${portfolio}" aria-pressed="${active}">
        ${line([readSetting('portfolio', portfolio),num(x.success,1),usd(x.cloudCost + x.standby),
          `<b class="${posClass(x.profit)}">${usd(x.profit)}</b>`])}
        ${x.cash < 0 ? `<small class="down">${say('Риск продажи','Sale risk')}</small>` : ''}
      </button>`;
    }).join('')}
    <div class="fine">${say('Нажми строку, чтобы сменить маршрут. Цены и парк останутся прежними. В расходы на облако входит плата за готовность.',
      'Select a route to apply it. Rates and fleet size stay fixed. Cloud costs include the standby fee.')}</div>
  </section>`;
}

function routeLab(r, segment) {
  if (r.serviceMode && !r.segments[segment]?.tasks) segment=r.segments.findIndex(x=>x.tasks>0);
  const x = r.segments[segment],
    u = x.unit;
  const before = 1000,
    again = Math.round(before * u.retry),
    ok = Math.round(before * u.success);
  const icon = (v, k, n) => `<div><b>${v}</b><span>${k}</span><small>${n}</small></div>`;
  const rate = (n) => usd(n / 1000, 2);
  return `<section class="mini-lab">
   <select aria-label="${t('segment')}" data-sample>${r.segments.map((x, i) => r.serviceMode&&!x.tasks?'':`<option value="${i}" ${segment === i ? 'selected' : ''}>${t(x.id)}</option>`).join('')}</select>
   ${firstPassGate(r, segment)}
   <div class="chain">${icon('1 000', say('задач', 'tasks'), num(u.input / u.requests) + ' ' + say('на входе', 'in'))}<i>→</i>
   ${icon('+' + again, say('повторов', 'retries'), u.fallback ? 'Lite → Pro' : say('та же модель', 'same model'))}<i>→</i>
   ${icon(ok, say('решено', 'solved'), rateText(u.success, 1))}</div>
   <div class="dual"><span>${say('1 000 запросов', '1,000 requests')} <b>${rate(u.perRequest)}</b></span>
   <span>${say('1 000 успехов', '1,000 successes')} <b>${rate(u.perSuccess)}</b></span></div>
   ${message(say('Из них за повторы на 1 000 решённых задач', 'Retry fees per 1,000 successful tasks'), rate(u.retryBill / u.success))}
   ${message(say('В этом сегменте можно проверить', 'Verifiable in this segment'), rateText(x.verifiable, 0))}
   <details class="bill-split"><summary>${say('Что выгодно клиенту?', 'Which costs the customer less?')}</summary>
   <div class="fine">${say('Для сравнения взяты 1 000 решённых задач с проверкой. Цена учитывает повторы и попадания в кеш.', 'Both prices cover 1,000 verified successes, including retries and cache hits.')}</div>
   ${message(say('За токены', 'Metered'), rate(x.tokenPerSuccess))}
   ${message(say('За успех', 'Per success'), rate(x.outcomePerSuccess))}
   ${message(say('Расходы на проверку', 'Verification costs'), rate(x.checkCost / u.success))}
   <div class="fine">${say('Проверка оплачивается даже при ошибке. При оплате за результат кеш снижает затраты, а цена для клиента остаётся прежней.', 'Failed attempts still incur verification costs. Under outcome pricing, cache hits save compute without cutting the customer’s bill.')}</div>
   </details>
   ${
     r.d.billing
       ? message(say('Доля заказов с оплатой за результат', 'Share billed per outcome'), rateText(x.resultShare, 0)) +
         message(say('Проверка 1 млн задач', 'Cost to verify 1M tasks'), usd(x.checkCost, 0))
       : ''
   }
   <div class="fine">${say('Счёт до ночных и пакетных скидок и компенсаций. Контракты исключены.', 'Noncontract charges before overnight and batch discounts and service credits.')}</div></section>`;
}
function clientele(r) {
  const max = Math.max(1, ...r.segments.map((x) => Math.abs(x.cm)));
  return `<section class="mix"><div class="fine">${say('Маржинальная прибыль по сегментам', 'Contribution margin by segment')}</div>
    ${r.segments.map((x, i) => r.serviceMode&&!x.tasks?'':`<button data-client="${i}" title="${say('Посмотреть экономику задачи', 'See task economics')}"><span>${t(x.id)}</span><i><em style="width:${(100 * Math.abs(x.cm)) / max}%;background:${x.cm < 0 ? '#ff9290' : '#59d6bb'}"></em></i><b>${usd(x.cm)} ↗</b></button>`).join('')}</section>`;
}
export function decisionScene(s, r, key, view, alt, future, without) {
  if(key==='effort')return '';
  const gate = r.market.rows.findIndex(x => x.threshold);
  if (['billing', 'portfolio', 'input', 'output'].includes(key))
    return (key === 'portfolio' ? routeQuotes(s, r) : '') + routeLab(r, view.segment ?? (key === 'portfolio' && gate >= 0 ? gate : 3));
  if (key === 'sales') return clientele(r);
  if (SWITCHES[key]) {
    const other = step(s, { ...r.d, [key]: r.d[key] ? 0 : 1 }, true).report;
    const on = r.d[key] ? r : other,
      off = r.d[key] ? other : r;
    const mode = key === 'compression' ? valueName(key, on.d[key]) : say('Эффект включения', 'Impact of switching on');
    const unit = (v) => ratio(v.prefill + v.decode, v.success);
    return `<div class="mini-lab mode-impact"><b>${mode} · M${r.month}</b>
      ${key === 'compression' ? firstPassGate(r, gate) : ''}
      ${message(say('Часы G1 на 1 млн решённых задач', 'G1 hours per 1M successful tasks'), num(unit(off), 1) + ' → ' + num(unit(on), 1))}
      ${
        key === 'caching'
          ? message(say('Скидка за повторный ввод', 'Cached input discount'), usd(on.cacheDiscount))
          : message(
              say('Доля решённых среди принятых', 'Success rate on accepted tasks'),
              rateText(ratio(off.success, off.filled), 1) + ' → ' + rateText(ratio(on.success, on.filled), 1),
            )
      }
      ${message(t('revenue'), colored(on.revenue - off.revenue))}
      ${message(say('Маржинальная прибыль', 'Contribution'), colored(on.cm - off.cm))}
      ${message(t('profit'), colored(on.profit - off.profit))}</div>`;
  }
  if (key === 'service' || key === 'batchDeal') {
    const batch = key === 'batchDeal';
    const note = batch
      ? say(
          `Перенесено ${num(r.batchShift, 1)} млн · ожидание ${num(r.batchWait, 1)} ч`,
          `${num(r.batchShift, 1)}M moved · wait ${num(r.batchWait, 1)} h`,
        )
      : say(
          `Компенсации ${usd(r.credits)} · упущенная выручка ${usd(r.loss)}`,
          `Service credits ${usd(r.credits)} · lost revenue ${usd(r.loss)}`,
        );
    return `<div class="mini-lab"><div class="fine">${batch ? say('Загрузка после переноса', 'Load after scheduling') : say('Задержка в очереди', 'Queue delay')}</div>
    <div class="slots">${r.windows
      .map(
        (w, i) => `<button data-hall="${i}">
     <small>${['00–06', '06–12', '12–18', '18–24'][i]}</small><b>${batch ? rateText(w.base / w.capacity, 0) : num(w.wait) + say(' мс', ' ms')}</b>
     <i style="width:${Math.min(100, batch ? (100 * w.base) / w.capacity : w.wait / 6)}%"></i></button>`,
      )
      .join('')}</div>
    ${note}</div>`;
  }
  if (key === 'deal' || key === 'project' || key === 'loan' || key === 'buy') {
    const lead = !r.d[key]
      ? 0
      : key === 'deal'
        ? r.deal?.guaranteed
          ? 0
          : 2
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
    let wait = '';
    if (lead && ['project','buy'].includes(key)) {
      const timing=delayComparison(s,future,key);
      if (timing) wait = timing.sale
        ? say(`При отсрочке не хватит денег в М${timing.sale}.`,`Waiting a month causes a cash shortfall in M${timing.sale}.`)
        : message(say('Прибыль против отсрочки на месяц','Profit vs one-month delay')+
            ' · '+each.length+say(' мес.',' mo'),colored(-timing.delta));
    }
    let impact = '';
    if (lead && future.rows[lead] && without.rows[lead] && ['project', 'buy'].includes(key)) {
      const a = without.rows[lead],
        b = future.rows[lead];
      const usage = (x) => ratio(x.prefill + x.decode, x.success);
      impact = `<div class="launch-impact"><b>${say('После запуска', 'After launch')} · M${b.month}</b>
      ${message(say('Часы G1 на 1 млн решённых задач', 'G1 hours per 1M successful tasks'), num(usage(a), 1) + ' → ' + num(usage(b), 1))}
      ${message(say('Изменение затрат на часы в облаке', 'Change in cloud usage charges'), dollarsExact(b.cloudCost - a.cloudCost))}
      ${message(say('Изменение выручки', 'Revenue change'), colored(b.revenue - a.revenue))}
      ${message(say('Влияние на прибыль в месяце запуска', 'Net income impact at launch'), colored(b.profit - a.profit))}
      <p class="fine">${say('Сравнение с тем же планом без этой заявки.', 'Compared with the same plan without this order.')}</p></div>`;
    }
    const max = Math.max(1, ...each.map((x) => Math.abs(x.cash)));
    return `<div class="mini-lab"><div class="between"><b>${say('Деньги на конец месяца', 'Closing cash')}</b>
    <span>${lead ? label + ' · M' + (r.month + lead) : key === 'deal' && r.deal?.guaranteed ? say('Аванс ', 'Prepaid ') + usd(r.reserveCash) : say('План', 'Plan')}</span></div>
    <div class="horizon">${each.map((w, i) => `<div class="${lead && lead === i ? 'launch' : ''}" title="${dollarsExact(w.cash)}"><span>${usd(w.cash)}</span><i style="height:${Math.max(3, (43 * Math.abs(w.cash)) / max)}px;background:${w.cash < 0 ? '#ff888d' : lead && i === lead ? '#6cf1d2' : '#669bfc'}"></i><b>M${w.month}</b></div>`).join('')}</div>
    <div class="fine">${
      key === 'deal' && r.d.deal
        ? say(
            `Заказ ${usd(r.contractRevenue)} · изменение остальных продаж ${usd(r.revenue - r.contractRevenue - alt.revenue)}`,
            `Order ${usd(r.contractRevenue)} · other sales change ${usd(r.revenue - r.contractRevenue - alt.revenue)}`,
          )
        : say(
            `В базовом сценарии на счёте не меньше ${usd(future.minCash)}.`,
            `Base case cash low of ${usd(future.minCash)}.`,
          )
    }</div>${key === 'deal' && r.d.deal ? message(say('Мин. остаток', 'Min. cash'), usd(future.minCash)) + message(say('Простой резерва · ч G1', 'Idle reserve · G1 h'), num(r.held)) : ''}${wait}${impact}</div>`;
  }
  return '';
}

export function linkExplanation(s, r, alt, key, future, without, alert, stress, preview = '') {
  const diff = r.profit - alt.profit;
  const gain = future.profit - without.profit;
  const running = future.rows.length;
  const next = running > 1 && running === without.rows.length && !future.stop && !without.stop;
  const active = r.d[key] !== alt.d[key];
  const multi = differences(s, r).length > 1;
  const base = multi
    ? say('Прибыль по всем изменениям', 'Combined profit impact')
    : key === 'night' && active
      ? say(`Скидка ${alt.d.night}% → ${r.d.night}%`, `Discount ${alt.d.night}% → ${r.d.night}%`)
      : say('Изменение прибыли', 'Net income change');
  const individual =
    multi && active
      ? `<button class="profit-explain single-impact" data-drivers="${key}">${say('Влияние на прибыль', 'Net income impact')} · ${controlNames()[key]} ${colored(r.profit - step(s, { ...r.d, [key]: s.policy[key] ?? 0 }, true).report.profit)} ↗</button>`
      : '';
  const sums =
    active || multi || differences(s, r).length
      ? `<button class="profit-explain" data-drivers="plan"><span class="long-delta">${base}</span><span class="short-delta">Δ M${r.month}</span> · ${colored(diff)} ${next ? say(`· за ${running} мес. `, `· ${running} mo `) + colored(gain) : ''} ↗</button>`
      : '';
  const warning = future.stop
    ? `<div class="danger">${say(`При таком плане придётся продать компанию в М${future.rows[future.rows.length - 1].month}.`, `This plan forces a sale in M${future.rows[future.rows.length - 1].month}.`)} <button class="quiet" data-pick="loan">${t('loan')} →</button></div>`
    : '';
  const lag =
    key === 'buy' && r.d.buy
      ? 2
      : key === 'project' && r.d.project
        ? PROJECTS[Object.keys(PROJECTS)[r.d.project - 1]][1]
        : 0;
  const late =
    r.month + lag > 36
      ? `<div class="danger">${say('Проект запустится после М36, а платить нужно сейчас.', 'Launch falls after month 36. You still pay upfront.')}</div>`
      : '';
  const order =
    s.neo && (key==='buy' || key==='rent') ? capacityTerms(s,r) :
    key === 'buy' && r.d.buy
      ? `<div class="fine">${say('Оплата сейчас', 'Pay now')} ${usd(r.capex)} · ${say('стоимость заказа в EV', 'order in EV')} ${usd(r.pendingValue - alt.pendingValue)}</div>`
      : key === 'rent' && r.d.rent
        ? `<div class="fine">${say('Обязательство на год', 'Total lease commitment')} ${usd(r.market.rent * r.d.rent * 720 * 12)} · ${say('после М36', 'after M36')} ${usd(r.market.rent * r.d.rent * 720 * Math.max(0, r.month + 11 - 36))}</div>`
        : '';
  const n = Math.min(6, 37 - r.month);
  const tight = stress[0].rows[0].cash < stress[1].rows[0].cash ? 0 : 1;
  const worst = stress[tight].rows[0];
  const risk = r.cash >= 0 && worst.cash < 0
    ? `<details class="risk-check"><summary class="liquidity-risk">
      ${say('Спрос','Demand')} ${tight ? '+18%' : '−18%'} · ${say('касса','cash')} ${usd(worst.cash)}</summary>
      ${message(say('В начале месяца','Opening cash'), usd(s.cash,0))}
      ${message(say('Операционный денежный поток','Operating cash flow'), colored(worst.cfo))}
      ${message(say('Покупка GPU','GPU purchases'), colored(-worst.capex))}
      ${message(say('Кредит / погашение','Borrow / repay'), colored(worst.loan))}
      ${message(say('В конце месяца','Closing cash'), usd(worst.cash,0))}
      </details>
      <div class="fine">${worst.deltaAR > 0 ? say(`Дебиторская задолженность вырастет на ${usd(worst.deltaAR)}.`, `Receivables will increase by ${usd(worst.deltaAR)}.`) : ''}
        ${s.debt < 2400000 ? `<button class="quiet" data-pick="loan">${say('Проверить кредит','Check credit')} ↗</button>` : ''}</div>`
    : '';
  const payoff = (f) =>
    f.stop
      ? `<span class="down">${say('Продажа', 'Sale')} M${f.rows[f.rows.length - 1].month}</span>`
      : usd(f.profit);
  const cashLow = Math.min(future.minCash, ...stress.map((x) => x.minCash));
  const stressLine = `<details class="stress"><summary class="${cashLow < 0 ? 'down' : ''}">${cashLow < 0 ? say('Риск вынужденной продажи · ', 'Forced sale risk · ') : ''}${say('Спрос', 'Demand')} ${num(stress[0].rows[0].tasks, 1)}–${num(stress[1].rows[0].tasks, 1)}${say(' млн', 'M')} · ${say('минимум по 3 сценариям', 'low across 3 scenarios')} ${usd(cashLow)}</summary>
  <div class="stress-grid"><b>${n} ${say('мес.', 'mo')}</b><b>−18%</b><b>${say('План', 'Plan')}</b><b>+18%</b>
  <span>${t('profit')}</span>${[stress[0], future, stress[1]].map((f) => `<span>${payoff(f)}</span>`).join('')}
  <span>${say('Мин. остаток', 'Min. cash')}</span>${[stress[0], future, stress[1]].map((f) => `<span class="${f.minCash < 0 ? 'down' : ''}">${usd(f.minCash)}</span>`).join('')}</div>
  <p class="fine">${say('Три сценария при одном плане. Меняются спрос, готовность ждать до ночи и загрузка резерва. Факт может выйти за пределы этого диапазона.', 'All three scenarios use the same plan. Demand, willingness to wait and use of reserved capacity vary. Actual results can fall outside this range.')}</p></details>`;
  const notice = alert ? `<button class="market-alert" data-drill="outlook">◆ ${alert} ↗</button>` : '';
  const compare = key === 'buy' || (r.d.buy && (key === 'loan' || cashLow < 0))
    ? `<button class="fund-open" data-funding>${cashLow < 0
      ? say('Меньше GPU или кредит?', 'Fewer GPUs or a loan?')
      : say('Сравнить варианты финансирования', 'Compare financing options')} ↗</button>`
    : '';
  const timing = key==='rent' && r.d.rent ? leaseTiming(s,future) : '';
  return sums + risk + individual + warning + late + cloudHypothesis(s,r,future,without,stress) + order + timing + preview + compare + notice + stressLine;
}

export function pairOptions(s, r, key) {
  if (!available(s,key)) return [];
  if ((SWITCHES[key] && !switchReady(s, key)) || (key === 'deal' && s.deal?.end >= r.month)) return [];
  return optionsFor(key,s).filter((v) =>
    v !== (s.policy[key] ?? 0) &&
    (key !== 'project' || projectAvailable(s, Object.keys(PROJECTS)[v - 1], r.market)) &&
    (key !== 'loan' || (v < 0 ? s.debt > 0 : s.debt < 2400000)));
}

// Seed the experiment from edits or one nearby setting. Opening the panel
// must never change a decision or silently apply a forecast optimum.
export function trialPair(s, r, key, companion) {
  const edits = differences(s, r).map((x) => x.key);
  const candidates = [key, ...edits, companion, 'input', 'rent', 'night'];
  return [...new Set(candidates)].filter((k) => k && pairOptions(s, r, k).length).slice(0, 2)
    .map((k) => {
      const opts = pairOptions(s, r, k);
      const old = s.policy[k] ?? 0;
      const v = opts.includes(r.d[k]) ? r.d[k] : opts.find((x) => x > old) ?? opts.at(-1);
      return [k, v];
    });
}

// Compare at the same date and exclude forced sales. Prefer a direct
// reversal between A and B, even when combining them is more profitable.
function pairTradeoff(rows, labels, selected) {
  const viable = [0,1,2,3].filter(i => !rows[i].stop);
  if (viable.length < 2) return '';
  const best = (key) => viable.reduce((a,b) => rows[b][key] > rows[a][key] ? b : a);
  const inverse = (i,j) => {
    const diff = (k) => Math.round(rows[i][k] - rows[j][k]);
    return !rows[i].stop && !rows[j].stop && diff('profit') * diff('value') < 0;
  };
  const top = best('profit'), worth = best('value');
  const reversal = [[1,2], [top,worth], [0,3], [0,1], [0,2], [1,3], [2,3]].find(([i,j]) => inverse(i,j));
  const choice = reversal || [viable[0],viable.at(-1)];
  if (rows[choice[0]].value > rows[choice[1]].value) choice.reverse();
  const [from,to] = selected?.every(i => viable.includes(i)) && selected[0] !== selected[1] ? selected : choice;
  const before = rows[from], after = rows[to];
  const change = (key) => after[key] - before[key];
  const pick = (index, current) => `<select data-bridge="${index}" aria-label="${index ? say('С чем сравнить','Compare to') : say('Исходный план','Starting plan')}">${viable.map(i =>
    `<option value="${i}" ${current === i ? 'selected':''}>${labels[i]}</option>`).join('')}</select>`;
  const names = valueLabels();
  const factors = Object.entries(valueBridge(before.rows.at(-1), after.rows.at(-1)))
    .filter(([,v]) => Math.abs(v) >= .5).sort((a,b) => Math.abs(b[1]) - Math.abs(a[1]));
  const flip = inverse(from,to);
  return `<section class="equity-contrast" data-reversal="${flip}">
    <div class="versus">${pick(0,from)} → ${pick(1,to)}
      <b>${flip ? say('Цели расходятся','Trade-off') : say('Разница','Change')}</b></div>
    <div class="versus-delta">${say('Прибыль','Profit')} ${colored(change('profit'))} <span>${say('Стоимость','Value')} ${colored(change('value'))}</span></div>
    <details><summary>${say('Что изменило стоимость','What moved equity')} · ${labels[from]} → ${labels[to]}</summary>
    ${message(labels[from], dollarsExact(before.value))}
    ${factors.map(([k,v]) => message(names[k], colored(v))).join('')}
    ${message(labels[to], dollarsExact(after.value))}
    <div class="fine">${say('На стоимость влияют деньги, долг и будущая прибыль работающих GPU. Из оценки вычитаем переплату по аренде относительно рынка.', 'Equity reflects cash, debt and future earnings from active GPUs, less any premium over market lease rates.')}</div></details>
  </section>`;
}

function pairPanel(s, r, pair, horizon, bridge) {
  const names = controlNames();
  const { rows, months, interaction } = pairedBudget(s, r.d, pair, horizon === 1 ? 1 : 6);
  const [base, a, b, both] = rows;
  const tags = ['A','B'];
  const keys = Object.keys(names).filter((k) => pairOptions(s, r, k).length);
  const controls = pair.map(([k, v], i) => {
    const options = (values, active, label) => values.map((x) =>
      `<option value="${x}" ${x === active ? 'selected' : ''}>${label(x)}</option>`).join('');
    return `<div class="pair-control"><b>${tags[i]}</b>
     <select data-pair-key="${i}" aria-label="${say('Решение','Decision')} ${tags[i]}">${options(keys.filter((q) => q !== pair[1-i][0]), k, (q) => names[q])}</select>
     <select data-pair-value="${i}" aria-label="${names[k]} · ${tags[i]}">${options(pairOptions(s,r,k), v, (x) => readSetting(k,x))}</select></div>`;
  }).join('');
  const period = [...new Set([1, Math.min(6,37-r.month)])].map((n) =>
    `<button data-horizon="${n}" aria-pressed="${n === months}">${n} ${say('мес.','mo')}</button>`).join('');
  const labels = [say('База','Base'), 'A', 'B', 'A + B'];
  const table = rows.map((f,i) => {
    const selected = pair.every(([k]) => r.d[k] === f.d[k]);
    const cell = (k) => {
      if (f.stop) return '—';
      const delta = f[k] - base[k];
      const amount = `<b>${usd(f[k])}</b>`;
      return !i || base.stop ? amount :
        amount + `<small class="pair-delta ${posClass(delta)}">${delta>0?'+':''}${usd(delta)}</small>`;
    };
    return `<button class="pair-row" data-apply-pair="${i}" aria-pressed="${selected}">
      <b>${selected ? '✓ ' : ''}${labels[i]}</b><span>${cell('profit')}</span><span class="equity-cell">${cell('value')}</span><span>${cell('fcf')}</span>
      <span class="${f.floor<0?'down':''}">${usd(f.floor)}</span>
      ${f.stop ? `<small class="down">${say('Продажа','Sale')} M${f.rows.at(-1).month}</small>` : f.floor < 0 ? `<small class="down">${say('При изменении спроса возможна продажа','A shift in demand could force a sale')}</small>` : ''}</button>`;
  }).join('');
  const terms = pair.map(([k, v], i) => {
    const price = k === 'buy' ? v*r.market.unit : k === 'project' ? Object.values(PROJECTS)[v-1][0] : 0;
    const lag = k === 'buy' ? 2 : k === 'project' ? Object.values(PROJECTS)[v-1][1] : 0;
    const note = price ? say(`Сейчас ${usd(price)}, запуск М${r.month+lag}`,`Pay ${usd(price)} now, live M${r.month+lag}`)
      : k === 'rent' ? say('За 12 мес. ','12 months ')+usd(v*r.market.rent*720*12)
      : k === 'deal' ? say('Срок 6 мес.','6 months') : '';
    return `<div>${tags[i]} · ${readSetting(k,s.policy[k] ?? 0)} → ${readSetting(k,v)}${note ? ' · ' + note : ''}</div>`;
  }).join('');
  let insight = say('Из-за продажи периоды расчёта прибыли различаются.', 'A forced sale shortens the comparison period.');
  if (interaction !== null) {
    // Surface a sign change first, independent of which select came first.
    const flipB = (b.profit-base.profit)*(both.profit-a.profit)<0;
    const [tag,other,alone,added] = flipB ? ['B','A',b,a] : ['A','B',a,b];
    const x = alone.profit-base.profit, y = both.profit-added.profit;
    insight = `<strong>${x*y < 0 ? say('Эффект меняет знак','The effect reverses') : say('Влияние на прибыль','Profit impact')}</strong>
    ${message(say(`Только ${tag}`, `${tag} alone`), colored(x))}
    ${message(say(`Добавить ${tag} к ${other}`, `Add ${tag} to ${other}`), colored(y))}
    ${message(say('Разница','Difference'), colored(interaction))}
    <div class="fine">${say('Загрузка в первый месяц','First-month utilization')} · ${other} ${rateText(added.rows[0].utilization,1)} → A + B ${rateText(both.rows[0].utilization,1)}</div>`;
  }
  return `<div class="pair-lab">
    <div class="horizon-picker"><button data-pair-close>← ${say('Варианты','Options')}</button>${period}</div>
    ${controls}<div class="fine">${terms}</div>
    <div class="value-date">${valueDate(r.month + months - 1)} · ${say('выбери план','choose a plan')}</div>
    <div class="pair-row pair-head"><span>${say('План','Plan')}</span><span>${say('Прибыль','Profit')}</span><span>${say('Стоимость','Value')}</span><span>FCF</span><span>${say('Мин. $','Min. cash')}</span></div>
    ${table}
    ${base.stop ? '' : `<p class="fine">${say('Сверху — сумма, ниже — изменение к базе. Минимальный остаток рассчитан по трём сценариям.', 'Totals appear above the change from the base case. Minimum cash covers all three scenarios.')}</p>`}
    ${interaction != null && ((a.profit - base.profit) * (both.profit - b.profit) < 0 ||
        (b.profit - base.profit) * (both.profit - a.profit) < 0)
      ? `<div class="flip-note">${say('Вместе эффект меняет знак ↓','The combined plan reverses an effect ↓')}</div>` : ''}
    ${pairTradeoff(rows, labels, bridge)}
    <p class="fine">${say('Нажми строку, чтобы применить план. База отменяет A и B, остальные решения сохраняются.', 'Select a row to apply it. Base removes A and B but keeps all other decisions.')}</p>
    <div class="pair-insight">${insight}</div>
    <p class="fine">${base.stop ? say('Суммы указаны для планов без продажи. Минимальный остаток учитывает три сценария.', 'Totals exclude plans that force a sale. Minimum cash covers all three scenarios.') : ''} ${say('Заказы не повторяем.', 'Orders do not repeat.')}</p>
    </div>`;
}

export function purchasePanel(s, plan, units) {
  const { months, options } = purchaseQuotes(s, plan, units);
  const row = q => {
    const f = q.f;
    const label = q.buy ? q.buy + ' GPU' : say('Без покупки','No purchase');
    const active = plan.buy === q.buy && plan.loan === q.loan;
    const name = q.loan ? label + ' + ' + say('кредит ', 'loan ') + usd(q.draw) : label + say(' · без кредита',' · no loan');
    return `<article class="fund-row">
      <div class="between"><b>${name}</b>
      <span class="${q.floor < 0 ? 'down' : 'up'}">${say('Мин.','Low')} ${usd(q.floor)}</span></div>
      ${f.stop ? `<p class="down">${say('Вынужденная продажа','Forced sale')} · M${f.rows.at(-1).month}</p>` :
        `<div class="fund-numbers">
          <span>${t('profit')} <b>${usd(f.profit)}</b></span><span>FCF <b>${usd(f.fcf)}</b></span>
          <span>${say('Стоимость','Equity')} M${f.rows.at(-1).month} <b>${usd(f.value)}</b></span>
        </div>
        <div class="fine">${say('Проценты','Total interest')} · ${usd(q.interest,0)}</div>`}
      ${q.floor < 0 ? (f.stop ? '' : `<div class="down">${say('Возможен кассовый разрыв', 'Cash shortfall possible')}</div>`) :
        `<button type="button" class="btn small" data-order="${q.buy}" data-borrow="${q.loan}" ${active ? 'disabled' : ''}>
          ${active ? say('Уже в плане','Current plan') : say('Внести в план','Add to plan')}${active ? ' ✓' : ' →'}</button>`}
    </article>`;
  };
  const limit = options[0].floor < 0 && !options.some(q => q.loan);
  return `<section class="funding">
    <label class="capacity-select">${say('Покупка и кредит', 'Purchase and loan')}
      <select id="fund-size">${OPTIONS.buy.filter(Boolean).map(n=>`<option value="${n}" ${units === n ? 'selected' : ''}>${n} GPU</option>`).join('')}</select>
    </label>
    <p class="fine">${say(`Поставка в М${s.month + 3}. Прогноз на ${months} мес. Минимальный остаток учитывает базовый спрос и отклонения на ±18%.`,
      `Delivery in M${s.month + 3}. Forecast horizon: ${months} mo. Minimum cash covers base demand and ±18% scenarios.`)}</p>
    ${options.map(row).join('')}
    ${limit ? `<p class="down">${say('Доступного кредита для этого заказа недостаточно.', 'Available credit cannot cover this order.')}</p>` : ''}
    <div class="fine">${say('Меняются только покупка и кредит этого месяца. Ставка — 1% в месяц до погашения. Кредит увеличивает остаток денег и не влияет на FCF. Спрос может выйти за границы сценариев.',
      'Only this month’s purchase and loan change. Debt costs 1% a month until repayment. Borrowing increases cash and leaves FCF unchanged. Actual demand can fall outside the scenarios.')}</div>
  </section>`;
}
