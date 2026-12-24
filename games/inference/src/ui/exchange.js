// The trading floor has one clock. Contracts, hardware and projects follow it.
// A trial dispatch is for the plan on screen only. Realized demand stays sealed.
import { t, getLang } from '../../../../shared/i18n.js';
import { num } from '../../../../shared/format.js';
import { available, readiness, recordOf, openingValue, CHANNELS, footprint } from '../model/growth.js';
import { HOURS, SEGMENTS, PROJECTS, optionsFor, switchReady, SWITCHES, decisionsFor, ratio } from '../model/config.js';
import { marketAt, marketRows } from '../model/market.js';
import { brand14, campusArt, circuitColors, circuitOrder, icon14 } from './campus.js';
import { rackPlan } from './floorplan.js';
import { projectAvailable, integration, step } from '../model/engine.js';
import { benchmark, labProject, chainMarket, workloadFactor } from '../model/lab.js';
import { decisionTraces, differences, compareMonth, investmentEffect, replay } from '../model/analysis.js';
import { say, usd, signed, rateText, valueName, equityPanel, reportPanel, explainValue } from './render.js';
import { hallScene } from './center.js';
import { investmentTrail } from './desk.js';

const XCOLORS=['#61e5ca','#b598ff','#f4be69','#f08fc7','#79aaff'];
const xProjects=Object.keys(PROJECTS);
const xMix=['dev','bulk','live','corp','agent'];
const xIndex=k=>SEGMENTS.findIndex(x=>x.id===k);
const xLabel=k=>/^seg[0-4]$/.test(k)?xLabel(SEGMENTS[Number(k[3])].id):({overview:say('Экономика','Economics'),trail:say('Эффект решений','Decision history'),edits:say('Изменения','Edits'),
  dev:say('Разработчики','Developers'),bulk:say('Пакетные задачи','Batch jobs'),live:say('Быстрый API','Low-latency API'),
  corp:say('Компании','Enterprise'),agent:say('Агенты','Agents'),burst:say('Облако','Cloud limit'),buy:say('Купить','Buy GPUs'),
  rent:say('Аренда','Lease GPUs'),loan:say('Кредит','Loan'),project:say('Разработка','Engineering'),
  night:say('Ночная скидка','Night discount'),batchDeal:say('Пакетная скидка','Batch discount'),
  input:say('Цена ввода','Input price'),output:say('Цена ответа','Output price'),
  service:say('Запас под SLA','Headroom'),effort:say('Обдумывание','Reasoning'),portfolio:say('Модели','Models'),
  billing:say('Оплата','Billing'),sales:say('Продажи','Sales'),deal:say('Контракт','Contract'),caching:say('Кеш','Cache'),compression:say('Квантование','Quantization'),
  cache:say('Кеш префиксов','Prefix cache'),batch:say('Группировка','Batching'),draft:say('Ускорение генерации','Speculative decoding'),
  quant:say('Квантование','Quantization'),upgrade:say('Новая модель','Model upgrade'),
  fleet:say('Парк GPU','GPU fleet'),cash:say('Деньги','Cash'),trial:say('Нагрузка','Workload'),
  products:say('Продукты','Products'),events:say('Календарь','Calendar'),month:say('Разбор месяца','Month in review'),
  test:say('Бенчмарк','Benchmark'),risk:say('План месяца','Monthly plan'),price:say('Тарифы','Rates'),
  value:say('Стоимость','Equity'),reports:say('Отчёты','Reports'),edit:say('Решения','Decisions'),
  load:say('Загрузка','Utilization'),units:say('На задачу','Unit costs'),bridge:say('Факторы','Drivers'),market:say('Рынок','Market'),
  pnl:'P&L',invest:say('Окупаемость','Payback')
})[k]||t(k);
const xCount=v=>num(v,1)+say(' млн','M');
const xRate=v=>rateText(v,0);
const xTime=v=>v<1000?num(v)+say(' мс',' ms'):v<60000?num(v/1e3,1)+say(' с',' s'):v<36e5?num(v/60000,1)+say(' мин',' min'):num(v/36e5,1)+say(' ч',' h');
const xValue=(k,v)=>k==='project'&&v?xLabel(xProjects[v-1]):k==='sales'?[say('Органические','Organic'),say('Массовый API','Retail API'),say('Бизнес','Enterprise')][v]:k==='billing'&&v?say('За результат','Outcomes'):valueName(k,v);
const xLink=(key,text=xLabel(key),cls='')=>`<button class="xlink ${cls}" data-x="${key}">${text} <i>↗</i></button>`;
const xLine=(name,value)=>`<div class="xline"><span>${name}</span><b>${value}</b></div>`;
const xFlag=(k,s)=>available(s,k)&&(!SWITCHES[k]||switchReady(s,k));
const xAmount=v=>`<strong class="${v<0?'neg':''}">${usd(v)}</strong>`;
const xNotes=txt=>`<p class="xnote">${txt}</p>`;
const xButtons=(list,s)=>`<div class="xlinks">${list.filter(k=>(k!=='invest'||s.month) && (!(k in decisionsFor(s))||xFlag(k,s))).map(k=>xLink(k)).join('')}</div>`;
const xCosts=r=>r.fixed+r.commercial+r.support+r.upkeep+r.research+r.rentCost+r.interest;
const xPaint=(v,color)=>`<i style="width:${Math.max(0,Math.min(1,v))*100}%;background:${color}"></i>`;
const xWindow=i=>['00–06','06–12','12–18','18–24'][i];
const xYear=n=>[say('Мощности','Capacity'),say('Технологии','Engineering'),say('Продукты','Products')][Math.floor((n-1)/12)];
export function exchangeOptions(s,r,k){
  return optionsFor(k,s).filter(v=>!v || (k!=='project'||projectAvailable(s,xProjects[v-1],r.market)) &&
    (k!=='deal'||!s.deal||s.deal.end<r.month) && (k!=='loan'||(v<0?s.debt>0:s.debt<2400000)));
}
// Synthetic workload at public market volumes. Two named stress cases
// use the engine's demand, mix and take-up shocks. Neither is a bound.
export function dispatchCases(s,r){
  const cases=['soft','rush'].map(kind=>step(s,r.d,kind).report);
  return {cases,low:Math.min(...cases.map(x=>x.cash)),high:Math.max(...cases.map(x=>x.cash))};
}
function xControl(s,r,k,v){
  if(!xFlag(k,s))return '';
  const list=exchangeOptions(s,r,k),choice=r.d[k],idx=list.indexOf(choice);
  const old=decisionsFor(s)[k],edited=old!==choice;
  if(list.length<2 && k!=='project')return '';
  const arrow=(n,txt)=>`<button class="xstep" data-xset="${k}" data-v="${list[idx+n]??choice}" aria-label="${xLabel(k)} ${txt}" ${list[idx+n]==null?'disabled':''}>${txt}</button>`;
  return `<div class="xcontrol" data-changed="${edited}" data-selected="${v.key===k}">
    <button data-x="${k}" class="xname">${k==='rent'&&r.rented-choice?say('В аренде ','Leased ')+(r.rented-choice):xLabel(k)}<b>${k==='rent'&&r.rented-choice?'+':''}${xValue(k,choice)} <i>›</i></b></button>${arrow(-1,'−')}${arrow(1,'+')}</div>`;
}
function xLevers(s,r,v){
  const group=(key,items)=>{
    const rows=items.map(k=>xControl(s,r,k,v)).join('');
    return rows ? `<section><button class="xgroup" data-x="${key}">${xLabel(key)} <i>↗</i></button>${rows}</section>`:'';
  };
  return group('fleet',['burst','rent','buy','service','loan'])+group('price',['input','output','night','batchDeal','billing'])+
    group('test',['project','portfolio','caching','compression','effort'])+group('products',['live','corp','agent','deal','sales']);
}

