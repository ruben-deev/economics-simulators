import { t, getLang, tx } from '../../../../shared/i18n.js';
import { num, pct } from '../../../../shared/format.js';
import { policyHtml, renderBudgetBar } from '../../../../shared/controls.js';
import {
  START,
  PROJECTS,
  OPTIONS,
  SEGMENTS,
  HOURS,
  ratio,
  totalOf,
  SWITCHES,
  switchReady,
} from '../model/config.js';
import { contractOffer } from '../model/market.js';
import { projectAvailable } from '../model/engine.js';
import { equityPath, replayPath, factors, valueBridge } from '../model/analysis.js';

export const say = (ru, en) => tx({ ru, en });
export const usd = (x, digits) => {
  const v = Math.abs(x);
  const a =
    digits != null
      ? num(v, digits)
      : v >= 1e6
        ? num(v / 1e6, 2) + 'M'
        : v >= 1000
          ? num(v / 1000, 1) + 'K'
          : num(v, 0);
  return (x < 0 ? '−' : '') + '$' + a;
};
export const signed = (n) =>
  `<span class="${n < 0 ? 'down' : n > 0 ? 'up' : 'neutral'}">${n > 0 ? '+' : ''}${usd(n)}</span>`;
export const note = (x) => `<p class="inf-note">${x}</p>`;
export const title = (x) => `<h2 class="panel-title">${x}</h2>`;
export const stat = (name, value) => `<div class="stat"><span>${name}</span><strong>${value}</strong></div>`;
export const lineItem = (label, value) => `<div class="entry"><span>${label}</span><b>${value}</b></div>`;
export const gridTable = (
  headers,
  rows,
) => `<table class="data"><thead><tr>${headers.map((x) => `<th>${x}</th>`).join('')}</tr></thead>
  <tbody>${rows.map((row) => `<tr>${row.map((x) => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
export const tabs = (keys, chosen, kind) =>
  `<nav class="inf-tabs">${keys.map((k) => `<button data-${kind}="${k}" aria-pressed="${k === chosen}">${t(k)}</button>`).join('')}</nav>`;
export const groupKeys = ['tariffs', 'infra', 'product', 'deals', 'lab'];
const projectKeys = Object.keys(PROJECTS);
const selectList = (key, choices, value, fmt) =>
  `<select aria-label="${t(key)}" data-select="${key}">${choices
    .map((v) => `<option value="${v}" ${v === value ? 'selected' : ''}>${fmt(v)}</option>`)
    .join('')}</select>`;

export function valueName(k, v) {
  const labels = {
    portfolio: ['Lite', 'Lite → Pro', 'Pro', say('По клиенту', 'By client')],
    caching: [say('Без кеша', 'Bypass'), say('С кешем', 'Use cache')],
    compression: [say('Без сжатия', 'Off'), say('Обе модели', 'Both'), say('Только Lite', 'Lite only')],
    billing: [say('Токены', 'Tokens'), say('Результат + токены', 'Success + tokens')],
    service: ['0%', say('5,5%', '5.5%'), '16%'],
    sales: [say('Органические', 'Organic'), say('Массовый', 'Volume'), say('Бизнес', 'Enterprise')],
    deal: [t('none'), 'S', 'XL', say('Резерв S', 'Reserved S'), say('Резерв XL', 'Reserved XL')],
    project: [t('none'), ...projectKeys.map((x) => t(x))],
  };
  if (labels[k]) return labels[k][v];
  if (k === 'loan') return usd(v);
  return v + (['input', 'output', 'night', 'batchDeal'].includes(k) ? '%' : ' GPU');
}

export function levers(group, s, r) {
  const m = r.market,
    d = r.d;
  const seg = (key, hint) =>
    `<div class="inf-lever"><b>${t(key)}</b>${policyHtml({ key, policy: OPTIONS[key].map((v) => ({ v, label: valueName(key, v) })) }, tx)}${note(hint)}</div>`;
  const choose = (key, values = OPTIONS[key]) =>
    lineItem(
      t(key),
      selectList(key, values, d[key], (v) => valueName(key, v)),
    );
  const rate = (k) =>
    `<div class="inf-price">${choose(k)}${note(['Lite', 'Pro'].map((n, i) => n + ' ' + usd(((k === 'input' ? [0.3, 0.96] : [1.1, 3.5])[i] * d[k]) / 100, 3)).join(' · '))}</div>`;
  if (group === 'tariffs')
    return (
      seg(
        'night',
        say(
          '00–06 ч. Скидка действует и на тех, кто уже работал ночью.',
          '00–06. Existing night customers also get the discount.',
        ),
      ) +
      title(say('Прайс за миллион токенов', 'Rates per million tokens')) +
      rate('input') +
      rate('output') +
      seg(
        'batchDeal',
        say(
          'Данные обрабатываем после срочных задач. Скидки не складываются.',
          'Process data after urgent jobs. Only the larger discount applies.',
        ),
      ) +
      seg(
        'billing',
        d.billing
          ? say(
              'За успех берём 132% цены первой попытки. В Lite → Pro добавляем ожидаемую цену вызова Pro. Без теста остаются токены.',
              'Bill 132% of first-pass list per success, plus expected Pro usage on Lite → Pro. Untested jobs stay metered.',
            )
          : say('Клиент оплачивает и повторные запросы.', 'The customer also pays for retries.'),
      )
    );
  if (group === 'infra')
    return (
      title('GPU · G' + (m.gen + 1) + ' · ×' + num(m.speed, 2)) +
      choose('buy') +
      note(usd(m.unit) + ' / GPU · ' + say('сразу, поставка в М', 'upfront, delivery M') + (m.month + 2)) +
      choose('rent') +
      note(usd(m.rent, 2) + say(' в час за GPU с этого месяца', ' per GPU-hour from this month')) +
      choose('burst') +
      note(
        usd(m.spot, 2) +
          say(' за GPU·ч плюс ', ' per GPU-hour plus ') +
          usd(r.standby) +
          say(' за готовность', ' for standby'),
      ) +
      choose('loan') +
      note(
        say(
          'Лимит $2,4M под 1% в месяц. Фактическое изменение долга ',
          '$2.4M limit at 1% per month. Actual debt change ',
        ) + usd(r.loan),
      ) +
      title(say('График поставок и аренды', 'Deliveries and leases')) +
      s.fleet
        .filter((x) => x.start > m.month)
        .map((x) => lineItem('+' + x.units + ' GPU', 'M' + x.start))
        .join('') +
      s.leases
        .filter((x) => x.end >= m.month)
        .map((x) => lineItem(x.units + ' GPU × ' + usd(x.rate, 2), say('до М', 'through M') + x.end))
        .join('') +
      lineItem(t('debt'), usd(r.debt))
    );
  if (group === 'product')
    return (
      seg(
        'portfolio',
        [
          say(
            'Две попытки Lite. Низкая цена, сложные задачи часто не решаются.',
            'Two Lite attempts. Low price, weak on complex tasks.',
          ),
          say(
            'При ошибке вызываем Pro. За обе модели платим $11K в месяц сверху.',
            'Pro takes over after failure. Both stacks add $11K per month.',
          ),
          say(
            'Две попытки Pro. Дороже вычисления, выше точность.',
            'Two Pro attempts. Higher accuracy and compute cost.',
          ),
          say(
            'Бизнес и агенты на Pro, остальные на Lite. Содержание двух линий $23,5K в месяц.',
            'Pro for enterprise and agents, Lite elsewhere. Separate pools cost $23.5K per month.',
          ),
        ][d.portfolio],
      ) +
      seg(
        'service',
        say('Запас для пиков', 'Peak headroom') +
          ' ' +
          valueName('service', d.service) +
          ' · ' +
          usd(r.support) +
          say(
            ' в месяц. Доля клиентов, которым важна скорость, меняется вместе с рынком.',
            ' monthly. The share of latency-sensitive buyers changes over time.',
          ),
      ) +
      seg(
        'sales',
        usd(r.commercial) +
          say(
            ' в месяц. Массовый охват привлекает разработчиков, чаты и пакетные задачи.',
            ' per month. Volume targets developers, chat and batch jobs.',
          ),
      )
    );
  if (group === 'deals') {
    const active = s.deal && s.deal.end >= m.month;
    const desc = (x) =>
      lineItem(
        valueName('deal', x.size + (x.guaranteed ? 2 : 0)),
        num(x.tasks, 1) + say(' млн · ', 'M · ') + usd(x.fee) + say('/мес.', '/mo'),
      );
    return (
      title(say('Корпоративный заказчик · Pro', 'Enterprise buyer · Pro')) +
      (active
        ? desc(r.deal) +
          note(say('Обязательство действует по месяц ', 'Committed through month ') + r.deal.end)
        : desc(contractOffer(m, 1)) +
          desc(contractOffer(m, 2)) +
          desc(contractOffer(m, 3)) +
          desc(contractOffer(m, 4)) +
          seg(
            'deal',
            say('Договор нельзя отменить. Старт в этом месяце.', 'Starts this month. No early cancellation.'),
          )) +
      note(
        say(
          'Приоритет на полгода. Фиксированный объём оплачивают через два месяца. За пропуск теряешь оплату и ещё 50% штрафа. Часть обычных заказов уйдёт в контракт.',
          'Priority for six months. Fixed orders pay two months later. A missed job costs the fee plus a 50% credit. Some retail traffic moves into the contract.',
        ),
      ) +
      lineItem(say('Выручка контракта', 'Contract revenue'), usd(r.contractRevenue)) +
      lineItem(say('Резерв · получено сейчас', 'Reserve · paid now'), usd(r.reserveCash)) +
      lineItem(say('Простой в резерве · ч G1', 'Idle reservation · G1 h'), num(r.held)) +
      lineItem(t('ar'), usd(r.ar)) +
      note(
        say(
          `Ставка резерва — ${pct(r.deal?.guaranteed ? r.deal.rate : m.reserveRate, 0)} от фиксированной. Минимум 90% оплачивают сейчас, остальное через два месяца. Сверх 100% ставка выше на 25%. Спрос от 52% до 120%.`,
          `Reserve rate is ${pct(r.deal?.guaranteed ? r.deal.rate : m.reserveRate, 0)} of fixed. Hold and prepay 90%, balance in two months. Usage ranges from 52% to 120% with a 25% premium above 100%.`,
        ),
      )
    );
  }
  const descriptions = [
    say(
      'За повторный вход по токенам берём на 85% меньше. Экономим на чтении. Резерв памяти добавляет 8% работы.',
      '85% off repeated metered input. Saves prefill but reserving memory adds 8% work.',
    ),
    say(
      'Экономит 18–33% вычислений, добавляет 90 мс ожидания.',
      'Saves 18–33% compute but adds 90 ms of waiting.',
    ),
    say(
      'Экономит часы ценой точности. Можно оставить Pro без сжатия.',
      'Save hours at the cost of accuracy. Pro can keep full precision.',
    ),
    say(
      'Ускоряет генерацию на предсказуемом тексте, добавляет 45 мс до ответа.',
      'Faster generation on predictable text, 45 ms extra to start.',
    ),
    say(
      'Точнее и короче ответы, на 12% больше работы на токен за поколение.',
      'More accurate, shorter answers. Each generation adds 12% work per token.',
    ),
  ];
  return (
    note(
      say(
        'Выбери проект на этот месяц. Ниже указаны цена, срок запуска и ежемесячная поддержка.',
        'Pick a project this month. Each shows cost, lead time and monthly maintenance.',
      ),
    ) +
    Object.keys(SWITCHES)
      .filter((k) => switchReady(s, k))
      .map((k) =>
        seg(
          k,
          say(
            'Настройка сохраняется. Поддержка оплачивается при любом выборе.',
            'This setting persists. Upkeep continues in every mode.',
          ),
        ),
      )
      .join('') +
    projectKeys
      .map((k, i) => {
        const [price, time, monthly] = PROJECTS[k];
        const job = s.projects.filter((x) => x.name === k).slice(-1)[0];
        const mode = Object.keys(SWITCHES).find((key) => SWITCHES[key] === k);
        const enabled = projectAvailable(s, k, m);
        const status = enabled
          ? usd(price) + ' · ' + time + say(' мес.', ' mo') + ' · ' + usd(monthly)
          : job
            ? job.start <= m.month
              ? mode && !d[mode]
                ? say('Отключено', 'Off')
                : say('Работает', 'Active')
              : say('Запуск М', 'Launch M') + job.start
            : say('Нет релиза', 'Awaiting release');
        return `<button class="project" data-project="${d.project === i + 1 ? 0 : i + 1}" aria-pressed="${d.project === i + 1}" ${enabled ? '' : 'disabled'}><b>${t(k)}</b> · ${status}<small>${descriptions[i]}</small></button>`;
      })
      .join('')
  );
}

export function profile(r, cf) {
  const max = Math.max(...r.windows.map((w) => w.demand), r.capacity * 1.12);
  const width = (x) => num((100 * x) / max, 2).replace(',', '.');
  const bars = r.windows
    .map((w, i) => {
      const part = (n, c) => `<i class="${c}" style="width:${width(n)}%"></i>`;
      return `<div class="loadrow"><span>${['00–06', '06–12', '12–18', '18–24'][i]}</span><div class="track">
      ${part(w.base, 'solid')}${part(w.burst, 'cloud')}${part(Math.max(0, w.demand - w.used), 'lost')}
      <em style="left:${width(r.capacity)}%"></em></div><b>${pct(w.demand / r.capacity, 0)}</b></div>`;
    })
    .join('');
  return `<section class="panel profile"><div class="between"><div>${title(say('Спрос к мощности парка', 'Demand vs fleet capacity'))}
    <strong class="big">${pct(r.utilization, 0)}</strong> ${say('загрузка парка', 'fleet utilisation')}</div>
    <div class="right"><b>${r.owned} + ${r.rented} GPU</b>${note(say('свои + аренда', 'owned + leased'))}</div></div>
    <div class="loadbars">${bars}</div><div class="inf-key"><span class="solid"></span>${say('Парк', 'Fleet')}<span class="cloud"></span>${say('Облако', 'Cloud')}<span class="lost"></span>${say('Отказы', 'Rejected')}<b>┊ 100%</b></div>
    <div class="inf-stats">${stat(t('tasks'), num(r.tasks, 1))}${stat(say('Принято', 'Accepted'), pct(ratio(r.filled, r.tasks)))}${stat(t('loss'), usd(r.loss))}${stat(say('Пик очереди', 'Peak wait'), num(Math.max(...r.windows.map((w) => w.wait))) + ' ms')}</div>
    ${
      cf
        ? `<div class="night-cf">${lineItem(say('Скидка против полной цены', 'Discount vs full price'), signed(cf.nightProfit))}
      ${note(say('Загрузка', 'Utilisation') + ' ' + (cf.nightUtil > 0 ? '+' : '') + num(cf.nightUtil * 100, 1) + say(' п. п. · задачи в миллионах', ' pp · tasks in millions'))}
      <div class="inf-stats">${[r.organic, r.moved, r.added, cf.refill].map((x, i) => stat([say('Было ночью', 'Organic'), say('Перенос', 'Shifted'), say('Новый спрос', 'New'), say('Допродано днём', 'Day refill')][i], num(x, 2))).join('')}</div>
      ${lineItem(say('Скидка на ночные заказы', 'Rebate on night sales'), usd(r.nightRebate))}
      ${lineItem(say('Из неё на прежний спрос', 'Of which on existing demand'), usd(r.cannibalized))}</div>`
        : ''
    }</section>`;
}

export function valueLabels() {
  return {
    earnings: say('Доход от операций в оценке', 'Capitalised earnings'),
    ramp: say('Недавно введённые GPU', 'Recently delivered GPUs'),
    fleet: say('Активные GPU', 'Active GPUs'),
    evidence: say('Вес прибыли в оценке', 'Earnings weight'),
    floor: say('Минимум по цене продажи', 'Resale floor'),
    pipeline: say('Поставки в пути', 'Orders in transit'),
    leases: say('Переплата по аренде', 'Above-market leases'),
    cash: t('cash'),
    ar: t('ar'),
    debt: t('debt'),
    sale: say('Продажа и ограничение убытка', 'Distress and equity floor'),
  };
}

export function replayReadout(s,origin,month) {
  const before = origin.history[month-1]?.equityValue ?? START;
  const now = s.history[month-1]?.equityValue ?? START;
  return `<b>M${month}</b> <span>${usd(before)} → ${usd(now)}</span> ${signed(now-before)}`;
}

function replayBars(s,origin,path) {
  const {gaps,through,offset,peak,low,bestMonth} = path;
  if (through <= offset) return '';
  const scale = Math.max(1,peak,-low);
  const bars = gaps.map((v,i) => {
    const height = Math.abs(v)/scale*46;
    return `<i class="${v<0?'negative':'positive'}" style="top:${v>=0 ? 50-height : 50}%;height:${height}%" data-gap-month="${offset+i}"></i>`;
  });
  const title = say('Разница с исходной партией', 'Difference from original');
  return `<div class="retry-diff">
    <div class="between"><b>${title}</b>${peak>.5 ? `<small>${say('Пик','Peak')} M${bestMonth} ${signed(peak)}</small>` : ''}</div>
    <div class="gap-bars" aria-hidden="true">${bars.join('')}</div>
    <input type="range" min="${offset}" max="${through}" value="${through}" step="1" data-gap-probe aria-label="${title}">
    <output data-gap-readout>${replayReadout(s,origin,through)}</output>
  </div>`;
}

// All series share the same scale and time axis. Stop the
// comparison line at the sale month instead of inventing later earnings.
export function equityPanel(s, offset = 0, final = false, origin = null) {
  const { player, idle, high, passive, delta, peak, drawdown } = equityPath(s,offset);
  const path = replayPath(s,origin,offset);
  const original = path?.original || [];
  const max = Math.max(1, high, ...idle, ...original);
  const min = Math.min(...player,...idle,...original, max * .92);
  const floor = Math.max(0, min - (max-min)*.12);
  const x = i => 5 + i * 230 / Math.max(1,player.length-1);
  const y = v => 55 - 49*(v-floor)/(max-floor);
  const line = (values, css) => {
    const points = values.map((v,i)=>x(i).toFixed(2)+','+y(v).toFixed(2)).join(' ');
    return `<g class="${css}"><polyline points="${points}"/>
      <circle cx="${x(values.length-1)}" cy="${y(values.at(-1))}" r="2.7"/></g>`;
  };
  const sold = passive.cash < 0;
  const caption = say('Без вмешательства','No changes') + (sold ? say(' · продажа М',' · exit M')+passive.month : '');
  const hero = !final ? '' : drawdown >= .0005 ? say(
    `${peak ? 'В М'+peak : 'На старте'} компания стоила ${usd(high)}. К М${s.month} она потеряла ${num(drawdown*100,1)}% от пика.`,
    `The company peaked at ${usd(high)} in M${peak} and lost ${pct(drawdown,1)} by M${s.month}.`)
    : say(`В М${s.month} вы завершили партию на пике стоимости.`,`You finished at peak value in M${s.month}.`);
  const tag = final ? 'div' : 'button';
  return `${hero ? `<h2 class="run-story">${hero}</h2>` : ''}
    <${tag} class="equity-path" ${final ? '' : 'type="button" data-drill="value"'}>
      <span class="path-figure"><svg viewBox="0 0 240 60" aria-hidden="true" preserveAspectRatio="none">
      <path d="M5 6H235M5 31H235M5 55H235" stroke="#394e67" stroke-dasharray="2 4"/>
      ${line(player,'own-path')}${path ? line(original,'original-path') : ''}${line(idle,'idle-path')}</svg>
      <span><small>M${offset}</small><small>${usd(player[0])} →</small><small>M${s.month}</small></span></span>
      <span class="path-key">
        <span class="own-path">${path ? say('Переигровка','Replay') : say('Моя компания','My company')} <b>${usd(player.at(-1))}</b></span>
        ${path ? `<span class="original-path">${say('Исходная партия','Original run')}${origin.cash < 0 && origin.month<=s.month ? say(' · продажа М',' · exit M')+origin.month : ''} <b>${usd(original.at(-1))}</b></span>` : ''}
        <span class="idle-path">${caption} <b>${usd(idle.at(-1))}</b></span>
        <span class="path-gap">${path ? say('К оригиналу','Vs original')+' M'+path.through : say('Вклад решений','Value added')} ${signed(path ? path.gaps.at(-1) : delta)}${final ? '' : ' ↗'}</span>
      </span>
    </${tag}>${path && final ? replayBars(s,origin,path) : ''}`;
}

export function marketPosition(r, start = r) {
  const {market:m,d} = r;
  const both = d.input === d.output;
  const rates = both ? d.input+'%' : d.input+'% / '+d.output+'%';
  const base = start !== r ? pct(start.market.index,0)+' → ' : '';
  const position = say(`Рыночная цена ${base}${pct(m.index,0)} от старта. Ваши цены${both ? '' : ' (вход / выход)'} ${rates}.`,
    `Market price ${base}${pct(m.index,0)} of launch. Your rates${both ? '' : ' (in / out)'} ${rates}.`);
  return position + (m.version > r.generation ? say(
    ` На рынке модель V${m.version+1}, у вас V${r.generation+1}.`,
    ` The market offers V${m.version+1}. You run V${r.generation+1}.`) : '');
}

// This is an accounting bridge, not a claim that one price caused the
// entire decline. Rival quotes and model releases are separate observations.
export function marketStory(s, month, offset = 0, full = false) {
  const r = s.history[month-1];
  if (!r || month <= offset) return '';
  const prior = s.history[month-2];
  const start = s.history[Math.max(1,offset,month-6)-1];
  const m = r.market, d = r.d;
  const fall = start.equityValue > 0 && r.equityValue < start.equityValue*.85;
  const shock = prior && (prior.market.gen !== m.gen || prior.market.version !== m.version);
  const pricing = Math.max(d.input,d.output) > 125*m.index;
  const widening = pricing && prior && Math.max(prior.d.input,prior.d.output) <= 125*prior.market.index;
  if (!full && !shock && !fall && !widening) return '';
  const result = [];
  if (start !== r && (fall || full)) {
    const bridge = Object.entries(valueBridge(start,r)).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1]));
    const move = r.equityValue-start.equityValue;
    const [driver,v] = bridge.find(([,v])=>v*move>0) || bridge[0];
    result.push(`M${start.month} → M${month} · ${say('стоимость','value')} ${signed(move)}. ${valueLabels()[driver]} ${signed(v)}.`);
    if (driver === 'earnings' && full)
      result.push(say('Средний EBIT в оценке','Blended EBIT')+' '+usd(start.margin)+' → '+usd(r.margin)+'.');
  }
  result.push(marketPosition(r,start));
  if (full && start !== r) {
    result.push(say('Выполнено задач, млн','Tasks served, M')+' '+num(start.filled,1)+' → '+num(r.filled,1)+
      ' · '+t('revenue')+' '+usd(start.revenue)+' → '+usd(r.revenue)+'.');
  }
  if (full && r.month < 36 && r.cash >= 0) {
    const quotes = r.rivals.map(x=>pct(x.price,0)).join(' / ');
    result.push(say(`Конкуренты выставили на следующий месяц ${quotes} от стартовой цены.`,
      `Competitors quoted ${quotes} of launch prices for next month.`));
  }
  return `<div class="market-change">${result.join(' ')}</div>`;
}

