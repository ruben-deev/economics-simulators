// Present only closed results. A rematch carries a prefix of the original
// journal, never a forecast of the remainder or the optimizer's suggestion.
import { t } from '../../../../shared/i18n.js';
import { num } from '../../../../shared/format.js';
import { hashSeed } from '../../../../shared/rng.js';
import { newLab, newExchange, step } from '../model/engine.js';
import { benchmark } from '../model/lab.js';
import { turningPoint, investmentEffect, valueBridge } from '../model/analysis.js';
import { say, usd, signed, rateText, valueName } from './render.js';

export const currentLab = s => s.lab && !s.legacy11;
const gpuCount = r => r.owned + r.rented;
const runSize = s => s.history.at(-1).equityValue;
const fullAmount = x => usd(Math.round(x),0);
const routeName = d => ['Lite','Lite → Pro','Pro','Lite + Pro'][d.portfolio];

export function companyProfile(s) {
  const r = s.history.at(-1), d = r.d;
  const lead = r.segments.reduce((a,b)=>a.revenue>=b.revenue?a:b);
  const chain = r.products.chain;
  const runs = chain?.revenue > r.revenue*.3 && chain.revenue > 0;
  let name = say('Облачный API','Inference API');
  if (runs) name = say('Агентная платформа','Agent platform');
  else if (d.effort && r.products.reason?.revenue > 0)
    name = routeName(d) + say(' с обдумыванием',' with reasoning');
  else if (lead.id==='bulk' && lead.revenue>0) name=say('Пакетная обработка','Batch inference');
  else if (lead.revenue>0) name = {
    corp:say('Корпоративный API','Enterprise API'),dev:say('API для разработчиков','Developer API'),
    live:say('Интерактивный API','Low-latency API'),agent:say('API для агентов','Agent API')
  }[lead.id] || name;
  const focus = runs ? say(`Цепочки из ${d.agent} шагов`,`${d.agent}-step workflows`)
    : d.effort && r.products.reason?.revenue>0 ? say('На обдумывание до ','Reasoning budget · ')+num(d.effort)+say(' токенов',' tokens') : routeName(d);
  return {r,name,focus,lead,runs};
}

