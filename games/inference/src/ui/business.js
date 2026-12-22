// Views of the current plan. No new state, hidden draws or price assumptions.
import { t } from '../../../../shared/i18n.js';
import { num } from '../../../../shared/format.js';
import { PROJECTS, START, totalOf, ratio } from '../model/config.js';
import { factors } from '../model/analysis.js';
import { step } from '../model/engine.js';
import { say, usd, signed, rateText, lineItem } from './render.js';
import { hallScene } from './center.js';

const cloudBill = r => r.standby + r.cloudCost;
// Cost increases have the opposite effect on profit from revenue increases.
const expenseDelta = n => `<span class="${n < 0 ? 'up' : n > 0 ? 'down' : 'neutral'}">${n > 0 ? '+' : ''}${usd(n)}</span>`;
const millionJobs = n => num(n,Math.abs(n)>0 && Math.abs(n)<.05?3:1) + say(' млн','M');
const shortProject = name => ({
  batch:say('Группировка','Batching'), cache:say('Кеш','Cache'), quant:say('Сжатие','Quantization'),
  draft:t('draft'), upgrade:say('Обновление','Upgrade')
})[name];

export function openingCase(s,r) {
  const count = r.owned + r.rented;
  const fixed = r.rentCost + r.payroll;
  const problem = r.loss >= 1
    ? say(`Днём мощности не хватает. Даже с ${r.d.burst} GPU из облака можно потерять ${usd(r.loss)} выручки.`,
      `Even with ${r.d.burst} extra GPUs in the cloud, you could lose ${usd(r.loss)} in daytime orders this month.`)
    : say(`На случай пика ты держишь в облаке ещё ${r.d.burst} GPU. Плата за готовность ${usd(r.standby)}. Время работы оплачиваешь отдельно.`,
      `You can call on ${r.d.burst} extra GPUs at peak times. The cloud provider charges ${usd(r.standby)} for standby, plus usage.`);
  return `<section class="briefing opening">
    <div class="panorama" aria-hidden="true">${hallScene(r,2,'open-day')}${hallScene(r,0,'open-night')}</div>
    <div class="brief-text">
    <h1>${t('welcomeTitle')}</h1>
    <p>${t('welcomeRole')}</p>
    <p>${say(`У тебя ${count} графических процессора (GPU), половина в аренде. Аренда и зарплаты — <b>${usd(fixed)} в месяц</b> даже при простое.`,
      `You lease half of your ${count} graphics processors (GPUs). Leases and payroll cost <b>${usd(fixed)} a month</b> even when GPUs sit idle.`)}</p>
    <div class="resources">
    <div><b>${usd(s.cash)}</b>${say('на счёте','cash')}</div>
    <div><b>${usd(START)}</b>${say('стоимость компании','equity value')}</div></div>
    <p>${t('welcomeGoal')}</p>
    <div class="mission"><p>${problem}</p></div>
    <button class="btn primary" data-action="start">${t('welcomeStart')} →</button>
    <div class="opening-note">${say('За месяц можно принять несколько решений.', 'You can make several decisions each month.')}</div></div></section>`;
}

