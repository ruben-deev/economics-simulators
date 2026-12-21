// The short view is a lens on the real plan, including changes made in the
// detailed view. The only place that commits a month is advance() in app.js.
import { t } from '../../../../shared/i18n.js';
import { lbEndpoint } from '../../../../shared/leaderboard.js';
import { num } from '../../../../shared/format.js';
import { START, OPTIONS, PROJECTS, ratio, totalOf, SWITCHES, switchReady } from '../model/config.js';
import { step, projectAvailable } from '../model/engine.js';
import { contractOffer } from '../model/market.js';
import { differences, budget, investmentEffect, materialChange } from '../model/analysis.js';
import { rateText, say, usd, valueName, equityPanel, marketStory } from './render.js';

import { gapExplanation, controlNames, cueFor, deskView, leversRail, linkExplanation, decisionScene } from './desk.js';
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
  caching: 'lab',
  compression: 'lab',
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
  if (SWITCHES[k]) return switchReady(s, k);
  if (k === 'deal') return !s.deal || s.deal.end < r.month;
  if (k === 'project') return projects.some((name) => projectAvailable(s, name, r.market));
  return Object.prototype.hasOwnProperty.call(topicGroups, k);
}

// Fix the agenda at month open, so a moving dial never changes the
// question under the pointer. The forecast comparisons themselves stay live.
const agendas = new WeakMap();
export function agendaFor(s) {
  if (agendas.has(s)) return agendas.get(s);
  const base = budget(s, {});
  const r = base.rows[0];
  const regular = scheduledTopic(s, r);
  let primary = regular, secondary = null, conflict = null, focus = null;
  const urgent = r.cash < 150000 || base.stop;
  // Preserve the short opening tutorial unless the business needs attention.
  const event = materialChange(s.history.at(-2),s.history.at(-1));
  if (s.month && (s.month >= 5 || urgent || (event && event.kind !== 'recovery'))) {
    const options = Object.keys(OPTIONS).filter(k => possible(s,r,k));
    const later = base.stop || base.rows.length < 2 ? null : step(s,{},true).state;
    const trials = [];
    let worth = null, earnings = null;
    for (const key of options) {
      let best = null;
      for (const value of OPTIONS[key]) {
        if (value === (s.policy[key] ?? 0)) continue;
        if (key === 'project' && !projectAvailable(s, projects[value-1],r.market)) continue;
        const test = budget(s,{[key]:value});
        if (test.stop || test.rows[0].d[key] !== value) continue;
        const probe = { key, value, profit:test.profit, equity:test.value };
        if (!best || probe.profit > best.profit) best = probe;
        if (probe.equity > (worth?.equity ?? base.value)) worth = probe;
        if (probe.profit > (earnings?.profit ?? base.profit)) earnings = probe;
      }
      if (!best) continue;
      // No profit comparison to an incomplete plan that ended in a sale.
      const gain = base.stop ? 0 : best.profit-base.profit;
      if (!base.stop && gain < 7500) continue;
      // Same end date. A postponed contract faces next month's quote.
      let delay = 0;
      if (later) {
        const deferred = budget(later,{[key]:best.value},base.rows.length-1);
        delay = deferred.stop || deferred.rows[0].d[key] !== best.value ? gain :
          Math.max(0,best.profit - r.profit - deferred.profit);
      }
      const binding = ['project','buy','deal','rent'].includes(key);
      // A time-sensitive or binding choice can only overtake a close peer.
      const priority = base.stop ? best.profit :
        gain + .08*Math.min(gain,delay) + (binding ? .04*gain : 0);
      trials.push({key,gain,delay,binding,priority});
    }
    const ranked = trials.sort((a,b)=>b.priority-a.priority);
    const loan = urgent && s.debt < 2400000 && (!base.stop || ranked.some(x=>x.key==='loan'));
    primary = loan ? 'loan' : ranked[0]?.key ?? regular;
    if (base.stop && !ranked.length && s.debt < 2400000) primary = 'loan';
    secondary = ranked.find(x=>x.key!==primary)?.key ?? null;
    if (!secondary && primary !== regular && possible(s,r,regular)) secondary = regular;
    const lead = ranked.find(x=>x.key===primary);
    if (lead && !base.stop) focus = {...lead,months:base.rows.length};
    if (!base.stop && !loan && worth &&
        worth.equity - (earnings?.equity ?? base.value) >= 100000) {
      conflict = { worth, earnings, through: base.rows.at(-1).month };
    }
  }
  const agenda = {primary,secondary,regular,conflict,focus};
  agendas.set(s, agenda);
  return agenda;
}

export function topicFor(s, r, chosen) {
  if (chosen && possible(s, r, chosen)) return chosen;
  return agendaFor(s).primary;
}