export function explainValue(r, prev) {
  const titles = valueLabels();
  const old = prev?.equityValue ?? START;
  const delta = (v) => `<span class="${v < 0 ? 'down' : 'up'}">${v > 0 ? '+' : ''}${usd(v, 0)}</span>`;
  return `<section class="value-bridge">
    <h3>${say('Что изменило стоимость', 'What moved value')} · M${r.month}</h3>
    ${lineItem(say('На начало', 'Opening equity'), usd(old, 0))}
    ${Object.entries(valueBridge(prev, r))
      .filter(([, v]) => Math.abs(v) >= 0.5)
      .map(([k, v]) => lineItem(titles[k], delta(v)))
      .join('')}
    ${lineItem(say('Изменение', 'Change'), delta(r.equityValue - old))}
    ${lineItem(t('equityValue'), usd(r.equityValue, 0))}
    <details><summary>${say('Как посчитали EV', 'How EV is calculated')} · ${usd(r.ev)}</summary>
    ${lineItem(say('Средний EBIT · до 6 мес.', 'Mean EBIT · up to 6 mo'), usd(r.recentEBIT, 0))}
    ${lineItem(say('Средний EBIT · до 12 мес.', 'Mean EBIT · up to 12 mo'), usd(r.annualEBIT, 0))}
    ${lineItem(say('База · множитель', 'Blended EBIT · multiple'), usd(r.margin, 0) + ' · ×' + num(r.multiple, 2))}
    ${lineItem(titles.ramp, usd(r.rampValue, 0))}
    ${lineItem(say('По прибыли · вес', 'Earnings value · weight'), usd(r.operating, 0) + ' · ' + pct(r.evidence, 0))}
    ${lineItem(say('Работающий парк по балансу', 'Active fleet book value'), usd(r.book - r.pendingCost, 0))}
    ${lineItem(say('Бизнес или продажа парка', 'Operations or resale'), usd(Math.max(r.franchise, r.salvage), 0))}
    ${lineItem(say('В пути · оплачено', 'In transit · paid') + ' (' + r.pendingUnits + ')', usd(r.pendingCost, 0))}
    ${lineItem(say('Цена уступки заказа', 'Order transfer value'), usd(r.pendingValue, 0))}
    ${lineItem(titles.leases, usd(-r.overhang, 0))}
    ${note(say('Берём поровну два средних EBIT, умножаем на 12 и на 79% после налога. Делим на стоимость капитала 16%. За первые 6 месяцев эта оценка заменяет баланс парка. У новых GPU отдельно учитываем только долю, ещё не отражённую в прибыли. Берём большее из этой оценки и цены продажи парка. Заказы в пути оцениваем отдельно с учётом срока и 6% на переуступку. Из EV вычитаем долг, прибавляем деньги и счета клиентов.', 'Average the two EBIT means, multiply by 12 and 79% after tax, then divide by the 16% cost of capital. Over six months this replaces fleet book value. Newly delivered GPUs retain credit only for months missing from that record. Take the higher of this and resale. Add paid orders net of time and 6% transfer costs, deduct excess rent. Add cash and receivables to EV and deduct debt.'))}
    </details></section>`;
}