// Show known lead times alongside public market signals. No future order
// draws or rival quotes are used. Beyond today's cycle only dates are shown.
export function exchangeCalendar(s,r){
  const m=r.market,n=r.month,items=[],phase=m.industry;
  const put=(date,key,title,detail,own=false)=>{
    if(date>=n && (date<=36||own))items.push({date,key,title,detail,own});
  };
  for(const x of r.schedule||s.projects)put(x.start,'test',xLabel(x.name),say('Запуск','Launch'),true);
  if(!s.foundry&&r.d.project){const k=xProjects[r.d.project-1];put(n+PROJECTS[k][1],'project',xLabel(k),say('Запуск','Launch'),true)}
  for(const x of s.fleet)if(x.start>1)put(x.start,'fleet','+'+x.units+' GPU',say('Поставка','Delivery'),true);
  if(r.d.buy)put(n+2,'buy','+'+r.d.buy+' GPU',say('Поставка','Delivery'),true);
  for(const x of s.leases)put(x.end+1,'rent','−'+x.units+' GPU',say('Возврат','Lease expires'),true);
  if(r.d.rent)put(n+12,'rent','−'+r.d.rent+' GPU',say('Возврат','Lease expires'),true);
  if(r.deal)put(r.deal.end+1,'deal',xLabel('deal'),say('Окончание','Expires'),true);
  if(s.receivable[1])put(n+1,'cash',usd(s.receivable[1]),say('Платёж компаний','Collection'),true);
  const wave=m.rows.findIndex(x=>x.launch);
  if(wave>=0){
    const x=m.rows[wave];
    put(x.launch,'seg'+wave,xLabel(SEGMENTS[wave].id),say('Новый спрос','New buyers')+(x.threshold?' · '+xRate(x.threshold):''));
  }
  m.releases.forEach((date,i)=>put(date,'fleet','GPU G'+(i+2),'×'+num([1.76,2.95][i],2)+' G1'));
  if(s.campus)m.models.forEach((date,i)=>{
    if(i===r.schedule.filter(p=>p.name==='upgrade').length)put(date-3,'project',say('Подготовка V','Prepare V')+(i+2),say('Модель выйдет в М','Release in M')+date);
  });
  m.models.forEach((date,i)=>put(date,'project',say('Модели V','Models V')+(i+2),s.foundry?say('Миграция от 2 мес.','Migration ≥2 mo'):say('Разработка · 2 мес.','2 months to migrate')));
  const target=phase.target||phase.next;
  if(target)for(const [k,name,key] of [['business',say('Бизнес и агенты','Business & agents'),'products'],['retail',say('Массовый спрос','Retail demand'),'products'],['cloud',say('Облачная ставка','Cloud rate'),'burst'],['reuse',say('Повторы текста','Prefix reuse'),'test']]){
    const change=target[k]/phase[k]-1;
    if(Math.abs(change)>.03)put(target.start+2,key,name,(change>0?'+':'')+xRate(change)+say(' к тренду',' vs trend'));
  }
  if(target)for(const [k,name,key] of [
    ['routine',say('Типовые задачи бизнеса и агентов','Routine work · enterprise & agents'),'seg3'],
    ['automation',say('Автоматизация проверок','Test automation'),'products'],
    ['urgent',say('Срочные запросы','Latency-sensitive jobs'),'products'],
  ]){
    if(Math.abs(target[k]-phase[k])>.03)
      put(target.start+2,key,name,xRate(phase[k])+' → '+xRate(target[k]));
  }
  if(phase.nextChecks&&phase.nextChecks.count!==phase.checks)put(phase.nextChecks.start,'products',say('Этапы проверки','Checks per job'),phase.checks+' → '+phase.nextChecks.count);
  if(!readiness(s).live && n<=2)put(3,'seg2',xLabel('live'),say('Допуск по итогам М2','Qualify in M2'));
  put(23,'products',say('Короткие задачи','Short jobs'),say('Цена за решение','Price per success'));
  put(25,'products',say('Задачи с тестами','Code tests'),xLabel('effort'));
  put(27,'seg3',xLabel('agent'),say('Цепочки · 3 шага','3-step jobs'));
  put(30,'seg3',xLabel('agent'),say('Цепочки · 6 шагов','6-step jobs'));
  put(36,'value',say('Продажа','Exit'),say('EBIT за 6 и 12 мес.','6 & 12 mo EBIT'));
  return items.sort((a,b)=>a.date-b.date);
}
function xCalendarStrip(s,r,items){
  const until=Math.min(36,r.month+2);
  const future=marketAt(s.seed,until,true);
  const swing=r.market.rows.map((x,i)=>({i,rate:future.rows[i].volume/x.volume-1})).sort((a,b)=>Math.abs(b.rate)-Math.abs(a.rate))[0];
  const trend={date:until,key:'seg'+swing.i,title:xLabel(SEGMENTS[swing.i].id),detail:say('Рынок ','Market ')+(swing.rate>0?'+':'')+xRate(swing.rate)};
  const first=items.find(a=>a.own&&a.key!=='cash'&&a.date<=r.month+3)||items.find(a=>a.key!=='cash');
  const second=items.find(a=>!a.own&&a!==first && a.date<=until);
  const list=[first,second|| (until>r.month?trend:items.find(a=>!a.own&&a!==first))].filter(Boolean);
  list.sort((a,b)=>a.date-b.date);
  return `<div class="xcalendar">${list.map(a=>`<button data-x="${a.key}"><em>M${a.date}</em><span>${a.title}<small>${a.detail}</small></span></button>`).join('')}<button data-x="events" aria-label="${xLabel('events')}">${xLabel('events')} ↗</button></div>`;
}
function xMatrix(s,r,v,compact=false){
  const max=Math.max(...r.windows.map(w=>Math.max(w.capacity,w.demand+w.held,w.provisioned)));
  const peak=Math.max(...r.windows.map(w=>w.wait));
  const rack=r.owned+r.rented;
  const cells=r.windows.map((w,i)=>{
    const pct=xRate(w.demand/w.capacity);
    const seen=w.mix.map((u,j)=>`<i style="width:${u/max*100}%;background:${XCOLORS[j]};opacity:${v.key?.startsWith('seg')&&v.key!=='seg'+j ? .3 : 1}"></i>`).join('');
    const lost=Math.max(0,w.demand-w.used);
    const free=Math.max(0,w.capacity-w.held-w.used)/HOURS;
    const note=w.loss>.5?say('Потери ','Lost ')+usd(w.loss):w.paidHours>.1?say('Облако ','Cloud ')+usd(w.paidHours*r.market.spot):
      free>.05?say('Запас ','Free ')+num(free,1)+' G1':say('Пик покрыт','Covered');
    return `<button data-x="slot${i}" class="xzone" data-lit="${v.key==='slot'+i}">
      <span class="${compact?'slot13':'xroom'}">${compact?'':hallScene(r,i,'map'+i)}<b>${xWindow(i)}</b></span>
      <span class="xload"><b>${pct}</b><small class="${w.loss>.5?'neg':w.paidHours>.1?'xgold':''}">${note}</small></span>
      <span class="xtrack">${seen}${xPaint(w.held/max,'#eec469')}<i class="xmiss" style="width:${lost/max*100}%"></i><u style="left:${w.capacity/max*100}%"></u></span>
    </button>`;
  }).join('');
  if(compact)return cells;
  return `<section class="xcard xmap">
    <div class="xbetween">${xLink('fleet',rack+' GPU · '+num(r.capacity/HOURS,1)+' G1'+(r.pendingUnits?' · +'+r.pendingUnits+' '+say('в пути','ordered'):''))}${xLink('trial',say('Спрос / парк · оценка','Demand / fleet · est.'))}</div>
    <div class="xzones">${cells}</div>
    <div class="xstats">${[['fleet',say('Занято','Busy'),rateText(r.utilization)],['service',say('Очередь','Peak wait'),xTime(peak)],['burst',say('Облако','Cloud'),usd(r.standby+r.cloudCost)],['trial',say('Упущено','Lost sales'),r.loss>=.5?xAmount(-r.loss):'$0']].map(([key,title,val])=>`<button data-x="${key}">${title}<b>${val}</b></button>`).join('')}</div>
  </section>`;
}
// The same hours now buy different kinds of work. Compare absolute
// contributions here, incremental displacement only in the inspector.
function xMarketDesk(s,r){
  const n=r.month;
  const item=(k,key,name,date)=>{
    const a=r.products[k];
    const label=a?usd(a.cm)+' · '+xRate(ratio(a.work,r.prefill+r.decode)):
      date>n?'M'+date:say('Нет заказов','No jobs');
    return `<button data-x="${xFlag(key,s)?key:'products'}"><span>${name}</span><b>${label} ↗</b></button>`;
  };
  return `<section class="xwork"><button data-x="products">${say('Маржа','Contribution')}<br> <span>${say('и доля часов','& work share')}</span></button>
    ${item('scale','input',say('Короткие','Short jobs'),23)}
    ${item('reason','effort',say('Код с тестами','Code tests'),25)}
    ${item('chain','agent',r.d.agent>1?xValue('agent',r.d.agent):say('Цепочки','Workflows'),27)}</section>`;
}
function xCustomers(s,r,v){
  const next=Math.min(36,r.month+2),ahead=marketAt(s.seed,next,true);
  const clients=xMix.map(k=>{
    const i=xIndex(k), x=r.segments[i],a=r.market.rows[i],future=ahead.rows[i],open=xFlag(k,s);
    const gate=k==='live'?say('95% · первый токен ≤480 мс','95% · TTFT ≤480 ms'):k==='corp'?say('SLA · 2 мес.','SLA · 2 mo'):say('Контекст и тест ≥80%','Context + 80% pass rate');
    const on=x.tasks>0||!!r.d[k];
    const wave=a.launch&&a.launch>=r.month?'↑ M'+a.launch:'';
    return `<button class="xclient" data-x="seg${i}" aria-pressed="${v.key==='seg'+i}" style="--c:${XCOLORS[i]}">
      <span><b>${xLabel(k)}</b><small>${wave?'<em class="xwave">'+wave+'</em> ':''}${k==='bulk'?say('Можно отложить','Deferrable'):k==='agent'&&r.d.agent>1?xValue(k,r.d.agent):xTime(SEGMENTS[i].sla)+' · '+(k==='dev'?say('код','code'):k==='corp'?say('оплата +2','net 60'):k==='agent'?say('оплата +1','net 30'):say('ответ','response'))}</small></span>
      <span>${num(a.volume,0)}${next!==r.month?' → '+num(future.volume,0):''}<small class="xtrack">${xPaint(Math.min(x.filled/a.volume,1),XCOLORS[i])}</small></span>
      ${on?`<span>${num(x.filled,1)}<small class="${x.loss>.5?'neg':''}">${x.loss>.5?'−'+usd(x.loss):xRate(ratio(x.success,x.filled))+' '+say('решено','solved')}</small></span>
      <span class="${x.cm<0?'neg':'xgood'}">${x.hours?usd(x.cm/x.hours,2):'—'}</span>`:
      `<span class="xgate ${open?'xgood':''}">${open?say('Доступно','Available')+' ↗':gate}</span>`}
    </button>`;
  }).join('');
  return `<section class="xcard xmix"><div class="xbetween"><b>${say('Задачи, млн · оценка','Jobs, M · estimate')}</b>${xLink('products',say('Услуги','Services')+' · '+valueName('portfolio',r.d.portfolio)+' V'+(r.generation+1))}</div>
    <div class="xclient xlegend"><span>${say('Клиенты','Customers')}</span><span>${say('Рынок','Market')} <span class="xdate">M${r.month}${next!==r.month?' → '+next:''}</span></span><span>${say('Принято','Served')}</span><span>${say('Маржа','CM')}<wbr>/GPU·h</span></div>${clients}</section>`;
}
function xRates(s,r){
  const prices=[[say('Рынок','Market'),r.market.index],['Flux',s.rivals[0].price],['Meridian',s.rivals[1].price]];
  return `<button class="xrates" data-x="price"><span>${say('К старту','Vs launch')} ↗</span>${prices.map(([label,price])=>`<span>${label} <b>${xRate(price)}</b></span>`).join('')}</button>`;
}
const xMemo=new WeakMap();
export function closingFacts(s,prior){
  if(xMemo.get(s)?.language===getLang())return xMemo.get(s);
  const r=s.history.at(-1),prev=prior.history.at(-1);
  const baseline=step(prior,{}).report;
  const expected=step(prior,r.d,true).report;
  const old=step(prior,{},true).report;
  const delta=r.profit-baseline.profit, estimate=expected.profit-old.profit;
  const changes=compareMonth(prior,r,false).changes;
  const started=s.history.flatMap(x=>['project','buy'].flatMap(k=>{
    if(!x.d[k])return [];
    const lag=k==='buy'?2:(s.projects.find(z=>z.ordered===x.month)?.start-x.month||PROJECTS[xProjects[x.d[k]-1]][1]);
    if(x.month+lag>r.month)return [];
    const effect=investmentEffect(s,x.month,k);
    if(effect.sold)return effect.launch===r.month?[effect]:[];
    return effect.launch===r.month || effect.recovery===r.month || x.month+12===r.month?[effect]:[];
  }));
  const progress=readiness(s);
  const opened=['live','corp','agent'].filter(k=>progress[k]===s.month).map(key=>{
    const i=xIndex(key);
    const result=i===2?rateText(ratio(r.segments[0].filled,r.segments[0].tasks))+' · '+xTime(progress.delay):
      say('тест ','test ')+(prev?rateText(prev.segments[i].unit.success)+' → ':'')+rateText(r.segments[i].unit.success);
    return {key,result};
  });
  started.sort((a,b)=>Number(b.launch===s.month)-Number(a.launch===s.month));
  const result={r,prev,baseline,expected,old,delta,estimate,changes,started,opened,language:getLang()};
  xMemo.set(s,result);return result;
}
function xProductDifference(a,b,key){
  const k=key||['chain','reason','scale'].sort((i,j)=>Math.abs((a.products[j]?.cm||0)-(b.products[j]?.cm||0))-Math.abs((a.products[i]?.cm||0)-(b.products[i]?.cm||0)))[0];
  if(!k)return '';
  const effect=(a.products[k]?.cm||0)-(b.products[k]?.cm||0),other=a.cm-b.cm-effect;
  if(Math.abs(effect)<1)return '';
  return say('Маржа · ','Margin · ')+({chain:say('цепочки','workflows'),reason:say('код с тестами','tested code'),scale:say('короткие','short jobs')})[k]+' '+signed(effect)+say(', остальные задачи ', ', other work ')+signed(other)+'.';
}
function xMilestone(a){
  const name=a.key==='buy'?'GPU':xLabel(a.name);
  return `M${a.month} · ${name} · `+(a.sold?say('без вложения пришлось бы продать бизнес','forced sale without it'):
    (a.recovery===a.points.at(-1).month?say('окупилось по FCF','FCF paid back'):say('вклад в прибыль ','profit impact ')+signed(a.points.at(-1).monthly))+
    (a.unavailable.length?say(' с учётом допуска к услугам',' incl. service access'):''));
}
function xLesson(f){
  const {r,prev,baseline:b,delta,expected:e,estimate,changes,started}=f;
  if(f.opened.length && !(changes.length===1 && changes[0].key==='night' && estimate*delta<0))return f.opened.map(x=>xLabel(x.key)+' · '+x.result).join(' · ')+say('. Можно запускать.','. Ready to launch.');
  const against=changes.length?b:prev||e;
  const products=xProductDifference(r,against);
  const moved=r.moved-b.moved, added=r.added-b.added;
  const cost=r.cloudCost+r.standby-against.cloudCost-against.standby;
  const jobs=r.filled-against.filled;
  const cause=(Math.abs(r.revenue-against.revenue)<.5?say('Выручка не изменилась','Sales flat'):say('Выручка ','Sales ')+signed(r.revenue-against.revenue))+say(', расходы с налогом ', ', costs incl. tax ')+fNeutral(r.revenue-against.revenue-(r.profit-against.profit))+'.';
  if(r.profit>0 && r.fcf+r.loan<0 && r.deltaAR>r.profit+r.dep)
    return say('Долги клиентов выросли на ','Receivables rose by ')+usd(r.deltaAR)+say('. Денег на счёте меньше.','. Cash is down.');
  if(changes.length===1 && changes[0].key==='night'){
    const surprise=estimate*delta<0;
    const y=surprise?e:against;
    const unserved=x=>x.tasks-x.filled;
    if(surprise && Math.abs(unserved(b)-unserved(r))>.1)
      return say('Ожидали ','Expected ')+signed(estimate)+say('. Скидка изменила число отказов с ','. The discount changed unserved jobs from ')+xCount(unserved(b))+say(' до ',' to ')+xCount(unserved(r))+say(', выручку на ',', revenue by ')+signed(r.revenue-b.revenue)+'.';
    return (surprise?say('Ожидали ','Expected ')+signed(estimate)+say('. К расчёту · ','. Vs estimate · '):'')+
      say('новый спрос ','new jobs ')+(surprise?xCount(added-e.added+f.old.added):xCount(added))+say(', перенос ',', shifted ')+(surprise?xCount(moved-e.moved+f.old.moved):xCount(moved))+
      say(', счёт за облако ',', cloud bill ')+fNeutral(r.cloudCost+r.standby-y.cloudCost-y.standby+(surprise?f.old.cloudCost+f.old.standby-b.cloudCost-b.standby:0))+'.';
  }
  if(changes.length===1 && changes[0].key==='agent' && !r.products.chain && !b.products.chain){
    const direct=r.segments[3].cm-b.segments[3].cm;
    return say('Маржа агентов ','Agent contribution ')+signed(direct)+say(', остальные клиенты ',', other customers ')+signed(r.cm-b.cm-direct)+say(', команда ',', team cost ')+fNeutral(r.payroll-b.payroll)+'.';
  }
  if(changes.length && products && changes.some(x=>['agent','effort','portfolio','billing'].includes(x.key)))return products;
  if(started.length && (!changes.length || Math.abs(delta)<.15*Math.abs(started[0].points.at(-1)?.monthly||0)))return xMilestone(started[0]);
  if(changes.length===2 && r.d.project && r.d.buy)
    return say('В расходы вошла разработка на ','Engineering expense ')+usd(r.research)+say('. За GPU уплачено ','. Hardware paid upfront ')+usd(r.capex)+say(', поставка в М',', delivery M')+(r.month+2)+'.';
  if(changes.length===1 && changes[0].key==='project')return xLabel(xProjects[r.d.project-1])+' · '+usd(r.research)+say(' сейчас, запуск в М',' now, live in M')+(r.schedule?.at(-1).start??r.month+PROJECTS[xProjects[r.d.project-1]][1])+'.';
  if(changes.length===1 && changes[0].key==='buy')return say('Оплачено ','Paid ')+usd(r.capex)+say(', поставка в М',', delivery in M')+(r.month+2)+'.';
  if(changes.length&&Math.abs(cost)>200 && Math.abs(jobs)>.01)return say('Обслужено ','Served ')+(jobs>0?'+':'')+xCount(jobs)+say(', облако ',', cloud ')+fNeutral(cost)+say(', выручка ',', revenue ')+signed(r.revenue-against.revenue)+'.';
  if(prev&&r.market.gen!==prev.market.gen)return 'GPU G'+(r.market.gen+1)+say(' · цены рынка ',' · market rates ')+xRate(prev.market.index)+' → '+xRate(r.market.index);
  if(prev && !changes.length){
    const who=r.segments.map((x,i)=>({name:xLabel(x.id),cm:x.cm-prev.segments[i].cm})).sort((a,b)=>Math.abs(b.cm)-Math.abs(a.cm))[0];
    if(Math.abs(who.cm)>Math.abs(r.profit-prev.profit)*.5)return who.name+say(' · изменение маржи за месяц ',' · monthly margin change ')+signed(who.cm);
  }
  return cause;
}
function xReceipt(s,prior,r){
  if(!s.month)return `<div class="xbrief"><b>${say('У тебя 8 GPU. Клиенты платят за токены.','You own eight GPUs. Customers pay for tokens.')}</b>
    ${say('За 36 месяцев построй компанию, которую сможешь дорого продать.','Build the most valuable company you can in 36 months.')}
    <small>${say('Сочетай решения. Нажми на зал или клиентов, чтобы разобрать цифры.','Combine decisions. Tap any time slot or customer group to see the numbers.')}</small></div>`;
  const f=closingFacts(s,prior),a=f.r;
  const effect=f.changes.length?say('К прежнему плану ','Vs unchanged ')+signed(f.delta):f.prev?say('За месяц ','Monthly change ')+signed(a.profit-f.prev.profit):say('К расчёту ','Vs estimate ')+signed(a.profit-f.expected.profit);
  const missed=f.expected.profit*a.profit<0;
  const surprise=missed?say('Прибыль по расчёту ','Estimated profit ')+usd(f.expected.profit)+say('. Выручка к расчёту ','. Revenue vs estimate ')+signed(a.revenue-f.expected.revenue)+'. ':'';
  return `<button class="xreceipt" data-x="month"><span><b>M${a.month} · ${t('profit')} ${xAmount(a.profit)}</b><span>${effect} ↗</span></span><small>${surprise}${xLesson(f)}</small></button>`;
}
// Run today's *same* job basket on the candidate stack. A faster kernel
// cannot silently win new orders in this experiment. Keep the intake mix,
// reserved work, prices and discounts; exclude queues, capacity and idle time.
function xCandidate(s,r){
  const k=xProjects[r.d.project-1];
  if(k)return {key:k,launch:r.month+integration(s,k,r.d,r.market).months,report:labProject(r)};
  const next=s.projects.filter(x=>x.start>r.month).sort((a,b)=>a.start-b.start)[0];
  if(!next)return {launch:0,report:r};
  const sample={...r,d:{...r.d,project:xProjects.indexOf(next.name)+1}};
  return {key:next.name,launch:next.start,report:labProject(sample)};
}
export function basketTest(s,r){
  const jobKey=x=>[x.i,x.kind||'api',x.w,!!x.reserved].join('/');
  const candidate=xCandidate(s,r).report;
  const before=marketRows(s,r.market,r.d,r.tech,r.generation,r.deal).rows;
  // A new stack would also attract a different fraction of customers
  // paying by outcome. Rebill today's exact split at the new success rate.
  const after=marketRows(s,r.market,{...r.d,billing:0},candidate.tech,candidate.generation,r.deal).rows;
  const alternatives=new Map(after.map(x=>[jobKey(x),x]));
  const run=swap=>{
    let work=0,bill=0,solved=0,delay=0,count=0;
    for(const job of before){
      const x=swap?alternatives.get(jobKey(job)):job;
      if(!x||!job.tasks)continue;
      work+=job.tasks*x.u.hours*x.factor;
      const outcome=x.u.successFee*x.u.success;
      const tariffRatio=ratio(x.bill,x.u.bill);
      bill+=job.tasks*(swap&&job.mix?((1-job.mix)*x.bill+job.mix*outcome*tariffRatio):x.bill);
      solved+=job.tasks*x.u.success;
      delay+=job.tasks*(x.u.latency+((swap?candidate:r).tech.batch?90:0));
      count+=job.tasks;
    }
    return {work,bill,solved,latency:ratio(delay,count),cost:ratio(work*2,solved*1000)};
  };
  return [run(false),run(true)];
}
function xBench(s,r,v){
  const profile=v.profile||'mix';
  const {launch,key,report}=xCandidate(s,r);
  const base=benchmark(s.history[0]||r,profile),now=benchmark(r,profile),next=benchmark(report,profile);
  const a=[base,now,...(launch?[next]:[])];
  const high=Math.max(...a.map(x=>x.solved));
  const [lhs,rhs]=basketTest(s,r);
  const delta=(key,fmt)=>fmt(lhs[key])+(launch?' → '+fmt(rhs[key]):'');
  return `<h4>${launch?xLabel(key)+' · M'+launch:say('Твои заказы · расчёт','Your order mix · estimate')}</h4>
    ${xLine(say('Работа, G1·ч','Work, G1 h'),delta('work',x=>num(x)))}
    ${xLine(say('Решено, млн','Solved, M'),delta('solved',x=>num(x,1)))}
    ${xLine(say('Задержка без очереди','Delay before queuing'),delta('latency',xTime))}
    ${xLine(say('Счета до компенсаций','Before credits'),delta('bill',x=>usd(x)))}
    ${xLine(say('Вычисления / 1 тыс. решений','Compute / 1k solved'),delta('cost',x=>usd(x,2)))}
    ${xNotes(launch?say('Только этот проект на тех же заказах. Без очередей и отказов, G1 по $2/ч.', 'Only this upgrade. Same jobs, no queues or lost orders. G1 at $2/h.'):say('Выбери проект для сравнения на тех же заказах. Без очередей и отказов. G1 по $2/ч.','Select a project to retest the same jobs. No queues or lost jobs. G1 costs $2/h.'))}
    <h4>${say('Контрольный тест · 16 GPU','Fixed test · 16 GPUs')}</h4>
    <div class="xchoices">${[['mix','API'],['hard',say('Код','Code')],['chain',say('6 шагов','6 steps')]].map(([k,name])=>`<button data-profile12="${k}" aria-pressed="${profile===k}">${name}</button>`).join('')}</div>
    ${a.map((x,i)=>`<div class="xbench"><span>${['M1',say('План','Plan'),'→ M'+launch][i]}</span><b>${xCount(x.solved)}</b><span>${rateText(x.quality)}</span><b>${usd(x.cost/1000,2)}</b><div class="xtrack">${xPaint(x.solved/high,i===2?'#80aaff':'#5ee6cb')}</div></div>`).join('')}
    ${xNotes(say('Решено за месяц · доля успехов · стоимость вычислений на 1 000 решений. Постоянная нагрузка, G1 по $2/ч.','Solved per month · success rate · compute cost per 1,000 solved. Fixed trace on G1 at $2/h.'))}
    ${xButtons(['project','portfolio','caching','compression'],s)}`;
}
function xRoadmap(s,r){
  const a=recordOf(s),m=r.market,n=r.month;
  return xProjects.map((k,i)=>{
    const entries=(r.schedule||s.projects).filter(x=>x.name===k);
    const pending=entries.find(x=>x.start>n);
    const [cost,,keep]=PROJECTS[k],lag=integration(s,k,r.d,r.market).months;
    const reason=k==='cache'?num(a.prefill)+' / 12 000 '+say('ч ввода','prefill h'):
      k==='quant'?num(a.decode)+' / 90 000 '+say('ч генерации или М13','decode h or M13'):
      k==='draft'?num(a.decode)+' / 225 000 '+say('ч генерации или М17','decode h or M17'):
      k==='upgrade'?m.models[entries.length]?(s.campus?say('Подготовка с М','Prep from M')+(m.models[entries.length]-3):'M'+m.models[entries.length]):'V'+(m.version+1):'';
    const ok=projectAvailable(s,k,m), chosen=r.d.project===i+1;
    const when=n+lag;
    const price=usd(cost)+' · '+lag+say(' мес.',' mo')+' · '+usd(keep)+say('/мес.','/mo');
    const text=ok?price:pending?say('Запуск в М','Live M')+pending.start:entries.length&&k!=='upgrade'?say('Работает','Installed'):reason;
    const why={
      batch:say('Больше задач на GPU. Ожидание +90 мс.','Higher throughput. Adds 90 ms of waiting.'),
      cache:say('Повторный ввод дешевле на 85%. Кеш занимает память.','85% off cached input. The cache uses GPU memory.'),
      quant:say('Меньше вычислений, больше ошибок. Можно оставить Pro без сжатия.','Fewer GPU hours, more errors. Pro can keep full precision.'),
      draft:say('Быстрее длинные ответы, первый токен позже на 45 мс.','Faster long replies. First token arrives 45 ms later.'),
      upgrade:say('Точнее ответы. Изменятся повторы и работа на запрос.','Higher accuracy changes retries and compute per call.')
    }[k];
    return `<button class="xproject" aria-pressed="${chosen}" ${ok?'data-xset="project" data-v="'+(chosen?0:i+1)+'"':'disabled'}><b>${xLabel(k)} ${ok?'→ M'+when:''} ${chosen?'✓':''}</b><span>${text}</span>${ok||!entries.length?`<small>${why}</small>`:''}</button>`;
  }).join('');
}
function xGate(s,r,i){
  const now=r.segments[i],a=readiness(s),d=r.segments[0],k=now.id;
  const rate=ratio(d.filled,d.tasks),ready=xFlag(k,s);
  const standard={
    live:say('Начиная с М2. За месяц принять ≥95% задач разработчиков при первом токене до 480 мс.', 'M2 or later. Serve ≥95% of developer jobs with the first token in 480 ms or less.'),
    corp:say('Два месяца подряд принять ≥98% спроса с запасом SLA. На тесте компаний решить ≥80%.','Serve ≥98% of demand with headroom for two straight months. Pass 80% of enterprise tests.'),
    agent:say('Успех ≥80% и поддержка длинного контекста через кеш, квантование или V2.','Pass 80% of agent tests and support long contexts with caching, quantization or V2.')
  }[k];
  if(!standard)return '';
  const routine=r.market.industry.routine;
  const previous=s.history.at(-1)?.market.industry.routine;
  const mix=i===1||i===3?xLine(say('Типовые задачи','Routine work'),
    (previous!=null && Math.abs(previous-routine)>.01?xRate(previous)+' → ':'')+xRate(routine)):'';
  return `${mix}${xLine(say('Команда / мес.','Staff / month'),usd(CHANNELS[k].cost))}
    ${ready?xLink(k,xLabel(k)+' · '+xValue(k,r.d[k])):xNotes(standard)+
      xLine(i===2?say('Принято · первый токен','Fill · first token'):say('Пробный расчёт','Trial'),i===2?rateText(rate)+' · '+(d.filled?xTime(d.ttft):'—'):rateText(now.unit.success))+
      (i===1?xLine(say('Стабильных месяцев подряд','Stable months'),a.stable):'')+
      (i===2?xLine(say('Очередь в пике','Peak queue'),xTime(Math.max(...r.windows.map(w=>w.wait))))+(r.market.rows[i].launch?xLine(say('Новые покупатели','Market expansion'),'M'+r.market.rows[i].launch):''):'')+xNotes(say('Условия проверяются по итогам месяца.','Eligibility is checked at month-end.'))}`;
}
function xSegment(s,r,i){
  const x=r.segments[i],u=x.unit,m=r.market.rows[i],d=r.d,first=1-u.retry;
  const gate=xGate(s,r,i);
  const names=[say('Код и инструменты. Повторный запрос тоже занимает GPU.','Code and tools. Retrying consumes capacity too.'),
    say('Длинные документы. Платёж через два месяца, кроме аванса по резерву.','Long documents. Net 60, except for prepaid capacity.'),
    say('Чаты и приложения. Если ответ запоздает, придётся платить компенсации. Часть клиентов уйдёт.','Interactive apps. Slow responses trigger credits and churn.'),
    say('Каждый вызов читает контекст. Счёт будет оплачен в следующем месяце.','Each call rereads context. Payment arrives next month.'),
    say('Обработка архивов. Пакетный тариф позволяет отложить работу до свободного окна.','Processing archives. Batch pricing lets jobs wait for spare capacity.')];
  const pct=(x)=>num(x*100,1);
  return `${xNotes(names[i])}${gate}
    <h4>${say('100 обычных задач','100 standard jobs')} · V${r.generation+1}</h4>
    <div class="xflow"><span><b>${pct(first)}</b>${say('сразу','first pass')}</span><i>+</i><span><b>${pct(u.success-first)}</b>${say('спасено','recovered')}</span><i>=</i><span><b>${pct(u.success)}</b>${say('решено','solved')}</span></div>
    <div class="xtrack xsplit">${xPaint(first,'#62ebc9')}${xPaint(u.success-first,'#76a8ff')}${xPaint(1-u.success,'#ef8b79')}</div>
    ${xLine(say('Повторы','Retries')+(u.fallback?' → Pro':''),pct(u.retry))}
    ${xLine(say('На 1 000 решений','Compute / 1k solved')+' · $2/G1·h',usd(2*u.hours*workloadFactor(r.tech,i===4&&!!d.batchDeal)/u.success/1000,3))}
    ${xLine(say('Клиент платит за 1 000 вызовов','Customer cost per 1k calls'),usd(u.perRequest/1000,2))}
    ${xLine(say('За 1 000 верных ответов','Per 1k correct answers'),usd(u.perSuccess/1000,2))}
    ${xNotes(say('С учётом повторов, до ночных и пакетных скидок. Ошибки моделей частично совпадают.','Includes retries. Before off-peak and batch discounts. Models share some blind spots.'))}
    ${xLine(say('Чувствительность к цене','Price sensitivity'),SEGMENTS[i].elastic>2.5?say('Высокая','High'):say('Средняя','Medium'))}
    ${xLine(say('Проверяемые задачи','Verifiable'),xRate(m.verifiable))}
    ${xLine(say('Проверка за 1 000 задач','Verification / 1k jobs'),usd(m.checkCost/1000,3))}

    ${xLine(say('Ввод · повторяется','Input · reusable'),num(SEGMENTS[i].input*m.context)+' · '+xRate(SEGMENTS[i].reuse*r.market.industry.reuse))}
    ${i===1?xLine(say('Ушли на свои GPU','Self-hosted'),xRate(x.build)):''}
    ${m.threshold?xNotes(say('Новые покупатели с М','New buyers from M')+m.launch+say(' · с первой попытки ',' · first pass ')+xRate(m.minimum)+'–'+xRate(m.threshold)+say('. Текущая точность ','. Current accuracy ')+rateText(first)):''}
    ${x.tasks?`<h4>${say('Вся нагрузка · оценка','All jobs · estimate')}</h4>
    ${xLine(say('Спрос / решено','Demand / solved'),xCount(x.tasks)+' / '+xCount(x.success))}
    ${xLine(say('Выручка / маржа','Sales / contribution'),usd(x.revenue)+' / '+usd(x.cm))}
    ${xLine(say('Задержка / компенсации','Delay / credits'),xTime(x.ttft)+' / '+usd(x.credits))}
    ${xLine('G1·h · '+say('ввод / ответ','prefill / decode'),num(x.prefill)+' / '+num(x.decode))}`:''}
    ${s.month?xHistory(s,i):''}
    ${xButtons([i===4?'batchDeal':i===2?'service':i===3?'agent':'portfolio','input','output','test'],s)}`;
}
// Actual history only. Separation of market growth and customer wins
// matters most at a change of customer mix or a rival price cut.
function xHistory(s,i){
  const h=s.history.slice(-6);
  const local=h.map(r=>r.segments[i].tasks),total=h.map(r=>r.market.rows[i].volume);
  const trend=(a,color)=>{
    const high=Math.max(1,...a);
    return `<span class="xhist" aria-hidden="true">${a.map(n=>`<i style="height:${n/high*100}%;background:${color}"></i>`).join('')}</span>`;
  };
  const volumes=(label,series,color)=>xLine(label+trend(series,color),num(series[0],1)+(h.length>1?' → '+num(series.at(-1),1):''));
  return `<h4>${say('Спрос, млн','Demand, M')} · M${h[0].month}${h.length>1?' – M'+s.month:''}</h4>`+
    volumes(say('Рынок','Market'),total,'#8eb4ff')+volumes(say('У тебя','Yours'),local,XCOLORS[i])+
    xNotes(say('Высота столбцов — доля от пика своей строки.','Each row is scaled to its own peak.'));
}
function xSchedule(s,r){
  const items=exchangeCalendar(s,r);
  return xNotes(say('Сроки поставок и запусков известны. Объём заказов и действия конкурентов станут известны после хода.','Delivery and release dates are known. Actual orders and rivals’ reactions arrive at close.'))+
    items.map(x=>`<button class="xevent" data-x="${x.key}"><em>M${x.date}</em><span>${x.title}<small>${x.detail}${x.date>36?say(' · после продажи',' · after sale'):''}</small></span><i>↗</i></button>`).join('')+
    xNotes(say('Плановые изменения структуры рынка относятся к базовому тренду. Для новых сегментов показан верхний порог точности.','Mix changes are relative to the market trend. New workloads show the strictest first-pass requirement.'));
}
function xRisk(s,r,stress){
  const [a,b]=stress.cases;
  const pair=(k,format=usd)=>xLine(t(k),format(a[k])+' / '+format(b[k]));
  const monthly=xCosts(r);
  return xNotes(say('Два сценария для выбранного плана. Рыночный спрос на 18% ниже или выше ориентира. Меняются также переносы и выборка резерва. Это не границы возможного.', 'Two scenarios for this plan. Market demand runs 18% below or above trend. Deferrals and contract usage also change. Outcomes can fall outside this range.'))+
    `<h4>${say('Спад / всплеск','Low demand / surge')}</h4>`+
    pair('revenue')+pair('profit')+pair('fcf')+pair('cash')+xLine(say('Упущенная выручка','Lost sales'),usd(a.loss)+' / '+usd(b.loss))+
    (stress.low<0?xNotes(say('Дефицит денег к концу месяца означает вынужденную продажу.','A cash shortfall at month-end forces a sale.')):'')+
    `<h4>${say('До переменных затрат','Before variable costs')}</h4>`+
    xLine(say('Платежи с процентами','Payments incl. interest'),usd(monthly,0))+
    xLine(say('Минимум маржи для прибыли','Contribution to break even'),usd(monthly+r.dep,0))+
    xLine('CAPEX',usd(r.capex))+
    xLine(say('Деньги без новых оплат клиентов','Cash before new sales & usage'),usd(s.cash+s.receivable[0]+r.loan-r.capex-monthly))+
    xButtons(['cash','fleet','price'],s);
}
function xMoney(s,r){
  return xLine(say('На старте месяца','Opening cash'),usd(s.cash,0))+
    xLine(say('Оплата старых счетов','Collections due'),usd(s.receivable[0]))+
    xLine(say('Кредит · изменение','Loan change'),signed(r.loan))+
    xLine(say('Долг / проценты','Debt / interest'),usd(r.debt)+' / '+usd(r.interest))+
    xLine('CAPEX',usd(r.capex))+
    xLine(say('Аренда / размещение','Lease / racks'),usd(r.rentCost)+' / '+usd(r.racks))+
    xLine(say('Команда и модели','Team and models'),usd(r.payroll+r.stack))+
    xLine(say('Продажи и SLA','Sales & SLA'),usd(r.commercial+r.support))+
    xLine(say('Проект / поддержка','Project / upkeep'),usd(r.research)+' / '+usd(r.upkeep))+
    xLine(say('Готовность облака','Cloud standby'),usd(r.standby))+
    xLine(say('Питание в простое','Idle power'),usd(r.idlePower))+
    xNotes(say('Компании оплачивают через два месяца, агенты через один. Резерв даёт аванс. Минус на счёте в конце месяца означает продажу.','Enterprise bills settle in two months, agent bills in one. Reserved plans include a prepayment. Negative closing cash forces a sale.'))+
    xButtons(['loan','risk','invest'],s);
}
function xFleet(s,r){
  const n=r.month;
  return xLine(say('Собственные / аренда','Owned / leased'),r.owned+' / '+r.rented+' GPU')+
    xLine(say('Мощность в GPU G1','In G1 equivalents'),num(r.capacity/HOURS,1))+
    xLine('G'+(r.market.gen+1)+' · '+usd(r.market.unit)+'/GPU','×'+num(r.market.speed,2)+' G1')+
    xLine(say('Заказ сегодня · поставка','Order today · delivery'),'M'+(n+2))+
    xLine(say('Аренда с размещением','Lease incl. hosting'),usd(r.market.rent*720,0)+say('/мес.','/mo'))+
    xLine(say('Облако · готовность','Cloud standby'),usd(720*r.market.spot*.047,0)+say('/мес.','/mo'))+
    xLine(say('Облако · работа','Cloud compute'),usd(r.market.spot,2)+'/h')+
    xLine(say('Стойка · 16 мест','Rack · 16 slots'),usd(r.site.monthly)+say('/мес.','/mo'))+
    xNotes(say('Каждая начатая стойка сверх первых 8 GPU оплачивается полностью с момента поставки.','Above eight owned GPUs, you pay for entire racks from delivery.'))+
    s.leases.filter(x=>x.end>=n).map(x=>xLine(x.units+' GPU · '+usd(x.rate,2)+'/h',say('по М','thru M')+x.end)).join('')+
    s.fleet.filter(x=>x.start>n).map(x=>xLine('+'+x.units+' GPU','M'+x.start)).join('')+
    xButtons(['buy','rent','burst','loan','events'],s);
}
function xPricing(s,r){
  const header=say('Цена за миллион токенов','Price per million tokens');
  return `<h4>${header}</h4>`+
    [['Lite',.30,1.10],['Pro',.96,3.50]].map(([k,a,b])=>xLine(k+' · '+say('вход / выход','in / out'),usd(a*r.d.input/100,3)+' / '+usd(b*r.d.output/100,3))).join('')+
    xLine(say('Рынок к старту','Market vs launch'),xRate(r.market.index))+
    xLine(say('Модели · свои / рынок','Models · yours / market'),'V'+(r.generation+1)+' / V'+(r.market.version+1))+
    s.rivals.map((x,i)=>{
      const older=s.history.at(-4)?.rivals[i]||s.history[0]?.rivals[i];
      const focus=x.focus?say('Бизнес и агенты','Enterprise & agents'):say('Массовый API','Retail API');
      return xLine(['Flux','Meridian'][i],(s.month>1?say('с М','from M')+Math.max(1,s.month-3)+' · '+xRate(older.price)+' → ':'')+xRate(x.price))+
        (s.month?xLine(x.invest?focus:say('Разработка','R&D'),usd(x.invest)+' · ×'+num(x.byClient[x.focus],2)):'');
    }).join('')+
    (s.month?xNotes(say('Вложения за последний месяц и производительность на выбранном направлении к старту.','Last month’s R&D and throughput relative to launch in that market.')):'')+
    xNotes(say('Конкуренты меняют ставки после закрытия месяца. Дорогой ответ может окупиться за счёт меньшего числа повторов.','Rivals reset rates after the month closes. A higher price per call can still mean fewer paid retries.'))+
    xButtons(['input','output','billing','night','batchDeal','seg0','seg4'],s);
}
function xSlot(s,r,i){
  const w=r.windows[i],rate=w.capacity/HOURS;
  return (s.foundry?'':`<div class="xdetail-room">${hallScene(r,i,'detail12')}</div>`)+
    xLine(say('Спрос / парк · G1','Demand / fleet · G1'),num(w.demand/HOURS,1)+' / '+num(rate,1))+
    xLine(say('Очередь','Queue'),xTime(w.wait))+
    xLine(say('Лимит облака','Cloud limit'),r.d.burst+' GPU')+
    xLine(say('Работа облака','Cloud compute'),usd(w.cloudHours*r.market.spot))+
    xLine(say('Резерв и очередь','Reserve & buffer'),usd((w.cloudBuffer+w.cloudHeld)*r.market.spot))+
    xLine(say('Упущенная выручка','Lost sales'),usd(w.loss))+
    `<h4>${say('Занято, часы G1','Used, G1 hours')}</h4>`+
    w.mix.map((u,j)=>u?xLine(xLink('seg'+j,xLabel(SEGMENTS[j].id)),num(u)):'').join('')+
    (s.campus?'':xNotes(say('Полоса показывает работу по сегментам. Черта — парк, штриховка — дефицит. После переноса пакетов процент может превышать 100%. Облако покрывает часть пика.', 'Colors show work by customer. The marker is fleet capacity. Stripes show lost demand. Cloud capacity can cover demand above 100%.')))+
    xButtons(['burst','night','batchDeal','service'],s);
}
function xProducts(s,r,focus){
  const n=r.month,rows=r.market.rows;
  const products={scale:say('Короткие задачи','Short jobs'),reason:say('Код с тестами','Code tests'),chain:say('Цепочки','Workflows')};
  const priority=focus==='agent'?'chain':focus==='effort'?'reason':null;
  const cards=Object.entries(products).sort(([a],[b])=>Number(b===priority)-Number(a===priority)).map(([k,title])=>{
    const a=r.products[k],date={scale:23,reason:25,chain:27}[k];
    if(!a)return xLine(title,n<date?'M'+date:say('Нет заказов','No jobs'));
    const other=k==='chain'||(k==='reason'&&r.d.effort)?step(s,{...r.d,...(k==='chain'?{agent:1}:{effort:0})},true).report:null;
    const cost=a.served&&a.solved?usd((a.revenue-a.cm)/a.solved/1000,2):'—';
    return `<h4>${title} · ${xCount(a.tasks)}</h4>`+
      xLine(k==='chain'?say('Вся цепочка · сразу / с повторами','Entire workflow · first / retried'):say('Сразу / с повторами','First pass / with retries'),a.served?rateText(a.first)+' / '+rateText(a.accuracy):'—')+
      (k==='chain'?xLine(say('Вызовов на успех','Calls per success'),a.solved?num(a.attempts/a.solved,1):'—'):'')+
      xLine(say('Задержка / проверки','Delay / checks'),xTime(a.delay)+' / '+usd(a.check))+
      xLine(say('Переменные / тыс. решений','Variable cost / 1k solved'),cost)+
      xLine(say('Маржа продукта','Product contribution'),usd(a.cm))+
      xLine(say('Вытеснено своих вызовов','Own calls displaced'),xCount(a.removed))+
      (k==='chain'||(k==='reason'&&r.d.effort)?xNotes((k==='chain'?say('К одиночным вызовам. ','Vs single calls. '):say('К ответу сразу. ','Vs direct answers. '))+xProductDifference(r,other,k)): '');
  }).join('');
  const verified=recordOf(s).reviewed;
  const terms=!available(s,'billing')?xLine(say('Оплата за результат · проверяемые задачи','Outcome billing · verifiable jobs'),num(verified)+' / 850'+say(' млн','M')):'';
  return terms+(priority?'':xNotes(say('На типовых задачах Lite точнее, чем на сложных. Срочные запросы теряют ценность при задержке. В цепочке важен результат всех шагов.','Lite does better on routine work. Delay costs more on urgent jobs. A workflow must pass every step.')))+
    cards+xButtons(['effort','agent','billing','portfolio','input','output'],s)+
    (n>=25?chainMarket(r.market).map(x=>xLine(x.steps+say(x.steps===3?' шага · рынок':' шагов · рынок',' steps · market'),x.pool?xCount(x.pool):'M'+(x.steps===3?27:30))).join(''):'')+
    xLine(say('Срочные запросы','Latency-sensitive jobs'),xRate(r.market.industry.urgent))+
    xLine(say('Автоматизация проверок','Test automation'),xRate(r.market.industry.automation))+
    xLine(say('Этапы проверки','Checks per job'),r.market.industry.checks)+
    xLine(say('Проверяемые заказы агентов','Verifiable agent jobs'),xRate(rows[3].verifiable))+
    xButtons(['seg2','seg1','seg3','deal','sales'],s);
}
function xChoice(s,r,k,v,stress){
  if(s.foundry&&k==='project')return fProjects(s,r,v);
  if(k==='project')return xNotes(say('Один новый проект за месяц. Оплата сразу, поддержка с запуска.','One new project per month. Pay upfront, then monthly upkeep from launch.'))+
    (r.d.project?xLink('test',say('Проверить на своих задачах','Test on your jobs')):'')+xRoadmap(s,r);
  const old=decisionsFor(s),n=r.month,d=r.d,m=r.market;
  const options=exchangeOptions(s,r,k);
  const group=`<div class="xchoices">${options.map(val=>`<button data-xset="${k}" data-v="${val}" aria-pressed="${val===d[k]}">${xValue(k,val)}${s.foundry&&k==='effort'&&val?say(' ток.',' tok'):''}</button>`).join('')}</div>`;
  const entry=d[k]!==old[k]?xLink('undo:'+k,say('Вернуть ','Restore ')+xValue(k,old[k])):'';
  const unchanged={...d,[k]:old[k]};
  const base=step(s,unchanged,true).report;
  const bill=r.cloudCost+r.standby;
  const price={buy:say('Платишь сразу. Два месяца до поставки.','Pay now. Delivery takes two months.'),
    rent:say('GPU работают сразу. Платишь год, включая простой.','Starts now. Pay for a year, including idle hours.'),
    loan:say('1% в месяц на остаток долга. Лимит $2,4 млн.','1% per month on outstanding debt. $2.4M limit.'),
    burst:say('Платишь за готовность каждого GPU и за фактические часы работы и резерва.','Pay per GPU on standby, plus hours used for compute and headroom.'),
    night:say('Скидку получают и те, кто и так заказывал ночью.','The discount also applies to existing night traffic.'),
    batchDeal:say('Скидка за право отложить пакеты до 18 часов. Ночью действует большая из двух скидок.','Delay jobs by up to 18 hours. The larger discount applies at night.'),
    portfolio:say('Lite → Pro передаёт ошибку на доработку. По сегменту — Pro для компаний и агентов, Lite для остальных.','Lite → Pro escalates a failed attempt. Routing by segment uses Pro for enterprise and agents, Lite elsewhere.'),
    effort:say('Модель думает до первого ответа. Часть заказчиков требует пройти тест сразу. В цепочках обдумывание идёт на планирование.','Reasoning comes before the first answer. Some clients require a first-pass solution. Agents spend this budget planning.'),
    agent:say('Оплата через месяц. Цепочки читают всю историю и могут вытеснять обычные вызовы.','Net 30. Workflows reread the entire context and can displace API calls.'),
    service:say('Часть мощности остаётся свободной для быстрых ответов. Пакеты используют остаток.','Hold back capacity to keep queues short. Batch jobs can use the slack.'),
    billing:say('Только задачи с тестом можно продать за результат. За проверки платишь и при неудаче.','Only verifiable work can be billed per success. Failed checks cost money too.'),
    sales:say('Команда привлекает выбранных клиентов. Расходы постоянны при любом объёме.','Targeted sales attract one customer group. You pay even in a slow month.'),
    deal:say('На шесть месяцев закрепляется цена Pro. Резерв даёт аванс, но занимает парк, даже когда покупатель не использует лимит.','Lock Pro rates for six months. Reserved work prepays a minimum but ties up capacity even when idle.'),
    caching:say('Скидка 85% на повторный ввод. Вычислений меньше, памяти нужно больше.','Cached input earns 85% less. Fewer computations use more memory.'),
    compression:say('Сжатие экономит мощность и снижает точность.','Quantization trades accuracy for throughput.'),
  }[k];
  let detail='';
  if(k==='buy'||k==='rent'){
    const end=k==='buy'?n+2:n+11;
    detail=(k==='buy'?xLine('CAPEX',usd(r.capex,0))+xLine(say('Поставка','Delivery'),'M'+end)+xLine(say('Добавится за стойки / мес.','Extra rack cost / month'),usd(footprint(s.seed,r.owned+r.pendingUnits).cost-r.racks)):
      xLine(say('До конца М','Through M')+end,usd(d.rent*m.rent*720,0)+say('/мес.','/mo'))+xLine(say('За 12 месяцев','12-month commitment'),usd(d.rent*m.rent*720*12)))+
      xLine(say('Месяцев работы до продажи','Months in service before exit'),k==='buy'?Math.max(0,37-end):Math.min(12,37-n))+
      (end>36?xNotes(k==='buy'?say('До продажи заказ не начнёт работать. Учитывается стоимость переуступки.','The order will not arrive by exit. Its transfer value counts.'):say('Обязательства перейдут покупателю. Аренда дороже рынка снижает оценку.','The buyer inherits the lease. Above-market rent reduces equity.')):'')+xFleet(s,r);
  }else if(k==='loan')detail=xMoney(s,r);
  else if(k==='burst'||k==='service')detail=xLine(say('Готовность','Standby'),usd(r.standby))+xLine(say('Вычисления','Compute'),usd(r.cloudWorkCost))+xLine(say('Резерв','Buffer & holds'),usd(r.cloudBufferCost+r.cloudHeldCost))+xLine(say('Счёт за облако','Cloud bill'),usd(bill))+xLine('SLA',usd(r.support))+xLine(say('Компенсации','Credits'),usd(r.credits))+xButtons(['night','rent','buy','service'],s);
  else if(k==='night'||k==='batchDeal')detail=xLine(say('Ночью без переноса','Organic night jobs'),xCount(r.organic))+xLine(say('Сдвиг с дня','Daytime shifts'),xCount(r.moved))+xLine(say('Новый спрос ночью','New night demand'),xCount(r.added))+xLine(say('Скидка прежним заказам','Discount on existing sales'),usd(r.cannibalized))+xLine(say('Пакеты с отсрочкой','Deferred batch jobs'),xCount(r.batchShift))+xLine(say('Скидки на пакеты','Batch discounts'),usd(r.batchDiscount))+xLine(say('Счёт за облако','Cloud bill'),usd(bill))+xButtons(['seg4','night','batchDeal','burst'],s);
  else if(['input','output'].includes(k))detail=xPricing(s,r);
  else if(k==='deal')detail=(r.deal?xLine(say('Объём / мес.','Monthly volume'),xCount(r.deal.tasks))+xLine(say('Цена за месяц','Monthly fee'),usd(r.deal.fee))+xLine(say('Аванс','Advance'),usd(r.reserveCash))+xLine(say('По месяц','Through'),'M'+r.deal.end):'')+xLine(say('Поддержка при закрытом API','Support if API closed'),usd(r.contractSupport))+xButtons(['corp','cash'],s);
  else if(k==='sales')detail=xLine(say('В месяц','Per month'),usd(r.commercial))+xButtons(['price','products'],s);
  else if(k==='live'||k==='corp')detail=xSegment(s,r,xIndex(k));
  else if(k==='portfolio'||k==='compression'||k==='caching')detail=xLine(say('Расходы на модели','Model overhead'),usd(r.stack))+xLine(say('Скидка за кеш','Cache discount'),usd(r.cacheDiscount))+xBench(s,r,v);
  else detail=(k==='agent'?xLine(say('Поддержка в месяц','Support / month'),usd(d.agent?CHANNELS.agent.cost:0)):'')+xLine(say('Проверки · все услуги','Checks · all services'),usd(r.verification))+xProducts(s,r,k);
  const changed=d[k]!==old[k]&&!['buy','loan'].includes(k);
  if(s.foundry)return fChoice(s,r,k,group,price,detail,base,changed);
  const margins=changed?['soft','rush'].map((test,i)=>signed(stress.cases[i].cm-step(s,unchanged,test).report.cm)):[];
  const trade=changed&&['agent','effort'].includes(k)?xProductDifference(r,base,k==='agent'?'chain':'reason'):'';
  const facts=changed?`<div class="xdelta">${xLine(say('Изменение объёма','Change in jobs served'),xCount(r.filled-base.filled))}
    ${xLine(say('Δ маржи · спад / всплеск','Δ contribution · low / surge'),margins.join(' / '))}
    ${Math.abs(xCosts(r)-xCosts(base))>.5?xLine(say('Изменение платежей','Change in outlays'),signed(xCosts(r)-xCosts(base))):''}
    ${trade?xNotes(say('При обычном спросе. ','At trend demand. ')+trade):''}</div>`:'';
  return group+entry+(price?xNotes(price):'')+facts+detail;
}
// Compare like with like. Accounting movements below are observed differences;
// only the no-edit rerun holds the realized market fixed.
function bridge141(r,b){
  const cloud=fBill(r)-fBill(b);
  const items=[
    ['price',say('выручка','revenue'),r.revenue-b.revenue],
    ['burst',say('счёт за облако','cloud bill'),cloud],
    ['rent',say('аренда','lease cost'),r.rentCost-b.rentCost],
    ['project',say('разработка','engineering'),r.research-b.research],
    ['finance',say('налог','tax'),r.tax-b.tax],
    ['trial',say('переменные расходы без облака','other variable costs'),r.variable-b.variable-r.cloudCost+b.cloudCost],
    ['project',say('поддержка технологий','technology upkeep'),r.upkeep-b.upkeep],
    ['products',say('поддержка услуг','service overhead'),r.payroll-b.payroll],
    ['portfolio',say('обслуживание моделей','model costs'),r.stack-b.stack],
    ['sales',say('расходы на продажи','sales team cost'),r.commercial-b.commercial],
    ['service',say('резерв для SLA','SLA coverage'),r.support-b.support],
    ['loan',say('проценты','interest'),r.interest-b.interest],
    ['fleet',say('амортизация','depreciation'),r.dep-b.dep],
    ['fleet',say('стойки и питание в простое','racks and idle power'),r.fixed-b.fixed-r.standby+b.standby-r.payroll+b.payroll-r.stack+b.stack]
  ];
  const delta=r.profit-b.profit;
  const drivers=items.filter(([,label,n],i)=>Math.abs(n)>=.5&&(i?-n:n)*delta>0).sort((a,b)=>Math.abs(b[2])-Math.abs(a[2]));
  const [key,label,value]=drivers[0]||[];
  if(!key)return {key:'finance',text:say('разница в прибыли меньше $1','net income differs by less than $1')};
  const jobs=r.filled-b.filled;
  const detail=key==='price'&&Math.abs(jobs)>.05?say(', принято ',', served ')+delta14(jobs)+say(' млн задач','M jobs'):'';
  // More jobs can still mean less revenue. Show the realized yield rather
  // than guessing whether prices, customer mix or discounts caused it.
  const yieldChange=detail&&value*jobs<0&&b.filled>0&&r.filled>0?
    say(' Выручка на 1 000 принятых задач ',' Revenue per 1,000 served ')+
      usd(b.revenue/b.filled/1000,2)+' → '+usd(r.revenue/r.filled/1000,2)+'.':'';
  const forecast=label[0].toUpperCase()+label.slice(1)+
    (value<0?say(' ниже прогноза на ',' came in below forecast by '):say(' выше прогноза на ',' exceeded forecast by '))+usd(Math.abs(value))+
    (detail?say('. Принято на ','. The company served ')+xCount(Math.abs(jobs))+
      (jobs<0?say(' задач меньше',' fewer jobs'):say(' задач больше',' more jobs')):'')+'.'+yieldChange;
  return {key,text:label+' '+fNeutral(value)+detail,forecast};
}
function recap141(f){
  const {r,prev,expected:e,baseline:b,delta,changes}=f;
  const gap=r.profit-e.profit;
  const change=prev?r.profit-prev.profit:0;
  const drop=(prior,diff)=>prior&&((r.profit<0&&prior.profit>=0)||diff < -Math.max(1000,Math.abs(prior.profit)*.10,prior.revenue*.015));
  const shock=drop(e,gap),decline=drop(prev,change);
  const month=decline&&(!shock||Math.abs(change)>Math.abs(gap)*2);
  const driver=bridge141(r,month?prev:e);
  const lead=month?say('Прибыль к М','Profit vs M')+prev.month+' '+signed(change)+' · '+driver.text:driver.forecast||driver.text;
  const impact=changes.length?bridge141(r,b):null;
  const context=month||shock||Math.abs(gap)>=Math.max(500,.02*Math.abs(e.profit))||!changes.length;
  const reason=context?lead:
    Math.abs(delta)>=.5?say('Эффект правок · ','Edits · ')+impact.text:lead;
  const priority=!!(shock||decline||f.opened.length||(prev&&prev.loss<.5&&r.loss>Math.max(5000,r.revenue*.04))||
    (Math.abs(delta)>1500&&changes.length&&(delta*(prev?change:gap)<0||delta*f.estimate<0)));
  return {gap,change,reason,priority,driver,impact};
}
function review141(s,f){
  const {r,prev,expected:e,baseline:b,changes,delta}=f;
  const {gap,change,driver,impact}=recap141(f);
  const forecast=bridge141(r,e);
  const links=[driver.key,...changes.map(x=>x.key),impact?.key,
    ...(r.loss>.5?['burst','rent','output']:[]),...f.opened.map(x=>x.key)];
  const line=(name,value)=>xLine(name,signed(value));
  const event=f.opened.length||changes.some(x=>['project','buy','night','agent','effort','portfolio','billing'].includes(x.key));
  const lesson=event?xLesson(f):'';
  return `<h4>M${r.month} · ${say('Чистая прибыль','Net income')}</h4>
    ${xLine(say('Прогноз → факт','Forecast → actual'),money141(e.profit)+' → '+money141(r.profit))}
    ${line(say('Отклонение от прогноза','Actual vs forecast'),gap)}
    ${xNotes(forecast.forecast||forecast.text)}
    ${prev?line(say('К М','Vs M')+prev.month,change)+xNotes(say('За месяц · ','Month over month · ')+bridge141(r,prev).text):''}
    <h4>${say('Решения на том же рынке','Decisions on the same market')}</h4>
    ${changes.length?
      xLine(say('Прибыль без правок','Net income without edits'),money141(b.profit))+
      line(say('Весь план · влияние на прибыль','Full plan · net impact'),delta)+
      xLine(say('Выручка / расходы с налогом','Sales / costs incl. tax'),fNeutral(r.revenue-b.revenue)+' / '+fNeutral(r.revenue-b.revenue-delta))+
      (Math.abs(r.cash-b.cash-delta)>.5?line(say('Влияние на остаток денег','Change in closing cash'),r.cash-b.cash):'')+
      xLine(say('Прогноз эффекта правок','Expected impact of edits'),signed(f.estimate)):
      xNotes(say('План не менялся.','You kept the original plan.'))}
    ${lesson?xNotes(lesson):''}
    ${changes.length>1?'<h4>'+say('По одной правке · прибыль','Individual edits · net income')+'</h4>'+
      changes.map(x=>xLine(xLabel(x.key)+' · '+xValue(x.key,x.after),signed(x.profit))).join('')+
      xNotes(say('Отменяем по одной правке, сохраняя остальные. Эти эффекты нельзя складывать.','We undo one edit at a time, keeping the others. Effects overlap.')):''}
    ${f.started.filter(x=>xMilestone(x)!==lesson).map(x=>xNotes(xMilestone(x))).join('')}
    <h4>${say('К решениям М','Open decisions for M')+(r.month+1)}</h4>
    ${xButtons([...new Set(links.filter(Boolean))],s)}`;
}
function xMonthly(s,prior){
  if(!s.month)return '';
  const f=closingFacts(s,prior),{r,prev,baseline:b,expected:e,changes}=f;
  const was=prev||e;
  const details=xLesson(f);
  return (s.campus?review141(s,f):xNotes(details)+
    xLine(say('Прибыль · расчёт → факт','Net income · estimate → actual'),usd(e.profit)+' → '+usd(r.profit))+
    (prev?xLine(say('К прошлому месяцу','Month over month'),signed(r.profit-prev.profit)):'')+
    (changes.length?xLine(say('Без новых решений','Without edits'),usd(b.profit))+xLine(say('Эффект плана · расчёт → факт','Plan impact · estimate → actual'),signed(f.estimate)+' → '+signed(f.delta))+xLine(say('Эффект на деньги','Cash impact'),signed(r.cash-b.cash))+
      changes.map(x=>xLine(xLabel(x.key)+' · '+xValue(x.key,x.after),signed(x.profit))).join('')+
      xNotes(say('При том же рынке отменяем по одному изменению. Эффекты пересекаются.','Each edit is undone in isolation on the same market. Effects overlap.')):'')+
    f.started.filter(x=>xMilestone(x)!==details).map(x=>xNotes(xMilestone(x))).join(''))+
    `<h4>${prev?'M'+prev.month:say('Расчёт','Estimate')} → M${r.month}</h4>`+
    [[say('Спрос, млн','Demand, M'),x=>num(x.tasks,1)],[say('Решено от спроса','Solved / demand'),x=>rateText(ratio(x.success,x.tasks))],[say('Загрузка','Utilization'),x=>rateText(x.utilization)],['$/1M '+say('токенов','tokens'),x=>usd(x.costPerMillion,3)],[say('Облако','Cloud'),x=>usd(x.cloudCost+x.standby)],['FCF',x=>usd(x.fcf)],['Flux / Meridian',x=>x.rivals.map(y=>xRate(y.price)).join(' / ')]].map(([name,fmt])=>xLine(name,fmt(was)+' → '+fmt(r))).join('')+
    `<h4>${say('Изменение маржи','Contribution change')}</h4>`+
    r.segments.map((x,i)=>x.tasks||was.segments[i].tasks?xLine(xLabel(x.id),signed(x.cm-was.segments[i].cm)):'').join('')+xLink('reports');
}
function xFocus(s,r,v,prior,stress){
  const k=v.key||'seg0',seg=k.startsWith('seg'),slot=k.startsWith('slot');
  let title=seg?xLabel(SEGMENTS[+k[3]].id):slot?xWindow(+k[4]):xLabel(k);
  let body;
  if(k==='overview')body=fOverview(s,r)+fSignal(s,r);
  else if(k==='trail'||k.startsWith('trace-')){title=xLabel('trail');body=fTrail(s,k)}
  else if(seg)body=xSegment(s,r,+k[3]);
  else if(slot||k==='trial')body=xSlot(s,r,slot?+k[4]:r.windows.indexOf(r.windows.reduce((a,b)=>a.demand>b.demand?a:b)));
  else if(k==='events')body=xSchedule(s,r);
  else if(k==='month')body=xMonthly(s,prior);
  else if(k==='risk')body=s.foundry?fExposure(s,r,stress):xRisk(s,r,stress);
  else if(k==='fleet')body=(s.foundry?fCostCurve(s,r):'')+xFleet(s,r);
  else if(k==='cash')body=xMoney(s,r);
  else if(k==='price')body=xPricing(s,r);
  else if(k==='products')body=xProducts(s,r);
  else if(k==='test')body=xBench(s,r,v)+xNotes(say('В разработке','In development')+' · '+((r.schedule||s.projects).filter(x=>x.start>r.month).map(x=>xLabel(x.name)+' M'+x.start).join(', ')||'—'));
  else if(k==='value')body=(s.month?equityPanel(s,0,true,v.origin,false,true)+explainValue(s.history.at(-1),s.history.at(-2)):'')+xNotes(say('При продаже учитываются средняя операционная прибыль за 6 и 12 месяцев, деньги, долги покупателей и кредит. Слишком дорогая аренда снижает цену.','Exit value reflects average operating profit over 6 and 12 months, cash, receivables and debt. Above-market leases reduce the price.'))+xLine(say('До продажи, мес.','Months to exit'),36-s.month)+xLink('reports');
  else if(k==='invest')body=s.month?investmentTrail(s,s.month):'';
  else if(k==='edits'&&s.foundry)body=fOrders(s,r)+fExposure(s,r,stress);
  else if(k==='edits')body=differences(s,r).map(x=>xLink(x.key,xLabel(x.key)+' · '+xValue(x.key,x.before)+' → '+xValue(x.key,x.after))).join('')+xRisk(s,r,stress);
  else if(k in decisionsFor(s) && xFlag(k,s))body=xChoice(s,r,k,v,stress);
  else if(xIndex(k)>=0)body=xSegment(s,r,xIndex(k));
  else {title=xLabel('events');body=xSchedule(s,r);}
  return `<div class="xinspect"><div class="xbetween"><b>${title}</b><button data-x="dismiss" class="xmobile">×</button></div><div class="xbody">${body}</div></div>`;
}
export function exchangeReports(s,v){
  const m=Math.min(s.month,v.period||s.month);
  const a=v.report||'pnl';
  const panes=['pnl','units','bridge','load','market','invest','value'];
  if(!s.month)return xNotes(say('Первый отчёт появится после закрытия М1.','Close M1 to see your first statement.'));
  const r=s.history[m-1],prev=s.history[m-2],before=replay(s,s.history.slice(0,m-1).map(x=>x.d));
  const cf=compareMonth(before,r,false);
  return `<div class="xreports"><div class="xchoices">
    ${s.history.map(x=>`<button data-period12="${x.month}" aria-pressed="${x.month===m}">M${x.month}</button>`).join('')}</div>
    <div class="xchoices">${panes.map(k=>`<button data-report12="${k}" aria-pressed="${a===k}">${xLabel(k)}</button>`).join('')}</div>
    ${a==='invest'?investmentTrail(s,m):a==='value'?explainValue(r,prev):reportPanel(a,r,prev,cf)}
    <div class="xchoices"><button data-action="download">JSON</button><button data-action="csv">CSV</button></div></div>`;
}
export function exchangeFloor(s,r,v,prior,retryBanner,lang,stored){
  if(s.campus)return campusFloor(s,r,v,prior,retryBanner,lang,stored);
  if(s.foundry)return foundryFloor(s,r,v,prior,retryBanner,lang,stored);
  const n=r.month,prev=s.history.at(-1),items=exchangeCalendar(s,r),stress=dispatchCases(s,r);
  const edits=differences(s,r).length,opening=openingValue(s);
  const risky=stress.low<0;
  const cost=xCosts(r);

  const next=`<button class="xplay" data-action="play">${say('Завершить М','Close M')}${n} →</button>`;
  const flag=`<button class="xstatus ${risky?'xwarn':''}" data-x="risk"><span>${risky?say('Риск продажи','Sale risk'):say('Деньги · спад / всплеск','Cash · low / surge')}</span><b>${usd(stress.low)===usd(stress.high)?'≈ '+usd(stress.low):stress.cases.map(x=>usd(x.cash)).join(' / ')}</b> ↗</button>`;
  const time=s.projects.filter(x=>x.start>n).map(x=>xLabel(x.name)+' M'+x.start);
  const current=benchmark(r),start=benchmark(s.history[0]||r);
  const stack=xLink('test','16 GPU · '+xCount(current.solved)+(s.month?' · ×'+num(current.solved/start.solved,2):say(' / мес.',' / mo')));
  const build=r.d.project && xProjects[r.d.project-1];
  const service=xLink('project',build?xLabel(build)+' M'+(n+PROJECTS[build][1]):time[0]||say('Разработка','Engineering'));
  const rival=s.rivals.map((x,i)=>({x,i,was:s.history.at(-4)?.rivals[i]}))
    .filter(z=>z.was).sort((a,b)=>Math.abs(b.x.price-b.was.price)-Math.abs(a.x.price-a.was.price))[0];
  const signal=n>=13&&rival?xLink('price',['Flux','Meridian'][rival.i]+' · '+xRate(rival.was.price)+' → '+xRate(rival.x.price)):
    xLink('buy',say('Заказ сегодня → М','Order today → M')+(n+2));
  const pipeline=`<div class="xtech">${service}${stack}${signal}</div>`;

  return `<div class="xfloor" data-year="${Math.ceil(n/12)}" data-month="${n}" data-side="${v.side||''}">
    <header class="xtop">
      <div class="xbrand"><div class="chip">${'<i></i>'.repeat(9)}</div><span>INFERENCE<small>${s.seed} · v12</small></span></div>
      <button data-x="events" class="xstage">М${n} / 36 <small>${xYear(n)}</small></button>
      <button data-x="cash" class="xkpi">${xLabel('cash')}${xAmount(s.cash)}</button>
      <button data-x="value" class="xkpi">${xLabel('value')}${xAmount(prev?.equityValue??opening)}</button>
      ${prev?`<button data-x="month" class="xkpi xl">FCF M${s.month}${xAmount(prev.fcf)}</button>`:''}
      ${xRates(s,r)}<div class="xtools">${s.month?'<button data-x="reports">'+xLabel('reports')+'</button>':''}<button data-action="menu">${say('Партия','Game')}</button><button data-action="rules">?</button><button data-action="lang">${lang==='ru'?'EN':'RU'}</button></div>${next}
    </header>
    ${retryBanner||''}${stored?'':xNotes(say('Не удалось сохранить партию.','Save failed.'))}
    <div class="xgrid">
      <aside class="xcard xleft">
        <div class="xrail"><div class="xbetween"><b>${xLabel('edit')}${edits?' · '+edits:''}</b>${edits?'<button data-action="reset" class="xlink">'+say('Сбросить','Reset')+'</button>':''}<button class="xmobile" data-x="dismiss">×</button></div>
        <div class="xshortcuts">${[['fleet','GPU'],['price',xLabel('price')],['test',say('Стек','Stack')],['products',say('Услуги','Services')]].filter(([k])=>k!=='products'||['live','corp','agent','sales'].some(k=>xFlag(k,s))).map(([k,label])=>`<button data-jump12="${k}">${label} ↓</button>`).join('')}</div></div>
        ${xLevers(s,r,v)}
      </aside>
      <div class="xmain">
        ${v.origin&&s.month?equityPanel(s,0,false,v.origin,true,false,v.fork):''}
        ${xReceipt(s,prior,r)}
        ${xCalendarStrip(s,r,items)}
        ${xMatrix(s,r,v)}
        ${n>=23?xMarketDesk(s,r):n>=13?pipeline:''}
        ${xCustomers(s,r,v)}
        ${xRates(s,r)}
        ${n<13?pipeline:''}
      </div>
      <aside class="xright">
        <div class="xcard xcontext">
          <div class="xnav">${['seg0','test','products','cash'].map((k,i)=>`<button data-x="${k}" aria-pressed="${v.key===k}">${[say('Задача','Unit'),say('Тест','Bench'),xLabel('products'),xLabel('cash')][i]}</button>`).join('')}</div>
          ${xFocus(s,r,v,prior,stress)}
        </div>
        <section class="xcard xplan">
          <div class="xbetween"><b>${xLabel('risk')}</b><button data-x="edits" class="xlink">${edits?say('Изменений · ','Edits · ')+edits:say('Без изменений','Unchanged')} ↗</button></div>
          ${n>=25?xLine(xLink('value',say('Ср. EBIT · 6 / 12 мес.','Avg EBIT · 6 / 12 mo')),usd(prev.recentEBIT)+' / '+usd(prev.annualEBIT)):''}
          ${xLine(say('Обязательства + CAPEX','Fixed outlays + CAPEX'),usd(cost+r.capex))}
          ${xLine(say('Маржа / GPU·ч','Contribution / GPU h'),usd(r.cmHour,2))}
          ${xLine(xLink('risk',say('Прибыль · спад / всплеск','Profit · low / surge')),stress.cases.map(x=>usd(x.profit)).join(' / '))}
          ${flag}
        </section>
      </aside>
    </div>
    <div class="xdock"><div class="xdock-info">${flag}<button data-x="edits">${say('Правки','Edits')} · ${edits}</button></div>
      <div><button data-x="edit">${xLabel('edit')}</button><button data-x="${v.key||'seg0'}">${say('Разбор','Inspect')}</button>${next}</div></div>
    </div>`;
}