function scheduledTopic(s, r) {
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
    const live = (name) => s.projects.some((p) => p.name === name && p.start <= m);
    const launch = (name) => s.projects.some((p) => p.name === name && p.start === m);
    const need = {
      caching: live('cache')
        ? launch('cache')
          ? 4
          : 0.6 + 6 * Math.abs(market.industry.reuse - x.market.industry.reuse)
        : 0,
      compression: live('quant') ? (launch('quant') ? 4 : 0.6 + crowd + (qualified ? 2 : 0)) : 0,
      night:
        0.68 +
        Math.abs(x.windows[2].base - x.windows[0].base) / x.capacity +
        Math.min(0.6, (x.cannibalized / income) * 3),
      burst: 0.48 + Math.min(1.7, gap * 4) + x.standby / income,
      billing:
        0.65 +
        ratio(x.retries, x.filled) * 2 +
        Math.abs(Math.log2(market.industry.checks / x.market.industry.checks)) +
        6 * Math.abs(market.industry.automation - x.market.industry.automation),
      sales:
        0.56 +
        2 * idle +
        (wave ? 2 : 0) +
        3 * Math.abs(market.industry.business - x.market.industry.business),
      buy: m > 33 ? 0 : 0.48 + crowd + (release ? 3 : 0),
      rent: 0.5 + crowd + Math.min(0.7, gap),
      project:
        m > 33 || !canInvest
          ? 0
          : 0.55 + Math.min(0.8, crowd) + 0.35 * (market.version - x.generation) + (update ? 3 : 0),
      portfolio: (qualified ? 3 : 0) + 0.55 + Math.min(1.7, ratio(x.filled - x.success, x.filled) * 6),
      service:
        0.55 +
        7 * Math.abs(market.industry.urgent - x.market.industry.urgent) +
        Math.min(1.8, (x.credits / income) * 25 + wait / 650),
      deal: x.deal?.end >= m || m > 34 ? 0 : 0.65 + idle * 2.7 + Math.max(0, market.reserveRate - 1.15) * 5,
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
    say('Цена входящих токенов', 'What should you charge for input?'),
    say('Цена исходящих токенов', 'What should you charge for output?'),
  ];
  const newWork = r.market.rows.findIndex((row) => row.screened);
  const words = {
    night: [
      t('welcomeTension'),
      r.market.hurdle > 0.24
        ? say(
            'Чтобы перенести спрос, нужна большая скидка. Её получат и те, кто уже заказывает ночью.',
            'It takes a steep discount to shift demand. Existing overnight customers get the lower rate too.',
          )
        : r.market.organic > 1.3
          ? say(
              'Ночью уже много заказов. Скидка освободит GPU днём, но снизит выручку от ночных клиентов.',
              'Traffic is already high at night. Shifting more work frees up GPUs by day but cuts revenue on existing orders.',
            )
          : t('welcomeHint'),
    ],
    burst: [
      say('Сколько GPU оставить в облаке?', 'How many cloud GPUs do you need?'),
      say(
        'За готовность облака платишь даже в простое. Если лимит низкий, в пик придётся отклонять запросы.',
        'You pay a standby fee even when the GPUs sit idle. A low cap can cost you orders at peak times.',
      ),
    ],
    billing: [
      say('Кто платит за повторы?', 'Who pays for retries?'),
      say(
        'При оплате за результат ты берёшь на себя стоимость повторов и проверки. Чем длиннее запрос и больше проверок, тем выше расходы.',
        'With outcome pricing, you cover retries and verification. Longer prompts and extra checks drive up costs.',
      ),
    ],
    project: [
      say('Какой проект запустить?', 'Which project should you fund?'),
      say(
        'Можно запустить один проект. Платишь сейчас, эффект появится через два или три месяца.',
        'You can start one project. Pay upfront for benefits that begin in two or three months.',
      ),
    ],
    caching: [
      say('Включить кеш префиксов?', 'Enable prefix caching?'),
      say(
        'Кеш экономит вычисления при повторе текста, но занимает память. За повтор клиент платит меньше.',
        'A cache hit saves compute but reduces the input fee. The cache uses memory even when hits are rare.',
      ),
    ],
    compression: [
      say('Какие модели сжать?', 'Which models should you quantize?'),
      say(
        'Если сжать только Lite, Pro сохранит точность и сможет исправлять ошибки Lite.',
        'Quantizing only Lite preserves Pro’s accuracy on fallback requests.',
      ),
    ],
    deal: [
      say('Взять контракт на полгода?', 'Accept a six-month contract?'),
      say(
        'При фиксированном объёме деньги придут через два месяца. При резервировании клиент сразу платит минимум за 90% объёма, а ты держишь для него мощности.',
        'Fixed orders pay two months later. Reserved customers prepay at least 90% of the commitment. You must hold the capacity for them.',
      ),
    ],
    rent: [
      say('Арендовать GPU на год?', 'Lease GPUs for a year?'),
      (end ? say(`Закончилась аренда ${end} GPU. `, `The lease on ${end} GPUs has ended. `) : '') +
        say(
          'Арендованные GPU доступны сразу. Ставка фиксирована на год, платишь и за простой.',
          'Leased GPUs are available immediately. You pay a fixed rate for 12 months, even when they sit idle.',
        ),
    ],
    sales: [
      say('На кого направить продажи?', 'Which customers should sales target?'),
      say(
        'Разработчики чувствительны к цене. Крупные клиенты платят больше за задачу, но позже.',
        'Developers are price-sensitive. Enterprise accounts pay more per task but take longer to pay.',
      ),
    ],
    service: [
      say('Какой резерв оставить под SLA?', 'How much headroom should you keep?'),
      say(
        'Запас мощности сокращает очереди и привлекает требовательных клиентов. В пик останется меньше места для новых заказов.',
        'More headroom reduces queues and attracts latency-sensitive customers, but leaves less capacity for new orders.',
      ),
    ],
    buy: [
      say('Сколько GPU купить?', 'How many GPUs should you buy?'),
      say(
        `GPU стоит ${price}. Платишь сейчас, поставка через два месяца. Выход нового поколения может снизить цену перепродажи.`,
        `Each GPU costs ${price} upfront. Delivery takes two months. A new generation could cut resale value.`,
      ),
    ],
    loan: [
      say('Хватит ли денег до оплаты счетов?', 'Can you cover the next payment?'),
      say(
        'Клиенты могут заплатить позже, чем ты рассчитаешься с поставщиками. Кредит стоит 1% в месяц. Минус на счёте в конце месяца приведёт к продаже компании.',
        'Customer payments can lag supplier bills. Borrowing costs 1% a month. Negative cash at month-end forces a sale.',
      ),
    ],
    portfolio: [
      say('Как распределить запросы?', 'How should you route requests?'),
      newWork >= 0
        ? say(
            `${t(r.segments[newWork].id)}. Доступно ${rateText(r.segments[newWork].coverage,1)} нового спроса. Клиенты оценивают точность первой попытки. Повтор может решить задачу, но на допуск не влияет.`,
            `${t(r.segments[newWork].id)}. Your routing qualifies for ${rateText(r.segments[newWork].coverage,1)} of new demand. Buyers screen for first-pass accuracy. Retries help solve tasks but do not count toward that threshold.`,
          )
        : say(
            'Lite дешевле, Pro реже ошибается. Можно направлять в Pro сложные запросы или только повторы после ошибки Lite.',
            'Lite costs less. Pro makes fewer mistakes. Route demanding accounts to Pro or use it as a fallback when Lite fails.',
          ),
    ],
    batchDeal: [
      say('Скидка за пакетную обработку', 'What batch discount can you afford?'),
      say(
        'Пакетные задачи можно перенести на свободные часы. Срок выполнения — сутки.',
        'Batch jobs can run when capacity is free. The deadline is 24 hours.',
      ),
    ],
  };
  if (k === 'input' || k === 'output')
    return [
      prices[k === 'input' ? 0 : 1],
      say(
        '100% — тариф на старте. Сравни цену за миллион токенов с текущей ценой рынка.',
        '100% is your launch rate. Compare your price per million tokens with the current market rate.',
      ),
    ];
  return words[k];
}