// Gate the incremental cohort only. Its size is addressable market,
// never the number of sales the operator would have won.
export function firstPassGate(r, i, interactive = false) {
  const market = r.market.rows[i];
  if (!market?.threshold) return '';
  const segment = r.segments[i];
  const pctFirst = pct(1 - segment.unit.retry, 2);
  const target = pct(market.minimum, 1) + '–' + pct(market.threshold, 0);
  const reach = pct(segment.coverage, 1);
  const result = say(`Доступно ${reach} новых задач`, `Eligible for ${reach} of new jobs`);
  const volume = num(market.volume * market.screened, 1);
  const scope = market.screened
    ? say(`Объём новых задач на всём рынке — ${volume} млн.`, `New jobs across the market total ${volume}M.`)
    : say(`Новые заказы с М${market.launch}.`, `New orders start in M${market.launch}.`);
  return `<section class="first-pass">
    <strong>${t(segment.id)} · ${say('первая попытка','first pass')}</strong>
    <div class="between"><b class="${segment.qualifies ? 'up' : segment.coverage ? 'partial' : 'down'}">${result}</b>
      <span>${say('Точность','Accuracy')} ${pctFirst}</span></div>
    <div class="reach" aria-hidden="true"><i style="width:${100 * segment.coverage}%"></i></div>
    <div>${say('Требования клиентов','Customer thresholds')} · ${target}</div>
    <div class="fine">${scope} ${say('Повторы не учитываются. Обычные заказы доступны всем.', 'Retries do not count. Standard orders stay open to all.')}</div>
    ${interactive ? `<button class="quiet" data-market-pick="portfolio">${say('Проверить модели','Test models')} ↗</button>` : ''}
  </section>`;
}

