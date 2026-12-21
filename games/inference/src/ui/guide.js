// The short view is a lens on the real plan, including changes made in the
// detailed view. The only place that commits a month is advance() in app.js.
import { t } from '../../../../shared/i18n.js';
import { num, pct } from '../../../../shared/format.js';
import { START, OPTIONS, PROJECTS, ratio, totalOf } from '../model/config.js';
import { step, projectAvailable } from '../model/engine.js';
import { contractOffer } from '../model/market.js';
import { differences, budget, factors } from '../model/analysis.js';
import { say, valueName } from './render.js';

import { hallScene, twinHall, loadSwitch, roomDetails } from './center.js';
const whole = (x) => (Math.round(x) < 0 ? '−' : '') + '$' + num(Math.abs(Math.round(x)));
const deltaText = (x) => (Math.round(x) > 0 ? '+' : '') + whole(x);
const tone = (n) => (Math.round(n) > 0 ? 'up' : Math.round(n) < 0 ? 'down' : 'neutral');
const amountDelta = (x) => `<b class="${tone(x)}">${deltaText(x)}</b>`;
const taskCount = (x) => num(x, 1) + say(' млн', 'M');
const projects = Object.keys(PROJECTS);

export const topicGroups = {
  night: 'tariffs',
  burst: 'infra',
  billing: 'tariffs',
  project: 'lab',
  deal: 'deals',
  rent: 'infra',
  sales: 'product',
  service: 'product',
  buy: 'infra',
  loan: 'infra',
  portfolio: 'product',
  batchDeal: 'tariffs',
  input: 'tariffs',
  output: 'tariffs',
};

function possible(s, r, k) {
  if (k === 'deal') return !s.deal || s.deal.end < r.month;
  if (k === 'project') return projects.some((name) => projectAvailable(s, name, r.market));
  return Object.prototype.hasOwnProperty.call(topicGroups, k);
}

// Pick one intelligible question. Never change a policy or sign on the player's behalf.
export function topicFor(s, r, chosen) {
  if (chosen && possible(s, r, chosen)) return chosen;
  if (!s.month) return 'night';
  const recent = s.history[s.month - 1];
  if (r.cash < 150000 && s.debt < 2400000) return 'loan';
  if (s.leases.some((x) => x.end === s.month)) return 'rent';
  if (s.month === 1) return 'burst';
  if (s.month === 2) return 'billing';
  if (s.month === 3 && possible(s, r, 'project')) return 'project';
  if (s.month === 4 && possible(s, r, 'deal')) return 'deal';
  if (r.market.models.includes(r.month) && possible(s, r, 'project') && s.month < 33) return 'project';
  if (r.market.releases.includes(r.month) && s.month < 33) return 'buy';
  if (recent.loss > recent.revenue * 0.11 && s.month % 2 === 0) return 'burst';
  if (recent.credits > recent.revenue * 0.04 && s.month % 2 === 1) return 'service';
  const cycle = [
    'billing',
    'sales',
    'portfolio',
    'project',
    'deal',
    'service',
    'buy',
    'night',
    'input',
    'burst',
    'output',
    'batchDeal',
    'rent',
  ];
  const k = cycle[(s.month - 5) % cycle.length];
  if (s.month >= 33 && (k === 'project' || k === 'buy')) return 'night';
  return possible(s, r, k) ? k : 'output';
}

