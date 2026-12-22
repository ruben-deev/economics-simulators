import { t } from '../../../../shared/i18n.js';
import { num } from '../../../../shared/format.js';
import { available, traceReady, CHANNELS, recordOf, openingValue, readiness } from '../model/growth.js';
import { step } from '../model/engine.js';
import { say, usd, signed, lineItem, valueName } from './render.js';
import { cloudBook, cloudSignal, cloudRecap } from './cloud.js';
import { hallScene, twinHall } from './center.js';

export function pilotIntro(s, r, invitation='') {
  if(s.lab && !s.legacy11)return `<section class="briefing first-cloud">
    <div class="panorama" aria-hidden="true">${hallScene(r,2,'open-day')}${hallScene(r,0,'open-night')}</div>
    <div class="brief-text">${invitation}
    <h1>${say('Твоя компания на 8 GPU', 'Your first eight GPUs')}</h1>
    <p>${say('Ты продаёшь доступ к языковой модели через API. Разработчики платят за токены в запросах и ответах. Расходы на команду и GPU остаются даже в часы простоя.',
    'You own a small AI cloud. Developers pay for each token your model reads and generates through its API. You pay for the GPUs and your team even when traffic slows at night.')}</p>
    <div class="resources"><div><b>${usd(s.cash)}</b>${say('на счёте', 'cash')}</div>
    <div><b>${usd(openingValue(s))}</b>${say('стоимость компании', 'equity value')}</div></div>
    <p>${say('Цель — продать компанию как можно дороже через три года. Если в конце месяца на счёте минус, компанию придётся продать.', 'Build the most valuable company you can in three years. End any month short of cash and you’ll have to sell.')}</p>
    <div class="mission"><p>${r.loss>=1?say(`Днём не хватает GPU. В первый месяц под угрозой ${usd(r.loss)} выручки. Стоит ли платить за чужие мощности?`,
    `Peak demand puts ${usd(r.loss)} of first-month sales at risk. Is it worth renting extra GPUs by the hour?`):
    say('Сколько стоит держать запас GPU на случай пика?', 'How much would you pay for standby capacity?')}</p></div>
    <button class="btn primary" data-action="start">${say('Выбрать запас GPU','Set peak capacity')} →</button></div></section>`;
  return `<section class="briefing">
    <div class="panorama" aria-hidden="true">${hallScene(r, 2, 'open-day')}${hallScene(r, 0, 'open-night')}</div>
    <div class="brief-text"><h1>${say('Свой облачный сервис', 'Your first GPU cloud')}</h1>
    <p>${say(
      s.neo
        ? 'Ты запустил неоклауд. Разработчики вызывают твою языковую модель через API и платят за токены — фрагменты запросов и ответов.'
        : 'Твоя модель отвечает на запросы приложений и обрабатывает документы. Клиенты платят за токены — фрагменты запросов и ответов.',
      s.neo
        ? 'You run a GPU cloud. Developers call your language model through an API and pay for input and output tokens, the pieces of text the model processes.'
        : 'Your model serves interactive apps and processes documents. Customers pay per token for the text they send and receive.',
    )}</p>
    <p>${say(
      'В первой стойке восемь GPU. Даже когда они простаивают, ты платишь за оборудование и команду.',
      'Your first rack holds eight GPUs. You pay for equipment and staff even when those GPUs sit idle.',
    )}</p>
    <div class="resources"><div><b>${usd(s.cash)}</b>${say('на счёте', 'cash')}</div>
    <div><b>${usd(openingValue(s))}</b>${say('стоимость компании', 'equity value')}</div></div>
    <p>${t('welcomeGoal')}</p>
    <div class="mission"><p>${say(
      r.loss >= 1
        ? `В пик не хватает GPU. Без помощи другого провайдера можно потерять ${usd(r.loss)} выручки.`
        : 'Хватит ли своих GPU при резком росте трафика?',
      r.loss >= 1
        ? `You could lose ${usd(r.loss)} in peak sales unless you buy capacity from another provider.`
        : 'Could your GPUs handle a traffic spike?',
    )}</p></div>
    <button class="btn primary" data-action="start">${t('welcomeStart')} →</button></div></section>`;
}