export function industryPanel(r, interactive = false) {
  const phase = r.market.industry,
    next = phase.target || phase.next;
  const scale = (x) => '×' + num(x, 2);
  const rows = [
    ['portfolio', say('Типовые задачи бизнеса', 'Routine business jobs'), 'routine'],
    ['sales', say('Компании и агенты', 'Enterprise & agents'), 'business'],
    ['sales', say('Остальные клиенты', 'Other buyers'), 'retail'],
    ['burst', say('Цена облака', 'Cloud price'), 'cloud'],
    ['service', say('Чувствительны к задержке', 'Latency-sensitive share'), 'urgent'],
    [r.cacheReady ? 'caching' : 'project', say('Повторяемость входа', 'Prefix reuse'), 'reuse'],
  ];
  const change = (a, b) =>
    Math.abs(b / a - 1) < 0.005 ? '≈' : (b > a ? '↑ ' : '↓ ') + pct(Math.abs(b / a - 1), 0);
  return `<section class="industry">
    <strong>${say('Что меняется на рынке', 'Market outlook')} · M${r.month}</strong>
    ${firstPassGate(r, r.market.rows.findIndex(x => x.threshold), interactive)}
    <p class="fine">${next ? say(`М${next.start}–${next.start + 2} · условия меняются постепенно. Справа показано изменение от сегодняшнего уровня к М${next.start + 2}.`, `M${next.start}–${next.start + 2} · gradual shift. The right column shows the change from today to M${next.start + 2}.`) : say('На ближайшие пять месяцев смены условий не объявлены.', 'No new shifts announced within five months.')}</p>
    ${rows
      .map(([key, label, k]) => {
        const tag = interactive && !(key === 'project' && r.month > 33) ? 'button' : 'div';
        return `<${tag} class="market-signal" ${tag === 'button' ? `data-market-pick="${key}"` : ''}>
       <span>${label}${tag === 'button' ? ' ↗' : ''}</span><b>${['urgent', 'routine'].includes(k) ? pct(phase[k], 0) : scale(phase[k])}</b>${next ? `<b>${['urgent', 'routine'].includes(k) ? '→ ' + pct(next[k], 0) : change(phase[k], next[k])}</b>` : ''}</${tag}>`;
      })
      .join('')}
    <p class="fine">${say('Коэффициенты к базовому тренду. Реальный спрос зависит ещё от цены и качества.', 'Multipliers on base trends. Demand also depends on price and service quality.')}</p>
    ${lineItem(say('Автоматизация', 'Automation'), pct(phase.automation,0))}
    ${lineItem(say('Этапы приёмки задачи', 'Checks per job'), phase.checks + (phase.nextChecks ? ` → ${phase.nextChecks.count} · M${phase.nextChecks.start}` : ''))}
    ${note(say('Клиенты сверяют результат с одной или несколькими системами. При оплате за успех платим за каждый этап даже при неудаче.', 'Buyers check one or more systems. With outcome billing, we pay per step even on failed jobs.'))}
    ${lineItem(say('Проверяемые задачи', 'Verifiable tasks'), pct(r.verifiable, 0))}
    ${lineItem(say('Облако / аренда за час', 'Cloud / lease per hour'), usd(r.market.spot, 2) + ' / ' + usd(r.market.rent, 2))}
    ${lineItem(say('Проверки за месяц', 'Monthly check cost'), usd(r.verification, 0))}
    ${next ? `<p class="fine">${next.automation > phase.automation ? say('Больше задач получат тесты. Каждый этап станет дешевле.', 'More jobs will have acceptance tests. Each step gets cheaper.') : say('Меньше заказов с тестами. Каждый этап подорожает.', 'Fewer jobs with tests. Each step gets more expensive.')}</p>` : ''}
    ${interactive ? `<button class="impact-strip" data-market-pick="billing">${say('Сравнить способы оплаты', 'Compare billing plans')} ↗</button>` : ''}
  </section>`;
}