function question(k, s, r) {
  const end = totalOf(s.leases, (x) => (x.end === s.month ? x.units : 0));
  const price = whole(r.market.unit);
  const prices = [
    say('Сколько брать за текст клиента?', 'What should customers pay for the prompt?'),
    say('Сколько брать за ответ?', 'What should customers pay for the answer?'),
  ];
  const words = {
    night: [t('welcomeTension'), t('welcomeHint')],
    burst: [
      say('Сколько карт держать в запасе?', 'How many extra GPUs should you have on call?'),
      say(
        'На пике можно подключить карты из облака. Вы платите за резерв, даже если он не понадобится.',
        'Rent extra GPUs by the hour for busy periods. You pay a standby fee even if you never use them.',
      ),
    ],
    billing: [
      say('Кто заплатит за ошибку ИИ?', 'Who pays when the AI gets it wrong?'),
      say(
        'Если ответ не подошёл, сервис пробует ещё раз. Брать деньги за обе попытки или только за решённую задачу?',
        'When an answer fails, the service tries again. Bill for both attempts, or charge for success and absorb the cost of retries.',
      ),
    ],
    project: [
      say('Во что вложиться сейчас?', 'Which improvement is worth funding?'),
      say(
        'Команда может начать один проект. Счёт придёт сегодня, а эффект появится через два или три месяца.',
        'The team can start one project. Pay now and see the effect two or three months later.',
      ),
    ],
    deal: [
      say('Брать крупный заказ на полгода?', 'Take a six-month contract?'),
      say(
        'Компания готова покупать ответы по фиксированной цене. Её задачи пойдут первыми, а деньги придут через два месяца. За пропущенный заказ придётся доплатить.',
        'A company wants a fixed price and priority service. It pays two months later. You owe a credit on every missed job.',
      ),
    ],
    rent: [
      say('Сколько карт арендовать на год?', 'How many GPUs should you lease for a year?'),
      (end ? say(`Закончилась аренда ${end} карт. `, `The lease on ${end} GPUs has ended. `) : '') +
        say(
          'Новые карты доступны сразу. Ставка фиксируется на 12 месяцев, платить придётся и за простой.',
          'New GPUs arrive immediately. You pay for 12 months at the same rate, including idle hours.',
        ),
    ],
    sales: [
      say('Каких клиентов привлечь?', 'Which customers should you attract?'),
      say(
        'Разработчики чувствительны к цене. Крупные клиенты приносят больше за задачу, но платят с задержкой.',
        'Developers are sensitive to prices. Larger customers pay more per task but take longer to settle.',
      ),
    ],
    service: [
      say('Сколько места оставить для срочных задач?', 'How much capacity should you hold back?'),
      say(
        'Чем плотнее загрузка, тем дольше очередь. За медленные ответы часть денег возвращаем клиентам.',
        'Busy servers create longer queues. Slow answers trigger refunds.',
      ),
    ],
    buy: [
      say('Покупать новые видеокарты?', 'Buy new GPUs?'),
      say(
        `Одна карта стоит ${price}. Заплатите сегодня, поставка через два месяца. Новое поколение может обесценить покупку.`,
        `One GPU costs ${price}. Pay today for delivery in two months. A newer generation can hurt resale value.`,
      ),
    ],
    loan: [
      say('Хватит ли денег до следующего платежа?', 'Will you have enough cash to pay the bills?'),
      say(
        'Клиенты могут заплатить позже, чем нужно платить поставщикам. Кредит стоит 1% в месяц. Отрицательный остаток в конце месяца вынудит продать компанию.',
        'Customers may pay after your own bills come due. Borrowing costs 1% per month. Negative closing cash forces a sale.',
      ),
    ],
    portfolio: [
      say('Какой модели доверить задачи?', 'Which model should handle the work?'),
      say(
        'Lite дешевле, Pro реже ошибается. Можно дать Pro только сложных клиентов или поручить ей исправлять ошибки Lite.',
        'Lite costs less. Pro makes fewer mistakes. Use Pro for complex customers or to retry failed Lite requests.',
      ),
    ],
    batchDeal: [
      say('Поощрять тех, кто может подождать?', 'Reward customers who can wait?'),
      say(
        'Скидка за отложенную обработку привлечёт больше заданий. Выполнять их будем, когда разобрались со срочными.',
        'A batch discount attracts extra work that runs after urgent jobs.',
      ),
    ],
  };
  if (k === 'input' || k === 'output')
    return [
      prices[k === 'input' ? 0 : 1],
      say(
        'Плату считаем по кусочкам текста — токенам. 100% означает стартовый тариф. Подняв цену, можно потерять часть клиентов.',
        'We bill in pieces of text called tokens. 100% is the opening rate. Raise the price and some customers may leave.',
      ),
    ];
  return words[k];
}