// 13. Cost basis at the current quote, not an estimate of exit value.
export function fleetHourCost(s,r,units=r.d.buy||8){
  const m=r.market,q=units*720;
  const before=r.owned+r.pendingUnits-r.d.buy;
  const racks=footprint(s.seed,before+units).cost-footprint(s.seed,before).cost;
  const lease=m.rent*q, idle=q*.34*m.power,capex=m.unit*units;
  const fixed=racks+idle+capex/36;
  const hour=u=>[fixed/(q*u)+.78*m.power, m.rent/u,m.spot*(1+.047/u)];
  return {racks,idle,lease,capex,hour,cross:(m.rent/m.spot-.047)};
}
function fCostCurve(s,r){
  const units=r.d.buy||r.d.rent||r.d.burst||8,{hour,cross}=fleetHourCost(s,r,units);
  const levels=[.25,.5,.75,1];
  return `<div class="cost13"><h4>${say('Цена занятого часа','Cost per busy hour')} · ${units} × G${r.market.gen+1}</h4>
  <div>${[xLabel('load'),say('Свои','Owned'),say('Аренда','Lease'),say('Облако','Cloud')].map(a=>'<b>'+a+'</b>').join('')}
  ${levels.map(u=>'<b>'+xRate(u)+'</b>'+hour(u).map(v=>'<span>'+usd(v,2)+'</span>').join('')).join('')}</div>
  ${cross>0&&cross<1?xLine(say('Аренда = облако при','Lease = cloud at'),rateText(cross)):''}
  ${xNotes(say('Новые GPU по текущим ставкам. Покупка включает стойки, питание и амортизацию за 36 мес. Без процентов и облачного резерва сверх работы.', 'New GPUs at current quotes. Ownership includes racks, power and 36-month depreciation. Excludes financing and idle cloud buffers.'))}</div>`;
}
const fMonthly=v=>usd(v)+say('/мес.','/mo');
const fBill=r=>r.cloudCost+r.standby;
function fTerms(s,r,k){
  const m=r.market,n=r.month,d=r.d,v=d[k],a=fleetHourCost(s,r);
  const binding=say('После хода отменить нельзя.','Binding once the month closes.');
  const change=say('Сейчас · пересмотр ежемесячно','Now · adjustable monthly');
  if(k==='rent')return v?usd(v*m.rent*720,0)+say('/мес.','/mo')+' × 12 ≈ '+usd(v*m.rent*8640)+' · M'+n+'–'+(n+11)+'. '+binding:
    '8 GPU · '+fMonthly(m.rent*5760)+' × 12 = '+usd(m.rent*69120);
  if(k==='buy')return (v?usd(r.capex):usd(m.unit)+'/GPU')+say(' сейчас → поставка М',' now → online M')+(n+2)+(v?
    ' · '+say('стойки и простой ','racks & idle power ')+fMonthly(a.racks+a.idle)+' '+binding:'');
  if(k==='burst')return say('Готовность ','Standby ')+fMonthly(r.standby)+' + '+usd(m.spot,2)+say('/ч включая резерв. ','/h incl. buffer. ')+change;
  if(k==='project'&&v){const key=xProjects[v-1],p=PROJECTS[key];
    return xLabel(key)+' · '+usd(p[0])+say(' сейчас. С М',' now. From M')+r.schedule.at(-1).start+' · '+fMonthly(p[2])+' '+binding+(r.schedule.at(-1).start>36?say(' Запуск после продажи.',' Goes live after exit.'):'')}
  if(k==='loan')return say('Сейчас ','Now ')+signed(r.loan)+say(' · проценты ',' · interest ')+fMonthly(r.interest)+say('. Досрочно без комиссии.','. No prepayment fee.');
  if(k==='deal')return r.deal?'Pro · '+xCount(r.deal.tasks)+say(' в мес. до М','/mo through M')+r.deal.end+'. '+binding:say('Pro · обязательства на 6 месяцев','Pro · six-month commitment');
  const fixed={sales:r.commercial,service:r.support,portfolio:r.stack,live:d.live*CHANNELS.live.cost,
    corp:d.corp*CHANNELS.corp.cost+r.contractSupport,agent:d.agent?CHANNELS.agent.cost:0}[k];
  if(fixed!=null)return fMonthly(fixed)+' · '+change;
  if(k==='input'||k==='output'){
    const rates=k==='input'?[.3,.96]:[1.1,3.5];
    return 'Lite '+usd(rates[0]*v/100,3)+' · Pro '+usd(rates[1]*v/100,3)+(k==='input'?say(' за 1 млн входных токенов. ',' per 1M input tokens. '):say(' за 1 млн выходных токенов. ',' per 1M output tokens. '))+change;
  }
  return change;
}
function fOrders(s,r){
  return differences(s,r).map(x=>xLink(x.key,xLabel(x.key)+' · '+xValue(x.key,x.after))+xNotes(fTerms(s,r,x.key))).join('');
}
// The baseline for a single edit keeps all other controls at their planned values.
// The whole plan starts from the saved settings, including ongoing commitments.
function why141(k,hint){
  const reason={
    burst:say('Облако подхватывает пики. За готовность платишь даже при простое. Часы резерва тоже входят в счёт.','Cloud GPUs cover peaks. Even idle capacity incurs a standby fee. Reserved hours also count toward the bill.'),
    rent:say('GPU доступны сразу и сокращают очередь. Если пик длится два часа, аренду всё равно платишь за полные сутки весь год.','Leased GPUs cut queues immediately. A two-hour peak still costs you a full day of rent, every day for a year.'),
    buy:say('Платишь сразу. Через два месяца начнутся амортизация и расходы на питание GPU. До поставки очередь не сократится.','Cash leaves now. Depreciation and power bills start on delivery in two months. Until then the queue stays the same.'),
    loan:say('Кредит пополняет счёт. Прибыль снижают проценты, а при продаже из стоимости компании вычтут остаток долга.','Borrowing adds cash. Interest reduces earnings and outstanding debt comes out of your sale proceeds.'),
    input:say('Длинные запросы особенно чувствительны к цене ввода. При скидке за прежний объём текста ты получишь меньше.','Long prompts make input prices matter. Lower rates also cut what you earn on existing traffic.'),
    output:say('Длинные ответы занимают GPU дольше. Низкая цена может привлечь больше заказов, чем выдержит парк. Высокая оставит часть GPU без работы.','Long replies tie up GPUs. Lower rates can bring in more work than the fleet can handle. Higher rates can leave GPUs idle.'),
    night:say('Перенос освобождает дневные часы. Экономия зависит от того, понадобилось ли бы облако. Скидку получат и прежние ночные клиенты.','Shifting jobs frees daytime capacity. Savings depend on how much cloud time you avoid. Existing nighttime customers get the discount too.'),
    batchDeal:say('Пакеты могут ждать до 18 часов. Если свободных часов мало, ты дашь скидку, а разгрузить парк не получится. Ночью действует большая из двух скидок.','Batches can wait up to 18 hours. If there is little spare capacity, you give up revenue for little relief. The larger discount applies at night.'),
    live:say('Быстрый API привлекает приложения, которым важен первый токен. Очереди отпугивают клиентов, а расходы на поддержку остаются.','Interactive apps need a fast first token. Queues can cost you customers while support costs continue.'),
    corp:say('Компании платят с отсрочкой. Пока ждёшь денег, вычисления оплачиваешь сам. Действующие контракты сохраняются и при отключении услуги.','Enterprise customers pay later. You fund compute in the meantime. Existing commitments survive a shutdown.'),
    service:say('Запас сокращает ожидание первого токена. В час пик свободные GPU для резерва могут обойтись в дополнительные часы облака.','Headroom reduces time to first token. At peak times, keeping capacity in reserve can increase billed cloud hours.'),
    effort:say('Модель тратит токены на планирование до ответа. Сложные задачи чаще удаются с первой попытки, но клиенты ждут дольше, а парк успевает меньше.','Reasoning consumes tokens before the answer. It can improve first-pass accuracy on hard tasks at the cost of latency and capacity.'),
    agent:say('Агент на каждом шаге перечитывает историю. Оплата приходит через месяц. Даже прибыльная цепочка может вытеснить более выгодные заказы.','Agents reread context at each step. Payment comes a month later. A profitable workflow can displace higher-margin jobs.'),
    portfolio:say('Lite → Pro передаёт неудачные попытки на доработку. Разделение по клиентам оставляет Pro компаниям и агентам. Сравни затраты на решённую задачу, включая повторы.','Lite → Pro sends failures to Pro. Segment routing reserves Pro for enterprise and agents. Compare cost per success including retries.'),
    caching:say('Кеш экономит вычисления при повторе начала запроса, но занимает память. За повторный ввод клиент платит на 85% меньше.','A prefix cache saves compute on repeated text but uses memory. Customers pay 85% less for cached input.'),
    compression:say('Квантование освобождает память и ускоряет обработку. Потеря точности может съесть экономию на повторных попытках.','Quantization frees memory and speeds up inference. Retries after a drop in accuracy can eat into the savings.'),
    project:say('Команда берётся за новый проект первой. Остальные ждут. Сравни даты запуска и результат на тех же задачах в бенчмарке. С запуска платишь за поддержку.','A new project takes priority, pushing back other releases. Check the dates and benchmark on the same jobs. Upkeep starts at launch.')
  }[k]||hint;
  return reason?`<details class="why141"><summary>${say('Зачем это?','Why does this matter?')}</summary>${xNotes(reason)}</details>`:'';
}
const money141=x=>usd(x,Math.abs(x)<100000?0:undefined);
const amount141=x=>(x>=.5?'+':'')+money141(Math.abs(x)<.5?0:x);
function plan141(s,r,k,base){
  const edits=differences(s,r);
  const changed=edits.some(x=>x.key===k);
  const full=edits.length>1||(!changed&&edits.length);
  const start=full?step(s,{},true).report:base;
  const pair=(field,fmt=money141)=>edits.length?fmt(start[field])+' → '+fmt(r[field]):fmt(r[field]);
  const whole=`<div class="forecast141"><b>${say('Прогноз М'+r.month,'M'+r.month+' estimate')}</b>${edits.length?say(' · до правок → весь план',' · before edits → full plan'):''}
    ${xLine(say('Упущенная выручка','Lost sales'),pair('loss'))}
    ${xLine(say('Чистая прибыль','Net income'),pair('profit'))}</div>`;
  if(!changed)return whole;
  const sales=r.revenue-base.revenue, profit=r.profit-base.profit;
  const extra=r.filled-base.filled;
  const bill=fBill(r)-fBill(base);
  const target=['input','output'].includes(k)&&r.revenue>0?base.revenue*r.filled/r.revenue:0;
  const trade=['agent','effort'].includes(k)?xProductDifference(r,base,k==='agent'?'chain':'reason'):'';
  const byJob=(field)=>delta14(r[field]-base[field],1);
  const warning=r.tasks-r.filled<base.tasks-base.filled&&r.loss<base.loss-.5&&profit<-.5&&sales>0?
    xNotes(say('Отказов меньше, но расходы выросли сильнее выручки.','Fewer jobs were rejected, but costs rose faster than sales.')):'';
  return whole+`<div class="editImpact141">
    <strong>${xLabel(k)} · ${xValue(k,base.d[k])} → ${xValue(k,r.d[k])}</strong>
    ${full?xNotes(say('Эффект одной правки при прочих равных.','Effect of this edit with all others held fixed.')):''}
    ${full?xLine(say('Упущенная выручка · разница','Change in lost sales'),fNeutral(r.loss-base.loss)):''}
    ${xLine(say('Спрос / принято / решено, млн','Demand / served / solved, M'),[byJob('tasks'),byJob('filled'),byJob('success')].join(' / '))}
    ${xLine(say('Выручка','Revenue'),amount141(sales))}
    ${xLine(say('Расходы с налогом','Costs incl. tax'),amount141(sales-profit))}
    ${Math.abs(bill)>.5?xLine(say('в том числе облако','of which cloud'),amount141(bill)):''}
    ${xLine(say('Влияние на прибыль','Net income impact'),signed(profit))}
    ${['buy','loan','deal','corp','agent'].includes(k)?xLine(say('На счёте к концу месяца · разница','Change in closing cash'),fNeutral(r.cash-base.cash)):''}
    ${warning}${trade?xNotes(trade):''}
    <details class="why141"><summary>${say('Как посчитано','How this works')}</summary>
    ${xNotes(say('Упущенная выручка — стоимость отклонённых заказов. Влияние на прибыль считаем отдельно. Из изменения выручки вычитаем изменение расходов с налогом. Спрос может отличаться от прогноза.','Lost sales are the value of rejected jobs. To measure this edit’s profit impact, subtract the change in costs including tax from the change in revenue. Actual demand may differ.'))}
    ${Math.abs(xCosts(r)-xCosts(base))>.5?xLine(say('Изменение фикс. платежей','Change in fixed outlays'),fNeutral(xCosts(r)-xCosts(base))):''}
    ${extra>.01?xLine(say('Переменные расходы на 1 тыс. доп. задач','Variable cost per 1k extra jobs'),usd((r.variable-base.variable)/(extra*1000),2)):''}
    ${target?xLine(say('Для прежней выручки при новом среднем чеке','Jobs to match sales at new average rate'),xCount(target)):''}</details>
  </div>`;
}
function fChoice(s,r,k,group,price,detail,base,changed){
  const d=r.d,n=r.month,physical=['rent','burst','buy'].includes(k);
  let impact='';
  if(s.campus)impact=plan141(s,r,k,base);
  else if(changed){
    const extra=r.filled-base.filled;
    const variable=r.variable-base.variable;
    const cost=xCosts(r)-xCosts(base);
    const trade=['agent','effort'].includes(k)?xProductDifference(r,base,k==='agent'?'chain':'reason'):'';
    const target=['input','output'].includes(k)?base.revenue/Math.max(.001,r.revenue/r.filled):0;
    impact='<div class="delta13">'+
      (cost?xLine(say('Δ фикс. платежей','Δ fixed outlays'),fNeutral(cost)):'')+
      '<h4>'+say('При спросе по тренду','At trend demand')+'</h4>'+
      (target>0?xLine(say('Для прежней выручки¹','To match prior sales¹'),xCount(target)):'')+
      xLine(say('Принято, млн','Served, M'),num(base.filled,1)+' → '+num(r.filled,1))+
      (extra>.01?xLine(say('Δ переменных / 1 тыс. доп. задач','Δ variable cost / 1k extra jobs'),usd(variable/(extra*1000),2)):'')+
      (Math.abs(fBill(r)-fBill(base))>1?xLine(say('Δ счёта за облако','Δ cloud bill'),fNeutral(fBill(r)-fBill(base))):'')+
      (Math.abs(r.loss-base.loss)>1?xLine(say('Δ упущенной выручки','Δ lost sales'),fNeutral(r.loss-base.loss)):'')+
      (trade?xNotes(trade):'')+(target>0?xNotes(say('¹ При новой средней выручке на задачу. Реальный состав заказов неизвестен.','¹ At the new estimated sales per job. Actual order mix can change.')):'')+'</div>';
  }
  return (['input','output'].includes(k)?'<div class="rate13">'+group+'</div>':group)+'<div class="terms13">'+fTerms(s,r,k)+'</div>'+(s.campus?why141(k,price)+impact+extra14(s,r,k):'')+
    (r.d[k]!==decisionsFor(s)[k]?xLink('undo:'+k,say('Вернуть ','Restore ')+xValue(k,decisionsFor(s)[k])):'')+(s.campus?'':impact)+
    (!s.campus&&price&&!['rent','buy','burst'].includes(k)?xNotes(price):'')+
    (physical?fCostCurve(s,r):'')+
    (physical&&k!=='burst'?xButtons(['fleet','buy','rent','burst','loan'],s)+
    ((k==='buy'?n+2:n+11)>36?xNotes(k==='buy'?say('Поставка после продажи. В цене учтена переуступка заказа.','Delivery after exit. Assignment value counts.'):say('Остаток договора перейдёт покупателю. Аренда дороже рынка снижает оценку.','Above-market leases reduce the price at exit.')):''):detail);
}
const testName14=k=>({
    weights:say('калибровка весов','recalibration'),pair:say('пара моделей','draft pairing'),precision:say('точность ускорителя','decoder precision'),kernels:say('разные поколения GPU','mixed GPU fleet'),routes:say('связка Lite и Pro','dual-model routing'),
    stream:say('быстрый API','latency target'),long:say('длинный контекст','long contexts')
  })[k];