export function reportPanel(tab, r, prev, cf) {
  const dollars = (k) => lineItem(t(k), usd(r[k]));
  const expense = (k) => lineItem(t(k), usd(-r[k]));
  const income = (k) => (['revenue', 'profit', 'cm'].includes(k) ? dollars(k) : expense(k));
  if (tab === 'load')
    return (
      profile(r, cf) +
      `<section class="panel">${title(say('Производство за месяц', 'Monthly production'))}
      ${gridTable(
        [
          say('Окно', 'Time'),
          say('Спрос', 'Demand'),
          say('Парк', 'Fleet'),
          say('Облако', 'Cloud'),
          t('loss'),
        ],
        r.windows.map((w, i) => [
          ['00–06', '06–12', '12–18', '18–24'][i],
          num(w.demand),
          num(w.base),
          num(w.burst),
          usd(w.loss),
        ]),
      )}
      ${note(say('Единица — час GPU первого поколения. Мощность в каждом окне ', 'In first-generation GPU hours. Capacity in each window ') + num(r.capacity))}
      ${lineItem('Prefill / Decode', num(r.prefill) + ' / ' + num(r.decode))}
      ${lineItem(say('Энергия своих GPU', 'Owned power usage'), num(r.kWh) + ' kWh')}
      ${lineItem(say('Пакетные задачи в других окнах', 'Batch jobs rescheduled'), num(r.batchShift, 2) + say(' млн · ожидание ', 'M · wait ') + num(r.batchWait, 1) + say(' ч', ' h'))}
      ${lineItem(say('Оплачено в облаке', 'Billed cloud hours'), num(r.cloud) + ' h · ' + usd(r.cloudCost))}</section>`
    );
  if (tab === 'units')
    return `<section class="panel">${title(say('От токена к результату', 'From tokens to outcomes'))}
    <div class="inf-stats">${stat(say('Выручка / GPU·ч', 'Revenue / GPU h'), usd(r.revenueHour, 2))}${stat('CM / GPU·h', usd(r.cmHour, 2))}
    ${stat(say('Затраты / 1M ток.', 'Cost / 1M tok.'), usd(r.costPerMillion, 3))}${stat(say('Затраты / успех', 'Cost / success'), usd(r.costPerSuccess, 5))}</div>
    ${lineItem(say('Токены, млн · вход / выход', 'Tokens, M · in / out'), num(r.input) + ' / ' + num(r.output))}
    ${lineItem(say('Запросы / повторы / переходы на Pro, млн', 'Requests / retries / fallbacks, M'), [r.requests, r.retries, r.fallback].map((x) => num(x, 1)).join(' / '))}
    ${lineItem(say('Проверено задач, млн', 'Checked tasks, M'), num(r.checked, 1))}
    ${lineItem(say('Расходы на проверку', 'Verification costs'), usd(r.verification, 0))}
    ${lineItem(say('Счёт за 1M токенов', 'Bill per 1M tokens'), usd(ratio(r.revenue, r.input + r.output), 3))}
    ${lineItem(say('Счёт за запрос / за успех', 'Bill per request / per success'), usd(ratio(r.revenue, r.requests * 1e6), 5) + ' / ' + usd(ratio(r.revenue, r.success * 1e6), 5))}
    ${note(say('Токены учитывают производственные затраты. За успех показаны полные операционные затраты. CM вычитает переменные расходы.', 'Token cost includes production costs. Cost per success includes all operating expenses. CM deducts variable costs.'))}
    ${gridTable(
      [t('segment'), t('revenue'), 'CM', 'CM / GPU·h', t('loss')],
      r.segments.map((x) => [
        t(x.id),
        usd(x.revenue),
        signed(x.cm),
        usd(ratio(x.cm, x.hours), 2),
        usd(x.loss),
      ]),
    )}
    ${gridTable(
      [
        t('segment'),
        t('tasks'),
        t('success'),
        say('Попыток', 'Attempts'),
        say('Счёт / успех', 'Bill / success'),
        'TTFT, ms',
      ],
      r.segments.map((x) => [
        t(x.id),
        num(x.tasks, 1),
        pct(ratio(x.success, x.tasks)),
        num(x.attempts, 2),
        usd(ratio(x.revenue, x.success * 1e6), 5),
        num(x.ttft),
      ]),
    )}
    ${note(say('TTFT — среднее время до первого токена. Доля успехов учитывает отказы.', 'TTFT is mean time to first token. Success rates include rejected tasks.'))}</section>`;
  if (tab === 'market') {
    const m = r.market;
    const wave = m.rows.findIndex((x) => x.launch > 0);
    return `<section class="panel">${industryPanel(r)}${title(say('Известный календарь', 'Market calendar'))}
      ${lineItem('GPU · G2 / G3', m.releases.map((x) => 'M' + x).join(' / '))}
      ${lineItem(say('Релизы моделей', 'Model releases'), m.models.map((x) => 'M' + x).join(' / '))}
      ${lineItem(say('Новый сценарий применения', 'New use case'), t(SEGMENTS[wave].id) + ' · M' + m.rows[wave].launch)}
      ${lineItem(say('Свой парк клиента · 1 000 успехов', 'Self-hosted · 1,000 successes'), usd(r.segments[1].hostCost / 1000, 2))}
      ${lineItem(say('Поколение моделей · вы / рынок', 'Model generation · you / market'), r.generation + 1 + ' / ' + (m.version + 1))}
      ${lineItem(say('Корпорации со своим парком', 'Enterprise self-hosting'), pct(r.segments[1].build))}
      ${lineItem('GPU · G' + (m.gen + 1), usd(m.unit) + ' · ×' + num(m.speed, 2))}
      ${lineItem(say('Электроэнергия', 'Power'), usd(m.power, 3) + ' / kWh')}
      ${gridTable(
        [
          t('segment'),
          say('Рынок, млн', 'Market, M'),
          say('Вход, ток.', 'Input, tok.'),
          say('С тестом', 'With tests'),
          say('У вас, млн', 'Your tasks, M'),
        ],
        m.rows.map((x, i) => [
          t(SEGMENTS[i].id),
          num(x.volume, 1),
          num(SEGMENTS[i].input * x.context),
          pct(x.verifiable, 0),
          num(r.segments[i].tasks, 1),
        ]),
      )}
      ${title(say('Конкуренты к следующему месяцу', 'Rivals heading into next month'))}
      ${gridTable(
        [say('Компания', 'Provider'), say('Цена', 'Price'), t('utilization'), t('profit'), t('research')],
        r.rivals.map((x, i) => [
          ['Flux', 'Meridian'][i] +
            (x.invest ? ' · ' + (x.focus ? say('бизнес', 'B2B') : say('массовый', 'retail')) : ''),
          pct(x.price, 0),
          pct(Math.min(1, x.util), 0),
          usd(x.profit - x.invest),
          usd(x.invest),
        ]),
      )}
      ${note(say('Цены в процентах от стартового прайса. При дефиците конкуренты поднимают цены и расширяются. Инвестиции идут в самый загруженный сегмент, при убытке их замораживают.', 'Prices relative to the starting list. Capacity pressure raises rival prices and spending. R&D targets the busiest segment. Losses freeze it.'))}</section>`;
  }
  if (tab === 'pnl')
    return `<section class="panel">
    <div class="inf-stats">${stat('EBITDA', usd(r.ebitda))}${stat('FCF', usd(r.fcf))}${stat('ROIC', pct(r.roic, 0))}${stat('EV', usd(r.ev))}</div>
    ${renderBudgetBar({ title: say('Операционные затраты', 'Operating costs'), money: usd, items: ['variable', 'rentCost', 'fixed', 'support', 'commercial', 'upkeep', 'research'].map((key, i) => ({ key, label: t(key), value: r[key], color: ['#58d4ab', '#669bff', '#b599f4', '#ffcb79', '#67c7eb', '#d3e2f1', '#fb808c'][i] })) })}
    ${title('P&L · USD')}
    ${['revenue', 'variable', 'cm', 'rentCost', 'fixed', 'commercial', 'support', 'research', 'upkeep'].map(income).join('')}
    ${lineItem('EBITDA', usd(r.ebitda))}${expense('dep')}${lineItem('EBIT', usd(r.ebit))}
    ${['interest', 'tax', 'profit'].map(income).join('')}
    ${note(say('Из выручки уже вычтены компенсации SLA ', 'Revenue is net of SLA credits of ') + usd(r.credits))}
    ${title(say('Движение денег', 'Cash flow'))}
    ${lineItem(say('На начало', 'Opening cash'), usd(r.cash - r.fcf - r.loan))}
    ${dollars('profit')}${dollars('dep')}${expense('deltaAR')}${dollars('cfo')}${expense('capex')}
    ${lineItem('FCF', signed(r.fcf))}${dollars('loan')}${dollars('cash')}
    ${title(say('Стоимость бизнеса', 'Valuation'))}
    ${dollars('ar')}${dollars('debt')}${lineItem(say('Парк · баланс / продажа', 'Fleet · book / resale'), usd(r.book) + ' / ' + usd(r.salvage))}
    ${lineItem(say('Цена бизнеса по прибыли', 'Earnings value'), usd(r.operating))}
    ${lineItem(say('Переплата по аренде', 'Above-market leases'), usd(r.overhang))}
    ${explainValue(r, prev)}
    ${note(say('ROIC годовой по текущему месяцу. До шестого месяца вес капитализации прибыли растёт на 1/6 в месяц, остальное приходится на балансовую стоимость парка. Сравниваем с ценой перепродажи и берём максимум. Вычитаем переплату по аренде и долг, прибавляем деньги и дебиторку.', 'ROIC annualises this month. Earnings value gains 1/6 weight per month for six months, replacing fleet book value. Hardware resale is a floor. Deduct excess leases and debt, add cash and receivables.'))}</section>`;
  if (tab === 'bridge')
    return `<section class="panel">${title(say('Как изменилась прибыль', 'Net income bridge'))}
    ${lineItem(say('Предыдущий месяц', 'Prior month'), usd(prev ? prev.profit : 0))}
    ${factors(prev, r)
      .filter((x) => x.delta)
      .map((x) => lineItem(t(x.key), signed(x.delta)))
      .join('')}
    ${lineItem(t('profit'), usd(r.profit))}
    ${title(say('Цена решения за месяц', 'One-month decision impact'))}
    ${
      cf.changes.length
        ? gridTable(
            [t('decision'), t('profit'), t('cash')],
            cf.changes.map((x) => [
              t(x.key) + ' · ' + valueName(x.key, x.after),
              signed(x.profit),
              signed(x.cash),
            ]),
          )
        : note(say('Политика не менялась.', 'Policy unchanged.'))
    }
    ${note(say('Убираем по одному решению при том же спросе рынка. Эффекты пересекаются. Вложения могут окупиться позже.', 'Undo one move at a time with the same market draw. Effects overlap. Investments may pay off later.'))}</section>`;
  return '';
}

