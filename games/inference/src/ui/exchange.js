// The trading floor has one clock. Contracts, hardware and projects follow it.
// A trial dispatch is for the plan on screen only. Realized demand stays sealed.
import { t, getLang } from '../../../../shared/i18n.js';
import { num } from '../../../../shared/format.js';
import { available, readiness, recordOf, openingValue, CHANNELS, footprint } from '../model/growth.js';
import { HOURS, SEGMENTS, PROJECTS, optionsFor, switchReady, SWITCHES, decisionsFor, ratio } from '../model/config.js';
import { marketAt, marketRows } from '../model/market.js';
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
  input:say('Входные токены','Input tokens'),output:say('Выходные токены','Output tokens'),
  service:say('Запас под SLA','Headroom'),effort:say('Обдумывание','Reasoning'),portfolio:say('Модели','Models'),
  billing:say('Оплата','Billing'),sales:say('Продажи','Sales'),deal:say('Контракт','Contract'),caching:say('Кеш','Cache'),compression:say('Квантование','Quantization'),
  cache:say('Кеш префиксов','Prefix cache'),batch:say('Группировка','Batching'),draft:say('Ускорение генерации','Speculative decoding'),
  quant:say('Квантование','Quantization'),upgrade:say('Новая модель','Model upgrade'),
  fleet:say('Парк GPU','GPU fleet'),cash:say('Деньги','Cash'),trial:say('Нагрузка','Workload'),
  products:say('Продукты','Products'),events:say('Календарь','Calendar'),month:say('Итоги месяца','Monthly results'),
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
  if(k)return {key:k,launch:r.month+integration(s,k).months,report:labProject(r)};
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
    const [cost,,keep]=PROJECTS[k],lag=integration(s,k).months;
    const reason=k==='cache'?num(a.prefill)+' / 12 000 '+say('ч ввода','prefill h'):
      k==='quant'?num(a.decode)+' / 90 000 '+say('ч генерации или М13','decode h or M13'):
      k==='draft'?num(a.decode)+' / 225 000 '+say('ч генерации или М17','decode h or M17'):
      k==='upgrade'?m.models[entries.length]?'M'+m.models[entries.length]:'V'+(m.version+1):'';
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
    xNotes(say('Полоса показывает работу по сегментам. Черта — парк, штриховка — дефицит. После переноса пакетов процент может превышать 100%. Облако покрывает часть пика.', 'Colors show work by customer. The marker is fleet capacity. Stripes show lost demand. Cloud capacity can cover demand above 100%.'))+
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
function xMonthly(s,prior){
  if(!s.month)return '';
  const f=closingFacts(s,prior),{r,prev,baseline:b,expected:e,changes}=f;
  const was=prev||e;
  const details=xLesson(f);
  return xNotes(details)+
    xLine(say('Прибыль · расчёт → факт','Net income · estimate → actual'),usd(e.profit)+' → '+usd(r.profit))+
    (prev?xLine(say('К прошлому месяцу','Month over month'),signed(r.profit-prev.profit)):'')+
    (changes.length?xLine(say('Без новых решений','Without edits'),usd(b.profit))+xLine(say('Эффект плана · расчёт → факт','Plan impact · estimate → actual'),signed(f.estimate)+' → '+signed(f.delta))+xLine(say('Эффект на деньги','Cash impact'),signed(r.cash-b.cash))+
      changes.map(x=>xLine(xLabel(x.key)+' · '+xValue(x.key,x.after),signed(x.profit))).join('')+
      xNotes(say('При том же рынке отменяем по одному изменению. Эффекты пересекаются.','Each edit is undone in isolation on the same market. Effects overlap.')):'')+
    f.started.filter(x=>xMilestone(x)!==details).map(x=>xNotes(xMilestone(x))).join('')+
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
    return 'Lite '+usd(rates[0]*v/100,3)+' · Pro '+usd(rates[1]*v/100,3)+say(' за 1 млн. ',' per 1M. ')+change;
  }
  return change;
}
function fOrders(s,r){
  return differences(s,r).map(x=>xLink(x.key,xLabel(x.key)+' · '+xValue(x.key,x.after))+xNotes(fTerms(s,r,x.key))).join('');
}
function fChoice(s,r,k,group,price,detail,base,changed){
  const d=r.d,n=r.month,physical=['rent','burst','buy'].includes(k);
  let impact='';
  if(changed){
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
  return (['input','output'].includes(k)?'<div class="rate13">'+group+'</div>':group)+'<div class="terms13">'+fTerms(s,r,k)+'</div>'+
    (r.d[k]!==decisionsFor(s)[k]?xLink('undo:'+k,say('Вернуть ','Restore ')+xValue(k,decisionsFor(s)[k])):'')+impact+
    (price&&!['rent','buy','burst'].includes(k)?xNotes(price):'')+
    (physical?fCostCurve(s,r):'')+
    (physical&&k!=='burst'?xButtons(['fleet','buy','rent','burst','loan'],s)+
    ((k==='buy'?n+2:n+11)>36?xNotes(k==='buy'?say('Поставка после продажи. В цене учтена переуступка заказа.','Delivery after exit. Assignment value counts.'):say('Остаток договора перейдёт покупателю. Аренда дороже рынка снижает оценку.','Above-market leases reduce the price at exit.')):''):detail);
}
function fProjects(s,r,v){
  const selected=xProjects[r.d.project-1],n=r.month;
  const pending=r.schedule.filter(x=>x.start>n).sort((a,b)=>a.start-b.start);
  const active=pending.map(x=>{
    const earlier=s.projects.find(p=>p.ordered===x.ordered)?.start;
    return xLine(xLabel(x.name), (earlier&&earlier!==x.start?'M'+earlier+' → ':'')+'M'+x.start);
  }).join('');
  const tests=selected?integration(s,selected).tests.map(k=>({
    kernels:say('разные поколения GPU','mixed GPU fleet'),routes:say('связка Lite и Pro','dual-model routing'),
    stream:say('быстрый API','latency target'),long:say('длинный контекст','long contexts')
  })[k]):[];
  return (selected?'<div class="terms13">'+fTerms(s,r,'project')+'</div>'+xLink('test',say('Сравнить на своих задачах','Test on your workload'))+
    (tests.length?xNotes(say('По месяцу на проверку. ','One test month each. ')+tests.join(', ')+'.'):'')+
    xLink('undo:project',say('Снять с плана','Remove from plan')):'')+
    active+xNotes(say('Одна команда. Новый проект идёт первым, остальные ждут. Поддержку платишь с запуска, даже если отключишь функцию.','One team. A new project takes priority and delays the rest. Upkeep starts at launch, even if you stop using the feature.'))+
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
function fTraceRows(s){
  return decisionTraces(s).slice().sort((a,b)=>b.score-a.score);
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
    xLine(say('Остальные затраты и налог','Other costs & tax'),fNeutral(p.revenue-p.profit-p.cloud))+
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