function fProjects(s,r,v){
  const selected=xProjects[r.d.project-1],n=r.month;
  const pending=r.schedule.filter(x=>x.start>n).sort((a,b)=>a.start-b.start);
  const active=pending.map(x=>{
    const earlier=s.projects.find(p=>p.ordered===x.ordered)?.start;
    return xLine(xLabel(x.name), (earlier&&earlier!==x.start?'M'+earlier+' → ':'')+'M'+x.start);
  }).join('');
  const tests=selected?integration(s,selected,r.d,r.market).tests.map(testName14):[];
  return (selected?'<div class="terms13">'+fTerms(s,r,'project')+'</div>'+xLink('test',say('Сравнить на своих задачах','Test on your workload'))+
    (tests.length?xNotes(say('По месяцу на каждую проверку — ','One month per test for ')+tests.join(', ')+'.'):'')+
    xLink('undo:project',say('Снять с плана','Remove from plan')):'')+
    (s.campus?why141('project')+(selected?plan141(s,r,'project',step(s,{...r.d,project:0},true).report):''):
      active+xNotes(say('Одна команда. Новый проект идёт первым, остальные ждут. Поддержку платишь с запуска, даже если отключишь функцию.','One team. A new project takes priority and delays the rest. Upkeep starts at launch, even if you stop using the feature.')))+
    xRoadmap(s,r);
}
function fExposure(s,r,stress){
  const min=xCosts(r)+r.dep;
  return xLine(say('Платежи без объёмных затрат','Fixed outlays'),usd(xCosts(r)))+
    xLine(say('Амортизация','Depreciation'),usd(r.dep))+
    xLine(say('Порог маржи для прибыли','Break-even contribution'),usd(min))+
    xLine(say('Порог на 1 000 принятых¹','Required CM per 1,000¹'),r.filled?usd(min/r.filled/1000,2):'—')+
    xNotes(say('¹ При объёме по тренду. Ниже — проверка чувствительности. Спрос меняется на ±18%, вместе с ним переносы и выборка резерва.', '¹ At trend volume. Stress test below shifts demand by ±18% along with deferrals and reserve usage.'))+
    '<h4>'+say('Спад / всплеск','Low demand / surge')+'</h4>'+
    [[say('Заказы, млн','Demand, M'),a=>num(a.tasks,1)],[say('Занято','Busy'),a=>xRate(a.utilization)],
    [say('Облако','Cloud'),a=>usd(fBill(a))],[say('Упущенная выручка','Lost sales'),a=>usd(a.loss)],
    [say('Нужно оплат от клиентов¹','Collections needed¹'),a=>usd(Math.max(0,xCosts(a)+a.capex+a.variable-s.cash-r.loan-s.receivable[0]))]]
    .map(([label,fn])=>xLine(label,stress.cases.map(fn).join(' / '))).join('')+
    xNotes(say('¹ Чтобы избежать продажи, до налога и с учётом старых счетов. Это сценарии, а не пределы спроса.','¹ To avoid a forced sale, before tax and after prior collections. Actual demand can fall outside these scenarios.'))+xButtons(['cash','fleet','price'],s);
}
function fOverview(s,r){
  const prev=s.history.at(-1);
  const due=xCosts(r);
  const receipts=s.cash+s.receivable[0]+r.loan-r.capex-due;
  return (prev?
    '<div class="last13">'+xLine('M'+prev.month+' · '+t('revenue'),usd(prev.revenue))+
    xLine(say('Денежный поток FCF','Free cash flow'),signed(prev.fcf))+xLink('reports')+'</div>':'')+
    '<div class="ledger13">'+xLine(say('Деньги на начало','Opening cash'),usd(s.cash))+
    (s.receivable[0]?xLine(say('Старые счета','Collections due'),signed(s.receivable[0])):'')+
    (r.loan?xLine(xLabel('loan'),signed(r.loan)):'')+
    (r.capex?xLine('CAPEX',signed(-r.capex)):'')+
    xLine(xLink('cash',say('Фикс. платежи','Fixed outlays')),signed(-due))+
    xLine(say('До продаж и загрузки','Before sales & usage'),xAmount(receipts))+'</div>'+
    '<h4>'+say('Чтобы выйти в плюс','Break-even target')+'</h4>'+
    xLine(say('Маржа за месяц','Monthly contribution'),usd(due+r.dep))+
    xLine(say('На 1 000 принятых¹','Per 1k jobs¹'),r.filled?usd((due+r.dep)/r.filled/1000,2):'—')+
    xNotes(say('¹ При спросе по тренду, с амортизацией. Реальный объём и ответы конкурентов узнаешь при закрытии.','¹ At trend demand including depreciation. Orders and rival responses settle at month-end.'))+
    xButtons(['risk','seg0','cash'],s);
}