function labelFor(key, v) {
  const groups = {
    night: [say('Без скидки', 'Full price'), '15%', '30%', '45%'],
    billing: [say('Токены', 'Tokens'), say('За результат', 'Per outcome')],
    sales: [
      valueName('sales', 0),
      say('Разработчики и чаты', 'Developers & chat'),
      say('Компании и агенты', 'Enterprise & agents'),
    ],
    caching: [say('Без кеша', 'Bypass'), say('С кешем', 'Use cache')],
    compression: [say('Без сжатия', 'Off'), say('Обе модели', 'Both'), say('Только Lite', 'Lite only')],
    service: OPTIONS.service.map(v => valueName('service', v)),
    deal: [
      say('Отказаться', 'Decline'),
      say('Малый объём', 'Small order'),
      say('Большой объём', 'Large order'),
      say('Резерв S', 'Reserved S'),
      say('Резерв XL', 'Reserved XL'),
    ],
    portfolio: ['Lite', say('Lite, затем Pro', 'Lite then Pro'), 'Pro', say('По сегменту', 'By segment')],
    project: [
      say('Отложить', 'Wait'),
      say('Кеш префиксов', 'Prefix caching'),
      t('batch'),
      say('Квантизация', 'Quantization'),
      say('Спекулятивная генерация', 'Speculative decoding'),
      say('Обновить модели', 'Upgrade models'),
    ],
  };
  if (groups[key]) return groups[key][OPTIONS[key].indexOf(v)];
  if (key === 'loan') return v ? deltaText(v) : say('Без изменений', 'No change');
  if (key === 'burst') return v + ' GPU';
  if (['buy', 'rent'].includes(key)) return v ? '+' + v : say('Не брать', 'None');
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
    const select = `<select id="guide-choice" data-select="${key}" class="${selected !== (s.policy[key] ?? 0) ? 'edited' : ''}" aria-label="${t(key)}">${options
      .map((v) => `<option value="${v}" ${v === selected ? 'selected' : ''}>${labelFor(key, v)}</option>`)
      .join('')}</select>`;
    if (!['input', 'output', 'buy', 'rent'].includes(key)) return select;
    const index = options.indexOf(selected);
    const nudge = (dir, label, icon) => {
      const value = options[index + dir];
      const hint = value == null ? label : label + ' · ' + labelFor(key, value);
      return `<button type="button" class="adjust" data-adjust="${dir}" aria-label="${hint}"
        ${value == null ? 'disabled' : `data-policy-value="${value}"`}>${icon}</button>`;
    };
    return `<div class="quick-steps" data-policy="${key}">
       ${nudge(-1, say('Уменьшить', 'Decrease'), '−')}${select}${nudge(1, say('Увеличить', 'Increase'), '+')}
      </div>`;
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
      rateText(m.index, 0)
    );
  }
  if (key === 'burst') {
    const bill = [
      [say('Готовность', 'Standby'), r.standby],
      [say('Вычисления', 'Compute'), r.cloudWorkCost],
      [say('Защита от очередей', 'Queue buffer'), r.cloudBufferCost],
      ...(r.cloudHeldCost ? [[say('Резерв по контракту', 'Unused contract capacity'), r.cloudHeldCost]] : []),
    ];
    return `<span class="cloud-breakdown">${bill.map(([k,v]) => `<span>${k} <b>${whole(v)}</b></span>`).join('')}
      <strong>${say('Всего за облако', 'Total cloud bill')} ${whole(r.standby + r.cloudCost)}</strong></span>`;
  }
  if (key === 'billing')
    return (
      say(
        `Проверок на задачу — ${r.market.industry.checks}. Повторных попыток — ${taskCount(r.retries)}. `,
        `${r.market.industry.checks} checks per task. Expected retries: ${taskCount(r.retries)}. `,
      ) +
      (v
        ? say(
            'За решённую задачу клиент платит 132% цены первой попытки. Для Lite → Pro добавляется ожидаемая стоимость вызова Pro. Без проверки сохраняется оплата за токены.',
            'A verified success costs 132% of the first attempt plus the expected cost of Pro on the fallback route. Unverified tasks are billed per token.',
          )
        : say('Клиент платит за все обработанные токены.', 'Customers pay for all processed tokens.'))
    );
  if (SWITCHES[key]) {
    const cost = whole(PROJECTS[SWITCHES[key]][2]);
    return say(
      `Режим можно менять ежемесячно. Сопровождение стоит ${cost} в месяц в обоих режимах.`,
      `Switch each month. Maintenance costs ${cost} a month either way.`,
    );
  }
  if (key === 'deal') {
    const x = contractOffer(m, v || 1);
    if (x.guaranteed)
      return say(
        `Резерв — ${taskCount(x.tasks)} задач по ставке ${rateText(x.rate, 0)} от фиксированной. Сверх лимита ставка выше на 25%. Доплата через два месяца.`,
        `Reserve ${taskCount(x.tasks)} tasks at ${rateText(x.rate, 0)} of the fixed rate. Overage costs 25% more. The balance is due in two months.`,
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
      r.d.billing
        ? say(
            'Цена за результат не меняется. Скидка на вход действует только при оплате за токены.',
            'Outcome fees stay flat. Only metered input gets the discount.',
          )
        : say(
            'Повторный вход дешевле на 85%. При редких повторах кеш может не окупиться.',
            '85% off repeated input. A low hit rate may not pay for the cache.',
          ),
      say('Выше пропускная способность, дольше ожидание.', 'Higher throughput, longer waits.'),
      say('GPU обрабатывают больше запросов, но модели чаще ошибаются.', 'Higher throughput at the cost of accuracy.'),
      say('Выгоднее для предсказуемого текста.', 'Helps most with predictable text.'),
      say('Меньше ошибок, короче ответы.', 'Fewer errors and shorter responses.'),
    ][v - 1];
    return (
      limit +
      ' ' +
      say(
        `Сейчас ${whole(cost)}. Через ${time} мес. начнутся расходы на сопровождение — ${whole(fee)} в месяц.`,
        `${whole(cost)} upfront. Maintenance starts in ${time} months at ${whole(fee)} per month.`,
      )
    );
  }
  if (key === 'rent')
    return (
      say('Новая аренда в месяц · ', 'Monthly cost of new leases · ') +
      whole(v * m.rent * 720) +
      (v ? say(` до М${r.month + 11}.`, ` through M${r.month + 11}.`) : '')
    );
  if (key === 'buy') return say('К оплате сейчас ', 'Due now ') + whole(r.capex) + '.';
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
      rateText(ratio(r.success, r.tasks), 1) +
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
      ? say(`Скидка — ${r.d.night}%. Без неё`, `You offered ${r.d.night}% off. At full price,`)
      : say('Цена осталась прежней. Со скидкой 30%', 'At a 30% discount,')) +
    say(` прибыль составила бы ${profit} (${outcome}).`, ` profit would have been ${profit} (${outcome}).`)
  );
}