export function rematchChoice(s) {
  const h=s.history;
  if(s.foundry){
    const {error,win}=turningPoint(s);
    const x=error||win;
    if(s.cash<0){
      const month=Math.max(1,(error?.month||s.month)-1);
      const lost=h.at(-1);
      return {month,key:'cash',prompt:say(`В М${s.month} не хватило ${usd(-s.cash)}. Платежи за аренду и облако в этом месяце составили ${usd(lost.cloudCost+lost.rentCost+lost.standby)}. Сможешь сохранить компанию до продажи?`,
        `You ran short by ${usd(-s.cash)} in M${s.month}. Leases and cloud use cost ${usd(lost.cloudCost+lost.rentCost+lost.standby)} that month. Can you keep the business running through M36?`)};
    }
    if(x){
      const a=x.points[0],b=x.points.find(p=>p.month===x.reversal)||x.points.at(-1);
      const project=x.key==='project',price=['input','output','batchDeal','night'].includes(x.key);
      const name=project?valueName(x.key,x.after):t(x.key)+' · '+valueName(x.key,x.after);
      const label='M'+x.month+' · '+name;
      const diff=say('Эффект на прибыль','Profit impact')+' · '+usd(a.profit)+
        (a.month!==b.month?' → '+usd(b.profit)+' (M'+b.month+')':'')+'.';
      let challenge=say('Как изменится бизнес при другом составе заказов?','Could a different workload mix beat this result?');
      if(project){
        const ship=s.projects.find(p=>p.ordered===x.month).start;
        const actual=ship>s.month?say('До продажи проект не запустился.','The release missed the exit.'):
          say('Запуск в М'+ship+'. Эффект на денежный поток к продаже '+usd(x.fcf)+'.','Launched in M'+ship+'. Cumulative free cash flow impact '+usd(x.fcf)+'.');
        return {key:x.key,month:x.month,prompt:label+'. '+actual+' '+say('Как иначе распорядиться временем команды?','What else could your team have shipped?')};
      }
      if(price||x.key==='burst'){
        const bill=Math.abs(b.cloud)>500?say(' Разница в счёте за облако ',' Cloud bill difference ')+usd(b.cloud)+'.':'';
        challenge=bill+say(' Как совместить тариф и лимит облака?',' How would you pair pricing with a cloud limit?');
      }else if(['rent','buy','service'].includes(x.key)){
        challenge=say('Когда стоило добавить мощность и на какой срок?','When would you add capacity, and for how long?');
      }else if(['effort','portfolio','compression','agent'].includes(x.key)){
        challenge=say('На какие задачи ты потратишь эти GPU-часы во второй раз?','Which jobs would you spend those GPU hours on this time?');
      }
      const revisit=x.reversal&&error&&!['rent','buy','deal','loan'].includes(x.key);
      return {key:x.key,month:revisit?x.reversal:x.month,prompt:label+'. '+diff+' '+challenge};
    }
    const peak=h.reduce((best,row)=>best.loss>row.loss?best:row);
    return {key:'fleet',month:peak.loss>1000?Math.max(1,peak.month-2):1,prompt:peak.loss>1000?
      say('В М'+peak.month+' не хватило мощности для заказов на '+usd(peak.loss)+'. Какую их часть стоило обслужить?',
        'In M'+peak.month+' capacity constraints cost you '+usd(peak.loss)+' in sales. How much was worth serving?'):
      say('Тот же рынок и другие решения с первого месяца.','Same market, different choices from month one.')};
  }
  const fork=(month,key,ru,en)=>({month,key,prompt:say(ru,en)});
  if(s.cash<0) return fork(Math.max(1,s.month-3),null,
    `Сможешь пройти М${s.month} без вынужденной продажи?`,
    `Can you make it through M${s.month} without a forced sale?`);
  const chain=h.find(x=>x.d.agent>1);
  if(chain && h.at(-1).d.agent>1) return fork(chain.month,'agent',
    'Сможешь обойти свой результат без цепочек, на отдельных вызовах API?',
    'Can you beat this valuation with individual API calls instead of workflows?');
  const think=h.find(x=>x.d.effort);
  if(think && h.at(-1).d.effort) return fork(think.month,'effort',
    'Сможешь продать компанию дороже, если модели отвечают сразу?',
    'Can you sell for more with direct answers and no reasoning budget?');
  const pro=h.find(x=>x.d.portfolio);
  if(pro && h.filter(x=>x.d.portfolio).length>=3)return fork(pro.month,'portfolio',
    'Сможешь превзойти этот результат только на Lite?', 'Can you beat this result running Lite alone?');
  const rent=h.find(x=>x.d.rent);
  if(rent && h.some(x=>x.rented>x.owned))return fork(rent.month,'rent',
    'Что будет со стоимостью компании, если обойтись без годовой аренды?',
    'Can you beat this valuation without annual leases?');
  const dip=h.reduce((a,b)=>a.equityValue>b.equityValue?a:b);
  if(dip.month<s.month-1 && dip.equityValue>runSize(s)*1.25)return fork(dip.month+1,null,
    `После М${dip.month} компания потеряла ${usd(dip.equityValue-runSize(s))} стоимости. Удержишь её на пике?`,
    `Equity fell ${usd(dip.equityValue-runSize(s))} after M${dip.month}. Can you keep it near the peak?`);
  return fork(1,null,'Тот же рынок и восемь GPU на старте. Какую компанию построишь теперь?',
    'Same market, same eight GPUs. What would you build this time?');
}

