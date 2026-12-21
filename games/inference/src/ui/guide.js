// The short view is a lens on the real plan, including changes made in the
// detailed view. The only place that commits a month is advance() in app.js.
import { t } from '../../../../shared/i18n.js';
import { num, pct } from '../../../../shared/format.js';
import { START, OPTIONS, PROJECTS, ratio, totalOf } from '../model/config.js';
import { step, projectAvailable } from '../model/engine.js';
import { contractOffer } from '../model/market.js';
import { differences, budget, factors } from '../model/analysis.js';
import { say, usd, valueName } from './render.js';

import { cueFor, deskView, leversRail, linkExplanation, decisionScene } from './desk.js';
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
  if (r.cash < 150000 && s.debt < 2400000) return 'loan';
  // The coach sees closed periods and announced launches only. Reconstruct
  // its suggestions from that same information after a refresh or replay.
  // This is a presentation hint. Every policy remains open for editing.
  const seen = { night: 1, burst: 2, billing: 3, project: 4, deal: 5 };
  if (s.month < 5) {
    const first = ['night', 'burst', 'billing', 'project', 'deal'][s.month];
    if (possible(s, r, first)) return first;
    return 'sales';
  }
  for (let m = 6; m <= r.month; m++) {
    const x = s.history[m - 2],
      market = (m === r.month ? r : s.history[m - 1]).market;
    const income = Math.max(50000, x.revenue),
      gap = x.loss / income,
      idle = 1 - x.utilization;
    const repricing = Math.log(x.d.input / 100 / market.index);
    const outGap = Math.log(x.d.output / 100 / market.index);
    const crowd = Math.min(2, (x.cloudCost / income) * 9 + gap * 2);
    const expired = m === 7 || (m >= 13 && s.history[m - 13].d.rent);
    const release = market.releases.includes(m),
      update = market.models.includes(m);
    const wait = Math.max(...x.windows.map((w) => w.wait));
    const wave = market.rows.some((row) => row.launch === m);
    const qualified = market.rows.some((row) => row.threshold && row.launch === m);
    const canInvest = s.history.slice(0, m - 1).filter((u) => u.d.project).length < 4 + market.version;
    const need = {
      night:
        0.68 +
        Math.abs(x.windows[2].base - x.windows[0].base) / x.capacity +
        Math.min(0.6, (x.cannibalized / income) * 3),
      burst: 0.48 + Math.min(1.7, gap * 4) + x.standby / income,
      billing: 0.65 + ratio(x.retries, x.filled) * 2,
      sales: 0.56 + 2 * idle + (wave ? 2 : 0),
      buy: m > 33 ? 0 : 0.48 + crowd + (release ? 3 : 0),
      rent: 0.5 + crowd + Math.min(0.7, gap),
      project:
        m > 33 || !canInvest
          ? 0
          : 0.55 + Math.min(0.8, crowd) + 0.35 * (market.version - x.generation) + (update ? 3 : 0),
      portfolio: (qualified ? 3 : 0) + 0.55 + Math.min(1.7, ratio(x.filled - x.success, x.filled) * 6),
      service: 0.55 + Math.min(1.8, (x.credits / income) * 25 + wait / 650),
      deal: x.deal?.end >= m || m > 34 ? 0 : 0.65 + idle * 2.7,
      batchDeal:
        0.68 +
        idle +
        Math.min(1.6, (x.segments[4].loss / income) * 6 + (x.segments[4].hours / Math.max(1, x.hours)) * 3),
      input: 0.55 + Math.abs(repricing) * 1.7 + Math.min(0.6, gap),
      output: 0.55 + Math.abs(outGap) * 1.7 + Math.min(0.6, gap),
      loan: x.debt ? 1.25 : 0,
    };
    const rank = (k) => need[k] * Math.min(2, Math.max(0, (m - (seen[k] || 0) - 2) / 7));
    const pick = expired
      ? 'rent'
      : Object.keys(need)
          .filter((k) => m !== r.month || possible(s, r, k))
          .sort((a, b) => rank(b) - rank(a))[0];
    if (m === r.month) return pick;
    seen[pick] = m;
  }
}