function nightBreakdown(r) {
  return say(
    `Ночная скидка ${r.d.night}% перенесла на ночь ${taskCount(r.moved)} задач и привлекла ещё ${taskCount(r.added)}. На прежних заказах ты уступил клиентам ${whole(r.cannibalized)}.`,
    `At ${r.d.night}% off, ${taskCount(r.moved)} tasks shifted to nighttime and ${taskCount(r.added)} new tasks came in. The discount on existing demand cost ${whole(r.cannibalized)}.`,
  );
}

export function receipt(s, prior, marketOffset = null) {
  const r = s.history[s.month - 1];
  const { lead, why, detail, edits, keptNight, base, headline, company, reason, effect, surprise, planNote, relief } = gapExplanation(prior,r);
  const singleNight = keptNight || edits.length === 1 && edits[0].key === 'night' && !prior.policy.night;
  const context = singleNight ? nightResult(r,base) + ' ' + nightBreakdown(keptNight ? base : r)
    : base ? say(`Без изменений плана прибыль составила бы ${whole(base.profit)}, остаток денег — ${whole(base.cash)}.`,
      `With the previous plan, net income would have been ${whole(base.profit)} and closing cash ${whole(base.cash)}.`)
    : say('Изменение прибыли за месяц ', 'Change in net income from last month ') +
        amountDelta(r.profit - prior.history.at(-1).profit) + '.';
  const launch = s.history.slice(Math.max(0, s.month - 4)).flatMap((x) => {
    const keys = [];
    if (x.d.project && x.month + PROJECTS[projects[x.d.project - 1]][1] === s.month) keys.push('project');
    if (x.d.buy && x.month + 2 === s.month) keys.push('buy');
    return keys.map((k) => investmentEffect(s, x.month, k));
  });
  const launched = launch
    .map((x) => {
      const last = x.points.at(-1);
      const label = x.key === 'buy' ? 'GPU' : t(x.name);
      const info = x.sold
        ? say('Без вложения — продажа', 'Forced sale without investment')
        : say('Δ прибыли ', 'Δ profit ') + amountDelta(last.monthly);
      return `<button class="quiet launch-link" data-drill="investments" data-investment="${x.key}${x.month}">✓ ${label} · ${info} ↗</button>`;
    })
    .join('');
  const market = !headline && marketOffset != null ? marketStory(s,s.month,marketOffset) : '';
  const trend = prior.history.at(-1);
  const change = !headline && trend && effect ? `<p>${say('Изменение прибыли к прошлому месяцу','Change in net income vs last month')} ${amountDelta(r.profit-trend.profit)}</p>` : '';
  const main = headline
    ? `<p class="receipt-impact">${headline.lead}</p><p class="gap-reason">${headline.why}</p>`
    : company + `<p class="gap-reason${!surprise && effect ? ' secondary-reason' : ''}">${reason}${surprise ? ' '+planNote : ''}</p>` +
      (effect ? `<p class="receipt-impact">${lead}</p>` : '');
  return `${market}<section class="receipt" data-event="${headline?.kind || (surprise?'miss':'forecast')}" aria-label="${t('actual')}">
    ${main}${relief ? `<p class="gap-reason relief">${relief}</p>` : ''}${launched}
    <button class="quiet fact-link" data-fact-ledger>${say('Разобрать прибыль', 'Profit drivers')} ↗</button><details><summary>${headline ? say('Прогноз и факт','Forecast vs actual') : say('Подробнее', 'Details')}${market ? `<span class="market-hint"> · ${t('market')}</span>` : ''}</summary>
    ${headline ? company + `<p>${reason}</p>` + (effect ? `<p>${lead}</p>` : '') : ''}
    ${!headline && !surprise ? `<p class="brief-reason">${reason}</p>` : ''}
    ${relief ? `<p class="brief-reason">${relief}</p>` : ''}
    ${effect ? `<p>${why}</p>` : ''}${change}
    ${market ? `<div class="brief-reason market-note">${market}</div>` : ''}
    ${detail}<p>${context}</p>
    <button class="quiet" data-action="inspect">${say('Открыть отчёт за месяц', 'View monthly report')} →</button></details>
    </section>`;
}