export function pilotTurn(s, r, buttons, stored, view) {
  const base = step(s, {}, true).report;
  const bill = r.standby + r.cloudCost;
  const stat = (label, x) => `<div><span>${label}</span><b>${x}</b></div>`;
  const diff = (label, delta) => lineItem(label, signed(delta));
  const bridge = !r.d.burst
    ? ''
    : `<div class="pilot-bridge">
    <b>${say('Что изменило облако', 'Impact of cloud capacity')}</b>
    ${diff(t('revenue'), r.revenue - base.revenue)}
    ${diff(say('Облако', 'Cloud'), -bill)}
    ${diff(say('Энергия, сеть и платежи', 'Power, network and processing'), base.variable - r.variable + r.cloudCost)}
    ${diff(say('Налог', 'Tax'), base.tax - r.tax)}
    ${diff(t('profit'), r.profit - base.profit)}
  </div>`;
  const fee = usd(r.market.spot * 720 * 0.047, 0);
  return `<div class="workspace pilot" data-sheet=""><div class="decision-column">
    <div class="plan-scroll" data-month="1">${view.retryBanner || ''}
    <section class="choice" data-current="burst" data-open="true" data-peak="true">
    <div class="between agenda"><span class="stage">${t('month')} 1 / 36</span><span>8 GPU · Lite</span></div>
    <div class="current-case"><h2>${say('Сколько GPU взять на пик?', 'How many extra GPUs for peak demand?')}</h2>
    <p class="problem">${say(
      `В облаке каждый дополнительный GPU стоит ${fee} в месяц за готовность и ${usd(r.market.spot, 2)} за час работы.`,
      `Each extra cloud GPU costs ${fee} a month on standby plus ${usd(r.market.spot, 2)} per hour in use.`,
    )}</p></div>
    ${twinHall(r, 'pilot')}
    <div class="control-title">${say('Лимит облака · GPU', 'Cloud limit · GPUs')}</div>${buttons}
    <div class="pilot-math" aria-live="polite">
      ${stat(say('Упущенная выручка', 'Lost sales'), usd(r.loss, 0))}${stat(say('Счёт за облако', 'Cloud bill'), usd(bill, 0))}
      ${stat(say('Прогноз прибыли', 'Forecast profit'), signed(r.profit))}
    </div>
    <div class="pilot-effect">${
      r.d.burst
        ? say(`Эффект облака на прибыль `, `Profit change vs. no cloud `) + signed(r.profit - base.profit)
        : say('Измени лимит и сравни прибыль.', 'Try another limit and compare profit.')
    }</div>
    <details class="why-now"><summary>${say('Как получилась прибыль', 'Profit breakdown')}</summary>
    ${bridge}${lineItem(t('revenue'), usd(r.revenue, 0))}${lineItem(say('Облако', 'Cloud'), usd(-bill, 0))}
    ${lineItem(say('Команда и поддержка', 'Payroll and support'), usd(-r.payroll - r.support, 0))}
    ${lineItem(say('Остальные расходы и налог', 'Other costs and tax'), usd(r.profit - r.revenue + bill + r.payroll + r.support, 0))}
    ${lineItem(t('profit'), usd(r.profit, 0))}
    ${r.loss >= 1 ? `<div class="pilot-bridge"><b>${say('Потери выручки за месяц', 'Lost monthly sales by time slot')}</b>${r.windows.map((w, i) => lineItem(['00–06', '06–12', '12–18', '18–24'][i], usd(w.loss, 0))).join('')}</div>` : ''}</details>
    </section>${stored ? '' : say('Не удалось сохранить игру.', 'Could not save your game.')}</div>
    <div class="turn-dock"><button class="btn primary" data-action="play">${say('Завершить М1', 'End month 1')} →</button></div>
    </div></div>`;
}