// Keep the topic fixed, but show constraints under the edited plan.
export function operatingCase(s,base,key,title,detail) {
  const r = base, n = r.month, prev = s.history.at(-1);
  const lease = totalOf(s.leases, x=>x.end===s.month ? x.units : 0);
  const due = s.leases.filter(x=>x.end>=n && x.end<=n+2).sort((a,b)=>a.end-b.end)[0];
  const fleet = r.owned + r.rented;
  const jobs = millionJobs(r.retries);
  const market = rateText(r.market.index,0);
  const missing = r.loss>=1;
  const idle = rateText(1-r.utilization,0);
  const arrived = s.fleet.filter(g=>g.start===n && n>1).reduce((a,g)=>a+g.units,0);
  const charge = usd(cloudBill(r));
  const upgrade = r.market.version > r.generation;
  const answer = (headline,reason) => ({headline,reason});
  switch (key) {
    case 'burst': {
      const title = missing ? say('В пик не хватает GPU', 'Peak demand exceeds capacity')
        : say('По прогнозу мощности хватает','Capacity covers forecast demand');
      if (missing) return answer(title,
        say(`При лимите ${r.d.burst} GPU в облаке можно упустить ${usd(r.loss)} выручки. Увеличить лимит или перенести часть заказов на ночь?`,
          `With a cloud limit of ${r.d.burst} GPUs, you could lose ${usd(r.loss)} in sales. Raise the limit or shift work overnight?`));
      return answer(title, r.d.burst
        ? say(`Облако обойдётся в ${charge}, из них ${usd(r.standby)} за готовность. Сколько запаса оставить на случай всплеска спроса?`,
            `Cloud capacity costs ${charge}, including ${usd(r.standby)} on standby. How much headroom do you want for a spike?`)
        : say(`Справишься силами ${fleet} GPU. Нужен ли запас в облаке на случай скачка спроса?`,
            `Your ${fleet} GPUs can handle the load. Is it worth keeping cloud capacity on standby?`));
    }
    case 'night': {
      const extra = r.windows[0].base + r.windows[0].held < r.capacity*(s.serviceMode?1-1/fleet:.95);
      return answer(extra ? say('Ночью есть свободные GPU','Spare capacity overnight') : say('Ночные мощности на пределе','Nights are near capacity'),
        prev && cloudBill(prev)>1
          ? say(`В М${n-1} облако стоило ${usd(cloudBill(prev))}. Перенос пакетных задач на ночь разгрузит пик. Скидку получат все ночные клиенты.`,
            `You paid ${usd(cloudBill(prev))} for cloud capacity in M${n-1}. Shifting batch jobs overnight frees up GPUs at peak times. All overnight customers get the discount.`)
          : say('Пакетную обработку документов можно отложить до ночи. Скидку получат и те, кто уже заказывает ночью.',
            'Batch document processing can wait until night. Existing night customers get the discount too.'));
    }
    case 'project':
      if (s.serviceMode && !upgrade && s.projects.some(x=>x.name==='batch'))
        return answer(say('Какой проект успеет окупиться?', 'Which project can still pay off?'),
          say(`Облако обойдётся в ${charge} за месяц. Проверь, сколько часов сэкономит проект и когда начнётся плата за сопровождение.`,
            `The projected cloud bill is ${charge}. Compare GPU hours saved after launch with ongoing maintenance costs.`));
      if (cloudBill(r)<1 && !upgrade) return answer(say('Как сократить расходы на запросы?', 'Can you cut the cost per request?'),
        say(`Загрузка ${rateText(r.utilization)}. Ускорение вычислений пригодится при росте спроса. Проект оплачиваешь сразу.`,
          `Utilization is ${rateText(r.utilization)}. Faster processing leaves room to grow, but you pay upfront.`));
      return answer(upgrade ? say('Конкуренты обновили модели','New models are on the market') : say('Как сэкономить время GPU?','Can you cut the cost per request?'),
        upgrade ? say(`У тебя V${r.generation+1}, на рынке V${r.market.version+1}. Обновление снизит число ошибок, но займёт два месяца.`,
          `You run V${r.generation+1}. V${r.market.version+1} is available. Upgrading cuts errors and takes two months.`)
        : say(`Прогноз расходов на облако ${charge}. Если обрабатывать запросы группами, потребуется меньше GPU, но клиенты подождут дольше.`,
          `Your projected cloud bill is ${charge}. Batching requests saves GPU time but makes customers wait longer.`));
    case 'billing':
      return answer(say('Кто оплатит повторные попытки?', 'Who pays for retries?'),
        say(`Из-за ошибок ожидается ${jobs} повторов. На рынке у ${rateText(r.verifiable,0)} задач можно проверить ответ и брать плату за успех.`,
          `Expect ${jobs} retries after errors. Across the market, ${rateText(r.verifiable,0)} of tasks have verifiable answers. You can charge for success on those tasks.`));
    case 'rent':
      if(n>25 && !lease && !due) return answer(say('Аренда выйдет за пределы партии','The lease runs past month 36'),
        say(`Платить до М${n+11}. Если аренда окажется дороже рыночной, переплата снизит стоимость компании.`,
          `You pay through M${n+11}. Any premium over market rates reduces your final equity value.`));
      return answer(lease ? say(`Аренда ${lease} GPU закончилась`,`The lease on ${lease} GPUs ended`)
        : due ? say(`В конце М${due.end} вернёшь ${due.units} GPU`,`You return ${due.units} GPUs after M${due.end}`)
        : say('Добавить мощности сейчас?', 'Add capacity this month?'),
        say(`В работе ${fleet} GPU. За каждый новый платишь ${usd(720*r.market.rent,0)} в месяц${s.neo?' с размещением':''}. Аренда начнётся сразу и продлится год.`,
          `You have ${fleet} GPUs. A new lease starts now at ${usd(720*r.market.rent,0)} per GPU per month for a year${s.neo?', including hosting':''}.`));
    case 'buy': {
      const pipeline = r.pendingUnits ? say(`Уже заказано ${r.pendingUnits} GPU. `,`You have ${r.pendingUnits} GPUs on order. `)
        : arrived ? say(`Получено ${arrived} GPU. `,`${arrived} GPUs just arrived. `) : '';
      return answer(missing ? say(`Дефицит стоит ${usd(r.loss)} выручки`, `Capacity limits put ${usd(r.loss)} at risk`)
        : say(`Сейчас в работе ${fleet} GPU`, `Your fleet has ${fleet} GPUs`),
        pipeline + say(`За новый GPU заплатишь ${usd(r.market.unit)} сейчас, получишь в М${n+2}.`,
          `Pay ${usd(r.market.unit)} per GPU now for delivery in M${n+2}.`));
    }
    case 'input':
    case 'output': {
      const rate = r.d[key], high = rate > 100*r.market.index;
      const name = key==='input' ? say('Цена входящих токенов','Input price') : say('Цена исходящих токенов','Output price');
      const baseline=s.policy[key];
      const position=say(`Твой тариф ${rate}%, рынок ${market} от стартовой цены.`,
        `You charge ${rate}% of the launch rate. The market is at ${market}.`);
      return answer(name + say(high?' выше рынка':' на уровне рынка или ниже',high?' is above market':' is at or below market'),
        position+(rate===baseline
          ? say(' Что выгоднее — больше заказов или выше выручка на задачу?',
            ' Which pays more, higher volume or more revenue per task?')
          : say(` Прежний тариф — ${baseline}%.`,` Your previous rate was ${baseline}%.`)));
    }
    case 'portfolio':
      return answer(say('Ошибки занимают время GPU','Retries use GPU time'),
        say(`${jobs} повторов за месяц по прогнозу. Lite дешевле. Pro чаще решает задачу с первого раза.`,
          `Expect ${jobs} retries this month. Lite costs less per call. Pro gets more answers right on the first try.`));
    case 'loan':
      return answer(title,say(`Клиенты должны ${usd(totalOf(s.receivable,x=>x))}. В конце месяца на счёте будет ${usd(r.cash)}. Кредит стоит 1% в месяц.`,
        `Customers owe you ${usd(totalOf(s.receivable,x=>x))}. Projected closing cash is ${usd(r.cash)}. Borrowing costs 1% a month.`));
    case 'batchDeal':
      return answer(say('Скидка за гибкий срок','A discount for flexible deadlines'),
        say(`Обработка данных занимает ${rateText(ratio(r.segments[4].hours,r.hours),0)} времени GPU. Клиенты готовы ждать сутки.`,
          `Batch jobs take ${rateText(ratio(r.segments[4].hours,r.hours),0)} of GPU time. Customers can wait up to a day.`));
    case 'sales':
      return answer(say('Каких клиентов привлечь?', 'Who could use your spare capacity?'),
        say(`Свободно ${idle} мощности. Отдел продаж привлечёт клиентов, но зарплату придётся платить каждый месяц.`,
          `${idle} of capacity is idle. A sales team can bring in customers and adds a monthly payroll cost.`));
    case 'deal':
      return answer(title,say(`В среднем свободно ${idle} мощности. У клиента с контрактом будет приоритет даже в часы пик.`,
        `${idle} of capacity is idle. A contract gives one customer priority even at peak times.`));
    case 'service':
      return answer(say('Сколько GPU оставить в резерве?', 'How much capacity should you hold back?'),
        say(`За задержки ты компенсируешь клиентам ${usd(r.credits)} по прогнозу. Резерв сокращает ожидание.`,
          `You expect to credit customers ${usd(r.credits)} for slow responses. Spare capacity cuts wait times.`));
    default: return answer(title,detail);
  }
}