// Select a different opening, using only prices and estimates available in
// M1. Never step the new company beyond its opening forecast.
const marketSamples = new WeakMap();
export function anotherMarket(s) {
  if(!marketSamples.has(s)){
    const open=s.exchange?newExchange:newLab;
    const start = step(open(s.seed),{},true).report;
    let option;
    for(let i=0;i<5;i++){
      const code=hashSeed('next-market/'+s.seed+'/'+i).toString(36).toUpperCase();
      if(code===s.seed)continue;
      const r=step(open(code),{},true).report;
      const spread=Math.abs(r.market.spot-start.market.spot)/start.market.spot;
      if(!option||spread>option.spread)option={code,spread,old:start.market.spot,price:r.market.spot,loss:r.loss};
    }
    marketSamples.set(s,option);
  }
  const m=marketSamples.get(s);
  const {lead,runs,r}=companyProfile(s);
  const idea=s.foundry&&lead.id==='live'&&!runs?say('Длинные задачи для агентов','Long-running agent workflows'):runs||r.d.effort||lead.id==='agent'
    ?say('Массовый API на Lite','High-volume Lite API')
    :lead.id==='bulk'?say('API для интерактивных приложений','Low-latency inference')
    :say('Облако для пакетных задач','Batch inference service');
  return {...m,idea,terms:say(`Час облака на старте стоит ${usd(m.price,2)} вместо ${usd(m.old,2)}. Без облака под угрозой ${usd(m.loss)} выручки за М1.`,
    `Cloud GPUs start at ${usd(m.price,2)}/h, versus ${usd(m.old,2)} here. M1 sales at risk without backup · ${usd(m.loss)}.`)};
}

function cashCause(r){
  const reason=[
    [r.capex,say('На покупку GPU ушло ','GPU purchases used ')],
    [r.deltaAR,say('Долг клиентов вырос на ','Uncollected bills grew by ')],
    [-r.loan,say('На погашение кредита ушло ','Debt repayment used ')],
    [-r.profit-r.dep,say('Убыток без амортизации составил ','Loss excluding depreciation reached ')]
  ].sort((a,b)=>b[0]-a[0])[0];
  return say(`В М${r.month} не хватило ${fullAmount(-r.cash)}. `,`Cash fell ${fullAmount(-r.cash)} short in M${r.month}. `)+
    (reason[0]>0?reason[1]+usd(reason[0])+'.':'');
}