// Reaching a buyer is a chance to quote, not an automatic sale. No
// profitability tests enter the choice of a question.
// Salience of the inherited order book. These dollar amounts describe
// exposure, never the projected benefit of changing a control.
function operatingSignals(r, prev) {
  const x = r.products, prior = prev.products;
  const price = r.promptBill - r.cacheDiscount > r.outputBill ? 'input' : 'output';
  const bill = row => row.standby + row.cloudCost;
  const shift = id => Math.abs((x[id]?.cm || 0) - (prior[id]?.cm || 0));
  const channels = r.segments[3];
  const risk = row => row.revenue * (1 - row.accuracy);
  // At a persistent bottleneck the mix of refused work matters more
  // than the gross invoice for an unservable queue.
  const bottleneck = r.segments.reduce((a,b)=>a.loss>b.loss?a:b);
  const target = {dev:price, agent:'agent', bulk:'batchDeal', corp:'billing', live:'service'}[bottleneck.id];
  const capacity = prev.loss < 0.05 * prev.revenue || r.loss > prev.loss * 1.5;
  const risked = r.revenue * r.loss / Math.max(1, r.loss + r.revenue);
  const peer = r.rivals.reduce((sum,x,i)=>sum + Math.abs(x.price / prev.rivals[i].price - 1),0) / 2;
  return [
    [risked * (capacity ? 1 : 0.32), capacity ? 'queue' : 'crowding',
      capacity ? 'burst' : target, capacity ? 'rent' : 'burst'],
    [peer * r.revenue, 'customers', price, 'sales'],
    [Math.abs(bill(r) - bill(prev)), 'fleetBill', 'rent', 'burst'],
    [Math.abs(r.revenue - prev.revenue), 'customers', price, 'portfolio'],
    [Math.max(0, prev.cmHour - r.cmHour) * r.hours, 'yieldNow', price, 'agent'],
    [r.verification * 0.35 + Math.abs(r.verification - prev.verification), 'checkCost', 'billing', 'portfolio'],
    [r.credits + Math.max(0, r.credits - prev.credits), 'wait', 'service', 'burst'],
    [shift('scale') + Math.max(0, -x.scale.cm), 'shortMix', 'input', 'batchDeal'],
    [x.reason ? shift('reason') + risk(x.reason) : 0, 'workload', 'effort', 'portfolio'],
    [x.chain ? shift('chain') + risk(x.chain) : channels.loss, 'workload', 'agent', 'billing'],
    [(1-r.utilization) * (r.rentCost+r.dep), 'idle', 'sales', price],
    [Math.abs(r.outputBill - prev.outputBill), 'customers', 'output', 'effort'],
  ];
}
function operatingQuestion(s, r, can) {
  // Reconstruct recent pressure from the closed books, including the
  // player's response. Discount a theme that already dominated a recent
  // month. A sufficiently large new change can still bring it straight back.
  const seen = new Map();
  let last, lead;
  for (const row of [...s.history.slice(26), r]) {
    const prev = s.history[row.month - 2];
    const signals = operatingSignals(row, prev);
    const ranked = signals.map(([v,issue,a,b], i) => {
      const recurring = Math.min(v, last?.[i][0] || 0);
      const age = row.month - (seen.get(a) || 0);
      const attention = age === 1 ? 0.14 : age === 2 ? 0.5 : 1;
      return { amount:(v - 0.7 * recurring) * attention, issue, primary:a, secondary:b };
    });
    lead = ranked.filter(x=>can(x.primary)).sort((a,b)=>b.amount-a.amount)[0];
    last = signals;
    seen.set(row.month === 30 ? 'agent' : lead.primary, row.month);
  }
  if (!can(lead.secondary)) lead.secondary = lead.primary === 'input' ? 'output' : 'input';
  return lead;
}