function labelFor(key, v) {
  const groups = {
    night: [say('Без скидки', 'Full price'), '15%', '30%', '45%'],
    billing: [say('За попытки', 'Per attempt'), say('За результат', 'Per success')],
    sales: [
      say('Без отдела продаж', 'Self-service'),
      say('Разработчики и чаты', 'Developers & chat'),
      say('Бизнес и агенты', 'Business & agents'),
    ],
    service: ['0%', '5.5%', '16%'],
    deal: [
      say('Отказаться', 'Decline'),
      say('Малый объём', 'Small order'),
      say('Большой объём', 'Large order'),
    ],
    portfolio: ['Lite', say('Lite, затем Pro', 'Lite then Pro'), 'Pro', say('По клиенту', 'By customer')],
    project: [
      say('Отложить', 'Wait'),
      say('Запоминать повторяющийся текст', 'Reuse repeated text'),
      say('Объединять запросы', 'Group requests'),
      say('Сжать модели', 'Compress models'),
      say('Ускорить ответы', 'Speed up answers'),
      say('Обновить модели', 'Upgrade models'),
    ],
  };
  if (groups[key]) return groups[key][OPTIONS[key].indexOf(v)];
  if (key === 'loan') return v ? deltaText(v) : say('Без изменений', 'No change');
  if (['buy', 'rent', 'burst'].includes(key)) return v ? '+' + v : say('Не брать', 'None');
  return valueName(key, v);
}

function choices(s, r, key) {
  const options = OPTIONS[key].filter((v) => {
    if (key === 'project' && v) return projectAvailable(s, projects[v - 1], r.market);
    if (key === 'loan') return !v || (v < 0 ? s.debt > 0 : s.debt < 2400000);
    return true;
  });
  const selected = r.d[key];
  if (options.length > 5 || key === 'project' || key === 'loan') {
    return `<select id="guide-choice" data-select="${key}" aria-label="${t(key)}">${options
      .map((v) => `<option value="${v}" ${v === selected ? 'selected' : ''}>${labelFor(key, v)}</option>`)
      .join('')}</select>`;
  }
  return `<div class="answers" data-policy="${key}" role="group" aria-label="${t(key)}">${options
    .map(
      (v) =>
        `<button type="button" aria-pressed="${v === selected}" data-policy-value="${v}">${labelFor(key, v)}</button>`,
    )
    .join('')}</div>`;
}

function condition(key, s, r) {
  const m = r.market,
    v = r.d[key];
  if (key === 'burst')
    return say(
      `Резерв стоит ${whole(r.standby)} в месяц. Прогноз за работу карт ещё ${whole(r.cloud * m.spot)}.`,
      `Standby costs ${whole(r.standby)} per month. Forecast usage adds ${whole(r.cloud * m.spot)}.`,
    );
  if (key === 'billing')
    return (
      say(
        `Ожидаем ${taskCount(r.retries)} повторных запросов. `,
        `Expect ${taskCount(r.retries)} retries. `,
      ) +
      (v
        ? say(
            'Цена успеха на 32% выше цены первой попытки.',
            'A success costs 32% more than the first attempt.',
          )
        : say('Клиент платит за весь обработанный текст.', 'Customers pay for all text processed.'))
    );
  if (key === 'deal') {
    const x = contractOffer(m, v || 2);
    return (
      (v ? '' : say('Большой заказ · ', 'Large order · ')) +
      say(
        `${taskCount(x.tasks)} задач за ${whole(x.fee)} в месяц при полном исполнении.`,
        `${taskCount(x.tasks)} tasks for ${whole(x.fee)} per month if fully served.`,
      )
    );
  }
  if (key === 'project' && v) {
    const [cost, time, fee] = PROJECTS[projects[v - 1]];
    const limit = [
      say('Меньше вычислений, но и счёт клиента ниже.', 'Less work, lower customer bills.'),
      say('Выше производительность, дольше ожидание.', 'More throughput, longer waits.'),
      say('Карты справляются быстрее, точность падает.', 'Faster processing, more mistakes.'),
      say('Выгоднее для предсказуемого текста.', 'Helps most with predictable text.'),
      say('Меньше ошибок, короче ответы.', 'Fewer errors and shorter responses.'),
    ][v - 1];
    return (
      limit +
      ' ' +
      say(
        `${whole(cost)} сейчас, через ${time} мес. ещё ${whole(fee)} ежемесячно.`,
        `${whole(cost)} now, then ${whole(fee)} monthly starting in ${time} months.`,
      )
    );
  }
  if (key === 'rent') return say('Новая аренда в месяц · ', 'New monthly rent · ') + whole(v * m.rent * 720);
  if (key === 'buy') return say('Сразу спишется ', 'Paid now ') + whole(r.capex);
  if (key === 'loan')
    return (
      say('Изменение долга · ', 'Debt change · ') +
      deltaText(r.loan) +
      say(' · проценты ', ' · interest ') +
      whole(r.interest)
    );
  if (key === 'portfolio')
    return (
      say('Успешно решено ', 'Solved ') +
      pct(ratio(r.success, r.tasks), 1) +
      say(' задач, включая повторные попытки.', ' of tasks, including retries.')
    );
  if (key === 'sales' || key === 'service')
    return (
      say('Цена решения в месяц · ', 'Monthly cost · ') + whole(key === 'sales' ? r.commercial : r.support)
    );
  return '';
}

