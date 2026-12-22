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
// The shared charts use a dot. Keep percentages in the UI consistent
// with localized currency and with the sign used for monetary losses.
export const rateText = (x, digits=1) => pct(x,digits).replace('.',say(',','.')).replace('-', '−');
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

import { openingValue, CHANNELS } from '../model/growth.js';
export function valueName(k, v) {
  if(k==='effort')return v?String(v):say('Сразу','Direct');
  if(k==='agent'&&v===1)return say('Вызов API','API only');
  if(k==='agent'&&v>1)return v+say(v===3?' шага':' шагов',' steps');
  if(Object.prototype.hasOwnProperty.call(CHANNELS,k)) return v ? say('Включено','On') : say('Отключено','Off');
  const labels = {
    portfolio: ['Lite', 'Lite → Pro', 'Pro', say('По сегменту', 'By segment')],
    caching: [say('Без кеша', 'Bypass'), say('С кешем', 'Use cache')],
    compression: [say('Без сжатия', 'Off'), say('Обе модели', 'Both'), say('Только Lite', 'Lite only')],
    billing: [say('Токены', 'Tokens'), say('За проверенный результат', 'Per verified success')],
    service: ['0%', say('5,5%', '5.5%'), '16%'],
    sales: [say('Органические', 'Organic'), say('Разработчики и приложения', 'Developers & apps'), say('Компании и агенты', 'Enterprise & agents')],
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
          'С 00 до 06 часов. Скидку получат и постоянные ночные клиенты.',
          'Midnight to 6 a.m. Existing overnight traffic gets the same discount.',
        ),
      ) +
      title(say('Цена за миллион токенов', 'Price per million tokens')) +
      rate('input') +
      rate('output') +
      seg(
        'batchDeal',
        say(
          'Пакетные задачи ждут, пока освободятся GPU. Из двух скидок действует большая.',
          'Batch jobs run after urgent requests. Only the larger discount applies.',
        ),
      ) +
      seg(
        'billing',
        d.billing
          ? say(
              'Цена за результат — 132% стоимости первой попытки. Для Lite → Pro добавляется ожидаемая стоимость вызова Pro. Задачи без проверки оплачиваются за токены.',
              'Customers pay 132% of the first attempt’s price for a verified success. With Lite → Pro, you also charge for the expected cost of calling Pro. Other tasks still bill by the token.',
            )
          : say('Клиент платит за токены при каждой попытке.', 'Customers pay for tokens on every attempt.'),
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
          'Лимит $2,4 млн под 1% в месяц. Изменение долга ',
          '$2.4M limit at 1% a month. Change in debt ',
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
            'До двух попыток Lite. Низкая цена, но на сложных задачах больше ошибок.',
            'Up to two attempts with Lite. Low cost, lower accuracy on complex tasks.',
          ),
          say(
            'После ошибки Lite запрос уходит в Pro. Поддержка обеих моделей стоит ещё $11 тыс. в месяц.',
            'Pro retries failed Lite requests. Running both models costs an extra $11K a month.',
          ),
          say(
            'До двух попыток Pro. Точность выше, вычисления дороже.',
            'Up to two attempts with Pro. Better accuracy at a higher compute cost.',
          ),
          say(
            'Для компаний и агентов — Pro, для остальных — Lite. Поддержка двух моделей стоит $23,5 тыс. в месяц.',
            'Enterprise and agent traffic goes to Pro. Lite handles the rest. Separate pools cost $23.5K a month.',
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
            ' per month. The first sales team targets developers, chat apps and batch users.',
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
          note(say('Контракт действует по месяц ', 'Contract runs through month ') + r.deal.end)
        : desc(contractOffer(m, 1)) +
          desc(contractOffer(m, 2)) +
          desc(contractOffer(m, 3)) +
          desc(contractOffer(m, 4)) +
          seg(
            'deal',
            say('Контракт начнётся в этом месяце. Отменить его нельзя.', 'The contract starts this month and cannot be canceled.'),
          )) +
      note(
        say(
          'Шесть месяцев у клиента приоритет. За фиксированный объём он платит через два месяца. За пропущенную задачу теряешь оплату и ещё 50% цены в виде штрафа. Часть обычного спроса перейдёт в контракт.',
          'The customer gets priority for six months. Fixed orders pay two months later. Each missed task costs you the fee plus a 50% penalty. The contract replaces some existing traffic.',
        ),
      ) +
      lineItem(say('Выручка контракта', 'Contract revenue'), usd(r.contractRevenue)) +
      lineItem(say('Резерв · получено сейчас', 'Reserve · paid now'), usd(r.reserveCash)) +
      lineItem(say('Простой в резерве · ч G1', 'Idle reservation · G1 h'), num(r.held)) +
      lineItem(t('ar'), usd(r.ar)) +
      note(
        say(
          `Ставка за резерв — ${rateText(r.deal?.guaranteed ? r.deal.rate : m.reserveRate, 0)} от фиксированной. Клиент сразу оплачивает минимум 90% объёма, остальное через два месяца. Спрос меняется от 52% до 120% резерва. Сверх лимита ставка выше на 25%.`,
          `Reserved capacity costs ${rateText(r.deal?.guaranteed ? r.deal.rate : m.reserveRate, 0)} of the fixed rate. The customer prepays at least 90% of the commitment and settles the balance two months later. Usage ranges from 52% to 120%, with a 25% premium on overages.`,
        ),
      )
    );
  }
  const descriptions = [
    say(
      'Повторные входящие токены стоят на 85% меньше. Кеш экономит вычисления при обработке входа, но резерв памяти увеличивает нагрузку на 8%.',
      'Cached input tokens cost 85% less under token billing. Cache hits save prefill compute, but reserving memory adds 8% overhead.',
    ),
    say(
      'Снижает объём вычислений на 18–33%, добавляет 90 мс ожидания.',
      'Cuts compute by 18–33% but adds 90 ms of latency.',
    ),
    say(
      'Снижает расход GPU-часов и точность. Можно оставить Pro без сжатия.',
      'Trades accuracy for fewer GPU-hours. You can keep Pro at full precision.',
    ),
    say(
      'Ускоряет генерацию предсказуемого текста, добавляет 45 мс до первого токена.',
      'Speeds up predictable output but adds 45 ms to time to first token.',
    ),
    say(
      'Ответы точнее и короче. Каждое поколение требует на 12% больше вычислений на токен.',
      'Responses get shorter and more accurate. Each generation needs 12% more compute per token.',
    ),
  ];
  return (
    note(
      say(
        'Выбери проект. Для каждого указаны стоимость, срок запуска и ежемесячные расходы на сопровождение.',
        'Compare upfront cost, time to launch and monthly maintenance before you choose.',
      ),
    ) +
    Object.keys(SWITCHES)
      .filter((k) => switchReady(s, k))
      .map((k) =>
        seg(
          k,
          say(
            'Настройка сохраняется. За сопровождение платишь в любом режиме.',
            'The setting carries over. Maintenance costs apply in every mode.',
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
      <em style="left:${width(r.capacity)}%"></em></div><b>${rateText(w.demand / r.capacity, 0)}</b></div>`;
    })
    .join('');
  return `<section class="panel profile"><div class="between"><div>${title(say('Спрос к мощности парка', 'Demand vs fleet capacity'))}
    <strong class="big">${rateText(r.utilization, 0)}</strong> ${say('загрузка парка', 'fleet utilization')}</div>
    <div class="right"><b>${r.owned} + ${r.rented} GPU</b>${note(say('свои + аренда', 'owned + leased'))}</div></div>
    <div class="loadbars">${bars}</div><div class="inf-key"><span class="solid"></span>${say('Парк', 'Fleet')}<span class="cloud"></span>${say('Облако', 'Cloud')}<span class="lost"></span>${say('Отказы', 'Rejected')}<b>┊ 100%</b></div>
    <div class="inf-stats">${stat(t('tasks'), num(r.tasks, 1))}${stat(say('Принято', 'Accepted'), rateText(ratio(r.filled, r.tasks)))}${stat(t('loss'), usd(r.loss))}${stat(say('Пик очереди', 'Peak wait'), num(Math.max(...r.windows.map((w) => w.wait))) + ' ms')}</div>
    ${
      cf
        ? `<div class="night-cf">${lineItem(say('Скидка против полной цены', 'Discount vs full price'), signed(cf.nightProfit))}
      ${note(say('Загрузка', 'Utilization') + ' ' + (cf.nightUtil > 0 ? '+' : '') + num(cf.nightUtil * 100, 1) + say(' п. п. · задачи в миллионах', ' pp · tasks in millions'))}
      <div class="inf-stats">${[r.organic, r.moved, r.added, cf.refill].map((x, i) => stat([say('Было ночью', 'Organic'), say('Перенос', 'Shifted'), say('Новый спрос', 'New'), say('Новые заказы днём', 'Daytime backfill')][i], num(x, 2))).join('')}</div>
      ${lineItem(say('Скидка на ночные заказы', 'Rebate on night sales'), usd(r.nightRebate))}
      ${lineItem(say('Из них на прежние заказы', 'Of which on existing traffic'), usd(r.cannibalized))}</div>`
        : ''
    }</section>`;
}

export function valueLabels() {
  return {
    earnings: say('Вклад прибыли в оценку', 'Capitalized earnings'),
    ramp: say('Недавно введённые GPU', 'Recently delivered GPUs'),
    fleet: say('Активные GPU', 'Active GPUs'),
    evidence: say('Вес прибыли в оценке', 'Earnings weight'),
    floor: say('Минимум по цене перепродажи', 'Resale value floor'),
    pipeline: say('Поставки в пути', 'Orders in transit'),
    leases: say('Переплата по аренде', 'Above-market leases'),
    cash: t('cash'),
    ar: t('ar'),
    debt: t('debt'),
    sale: say('Вынужденная продажа и нижняя граница оценки', 'Forced sale and equity floor'),
  };
}

export function gapLabel(s,origin){
  const n=s.month;
  if(n>origin.month)return say(`В первой партии продажа в М${origin.month}`,`First run ended in M${origin.month}`);
  const gap=i=>s.history[i-1].equityValue-origin.history[i-1].equityValue;
  const d=n?gap(n):0, prev=n>1?gap(n-1):0;
  if(d>.5 && prev<-.5)return say('Обгон в М','Took the lead in M')+n;
  if(d<-.5 && prev>.5)return say('Снова позади · М','Fell behind · M')+n;
  if(prev<d && d<-.5)return say('Сократил отставание','Closing the gap');
  return say('К исходной партии','Vs original')+' M'+n;
}

export function replayReadout(s,origin,month) {
  const before = origin.history[month-1]?.equityValue ?? openingValue(s);
  const now = s.history[month-1]?.equityValue ?? openingValue(s);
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
  const title = say('Разница с исходной партией', 'Equity vs original run');
  return `<div class="retry-diff">
    <div class="between"><b>${title}</b>${peak>.5 ? `<small>${say('Пик','Peak')} M${bestMonth} ${signed(peak)}</small>` : ''}</div>
    <div class="gap-bars" aria-hidden="true">${bars.join('')}</div>
    <input type="range" min="${offset}" max="${through}" value="${through}" step="1" data-gap-probe aria-label="${title}">
    <output data-gap-readout>${replayReadout(s,origin,through)}</output>
  </div>`;
}

// All series share the same scale and time axis. Stop the
// comparison line at the sale month instead of inventing later earnings.
export function equityPanel(s, offset = 0, final = false, origin = null, showCash = false, compact = false, fork = 0) {
  const { player, idle, high, passive, delta, peak, drawdown } = equityPath(s,offset);
  const path = replayPath(s,origin,offset);
  const original = path?.original || [];
  // Focus the small in-game chart on the contested months. The report
  // and final still use the full three paths, including the passive case.
  const racing=!!(fork && path && !final && s.month>=fork);
  const zoom=racing?Math.max(0,fork-1-offset):0;
  const curves=racing?[...player.slice(zoom),...original.slice(zoom)]:[...player,...idle,...original];
  const max = Math.max(1,...curves);
  const min = Math.min(...curves,max*.92);
  const floor = Math.max(0, min - (max-min)*.12);
  const x = i => 5 + i * 230 / Math.max(1,player.length-1-zoom);
  const y = v => 55 - 49*(v-floor)/(max-floor);
  const line = (values, css) => {
    values=values.slice(zoom);
    if(!values.length)return '';
    const points = values.map((v,i)=>x(i).toFixed(2)+','+y(v).toFixed(2)).join(' ');
    return `<g class="${css}"><polyline points="${points}"/>
      <circle cx="${x(values.length-1)}" cy="${y(values.at(-1))}" r="2.7"/></g>`;
  };
  const sold = passive.cash < 0;
  const caption = say('Без вмешательства','No changes') + (sold ? say(' · продажа М',' · exit M')+passive.month : '');
  const exit = s.cash < 0;
  const hero = !final || compact ? '' : exit
    ? say(`В М${s.month} компании не хватило ${usd(-s.cash,0)}. Бизнес пришлось продать.`,
      `A ${usd(-s.cash,0)} cash shortfall forced a sale in M${s.month}.`)
    : drawdown < .15 && player.at(-1) > player[0] * 1.1 && player[0]>0
      ? say(`Стоимость компании выросла с ${usd(player[0])} до ${usd(player.at(-1))}.`,
        `Equity grew from ${usd(player[0])} to ${usd(player.at(-1))}.`)
    : drawdown >= .0005 ? say(
      `Пик — ${usd(high)} ${peak ? 'в М'+peak : 'на старте'}. К М${s.month} стоимость упала на ${rateText(drawdown,1)}.`,
      `Equity peaked at ${usd(high)} ${peak?'in M'+peak:'at launch'} and fell ${rateText(drawdown,1)} by M${s.month}.`)
    : say(`В М${s.month} стоимость компании достигла максимума за партию.`,`You finished at peak equity value in M${s.month}.`);
  const tag = final ? 'div' : 'button';
  const ticks=compact?[0,12,24,s.month].filter((n,i,a)=>n<=s.month&&a.indexOf(n)===i):[];
  const closed=s.history.at(-1);
  const mini=showCash && s.lab && !s.legacy11 && !!closed;
  return `${hero ? `<h2 class="run-story">${hero}</h2>` : ''}
    <${tag} class="equity-path" data-zoom="${racing}" ${final ? '' : 'type="button" data-drill="value"'}>
      <span class="path-figure"><svg viewBox="0 0 240 60" aria-hidden="true" preserveAspectRatio="none">
      <path d="M5 6H235M5 31H235M5 55H235" stroke="#394e67" stroke-dasharray="2 4"/>
      ${line(player,'own-path')}${path ? line(original,'original-path') : ''}${racing?'':line(idle,'idle-path')}</svg>
      ${compact ? `<span class="year-values">${ticks.map(n=>`<small>M${n}<b>${usd(player[n])}</b></small>`).join('')}</span>` : mini?`<span class="fleet-caption"><small>${racing?'M'+(zoom+offset)+' → M'+s.month:'M'+s.month+' · '+(closed.owned+closed.rented)+' GPU'}</small><small>${racing?(closed.owned+closed.rented)+' GPU':'V'+(closed.generation+1)}</small></span>`:`<span><small>M${offset}</small><small>${usd(player[0])} →</small><small>M${s.month}</small></span>`}</span>
      <span class="path-key">
        ${showCash ? `<span class="path-cash">${t('cash')} <b>${usd(s.cash,0)}</b></span>` : ''}
        <span class="own-path">${path ? say('Переигровка','Replay') : say('Стоимость','Equity value')} <b>${usd(player.at(-1))}</b></span>
        ${path ? `<span class="original-path">${say('Исходная партия','Original run')}${origin.cash < 0 && origin.month<=s.month ? say(' · продажа М',' · exit M')+origin.month : ''} <b>${usd(original.at(-1))}</b></span>` : ''}
        <span class="idle-path">${caption} <b>${usd(idle.at(-1))}</b></span>
        <span class="path-gap">${path ? gapLabel(s,origin) : say('Вклад решений','Value added')} ${path && s.month>origin.month ? '' : signed(path ? path.gaps.at(-1) : delta)}${final ? '' : ' ↗'}</span>
      </span>
    </${tag}>${path && final && !compact ? replayBars(s,origin,path) : ''}`;
}

export function marketPosition(r, start = r) {
  const {market:m,d} = r;
  const both = d.input === d.output;
  const rates = both ? d.input+'%' : d.input+'% / '+d.output+'%';
  const base = start !== r ? rateText(start.market.index,0)+' → ' : '';
  const position = say(`Цена на рынке — ${base}${rateText(m.index,0)} от стартовой. Твои цены${both ? '' : ' (вход / выход)'} ${rates}.`,
    `Market rates at ${base}${rateText(m.index,0)} of launch prices. Your rates${both ? '' : ' (in / out)'} are ${rates}.`);
  return position + (m.version > r.generation ? say(
    ` В М${r.month} на рынке была V${m.version+1}, у тебя V${r.generation+1}.`,
    ` In M${r.month}, V${m.version+1} was available. You ran V${r.generation+1}.`) : '');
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
    const quotes = r.rivals.map(x=>rateText(x.price,0)).join(' / ');
    result.push(say(`Тарифы конкурентов на следующий месяц — ${quotes} от стартовых.`,
      `Next month’s competing rates are ${quotes} of launch prices.`));
  }
  return `<div class="market-change">${result.join(' ')}</div>`;
}

export function explainValue(r, prev) {
  const titles = valueLabels();
  const old = prev?.equityValue ?? openingValue(r);
  const delta = (v) => `<span class="${v < 0 ? 'down' : 'up'}">${v > 0 ? '+' : ''}${usd(v, 0)}</span>`;
  return `<section class="value-bridge">
    <h3>${say('Что изменило стоимость компании', 'What changed equity value')} · M${r.month}</h3>
    ${lineItem(say('На начало', 'Opening equity'), usd(old, 0))}
    ${Object.entries(valueBridge(prev, r))
      .filter(([, v]) => Math.abs(v) >= 0.5)
      .map(([k, v]) => lineItem(titles[k], delta(v)))
      .join('')}
    ${lineItem(say('Изменение', 'Change'), delta(r.equityValue - old))}
    ${lineItem(t('equityValue'), usd(r.equityValue, 0))}
    <details><summary>${say('Как рассчитывается стоимость бизнеса (EV)', 'How enterprise value is calculated')} · ${usd(r.ev)}</summary>
    ${lineItem(say('Средний EBIT · до 6 мес.', 'Mean EBIT · up to 6 mo'), usd(r.recentEBIT, 0))}
    ${lineItem(say('Средний EBIT · до 12 мес.', 'Mean EBIT · up to 12 mo'), usd(r.annualEBIT, 0))}
    ${lineItem(say('Средний EBIT за два периода · множитель', 'Blended EBIT · multiple'), usd(r.margin, 0) + ' · ×' + num(r.multiple, 2))}
    ${lineItem(titles.ramp, usd(r.rampValue, 0))}
    ${lineItem(say('По прибыли · вес', 'Earnings value · weight'), usd(r.operating, 0) + ' · ' + rateText(r.evidence, 0))}
    ${lineItem(say('Работающий парк по балансу', 'Active fleet book value'), usd(r.book - r.pendingCost, 0))}
    ${lineItem(say('Операции или перепродажа GPU', 'Operating value vs resale'), usd(Math.max(r.franchise, r.salvage), 0))}
    ${lineItem(say('В пути · оплачено', 'In transit · paid') + ' (' + r.pendingUnits + ')', usd(r.pendingCost, 0))}
    ${lineItem(say('Стоимость передачи заказа', 'Order transfer value'), usd(r.pendingValue, 0))}
    ${lineItem(titles.leases, usd(-r.overhang, 0))}
    ${note(say('Берём среднюю операционную прибыль (EBIT) за 6 и 12 месяцев с равным весом. Годовую прибыль после налога делим на ставку 16%. Налог составляет 21%. За первые полгода оценка по прибыли постепенно заменяет балансовую стоимость парка. Для новых GPU отдельно учитываем часть стоимости, ещё не отражённую в прибыли. Сравниваем результат с ценой перепродажи парка и берём большее значение. Прибавляем стоимость заказов в пути с поправкой на срок и 6% расходов на переуступку. Вычитаем переплату по аренде. Чтобы получить стоимость собственного капитала, к EV прибавляем деньги и дебиторскую задолженность и вычитаем долг.', 'The calculation gives equal weight to six- and twelve-month average operating profit (EBIT). It annualizes that figure, deducts 21% tax and divides by the 16% cost of capital. Over six months, this valuation replaces fleet book value. New GPUs receive credit for the portion missing from earnings. We use the higher of operating value and resale value, add outstanding orders adjusted for delivery time and a 6% transfer fee, then deduct above-market lease costs. Equity equals EV plus cash and receivables less debt.'))}
    </details></section>`;
}

// Gate the incremental cohort only. Its size is addressable market,
// never the number of sales the operator would have won.
export function firstPassGate(r, i, interactive = false) {
  const market = r.market.rows[i];
  if (!market?.threshold) return '';
  const segment = r.segments[i];
  const pctFirst = rateText(1 - segment.unit.retry, 2);
  const target = rateText(market.minimum, 1) + '–' + rateText(market.threshold, 0);
  const reach = rateText(segment.coverage, 1);
  const result = say(`Доступно ${reach} задач с порогом точности`, `Eligible for ${reach} of accuracy-screened jobs`);
  const volume = num(market.volume * market.screened, 1);
  const scope = market.screened
    ? say(`Новый спрос на рынке — ${volume} млн задач.`, `New demand totals ${volume}M tasks across the market.`)
    : say(`Новые заказы с М${market.launch}.`, `New orders start in M${market.launch}.`);
  return `<section class="first-pass">
    <strong>${t(segment.id)} · ${say('первая попытка','first pass')}</strong>
    <div class="between"><b class="${segment.qualifies ? 'up' : segment.coverage ? 'partial' : 'down'}">${result}</b>
      <span>${say('Точность','Accuracy')} ${pctFirst}</span></div>
    <div class="reach" aria-hidden="true"><i style="width:${100 * segment.coverage}%"></i></div>
    <div>${say('Требования клиентов','Customer thresholds')} · ${target}</div>
    <div class="fine">${scope} ${say('Клиенты оценивают только первую попытку. На обычные заказы порог не распространяется.', 'Only the first attempt counts. Standard orders have no threshold.')}</div>
    ${interactive ? `<button class="quiet" data-market-pick="portfolio">${say('Проверить модели','Test models')} ↗</button>` : ''}
  </section>`;
}

export function industryPanel(r, interactive = false) {
  const phase = r.market.industry,
    next = phase.target || phase.next;
  const scale = (x) => '×' + num(x, 2);
  const rows = [
    ['portfolio', say('Типовые задачи компаний', 'Routine enterprise workloads'), 'routine'],
    ['sales', say('Компании и агенты', 'Enterprise & agents'), 'business'],
    ['sales', say('Остальные клиенты', 'Other buyers'), 'retail'],
    ['burst', say('Цена облака', 'Cloud price'), 'cloud'],
    ['service', say('Чувствительны к задержке', 'Latency-sensitive share'), 'urgent'],
    [r.cacheReady ? 'caching' : 'project', say('Доля повторяющихся префиксов', 'Prefix reuse'), 'reuse'],
  ];
  const change = (a, b) =>
    Math.abs(b / a - 1) < 0.005 ? '≈' : (b > a ? '↑ ' : '↓ ') + rateText(Math.abs(b / a - 1), 0);
  return `<section class="industry">
    <strong>${say('Что меняется на рынке', 'Market outlook')} · M${r.month}</strong>
    ${firstPassGate(r, r.market.rows.findIndex(x => x.threshold), interactive)}
    <p class="fine">${next ? say(`М${next.start}–${next.start + 2} · Справа показано, как изменятся условия к М${next.start + 2} относительно текущего месяца.`, `M${next.start}–${next.start + 2} · The right column compares M${next.start + 2} with the current month.`) : say('На ближайшие пять месяцев изменений не объявлено.', 'No changes announced for the next five months.')}</p>
    ${rows
      .map(([key, label, k]) => {
        const tag = interactive && !(key === 'project' && r.month > 33) ? 'button' : 'div';
        return `<${tag} class="market-signal" ${tag === 'button' ? `data-market-pick="${key}"` : ''}>
       <span>${label}${tag === 'button' ? ' ↗' : ''}</span><b>${['urgent', 'routine'].includes(k) ? rateText(phase[k], 0) : scale(phase[k])}</b>${next ? `<b>${['urgent', 'routine'].includes(k) ? '→ ' + rateText(next[k], 0) : change(phase[k], next[k])}</b>` : ''}</${tag}>`;
      })
      .join('')}
    <p class="fine">${say('Коэффициенты применяются к базовому тренду. Спрос зависит также от цены и качества.', 'These multipliers apply to the underlying trend. Price and quality also affect demand.')}</p>
    ${lineItem(say('Автоматизация', 'Automation'), rateText(phase.automation,0))}
    ${lineItem(say('Этапы приёмки задачи', 'Checks per job'), phase.checks + (phase.nextChecks ? ` → ${phase.nextChecks.count} · M${phase.nextChecks.start}` : ''))}
    ${note(say('Клиенты проверяют результат в одной или нескольких системах. При оплате за результат ты платишь за каждый этап проверки даже при неудаче.', 'Customers verify results against one or more systems. With outcome pricing, you pay for each check even if the task fails.'))}
    ${lineItem(say('Проверяемые задачи', 'Verifiable tasks'), rateText(r.verifiable, 0))}
    ${lineItem(say('Облако / аренда за час', 'Cloud / lease per hour'), usd(r.market.spot, 2) + ' / ' + usd(r.market.rent, 2))}
    ${lineItem(say('Проверки за месяц', 'Monthly check cost'), usd(r.verification, 0))}
    ${next ? `<p class="fine">${next.automation > phase.automation ? say('Проверяемых задач станет больше, каждый этап проверки подешевеет.', 'More tasks will require verification. Each check will cost less.') : say('Проверяемых задач станет меньше, каждый этап проверки подорожает.', 'Fewer tasks will require verification. Each check will cost more.')}</p>` : ''}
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
      `<section class="panel">${title(say('Нагрузка за месяц', 'Monthly workloads'))}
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
      ${note(say('В часах GPU первого поколения. Мощность в каждом окне ', 'In first-generation GPU-hours. Capacity per window ') + num(r.capacity))}
      ${lineItem('Prefill / Decode', num(r.prefill) + ' / ' + num(r.decode))}
      ${lineItem(say('Энергопотребление своих GPU', 'Power used by owned GPUs'), num(r.kWh) + ' kWh')}
      ${lineItem(say('Перенесено пакетных задач', 'Rescheduled batch jobs'), num(r.batchShift, 2) + say(' млн · ожидание ', 'M · wait ') + num(r.batchWait, 1) + say(' ч', ' h'))}
      ${lineItem(say('Оплачено в облаке', 'Billed cloud hours'), num(r.cloud) + ' h · ' + usd(r.cloudCost))}</section>`
    );
  if (tab === 'units')
    return `<section class="panel">${title(say('От токена к результату', 'From tokens to outcomes'))}
    <div class="inf-stats">${stat(say('Выручка / GPU·ч', 'Revenue / GPU h'), usd(r.revenueHour, 2))}${stat('CM / GPU·h', usd(r.cmHour, 2))}
    ${stat(say('Затраты на 1 млн токенов', 'Cost per 1M tokens'), usd(r.costPerMillion, 3))}${stat(say('Затраты на решённую задачу', 'Cost per successful task'), usd(r.costPerSuccess, 5))}</div>
    ${lineItem(say('Токены, млн · вход / выход', 'Tokens, M · in / out'), num(r.input) + ' / ' + num(r.output))}
    ${lineItem(say('Запросы / повторы / переходы на Pro, млн', 'Requests / retries / fallbacks, M'), [r.requests, r.retries, r.fallback].map((x) => num(x, 1)).join(' / '))}
    ${lineItem(say('Проверено задач, млн', 'Checked tasks, M'), num(r.checked, 1))}
    ${lineItem(say('Расходы на проверку', 'Verification costs'), usd(r.verification, 0))}
    ${lineItem(say('Плата за 1 млн токенов', 'Charge per 1M tokens'), usd(ratio(r.revenue, r.input + r.output), 3))}
    ${lineItem(say('Плата за запрос / за решённую задачу', 'Charge per request / successful task'), usd(ratio(r.revenue, r.requests * 1e6), 5) + ' / ' + usd(ratio(r.revenue, r.success * 1e6), 5))}
    ${note(say('В затраты на токены входит производство. В затраты на решённую задачу входят все операционные расходы. Маржинальная прибыль (CM) равна выручке за вычетом переменных затрат.', 'Token cost covers production. Cost per successful task includes all operating expenses. Contribution margin (CM) is revenue less variable costs.'))}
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
        say('Счёт за решённую задачу', 'Charge per successful task'),
        say('Задержка','Latency'),
      ],
      r.segments.map((x) => [
        t(x.id),
        num(x.tasks, 1),
        rateText(ratio(x.success, x.tasks)),
        num(x.attempts, 2),
        usd(ratio(x.revenue, x.success * 1e6), 5),
        !x.filled ? '—' : x.ttft>=120000 ? num(x.ttft/60000,1)+say(' мин',' min') : x.ttft>=1000 ? num(x.ttft/1000,1)+say(' с',' s') : num(x.ttft)+say(' мс',' ms'),
      ]),
    )}
    ${note(say('Задержка до первого токена. Для цепочек — до конца, для пакетных задач — с ожиданием. При расчёте доли успешных задач отказы считаются неудачами.', 'Mean time to first token, including batch wait. Agent runs count through completion. Rejected tasks count as failures.'))}</section>`;
  if (tab === 'market') {
    const m = r.market;
    const wave = m.rows.findIndex((x) => x.launch > 0);
    return `<section class="panel">${industryPanel(r)}${title(say('Календарь рынка', 'Market calendar'))}
      ${lineItem('GPU · G2 / G3', m.releases.map((x) => 'M' + x).join(' / '))}
      ${lineItem(say('Релизы моделей', 'Model releases'), m.models.map((x) => 'M' + x).join(' / '))}
      ${lineItem(say('Новый сценарий применения', 'New use case'), t(SEGMENTS[wave].id) + ' · M' + m.rows[wave].launch)}
      ${lineItem(say('Собственный парк клиента · 1 000 решённых задач', 'Self-hosting per 1,000 successful tasks'), usd(r.segments[1].hostCost / 1000, 2))}
      ${lineItem(say('Поколение модели · у тебя / на рынке', 'Model generation · yours / market'), r.generation + 1 + ' / ' + (m.version + 1))}
      ${lineItem(say('Корпорации со своим парком', 'Enterprise self-hosting'), rateText(r.segments[1].build))}
      ${lineItem('GPU · G' + (m.gen + 1), usd(m.unit) + ' · ×' + num(m.speed, 2))}
      ${lineItem(say('Электроэнергия', 'Power'), usd(m.power, 3) + ' / kWh')}
      ${gridTable(
        [
          t('segment'),
          say('Рынок, млн', 'Market, M'),
          say('Вход, ток.', 'Input, tok.'),
          say('С тестом', 'With tests'),
          say('Твой объём, млн', 'Your volume, M'),
        ],
        m.rows.map((x, i) => [
          t(SEGMENTS[i].id),
          num(x.volume, 1),
          num(SEGMENTS[i].input * x.context),
          rateText(x.verifiable, 0),
          num(r.segments[i].tasks, 1),
        ]),
      )}
      ${title(say('Конкуренты в следующем месяце', 'Competitors next month'))}
      ${gridTable(
        [say('Компания', 'Provider'), say('Цена', 'Price'), t('utilization'), t('profit'), t('research')],
        r.rivals.map((x, i) => [
          ['Flux', 'Meridian'][i] +
            (x.invest ? ' · ' + (x.focus ? say('бизнес', 'B2B') : say('массовый', 'retail')) : ''),
          rateText(x.price, 0),
          rateText(Math.min(1, x.util), 0),
          usd(x.profit - x.invest),
          usd(x.invest),
        ]),
      )}
      ${note(say('Цены указаны в процентах от стартовых. При дефиците конкуренты повышают тарифы и наращивают мощности. Они инвестируют в самый загруженный сегмент и приостанавливают вложения при убытке.', 'Prices are relative to launch rates. Capacity shortages prompt rivals to raise prices and expand. They invest in their busiest segment and suspend investment when they lose money.'))}</section>`;
  }
  if (tab === 'pnl')
    return `<section class="panel">
    <div class="inf-stats">${stat('EBITDA', usd(r.ebitda))}${stat('FCF', usd(r.fcf))}${stat('ROIC', r.book+r.ar>0?rateText(r.roic, 0):'—')}${stat('EV', usd(r.ev))}</div>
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
    ${note(say('ROIC приведён к году по результатам месяца. За полгода вес оценки по прибыли растёт с нуля до 100%, заменяя балансовую стоимость парка. Минимум — цена перепродажи GPU. Учитываем переплату по аренде, долг, деньги и дебиторскую задолженность.', 'ROIC annualizes this month’s return. Over six months the earnings valuation replaces fleet book value, with resale value as the floor. Equity also reflects lease premiums, debt, cash and receivables.'))}</section>`;
  if (tab === 'bridge')
    return `<section class="panel">${title(say('Как изменилась прибыль', 'Net income bridge'))}
    ${lineItem(say('Предыдущий месяц', 'Prior month'), usd(prev ? prev.profit : 0))}
    ${factors(prev, r)
      .filter((x) => x.delta)
      .map((x) => lineItem(t(x.key), signed(x.delta)))
      .join('')}
    ${lineItem(t('profit'), usd(r.profit))}
    ${title(say('Влияние решения на прибыль за месяц', 'Monthly net income impact'))}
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
        : note(say('Настройки не менялись.', 'Settings unchanged.'))
    }
    ${note(say('По очереди отменяем каждое решение в тех же рыночных условиях. Эффекты пересекаются. Инвестиции могут окупиться позже.', 'We remove one decision at a time under the same market conditions. Effects can overlap. Investments may pay off later.'))}</section>`;
  return '';
}

export function directors(s, r) {
  const m = r.month;
  if (s.done) {
    const gap = r.market.version > r.generation
      ? say(`К концу партии у тебя V${r.generation+1}, у конкурентов уже V${r.market.version+1}.`,
          `You finished on V${r.generation+1}. Competitors reached V${r.market.version+1}.`)
      : say(`В конце партии ты работал на последней версии моделей V${r.generation+1}.`,
          `You finished on the latest models, V${r.generation+1}.`);
    return `<section class="panel board">${title(t('board'))}${note(gap)}
      ${lineItem('M'+m+' · EBIT',signed(r.ebit))}${lineItem('M'+m+' · FCF',signed(r.fcf))}
      ${lineItem('M'+m+' · ROIC',r.book+r.ar>0?rateText(r.roic):say('Нет базы','No capital base'))}
      ${note(say('ROIC показывает годовую доходность при прибыли последнего месяца. Вложенный капитал включает парк GPU и долги клиентов. Ориентир для сравнения — 16% годовых.',
        'ROIC annualizes the last month’s operating profit after tax. Invested capital includes GPUs and receivables. The annual cost of capital is 16%.'))}</section>`;
  }
  const expiring = totalOf(s.leases, (x) => (x.end === m ? x.units : 0));
  const items = [];
  if (r.cash < 300000)
    items.push(
      say(
        'Деньги заканчиваются. Проверь кредитный лимит и сроки оплаты.',
        'Cash is running low. Check the credit line and payment terms.',
      ),
    );
  if (expiring)
    items.push(
      say(`В конце месяца истекает аренда ${expiring} GPU.`, `The lease on ${expiring} GPUs expires at month end.`),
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
      say('Компенсации за нарушение SLA составили ', 'SLA credits totaled ') +
        usd(r.credits) +
        say('. Проверь запас мощности.', '. Check headroom.'),
    );
  if (r.market.version > r.generation)
    items.push(
      say(
        'Вышло новое поколение моделей. Проверь стоимость обновления.',
        'A new model generation is available. Check the migration cost.',
      ),
    );
  if (r.market.releases.includes(m + 1) || r.market.releases.includes(m + 2))
    items.push(
      say(
        'Скоро выйдут новые GPU. Сравни покупку с арендой.',
        'New GPUs are due soon. Compare buying with leasing.',
      ),
    );
  if (r.loss > 5000)
    items.push(
      say(
        'В пик не хватает GPU. Проверь маржу заказов, которые ждут в очереди.',
        'GPUs are scarce at peak times. Check the margins on queued work.',
      ),
    );
  if (!items.length)
    items.push(
      say(
        'Перед расширением сравни маржинальную прибыль на GPU·ч по сегментам.',
        'Compare contribution per GPU-hour by segment before expanding.',
      ),
    );
  const target =
    m <= 12
      ? say('Цель на первый год · EBIT > 0', 'Year 1 target · EBIT > 0')
      : m <= 24
        ? say('Цель на второй год · FCF > 0', 'Year 2 target · FCF > 0')
        : say('Цель на третий год · ROIC > 16%', 'Year 3 target · ROIC > 16%');
  return `<section class="panel board">${title(t('board'))}${note(target)}${lineItem('M' + m + ' · ' + (m <= 12 ? 'EBIT' : m <= 24 ? 'FCF' : 'ROIC'), m <= 12 ? signed(r.ebit) : m <= 24 ? signed(r.fcf) : r.book+r.ar>0?rateText(r.roic):say('Нет базы','No capital base'))}
    ${items.slice(0, 2).map(note).join('')}
    <div class="links"><button data-jump="infra">${t('infra')} ↗</button><button data-jump="units">${t('units')} ↗</button><button data-jump="market">${t('market')} ↗</button></div></section>`;
}

export function forwardPanel(next, base) {
  const period = 'M' + next.rows[0].month + '–' + next.rows[next.rows.length - 1].month;
  return `<section class="panel">${title(say('План без новых решений', 'No further changes') + ' · ' + period)}
    ${lineItem(say('Минимальный остаток', 'Minimum cash balance'), usd(next.minCash))}
    ${lineItem(say('Свободный денежный поток (FCF)', 'Total free cash flow (FCF)'), signed(next.fcf))}
    ${
      next.stop || base.stop
        ? note(
            say(
              'Один из планов ведёт к вынужденной продаже. Прибыль за разные периоды несопоставима.',
              'One plan forces a sale. The profit totals cover different periods and cannot be compared.',
            ),
          )
        : lineItem(
            say('Изменение прибыли к прежнему плану', 'Net income vs previous plan'),
            signed(next.profit - base.profit),
          )
    }
    <details><summary>${say('Прогноз по месяцам', 'Monthly projections')}</summary>
    ${next.rows.map((r) => lineItem('M' + r.month + ' · ' + (r.owned + r.rented) + ' GPU', rateText(r.utilization, 0) + ' · ' + usd(r.profit))).join('')}
    ${note(say('Парк, загрузка и чистая прибыль при базовом спросе. Учтены поставки, окончание аренды и запуск проектов.', 'Fleet size, utilization and net income under base demand, including deliveries, expiring leases and project launches.'))}</details></section>`;
}