export function growthIssue(s, r, normal, can) {
  const prev = s.history.at(-1),
    n = r.month;
  const question = (primary, other) => ({
    primary,
    secondary: other && can(other) ? other : null,
    issue: 'serviceGrowth',
  });
  if (!prev) return question('burst');
  if (r.cash < 150000 && s.debt < 2400000 && can('loan')) return question('loan', 'burst');
  if (n === 2) return question('night', 'burst');
  // A return is urgent when it really changes the economics, even if a
  // second lease is still running. All amounts use the inherited plan.
  const returned = s.leases.filter((x) => x.end === s.month).reduce((v, x) => v + x.units, 0);
  const delta = r.cloudCost + r.standby - prev.cloudCost - prev.standby;
  if (
    returned &&
    (prev.profit - r.profit > Math.max(10000, 0.05 * prev.revenue) ||
      delta > Math.max(10000, 0.08 * prev.revenue) ||
      r.loss - prev.loss > 0.08 * prev.revenue)
  )
    return { issue: 'returned', primary: 'rent', secondary: 'burst', returned };
  if (s.deal?.end === n - 1 && can('deal')) return question('deal', 'corp');
  if(s.lab){
    const focus = (a,b) => ({...question(a,b),issue:'workload'});
    const launch=s.projects.some(x=>x.start===n);
    if(n===13 || (n>13 && n<23 && (launch || [17,21].includes(n)))) {
      const first=can('project')?'project':'portfolio';
      return focus(first,first==='project'?'portfolio':'compression');
    }
    const last=prev.products;
    if(n===23) return focus('input','batchDeal');
    if(n===25) return focus('effort','portfolio');
    if(n===27 || n===30){
      if(can('agent'))return focus('agent','effort');
      if(n===27)return {...focus('portfolio',can('project')?'project':'effort'),issue:'agentTrial'};
    }
    if (!s.legacy11 && n >= 28) {
      if (['lead','hardware','lost','release'].includes(normal.issue) && n <= 34) return normal;
      if (normal.issue === 'checks' && can('billing')) return normal;
      if (launch && n <= 34) return focus('portfolio','effort');
      return operatingQuestion(s,r,can);
    }
    if(n===29 && last?.reason?.tasks) return focus('effort','billing');
    if(n===32 && last?.chain?.tasks) return focus('agent','billing');
    if(n===32 && last?.scale?.tasks) return focus('batchDeal' in s.policy && can('batchDeal')?'batchDeal':'input','portfolio');
    if(n===33 && last?.scale?.tasks) return focus('output','effort');
    if(n===35 && last?.reason?.tasks) return focus('effort','output');
  }
  if (['release', 'lost', 'lead', 'hardware'].includes(normal.issue) && normal.primary) return normal;
  const track = recordOf(s);
  if (s.neo) {
    const status = readiness(s);
    const opened = ['live', 'corp', 'agent'].find((k) => status[k] === s.month && !s.policy[k]);
    if (opened) return question(opened, opened === 'live' ? 'service' : 'portfolio');
    if (n === 3) return question('rent', 'project');
    if (n === 4 && !status.live) return question('service', 'input');
    if (n === 5) return question('portfolio', 'buy');
    if (n === 6 && !status.corp) return question(status.stable < 2 ? 'burst' : 'portfolio', 'input');
    if (s.lab && n===7 && status.live && !status.corp && can('output'))return question('output','portfolio');
    if (n === 7 && !status.live && can('service')) return question('service', 'rent');
    if (
      n >= 8 &&
      n <= 34 &&
      prev.pendingUnits > r.pendingUnits &&
      r.owned > prev.owned &&
      !['cache', 'quant'].includes(normal.issue)
    )
      return question('burst', 'batchDeal');
  }
  // A forecast dip, a realized decline and a sustained contraction are
  // different problems. Look at closed sales only, never trial budgets.
  if (s.neo && normal.issue === 'customers' && n >= 9 && prev.revenue < s.history.at(-2).revenue) {
    if (s.history.at(-2).revenue < s.history.at(-3).revenue && can('billing') && can('portfolio'))
      return { issue: 'outcomes', primary: 'billing', secondary: 'portfolio' };
    if (prev.commercial && can('sales'))
      return { issue: 'salesReturn', primary: 'sales', secondary: normal.primary };
  }
  if (!s.neo)
    for (const [k, c] of Object.entries(CHANNELS)) {
      if (track.success >= c.proof && track.success - prev.success < c.proof)
        return question(k, k === 'corp' ? 'portfolio' : 'rent');
    }
  const discovery = ['cache', 'quant', 'draft'].find(
    (k) => traceReady(s, k) && !traceReady({ ...s, month: s.month - 1, history: s.history.slice(0, -1) }, k),
  );
  if (n > 6 && discovery && can('project') && !['release', 'lost', 'due', 'cash'].includes(normal.issue))
    return { ...question('project', discovery === 'cache' ? 'input' : 'portfolio'), discovery };
  if (n === 3 && can('project')) return question('project', 'rent');
  if (n === 4 || n === 5) return n === 4 ? question('input', 'output') : question('buy', 'rent');
  if (n === 6 && can('portfolio')) return question('portfolio', 'output');
  if (prev.d.corp && track.corporate === 2 && can('deal')) return question('deal', 'corp');
  if (can('billing') && track.reviewed - prev.segments.reduce((v, x) => v + x.filled * x.verifiable, 0) < 850)
    return question('billing', 'portfolio');
  if (can('batchDeal') && track.flexible - prev.segments[4].filled < 150)
    return question('batchDeal', 'night');
  // A quarterly review uses actual customer economics. It never simulates
  // a candidate decision. Negative contribution is not a forecast of the
  // gain from dropping a channel (some of its work may be contracted).
  if (n > 9 && n < 34 && s.month % 3 === 0 && !['lost', 'hardware', 'lead'].includes(normal.issue)) {
    const opportunities = Object.keys(CHANNELS).filter((k) => can(k) && s.policy[k]);
    const avg = (k, end) =>
      s.history.slice(end - 3, end).reduce((sum, x) => sum + channelMargin(x, k), 0) / 3;
    const costly = opportunities.filter((k) => {
      const now = avg(k, s.month),
        before = avg(k, s.month - 3);
      // A sustained deficit is already visible in the segment report.
      // Reopen the issue only on a fresh downturn, not every quarter.
      return (before >= 0 && now < 0) || (before > 0 && before - now > Math.max(10000, 0.4 * before));
    });
    const k = costly.sort((a, b) => avg(a, s.month) - avg(b, s.month))[0];
    if (k && !s.history.slice(-3).some((x) => !x.d[k]))
      return { issue: 'cohort', primary: k, secondary: can('portfolio') ? 'portfolio' : 'output' };
    if (n === 13 || n === 25) {
      const area = Object.keys(CHANNELS).find((k) => can(k) && !s.policy[k]);
      if (area) return question(area, 'sales');
    }
  }
  // Compare an observed break in the mix with the previous quarter.
  // Busy servers can conceal a deteriorating contribution per GPU-hour.
  if (n >= 10 && n <= 33 && !['cash', 'transit'].includes(normal.issue)) {
    const quarter = s.history.slice(-4, -1);
    const hourly = quarter.reduce((v, x) => v + x.cmHour, 0) / 3;
    if (
      prev.utilization > 0.78 &&
      prev.cmHour < hourly * 0.82 &&
      prev.cmHour < s.history.at(-2).cmHour * 0.92
    )
      return {
        issue: 'yield',
        primary: prev.outputBill > prev.promptBill ? 'output' : 'input',
        secondary: can('portfolio') ? 'portfolio' : 'night',
        hourly,
      };
    const hot = r.market.rows.findIndex(
      (x, i) => x.screened > 0 && x.launch === n && r.segments[i].tasks > 0,
    );
    if (hot >= 0 && can('portfolio'))
      return { issue: 'quality', primary: 'portfolio', secondary: 'output', hot };
  }
  if (n === 31 && can('project')) return question('project', 'rent');
  if (n === 34) return question('rent', 'buy');
  if (n === 36) return question(s.debt ? 'loan' : 'output', 'input');
  if (n > 9 && normal.primary && ['review', 'idle', 'growth', 'fleet'].includes(normal.issue)) {
    const wave = r.market.rows.findIndex((x, i) => x.launch === n && r.segments[i].tasks > 0 && x.threshold);
    if (wave >= 0 && can('portfolio')) return question('portfolio', 'input');
    const changed = r.market.industry.start === n;
    if (changed && can('sales')) return question('sales', 'output');
    if (prev.d.rent && r.utilization < 0.65 && can('sales')) return question('sales', 'input');
  }
  if (normal.primary) return normal;
  return question(r.loss ? 'burst' : 'input', 'night');
}