const fNeutral=a=>Math.abs(a)<.5?'$0':(a>0?'+':'')+usd(a);
const fTitle=t=>'M'+t.month+' · '+(t.key==='project'?xValue(t.key,t.after):xLabel(t.key)+' · '+(['input','output','burst'].includes(t.key)?xValue(t.key,t.before)+' → ':'')+xValue(t.key,t.after));
const fSeries=t=>{
  const high=Math.max(1,...t.points.map(p=>Math.abs(p.profit)));
  return '<span class="bars13">'+t.points.map(p=>`<i style="--h:${Math.max(1,Math.abs(p.profit)/high*49)}%" data-neg="${p.profit<0}" title="M${p.month} · ${usd(p.profit,0)}"></i>`).join('')+'</span>';
};
// Compare magnitudes on a continuous scale. A tiny change of sign must
// not outrank a growing, actionable loss. This reads closed months only.
export function newsRank14(a,month,r={},repeat=0){
  if(a.alternative.month!==month||a.gap||!a.points.length)return 0;
  const [p,q,h]=a.points.slice(-3).reverse();
  const prior=q?.profit||0,amount=Math.abs(p.profit),age=month-a.month;
  const delta=p.profit-prior,acceleration=h?Math.abs(delta-(prior-h.profit)):0;
  const threshold=Math.max(1500,(r.revenue||0)*.003);
  const stake=Math.max(4*threshold,Math.abs(r.profit||0),.035*(r.revenue||0));
  const relative=Math.min(1.6,amount/stake);
  const signal=Math.min(1,Math.abs(delta)/(amount+threshold));
  const turn=a.flip14?1.8:1;
  const attention=1+relative*.4+signal*.65+.26*Math.min(1,acceleration/(amount+threshold))+
    (a.masked ? .24 : 0)+(a.launch ? .55 : 0)+(a.shock14 ? .18 : 0);
  const running=Math.min(amount*1.6,Math.abs(a.total)/Math.sqrt(age+1));
  const weight=Math.pow(amount+.45*running+.28*Math.min(Math.abs(delta),stake),.8);
  const stale=1/(1+Math.max(0,age-2)*.38);
  const timely=a.launch?1:Math.max(stale,a.flip14 ? .88 : a.shock14 ? .44 : .04);
  const actionable=a.active?1.28:age===0||a.launch?1:.75;
  const novelty=1/(1+repeat*(a.flip14||a.launch ? .05 : signal>.18 ? .15 : .85));
  return weight*attention*timely*actionable*turn*novelty;
}
function fTraceRows(s){
  return decisionTraces(s).slice().sort((a,b)=>(s.campus?newsRank14(b,s.month,s.history.at(-1))-newsRank14(a,s.month,s.history.at(-1)):0)||b.score-a.score);
}
function fTraceButton(t,commentary=''){
  const p=t.points.at(-1);
  return `<button data-x="trace-${t.id}" class="effect13${commentary?' explained13':''}"><span>${fTitle(t)} <small>${say('Δ прибыли к повтору','Profit vs replay')} · M${p.month}</small></span>${fSeries(t)}<b>${t.turn?fNeutral(t.points[0].profit)+' → ':''}${signed(p.profit)} ↗</b>${commentary}</button>`;
}
function fTrail(s,k){
  const all=fTraceRows(s);
  const a=all.find(t=>'trace-'+t.id===k);
  if(!a)return xNotes(say('Из каждого расчёта убрана одна правка. Эффекты пересекаются.','One edit is removed per replay. Effects overlap.'))+all.map(a=>fTraceButton(a)).join('');
  const p=a.points.at(-1),q=s.history[p.month-1],prev=s.history[a.month-1];
  const seg=p.mix.map((v,i)=>({i,v})).sort((x,y)=>Math.abs(y.v)-Math.abs(x.v))[0];
  const first=a.points[0];
  const checks=s.campus?q.verification-a.alternative.history[p.month-1].verification:0;
  return '<h4>'+fTitle(a)+'</h4>'+
    xLine(say('Факт · прибыль','Actual profit')+' M'+a.month+' → '+p.month,usd(prev.profit)+' → '+usd(q.profit))+
    xNotes(say('Сравнение с повтором без этой правки. ','Replay without this edit. ')+
      (['buy','project','rent','deal','loan'].includes(a.key)?'':say('Прежнее условие до следующей правки — ','Previous setting until next edit · ')+xValue(a.key,a.before)+'. ')+
      say('Рынок тот же. Остальные решения сохранены.','Same market and other decisions.'))+
    (a.gap?xNotes(say('В повторе недоступно и другое решение · ','Replay also loses access to ')+xLabel(a.gap)): '')+
    (a.alternative.cash<0?xNotes(say('Повтор закончился продажей в М','Replay ended in a forced sale in M')+p.month):'')+
    `<div class="history13">${fSeries(a)}<div class="xbetween"><small>M${a.month} · ${signed(first.profit)}</small><small>M${p.month} · ${signed(p.profit)}</small></div></div>`+
    xLine(say('Δ прибыли с М','Net income Δ since M')+a.month,signed(a.total))+
    xLine(say('Δ стоимости в М','Equity Δ at M')+p.month,signed(p.equity))+
    '<h4>M'+p.month+' · '+say('разница с повтором','difference vs replay')+'</h4>'+
    xLine(say('Принято','Served'),(p.served>0?'+':'')+xCount(p.served))+
    (Math.abs(seg.v)>.01?xLine(xLabel(SEGMENTS[seg.i].id),(seg.v>0?'+':'')+xCount(seg.v)):'')+
    xLine(t('revenue'),signed(p.revenue))+xLine(say('Расходы на облако','Cloud expense'),fNeutral(p.cloud))+
    (Math.abs(checks)>.5?xLine(say('Проверка результатов','Verification'),fNeutral(checks)):'')+
    xLine(say('Остальные затраты и налог','Other costs & tax'),fNeutral(p.revenue-p.profit-p.cloud-(Math.abs(checks)>.5?checks:0)))+
    xLine(t('profit'),signed(p.profit))+
    xButtons([a.key,'trail'],s)+
    '<div class="track13"><b>M</b><b>'+t('revenue')+'</b><b>'+say('Облако','Cloud')+'</b><b>'+t('profit')+'</b>'+
    a.points.map(b=>'<span>'+b.month+'</span><span>'+fNeutral(b.revenue)+'</span><span>'+fNeutral(b.cloud)+'</span><span>'+signed(b.profit)+'</span>').join('')+'</div>';
}
function fReceipt(s,prior){
  if(!s.month)return `<div class="first13"><b>${say('Ты продаёшь доступ к ИИ на 8 GPU.','You sell AI inference on eight GPUs.')}</b>
    ${say('Клиенты платят за токены. Сколько будет стоить компания через 36 месяцев?','You get paid per token. Maximize the sale price in M36.')}
    <small>${say('Можно сочетать решения. Нажми на время суток или группу клиентов.','Combine moves. Tap a time slot or a customer group.')}</small></div>`;
  const f=closingFacts(s,prior),r=f.r;
  const pick=fTraceRows(s).find(t=>t.month<r.month&&t.alternative.month===r.month&&!t.gap&&
    Math.abs(t.points.at(-1).profit)>1500 && (t.turn||t.launch||t.masked||t.points.length<6));
  const effect=f.changes.length?say('Эффект правок ','Edit impact ')+signed(f.delta):f.prev?say('За месяц ','MoM ')+signed(r.profit-f.prev.profit):say('К расчёту ','Vs trend ')+signed(r.profit-f.expected.profit);
  const point=pick?.points.at(-1);
  const duplicate=pick&&f.started.some(z=>z.month===pick.month&&z.key===pick.key);
  const summary=duplicate&&!f.changes.length?say('На счёте ','Cash ')+usd(r.cash)+' · FCF '+fNeutral(r.fcf):xLesson(f);
  const priorEffect=pick&&(pick.turn||pick.masked)?'<small class="drivers13">'+
    say('Выручка ','Revenue ')+fNeutral(point.revenue)+
    (Math.abs(point.cloud)>.5?say(' · облако ',' · cloud ')+fNeutral(point.cloud):'')+
    (Math.abs(point.revenue-point.cloud-point.profit)>1000?say(' · прочие расходы с налогом ',' · other costs incl. tax ')+fNeutral(point.revenue-point.cloud-point.profit):'')+'</small>':'';
  return `<section class="closed13"><button data-x="month"><span><b>M${s.month} · ${t('profit')} ${xAmount(r.profit)}</b><span>${effect} ↗</span></span><small>${summary}</small></button>
    ${pick?fTraceButton(pick,priorEffect):''}</section>`;
}
function fPlant(s,r,v){
  const peak=r.windows.indexOf(r.windows.reduce((a,b)=>a.demand>b.demand?a:b));
  const i=v.slot??peak,w=r.windows[i],gen=r.market.gen+1;
  const sources=[
    ['buy',say('Свои','Owned'),r.owned,ratio(w.ownHours,r.owned*HOURS),'#3169ed'],
    ['rent',say('Аренда','Leased'),r.rented,ratio(w.baseHours-w.ownHours,r.rented*HOURS),'#e6652b'],
    ['burst',say('Лимит облака','Cloud cap'),r.d.burst,ratio(w.cloudHours,r.d.burst*HOURS),'#7854cd'],
    ...(r.pendingUnits?[['buy',say('В пути','On order'),r.pendingUnits,null,'#7b8698']]:[])
  ];
  const matrix=xMatrix(s,r,{...v,key:'slot'+i},true);
  return `<section class="machine13">
    <div class="machinehead13"><button data-x="fleet"><strong>${r.owned+r.rented} GPU</strong>${Math.abs(r.owned+r.rented-r.capacity/HOURS)>.01?' · ≈'+num(r.capacity/HOURS,1)+' G1':''} ↗</button>
    <button data-x="trial">${say('Загрузка ≈','Utilization ≈')} <b>${rateText(r.utilization)}</b></button></div>
    <div class="machinebody13">
      <button class="view13" data-x="slot${i}" title="${say('Доля клиентов в работе GPU · по цветам на карте','GPU work by customer · colors match the market')}">${rackPlan(s,r,i)}
        <small>${xWindow(i)}${i===peak?say(' · пик',' · peak'):''}</small>
      </button>
      <div class="banks13">${sources.map(([key,title,count,u,color])=>`<button class="bank13" data-x="${key}" style="--bank:${color}">
        <span>${title} <b>${count}</b></span><i><u style="width:${100*u}%"></u></i></button>`).join('')}
        <button data-x="service"><span>${say('Очередь','Wait')} <b>${xTime(w.wait)}</b></span></button>
        <button data-x="slot${i}"><span>${say('Потери','Lost sales')} <b class="${w.loss>1?'neg':''}">${usd(w.loss)}</b></span></button>
      </div>
    </div>
    <div class="axis13" data-red="${r.loss>.5}"><span>${say('Спрос / мощность','Demand / capacity')}</span><span>${r.loss>.5?say('Потери за месяц ','Month lost sales '):''}<b>${r.loss>.5?usd(r.loss):say('Без потерь','No lost sales')}</b></span></div>
    <div class="xzones">${matrix}</div>
  </section>`;
}
const fIcon=(k)=>`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${({
  buy:'M3 3h18v7H3z M3 14h18v7H3z M6 6.5h2 M6 17.5h2 M15 6.5h2 M15 17.5h2',
  burst:'M7 18h11a4 4 0 0 0 0-8A6 6 0 0 0 6 9a4.5 4.5 0 0 0 1 9Z',
  rent:'M3 5h18v16H3z M7 3v5 M17 3v5 M3 10h18 M7 15h5 M7 18h3',
  project:'M5 5h14v14H5z M9 9h6v6H9z M9 2v3 M15 2v3 M9 19v3 M15 19v3 M2 9h3 M2 15h3 M19 9h3 M19 15h3',
  loan:'M2 9l10-6 10 6H2 M5 12v6 M12 12v6 M19 12v6 M2 21h20',
  service:'M3 17a10 10 0 1 1 18 0 M12 13l5-5 M11 13a1 1 0 1 0 2 0a1 1 0 1 0-2 0'
})[k]}"/></svg>`;
function fLevers(s,r,v){
  const old=decisionsFor(s),n=r.month,m=r.market;
  const row=k=>{
    if(!xFlag(k,s))return '';
    const val=r.d[k],on=old[k]!==val,hw=['burst','rent','buy','service','loan','project'].includes(k);
    const quote={burst:usd(m.spot,2)+'/h',rent:usd(m.rent*720,0)+say('/GPU × 12 мес.','/GPU × 12 mo'),buy:usd(m.unit)+' · M'+(n+2)}[k];
    const active=r.schedule.filter(x=>x.start>n).sort((a,b)=>a.start-b.start)[0];
    const label=k==='project'&&active?xLabel(active.name)+' · M'+active.start:k==='rent'&&r.rented-val?say('Аренда · ','Leased · ')+(r.rented-val):xLabel(k);
    const value=k==='project'?(active?say('Сроки','Timing'):say('Выбрать','Choose')):k==='deal'&&r.deal&&!val?'→ M'+r.deal.end:
      k==='rent'&&r.rented-val?'+'+val:xValue(k,val);
    const tick=['input','output'].includes(k)?`<i class="tick13"><u style="left:${Math.min(100,(val-35)/1.65)}%"></u><i style="left:${(m.index*100-35)/1.65}%"></i></i>`:'';
    return `<button class="line13" data-x="${k}" data-on="${on}" aria-pressed="${v.key===k}">
      ${hw?fIcon(k):''}<span>${label}${quote?'<small>'+quote+'</small>':''}</span><b>${value}</b>${tick}</button>`;
  };
  const group=(key,items)=>{
    const rows=items.map(row).join('');
    return rows?`<section><button class="xgroup" data-x="${key}">${xLabel(key)} <i>↗</i></button>${rows}</section>`:'';
  };
  return group('fleet',['burst','rent','buy','service','loan'])+group('price',['input','output','night','batchDeal','billing'])+
    group('test',['project','portfolio','caching','compression','effort'])+group('products',['live','corp','agent','deal','sales']);
}