// Both tabs address the same operating question. Historical facts are
// dated, while live quantities follow all edits to this month's plan.
export function sharedCase(s,agenda,r,fallback,prior) {
  const {issue,primary,secondary}=agenda, n=r.month;
  const last=s.history.at(-1);
  const answer=(headline,reason)=>({headline,reason});
  const bill=usd(cloudBill(r)), idle=rateText(1-r.utilization,0);
  const lost=usd(r.loss), market=rateText(r.market.index,0);
  const lease=m=>totalOf(s.leases,x=>x.end===m?x.units:0);
  const timing=say(`Покупка с поставкой в М${n+2}. Аренда на год с этого месяца.`,
    `Buy now for delivery in M${n+2}, or lease for a year starting today.`);
  switch(issue) {
    case 'salesReturn': {
      const actual = prior && prior.month === last.month - 1
        ? last.profit - step(prior, {...last.d, sales:0}).report.profit : null;
      const effect = actual == null ? '' : say(` Вклад в прибыль ${signed(actual)} по сравнению с тем же месяцем без отдела.`,
        ` Net income impact vs. the same month without the team · ${signed(actual)}.`);
      return answer(say('Окупается ли отдел продаж?', 'Is the sales team paying for itself?'),
        say(`М${last.month} · расходы на продажи ${usd(last.commercial)}.`,`M${last.month} · sales payroll ${usd(last.commercial)}.`) + effect);
    }
    case 'outcomes':
      return answer(say('За что выставлять счёт?', 'What should you bill for?'),
        say(`За два месяца выручка снизилась с ${usd(s.history.at(-3).revenue)} до ${usd(last.revenue)}. Какая модель выгоднее, если клиент платит за результат?`,
          `Sales fell from ${usd(s.history.at(-3).revenue)} to ${usd(last.revenue)} in two months. Which model earns more if you bill per successful task?`));
    case 'returned':
      return answer(say(`Вернули ${agenda.returned} GPU из аренды`,`A lease on ${agenda.returned} GPUs just ended`),
        say(`Облако · ${usd(cloudBill(last))} в М${n-1}, прогноз ${bill}. Упущенная выручка при этом лимите — ${lost}.`,
          `Cloud bill · ${usd(cloudBill(last))} in M${n-1}, ${bill} forecast. At this cap, lost sales total ${lost}.`));
    case 'crowding': {
      const segment = r.segments.reduce((a,b)=>a.loss>b.loss?a:b);
      return answer(say('Какие заказы займут GPU?', 'Which jobs get the GPUs?'),
        r.loss < 1 ? say('Теперь мощности хватает. Сравни маржу и расходы на резерв.', 'Capacity now covers demand. Check contribution against standby costs.')
          : say(`Больше всего отказов по выручке в сегменте «${t(segment.id)}» · ${usd(segment.loss)}. Сколько останется после оплаты облака?`,
            `${t(segment.id)} has the most sales at risk · ${usd(segment.loss)}. How much would you keep after paying for cloud capacity?`));
    }
    case 'fleetBill':
      return answer(say('На сколько времени нужны GPU?', 'How long do you need the GPUs?'),
        say(`Облако · ${usd(cloudBill(last))} в М${n-1}, прогноз ${bill}. Аренда обойдётся в ${usd(720*r.market.rent)} за GPU в месяц на год.`,
          `Cloud spend · ${usd(cloudBill(last))} in M${n-1}, ${bill} forecast. A one-year lease costs ${usd(720*r.market.rent)} per GPU per month.`));
    case 'yieldNow':
      return answer(say('Сколько приносит час GPU?', 'What does each GPU-hour earn?'),
        say(`Маржа за час · ${usd(last.cmHour,2)} в М${n-1}, прогноз ${usd(r.cmHour,2)}. У длинной задачи больше счёт, но она дольше занимает GPU.`,
          `Contribution per hour · ${usd(last.cmHour,2)} in M${n-1}, ${usd(r.cmHour,2)} forecast. Longer jobs can pay more per job and less per hour.`));
    case 'checkCost':
      return answer(say('Кто платит за проверку?', 'Who pays for verification?'),
        say(`Расходы на проверки · ${usd(last.verification)} в М${n-1}, прогноз ${usd(r.verification)}. В цепочках проверяем шаги даже при оплате за токены.`,
          `Checks cost ${usd(last.verification)} in M${n-1}. Forecast · ${usd(r.verification)}. Agent steps still need checks under token billing.`));
    case 'shortMix':
      return answer(say('Сколько приносит короткий запрос?', 'What do short requests earn?'),
        say(`Маржинальная прибыль коротких запросов · ${usd(last.products.scale.cm)} в М${n-1}, прогноз ${usd(r.products.scale.cm)}. Скидка затронет и текущие заказы.`,
          `Short requests contributed ${usd(last.products.scale.cm)} in M${n-1}. Forecast · ${usd(r.products.scale.cm)}. A discount also applies to existing orders.`));
    case 'yield':
      return answer(say('GPU заняты, а час приносит меньше','Busy GPUs, lower margins'),
        say(`Маржа за GPU·ч снизилась с ${usd(agenda.hourly,2)} в среднем за три месяца до ${usd(last.cmHour,2)} в М${n-1}. Сравни цену и затраты на задачу.`,
          `Contribution per GPU-hour fell from a three-month average of ${usd(agenda.hourly,2)} to ${usd(last.cmHour,2)} in M${n-1}. Check pricing and cost per job.`));
    case 'quality':
      return answer(t(r.segments[agenda.hot].id)+say(' · новые требования',' · new accuracy requirements'),
        say(`С первой попытки модель проходит отбор для ${rateText(r.segments[agenda.hot].coverage,0)} заказов с порогом точности. Обычные заказы остаются.`,
          `First-pass accuracy qualifies you for ${rateText(r.segments[agenda.hot].coverage,0)} of screened jobs. Regular orders remain open.`));
    case 'due':
      return answer(say(`В конце М${n} вернёшь ${lease(n)} GPU`,`You return ${lease(n)} GPUs after M${n}`),
        secondary==='sales'
          ? say(`Свободно ${idle} мощности. Хватит ли GPU для новых клиентов?`,
              `You have ${idle} capacity to spare. How much will you need if you win new customers?`)
          : say('Аренду оплачиваешь весь год. В облаке платишь за резерв и за часы работы.','A lease locks in a year of payments. Cloud backup costs a standby fee plus usage.'));
    case 'lead':
      return answer(say(`В конце М${n+1} вернёшь ${lease(n+1)} GPU`,`You return ${lease(n+1)} GPUs after M${n+1}`),timing);
    case 'transit': {
      const incoming=totalOf(s.fleet,x=>x.start===n+1?x.units:0);
      return answer(say(`В М${n+1} прибудут ${incoming} GPU`,`${incoming} GPUs arrive in M${n+1}`),
        say(`До поставки остался месяц. Во что обойдётся покрыть пик облаком или перенести нагрузку на ночь?`,
          'One month to bridge. What would it cost to cover the peak in the cloud or shift work overnight?'));
    }
    case 'fleet':
    case 'hardware':
      return answer(issue==='fleet'
        ? say(`Облако в М${n} · прогноз ${bill}`,`M${n} cloud bill · ${bill} forecast`)
        : say(`Новые GPU · ${usd(r.market.unit)}`,`New GPUs · ${usd(r.market.unit)}`),timing);
    case 'peak':
    case 'queue':
      return answer(r.loss>=1 ? say(`Прогноз потерь выручки ${lost}`,`${lost} in sales at risk`)
        : say('По прогнозу мощности хватает','Capacity covers forecast demand'),
        issue==='peak'
          ? say('Ночью есть запас. Облако стоит денег, а скидку получат и постоянные ночные клиенты.',
              'There’s room overnight. Cloud backup costs money, but a discount also cuts the price for existing night customers.')
          : primary==='burst' ? say('Облако гибче. За арендованные GPU придётся платить весь год.',
            'Cloud capacity is flexible. A lease commits you for a full year.')
          : say('Можно добавить GPU или изменить тариф. Как это скажется на числе заказов и прибыли?',
            'Add capacity or change prices. What happens to order volume and profit?'));
    case 'lost':
    case 'customers':
      if (issue==='lost') return answer(say('Как вернуть заказы?', 'What would bring customers back?'),
        secondary==='project' ? say('Тариф можно изменить сразу. Обновление моделей займёт два месяца.',
          'You can reprice today. A model upgrade takes two months.') :
          say('Что важнее для клиента — цена токена или число попыток до верного ответа?',
            'What matters more to a customer, the token price or the number of retries?'));
      return answer(say(`Выручка · ${usd(last.revenue)} в М${n-1}, прогноз ${usd(r.revenue)}`,
            `Revenue · ${usd(last.revenue)} in M${n-1}, ${usd(r.revenue)} forecast`),
        say(`Рыночная цена ${market} от стартовой. Твой тариф на ${primary==='input'?'входящие':'исходящие'} токены — ${r.d[primary]}%. Сколько стоит привлечь клиентов?`,
          `Market rates are at ${market} of launch prices. Your ${primary==='input'?'input':'output'} rate is at ${r.d[primary]}%. What would it cost to win new customers?`));
    case 'release':
      return answer(say(`На рынке появились модели V${r.market.version+1}`,`V${r.market.version+1} models are available`),
        say('Обновление займёт два месяца. Выбор между Lite и Pro влияет на ошибки и расходы уже сейчас.',
          'An upgrade takes two months. Your mix of Lite and Pro affects errors and costs today.'));
    case 'growth':
    case 'idle':
      return answer(say(`Свободно ${idle} мощности`,`${idle} of capacity is idle`),
        secondary==='deal'
          ? say('Можно искать клиентов или взять контракт. По контракту клиенту гарантирован приоритет в пик.',
              'You can pursue new customers or sign a contract. Contract work gets priority at peak times.')
          : say('Сравни затраты на продажи с выручкой, которую потеряешь на старых заказах при снижении цены.',
            'Compare the cost of sales staff with the revenue a price cut would sacrifice on existing orders.'));
    case 'checks':
      return answer(say(`Проверок на задачу · ${last.market.industry.checks} → ${r.market.industry.checks}`,
        `Checks per task · ${last.market.industry.checks} → ${r.market.industry.checks}`),
        say('При оплате за успех ты берёшь на себя стоимость проверок и повторных попыток.',
            'If you bill for successful tasks, you cover the cost of verification and retries.'));
    case 'bill':
      return answer(say(`Облако · ${usd(cloudBill(last))} → ${bill}`,`Cloud · ${usd(cloudBill(last))} → ${bill}`),
        secondary==='project' ? say(`М${n-1} и прогноз М${n}. Скидка действует сразу, разработке нужно время.`,
          `M${n-1} vs M${n} forecast. Discounts take effect now. Engineering takes time.`) :
          say('Скидка сдвигает часть заказов на ночь. Лимит облака определяет, сколько заказов поместится в пик.',
            'Discounts shift work overnight. Your cloud limit determines how much peak demand you can serve.'));
    case 'batch':
    case 'discount':
      return answer(say(`Скидки за месяц · прогноз ${usd(r.nightRebate+r.batchDiscount)}`,
        `Forecast discounts · ${usd(r.nightRebate+r.batchDiscount)}`),
        say('Новые заказы заполняют простой. Сколько выручки уступаешь тем, кто и так купил бы по полной цене?',
          'New orders fill idle time. How much revenue do you give up on work you could sell at full price?'));
    default: return fallback;
  }
}