export function channelCase(s, r, k) {
  const c = CHANNELS[k],
    cost = usd(c.cost, 0);
  const label = t(k);
  const reason = {
    live: say(
      'Приложения ждут первый токен до 480 мс. За задержки придётся платить компенсации.',
      'Interactive apps expect the first token within 480 ms. Slow responses trigger service credits.',
    ),
    dev: say(
      'Разработчики вызывают API весь день и платят сразу.',
      'Developers call your API throughout the day and pay upfront.',
    ),
    corp: say(
      'Компании требуют точных ответов и платят через два месяца. Сравни Lite и Pro.',
      'Enterprise users need accurate answers and pay in 60 days. Compare Lite and Pro.',
    ),
    agent: say(
      'Агенты отправляют длинные запросы и повторяют попытки. Оплата через месяц.',
      'Agents send long prompts, retry failed calls and pay a month later.',
    ),
  }[k];
  if(k==='corp' && r.lab && r.deal)return [say('Принимать новые заказы компаний?', 'Accept new enterprise work?'),say('Контракт действует до М','Contract runs through M')+r.deal.end+say('. Поддержка стоит $46 тыс. в месяц, без новых заказов — $27,6 тыс.', '. Support costs $46K a month, or $27.6K if you stop taking new orders.')];
  const lead = s.policy[k]
    ? say('Оставить в работе?', 'Keep this service?')
    : say('Запустить?', 'Launch this service?');
  return [
    label + ' · ' + lead,
    reason + say(` Поддержка стоит ${cost} в месяц.`, ` Support costs ${cost} a month.`),
  ];
}
export function channelQuote(s, r, k, previous) {
  if (s.lab && !s.legacy11 && k==='agent'){
    // A chain upgrade retains API support. Roll back this field alone.
    const from = s.policy.agent, to = r.d.agent;
    const same = from===to;
    const a = same && !to ? step(s,{...r.d,agent:1},true).report : r;
    const b = same ? (to ? step(s,{...r.d,agent:0},true).report : r)
      : previous || step(s,{...r.d,agent:from},true).report;
    const segment = a.segments[3].revenue-b.segments[3].revenue;
    const labor = b.payroll-a.payroll;
    return `<div class="mini-lab channel-quote"><b>${t(k)} · ${valueName(k,b.d.agent)} → ${valueName(k,a.d.agent)}</b>
      ${lineItem(say('Изменение выручки от агентов','Agent revenue change'),signed(segment))}
      ${lineItem(say('Прочая выручка','Other revenue'),signed(a.revenue-b.revenue-segment))}
      ${lineItem(say('Изменение расходов на поддержку','Change in support costs'),usd(-labor))}
      ${lineItem(say('Изменение чистой прибыли','Change in net income'),signed(a.profit-b.profit))}
      ${lineItem(say('Изменение остатка денег','Change in closing cash'),signed(a.cash-b.cash))}
      ${say('Заказы агентов оплачиваются в следующем месяце.','Agent customers pay the following month.')}</div>`;
  }
  const c = CHANNELS[k];
  const on = r.d[k] ? r : step(s, { ...r.d, [k]: 1 }, true).report;
  const off = r.d[k] ? step(s, { ...r.d, [k]: 0 }, true).report : r;
  const x = on.segments[c.segment];
  return `<div class="mini-lab channel-quote"><b>${say('Эффект подключения', 'With vs. without this service')}</b>
    ${lineItem(say('Выручка направления', 'Segment sales'), usd(x.revenue - (k === 'corp' ? on.contractRevenue : 0)))}
    ${lineItem(say('Изменение прочей выручки', 'Change in other sales'), signed(on.revenue - off.revenue - x.revenue + off.segments[c.segment].revenue))}
    ${lineItem(say('Поддержка', 'Support team'), usd(off.payroll-on.payroll))}
    ${lineItem(t('profit'), signed(on.profit - off.profit))}${lineItem(t('cash'), signed(on.cash - off.cash))}
    ${k === 'corp' && r.deal ? say('Подписанный контракт действует до М', 'Signed contract runs through M') + r.deal.end : ''}</div>`;
}