function fMarket(s,r){
  const prices=[[xLabel('market'),r.market.index,s.history.at(-2)?.market.index],
    ...s.rivals.map((a,i)=>[['Flux','Meridian'][i],a.price,s.history.at(-2)?.rivals[i]?.price])];
  return `<button class="market13" data-x="price">${prices.map(([label,price,last])=>
    `<span>${label}<b>${xRate(price)} <i>${!last?'':last>price?'↘':last<price?'↗':'–'}</i></b></span>`).join('')}</button>`;
}
function foundryFloor(s,r,v,prior,retry,lang,stored){
  const n=r.month,priorR=s.history.at(-1),stress=dispatchCases(s,r),edits=differences(s,r);
  const items=exchangeCalendar(s,r);
  const prev=v.origin?.history[s.month-1];
  const next=`<button class="xplay" data-action="play">${say('Закрыть М','Close M')}${n} →</button>`;
  const due=xCosts(r)+r.capex;
  const key=
    ['rent','buy','project','deal'].find(k=>r.d[k]);
  const hot=stress.low<0;
  const notice=hot?say('Риск продажи','Sale risk')+' · '+usd(stress.low):'';
  const commitment=key==='rent'?say('Аренда за год ','12-mo lease ')+usd(r.d.rent*8640*r.market.rent):
    key==='buy'?'CAPEX '+usd(r.capex):key==='project'?xLabel('project')+' '+usd(r.research):key==='deal'?
    xLabel('deal')+' → M'+r.deal.end:say('Фикс. платежи ','Fixed outlays ')+usd(due);
  const badges=`<button data-x="edits" class="due13" data-edits="${edits.length>0}"><b>${commitment}</b><span>${say('Правки','Edits')} · ${edits.length} ↗</span></button>`;
  const mark=benchmark(r),base=benchmark(s.history[0]||r);
  const nextRun=r.schedule.filter(x=>x.start>n).sort((a,b)=>a.start-b.start)[0];
  const lab=`<div class="lab13"><button data-x="project">${nextRun?xLabel(nextRun.name)+' → M'+nextRun.start:say('Команда свободна','Team available')} ↗</button>
    <button data-x="test">API · 16 G1 <b>${s.month?'×'+num(mark.solved/base.solved,2):xCount(mark.solved)}</b> ↗</button></div>`;
  const trail=decisionTraces(s).length;
  return `<div class="xfloor f13" data-month="${n}" data-side="${v.side||''}" data-year="${Math.ceil(n/12)}">
    <header class="xtop">
      <div class="xbrand"><svg viewBox="0 0 32 32" width="32" height="32"><path fill="currentColor" d="M1 7L17 0l14 7-16 7zM1 12l14 7 16-7v5l-16 7-14-7zm0 10 14 7 16-7v4l-16 6-14-6z"/></svg><span>INFERENCE<small>${s.seed} / 13.0</small></span></div>
      <button data-x="events" class="xstage">M${n} <span>/ 36</span><small>${xYear(n)}</small></button>
      <button data-x="cash" class="xkpi">${xLabel('cash')}${xAmount(s.cash)}</button>
      <button data-x="value" class="xkpi">${xLabel('value')}${xAmount(priorR?.equityValue??openingValue(s))}</button>
      ${fMarket(s,r)}
      <div class="xtools">${s.month?'<button data-x="reports">'+xLabel('reports')+'</button>':''}<button data-action="menu">${say('Партия','Game')}</button><button data-action="rules">?</button><button data-action="lang">${lang==='ru'?'EN':'RU'}</button></div>
      ${next}
      <div class="progress13" style="--pct:${s.month/36*100}%"></div>
    </header>
    ${retry||''}${v.challenge||''}${stored?'':xNotes(say('Не удалось сохранить партию.','Save failed.'))}
    <div class="xgrid">
      <aside class="xcard xleft">
        <div class="xrail"><div class="xbetween"><b>${xLabel('edit')}</b>${edits.length?'<button data-action="reset" class="xlink">'+say('Сбросить','Reset')+'</button>':''}<button class="xmobile" data-x="dismiss">×</button></div>
        <div class="xshortcuts">${[['fleet','GPU'],['price',xLabel('price')],['test',say('Стек','Stack')],['products',say('Услуги','Services')]].filter(([k])=>k!=='products'||['live','corp','agent','sales'].some(k=>xFlag(k,s))).map(([k,label])=>`<button data-jump12="${k}">${label} ↓</button>`).join('')}</div></div>
        ${fLevers(s,r,v)}
      </aside>
      <div class="xmain">
        ${prev?'<button class="race13" data-x="value">M'+s.month+' · '+say('Прежняя стоимость ','Previous equity ')+usd(prev.equityValue)+' · Δ '+signed(priorR.equityValue-prev.equityValue)+' ↗</button>':''}
        ${fReceipt(s,prior)}
        ${fPlant(s,r,v)}
        ${xCalendarStrip(s,r,items)}
        ${n>=23?xMarketDesk(s,r):n>=10?lab:''}
        ${xCustomers(s,r,v)}
        ${n<10?lab:''}
        ${fMarket(s,r)}
        ${v.origin&&s.month?equityPanel(s,0,false,v.origin,true,false,v.fork):''}
      </div>
      <aside class="xright">
        <section class="xplan">${badges}${hot?'<button data-x="risk" class="warn13">'+notice+' ↗</button>':''}</section>
        <div class="xcontext" data-project="${v.key==='project'&&!!r.d.project}">
          <div class="xnav">${['overview','test','products',...(trail?['trail']:['risk'])].map((k,i)=>`<button data-x="${k}" aria-pressed="${v.key===k}">${[say('Баланс','Cash'),say('Тест','Bench'),xLabel('products'),trail?say('Эффекты','History'):say('Риск','Risk')][i]}</button>`).join('')}</div>
          ${xFocus(s,r,v,prior,stress)}
        </div>
      </aside>
    </div>
    <div class="xdock"><div class="xdock-info">${badges}${hot?'<button class="warn13" data-x="risk">'+say('Риск продажи','Sale risk')+'</button>':''}</div>
    <div><button data-x="edit">${xLabel('edit')}</button><button data-x="${v.side?'dismiss':'overview'}">${v.side?say('На поле','Close'):say('Разбор','Inspect')}</button>${next}</div></div>
  </div>`;
}

function fSignal(s,r){
  const max=r.windows.reduce((a,b)=>a.demand>b.demand?a:b);
  const ahead=marketAt(s.seed,Math.min(36,r.month+2),true);
  const j=r.market.rows.map((row,i)=>({i,swing:ahead.rows[i].volume/row.volume-1}))
    .sort((a,b)=>Math.abs(b.swing)-Math.abs(a.swing))[0];
  const gap=max.demand+max.held-max.capacity;
  const last=s.history.at(-1);
  const label=last?say('Облако · факт М','Cloud · actual M')+s.month:say('Облако в пике · час G1','Peak cloud · per G1 h');
  return `<h4>${say('Пик','Peak')} · ${xWindow(r.windows.indexOf(max))}</h4>`+
    xLine(gap>0?say('Сверх парка','Above fleet'):say('Свободно','Unused'),num(Math.abs(gap)/180,1)+' G1')+
    xLine(label,last?usd(fBill(last)):usd(r.market.spot/r.market.speed,2))+
    (last?xLine(say('Облако · по тренду','Cloud · trend'),usd(fBill(r))):'')+
    (r.month<36?xLine(xLink('seg'+j.i,xLabel(SEGMENTS[j.i].id)), 'M'+Math.min(36,r.month+2)+' · '+(j.swing>0?'+':'')+xRate(j.swing)):'');
}