function nightResult(r, alt) {
  const profit = whole(alt.profit);
  const delta = r.profit - alt.profit;
  const amount = whole(Math.abs(delta));
  const less = Math.round(delta) < 0;
  const outcome =
    Math.round(delta) === 0
      ? say('прибыль не изменилась бы', 'profit would be unchanged')
      : say(`на ${amount} ${less ? 'больше' : 'меньше'}`, `${amount} ${less ? 'more' : 'less'}`);
  return (
    (r.d.night
      ? say(`Вы дали скидку ${r.d.night}%. Без неё`, `You gave a ${r.d.night}% discount. At full price,`)
      : say('Вы сохранили полную цену. Со скидкой 30%', 'You kept the full price. With 30% off,')) +
    say(` прибыль составила бы ${profit} (${outcome}).`, ` profit would have been ${profit} (${outcome}).`)
  );
}

function nightBreakdown(r) {
  return say(
    `При скидке ${r.d.night}% на ночь перешло ${taskCount(r.moved)} задач и появилось ${taskCount(r.added)} новых. На прежние заказы пришлось ${whole(r.cannibalized)} скидок.`,
    `At ${r.d.night}% off, ${taskCount(r.moved)} tasks moved into the night and ${taskCount(r.added)} new ones arrived. Discounts on existing orders cost ${whole(r.cannibalized)}.`,
  );
}

export function receipt(s, prior) {
  const r = s.history[s.month - 1];
  const changes = differences(prior, r);
  const night =
    (!prior.month && !changes.length) ||
    (changes.length === 1 && changes[0].key === 'night' && !prior.policy.night);
  let impact = '',
    detail = '';
  if (night) {
    const alt = step(prior, { ...r.d, night: r.d.night ? 0 : 30 }).report;
    impact = nightResult(r, alt);
    detail = nightBreakdown(r.d.night ? r : alt);
  } else if (changes.length) {
    const prev = step(prior, {}).report;
    const move = changes.map(({ key, after }) => t(key) + ' · ' + labelFor(key, after)).join(', ');
    impact = `${move}. ${say('Влияние на прибыль за месяц', 'Impact on monthly profit')} ${amountDelta(r.profit - prev.profit)}.`;
    detail = say(
      `Без этих изменений прибыль составила бы ${whole(prev.profit)}, на счёте осталось бы ${whole(prev.cash)}.`,
      `With no changes, profit would have been ${whole(prev.profit)}, leaving ${whole(prev.cash)} in cash.`,
    );
  } else {
    const prev = prior.history[prior.month - 1];
    const causes = factors(prev, r).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
    impact =
      say(
        'Вы оставили план в силе. Изменение прибыли за месяц ',
        'You kept the plan. Profit change this month ',
      ) +
      amountDelta(r.profit - prev.profit) +
      '.';
    detail =
      say('Больше всего на прибыль повлияли ', 'The biggest drivers of profit were ') +
      causes
        .slice(0, 2)
        .map((x) => t(x.key) + ' ' + amountDelta(x.delta))
        .join(', ') +
      '.';
  }
  return `<section class="receipt" aria-label="${t('actual')}"><div class="between">
    <b>${t('month')} ${s.month} · ${t('actual')}</b>
    <strong class="${tone(r.profit)}">${t('profit')} ${whole(r.profit)}</strong></div>
    <p>${impact}</p><details><summary>${say('Откуда эти цифры?', 'How did that happen?')}</summary>
    <p>${detail} ${changes.length || night ? say('Оба варианта рассчитаны при одинаковых условиях рынка.', 'Both plans faced the same market conditions.') : ''}</p>
    <button class="quiet" data-action="inspect">${say('Разобрать месяц подробнее', 'See the monthly breakdown')} →</button></details>
    </section>`;
}