export function growingBook(s, r) {
  if (s.neo) return cloudBook(s, r);
  const score = recordOf(s).success;
  const next = Object.entries(CHANNELS).find(([, x]) => score < x.proof);
  const title = next
    ? say('Следующие клиенты', 'Next market') + ' · ' + t(next[0])
    : say('Клиенты', 'Customers');
  const rows = r.segments.filter((x) => x.tasks > 0);
  return `<div class="book">
    <b>${title}</b>
    ${next ? `<div>${say('Успешные задачи', 'Successful tasks')} · ${num(Math.floor(score))} / ${num(next[1].proof)}${say(' млн', 'M')}</div><progress value="${score}" max="${next[1].proof}"></progress>` : ''}
    <div>${say('Прогноз выручки', 'Revenue forecast')} · M${r.month}</div>
    ${rows.map((x) => lineItem(t(x.id), usd(x.revenue))).join('')}
  </div>`;
}

export function serviceSignal(s, r, key, agenda, prior) {
  const last = s.history.at(-1),
    a = recordOf(s),
    n = r.month;
  if (s.neo) {
    if (r.d.sales === 2 && !r.d.corp && !r.d.agent && ['sales', 'corp', 'agent'].includes(key))
      return say(
        `Отдел продаж стоит ${usd(r.commercial)} в месяц. Пока обе услуги отключены, новых заказов от компаний и агентов не будет.`,
        `The sales team costs ${usd(r.commercial)} a month. With both services off, it can't bring in enterprise or agent traffic.`,
      );
    const status = readiness(s);
    const fresh = ['live', 'corp', 'agent'].filter((k) => status[k] === s.month && k !== key);
    if (fresh.length)
      return fresh
        .map(
          (k) =>
            `<button class="launch-note" data-pick="${k}">${say('Можно запустить', 'Ready to launch')} · ${t(k)} ↗</button>`,
        )
        .join('');
  }
  if (['cohort', 'returned', 'quality', 'yield'].includes(agenda.issue)) return '';
  if (s.neo && (n <= 6 || CHANNELS[key] || key === 'buy' || key === 'rent' || key === 'service'))
    return cloudSignal(s, r, key, prior);
  if (CHANNELS[key] && s.policy[key])
    return say(
      `Прошлый месяц · выручка ${usd(last.segments[CHANNELS[key].segment].revenue)}`,
      `Last month’s sales · ${usd(last.segments[CHANNELS[key].segment].revenue)}`,
    );
  if (CHANNELS[key])
    return say(
      `Ты решил ${num(a.success, 1)} млн задач. Клиенты требовали ${num(CHANNELS[key].proof)} млн.`,
      `${num(a.success, 1)}M successful tasks on record · ${num(CHANNELS[key].proof)}M required.`,
    );
  if (n === 2)
    return say(
      `Решено ${num(a.success, 1)} млн задач. После ${CHANNELS.dev.proof} млн сможешь работать с разработчиками.`,
      `${num(a.success, 1)}M tasks solved. Developers will consider your API at ${CHANNELS.dev.proof}M.`,
    );
  if (n === 3)
    return say(
      'Два месяца нагрузки известны. В «Решениях» можно совместить аренду, покупку и кредит.',
      'With two months of usage data, you can compare leases, purchases and financing in Decisions.',
    );
  if (n === 4)
    return say(
      `Первый квартал · ${usd(a.spend)} за облако. Можно менять цены за ввод и ответ.`,
      `Q1 cloud bill · ${usd(a.spend)}. You can now set input and output prices.`,
    );
  const arrived = s.fleet.filter((g) => g.start === n).reduce((v, g) => v + g.units, 0);
  if (arrived)
    return say(
      `Пришли ${arrived} GPU. Сейчас у тебя ${r.owned} своих GPU.`,
      `${arrived} GPUs arrived. You now own ${r.owned}.`,
    );
  if (n >= 13 && [13, 25].includes(n)) {
    const year = s.history[n - 13];
    return say(
      `Год назад · ${year.owned + year.rented} GPU и ${usd(year.revenue)} выручки. Сейчас ${r.owned + r.rented} GPU.`,
      `A year ago · ${year.owned + year.rented} GPUs and ${usd(year.revenue)} in sales. Now ${r.owned + r.rented} GPUs.`,
    );
  }
  if (n === 31)
    return say(
      'Осталось полгода. Важна прибыль, которую покупатель увидит к М36.',
      'Six months left. Consider the earnings a buyer will see in M36.',
    );
  if (n === 34)
    return say(
      'Последний заказ GPU, который успеет приехать до продажи.',
      'This is the last month a GPU order can arrive by M36.',
    );
  if (n === 36 && !s.lab)
    return say(
      'Покупатель учтёт и долги клиентов, и твой кредит. Проверь итоговую оценку.',
      'Receivables and debt both count in the sale. Check the final valuation.',
    );
  if (key === 'project' && agenda.discovery) {
    const next = agenda.discovery;
    if (next === 'cache')
      return say(
        'Теперь видно, какие фрагменты запросов повторяются. Их можно кешировать.',
        'Repeated prompt prefixes now stand out in the logs. You can cache them.',
      );
    if (next === 'quant')
      return say(
        'Есть выборка для проверки точности после сжатия модели.',
        'You have enough examples to measure accuracy after quantization.',
      );
    if (next === 'draft')
      return say(
        'По накопленным ответам можно обучить маленькую модель предлагать черновик.',
        'You can train a smaller model on previous responses to draft tokens.',
      );
  }
  return '';
}