export function directors(s, r) {
  const m = r.month;
  const expiring = totalOf(s.leases, (x) => (x.end === m ? x.units : 0));
  const items = [];
  if (r.cash < 300000)
    items.push(
      say(
        'Под угрозой ликвидность. Проверь кредит и сроки оплаты.',
        'Cash at risk. Check credit and receivables.',
      ),
    );
  if (expiring)
    items.push(
      say('В конце месяца истекает аренда ', 'Lease expires at month end for ') + expiring + ' GPU.',
    );
  const wave = r.market.rows.findIndex((x) => x.launch >= m && x.launch <= m + 2);
  if (wave >= 0)
    items.push(
      'M' +
        r.market.rows[wave].launch +
        ' · ' +
        t(SEGMENTS[wave].id) +
        say(
          ' — новое применение удвоит объём рынка и удлинит контекст.',
          ' — a new use case doubles demand and lengthens context.',
        ),
    );
  if (r.market.releases.includes(m))
    items.push(
      'G' +
        (r.market.gen + 1) +
        say(' в продаже. Стоимость парка при перепродаже ', ' launched. Fleet resale value ') +
        usd(r.salvage) +
        '.',
    );
  if (r.revenue > 0 && r.credits / r.revenue > 0.05)
    items.push(
      say('Компенсации за SLA съели ', 'SLA credits consumed ') +
        usd(r.credits) +
        say('. Проверь запас мощности.', '. Check headroom.'),
    );
  if (r.market.version > r.generation)
    items.push(
      say(
        'Вышло новое поколение моделей. Проверьте стоимость обновления.',
        'A new model generation is available. Check the migration cost.',
      ),
    );
  if (r.market.releases.includes(m + 1) || r.market.releases.includes(m + 2))
    items.push(
      say(
        'Скоро новые GPU. Сравни цену покупки с арендой.',
        'New GPUs soon. Compare ownership with leasing.',
      ),
    );
  if (r.loss > 5000)
    items.push(
      say(
        'В пик не хватает GPU. Ценность свободного часа зависит от того, кто ждёт в очереди.',
        'Peak capacity is scarce. The value of spare time depends on who is waiting.',
      ),
    );
  if (!items.length)
    items.push(
      say(
        'Сопоставь маржу на GPU·ч по сегментам перед расширением.',
        'Compare segment contribution per GPU-hour before expanding.',
      ),
    );
  const target =
    m <= 12
      ? say('Год 1 · выйти в операционную прибыль', 'Year 1 · reach operating profit')
      : m <= 24
        ? say('Год 2 · получить положительный FCF', 'Year 2 · generate positive FCF')
        : say('Год 3 · превысить стоимость капитала 16%', 'Year 3 · beat the 16% capital cost');
  return `<section class="panel board">${title(t('board'))}${lineItem(target, m <= 12 ? signed(r.ebit) : m <= 24 ? signed(r.fcf) : pct(r.roic))}
    ${items.slice(0, 2).map(note).join('')}
    <div class="links"><button data-jump="infra">${t('infra')} ↗</button><button data-jump="units">${t('units')} ↗</button><button data-jump="market">${t('market')} ↗</button></div></section>`;
}