export function companyStory(s,impacts,origin){
  const {r,lead,runs}=companyProfile(s),h=s.history;
  const peak=h.reduce((a,b)=>a.equityValue>b.equityValue?a:b);
  const shrink=peak.equityValue>r.equityValue*1.25;
  const contribution=runs?r.products.chain:lead;
  const source=runs?say('Цепочки','Workflows'):lead.id==='agent'&&r.d.agent===1?say('Вызовы API для агентов','Agent API calls'):t(lead.id);
  const volume=say(`За месяц решено ${num(r.success,1)} млн задач. Чистая прибыль ${usd(r.profit)}.`,
    `You solved ${num(r.success,1)}M jobs that month and ${r.profit<0?'lost':'earned'} ${usd(Math.abs(r.profit))}.`);
  const sales = r.revenue>0 ? say(`${source} — ${rateText(contribution.revenue/r.revenue,0)} выручки М${s.month}. `,
    `${source} accounted for ${rateText(contribution.revenue/r.revenue,0)} of M${s.month} revenue. `) : '';
  const trend = shrink
    ? say(`С пика в М${peak.month} стоимость упала на ${rateText(1-r.equityValue/peak.equityValue,0)}. Прибыль за месяц изменилась с ${usd(peak.profit)} до ${usd(r.profit)}.`,
      `Equity fell ${rateText(1-r.equityValue/peak.equityValue,0)} from its M${peak.month} peak. Monthly earnings went from ${usd(peak.profit)} to ${usd(r.profit)}.`)
    : volume;
  const firstChain=h.find(x=>x.products.chain?.served>0);
  const yearOne=h[11]?.segments.find(x=>x.id===lead.id)?.revenue;
  const lastYear=yearOne>0 && !runs && r.revenue>0 && s.month===36 &&
    Math.abs(lead.revenue-yearOne)>yearOne*.2
    ?say(`${source} — ${rateText(lead.revenue/r.revenue,0)} выручки. Заказы этого сегмента принесли ${usd(yearOne)} в М12 и ${usd(lead.revenue)} в М36. `,
       `${source} accounted for ${rateText(lead.revenue/r.revenue,0)} of sales. Monthly revenue from these customers went from ${usd(yearOne)} in M12 to ${usd(lead.revenue)} in M36. `)
    :sales;
  const started=runs&&firstChain&&firstChain.month<s.month
    ?say(`В М${firstChain.month} ты запустил цепочки. К М${s.month} они приносят ${rateText(contribution.revenue/r.revenue,0)} выручки. `,
       `You launched workflows in M${firstChain.month}. By M${s.month} they generated ${rateText(contribution.revenue/r.revenue,0)} of sales. `)
    :lastYear;
  const gap = s.foundry && s.cash>=0 && h.filter(x=>x.pendingUnits>0&&x.loss>5000).sort((a,b)=>b.loss-a.loss)[0];
  const waiting=gap?say(` В М${gap.month} в пути было ${gap.pendingUnits} GPU. В том месяце не хватило мощности для заказов на ${usd(gap.loss)}.`,` In M${gap.month}, ${gap.pendingUnits} GPUs were still in transit. That month, capacity limits cost you ${usd(gap.loss)} in sales.`):'';
  const about=s.cash<0 ? cashCause(r) : started + trend + waiting;
  const action=impacts.filter(x=>!origin||x.month>=origin.month).sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta))[0];
  const explain=()=>{
    if(s.cash<0 && r.capex>0 && r.cash+r.capex>=0){
      return say(`<b>М${r.month} · заказ на ${r.d.buy} GPU</b>Поставка через два месяца, а оплата сразу. Без этой покупки в конце месяца на счёте осталось бы ${usd(r.cash+r.capex)}.`,
        `<b>M${r.month} · order for ${r.d.buy} GPUs</b>Delivery takes two months. Payment is upfront. Skipping the purchase would have left ${usd(r.cash+r.capex)} in cash.`);
    }
    if(!action || Math.abs(action.delta)<1){
      const late=h.reduce((a,b)=>a.loss>b.loss?a:b);
      return late.loss>1 ? say(`В М${late.month} из-за нехватки GPU ты упустил ${usd(late.loss)} выручки.`,
        `In M${late.month}, capacity limits cost you ${usd(late.loss)} in sales.`) :
        say(`Облако за М${r.month} обошлось в ${usd(r.cloudCost+r.standby)}.`,`M${r.month} cloud bill · ${usd(r.cloudCost+r.standby)}.`);
    }
    const a=action, label=s.foundry&&a.key==='project'?valueName(a.key,a.after):t(a.key)+' · '+valueName(a.key,a.after);
    const change=a.key==='agent' && a.after>1 && Math.abs(a.profit)>=.5 ? say(
      `В М${a.month} прибыль была на ${fullAmount(Math.abs(a.profit))} ${a.profit<0?'ниже':'выше'}, чем при прежнем формате в тех же условиях.`,
      `M${a.month} net income was ${fullAmount(Math.abs(a.profit))} ${a.profit<0?'lower':'higher'} than with the previous format under the same conditions.`)
      :a.delta<0 ? say(`В тот месяц прибыль изменилась на ${fullAmount(a.profit)}. К концу партии решение снизило стоимость компании.`,
      `Monthly net income changed by ${fullAmount(a.profit)}. The move reduced your final equity value.`)
      :a.sold && s.cash>=0 ? say(`Без этого решения при тех же следующих ходах денег не хватило бы в М${a.months}.`,
        `Without that move, the same later decisions would have forced a sale in M${a.months}.`)
      :say(`При тех же следующих ходах это прибавило ${usd(a.delta)} к итоговой стоимости.`,
        `That move added ${usd(a.delta)} in final equity with subsequent decisions held fixed.`);
    return `<b>M${a.month} · ${label}</b> ${change}`;
  };
  return {about,turn:explain()};
}