function channelMargin(r, k) {
  return r.segments[CHANNELS[k].segment].cm - (r.d[k] ? CHANNELS[k].cost : k==='corp' ? r.contractSupport||0 : 0);
}
export function cohortCase(s, key) {
  const net = s.history.slice(-3).reduce((sum, x) => sum + channelMargin(x, key), 0);
  return {
    headline: say(`${t(key)} · окупается ли команда?`, `${t(key)} · is support paying for itself?`),
    reason: say(
      `За три месяца вклад после переменных затрат и зарплат составил ${usd(net)}. Как изменится прибыль, если приостановить приём или сменить модель?`,
      `This market contributed ${usd(net)} over three months after variable costs and support. What if you pause new orders or switch models?`,
    ),
  };
}

// The rows are historical contributions, not a counterfactual. The channel
// decision separately recalculates how the remaining jobs use shared GPUs.
export function portfolioLedger(s, r, fact) {
  const periods = [r, ...[12, 24].map((offset) => s.history[r.month - 1 - offset]).filter(Boolean)];
  const row = (xs) => `<div class="book-row">${xs.map((x) => `<span>${x}</span>`).join('')}</div>`;
  const jobs = r.segments.filter((x, i) => periods.some((p) => p.segments[i].tasks > 0));
  const totals = periods.map((p) =>
    p.segments.reduce((v, x) => v + (CHANNELS[x.id] ? channelMargin(p, x.id) : x.cm), 0),
  );
  return `<section class="book-table" style="--years:${periods.length}">
    <b>${say('Вклад за вычетом переменных затрат и зарплат направления', 'After variable costs and segment support')}</b>
    ${row([fact ? t('actual') : t('next'), ...periods.map((p) => 'M' + p.month)])}
    ${jobs.map((x) => row([t(x.id), ...periods.map((p) => signed(CHANNELS[x.id] ? channelMargin(p, x.id) : p.segments.find((y) => y.id === x.id).cm))])).join('')}
    ${row([say('Итого', 'Total'), ...totals.map((x) => signed(x))])}
    <p class="fine">${say(
      'Из этой суммы оплачиваешь общие расходы сервиса. Изменение состава заказов меняет загрузку и счёт за облако.',
      'This contribution covers shared operating costs. Changing the mix of customers also changes utilization and cloud spend.',
    )}</p>
    ${
      fact
        ? ''
        : Object.keys(CHANNELS)
            .filter((k) => available(s, k))
            .map(
              (k) =>
                `<button class="impact-strip" data-pick="${k}">${t(k)} · ${usd(CHANNELS[k].cost)}${say('/мес.', '/mo')} ↗</button>`,
            )
            .join('')
    }
  </section>`;
}

export function companyRecap(s) {
  const r = s.history.at(-1),
    active = r.owned + r.rented;
  const top = r.segments.slice().sort((a, b) => b.revenue - a.revenue)[0];
  if (s.neo) return cloudRecap(s, r, top);
  return say(
    `На старте было 8 GPU. В М${r.month} в работе ${active}, из них своих ${r.owned}. Больше всего выручки принесли ${t(top.id).toLowerCase()} — ${usd(top.revenue)}.`,
    `You started with eight GPUs. In M${r.month} you ran ${active}, including ${r.owned} of your own. ${t(top.id)} accounted for the most sales at ${usd(top.revenue)}.`,
  );
}