function outlook(s, r, key) {
  const initial = s.policy[key] ?? 0;
  const value = r.d[key];
  const changed = initial !== value;
  const base = key === 'night' ? 0 : initial;
  const alt = base === value ? r : step(s, { ...r.d, [key]: base }, true).report;
  const diff = r.profit - alt.profit;

  let hint = '';
  if (key === 'night') {
    hint =
      value === 0
        ? say('Нажмите на серверы, чтобы добавить мощности.', 'Tap the servers to add capacity.')
        : say(
            `Перенос на ночь · ${taskCount(r.moved)} задач. Влияние скидки на прибыль `,
            `${taskCount(r.moved)} tasks shifted. Profit change `,
          ) + amountDelta(diff);
  } else if (changed) {
    hint = say('Влияние на прибыль за месяц ', 'Monthly profit impact ') + amountDelta(diff);
    if (['project', 'buy', 'deal', 'rent', 'loan'].includes(key)) {
      const a = budget(s, r.d),
        b = budget(s, alt.d);
      if (!a.stop && !b.stop && a.rows.length > 1)
        hint +=
          say(` · за ${a.rows.length} мес. `, ` · over ${a.rows.length} months `) +
          amountDelta(a.profit - b.profit);
    }
  }
  const metric = (name, value) => `<div><span>${name}</span><b>${value}</b></div>`;
  return `<section class="outlook" aria-live="polite">
    <div>${metric(say('Загрузка', 'Utilisation'), pct(r.utilization, 1))}
    ${metric(say('Прибыль за месяц', 'Monthly profit'), whole(r.profit))}
    ${s.month || r.capex || r.loan ? metric(say('На счёте', 'Closing cash'), whole(r.cash)) : ''}</div>
    ${hint ? `<p>${hint}</p>` : ''}</section>`;
}

export function brief(s, prior, r, key, stored) {
  const [title, context] = question(key, s, r);
  const first = !s.month;
  const terms = condition(key, s, r);
  const extras = differences(s, r).filter((x) => x.key !== key);
  return `${guideHead()}
    <div class="balance between"><span>${say('Деньги', 'Cash')} <b>${whole(s.cash)}</b></span>
      <span>${say('Стоимость компании', 'Company value')} <b>${whole(first ? START : s.history[s.month - 1].equityValue)}</b></span>
    </div>${first ? '' : receipt(s, prior)}
    <section class="choice" data-current="${key}">
      <div class="between"><span class="stage">${t('month')} ${r.month} / 36</span>
      ${first ? `<span>${t('welcomeTurn')}</span>` : `<button class="quiet" data-action="topics">${say('Другой вопрос', 'Change topic')} ↗</button>`}</div>
      <h2>${title}</h2><p>${context}</p>
      ${twinHall(r, 'guide')}
      ${key === 'night' ? `<div class="move-hint">${say('Тяните слева направо или выберите скидку', 'Drag from day to night or pick a discount')}</div>${loadSwitch(r)}` : choices(s, r, key)}
      ${terms ? `<p class="terms">${terms}</p>` : ''}
      ${extras.length ? `<div class="extras">${say('Также в плане', 'Also planned')} · ${extras.map((x) => t(x.key) + ' ' + labelFor(x.key, x.after)).join(', ')}</div>` : ''}
      <div class="forehead">${say('Прогноз на месяц', 'Monthly forecast')}</div>
      ${outlook(s, r, key)}
      ${
        r.cash < 0
          ? `<div class="danger">${say('Не хватает денег. При отрицательном остатке придётся продать компанию.', 'Cash is short. A negative closing balance forces a sale.')}
      <button class="quiet" data-topic="loan">${t('loan')} →</button></div>`
          : ''
      }
      <button class="btn primary" data-action="play">${first ? t('welcomeStart') : say(`Сыграть месяц ${r.month}`, `Play month ${r.month}`)} →</button>
    </section>
    <div class="guide-links">
      <button class="quiet" data-action="full">${say('Все решения и отчёты', 'All decisions and reports')} →</button>
      <span>${first ? '' : say('Другие настройки сохраняются', 'Other settings carry over')}</span>
    </div>
    ${stored ? '' : say('Сохранение недоступно. Не закрывайте вкладку.', 'Storage unavailable. Keep this tab open.')}
    </div>`;
}