// The last month's net income is context, never a component of equity.
// Use the exact same additive bridge as the finance report.
export function rematchBridge(a,b){
  const n=a.month,v=valueBridge(b,a);
  const items=[
    ['earnings',say('Вклад прибыли в оценку','Capitalized earnings')],
    ['cash',say('Деньги на счетах','Cash balance')],
    ['ar',say('Дебиторская задолженность','Receivables')],
    ['debt',say('Вычет долга','Less debt')],
    ['leases',say('Арендные обязательства','Lease commitments')],
    ['ramp',say('Выход на мощность','Ramp-up value')],
    ['pipeline',say('Ожидаемые поставки','Pending hardware')],
    ['fleet',say('Стоимость парка','Fleet book value')],
    ['evidence',say('История работы','Trading history')],
    ['floor',say('Ликвидационная стоимость','Salvage floor')],
    ['sale',say('Вынужденная продажа и предел убытка','Distress and equity floor')]
  ];
  const row=(label,x,cls='')=>`<div class="${cls}"><span>${label}</span><b>${signed(x)}</b></div>`;
  const avg=(m,key)=>`<div><span>EBIT · ${say('среднее за ','avg, ')}${Math.min(n,m)}${say(' мес.',' mo')}</span><b>${usd(b[key])} → ${usd(a[key])}</b></div>`;
  const others=items.slice(2).filter(([key])=>Math.abs(v[key])>.001);
  const extra=others.map(([k,label])=>row(label,v[k])).join('');
  return `<section class="bridge141">
    <p>${say('Чистая прибыль в М','Net income in M')}${n} · <mark>${signed(a.profit-b.profit)}</mark> ${say('к прошлой партии.','vs prior run.')} ${n>6?say('Оценка учитывает средний месячный EBIT за два периода с одинаковым весом.','Both periods carry equal weight in the valuation of operating earnings.'):say('Для оценки берём среднюю операционную прибыль за все месяцы.','The valuation uses average monthly operating profit to date.')}</p>
    ${avg(6,'recentEBIT')}${n>6?avg(12,'annualEBIT'):''}
    <p>${say('После налога остаётся 79% положительного среднего EBIT. Умножаем на 12 месяцев и на ','The valuation uses 79% of positive average EBIT after tax, multiplied by 12 months and an earnings multiple of ')}${num(a.multiple,2)}.${n<6?say(' В первые полгода часть оценки зависит от стоимости парка.',' In the first six months the fleet still carries some weight.'):''}</p>
    ${items.slice(0,2).map(([k,label])=>row(label,v[k])).join('')}
    ${others.length>2?`<details><summary>${say('Прочие факторы','Other factors')} · ${signed(others.reduce((sum,[k])=>sum+v[k],0))}</summary>${extra}</details>`:extra}
    ${row(say('Разница в стоимости','Equity difference'),a.equityValue-b.equityValue,'sum141')}
  </section>`;
}
export function vsOriginal(s,o,from){
  const x=s.history.at(-1), y=o.history.at(-1);
  const n=Math.min(s.month,o.month), same=s.month===o.month;
  const a=s.history[n-1], b=o.history[n-1];
  const gap = a.equityValue-b.equityValue;
  const bridge=valueBridge(b,a);
  const parts={earnings:say('Прибыль в оценке','Earnings component'),cash:t('cash'),leases:say('Обязательства по аренде','Lease commitments'),ar:say('Долги клиентов','Receivables'),debt:say('Заёмные средства','Debt'),floor:say('Ликвидационная стоимость','Salvage floor')};
  const source=Object.keys(parts).sort((i,j)=>Math.abs(bridge[j])-Math.abs(bridge[i]))[0];
  const driver=same && Math.abs(bridge[source])>1 ? (source==='earnings'
    ?say('Вклад прибыли в разницу оценок ','Earnings component of the valuation gap '):parts[source]+' ')+signed(bridge[source])+'.' : '';
  const key=['agent','portfolio','effort','billing','input','output','burst','night','sales'].find(k=>a.d[k]!==b.d[k]);
  const difference=key? t(key)+' · '+valueName(key,b.d[key])+' → '+valueName(key,a.d[key])
    : gpuCount(a)!==gpuCount(b)?`${gpuCount(b)} → ${gpuCount(a)} GPU`:'';
  const spread=a.profit-b.profit;
  let last=-1;
  for(let i=from-1;i<n;i++)if(s.history[i].equityValue<=o.history[i].equityValue+.5)last=i-from+1;
  const when=gap>.5 && last>=0 ? say(`Впереди с М${from+last+1}. `,`Ahead since M${from+last+1}. `):'';
  const choice=a.d.agent<=1&&b.d.agent>1?say(`Вместо цепочек из ${b.d.agent} шагов — ${a.d.agent?'отдельные вызовы API':'работа без агентов'}.`,
    `You switched from ${b.d.agent}-step workflows to ${a.d.agent?'individual calls':'serving other clients'}.`):difference?difference+'.':'';
  const scale=same && Math.abs(a.success-b.success)>Math.max(1,b.success*.2)
    ?say(`Решено задач в М${n} · ${num(b.success,1)} → ${num(a.success,1)} млн. `,
      `Jobs solved in M${n} · ${num(b.success,1)}M → ${num(a.success,1)}M. `):'';
  if(s.campus&&same)return `<b>${when}${choice}</b> ${scale}${rematchBridge(a,b)}`;
  return `<b>${when}${choice}</b> ${scale}${say('Разница в прибыли за М','Net income gap in M')}${n} ${signed(spread)}. ${driver}${same?'':say(` Первая партия закончилась в М${y.month}, реванш в М${x.month}.`,` Original ended in M${y.month}, rematch in M${x.month}.`)}`;
}