// The balance is cash, not earnings. Link straight to the matching period.
export function cashTiming(s,r,closed=false) {
  const move = r.cash - s.cash;
  const unusual = r.profit*move < 0 || r.cash < 0;
  if (!unusual && r.month>1) return '';
  const flows = [
    [-r.deltaAR, r.deltaAR>0 ? say('Рост долга клиентов','New receivables') : say('Оплата счетов','Collections')],
    [-r.capex,t('capex')],[r.loan,t('loan')],[r.dep,t('dep')]
  ].sort((a,b)=>Math.abs(b[0])-Math.abs(a[0]));
  const [amt,cause] = flows[0];
  const why = amt===-r.deltaAR && r.deltaAR>0
    ? r.month===1 ? say(`клиенты заплатят ${usd(r.ar)} в М2–3`,`customers pay ${usd(r.ar)} in M2–3`)
      : say(`клиенты должны ещё ${usd(r.deltaAR)}`,`customers owe you ${usd(r.deltaAR)} more`)
    : cause + ' ' + signed(amt);
  return `<button type="button" class="cash-timing" data-drill="cash" ${closed?'data-closed':''}>${say('Деньги','Cash')} ${signed(move)} · ${why} ↗</button>`;
}

// Revenue = tasks served × revenue per task. Price, mix and credits all
// affect yield. Hold yield fixed first, then apply the new yield at the
// actual volume. This remains exact even if the new plan serves no tasks.
export function priceBridge(r,base) {
  const volume=base.filled ? (r.filled-base.filled)*base.revenue/base.filled : 0;
  const yieldChange=r.revenue-base.revenue-volume;
  const expense=(r.revenue-base.revenue)-(r.profit-base.profit);
  return {volume,yieldChange,expense};
}