function question(k, s, r) {
  const end = totalOf(s.leases, (x) => (x.end === s.month ? x.units : 0));
  const price = whole(r.market.unit);
  const prices = [
    say('Сколько брать за текст клиента?', 'What should customers pay for the prompt?'),
    say('Сколько брать за ответ?', 'What should customers pay for the answer?'),
  ];
  const newWork = r.market.rows.findIndex((row) => row.screened);
  const words = {
    night: [
      t('welcomeTension'),
      r.market.hurdle > 0.24
        ? say(
            'Клиенты готовы ждать только ради большой скидки. Она коснётся и тех, кто уже заказывает ночью.',
            'It takes a deep discount to make customers wait. Regular night users get it too.',
          )
        : r.market.organic > 1.3
          ? say(
              'Ночью уже много заказов. Скидка удешевит их, но освободит карты днём.',
              'Nights are already busy. A discount cuts existing bills but frees up daytime GPUs.',
            )
          : t('welcomeHint'),
    ],
    burst: [
      say('Сколько карт держать в запасе?', 'How many extra GPUs should you have on call?'),
      say(
        'Резерв облачных карт стоит денег даже в простое. Без него часть заказов может уйти.',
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
        'Корпорация получит приоритет и заплатит через два месяца. Можно зафиксировать объём или выделить резерв.',
        'This buyer gets priority and pays in two months. Lock in the workload or hold capacity in reserve.',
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
      say('Какой запас оставить на пик?', 'How much capacity should you hold back?'),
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
      newWork >= 0
        ? say(
            `${t(r.segments[newWork].id)} требуют 90% верных ответов с первой попытки для новых задач. Сейчас ${pct(1 - r.segments[newWork].unit.retry, 1)}. Повтор не засчитывают.`,
            `New tasks in ${t(r.segments[newWork].id)} require 90% first-pass success. You deliver ${pct(1 - r.segments[newWork].unit.retry, 1)}. Retries do not count.`,
          )
        : say(
            'Lite дешевле, Pro реже ошибается. Можно дать Pro только сложных клиентов или поручить ей исправлять ошибки Lite.',
            'Lite costs less. Pro makes fewer mistakes. Use Pro for complex customers or to retry failed Lite requests.',
          ),
    ],
    batchDeal: [
      say('Поощрять тех, кто может подождать?', 'Reward customers who can wait?'),
      say(
        'Задания со скидкой можно переносить в свободные часы. Уложиться нужно в сутки.',
        'Discounted jobs can wait for spare capacity. They must finish within 24 hours.',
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
      say('Резерв S', 'Reserved S'),
      say('Резерв XL', 'Reserved XL'),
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
  if (options.length > 5 || ['project', 'loan', 'deal'].includes(key)) {
    return `<select id="guide-choice" data-select="${key}" class="${selected !== (s.policy[key] ?? 0) ? 'edited' : ''}" aria-label="${t(key)}">${options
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
  if (key === 'input' || key === 'output') {
    const rates = key === 'input' ? [0.3, 0.96] : [1.1, 3.5];
    return (
      say('За 1 млн токенов', 'Per 1M tokens') +
      ' · Lite ' +
      usd((rates[0] * v) / 100, 3) +
      ' · Pro ' +
      usd((rates[1] * v) / 100, 3) +
      ' · ' +
      say('рынок', 'market') +
      ' ' +
      pct(m.index, 0)
    );
  }
  if (key === 'burst')
    return say(
      `Резерв стоит ${whole(r.standby)} в месяц. Прогноз за работу карт ещё ${whole(r.cloudCost)}.`,
      `Standby costs ${whole(r.standby)} per month. Forecast usage adds ${whole(r.cloudCost)}.`,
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
    const x = contractOffer(m, v || 1);
    if (x.guaranteed)
      return say(
        `Резерв ${taskCount(x.tasks)} задач. Тариф −10%, оплата от 90%, сверх лимита +25%.`,
        `Reserve ${taskCount(x.tasks)} tasks. Rates fall 10%, with a 90% minimum and 25% overage premium.`,
      );
    return (
      (v ? '' : say('Заказ S · ', 'Small order · ')) +
      say(
        `${taskCount(x.tasks)} задач за ${whole(x.fee)} в месяц при полном объёме.`,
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
  if (key === 'rent')
    return (
      say('Новая аренда в месяц · ', 'New monthly rent · ') +
      whole(v * m.rent * 720) +
      (v ? say(` до М${r.month + 11}.`, ` through M${r.month + 11}.`) : '')
    );
  if (key === 'buy') return say('Сразу спишется ', 'Paid now ') + whole(r.capex) + '.';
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
      say('Основные причины изменения прибыли — ', 'The biggest drivers of profit were ') +
      causes
        .slice(0, 2)
        .map((x) => t(x.key).toLocaleLowerCase() + ' ' + amountDelta(x.delta))
        .join(', ') +
      '.';
  }
  return `<section class="receipt" aria-label="${t('actual')}"><div class="between">
    <b>${t('month')} ${s.month} · ${t('actual')}</b>
    <strong class="${tone(r.profit)}">${t('profit')} ${whole(r.profit)}</strong></div>
    <p>${impact}</p>

    <button class="quiet fact-link" data-fact-ledger>${say('Разобрать прибыль', 'Explain profit')} ↗</button><details><summary>${say('Откуда эти цифры?', 'How did that happen?')}</summary>
    <p>${changes.length || night ? detail : detail + ' ' + say(`Выручка ${whole(r.revenue)}, расходы ${whole(r.revenue - r.profit)}.`, `Revenue ${whole(r.revenue)}, expenses ${whole(r.revenue - r.profit)}.`)} ${changes.length || night ? say('Оба варианта рассчитаны при одинаковых условиях рынка.', 'Both plans faced the same market conditions.') : ''}</p>
    <button class="quiet" data-action="inspect">${say('Разобрать месяц подробнее', 'See the monthly breakdown')} →</button></details>
    </section>`;
}

function forecastStrip(r) {
  const metric = (name, value, target) =>
    `<button data-drill="${target}"><span>${name} ↗</span><b>${value}</b></button>`;
  return `<section class="outlook" aria-live="polite">
    <div>${metric(say('Загрузка', 'Utilisation'), pct(r.utilization, 1), 'flow')}
    ${metric(t('revenue'), usd(r.revenue), 'unit')}
    ${metric(say('Прибыль', 'Profit'), whole(r.profit), 'pnl')}
    ${metric(say('Остаток', 'Cash'), usd(r.cash), 'cash')}</div></section>`;
}

export function brief(s, prior, r, key, stored, view = {}) {
  const [title, context] = question(key, s, r);
  const first = !s.month;
  const nextGPU = r.market.releases.find((m) => m > r.month);
  const nextModel = r.market.models.find((m) => m > r.month);
  const calendar =
    nextGPU && ['buy', 'rent'].includes(key)
      ? say(` Следующее поколение GPU в М${nextGPU}.`, ` New GPUs in M${nextGPU}.`)
      : key === 'project' && nextModel
        ? say(` Новая модель в М${nextModel}.`, ` New model in M${nextModel}.`)
        : '';
  const terms = condition(key, s, r) + calendar;
  const edits = differences(s, r);
  const delta = edits.length ? r.profit - step(s, {}, true).report.profit : 0;
  const extras = edits.filter((x) => x.key !== key);
  const future = budget(s, r.d);
  const without = edits.length ? budget(s, {}) : future;
  const alt = without.rows[0];
  const singleBase =
    edits.length > 1 && edits.some((x) => x.key === key)
      ? budget(s, { ...r.d, [key]: s.policy[key] ?? 0 })
      : without;
  const scene = decisionScene(s, r, key, view, singleBase.rows[0], future, singleBase);
  const fleet = `<div class="fleet-strip">
  <button data-fleet="buy">${say('Свои', 'Owned')} <b>${r.owned}</b></button>
  <button data-fleet="rent">${say('Аренда', 'Leased')} <b>${r.rented}</b></button>
  <button data-fleet="burst">${say('Облако', 'Cloud')} <b>${num(r.cloud / 720, 1)}/${r.d.burst}</b></button>
  <button data-fleet="buy">${say('В пути', 'Ordered')} <b>${r.pendingUnits}</b></button>
  </div>`;
  const fixed = key === 'night' ? '' : terms;
  const titleLine = `<span class="stage">${t('month')} ${r.month} / 36</span>`;
  return `${guideHead()}
    <div class="workspace" data-sheet="${view.sheet || ''}">
    <div class="left-column">${leversRail(s, r, key)}</div>
    <div class="decision-column">
    <div class="balance between"><span>${say('Деньги', 'Cash')} <b>${whole(s.cash)}</b></span>
    <button data-drill="value" class="equity-button">${say('Стоимость компании', 'Company value')} ↗ <b>${whole(first ? START : s.history[s.month - 1].equityValue)}</b></button></div>
    ${first ? '' : receipt(s, prior)}
    <section class="choice" data-current="${key}">
      <div class="between">${titleLine}
      <button class="quiet" data-action="topics">${say('Другой вопрос', 'Change topic')} ↗</button></div>
      <h2>${title}</h2>${key === 'night' && first ? `<p>${context}</p>` : `<p class="why-now">◆ ${cueFor(s, r, key)}</p>`}
      ${twinHall(r, 'guide')}
      ${fleet}
      ${key === 'night' ? `<div class="move-hint">${say('Тяните слева направо или выберите скидку', 'Drag from day to night or pick a discount')}</div>${loadSwitch(r)}` : choices(s, r, key)}
      <div class="forehead between">${say('Прогноз на месяц', 'Monthly forecast')}<button class="quiet" data-drill="scenarios">${say('Сравнить варианты', 'Compare options')} ↗</button></div>
      ${forecastStrip(r)}
      <div class="feedback">${linkExplanation(s, r, alt, key, future, without)}</div>
      ${key !== 'night' ? `<p class="explanation">${context}</p>` : ''}
      ${fixed ? `<p class="terms">${fixed}</p>` : ''}
      ${scene}
      ${extras.length ? `<div class="extras">${say('Также в плане', 'Also planned')} · ${extras.map((x) => t(x.key) + ' ' + labelFor(x.key, x.after)).join(', ')}</div>` : ''}
    </section>
    <div class="turn-dock">
    <button class="quick-total" data-drill="${edits.length ? 'effect' : 'pnl'}">
      <span>${say('Прибыль', 'Profit')} <b class="${tone(r.profit)}">${usd(r.profit)}</b></span>
      ${edits.length ? `<span>Δ ${amountDelta(delta)}</span>` : ''}
      <span>${say('Остаток', 'Cash')} <b class="${r.cash < 0 ? 'down' : ''}">${usd(r.cash)}</b> ↗</span>
    </button>
    <button class="shelf" data-sheet-open="left">${say('Решения', 'Decisions')}${edits.length ? ' · ' + edits.length : ''}</button>
    <button class="shelf" data-sheet-open="right">${say('Аналитика', 'Analytics')}</button>
    <button class="btn primary ${r.cash < 0 ? 'distress' : ''}" data-action="play">${r.cash < 0 ? say('Риск продажи · ход', 'Play at risk') : say(`Сыграть месяц ${r.month}`, `Play month ${r.month}`)} →</button>
    </div>
    <div class="guide-links">
      <button class="quiet" data-action="full">${say('Все решения и отчёты', 'All decisions and reports')} →</button>
      <button class="quiet" data-hall="2">${say('Дата-центр', 'Data centre')} ↗</button>
    </div>
    ${stored ? '' : say('Сохранение недоступно. Не закрывайте вкладку.', 'Storage unavailable. Keep this tab open.')}
    </div>
    <div class="right-column">${deskView(s, prior, r, key, view)}</div>
    <button class="sheet-return" data-sheet-close>← ${say('Вернуться к плану', 'Back to plan')} · ${t('profit')} ${usd(r.profit)}</button>
    </div></div>`;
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
    <p>${say('Днём бывает очередь, а ночью карты простаивают. Стоит ли снижать цену, чтобы перенести заказы?', 'Nights are quieter than days. Should you offer a discount to put idle GPUs to work?')}</p></div>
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