// 14 · dispatch map. Work, capacity and rejected demand use a common unit
// (G1-equivalent hours). The separate purple track is *aggregate* cloud use.
// It never attributes any particular customer's jobs to cloud or a rack.
const laneLabels=i=>xLabel(SEGMENTS[i].id);
const delta14=(v,n=1)=>(v>.5*10**-n?'+':'')+num(Math.abs(v)<.5*10**-n?0:v,n).replace('-','−');
const sum14=(arr,fn)=>arr.reduce((v,x,i)=>v+fn(x,i),0);
const edit14=(k,title=xLabel(k),cls='')=>`<button class="${cls}" data-x="${k}">${title}</button>`;
const tick14=(label,pass)=>'<span class="'+(pass?'good14':'bad14')+'">'+label+'</span>';

function gates14(s,r,segment){
  const dev=r.segments[0],lat=dev.ttft,served=ratio(dev.filled,dev.tasks),fill=ratio(r.filled,r.tasks);
  if(segment===2){
    return say('Первый токен ','First token ')+tick14((dev.filled?xTime(lat):'—')+' / 480 '+say('мс','ms'),dev.filled&&lat<=480)+
      ' · '+say('принято ','served ')+tick14(rateText(served)+' / 95%',served>=.95);
  }
  if(segment===1)return tick14(rateText(fill)+' / 98%',fill>=.98)+' · SLA '+(r.d.service?(fill>=.98?Math.min(2,readiness(s).stable+1):0)+'/2':'—')+' · '+say('тест ','test ')+tick14(rateText(r.segments[1].unit.success)+' / 80%',r.segments[1].unit.success>=.8);
  const long=r.generation||(r.cacheReady&&r.d.caching)||(r.compressionReady&&(r.d.compression===1||(r.d.compression===2&&!r.d.portfolio)));
  return tick14(rateText(r.segments[3].unit.success)+' / 80%',r.segments[3].unit.success>=.8)+' · '+say('контекст ','context ')+tick14(long?'✓':'—',long);
}
function channelStrip14(s,r,focus,slot){
  return `<div class="sources14">${circuitOrder.map(i=>{
    const a=r.segments[i],w=r.windows[slot],key=a.id,on=a.tasks>0,can=available(s,key);
    const rate=w?ratio(w.asked[i],w.demand):ratio(a.filled,a.tasks);
    const loss=w?w.lost[i]:a.loss;
    const metric=on?(w?xRate(rate)+say(' спроса',' of demand'):xCount(a.filled)):
      can?say('Открыть','Launch')+' ↗':i===2?'≤ 480 '+say('мс','ms'):i===1?'SLA · 98%':say('Тест ≥80%','Test ≥80%');
    return `<button data-x="seg${i}" class="source14" style="--ink:${circuitColors[i]}" data-selected="${focus===i}" data-idle="${!on}" data-dim="${focus>=0&&focus!==i}">
      <i>${icon14(key)}</i><span><b class="channel141">${[say('Разраб.','Devs'),say('Бизнес','Firms'), 'API',say('Агенты','Agents'),say('Пакеты','Batch')][i]}</b><b class="full141">${i===4?say('<span class="long14">Пакетные задачи</span><span class="short14">Пакеты</span>','Batch jobs'):laneLabels(i)}</b><small>${metric}${loss>.5?'<strong>−'+usd(loss)+'</strong>':''}</small></span></button>`;
  }).join('')}</div>`;
}
// Both lines use the same G1-equivalent hours. Fleet use is proportional
// to available capacity, independent of the client mix in the first line.
export function poolSplit14(r,w){
  const own=r.banks.filter(b=>b.type===0).reduce((a,b)=>a+b.units*[1,1.76,2.95][b.gen-1],0);
  const local=w.base*ratio(own*HOURS,w.capacity);
  return [local,Math.max(0,w.base-local),w.burst,Math.max(0,w.demand-w.used)];
}
function shiftChart14(r,compare,focus,slot,scale){
  const high=Math.max(1,...[r,...(scale?[scale]:[])].flatMap(a=>a.windows.map(w=>Math.max(w.capacity,w.demand,w.provisioned))));
  const pct=v=>Math.max(0,100*v/high)+'%';
  const dim=i=>focus>=0&&i!==focus?'.24':'1';
  const names=[say('Свои','Owned'),say('Аренда','Leased'),say('Облако','Cloud'),say('Отказы','Lost')];
  return `<div class="time14">
    <div class="scale14"><b>${focus>=0?laneLabels(focus)+' · %':say('Спрос / работа GPU','Demand / GPU use')}</b>${names.map((n,i)=>'<span class="key141 c'+i+'">'+n+'</span>').join('')}</div>
    ${r.windows.map((w,j)=>{
      const cloud=w.paidHours*r.market.spot,cost=focus>=0?w.lost[focus]:w.loss;
      const ref=compare?.windows[j],split=poolSplit14(r,w);
      const word=focus>=0?xRate(ratio(w.asked[focus],w.demand)):xRate(w.demand/w.capacity);
      const spare=Math.max(0,w.capacity-w.used-w.held)/HOURS;
      const tooltip=xWindow(j)+' · '+say('Парк ','Fleet ')+num(w.capacity/HOURS,1)+' G1 · '+names.map((n,i)=>n+' '+num(split[i]/HOURS,1)).join(' · ');
      return `<button data-x="slot${j}" class="shift14" aria-pressed="${slot===j}" title="${tooltip}" aria-label="${tooltip}">
        <span class="when14">${icon14(['night','sun','day','sun'][j])}${xWindow(j)}</span>
        <span class="pair141">
          <span class="lane14 orders141">
           ${circuitOrder.map(i=>`<span class="work14" style="background:${circuitColors[i]};width:${pct(w.asked[i])};opacity:${dim(i)}"></span>`).join('')}
           ${ref&&Math.abs(ref.demand-w.demand)>high*.008?`<i title="${say('Спрос до правки','Demand before edit')}" class="past14" style="left:${pct(ref.demand)}"></i>`:''}
          </span>
          <span class="lane14 supply141">
           <span class="track14" style="width:${pct(w.capacity)}"></span>
           ${split.map((v,i)=>`<span class="work14 c${i}" style="width:${pct(v)}"></span>`).join('')}
           <i class="barrier14" style="left:${pct(w.capacity)}"></i>
          </span>
        </span>
        <b>${word}</b>
        <strong class="${cost>.5?'bad14':cloud>.5&&focus<0?'external14':''}">${cost>.5?'−'+usd(cost):focus>=0?num(w.asked[focus]/HOURS,1)+' G1':cloud>.5?usd(cloud):spare>=.05?'+'+num(spare,1)+' G1':'—'}</strong>
      </button>`;
    }).join('')}</div>`;
}
function jobs14(s,r,v,compare,scale){
  const focus=v.focus??-1,slot=v.slot??-1,w=r.windows[slot];
  const stack=Object.keys(r.tech).filter(k=>k!=='upgrade'&&r.tech[k]).map(xLabel);
  const count=stack.length?'<span class="installed141">'+stack.map(()=>'<i></i>').join('')+'</span>':'';
  const pending=r.banks.filter(b=>b.date),busy=w?ratio(w.base,w.capacity):r.utilization;
  return `<div class="field14">
    ${channelStrip14(s,r,focus,slot)}
    <div class="island14">
      <button class="plant14" data-x="fleet" aria-label="${xLabel('fleet')}">${campusArt(r,slot,false,focus)}</button>
      <button data-x="project" class="stack141" aria-label="${[xLabel('project'),'V'+(r.generation+1),...stack].join(' · ')}" title="${[xLabel('project'),...stack].join(' · ')}">${icon14('project')} V${r.generation+1}${count}</button>
      <button class="cap14" data-x="fleet"><b>${r.owned+r.rented} GPU</b> <span>${say('занято','busy')} ${rateText(busy)}</span></button>
      <button class="onDemand14" data-x="burst" data-hot="${r.cloud>0}">${icon14('burst')}<span>${xLabel('burst')} · ${r.d.burst}<b>${w?usd(w.paidHours*r.market.spot):usd(fBill(r))}</b></span></button>
      ${pending.length?edit14('buy',pending.map(b=>'+'+b.units+' G'+b.gen+' · M'+b.date).join(' / '),'delivery14'):''}
      <div class="banks14">
        ${[['buy',say('Свои','Owned'),r.owned],['rent',say('Аренда','Leased'),r.rented]].map(([k,label,value])=>edit14(k,'<i></i>'+label+' <b>'+value+'</b> +')).join('')}
      </div>
    </div>
  </div>
  ${shiftChart14(r,compare,focus,slot,scale)}`;
}

// This is the volume over the old fleet boundary. It is not the physical
// utilization of a particular card (work on permanent machines is pooled).
export function addedUtilization(r){
  const add=r.d.rent*HOURS*r.market.speed;
  const old=r.capacity-add;
  return {
    extra:ratio(sum14(r.windows,w=>Math.max(0,w.base-old)),4*add),
    compute:ratio(sum14(r.windows,w=>w.cloudHours),r.d.burst*720),
    paid:ratio(r.cloud,r.d.burst*720)
  };
}
function qualification14(s,r){
  const a=readiness(s),key=r.d,live=r.segments[2];
  const i=!a.live?2:!a.corp&&(a.agent||s.month<8)?1:!a.agent?3:-1;
  if(i>=0)return edit14('seg'+i,'<b>'+laneLabels(i)+' · '+(i===2?say('проверка с М2','test from M2'):i===1?say('SLA 2 мес.','2 mo SLA'):say('допуск','eligibility'))+'</b><span>'+gates14(s,r,i)+'</span>','qual14');
  const a3=r.segments[3],g=key.agent>1?a3:live.tasks?live:r.segments[0];
  return edit14('seg'+r.segments.indexOf(g),'<b>'+xLabel(g.id)+'</b><span>'+say('Решено ','Solved ')+rateText(ratio(g.success,g.filled))+' · '+(key.agent>1?say('шагов ','steps ')+key.agent:say('первый токен ','first token ')+xTime(g.ttft))+'</span>','qual14');
}
function clock14(s,r){
  const running=r.schedule.filter(x=>x.start>r.month).sort((a,b)=>a.start-b.start);
  const older=r.schedule.filter(p=>s.projects.some(t=>t.ordered===p.ordered&&t.start!==p.start));
  const when=running[0],mark=benchmark(r);
  const extra=older.map(p=>xLabel(p.name)+' M'+s.projects.find(t=>t.ordered===p.ordered).start+' → M'+p.start).join(' · ');
  const u=r.market.models[r.generation];
  return edit14('project',icon14('project')+'<span><b>'+ (when?xLabel(when.name)+' → M'+when.start:say('Команда свободна','Engineering available'))+
    '</b><small>'+(extra|| (u&&r.month>=u-4?say('Выпуск V','Release V')+(r.generation+2)+' · M'+u:say('Внедрение технологий','Deploy upgrades')) )+'</small></span>','eng14')+
    edit14('test','<b>'+xLabel('test')+'</b><small>16 G1 · API · '+xCount(mark.solved)+'</small>','bench14');
}