export function businessPreview(s,r,key,base) {
  if ((key==='input'||key==='output') && r.d[key]!==base.d[key] && base.filled>0) {
    const {volume,yieldChange,expense}=priceBridge(r,base);
    return `<div class="live-bill">${say('Вклад тарифа в прибыль','Rate impact on net income')} · M${r.month}<br>${say('Объём','Volume')} ${signed(volume)} · ${say('Тариф и состав заказов','Price and mix')} ${signed(yieldChange)} · ${expense>0?say('Рост затрат и налогов','Higher costs and tax'):say('Экономия на затратах и налогах','Cost and tax savings')} ${signed(-expense)}</div>`;
  }
  if (key==='burst') {
    if(r.d.burst!==base.d.burst) {
      return `<div class="live-bill">${say('К плану','Vs plan')} · ${say('выручка','revenue')} ${signed(r.revenue-base.revenue)} · ${say('за облако','cloud bill')} ${expenseDelta(cloudBill(r)-cloudBill(base))}</div>`;
    }
    return `<div class="live-bill">${say('Облако','Cloud bill')} <b>${usd(cloudBill(r))}</b> · ${say('из них за готовность','incl. standby')} ${usd(r.standby)}</div>`;
  }
  if(key==='billing'){
    return `<div class="live-bill">${r.d.billing
      ? say('За проверяемые задачи клиент платит только при успехе. Остальные оплачивает по токенам.', 'You cover retries on verified work. Other tasks still bill by the token.')
      : say('Клиент платит за каждую попытку. Если брать плату за результат, повторные попытки оплачиваешь ты.', 'Your customer pays for each attempt. With success fees you pay for retries.')}</div>`;
  }
  if(key==='project' && r.d.project) {
    const [cost,time,fee]=PROJECTS[Object.keys(PROJECTS)[r.d.project-1]];
    const change=[
      say('Повторяющийся текст можно не обрабатывать заново, но кеш занимает память.', 'Reuse identical input to save compute at the cost of memory.'),
      say('GPU обрабатывают несколько запросов разом. Ответ приходит на 90 мс позже.', 'GPUs handle requests together. Customers wait an extra 90 ms.'),
      say('Сжатая модель быстрее, но чаще ошибается.', 'Smaller models run faster but make more mistakes.'),
      say('Малая модель предлагает продолжение, большая проверяет. Выигрыш зависит от предсказуемости текста.', 'A smaller model drafts text for the larger one to check. Predictable text saves the most time.'),
      say('Ответы точнее и короче. На токен уходит на 12% больше вычислений.', 'Answers get shorter and more accurate. Each token takes 12% more compute.')
    ][r.d.project-1];
    return `<div class="live-bill"><b>${usd(cost)} ${say('сейчас','now')} · ${say('с','from')} M${r.month+time} ${usd(fee)}${say('/мес.','/mo')}</b><br>${change}</div>`;
  }
  if(key==='night' && r.d.night)
    return `<div class="live-bill">${say('Перенос','Shifted')} ${millionJobs(r.moved)} · ${say('новые задачи','new tasks')} ${millionJobs(r.added)}</div>`;
  return '';
}