export function topicMenu(s, r) {
  return Object.keys(topicGroups)
    .filter((k) => possible(s, r, k))
    .map((k) => `<button type="button" class="topic" data-topic="${k}">${question(k, s, r)[0]}</button>`)
    .join('');
}

function guideHead() {
  return `<div class="guide">
    <div class="guide-nav between">
      <div class="brand"><div class="chip" aria-hidden="true">${'<i></i>'.repeat(9)}</div><b>INFERENCE</b></div>
      <div><button class="quiet" data-action="menu">${say('Партия', 'Game')}</button>
      <button class="quiet" data-action="rules">${t('welcomeMore')}</button>
      <button class="quiet" data-action="lang">${say('EN', 'RU')}</button></div>
    </div>
`;
}
export function briefing(s, r) {
  return `${guideHead()}<section class="briefing">
    <div class="panorama" aria-hidden="true">${hallScene(r, 2, 'open-day')}${hallScene(r, 0, 'open-night')}</div>
    <div class="brief-text">
    <span class="stage">${say('Брифинг руководителя', 'Your briefing')}</span>
    <h1>${t('welcomeTitle')}</h1>
    <p>${t('welcomeRole')}</p>
    <div class="resources">
    <div><b>${whole(s.cash)}</b>${say('на счёте', 'in cash')}</div>
    <div><b>${r.owned}</b>${say('свои карты', 'owned GPUs')}</div>
    <div><b>${r.rented}</b>${say('в аренде', 'leased GPUs')}</div></div>
    <p>${t('welcomeGoal')}</p>
    <div class="mission"><b>${say('Первое решение', 'First decision')}</b>
    <p>${say('Днём заказов больше, чем ночью. Стоит ли дать скидку, чтобы занять свободные карты?', 'Nights are quieter than days. Should you offer a discount to put idle GPUs to work?')}</p></div>
    <button class="btn primary" data-action="start">${say('Открыть дата-центр', 'Open the data centre')} →</button>
    <div class="opening-note">${say('Один ход — месяц. До конца хода выбор можно менять.', 'One turn per month. Try any decision before you commit.')}</div></div></section></div>`;
}

export function roomPanel(r, i) {
  const selector = (k, caption) => `<label class="capacity-select"><span>${caption}</span>
    <select data-plant="${k}">${OPTIONS[k].map((v) => `<option value="${v}" ${v === r.d[k] ? 'selected' : ''}>${v ? '+' + v : '0'}</option>`).join('')}</select>
    </label>`;
  return `<div class="room">${roomDetails(r, i)}
    ${selector('burst', say('Запас в облаке на случай пика', 'Extra cloud GPUs at peak'))}
    ${selector('rent', say('Арендовать сейчас на год', 'Lease now for a year'))}
    ${selector('buy', say('Купить с поставкой через 2 месяца', 'Buy for delivery in two months'))}
    <p>${say('План действует весь месяц, и днём, и ночью.', 'These changes apply to the entire month, day and night.')}</p>
    <b>${t('profit')} ${whole(r.profit)} · ${t('cash')} <span class="${tone(r.cash)}">${whole(r.cash)}</span></b>
    <div class="row"><button class="btn primary" data-action="applyRoom">${say('Внести в план', 'Add to plan')}</button>
    <button class="btn" data-action="close">${say('Отмена', 'Cancel')}</button></div></div>`;
}