export function forwardPanel(next, base) {
  const period = 'M' + next.rows[0].month + '–' + next.rows[next.rows.length - 1].month;
  return `<section class="panel">${title(say('План без новых решений', 'No further changes') + ' · ' + period)}
    ${lineItem(say('Минимум денег', 'Lowest cash'), usd(next.minCash))}
    ${lineItem(say('Суммарный FCF', 'Total FCF'), signed(next.fcf))}
    ${
      next.stop || base.stop
        ? note(
            say(
              'Один из планов ведёт к продаже за долги. Сравнение прибыли за разные сроки пропущено.',
              'One plan forces a sale. Profit over unequal periods is omitted.',
            ),
          )
        : lineItem(
            say('Прибыль сверх старого плана', 'Extra profit vs baseline'),
            signed(next.profit - base.profit),
          )
    }
    <details><summary>${say('Как изменится бизнес', 'See monthly projection')}</summary>
    ${next.rows.map((r) => lineItem('M' + r.month + ' · ' + (r.owned + r.rented) + ' GPU', pct(r.utilization, 0) + ' · ' + usd(r.profit))).join('')}
    ${note(say('Парк, загрузка, чистая прибыль. Спрос по среднему прогнозу. Учитываем поставки, окончание аренды и запуск проектов.', 'Fleet, utilisation and net income. Midpoint demand, scheduled deliveries, lease expirations and launches.'))}</details></section>`;
}