export function decisionResult(r,base,edits) {
  if(!edits.length || !base) return '';
  const key = edits.length===1 && edits[0].key;
  const sales = r.revenue-base.revenue;
  const bill = cloudBill(r)-cloudBill(base);
  if (key==='burst' || key==='night') {
    const part = key==='night'
      ? say(`При скидке ${r.d.night}% ночью перенесено ${millionJobs(r.moved)} задач, новых ${millionJobs(r.added)}.`,`At ${r.d.night}% off, ${millionJobs(r.moved)} tasks shifted and ${millionJobs(r.added)} were new.`)
      : Math.abs(r.filled-base.filled)<.000001 ? say('Число обслуженных задач не изменилось.','You served the same number of tasks.') : say(`Изменение числа задач ${signedJobs(r.filled-base.filled)}.`,`Change in tasks served ${signedJobs(r.filled-base.filled)}.`);
    return `${part} ${say('К прежнему плану','Vs. previous plan')} · ${say('выручка','revenue')} ${signed(sales)}, ${say('облако','cloud bill')} ${expenseDelta(bill)}.`;
  }
  if (key==='project') {
    const [,time]=PROJECTS[Object.keys(PROJECTS)[r.d.project-1]];
    return say(`Расходы на разработку ${usd(r.research)}. Запуск в М${r.month+time}.`,
      `You spent ${usd(r.research)} on development. Launch is scheduled for M${r.month+time}.`);
  }
  if(key==='buy')return say(`Оплачено ${usd(r.capex)}. ${r.d.buy} GPU поступят в М${r.month+2}.`,`You paid ${usd(r.capex)}. ${r.d.buy} GPUs arrive in M${r.month+2}.`);
  const driver=factors(base,r).sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta))[0];
  if(Math.abs(driver.delta)<.5) return say('В этом месяце доходы и расходы не изменились.','Revenue and expenses were unchanged this month.');
  return say('К прежнему плану','Vs. previous plan')+' · '+t(driver.key)+' '+(driver.key==='revenue'?signed(driver.delta):expenseDelta(-driver.delta));
}
function signedJobs(n){return (n>0?'+':'')+millionJobs(n);}