function forecastStrip(r) {
  const metric = (name, value, target, toneClass='') =>
    `<button data-drill="${target}"><span>${name} ↗</span><b class="${toneClass}">${value}</b></button>`;
  return `<section class="outlook" aria-live="polite">
    <div>${metric(say('Загрузка', 'Utilization'), rateText(r.utilization, 1), 'flow')}
    ${metric(t('revenue'), usd(r.revenue), 'unit')}
    ${metric(say('Прибыль', 'Profit'), deltaText(r.profit), 'pnl',tone(r.profit))}
    ${metric(say('Остаток', 'Cash'), usd(r.cash), 'cash', r.cash<0?'down':'')}</div></section>`;
}

export function brief(s, prior, r, key, stored, view = {}) {
  const [title, context] = question(key, s, r);
  const first = !s.month;
  const agenda = agendaFor(s);
  const second = key === agenda.primary ? agenda.secondary : agenda.primary;
  const nextTopic = second && !first && possible(s, r, second) ? second : null;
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
  const extras = edits.filter((x) => x.key !== key);
  const future = budget(s, r.d);
  const without = edits.length ? budget(s, {}) : future;
  const stress = ['soft', 'rush'].map(kind => budget(s, r.d, 6, kind));
  const danger = r.cash < 0 || stress.some(x => x.rows[0].cash < 0);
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
  const phase = r.market.industry;
  const checks = phase.nextChecks;
  const launch = r.market.rows.find(row => row.threshold && [0,2].includes(row.launch - r.month));
  const alert =
    launch ? say(
      `М${launch.launch} · точность от ${rateText(launch.minimum,1)} до ${rateText(launch.threshold,0)}`,
      `M${launch.launch} · accuracy targets ${rateText(launch.minimum,1)}–${rateText(launch.threshold,0)}`)
    : s.month && phase.checks !== s.history.at(-1).market.industry.checks
      ? say(`Изменилась проверка · этапов на задачу ${phase.checks}`, `New acceptance rules · ${phase.checks} steps per job`)
      : checks && checks.start - r.month === 1 && checks.count !== phase.checks
      ? say(`М${checks.start} · проверок на задачу ${phase.checks} → ${checks.count}`, `M${checks.start} · checks per job ${phase.checks} → ${checks.count}`)
      : phase.next && phase.next.start - r.month <= 3
      ? say(
          `М${phase.next.start} · Изменятся спрос и цена облака`,
          `M${phase.next.start} · Demand and cloud prices shift`,
        )
      : phase.start > 1 && r.month < phase.start + 3
        ? say(
            `Новый спрос · облако ${usd(r.market.spot, 2)}/ч`,
            `Demand shift · cloud ${usd(r.market.spot, 2)}/h`,
          )
        : '';
  const conflict = agenda.conflict;
  const names = controlNames();
  const focus = conflict && [...new Set([conflict.earnings?.key, conflict.worth.key].filter(Boolean))];
  const cue = conflict && !edits.length
    ? `<button type="button" class="capital-cue" data-capital>
        ${say('Стоимость','Value')} M${conflict.through} · ${focus.map(k => names[k]).join(' / ')} ↗</button>` : '';
  let pairLine = '';
  if (edits.length === 2 && edits.some(x => x.key === key) && !future.stop && !without.stop && !singleBase.stop) {
    const alone = budget(s, { [key]:r.d[key] });
    if (!alone.stop) {
      const gain = alone.profit - without.profit;
      const together = future.profit - singleBase.profit;
      const sign = (v) => (v > 0 ? '+' : '') + usd(v);
      pairLine = `<button type="button" class="pair-impact" data-pair-open data-reversal="${gain*together<0}">${names[key]} · ${future.rows.length} ${say('мес.','mo')} ↗<br>${say('Отдельно','Alone')} ${sign(gain)} · ${say('в плане','in plan')} ${sign(together)}</button>`;
    }
  }
  const fixed = key === 'night' ? '' : terms;
  const pick = agenda.focus;
  const reason = key === pick?.key ? say(
    `В начале месяца лучший из вариантов давал по прогнозу до ${usd(pick.gain)} прибыли сверх прежнего плана за ${pick.months} мес.`,
    `At the start of the month, the best alternative projected up to ${usd(pick.gain)} more in net income over ${pick.months} ${pick.months===1?'month':'months'}.`)
    + (pick.binding ? say(' После подтверждения отменить решение нельзя.', ' A commitment cannot be undone.') : '')
    + (pick.delay >= 7500 && pick.months > 1 ? say(' Отсрочка на месяц снижает ожидаемый эффект.', ' A one-month delay reduces the expected gain.') : '') : '';
  const titleLine = `<span class="stage">${t('month')} ${r.month} / 36</span>`;
  return `${guideHead(!!view.offset)}
    <div class="workspace" data-sheet="${view.sheet || ''}">
    <div class="left-column">${leversRail(s, r, key, nextTopic)}</div>
    <div class="decision-column">
    <div class="plan-scroll" data-month="${r.month}">
    ${first || s.month===view.offset ? `<div class="balance between"><span>${say('Деньги', 'Cash')} <b>${whole(s.cash)}</b></span>
    <button data-drill="value" class="equity-button">${say('Стоимость компании', 'Company value')} ↗ <b>${whole(first ? START : s.history[s.month - 1].equityValue)}</b></button></div>` : ''}
    ${view.retryBanner || ''}
    ${first || s.month === view.offset ? '' : equityPanel(s, view.offset, false, view.origin, true) +
      (view.retryStart ? '' : receipt(s,prior,view.offset || 0))}
    <section class="choice" data-current="${key}">
      <div class="between agenda">${titleLine}
      ${nextTopic ? `<button type="button" class="also" title="${say('Ещё один вопрос этого месяца', 'Also worth reviewing this month')}" data-pick="${nextTopic}">◆ ${controlNames()[nextTopic]} ↗</button>` : ''}
      <button class="quiet" data-action="topics" aria-label="${say('Другой вопрос', 'Other decisions')}">${nextTopic ? say('Все', 'All') : say('Другой вопрос', 'Other decisions')} ↗</button></div>
      <h2>${title}</h2>${key === 'night' && first ? `<p>${context}</p>` : `<details class="why-now"><summary>◆ ${cueFor(s, r, key)} <b>${say('Почему?', 'Why?')}</b></summary>
        <p>${context}</p>${reason ? `<p class="agenda-reason">${reason}</p>` : ''}</details>`}
      <div class="plant-view" data-core="${first || ['night','burst','service','buy','rent','deal','batchDeal'].includes(key)}">
        ${twinHall(r, 'guide')}${fleet}
      </div>
      ${key === 'night' ? `<div class="move-hint">${say('Перетащи ползунок или выбери скидку', 'Drag the slider or choose a discount')}</div>${loadSwitch(r)}` : choices(s, r, key)}
      <div class="forehead between">${first ? say('Прогноз на месяц','Forecast') : say('Прогноз','Forecast') + ' M' + r.month}
        <button class="quiet" data-drill="scenarios">${first ? say('Сравнить варианты','Compare options') : say('Варианты','Options')} ↗</button>
        ${first ? '' : `<button type="button" class="pair-open" data-pair-open>${say('Два решения','Combine')} ↗</button>`}</div>
      ${forecastStrip(r)}
      <div class="feedback">${danger ? '' : cue}${linkExplanation(s, r, alt, key, future, without, alert, stress)}</div>
      <div class="pair-prompt">${pairLine}</div>
      ${fixed ? `<p class="terms">${fixed}</p>` : ''}
      ${scene}
      ${extras.length ? `<div class="extras">${say('Также в плане', 'Also planned')} · ${extras.map((x) => t(x.key) + ' ' + labelFor(x.key, x.after)).join(', ')}</div>` : ''}
    </section>
    <button class="back-plan quiet" data-top>↑ ${say('К решению месяца','Back to this month’s decision')}</button>
    <div class="guide-links">
      <button class="quiet" data-action="full">${say('Все решения и отчёты', 'All decisions and reports')} →</button>
      <button class="quiet" data-hall="2">${say('Дата-центр', 'Data center')} ↗</button>
    </div>
    ${stored ? '' : say('Не удалось сохранить игру. Не закрывай вкладку.', 'Couldn’t save. Keep this tab open.')}
    </div>
    <div class="turn-dock" data-edits="${edits.length}">
    <button class="shelf" data-sheet-open="left">${say('Решения', 'Decisions')}${edits.length ? ' · ' + edits.length : ''}</button>
    <button class="shelf" data-sheet-open="right">${say('Аналитика', 'Analytics')}</button>
    <button class="btn primary ${danger ? 'distress' : ''}" data-action="play">${danger ? say('Риск вынужденной продажи', 'Risk a forced sale') : say(`Завершить М${r.month}`, `End month ${r.month}`)} →</button>
    </div>
    </div>
    <div class="right-column">${deskView(s, prior, r, key, view)}</div>
    <button class="sheet-return" data-sheet-close>← ${say('К плану', 'Back to plan')} · ${t('profit')} <b>${usd(r.profit)}</b></button>
    </div></div>`;
}

