// Views of the current plan. No new state, hidden draws or price assumptions.
import { t } from '../../../../shared/i18n.js';
import { num } from '../../../../shared/format.js';
import { PROJECTS, START, totalOf, ratio } from '../model/config.js';
import { step } from '../model/engine.js';
import { factors } from '../model/analysis.js';
import { say, usd, signed, rateText, lineItem } from './render.js';
import { hallScene } from './center.js';

const cloudBill = r => r.standby + r.cloudCost;
// Cost increases have the opposite effect on profit from revenue increases.
const expenseDelta = n => `<span class="${n < 0 ? 'up' : n > 0 ? 'down' : 'neutral'}">${n > 0 ? '+' : ''}${usd(n)}</span>`;
const millionJobs = n => num(n,Math.abs(n)>0 && Math.abs(n)<.05?3:1) + say(' млн','M');
const shortProject = name => ({
  batch:say('Группировка','Batching'), cache:say('Кеш','Cache'), quant:say('Сжатие','Quantization'),
  draft:say('Черновая модель','Draft model'), upgrade:say('Обновление','Upgrade')
})[name];

export function openingCase(s,r) {
  const count = r.owned + r.rented;
  const fixed = r.rentCost + r.payroll;
  const day = r.windows[2];
  const problem = day.loss >= 1
    ? say(`Днём мощности не хватает. Даже с ${r.d.burst} дополнительными GPU из облака можно потерять ${usd(day.loss)} выручки за месяц.`,
      `Even with ${r.d.burst} extra GPUs in the cloud, you could lose ${usd(day.loss)} in daytime orders this month.`)
    : say(`На случай пика ты держишь в облаке ещё ${r.d.burst} GPU. Плата за готовность ${usd(r.standby)}. Время работы оплачиваешь отдельно.`,
      `You can call on ${r.d.burst} extra GPUs at peak times. The cloud provider charges ${usd(r.standby)} for standby, plus usage.`);
  return `<section class="briefing opening">
    <div class="panorama" aria-hidden="true">${hallScene(r,2,'open-day')}${hallScene(r,0,'open-night')}</div>
    <div class="brief-text">
    <h1>${t('welcomeTitle')}</h1>
    <p>${t('welcomeRole')}</p>
    <p>${say(`Запросы обрабатывают ${count} графических процессора (GPU). Половину ты арендуешь. Аренда и зарплаты — <b>${usd(fixed)} в месяц</b> даже при простое.`,
      `You run the models on ${count} graphics processors (GPUs). You lease half of them. Payroll and leases alone cost <b>${usd(fixed)} a month</b>, even when demand is low.`)}</p>
    <div class="resources">
    <div><b>${usd(s.cash)}</b>${say('на счёте','cash')}</div>
    <div><b>${usd(START)}</b>${say('стоимость компании','equity value')}</div></div>
    <p>${t('welcomeGoal')}</p>
    <div class="mission"><p>${problem}</p></div>
    <button class="btn primary" data-action="start">${t('welcomeStart')} →</button>
    <div class="opening-note">${say('Один ход — месяц. Можно принять несколько решений.', 'Each turn lasts a month. You can change more than one setting.')}</div></div></section>`;
}

// This question is about a constraint in the inherited business. Keep its
// reference point fixed while the player edits the plan below it.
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
      const local = step(s,{burst:0},true).report;
      const title = missing ? say('В пик не хватает GPU', 'Peak demand exceeds capacity')
        : say('Сколько платить за запас?','What is backup capacity worth?');
      if (missing && n===1) return answer(title,
        say(`Без облака можно потерять ${usd(local.loss)} выручки. Взять ещё GPU на часы пик или перенести заказы на ночь?`,
          `Without cloud backup, you could lose ${usd(local.loss)} in orders. Rent extra GPUs at peak times or shift work overnight?`));
      const issue = local.loss >= 1
        ? say(`Без облака под угрозой ${usd(local.loss)} выручки. За доступ к GPU платишь даже при простое.`,
          `Without cloud GPUs you’d turn away ${usd(local.loss)} in orders. A higher limit raises the standby fee.`)
        : say(`По прогнозу хватит ${fleet} GPU. Дополнительные GPU за ${charge} страхуют от скачка спроса.`,
          `Your ${fleet} GPUs can handle the forecast. Cloud backup costs ${charge} and covers demand spikes.`);
      return answer(title,issue);
    }
    case 'night': {
      const extra = r.windows[0].base + r.windows[0].held < r.capacity*.95;
      return answer(extra ? say('Ночью есть свободные GPU','Spare capacity overnight') : say('Ночные мощности на пределе','Nights are near capacity'),
        prev && cloudBill(prev)>1
          ? say(`В М${n-1} облако стоило ${usd(cloudBill(prev))}. Если перенести отчёты на ночь, в пик понадобится меньше GPU. Скидку получат все ночные клиенты.`,
            `You paid ${usd(cloudBill(prev))} for cloud capacity in M${n-1}. Moving reports overnight frees up GPUs at peak times. All overnight customers get the discount.`)
          : say('Чат ждать не может, а отчёты можно перенести. Скидку получат и те, кто уже заказывает ночью.',
            'Live chats can’t wait. Reports can run later. Existing night customers get the discount too.'));
    }
    case 'project':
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
        say(`В работе ${fleet} GPU. За каждый новый платишь ${usd(720*r.market.rent,0)} в месяц. Аренда начнётся сразу и продлится год.`,
          `You have ${fleet} GPUs. A new lease starts now at ${usd(720*r.market.rent,0)} per GPU per month for a year.`));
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
      return answer(name + say(high?' выше рынка':' на уровне рынка или ниже',high?' is above market':' is at or below market'),
        say(`Твой тариф ${rate}%, рынок ${market} от стартовой цены. ${high?'Снижение цены может вернуть заказы.':'При росте цены часть клиентов уйдёт.'}`,
          `You charge ${rate}% of the launch rate. The market is at ${market}. ${high?'A price cut could win customers back.':'A price increase could cost you customers.'}`));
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

export function businessPreview(s,r,key,base) {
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
  const item=jobs.filter(([m,,k])=>m<=36 && (k!==key || k==='project')).sort((a,b)=>a[0]-b[0])[0];
  if(!item)return '';
  const [m,name,k]=item;
  const link = k==='rent' ? 'data-pick="rent"' : k==='deal' ? 'data-drill="unit"' : 'data-drill="investments"';
  return `<button type="button" class="commitment" ${link}>${name} · M${m} ↗</button>`;
}