// Profit bridge: the middle point retains the opening policy, while allowing
// demand, rivals and past commitments to evolve. The residual is not all "luck".
export function incomeBridge(prev,r,base,edits) {
  if (!prev) return '';
  const old = edits.length && base ? base : r;
  const driver=factors(prev,old).sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta))[0];
  return `<div class="income-bridge"><b>${say('Как изменилась прибыль','Net income since last month')}</b>
    ${lineItem('M'+prev.month,usd(prev.profit,0))}
    ${lineItem(say('Рынок и прежние решения','Market and prior decisions'),signed(old.profit-prev.profit))}
    ${lineItem(say('Новые решения','New decisions'),signed(r.profit-old.profit))}
    ${lineItem('M'+r.month,usd(r.profit,0))}
    <p>${say('Основное изменение при прежнем плане','Largest change before new decisions')} · ${t(driver.key)} ${(driver.key==='revenue'?signed(driver.delta):expenseDelta(-driver.delta))}.</p></div>`;
}

export function continuity(s,r,key) {
  const jobs=s.projects.filter(x=>x.start>r.month).map(x=>[x.start,shortProject(x.name),'project']);
  for(const x of s.fleet)if(x.start>r.month && x.start>1)jobs.push([x.start,`+${x.units} GPU`,'buy']);
  for(const x of s.leases)if(x.end>=r.month && x.end<=r.month+2)jobs.push([x.end,say(`Конец аренды ${x.units} GPU`,`${x.units} GPUs due back`),'rent']);
  if(s.deal && s.deal.end>=r.month)jobs.push([s.deal.end,say('Конец контракта','Contract ends'),'deal']);
  const item=jobs.filter(([m,,k])=>m<=36 && (s.serviceMode || k!==key || k==='project')).sort((a,b)=>a[0]-b[0])[0];
  if(!item)return '';
  const [m,name,k]=item;
  const link = k==='rent' ? 'data-pick="rent"' : k==='deal' ? 'data-drill="unit"' : 'data-drill="investments"';
  return `<button type="button" class="commitment" ${link}>${name} · M${m} ↗</button>`;
}