export function chapter(s,r) {
  const names=[say('Первые клиенты','First customers'),say('Технологии','Engineering'),say('Продукты','Products')];
  const i=Math.floor((r.month-1)/12);
  return `<span class="stage chapter" data-year="${i+1}">M${r.month} / 36 <span>· ${names[i]}</span></span>`;
}

// One material development instead of a second feed beside the receipt.
const developments=new WeakMap();
export function development(s) {
  if(!currentLab(s)||s.month<3)return '';
  const r=s.history.at(-1),last=s.history.at(-2);
  if(r.month>=13 && (r.generation!==last.generation||s.projects.some(x=>x.start===r.month))){
    const a=benchmark(last),b=benchmark(r);
    if(Math.abs(b.solved-a.solved)>.05)return say(
      `Тест API на 16 GPU · ${num(a.solved,1)} → ${num(b.solved,1)} млн решённых задач. Точность ${rateText(b.quality)}.`,
      `API benchmark on 16 GPUs · ${num(a.solved,1)} → ${num(b.solved,1)}M jobs solved. Accuracy ${rateText(b.quality)}.`);
  }
  if(r.month>=15){
    if(!developments.has(s)){
      const returns=s.history.filter(x=>x.d.project && x.month<=r.month-4)
        .map(x=>investmentEffect(s,x.month))
        .find(x=>!x.sold && !x.unavailable.length && (x.recovery===s.month || s.month===x.month+12 && Math.abs(x.points.at(-1).monthly)>=10000));
      developments.set(s,returns||null);
    }
    const v=developments.get(s);
    if(v)return v.recovery===s.month
      ?say(`${t(v.name)} · М${v.month}. В М${r.month} накопленный денежный поток догнал вариант без проекта.`,
        `M${v.month} · ${t(v.name)}. Cumulative free cash flow just caught up with skipping the project.`)
      :say(`Год назад · ${t(v.name)}. Прибыль за М${r.month} по сравнению с вариантом без проекта ${signed(v.points.at(-1).monthly)}.`,
        `One year since ${t(v.name)}. M${r.month} profit vs skipping it ${signed(v.points.at(-1).monthly)}.`);
  }
  if(r.profit>0 && r.cash<last.cash && r.deltaAR>r.profit+r.dep)
    return say(`Прибыль ${usd(r.profit)}, но клиенты должны на ${usd(r.deltaAR)} больше. Денег стало меньше на ${usd(last.cash-r.cash)}.`,
      `Net income reached ${usd(r.profit)}, but receivables rose ${usd(r.deltaAR)}. Cash fell ${usd(last.cash-r.cash)}.`);
  const change=r.rivals.map((x,i)=>({i,before:last.rivals[i].price,after:x.price}))
    .sort((a,b)=>a.after/a.before-b.after/b.before)[0];
  if(change.after<change.before*.92 && r.revenue<last.revenue*.92)
    return say(`Выручка за месяц снизилась на ${usd(last.revenue-r.revenue)}. Новый тариф `,
      `Sales fell ${usd(last.revenue-r.revenue)}. Next quote from `)+['Flux','Meridian'][change.i]+' · '+rateText(change.before,0)+' → '+rateText(change.after,0)+'.';
  return '';
}