const nav14=[
 ['fleet',['burst','rent','buy','service','loan']],
 ['price',['input','output','night','batchDeal','billing']],
 ['project',['project','portfolio','caching','compression','effort']],
 ['products',['live','corp','agent','deal','sales']]
];
function rail14(s,r,v){
  const old=decisionsFor(s);
  return `<nav class="toolrail14">${nav14.map(([k,keys])=>{
    const items=keys.filter(a=>xFlag(a,s));
    const selected=k===v.key||items.includes(v.key);
    const changed=items.some(a=>r.d[a]!==old[a]);
    const title=k==='project'?say('Технологии','Tech'):k==='fleet'?say('Мощности','Capacity'):xLabel(k);
    return edit14('group-'+k,icon14(k)+'<span>'+title+'</span>'+(changed?'<i></i>':''),selected||v.key==='group-'+k?'active14':'');
  }).join('')}</nav>`;
}
function catalog14(s,r,v){
  const k=v.key.replace('group-',''),old=decisionsFor(s),all=k==='overview';
  const lines=nav14.map(([key,keys])=>{
    if(!all&&key!==k)return '';
    const options=keys.filter(u=>xFlag(u,s));
    const summary=options.map(u=>{
      const val=r.d[u],amount=u==='project'?val?xValue(u,val):say('Выбрать','Choose'):u==='buy'||u==='rent'? '+'+val+' GPU':xValue(u,val);
      const cost={
        rent:usd(r.market.rent*720,0)+say(' в мес. × 12','/mo × 12'),
        burst:usd(r.market.spot,2)+say(' за час','/h'),
        buy:usd(r.market.unit)+' · M'+(r.month+2)
      }[u];
      const changed=val!==old[u];
      const change=edit14(u,'<span>'+xLabel(u)+(cost?'<small>'+cost+'</small>':'')+'</span><b>'+amount+' ›</b>',changed?'changed14':'');
      return changed?`<div class="revision141">${change}<button data-x="undo:${u}" title="${say('Отменить','Undo')+' · '+xLabel(u)}" aria-label="${say('Отменить','Undo')+' · '+xLabel(u)}">↶</button></div>`:change;
    }).join('');
    return `<section class="list14" data-group="${key}">${edit14(key,icon14(key)+(key==='project'?say('Технологии','Technology'):xLabel(key))+' ↗','listTitle14')}${summary||edit14('products',say('Условия запуска','Launch requirements')+' ›')}</section>`;
  }).join('');
  return lines+(!all&&k==='fleet'?fCostCurve(s,r):k==='price'?xPricing(s,r):k==='project'?xButtons(['test','invest'],s):k==='products'?xProducts(s,r):'');
}
function launch14(s,r){
  const upcoming=r.schedule.filter(p=>p.start>r.month).sort((a,b)=>a.start-b.start);
  const a=upcoming[0],z=r.market.models[r.generation];
  const end=Math.max(36,...upcoming.map(t=>t.start));
  let start=r.month;
  const row=upcoming.map((p,i)=>{
    const color=['#76dbc6','#f3b264','#8fb6ee','#e8a4c0','#bcacfc'][i];
    const left=100*(start-r.month)/(end+1-r.month);
    const width=100*(p.start-start)/(end+1-r.month);start=p.start;
    return `<div class="build14"><span>${xLabel(p.name)} <b>M${p.start}</b></span><i><u style="background:${color};width:${width}%;left:${left}%"></u></i></div>`;
  }).join('');
  return (a?'<div class="queue14">'+row+'</div>':'')+
    impact14(s,r,true)+(z?xLine('V'+(r.generation+2)+' · '+say('подготовка / выпуск','prep / release'),'M'+(z-3)+' / M'+z):'');
}
function impact14(s,r,inQueue=false){
  const waits=r.schedule.map(p=>{
    const before=s.projects.find(job=>job.ordered===p.ordered);
    if(!before||before.start===p.start)return '';
    const delta=p.tests.filter(k=>!before.tests.includes(k));
    const wait=p.start-before.start-delta.length;
    return '<b>'+xLabel(p.name)+' · M'+before.start+' → M'+p.start+'</b> '+
      [wait?say('ожидание ','waiting ')+wait+say(' мес.',' mo'):'',...delta.map(k=>testName14(k)+say(' +1 мес.',' +1 mo'))].filter(Boolean).join(' · ');
  }).filter(Boolean);
  if(!waits.length)return '';
  const content=waits.join('<br>');
  return inQueue?'<div class="impact14">'+content+'</div>':edit14('project',content+' ↗','impact14');
}
function extra14(s,r,k){
  const u=addedUtilization(r),d=r.d,cloud=k==='burst';
  if(!['rent','burst','buy'].includes(k))return '';
  const edge=k==='rent'&&d.rent?xLine(say('Занято сверх старого парка','Above old fleet / lease'),rateText(u.extra)):
    cloud&&d.burst?xLine(say('Облако · работа / оплачено¹','Cloud · busy / billed¹'),rateText(u.compute)+' / '+rateText(u.paid)):
    k==='buy'&&d.buy?xLine(say('После поставки · добавится','On delivery · added capacity'),'+'+num(d.buy*r.market.speed,1)+' G1'):'';
  return `<div class="meterBox14">${xLine(say('Загрузка парка','Fleet utilization'),rateText(r.utilization))}${edge}
    ${edge&&k!=='buy'?'<i><u style="width:'+100*(cloud?u.compute:u.extra)+'%"></u></i>':''}
    ${cloud?xLine(say('Счёт за облако','Cloud bill'),usd(fBill(r))):''}
    <div class="double14">${qualification14(s,r)}</div>
    ${edge&&cloud?xNotes(say('¹ Доли лимита. Оплаченные часы включают резерв.','¹ Shares of the cap. Billed hours include reserves.')):edge&&k==='rent'?xNotes(say('Доля новых часов, без которых работа вышла бы за прежнюю мощность.','Share of new hours needed for work beyond your old capacity.')):''}
  </div>`+xButtons(['rent','burst','buy'].filter(x=>x!==k),s);
}
function details14(s,r,k,vs){
  const a=+k[3],g=r.segments[a],w=r.windows[+k[4]];
  if(k.startsWith('seg')){
    const next=marketAt(s.seed,Math.min(36,r.month+2),true).rows[a];
    const current=r.market.rows[a];
    const choices=[['input','output','portfolio','service'],['corp','deal','billing','service'],['live','service','burst','rent'],['agent','effort','billing','caching'],['batchDeal','night','input','burst']][a];
    return xButtons(choices,s)+
      xLine(say('Рынок, млн · M','Market, M · M')+r.month+(r.month<36?' → M'+Math.min(36,r.month+2):''), num(current.volume)+(r.month<36?' → '+num(next.volume):''))+
      (g.tasks?xLine(say('Принято / спрос, млн','Served / demand, M'),num(g.filled,1)+' / '+num(g.tasks,1))+
      xLine(say('Упущенная выручка','Lost sales'),usd(g.loss))+
      xLine(say('Маржа / час GPU','Contribution / GPU h'),g.hours?usd(g.cm/g.hours,2):'—')+
      xLine(say('Первый токен','First token'),g.filled&&a!==4?xTime(g.ttft):'—')+
      (vs?xLine(say('Δ работы · G1·ч','Δ work · G1 h'),delta14(sum14(r.windows,(p,j)=>p.mix[a]-vs.windows[j].mix[a]),0)):''):'')+
      xSegment(s,r,a);
  }
  if(k.startsWith('slot')){
    return `<h4>${say('Доля спроса и потери продаж','Demand share and lost sales')}</h4><div class="tiers14">${circuitOrder.map(i=>w.asked[i]?edit14('seg'+i,`<i style="background:${circuitColors[i]}"></i>${laneLabels(i)} <b>${xRate(ratio(w.asked[i],w.demand))} · ${w.lost[i]>.5?'−'+usd(w.lost[i]):say('без потерь','served')}</b>`):'').join('')}</div>`+
      (w.deferred>.001?xLine(say('Отложенные пакеты','Deferred batch jobs'),xCount(w.deferred)):'')+
      xLine(say('Свои / аренда / облако · G1','Owned / leased / cloud · G1'),poolSplit14(r,w).slice(0,3).map(u=>num(u/HOURS,1)).join(' / '))+
      xLink('rent',xLabel('rent'))+xSlot(s,r,+k[4])+
      xNotes(say('Сверху — спрос по клиентам. Снизу — работа GPU и отказы. Все клиенты делят один парк. Плата за облачный резерв входит в счёт, хотя эти часы не заняты работой.','Top bar · demand by customer. Bottom bar · shared compute and rejected work. Billed cloud hours include idle reserves.'));
  }
  return '';
}
function edits141(s,r){
  const list=differences(s,r);
  if(!list.length)return xNotes(say('В плане пока нет правок.','No pending edits.'));
  return plan141(s,r,null,r)+list.map(x=>`<div class="undo141"><div>${xLabel(x.key)} <b>${xValue(x.key,x.before)} → ${xValue(x.key,x.after)}</b></div>${edit14('undo:'+x.key,say('Отменить','Undo'))}</div>`+xNotes(fTerms(s,r,x.key))).join('')+
    '<button class="change14" data-action="reset">'+say('Отменить все правки','Discard all edits')+'</button>';
}
function controls14(s,r,v,prior,stress,scene,other){
  const k=v.key,group=k.startsWith('group-'),all=k==='overview';
  let name=group?xLabel(k.slice(6)):all?say('Решения','Decisions'):xLabel(k);
  let body;
  if(v.scene==='base'&&!/^seg[0-4]$|^slot[0-3]$/.test(k)){
    name=say('Исходные условия','Original settings');
    body=differences(s,r).length?
      '<div class="base141">'+say('Карта показывает исходное состояние. Эти правки остаются в плане.','The map shows the original setup. These edits are still in your plan.')+'</div>'+edits141(s,r):
      xNotes(say('План совпадает с исходным состоянием.','Your plan matches the original setup.'));
  }
  else if(group||all)body=catalog14(s,r,v);
  else if(k==='finance') {name=xLabel('cash');body=fOverview(s,r)+xMoney(s,r)}
  else if(/^seg[0-4]$|^slot[0-3]$/.test(k)){
    name=k.startsWith('seg')?laneLabels(+k[3]):xWindow(+k[4]);
    body=details14(s,scene,k,other);
  } else if(k.startsWith('trace-')){
    name=xLabel('trail');
    const t=decisionTraces(s).find(t=>'trace-'+t.id===k);
    body=(t?edit14(t.key,say('Открыть решение · ','Edit plan · ')+xLabel(t.key)+' ↗','change14'):'')+fTrail(s,k);
  } else if(k==='project')body=launch14(s,r)+fProjects(s,r,v);
  else if(k==='fleet')body=xButtons(['rent','buy','burst','service','loan'],s)+fCostCurve(s,r)+xFleet(s,r);
  else if(k==='market'){
    const date=Math.min(36,r.month+2),future=marketAt(s.seed,date,true);
    const heading=say('Рынок, млн задач','Market, M jobs')+' · M'+r.month+(date>r.month?' → M'+date:'');
    body='<h4>'+heading+'</h4><div class="tiers14">'+circuitOrder.map(i=>edit14('seg'+i,'<i style="background:'+circuitColors[i]+'"></i>'+laneLabels(i)+'<b>'+num(r.market.rows[i].volume)+(date>r.month?' → '+num(future.rows[i].volume):'')+'</b>')).join('')+'</div>'+xPricing(s,r);
  }
  else if(k==='products')body=xButtons(['effort','agent','live','corp','deal','billing'],s)+xProducts(s,r);
  else if(k==='edits')body=edits141(s,r)+fExposure(s,r,stress);
    else return xFocus(s,r,v,prior,stress);
  return `<div class="xinspect" data-catalog="${all&&v.scene!=='base'}"><div class="xbetween"><b>${name}</b><button data-x="dismiss" class="xmobile">×</button></div><div class="xbody">${body}</div></div>`;
}
const headlines141=new WeakMap();
function trace14(s){
  const r=s.history.at(-1);
  if(!r)return;
  if(headlines141.has(r))return headlines141.get(r);
  const traces=decisionTraces(s);
  // Cached prefixes also give the same editorial choice after a reload.
  const recent=[1,2].filter(i=>s.month>i).map(i=>trace14({...s,month:s.month-i,history:s.history.slice(0,-i)})?.id);
  let best,high=0;
  for(const a of traces){
    const repeat=recent.filter(k=>k===a.id).length,p=a.points.at(-1),q=a.points.at(-2);
    const threshold=Math.max(1500,r.revenue*.003);
    if(Math.abs(p.profit)<threshold&&Math.abs(q?.profit||0)<threshold*3)continue;
    if(r.month-a.month>3&&!a.flip14&&!a.shock14&&!a.launch&&
       Math.abs(p.profit-q.profit)<Math.max(threshold,.13*Math.abs(q.profit)))continue;
    const rank=newsRank14(a,s.month,r,repeat);
    if(rank>high){best=a;high=rank}
  }
  headlines141.set(r,best);
  return best;
}
function effect141(s,t){
  const p=t.points.at(-1),q=t.points.at(-2),r=s.history.at(-1),alt=t.alternative.history.at(-1);
  const checks=r.verification-alt.verification;
  const inputs=[
    [say('выручка','sales'),p.revenue],[say('счёт за облако','cloud bill'),p.cloud],
    [say('проверки','verification'),checks],[say('аренда','leases'),r.rentCost-alt.rentCost],
    [say('разработка','engineering'),r.research-alt.research]
  ].filter(([,v])=>Math.abs(v)>500).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1])).slice(0,2);
  const details=inputs.sort((a,b)=>Number(b[1]===p.revenue)-Number(a[1]===p.revenue)).map(([k,v])=>k+' <span class="amount141">'+fNeutral(v)+'</span>');
  if(Math.abs(p.served)>.05)details.unshift(say('задачи ','jobs ')+'<span class="amount141">'+delta14(p.served)+say(' млн','M')+'</span>');
  const duration=t.points.length;
  const cumulative=q?' · '+say('за '+duration+' мес. ',duration+' mo total ')+signed(t.total):'';
  const difference=q&&Math.abs(p.profit-q.profit)>500?signed(q.profit)+' → ':'';
  const price=t.key==='input'||t.key==='output';
  const versus=price&&t.active?say('Против тарифа ','Vs rate of ')+xValue(t.key,t.before):
    say('К повтору без правки','Vs replay without edit');
  return `<b>${fTitle(t)}</b> · ${say('эффект на прибыль','profit impact')} ${difference}<strong>${signed(p.profit)}${cumulative}</strong> ↗<small>${versus+' · M'+r.month}${details.length?' · '+details.join(' · '):''}</small>`;
}
function receipt14(s,prior,v,base,plan,edited){
  if(!s.month){
    if (v.scene!=='base' && !v.origin) {
      const busiest = base.windows.reduce((a,w,i,all) => w.loss > all[a].loss ? i : a,0);
      const time = xWindow(busiest);
      const message = base.loss > .5
        ? say(`Твоих ${base.owned} видеокарт не хватает, особенно с ${time.slice(0,2)} до ${time.slice(3)} ч. За месяц можно упустить <b>${usd(base.loss,0)}</b> выручки. Стоит ли брать все заказы?`,
              `Your ${base.owned} GPUs are busiest from ${time.slice(0,2)}:00 to ${time.slice(3)}:00. You could miss <b>${usd(base.loss,0)}</b> in sales this month. Is every order worth taking?`)
        : say('По прогнозу, мощности хватит на все заказы. Можно ли заработать на них больше?', 'Your GPUs can serve all forecast orders. Could you earn more on them?');
      const paths = [
        ['burst',say('Облако','Cloud'),say('Часы и резерв','Use and standby')],
        ['rent',say('Аренда','Lease'),say('Договор на год','12 months of fees')],
        ['output',xLabel('output'),say('Риск потери заказов','Risk losing users')]
      ];
      return `<section class="first-turn">
        <p>${edited?say('Весь план · прогноз М1','Full plan · M1 forecast')+' · '+say('прибыль ','net income ')+money141(base.profit)+' → '+money141(plan.profit):message}</p>
        <div>${paths.map(([key,title,note]) => `<button data-x="${key}" class="${plan.d[key]!==base.d[key]?'planned':''}"><b>${title}</b>${plan.d[key]!==base.d[key]?xValue(key,plan.d[key]):note}</button>`).join('')}</div>
      </section>`;
    }
    const guide=v.scene==='base'?say('Это исходный прогноз. Нажми «К плану», чтобы вернуться к правкам.', 'This is your original forecast. Select View plan to return to your edits.'):
      say('Штриховка показывает отказы. Попробуй изменить облако, аренду или цену и нажми «До правок» для сравнения.', 'Hatching shows lost orders. Try cloud, a lease or a price change, then compare with Before edits.');
    return `<div class="intro14">${guide}${v.origin?'':' <button class="first-again" data-action="firstShow">'+say('Как играть','How to play')+'</button>'}</div>`;
  }
  const fact=closingFacts(s,prior),r=fact.r;
  const {gap,reason,priority}=recap141(fact);
  const missed=trace14(s);
  const showTrace=missed&&!priority&&missed.month!==s.month&&!fact.changes.length;
  const edits=fact.changes.length?say('Влияние решений ','Decision impact ')+signed(fact.delta):say('План без правок','No edits');
  const summary=edit14('month',`<b>M${s.month} · ${say('Прибыль','Net income')} ${money141(r.profit)}</b>
    <small>${say('Факт минус прогноз ','Actual vs forecast ')+signed(gap)}</small><small>${edits}</small>`,'actual141');
  const secondary=missed&&!showTrace&&(missed.flip14||missed.shock14)&&missed.month!==s.month;
  const opening=fact.opened.length?' · '+say('Открыто · ','Unlocked · ')+fact.opened.map(x=>xLabel(x.key)).join(', '):'';
  const note=showTrace?edit14('trace-'+missed.id,effect141(s,missed),'turn14'):
    '<div class="turn14">'+edit14('month',reason+opening)+(secondary?
      edit14('trace-'+missed.id,'<small>'+fTitle(missed)+' · '+say('влияние на прибыль ','profit impact ')+signed(missed.points.at(-1).profit)+' ↗</small>'):'')+'</div>';
  const review=edit14('month',xLabel('month')+' ↗','review141');
  return `<div class="receipt14">${summary}${note}${review}</div>`;
}
function ribbon14(s,r,ref,v){
  const d=r.d,a=r.segments[v.focus],w=r.windows[v.slot];
  if(a)return '<b>'+xLabel(a.id)+'</b> · '+(a.tasks?say('доля работы ','work share ')+xRate(ratio(sum14(r.windows,p=>p.mix[v.focus]),sum14(r.windows,p=>p.used)))+' · '+(a.loss>.5?say('потери ','lost ')+usd(a.loss):say('без отказов','no rejections')):say('Объём рынка ','Total market ')+xCount(r.market.rows[v.focus].volume));
  if(w)return '<b>'+xWindow(v.slot)+'</b> · '+say('очередь ','queue ')+xTime(w.wait)+
    (w.deferred>.05?' · '+say('перенос ','deferred ')+xCount(w.deferred):'')+
    (w.paidHours>.1?' · '+say('облако ','cloud ')+usd(w.paidHours*r.market.spot):'')+
    (w.loss>.5?' · '+say('потери ','lost ')+usd(w.loss):' · '+say('без отказов','no rejections'));
  const trace=v.trace&&decisionTraces(s).find(t=>t.id===v.trace);
  if(trace&&ref){
    const real=s.history.at(-1),alt=trace.alternative.history.at(-1);
    const windows=real.windows.map((w,j)=>({j,bill:(w.paidHours-alt.windows[j].paidHours)*real.market.spot}));
    const peak=windows.sort((a,b)=>Math.abs(b.bill)-Math.abs(a.bill))[0];
    const byClient=real.windows[peak.j].mix.map((n,i)=>({i,work:n-alt.windows[peak.j].mix[i]}));
    const hot=byClient.sort((a,b)=>Math.abs(b.work)-Math.abs(a.work))[0];
    return '<b>'+say('Факт − повтор','Actual − replay')+'</b> · '+(Math.abs(peak.bill)>10?
      xWindow(peak.j)+' · '+say('облако ','cloud ')+fNeutral(peak.bill)+(Math.abs(hot.work)>=1?' · '+laneLabels(hot.i)+' '+delta14(hot.work,0)+say(' G1·ч',' G1 h'):''):
      say('принято ','served ')+delta14(real.filled-alt.filled)+say(' млн · решено ','M · solved ')+delta14(real.success-alt.success)+say(' млн','M'));
  }
  if(ref&&d.buy&&!ref.d.buy&&(v.key==='buy'||(!d.rent&&!d.project)))return '<b>+'+d.buy+' GPU · M'+(r.month+2)+'</b> · '+say('сегодня −','today −')+usd(r.capex)+' · '+say('до поставки мощность прежняя','no extra capacity until delivery');
  if(ref&&d.night!==ref.d.night&&(v.key==='night'||!d.project&&!d.rent&&!d.buy))return '<b>'+xLabel('night')+'</b> · '+say('Δ перенос ','Δ moved ')+delta14(r.moved-ref.moved)+say(' млн · новый спрос ','M · new ')+delta14(r.added-ref.added)+say(' млн','M');
  if(ref&&d.project&&d.project!==ref.d.project&&!['agent','rent','burst','effort','compression','output','input'].includes(v.key)){
    const [a,b]=basketTest(s,r);
    return '<b>'+xValue('project',d.project)+' · M'+r.schedule.at(-1).start+'</b> · '+say('на тех же задачах ','same jobs ')+delta14(b.work-a.work,0)+' G1·h · '+say('решено ','solved ')+delta14(b.solved-a.solved)+say(' млн','M');
  }
  if(ref&&(d.rent||d.burst!==ref.d.burst)&&!['agent','effort','compression','output','input'].includes(v.key)){
    const u=addedUtilization(r);
    return (d.rent?say('Занято ','Using ')+rateText(u.extra)+say(' новых часов',' of new hours'):say('Занято в облаке ','Busy in cloud ')+rateText(u.compute))+' · '+say('принято ','served ')+xCount(r.filled)+' · '+(r.loss>.5?say('потери ','lost ')+usd(r.loss):say('без отказов','no rejections'));
  }
  if(ref&&d.agent>1&&(d.agent!==ref.d.agent||v.key==='effort')){
    const chain=sum14(r.windows,w=>w.chain);
    const removed=(r.products.chain?.removed||0)-(ref.products.chain?.removed||0);
    return '<b>'+xValue('agent',d.agent)+' · '+xRate(ratio(chain,sum14(r.windows,w=>w.used)))+'</b> '+say('работы','of work')+' · '+
      say('замещение вызовов ','calls displaced ')+delta14(removed)+say(' млн','M');
  }
  if(ref&&d.compression!==ref.d.compression)return say('Работа ','Work ')+delta14(sum14(r.windows,(p,i)=>p.used-ref.windows[i].used),0)+say(' G1·ч · решено ',' G1 h · solved ')+rateText(ratio(ref.success,ref.filled))+' → '+rateText(ratio(r.success,r.filled));
  if(ref)return say('Спрос ','Demand ')+delta14(r.tasks-ref.tasks)+say(' млн · решено ','M · solved ')+delta14(r.success-ref.success)+say(' млн · облако ','M · cloud ')+fNeutral(fBill(r)-fBill(ref));
  return say('Принято ','Served ')+'<b>'+xCount(r.filled)+'</b>'+(r.loss>.5?' · '+say('отказы на ','lost sales ')+usd(r.loss):' · '+say('без отказов','no rejections'))+
    (r.batchShift>.05?' · '+say('перенос пакетов ','deferred ')+xCount(r.batchShift):' · '+say('решено ','solved ')+rateText(ratio(r.success,r.filled)));
}

function slotLabel141(v){
  if(v.slot!=null)return xWindow(v.slot);
  if(v.focus!=null)return laneLabels(v.focus);
  return say('загрузка за сутки','daily load');
}
function campusFloor(s,r,v,prior,retry,lang,stored){
  const n=r.month,edits=differences(s,r),old=s.history.at(-1),stress=dispatchCases(s,r);
  const a=v.trace&&decisionTraces(s).find(t=>t.id===v.trace&&t.alternative.month===s.month);
  const shadow=a?.alternative?.history?.at(-1);
  const base=edits.length?step(s,{},true).report:r;
  const mode=v.scene==='shadow'&&shadow?'shadow':v.scene==='last'&&old?'last':v.scene==='base'?'base':'plan';
  const picture={plan:r,last:old,base,shadow}[mode];
  const ref=mode==='plan'?(edits.length?base:null):mode==='last'?shadow:mode==='shadow'?old:null;
  const buttons=[old&&['last',say('Факт','Actual')+' M'+s.month],shadow&&['shadow',say('Без правки','Without edit')],!shadow&&['base',say('До правок','Before edits')],['plan',say('План','Plan')+' M'+n]].filter(Boolean).map(([m,t])=>`<button data-scene="${m}" aria-pressed="${m===mode}">${t}</button>`).join('');
  const next=mode==='plan'?`<button data-action="play" class="xplay">${say('Закрыть М','Close M')+n} →</button>`:`<button data-scene="plan" class="xplay return141">${say('К плану M','View plan M')+n} →</button>`;
  const price=r.d.rent?say('Аренда за год ','12-mo lease ')+usd(r.d.rent*r.market.rent*8640):r.capex?'CAPEX '+usd(r.capex):r.research?say('Разработка ','Engineering ')+usd(r.research):say('Фикс. платежи ','Fixed outlays ')+usd(xCosts(r));
  const order=edit14('edits','<b>'+(mode==='plan'?'':say('План · ','Plan · '))+price+'</b><span>'+say('Правки','Edits')+' · '+edits.length+' ↗</span>','due14');
  const threat=stress.low<0?edit14('risk',say('Риск продажи ','Sale risk ')+usd(stress.low),'alert14'):'';
  const context=(mode!=='plan'||v.key==='project'?'':impact14(s,r))+controls14(s,r,v,prior,stress,picture,ref);
  const prev=v.origin?.history[s.month-1];
  const bar=rail14(s,r,v);
  const ledgers=[['overview',say('Решения','Decisions')],['finance',say('Финансы','Finance')],['test',xLabel('test')],[s.month?'trail':'risk',s.month?say('Эффекты','History'):say('Риск','Risk')]];
  const fact=mode==='last'||mode==='shadow';
  return `<div class="xfloor f13 world14" data-risk="${!!threat}" data-side="${v.side||''}" data-month="${n}" data-view="${mode}">
  <header class="mast14">
    <button class="brand14" data-action="menu">${brand14}<span>INFERENCE<small>${s.seed} · 14.1.1</small></span></button>
    ${edit14('events','<b>M'+n+' <small>/ 36</small></b><small>'+xYear(n)+'</small>','month14')}
    ${edit14('finance',t('cash')+xAmount(s.cash),'money14')}
    ${edit14('value',xLabel('value')+xAmount(old?.equityValue??openingValue(s)),'money14')}
    ${edit14('market',[r.market.index,...s.rivals.map(x=>x.price)].map((a,i)=>'<span>'+[xLabel('market'),'Flux','Meridian'][i]+'<b>'+xRate(a)+'</b></span>').join(''),'rates14')}
    <div class="tools14">${s.month?edit14('reports',xLabel('reports')):''}<button data-action="menu">${say('Партия','Game')}</button><button data-action="rules">?</button><button data-action="lang">${lang==='ru'?'EN':'RU'}</button></div>${next}
    <div class="progress13" style="--pct:${s.month/36*100}%"></div></header>
   ${retry||''}${v.challenge||''}${stored?'':xNotes(say('Не удалось сохранить партию.','Save failed.'))}
   ${prev?edit14('value','M'+s.month+say(' · Прежняя стоимость ',' · Previous equity ')+usd(prev.equityValue)+' · Δ '+signed(old.equityValue-prev.equityValue)+' ↗','race13'):''}
   <div class="studio14">
    <div class="stage14 xleft">
      ${receipt14(s,prior,v,base,r,edits.length)}
      <div class="board14">
       <div class="modes14"><b>${fact?(mode==='last'?say('Факт','Actual'):say('Повтор','Replay')):mode==='plan'&&edits.length?say('Весь план','Full plan'):say('Прогноз','Forecast')} · ${slotLabel141(v)}</b><div>${buttons}</div></div>
       ${jobs14(s,picture,v,ref,mode==='base'?r:ref)}
       ${edit14(v.trace?'trace-'+v.trace:v.focus!=null?'seg'+v.focus:v.slot!=null?'slot'+v.slot:r.d.project?'test':'trial',ribbon14(s,picture,ref,v)+'&nbsp;↗','read14')}
      </div>
      ${!fact?qualification14(s,picture):'<div class="storyNote14">'+say('История нагрузки · М','Workload history · M')+picture.month+'</div>'}
      <div class="timeline14">${xCalendarStrip(s,r,exchangeCalendar(s,r))}</div>
      <div class="buildstrip14">${clock14(s,r)}</div>
      ${edit14('market',xLabel('market')+' '+xRate(r.market.index)+' · Flux '+xRate(s.rivals[0].price)+' · Meridian '+xRate(s.rivals[1].price)+' ↗','market14')}
      ${n>=23?xMarketDesk(s,r):''}
    </div>
    <aside class="xright inspector14">
      <div class="tabs14">${ledgers.map(([k,label])=>edit14(k,label,k===v.key?'active14':'')).join('')}</div>
      ${bar}
      <div class="xcontext" data-project="${v.key==='project'&&!!r.d.project}">${context}</div>
      ${threat}${order}
    </aside>
   </div>
   <div class="hand14">${threat}${order}<div>${v.side?edit14('dismiss',say('К карте ↑','Map ↑')):edit14('overview',xLabel('edit'))}${v.side?edit14('overview',xLabel('edit')):edit14('events',xLabel('events'))}${next}</div></div>
  </div>`;
}