export function topicMenu(s, r) {
  return Object.keys(topicGroups)
    .filter((k) => possible(s, r, k))
    .map((k) => `<button type="button" class="topic" data-topic="${k}">${question(k, s, r)[0]}</button>`)
    .join('');
}

function guideHead(practice = false) {
  const label = lbEndpoint() && !practice ? t('lbTitle') : t('records');
  return `<div class="guide">
    <div class="guide-nav between">
      <div class="brand"><div class="chip" aria-hidden="true">${'<i></i>'.repeat(9)}</div><b>INFERENCE</b></div>
      <div><button class="quiet trophy" data-action="records" aria-label="${label}" title="${label}">🏆</button>
      <button class="quiet" data-action="menu">${say('Партия', 'Game')}</button>
      <button class="quiet" data-action="rules">${t('welcomeMore')}</button>
      <button class="quiet" data-action="lang">${say('EN', 'RU')}</button></div>
    </div>
`;
}
export function briefing(s, r) {
  if (s.month === 12 || s.month === 27) {
    const order = s.month === 12;
    return `${guideHead(true)}<section class="briefing">
      <div class="panorama" aria-hidden="true">${hallScene(r, 2, 'case-day')}${hallScene(r, 0, 'case-night')}</div>
      <div class="brief-text"><span class="stage">${say('Практика · Месяц ','Practice · Month ')}${s.month + 1} / 36</span>
      <h1>${order ? say('Меньше GPU или кредит?', 'Fewer GPUs or a loan?') : say('Из чего складывается счёт за облако?', 'What’s on the cloud bill?')}</h1>
      <p>${order ? say('Заказ на 64 GPU нужно оплатить сейчас. Если денег к концу месяца не хватит, компанию придётся продать.', 'An order for 64 GPUs is due upfront. Run out of cash and you will be forced to sell.')
        : say('В прогнозе облако не обрабатывает запросы. За что тогда начислено почти $27 тыс. сверх платы за готовность?', 'The forecast shows no requests on cloud GPUs. What accounts for nearly $27,000 on top of the standby fee?')}</p>
      <div class="mission"><b>${order ? say('План на полгода','Six-month outlook') : say('Проверь дневную нагрузку','Inspect daytime load')}</b>
      <p>${order ? say('Сравни 40 GPU за свои деньги и 64 в кредит. Что будет с прибылью и денежным потоком?', 'Compare 40 GPUs for cash and 64 with a loan. What happens to profit and cash flow?')
        : say('Снизь лимит облака до нуля. Сравни экономию и риск очередей за месяц и за полгода.', 'Set the cloud cap to zero. Compare savings and queue risk over one and six months.')}</p></div>
      <button class="btn primary" data-action="start">${order ? say('Сравнить планы','Compare plans') : say('Проверить счёт','Review cloud costs')} →</button>
      <div class="opening-note">${say('Тренировка не влияет на основную партию и рекорды.', 'Practice leaves your save and scores intact.')}</div></div></section></div>`;
  }
  if (s.month === 30) return `${guideHead(true)}<section class="briefing">
    <div class="panorama" aria-hidden="true">${hallScene(r, 2, 'case-day')}${hallScene(r, 0, 'case-night')}</div>
    <div class="brief-text"><span class="stage">${say('Практика · Месяц 31 / 36','Practice · Month 31 / 36')}</span>
    <h1>${say('Купить или арендовать?', 'Buy or lease?')}</h1>
    <p>${say('В пик приходится докупать дорогие часы в облаке. Купленные GPU приедут через два месяца. Аренда доступна сразу, но платить придётся год.', 'Cloud capacity is expensive at peak times. Purchased GPUs arrive in two months. A lease starts now and lasts a year.')}</p>
    <div class="mission"><b>${say('До финала полгода','Six months left')}</b>
    <p>${say('Сравни два способа добавить 64 GPU. Какой даст больше прибыли? При каком компания будет стоить дороже?', 'Compare two ways to add 64 GPUs. Which earns more profit? Which produces a higher equity value?')}</p></div>
    <button class="btn primary" data-action="start">${say('Сравнить планы','Compare plans')} →</button>
    <div class="opening-note">${say('Тренировка не влияет на основную партию и рекорды.', 'Practice leaves your save and scores intact.')}</div></div></section></div>`;
  if (s.month) return `${guideHead(true)}<section class="briefing">
    <div class="panorama" aria-hidden="true">${hallScene(r, 2, 'case-day')}${hallScene(r, 0, 'case-night')}</div>
    <div class="brief-text"><span class="stage">${say('Практика · Месяц 29 / 36','Practice · Month 29 / 36')}</span>
    <h1>${say('Цена или новые GPU?', 'Reprice or expand?')}</h1>
    <p>${say('Днём покупаем дорогие часы облака. Ночью часть парка простаивает.', 'Daytime overflow is expensive. Some GPUs sit idle at night.')}</p>
    <div class="mission"><b>${say('Прибыль и запас денег', 'Profit and cash')}</b>
    <p>${say('Сравни повышение цены с 35% до 65% и покупку 64 GPU. Стоит ли делать оба шага?', 'Compare raising the output price from 35% to 65% with buying 64 GPUs. Would you do both?')}</p></div>
    <button class="btn primary" data-action="start">${say('Сравнить планы','Compare plans')} →</button>
    <div class="opening-note">${say('Осталось 8 ходов. Сохранение и рекорды основной игры не изменятся.', 'Eight turns left. Your main save and scores are safe.')}</div></div></section></div>`;
  return `${guideHead()}<section class="briefing">
    <div class="panorama" aria-hidden="true">${hallScene(r, 2, 'open-day')}${hallScene(r, 0, 'open-night')}</div>
    <div class="brief-text">
    <h1>${t('welcomeTitle')}</h1>
    <p>${t('welcomeRole')}</p>
    <div class="resources">
    <div><b>${whole(s.cash)}</b>${say('на счёте', 'in cash')}</div>
    <div><b>${r.owned}</b>${say('своих GPU', 'owned GPUs')}</div>
    <div><b>${r.rented}</b>${say('в аренде', 'leased GPUs')}</div></div>
    <p>${t('welcomeGoal')}</p>
    <div class="mission"><b>${say('Ночная скидка', 'Overnight pricing')}</b>
    <p>${say('Днём запросы стоят в очереди, ночью GPU простаивают. Окупится ли скидка за перенос работы на ночь?', 'Requests queue up by day while GPUs sit idle at night. Would an overnight discount pay off?')}</p></div>
    <button class="btn primary" data-action="start">${say('Выбрать ночной тариф', 'Set overnight pricing')} →</button>
    <div class="opening-note">${say('Один ход — месяц. План можно менять до конца хода.', 'Each turn covers one month. Adjust your plan until you close the month.')}</div></div></section></div>`;
}

export function roomPanel(r, i) {
  const selector = (k, caption) => `<label class="capacity-select"><span>${caption}</span>
    <select data-plant="${k}">${OPTIONS[k].map((v) => `<option value="${v}" ${v === r.d[k] ? 'selected' : ''}>${v ? '+' + v : '0'}</option>`).join('')}</select>
    </label>`;
  return `<div class="room">${roomDetails(r, i)}
    ${selector('burst', say('Лимит облака в часы пик', 'Peak cloud GPU limit'))}
    ${selector('rent', say('Аренда на год с этого месяца', 'Lease for a year starting now'))}
    ${selector('buy', say('Купить с поставкой через 2 месяца', 'Buy for delivery in two months'))}
    <p>${say('План действует весь месяц, и днём, и ночью.', 'These changes apply to the entire month, day and night.')}</p>
    <b>${t('profit')} ${whole(r.profit)} · ${t('cash')} <span class="${tone(r.cash)}">${whole(r.cash)}</span></b>
    <div class="row"><button class="btn primary" data-action="applyRoom">${say('Внести в план', 'Add to plan')}</button>
    <button class="btn" data-action="close">${say('Отмена', 'Cancel')}</button></div></div>`;
}
