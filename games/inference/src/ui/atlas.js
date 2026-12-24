import { companyUI } from './company.js';
import { watchTables } from '../../../../shared/tables.js';
import { SEGMENTS, PROJECTS, ratio, decisionsFor, optionsFor, routeFor, switchReady } from '../model/config.js';
import { available, readiness, recordOf, CHANNELS, SEED_CAPITAL, siteTerms } from '../model/growth.js';
import { contractOffer } from '../model/market.js';
import { step, integration } from '../model/engine.js';
import { ATLAS_VERSION, newAtlas, pilotReport, planningDesk, repriced, labUnit, changedOrders, replayAtlas, saveAtlas, restoreAtlas } from '../model/atlas.js';
import { brand14, icon14, campusArt, mountHarbor } from './campus.js';
import { vignette, fleetScene } from './scenes.js';

export function initAtlas(){
  const root=document.getElementById('game'),key='inference-v16';
  const params=new URLSearchParams(location.search);
  const read=k=>{try{return localStorage.getItem(k)}catch{return null}};
  let en=(params.get('lang')||read(key+'-lang')||'ru')==='en';
  const L=(ru,eng)=>en?eng:ru;
  const getLang=()=>en?'en':'ru';
  const introText = {
    welcomeTitle: { ru: 'Сколько стоит интеллект?', en: 'What is intelligence worth?' },
    welcomeRole: { ru: 'Ты владеешь сервисом ИИ. Разработчики платят за код, магазины — за описания товаров. Восемь GPU читают запросы и пишут ответы. Каждая повторная попытка тоже занимает машину.', en: 'You own an AI service. Developers pay for code, retailers for product descriptions. Eight GPUs read requests and write answers. Every retry takes machine time too.' },
    welcomeGoal: { ru: 'Через три года компанию купят. Твой результат — цена продажи с учётом прибыли, денег и долга. Если деньги закончатся раньше, придётся продать бизнес срочно.', en: 'Sell in three years. Your score is the price including earnings, cash and debt. Run out of cash and you face a forced sale.' },
    welcomeTurn: { ru: 'Один ход — месяц. Сочетай любые направления и меняй решения до закрытия месяца. Все цены и компании условны.', en: 'One turn per month. Mix any approaches and edit until close. All prices and companies are fictional.' },
    welcomeTension: { ru: 'Миллионы дешёвых задач', en: 'Millions of cheap jobs' },
    welcomeHint: { ru: 'Ночью есть свободные GPU. Окупится ли скидка за ожидание?', en: 'Spare GPUs at night. Will a discount for waiting pay off?' },
    welcomeStart: { ru: 'Начать игру', en: 'Start game' },
    welcomeMore: { ru: 'Как работает рынок', en: 'How the market works' },
    helpAuthor: { ru: 'Автор · Ruben Deev · https://www.linkedin.com/in/ruben-deev/', en: 'By Ruben Deev · https://www.linkedin.com/in/ruben-deev/' },
  };
  const copy=k=>introText[k][getLang()];
  const JUMP_PANELS = { capacity:'plant', pricing:'prices', tests:'models' };
  const author=()=>note('<a href="https://www.linkedin.com/in/ruben-deev/" target="_blank" rel="noopener noreferrer">'+copy('helpAuthor')+'</a>');
  const archive=()=>location.protocol==='file:'?'':note('<a href="./dist/inference-market-v15.0.0.html">'+L('Продолжить прежнюю партию в 15.0.0','Resume an earlier game in 15.0.0')+'</a>');

  const n=(v,d=1)=>(Math.abs(v)<.5*10**-d?0:Number(v)).toLocaleString(en?'en-US':'ru-RU',{minimumFractionDigits:d,maximumFractionDigits:d});
  const money=(v,d=1)=> (v<0?'−':'')+'$'+(Math.abs(v)>=1e6?n(Math.abs(v)/1e6,2)+'M':Math.abs(v)>=1000?n(Math.abs(v)/1000,d)+'K':n(Math.abs(v),0));
  const exact=v=>(v<0?'−':'')+'$'+n(Math.abs(v),0);
  const delta=v=>(v>0?'+':'')+money(v);
  const pc=(v,d=1)=>n(v*100,d)+'%';
  const pct=v=>(v>=.0005?'+':'')+pc(v);
  const qty=v=>n(v)+L(' млн','M');
  const label=i=>L(['Код и API','Документы','Чаты','Автоматизация','Каталоги'],['Code & API','Documents','Live chat','Automation','Catalogues'])[i];
  const names=()=>L(['Кеш префиксов','Сборка пакетов','Квантизация','Черновая модель','Миграция модели'],['Prefix cache','Batch engine','Quantization','Draft model','Model migration']);
  const routes=()=>['Lite','Lite → Pro','Pro',L('По сложности','By difficulty')];
  const action=(a,text,cls='',extra='')=>`<button type="button" class="${cls}" data-go="${a}" ${extra}>${text}</button>`;
  const line=(k,v,cls='')=>`<div class="line ${cls}"><span>${k}</span><b>${v}</b></div>`;
  const note=t=>`<p class="note">${t}</p>`;
  const tag=t=>`<span class="tag">${t}</span>`;
  const heading=t=>`<h3>${t}</h3>`;
  const group=t=>`<section class="block">${t}</section>`;
  const switcher=()=>action('lang',en?'RU':'EN','minor','aria-label="'+(getLang() === 'ru' ? 'English' : 'Русский')+'"');
  const mark=()=>`<div class="brand">${brand14}<div>INFERENCE<small>16.0 · ${L('Рынок интеллекта','Intelligence market')}</small></div></div>`;
  const date=r=>r.month?'M'+r.month:L('Пилот','Pilot');
  const palette=['#008978','#da8543','#6979c2','#c6cecb'];
  const order=[0,4,2,1,3],ids=SEGMENTS.map(x=>x.id);
  const fields=Object.keys(PROJECTS);
  const titles=()=>({
    home:L('Компания','Company'),plant:L('Мощности','Capacity'),prices:L('Тарифы','Pricing'),models:L('Модели и тесты','Models & tests'),
    lab:L('Разработка','Engineering'),products:L('Продукты','Products'),finance:L('Финансы','Finance'),
    review:L('Разбор месяца','Month review'),history:L('История','History'),menu:L('Партия','Game'),edits:L('Решения','Decisions'),
    segment:label(seg),route:label(seg),evolution:L('Состав компании','Business mix'),rivals:'Flux · Meridian',profile:L('Стенд · история','Bench · history')
  });
  const seed=params.get('code');
  let s=newAtlas(seed&&/^[a-zA-Z0-9-]{1,48}$/.test(seed)?seed:'fjord-15'),plan=decisionsFor(s),previous=null;
  let entered=false,resume=false,problem=false,page='home',seg=0,kind=0,slot=-1,period=0,prior=[],last,pilot,x,edits;
  const view={map:'market'};
  let board16,original;
  const raw=read(key);
  if(raw)try{
    const found=restoreAtlas(raw);
    if(!seed||found.s.seed===s.seed){({s,plan,previous}=found);resume=true}
  }catch{problem=true}
  function persist(){
    if(!entered)return;
    try{localStorage.setItem(key,saveAtlas(s,plan,previous));problem=false}catch{problem=true}
  }
  function refresh(){
    view.cohort=null;
    original=previous?replayAtlas(s.seed,previous.moves):null;
    pilot=pilotReport(s.seed);
    prior=[pilot,...s.history];
    last=prior[s.month];
    period=s.month;
  }
  const stat=(l,v)=>`<div class="stat"><small>${l}</small><strong>${v}</strong></div>`;
  function intro(){
    return `<div class="welcome"><header>${mark()}${switcher()}</header><div class="cover">
      <div class="pitch"><div class="eyebrow">${L('Экономическая игра','Economic strategy game')} · 36 ${L('месяцев','months')}</div>
      <h1>${copy('welcomeTitle')}</h1>
      <p>${copy('welcomeRole')}</p>
      <p>${copy('welcomeGoal')}</p>
      ${action('start',resume?L('Продолжить','Continue')+' · '+(s.done?L('Итог','Result'):'M'+(s.month+1)):copy('welcomeStart')+' →','primary')}
      ${resume?action('fresh',L('Новая партия','New game'),'minor'):''}${action('load',L('Открыть файл партии','Load game file'),'minor')}
      </div><div class="coverart">${campusArt(pilot,-1,true)}</div></div>
      <div class="teasers">${[[4,copy('welcomeTension'),copy('welcomeHint')],[0,L('Сложные ответы','Hard answers'),L('Эскалация на Pro спасает часть ошибок. Сколько стоит успех?','Pro can catch mistakes. How much does a success cost?')],[3,L('Работа под ключ','End-to-end work'),L('Клиент платит за результат. Кто оплатит неудачную цепочку?','A customer pays for results. Who covers a failed chain?')]].map(([i,k,v])=>`<div>${vignette(i)}<div><b>${k}</b>${note(v)}</div></div>`).join('')}</div>
      ${note(copy('welcomeTurn'))}
      <details><summary>${copy('welcomeMore')}</summary>${note(L('На карте показаны заказы до начала месяца. Их распределение меняется после хода. Тесты показывают качество, скорость и затраты на одних и тех же задачах.','The map shows orders before the current month. The mix changes after each turn. Compare quality, speed and costs on identical jobs in the lab.'))}</details>
      ${archive()}${author()}</div>`;
  }
  function top(){
    const done=s.done;
    return `<header class="top">${mark()}<div class="numbers">
      ${stat(L('Месяц','Month'),(done?s.month:s.month+1)+' / 36')}
      ${stat(L('Деньги','Cash'),money(s.cash))}
      ${stat(L('Стоимость','Value'),money(s.month?last.equityValue:SEED_CAPITAL))}
      ${stat(L('Парк','Fleet'),(done?last.owned+last.rented:x.p.own+x.p.rented)+' GPU')}
      ${stat(L('Прибыль ','Profit ')+(s.month?date(last):''),s.month?money(last.profit):'—')}
      </div><div class="commands">${switcher()}${action('menu',L('Партия','Game'),'minor')}${done?action('home',L('Итог','Result'),'primary'):action('close',L('Закрыть M','Close M')+(s.month+1)+' →','primary')}</div></header>`;
  }
  function spark(values){
    const lo=Math.min(...values),range=Math.max(...values)-lo||1;
    return values.length<2?'':`<svg viewBox="0 0 70 24" class="spark" aria-hidden="true"><polyline fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" points="${values.map((v,i)=>[2+66*i/(values.length-1),21-18*(v-lo)/range].join(',')).join(' ')}"/></svg>`;
  }
  const actors=()=>[L('Мы','Us'),'Flux','Meridian',L('Остальное','Other')];
  const shares=a=>[a.tasks,...a.book.rivals,a.book.other].map(v=>ratio(v,a.book.pool));
  const shareBar=a=>`<span class="sharebar">${shares(a).map((v,j)=>`<i style="width:${v*100}%;background:${palette[j]}"></i>`).join('')}</span>`;
  function gate(i){
    const a=readiness(s),dev=last.segments[0];
    if(i===2)return L('API ≤480 мс · приём ≥95%. Первый зачёт по итогам M2','API ≤480 ms · fill ≥95%. First check after M2 closes')+' · '+n(dev.ttft,0)+L(' мс / ',' ms / ')+pc(ratio(dev.filled,dev.tasks),0);
    if(i===1)return L('2 мес. ≥98% с резервом','2 mo ≥98% with buffer')+' ('+Math.min(2,a.stable)+'/2) · '+L('тест ≥80%','test ≥80%');
    return L('Тест ≥80%','Test ≥80%')+' ('+pc(last.segments[3].unit.success,0)+') · '+L('кеш, сжатие или V2','cache, compression or V2');
  }
  const status=i=>i===0||i===4||available(s,ids[i]);
  function map(){
    const r=last,before=prior[s.month-1];
    const max=Math.max(...r.segments.map(a=>a.book.pool));
    if(view.map==='company')return board16.companyMap();
    return `<section class="map">${board16.tabs()}<div class="maphead"><div><div class="eyebrow">${date(r)} · ${L('заказы, млн','orders, M')}</div><h2>${L('Рынок интеллекта','Intelligence market')}</h2></div>
      <div class="legend">${actors().map((name,i)=>`<span><i style="background:${palette[i]}"></i>${name}</span>`).join('')}</div></div>
      ${board16.hint()}<div class="marketrow keys"><span>${L('Применение','Work')}</span><span>${L('Рынок','Market')}</span><span>${L('Распределение заказов','Order distribution')}</span><span>${L('Наша доля','Our share')}</span><span>${L('Отказы','Rejected')}</span></div>
      ${order.map(i=>{
        const a=r.segments[i],b=before?.segments[i],share=shares(a)[0],active=a.tasks>0;
        const change=b?share-shares(b)[0]:0;
        const desc=s.done&&!active?L('Вне рынка','Inactive'):active?L(['Запросы разработчиков','Разбор договоров','Поддержка','Вызовы инструментов','Карточки товаров'],['Developer calls','Contract review','Customer support','Tool calls','Product listings'])[i]:status(i)?L('Доступно','Available'):L('Условия входа','Entry rules');
        return '<div class="business trade">'+action('seg:'+i,`<span class="topic">${vignette(i)}<span><strong>${label(i)}</strong><small>${desc}</small></span></span>
          <span class="pool"><b>${n(a.book.pool)}</b><span><i style="width:${100*a.book.pool/max}%"></i></span>${b?'<small>'+pct(a.book.pool/b.book.pool-1)+'</small>':''}</span>
          <span class="split">${shareBar(a)}<small>${active?L('Принято ','Served ')+qty(a.filled)+' · '+money(a.cm):s.done?L('Нет заказов','No orders'):status(i)?L('Запуск','Launch')+' · '+money(CHANNELS[ids[i]].cost)+L('/мес.','/mo'):gate(i)}</small></span>
          <span class="mine"><b>${pc(share)}</b>${b&&active?'<small>'+(change>=.0005?'+':'')+n(change*100)+L(' п.п.',' pp')+'</small>':''}${spark(prior.map(t=>shares(t.segments[i])[0]))}</span>
          <span class="lost ${a.tasks-a.filled<.0001?'clear':''}">${active?'<b>'+pc(ratio(a.tasks-a.filled,a.tasks))+'</b><small>'+qty(a.tasks-a.filled)+'</small>':'—'}</span><span class="chev">›</span>`,'marketrow '+(active?'active ':'')+(page==='segment'&&seg===i?'focus':''))+(s.done?board16.mark(i):board16.guard(i))+'</div>';
      }).join('')}
      <div class="mapfoot">${L('Доли по входящим заказам. Под полосой — выполнено и маржинальный доход. Остальное включает собственные решения клиентов и свободные задачи.','Shares by incoming orders. Bars show jobs served and contribution below. Other includes in-house and unassigned work.')}${!s.month?' '+L('Пилот — отдельный замер до M1.','Pilot is a separate sample before M1.'):''}</div></section>`;
  }
  function news(){
    const m=s.done?last.market:x.m;
    const old=s.month?last.market:null;
    const items=s.rivals.map((r,j)=>{
      const prev=s.month===1?newAtlas(s.seed).rivals[j].price:prior[s.month-1]?.rivals[j]?.price;
      return actors()[j+1]+' '+(prev?pc(prev,0)+' → ':'')+pc(r.price,0);
    });
    if(old&&old.gen!==m.gen)items.unshift('GPU G'+(m.gen+1)+' ×'+n(m.speed,2));
    if(old&&old.version!==m.version)items.unshift(L('Вышла модель','Model released')+' V'+(m.version+1));
    if(old&&old.industry.checks!==m.checks)items.unshift(L('Проверок','Checks')+' ×'+m.checks);
    const prev=prior[s.month-1];
    if(prev){
      const i=order.slice().sort((i,j)=>Math.abs(last.segments[j].book.pool-prev.segments[j].book.pool)-Math.abs(last.segments[i].book.pool-prev.segments[i].book.pool))[0];
      items.push(label(i)+' '+pct(last.segments[i].book.pool/prev.segments[i].book.pool-1));
    }
    return `<div class="news"><strong>${L('Лента рынка','Market wire')}</strong> ${items.map(tag).join('')}${note(L('Цены конкурентов в % от базового предложения отрасли. Объёмы — по закрытым периодам.','Rival prices as % of the industry reference bid. Volumes from closed periods.'))}</div>`;
  }
  const link=(to,caption)=>action(to,caption||titles()[to]+' →','link');
  const links=(...arr)=>'<div class="links">'+arr.map(k=>link(k)).join('')+'</div>';
  const periods=['00–06','06–12','12–18','18–24'];
  function loadBars(r){
    const scale=Math.max(...r.windows.map(w=>Math.max(w.capacity,w.demand)));
    return `<div class="loads">${r.windows.map((w,i)=>action('slot:'+i,`<span>${periods[i]}</span><span class="meter"><i style="width:${100*w.base/scale}%"></i><i style="width:${100*w.burst/scale}%"></i><i style="width:${100*Math.max(0,w.demand-w.used)/scale}%"></i><em style="left:${100*w.capacity/scale}%"></em></span><b>${pc(w.demand/w.capacity,0)}</b>`,slot===i&&page==='plant'?'chosen':'')).join('')}</div>`;
  }
  const keyName=k=>k.startsWith('route')?label(+k.slice(5)):({
    protect:L('Защита','Shield'),input:L('Ввод','Input'),output:L('Ответ','Output'),night:L('Ночь','Night'),batchDeal:L('Пакеты','Batch'),
    caching:L('Кеш','Cache'),compression:L('Сжатие','Compression'),portfolio:L('Маршрут','Routing'),
    billing:L('Оплата','Billing'),service:L('Резерв','Buffer'),burst:L('Облако','Cloud'),sales:L('Охват','Reach'),
    buy:L('Купить','Buy'),rent:L('Аренда','Lease'),loan:L('Кредит','Loan'),deal:L('Договор','Contract'),
    project:L('Разработка','Engineering'),live:label(2),corp:label(1),agent:label(3),effort:L('Обдумывание','Thinking')
  })[k];
  function fmt(k,v){
    if(k==='protect')return v?label(v-1):'—';
    if(k.startsWith('route')||k==='portfolio')return routes()[v]||L('Общий','Default');
    if(k==='project')return names()[v-1]||'—';
    if(['night','batchDeal','input','output'].includes(k))return v+'%';
    if(k==='service')return ['0%',pc(.055),'16%'][v];
    if(k==='loan')return money(v,0);
    if(['buy','rent','burst'].includes(k))return v+' GPU';
    if(k==='sales')return ['—',L('Массовый','Retail'),L('Бизнес','Business')][v];
    if(k==='billing')return [L('Токены','Tokens'),L('За результат','Outcome')][v];
    if(k==='compression')return ['—',L('Все','All'),'Lite'][v];
    if(k==='deal')return ['—','S','L','S + SLA','L + SLA'][v];
    if(k==='agent')return v?v+' '+L(v===1?'шаг':v===3?'шага':'шагов',v===1?'step':'steps'):L('Выкл.','Off');
    if(['live','corp','caching'].includes(k))return v?L('Вкл.','On'):L('Выкл.','Off');
    return v;
  }
  function options(k,values=optionsFor(k,s)){
    if(!available(s,k))return '';
    return `<div class="choice"><b>${keyName(k)}</b><div>${values.map(v=>action('set:'+k+':'+v,['buy','rent','burst'].includes(k)?v:fmt(k,v),plan[k]===v?'chosen':'','aria-pressed="'+(plan[k]===v)+'"')).join('')}</div></div>`;
  }
  function queue(){
    const pending=x.projects.filter(p=>p.start>x.month).sort((a,b)=>a.start-b.start);
    return pending.map(p=>{
      const booked=s.projects.find(job=>job.name===p.name&&job.ordered===p.ordered);
      const old=booked&&booked.start!==p.start?'M'+booked.start+' → ':'';
      return line(names()[fields.indexOf(p.name)]+(p.tests.length?' · '+L('проверок ','checks ')+p.tests.length:''),old+'M'+p.start);
    }).join('')||note(L('Команда свободна','Team available'));
  }
  function deadlines(){
    return x.p.fleet.filter(a=>a.start>x.month).map(a=>line('+'+a.units+' GPU · G'+(a.gen+1),'M'+a.start)).join('')+
      x.p.leases.map(a=>line(a.units+' GPU · '+money(720*a.units*a.rate)+L('/мес.','/mo'),L('по M','thru M')+a.end)).join('')+
      (x.deal?line(L('Договор','Contract'),L('по M','thru M')+x.deal.end):'');
  }
  function summary(){
    const d=x.d;
    const tile=(key,icon,content)=>action(key,`<span class="tilehead">${icon14(icon)}<strong>${titles()[key]}</strong><b>›</b></span>${content}`,'tile');
    const active=x.projects.filter(p=>p.start<=x.month);
    return `<div class="tiles">
    ${tile('plant','fleet',`<div class="station">${fleetScene(x.p.own,x.p.rented)}<div><strong>${x.p.own} + ${x.p.rented} GPU</strong><small>${L('Свои + аренда','Owned + leased')}</small><small>${L('Облако','Cloud')} ≤ ${d.burst} · $${n(x.m.spot,2)}/${L('ч','h')}</small></div></div>${deadlines()}`)}
    <div class="mini">${line(L('Спрос / парк','Load / fleet'),date(last))}${loadBars(last)}</div>
    ${tile('prices','price',line(L('Ввод / ответ','Input / output'),d.input+'% / '+d.output+'%')+line(L('Скидка ночью / пакеты','Night / batch discount'),d.night+'% / '+d.batchDeal+'%'))}
    ${tile('models','project',line('V'+(x.generation+1)+' · '+fmt('portfolio',d.portfolio),d.effort+' '+L('ток.','tok'))+line(L('Модель на рынке','Published weights'),'V'+(x.m.version+1))+ids.map((k,i)=>d['route'+i]>=0?tag(label(i)+' · '+fmt('route'+i,d['route'+i])):'').join(''))}
    ${tile('lab','events',queue()+active.map(p=>tag(names()[fields.indexOf(p.name)])).join(''))}
    ${tile('products','products',order.map(i=>`<span class="chip ${d[ids[i]]!==0?'on':''}">${label(i)} ${i===3&&d.agent?'×'+d.agent:d[ids[i]]!==0?'✓':status(i)?'+':'·'}</span>`).join(''))}
    ${tile('finance','overview',line(L('Постоянные / мес.','Fixed / month'),money(x.recurring))+line(L('Заказы и проекты','Orders & projects'),money(x.order)))}
    </div>`;
  }
  function plant(){
    const {m,p,d}=x;
    const w=last.windows[slot],site=siteTerms(s.seed);
    return group(heading(L('Фьорд','Fjord')+' · '+date(last))+campusArt(last,slot)+loadBars(last)+
      note(L('Спрос в % парка. Черта — парк, бирюзовый — работа парка, синий — облако, штрих — отказы. Выбери время.','Demand as % of fleet. Tick marks capacity, teal is installed work, blue is cloud, stripes are rejected work. Select a shift.'))+
      (w?line(periods[slot]+' · '+L('спрос / работа G1·ч','wanted / used G1·h'),n(w.demand,0)+' / '+n(w.used,0))+line(L('Счёт облака / отказы в ценах заявок','Cloud bill / rejected at quote'),money(w.paidHours*last.market.spot)+' / '+money(w.loss))+line(L('Очередь','Queue'),n(w.wait,0)+' '+L('мс','ms')):'')+
      line(L('Выработка / оплачено, ч облака','Cloud work / billed hours'),n(last.windows.reduce((t,v)=>t+v.cloudHours,0),0)+' / '+n(last.cloud,0))+
      line(L('Облако · работа / резерв / буфер','Cloud · work / hold / buffer'),[last.cloudWorkCost,last.cloudHeldCost,last.cloudBufferCost].map(v=>money(v)).join(' / ')))+
      group(heading('M'+x.month+' · G'+(m.gen+1)+' ×'+n(m.speed,2))+
      line(L('Парк с правками','Edited fleet'),n(p.capacity/180,1)+' G1')+
      note(L('Лимит облака в GPU. Готовность 4,7% от 720 ч за GPU плюс фактические часы работы и резерва.','Cloud limit in GPUs. Standby at 4.7% of 720 h per GPU plus hours of work and reserve.'))+
      line('$'+n(m.spot,2)+L('/ч · готовность','/h · standby'),money(x.standby))+options('burst')+
      line(L('Годовая аренда · за GPU в месяц','12-month lease · per GPU/month'),exact(m.rent*720))+
      line(L('Всего за новый срок','New lease total'),exact(m.rent*720*d.rent*12))+options('rent')+
      line(L('Покупка · ввод M','Buy · online M')+(x.month+2),exact(m.unit)+' / GPU')+
      line(L('Оплата сейчас','Pay now'),exact(d.buy*m.unit))+
      note(L('После первых 8 GPU каждая начатая стойка на 16 мест стоит ','Beyond 8 GPU, each started 16-slot rack costs ')+exact(site.rate*16)+L('/мес. с ввода.','/mo on delivery.'))+options('buy')+
      line(L('Поддержка / мес.','Support / month'),money(x.support))+options('service')+
      note(L('Резерв сокращает очередь за счёт места для срочных задач. Пакеты используют остаток.','Headroom reduces queuing by limiting synchronous work. Batch uses spare capacity.'))+deadlines()+links('prices','finance'));
  }
  function prices(){
    const {d}=x,a=repriced(last,d);
    return group(heading(L('Тариф за млн токенов','Rates per million tokens'))+
      line(L('Ввод / ответ','Input / output'),'Lite $'+n(.003*d.input,3)+' / $'+n(.011*d.output,3))+
      line('Pro','$'+n(.0096*d.input,3)+' / $'+n(.035*d.output,3))+options('input')+options('output')+
      (a?heading(date(last)+' · '+L('неизменный профиль','fixed profile'))+
      line(L('Выручка за млн','Revenue per M'),'$'+n(a.old,3)+' → $'+n(a.price,3))+
      line(L('Переменные за млн','Variable per M'),'$'+n(a.cost,3))+
      line(L('Доход за млн','Contribution per M'),'$'+n(a.before,3)+' → $'+n(a.after,3))+
      line(L('Объём, млрд токенов','Volume, bn tokens'),n(a.volume/1000)+' → '+(a.needed?n(a.needed/1000)+' ('+pct(a.needed/a.volume-1)+')':'—'))+
      note(a.after<=0?L('При неположительном доходе на единицу объём не вернёт положительный доход.','Nonpositive unit contribution cannot recover positive contribution through volume.'):a.before<=0?L('Раньше доход был неположительным. Порог не задан.','Previous contribution was nonpositive. No target.'):L('Для сохранения маржинального дохода при тех же задачах, маршрутах, скидках, компенсациях и удельных затратах. Меняются только цены ввода и ответа. Без договоров.','To retain contribution at identical job mix, routes, discounts, credits and unit costs. Only input and output prices change. Excludes contracts.')):'')+links('models','lab'))+
      group(heading(L('Скидки и сроки','Discounts & time'))+options('night')+options('batchDeal')+
      note(L('Ночь 00–06. Скидка действует и на прежние заказы. Для каталогов пакетная скидка разрешает перенести работу на срок до 18 ч и сокращает GPU-часы на 19%. Скидки не складываются, действует большая.','Night 00–06, including existing orders. A batch discount lets catalogue jobs wait up to 18 h and cuts GPU hours by 19%. The larger discount applies.'))+
      line(date(last)+' · '+L('перенос / новые ночью','shifted / new night'),qty(last.moved)+' / '+qty(last.added))+
      line(L('Отложено планировщиком','Deferred by scheduler'),qty(last.batchShift))+links('plant','products'));
  }
  function models(){
    const {d,m}=x,i=seg;
    const profile=i===3?[0,3,6]:i<2?[0,1]:[0];
    if(!profile.includes(kind))kind=0;
    const route=routeFor(d,i).portfolio;
    const table=(v,project=false)=>{
      const u=labUnit(x,i,kind,v,project);
      return `<tr><th>${project?'+ '+fmt('project',d.project):routes()[v]}</th><td>${pc(u.first,0)} / ${pc(u.quality,0)}</td><td>${n(u.time,0)}</td><td>${n(u.hours,0)}</td><td>$${n(u.unit/1000,2)}</td><td>$${n(u.price/1000,2)}</td></tr>`;
    };
    return group(heading(L('Стенд','Bench')+' · V'+(x.generation+1))+
      note(L('Выбери работу для теста и настройки её маршрута. Сам выбор вкладки не меняет исполнение.','Select work to test and configure its route. Selecting a tab alone does not change execution.'))+
      order.map(j=>action('bench:'+j,label(j),j===i?'chosen':'')).join('')+
      '<div>'+profile.map(v=>action('kind:'+v,v===0?L('Обычная','Standard'):v===1?L('Сложная','Hard'):fmt('agent',v),v===kind?'chosen':'')).join('')+'</div>'+
      `<div class="scroll"><table class="data"><thead><tr><th>${L('Путь','Route')}</th><th>${L('Сразу / итог','First / final')}</th><th>${L('мс','ms')}</th><th>G1·h</th><th>${L('Цена нам','Cost')}</th><th>${L('Клиенту','Bill')}</th></tr></thead>
      <tbody>${[0,1,2,3].map(v=>table(v)).join('')}${d.project?table(route,true):''}</tbody></table></div>`+
      note(L('Доля успеха с первой попытки и с повтором. Время до ответа без очереди, для цепочки — до конца. Часы G1 на млн задач. Две цены за 1000 успешных. $2/ч, сеть, проверки и 4% сборов, без простоя и постоянных затрат. Дневной тариф.','First-pass and final success. Time to first token or complete chain, no queues. G1 hours per million jobs. Cost and bill per 1,000 successes at $2/h including network, checks and 4% fees. Day rate, no idle or fixed costs.'))+
      line(L('Режим стенда','Bench mode'),fmt('billing',d.billing))+
      line(label(i)+' · '+L('в плане','in plan'),routes()[route])+
      (available(s,'portfolio')?link('route:'+i,L('Изменить только это направление','Change just this route')):'')+
      (d.billing?note(L('На стенде у всех задач есть проверка. В игре — только у части.','All bench tasks are verifiable. Only some real jobs are.')):'')+links('lab','prices'))+
      group(heading(L('Исполнение','Execution'))+
      (available(s,'portfolio')?options('portfolio')+note(L('Общий маршрут для всех направлений. По сложности — Pro для документов, сложных задач и автоматизации. Lite → Pro повторяет ошибку на большой модели.','Default for every market. By difficulty sends documents, hard jobs and automation to Pro. Lite → Pro retries a failed job on Pro.'))+
      heading(L('Исключение для направления','Market override'))+options('route'+i)+line(L('Смешанная инфраструктура / мес.','Mixed infrastructure / month'),money(x.stack))+
      note(L('«Общий» следует общей настройке. Каскад стоит $11K в месяц, разделение моделей — $23,5K.','Default follows the global setting. Cascade costs $11K/month, splitting models $23.5K.'))+
      options('effort')+note(L('Дополнительные токены перед ответом на сложные задачи и первым шагом цепочки. При оплате за результат клиент не оплачивает их отдельно.','Extra thinking tokens for hard jobs and the first chain step. Outcome customers do not pay for them separately.')):
      note(L('Для изменения маршрутов и обдумывания нужны журналы повторов после первого хода.','Routing and thinking require retry logs from a completed month.')))+
      (switchReady(s,'compression')?options('compression'):'')+(switchReady(s,'caching')?options('caching'):'')+links('products'));
  }
  function lab(){
    const a=recordOf(s);
    const reasons=[['prefill',12000],null,['decode',90000],['decode',225000]];
    const descriptions=L([
      'Повторный ввод дешевле на 85%. Меньше чтения, но 8% накладных расходов памяти.',
      'Минус 18% GPU-часов, у пакетов 33%. К первому токену +90 мс.',
      'Меньше часов на токен, ниже точность. Можно сжимать только Lite.',
      'Ускоряет вывод предсказуемого текста. Эффект слабее при пакетной обработке.',
      'Выше точность, короче ответы, больше работы на токен.'
    ],[
      '85% discount on cached input. Less reading, 8% memory overhead.',
      '18% fewer GPU hours, 33% for batch. Adds 90 ms to first token.',
      'Fewer hours per token, lower accuracy. Can target Lite only.',
      'Faster decoding on predictable text. Smaller benefit with batching.',
      'Better accuracy, shorter answers, more work per token.'
    ]);
    return group(heading(L('Одна команда','One team'))+queue()+
      note(L('Новый заказ идёт первым и сдвигает очередь. Оплата сразу, содержание с запуска. Проверки могут удлинить срок при изменении парка и услуг.','New work goes first and delays the queue. Pay now, maintain from launch. Fleet and service changes can add checks.'))+
      (plan.project?action('set:project:0',L('Отменить заказ','Cancel order')):'')+links('models'))+
      fields.map((k,j)=>{
        const installed=s.projects.filter(p=>p.name===k);
        const running=installed.find(p=>p.start>x.month);
        const [cost,,up]=PROJECTS[k];
        const ready=k==='upgrade'?installed.length<x.m.version&&!running:!installed.length;
        const trace=reasons[j];
        const enough=!trace||a[trace[0]]>=trace[1]||(j===2&&s.month>=12&&a.retries)||(j===3&&s.month>=16&&a.decode);
        const scope=integration(s,k,plan,{...x.m,models:[]});
        const time=scope.months;
        const tests={kernels:'GPU',routes:L('маршруты','routes'),stream:L('чаты','chat'),long:L('контекст','context'),weights:L('веса','weights'),pair:L('пара моделей','model pair'),precision:L('точность','precision')};
        return group(heading(names()[j]+(k==='upgrade'?' · V'+(x.generation+1)+' / V'+(x.m.version+1):''))+note(descriptions[j])+
          line(L('Заказ / в месяц','Order / monthly'),money(cost)+' / '+money(up))+
          (!ready?tag(running?'M'+running.start:k==='upgrade'?L('Нет новой версии','Up to date'):L('В работе ✓','Deployed ✓')):
            !enough?note(trace[0]+' G1·h '+n(a[trace[0]],0)+' / '+n(trace[1],0)):
            (scope.tests.length?note(L('Проверки по месяцу: ','One month per test · ')+scope.tests.map(t=>tests[t]).join(', ')):'')+
            action('set:project:'+(j+1),names()[j]+' · '+(plan.project===j+1?L('Выбрано','Selected'):L('В план','Schedule'))+' · M'+(x.month+time)+(x.month+time>36?L(' · после продажи',' · after sale'):''),plan.project===j+1?'chosen':'')));
      }).join('');
  }
  function product(i){
    const k=ids[i];
    return group(heading(label(i)+' · '+money(CHANNELS[k].cost)+L('/мес.','/mo'))+
      (status(i)?options(k):note(gate(i))+
      (i===1?line(L('Приём / тест документов','Fill / document test'),pc(ratio(last.filled,last.tasks))+' / '+pc(last.segments[1].unit.success)):'')+
      note(L('Допуск по закрытым месяцам сохраняется.','Qualification from closed months is permanent.')))+
      (i===3?note(L('Один шаг оставляет только обычный API. Цепочки добавляют заказы на всю работу, могут заместить вызовы API и занимают общий парк.','One step keeps only basic tool calls. Chains add end-to-end orders that can displace API calls and compete for GPUs.')):'')+
      link('bench:'+i,L('Тест','Bench')+' · '+label(i)));
  }
  function products(){
    const a=recordOf(s);
    return product(2)+product(1)+product(3)+
      group(heading(L('Риск ошибки','Failure risk'))+
      (available(s,'billing')?options('billing'):line(L('Проверяемые задачи, млн','Verifiable jobs, M'),n(a.reviewed,0)+' / 850'))+
      note(L('По результату платят только за успех. Проверяешь все принятые задачи этой группы за свой счёт. Остальные платят за токены, включая повторы.','Outcome jobs pay only for success, with verification at your expense for each admitted job. Other customers pay for tokens including retries.'))+
      line(L('Проверок на задачу','Checks per job'),x.m.checks)+
      note(L('Доля проверяемых задач и цена проверки за миллион.','Verifiable fraction and cost per million checked.'))+
      order.map(i=>line(label(i),pc(x.m.rows[i].verifiable)+' · '+exact(x.m.rows[i].checkCost))).join('')+links('models','prices'))+
      group(heading(L('Новые клиенты','New customers'))+(available(s,'sales')?options('sales')+line(L('Команда / месяц','Team / month'),money(x.commercial)):note(L('Каналы продвижения после пяти месяцев работы.','Marketing opens after five months of operations.')))+
      note(L('Массовый охват для кода, каталогов и чатов — $26K. Бизнес для документов и автоматизации — $39K.','Retail for code, catalogues and chat costs $26K. Business for documents and automation costs $39K.')))+
      group(heading(L('Договор на документы','Document contract'))+
      (s.deal?.end>=x.month?deadlines()+line(L('Базовый объём / плата','Base jobs / fee'),qty(s.deal.tasks)+' / '+money(s.deal.fee)):
        available(s,'deal')?[1,2,3,4].map(v=>{
          const o=contractOffer(x.m,v);
          return line(fmt('deal',v)+' · '+qty(o.tasks),money(o.fee)+L('/мес.','/mo'));
        }).join('')+options('deal'):note(L('Требуется два месяца работы с документами.','Requires two months of document service.')))+
        note(L('Шесть месяцев, приоритет Pro. SLA резервирует минимум 90%, нагрузка переменна. Возвраты за опоздание и отказы. При остановке продукта договор остаётся с 60% расходов на поддержку.','Six months, priority Pro. SLA reserves a 90% minimum with variable usage. Credits on delays and rejections. Pausing service keeps the contract and 60% support cost.'))+links('plant'));
  }
  function finance(){
    const {d,p}=x;
    return group(heading('M'+x.month+' · '+L('Известные платежи','Known payments'))+
      line(L('Персонал','Staff'),exact(x.payroll))+line(L('Стойки и питание простоя','Racks and idle power'),exact(x.racks+x.idlePower))+
      line(L('Аренда / готовность облака','Rent / cloud standby'),exact(p.rentCost)+' / '+exact(x.standby))+
      line(L('Модели и разработки','Routes and upkeep'),exact(x.stack+x.upkeep))+
      line(L('Охват и поддержка','Marketing & support'),exact(x.commercial+x.support))+
      line(L('Всего в месяц','Monthly total'),exact(x.recurring),'accent')+
      line(L('Покупка и разработка','Purchase & research'),exact(x.order))+
      line(L('Амортизация без платежа','Noncash depreciation'),exact(p.dep))+
      line(L('Долг · 1% в месяц','Debt · 1% monthly'),exact(s.debt)+' → '+exact(s.debt+x.loan))+
      options('loan')+line(L('Выдача (+) / возврат (−)','Draw (+) / repayment (−)'),exact(x.loan))+
      line(L('Проценты','Interest'),exact(x.interest))+
      note(L('Лимит долга $2,4M. Покупки оплачиваются в месяце заказа. Документы оплачивают через два месяца, автоматизацию через месяц. Предоплата резерва поступает сразу.','Debt ceiling $2.4M. Orders paid in full this month. Documents settle in two months, automation in one. Reserved minimum prepaid.'))+
      deadlines()+queue())+financials(last);
  }
  function financials(r){
    if(!r.month)return note(L('Отчётность начинается с M1.','Financial statements begin in M1.'));
    return group(heading(date(r)+' · '+L('Факт','Actual'))+
      [ [L('Выручка','Revenue'),r.revenue],[L('Переменные','Variable'),-r.variable],[L('Маржинальный доход','Contribution'),r.cm],
        [L('Постоянные и проекты','Fixed & projects'),r.ebitda-r.cm],['EBITDA',r.ebitda],[L('Амортизация','Depreciation'),-r.dep],['EBIT',r.ebit],
        [L('Проценты и налог','Interest & tax'),-r.interest-r.tax],[L('Чистая прибыль','Net profit'),r.profit],
        [L('Рост дебиторки','Receivables increase'),r.deltaAR],['CFO',r.cfo],['CAPEX',r.capex],['FCF',r.fcf],[L('Кредит','Loan'),r.loan],
        [L('Деньги','Cash'),r.cash],[L('Дебиторка','Receivables'),r.ar],[L('Долг','Debt'),r.debt],
        [L('Бизнес','Enterprise'),r.ev],[L('Стоимость капитала','Equity'),r.equityValue]
      ].map(([k,v])=>line(k,exact(v))).join('')+note(L('CFO = прибыль + амортизация − рост дебиторки. FCF = CFO − покупки. Налог 21% на положительный результат до налога.','CFO = profit + depreciation − increase in receivables. FCF = CFO − purchases. Tax is 21% of positive pretax income.'))+
      line(L('Средний EBIT за 6 / 12 мес.','Mean EBIT over 6 / 12 mo'),money(r.recentEBIT)+' / '+money(r.annualEBIT))+
      line(L('Доходная оценка','Earnings value'),money(r.operating))+
      line(L('Перепродажа / поставки','Resale / pending'),money(r.salvage)+' / '+money(r.pendingValue))+
      line(L('Новые GPU / дорогая аренда','Ramp / lease premium'),money(r.rampValue)+' / '+money(r.overhang))+
      note(L('Среднее двух EBIT, если положительно, × 0,79 × 12 × 6,25 плюс поправка на новые GPU. До M6 часть оценки по балансу. Берём большее из неё и перепродажи, добавляем поставки и вычитаем переплату аренды. Капитал = бизнес + деньги + дебиторка − долг. При срочной продаже остаётся 28% цены бизнеса.','Positive mean of both EBITs × 0.79 × 12 × 6.25 plus ramp. Partial book value until M6. Use the higher of this and resale, add pending orders and deduct excess rent. Equity = enterprise + cash + receivables − debt. A forced sale retains 28% of enterprise value.')));
  }
  function segment(){
    const a=last.segments[seg],b=a.book;
    return '<div class="peers">'+order.map(i=>{
      const a=last.segments[i];
      return action('seg:'+i,label(i)+'<small>'+qty(a.book.pool)+' · '+pc(shares(a)[0])+'</small>',i===seg?'chosen':'');
    }).join('')+'</div>'+board16.policy(seg)+board16.demand(last,seg)+group(heading(date(last)+' · '+qty(b.pool))+
      shareBar(a)+shares(a).map((v,j)=>line(actors()[j],qty(v*b.pool)+' · '+pc(v))).join('')+
      '<details><summary>'+L('Все заказы и качество','All orders and quality')+'</summary>'+
      line(L('Входящие / принято','Incoming / served'),qty(a.tasks)+' / '+qty(a.filled))+
      line(L('Отказы / успешные','Rejected / solved'),qty(a.tasks-a.filled)+' / '+qty(a.success))+
      line(L('Отказы в ценах заявок','Rejected at quote'),money(a.loss))+
      line(L('Выручка / вклад','Revenue / contribution'),money(a.revenue)+' / '+money(a.cm))+
      line(L('Повторы / переходы на Pro','Retries / Pro retries'),qty(a.retries)+' / '+qty(a.fallback))+
      line(L('Задержка с ожиданием','Delay incl. wait'),a.filled?n(a.ttft,0)+L(' мс',' ms'):'—')+
      line(L('Проверено / стоимость','Verified / fee'),qty(a.checked)+' / '+money(a.verification))+
      line(L('Переменные за 1000 успехов','Variable per 1,000 solved'),a.success?'$'+n(a.variable/a.success/1000,2):'—')+
      line(L('Замещено наших вызовов','Our calls displaced'),qty(b.migrated))+
      (seg===1?line(L('Внутри компаний','In-house'),pc(a.build)):'')+
      (last.market.rows[seg].screened?line(L('Строгий тест / охват группы','Strict test / cohort reach'),pc(last.market.rows[seg].threshold)+' / '+pc(a.coverage)):'')+
      b.products.map(p=>line(productName(p.kind)+(p.steps>1?' ×'+p.steps:'')+' · '+L('наши / всего','ours / pool'),qty(p.won)+' / '+qty(p.pool))).join('')+
      note(L('Подгруппы входят в рынок. Цепочка считается один раз.','Subgroups are included. Each chain counts once.'))+'</details>'+
      (s.done?'':link('bench:'+seg,L('Тест и маршрут','Test and route')+' · '+label(seg))+links('prices','plant'))+link('history',L('История направления','Segment history')))+
      (s.done?'':(seg===0||seg===4?group(options(seg?'batchDeal':'output')+links('prices','lab')):product(seg))+
        (available(s,'portfolio')?singleRoute(seg):''));
  }
  function singleRoute(i){
    return group(heading(L('Маршрут только для','Route only for')+' · '+label(i))+
      line(L('Общий маршрут','Default route'),routes()[plan.portfolio])+
      line(L('Смешанная инфраструктура / мес.','Mixed infrastructure / month'),money(x.stack))+
      options('route'+i)+note(L('«Общий» наследует маршрут компании. Отдельная модель может добавить плату за одновременную работу двух моделей.','Default inherits company routing. A separate route can add a fee for running both models.'))+
      link('bench:'+i,L('Сравнить на стенде','Compare on bench')));
  }
  const productName=k=>({chain:L('Цепочки','Chains'),scale:L('Короткие','Short'),reason:L('Сложные','Hard'),api:L('Базовый API','Base API')})[k];
  function decisions(r){
    const changes=changedOrders({...s,policy:prior[r.month-1].d},r.d);
    return changes.map(k=>keyName(k)+' '+fmt(k,r.d[k])).join(' · ')||L('Без правок','No edits');
  }
  function history(){
    return group(order.map(i=>action('hist:'+i,label(i),seg===i?'chosen':'')).join('')+
      note(L('Тариф ввода / ответа в % базы. Объёмы в млн. Нажми месяц для разбора.','Input / output rates as % of list. Volumes in millions. Select a month to inspect.'))+
      prior.slice().reverse().map(r=>{
        const a=r.segments[seg];
        return action('report:'+r.month,`<b>${date(r)} · ${r.d.input}/${r.d.output}% · ${pc(shares(a)[0])} · ${money(a.cm)}</b>
          <small>${L('Рынок / спрос / принято / отказы','Market / orders / served / lost')}<br>${[a.book.pool,a.tasks,a.filled,a.tasks-a.filled].map(v=>n(v)).join(' / ')}</small>
          <small>Flux ${pc(shares(a)[1])} · Meridian ${pc(shares(a)[2])} · ${L('успех','solved')} ${qty(a.success)}</small><small>${r.month?decisions(r):'—'}</small>`,'record');
      }).join(''));
  }
  const cm=(r,k)=>k==='api'?r.cm-Object.values(r.products).reduce((a,p)=>a+p.cm,0):r.products[k]?.cm||0;
  // A signed bridge, not a causal claim about month-on-month movement.
  function bridge(r,old,shadow){
    if(!shadow)return '';
    const taxCost=a=>a.cm-a.profit;
    const gained=r.cm-shadow.cm;
    const costs=taxCost(r)-taxCost(shadow);
    const jobs=r.tasks-shadow.tasks,lost=(r.tasks-r.filled)-(shadow.tasks-shadow.filled);
    const deltaJobs=v=>(v>=.05?'+':'')+qty(v);
    const cash=r.cfo-r.capex+r.loan;
    const changes=changedOrders({...s,policy:old.d},r.d);
    const shifts=r.schedule.filter(p=>p.ordered<r.month&&p.start>r.month&&old.schedule.some(o=>o.ordered===p.ordered&&o.start!==p.start));
    const launches=r.schedule.filter(p=>p.start===r.month).map(p=>names()[fields.indexOf(p.name)]);
    const installed=r.owned-old.owned;
    const impact=changes.length?line(L('Эффект правок на прибыль','Edit effect on profit'),delta(r.profit-shadow.profit),'accent')+
      note(L('Против повтора M','Versus replay of M')+r.month+L(' без правок. Спрос ',' without edits. Orders ')+deltaJobs(jobs)+
      L(', отказы ', ', rejects ')+deltaJobs(lost)+L('. Вклад ','. Contribution ')+delta(gained)+
      L(', остальные расходы с налогом ',', remaining costs incl. tax ')+delta(costs)+'.'):'';
    const movement=old.month?line(L('Прибыль к M','Profit vs M')+old.month,delta(r.profit-old.profit))+
      note(L('Вклад ','Contribution ')+delta(r.cm-old.cm)+L(' · постоянные ',' · fixed ')+delta(r.cm-r.ebitda-r.research-(old.cm-old.ebitda-old.research))+
      L(' · проекты ',' · research ')+delta(r.research-old.research)+L(' · износ, процент, налог ',' · depreciation, interest, tax ')+delta(r.ebitda-r.profit-old.ebitda+old.profit)):'';
    return '<div class="bridge">'+impact+movement+
      line(L('Изменение денег','Cash movement'),delta(cash))+
      note(L('Прибыль ','Profit ')+money(r.profit)+L(' · амортизация ',' · depreciation ')+money(r.dep)+L(' · рост дебиторки ',' · receivables growth ')+delta(r.deltaAR)+
        (r.capex?L(' · покупки ',' · purchases ')+money(r.capex):'')+(r.loan?L(' · кредит ',' · loan ')+delta(r.loan):''))+
      (launches.length?tag(L('Запуск · ','Live · ')+launches.join(', ')):'')+
      (installed?tag('+'+installed+' GPU'):'')+
      shifts.map(p=>tag(names()[fields.indexOf(p.name)]+' → M'+p.start)).join('')+'</div>';
  }
  function compareRuns(r,b){
    return '<details><summary>'+L('Другая партия → текущая','Other run → this one')+' · M'+r.month+'</summary>'+
      line(L('Прибыль','Profit'),money(b.profit)+' → '+money(r.profit))+
      line(L('Отказы','Rejected'),qty(b.tasks-b.filled)+' → '+qty(r.tasks-r.filled))+
      note(L('Вклад по направлениям с учётом всей истории обеих партий.','Contribution including the full history of each run.'))+
      order.map(i=>line(label(i),money(b.segments[i].cm)+' → '+money(r.segments[i].cm))).join('')+'</details>';
  }
  const previousPlans=new WeakMap();
  function withoutEdits(r){
    if(!r.month||s.history[r.month-1]!==r)return null;
    if(!previousPlans.has(r)){
      const before=replayAtlas(s.seed,s.history.slice(0,r.month-1).map(a=>a.d));
      previousPlans.set(r,step(before).report);
    }
    return previousPlans.get(r);
  }
  function breakdown(r){
    const old=prior[r.month-1];
    const compare=(k,format=qty)=>line(k[0],(old?format(k[1](old))+' → ':'')+format(k[1](r)));
    const shadow=withoutEdits(r);
    return group(heading(date(r)+' · '+(r.month?decisions(r):L('Пробный запуск','Pilot run')))+
      bridge(r,old,shadow)+board16.impact(r)+
      (original?.history[r.month-1]?compareRuns(r,original.history[r.month-1]):'')+
      (r.month?board16.retry(r):'')+
      (old?note(date(old)+' → '+date(r)+' · '+L('сравнение периодов','period comparison')):'')+
      compare([L('Ввод / ответ','Input / output'),t=>t.d.input+' / '+t.d.output+'%'],v=>v)+
      compare([L('Рынок','Market'),t=>t.segments.reduce((a,j)=>a+j.book.pool,0)])+
      compare([L('Входящий спрос','Incoming demand'),t=>t.tasks])+
      compare([L('Выполнено','Served'),t=>t.filled])+
      compare([L('Отказы по мощности','Capacity rejects'),t=>t.tasks-t.filled])+
      compare([L('Успехи','Successes'),t=>t.success])+
      compare([L('Перенесено на ночь','Shifted to night'),t=>t.moved])+
      compare([L('Новые ночью','New night work'),t=>t.added])+
      compare([L('Перенос пакетов','Batch deferred'),t=>t.batchShift])+
      compare([L('Облако с готовностью','Cloud incl. standby'),t=>t.cloudCost+t.standby],money)+
      compare([L('Компенсации','Credits'),t=>t.credits],money)+
      compare([L('Вклад','Contribution'),t=>t.cm],money)+
      (r.month>1?compare([L('Прибыль','Profit'),t=>t.profit],money):'')+
      (s.done?'':links('plant','prices','models'))+links('history'))+
      board16.demand(r,seg)+group(heading(L('Источники маржи','Contribution mix'))+
      ['api','scale','reason','chain'].map(k=>line(productName(k),money(cm(r,k))+(old?' · Δ '+delta(cm(r,k)-cm(old,k)):''))).join('')+
      line(L('Всего','Total'),money(r.cm)+(old?' · Δ '+delta(r.cm-old.cm):''))+
      compare([L('Замещено наших вызовов','Our displaced calls'),t=>t.segments.reduce((a,j)=>a+j.book.migrated,0)])+
      compare([L('Отказы вне цепочек','Non-chain rejects'),t=>ratio(t.tasks-t.filled-(t.products.chain?.tasks||0)+(t.products.chain?.served||0),t.tasks-(t.products.chain?.tasks||0))],pc)+
      note(L('Новые продукты всех поставщиков замещают часть API. Рынок, конкуренты и нагрузка меняются вместе. Разница месяцев не доказывает причину.','New products from every provider replace some API work. Market, competitors and load change together. Month-to-month changes do not prove causation.')))+
      (shadow?group(heading(L('Повтор без правок','Replay without edits')+' · M'+r.month)+
        note(L('Тот же закрытый рынок, прежние настройки, без новых заказов. Справа факт.','Same closed market, previous settings and no new orders. Actual on right.'))+
        [[L('Спрос','Demand'),a=>a.tasks,qty],[L('Отказы','Rejected'),a=>a.tasks-a.filled,qty],[L('Вклад','Contribution'),a=>a.cm,money],[L('Расходы после вклада','Costs after contribution'),a=>a.cm-a.profit,money],[L('Прибыль','Profit'),a=>a.profit,money]].map(([k,f,v])=>line(k,v(f(shadow))+' → '+v(f(r)))).join('')+
        line(L('Эффект правок','Edit effect'),delta(r.profit-shadow.profit),'accent')+
        note(L('Только этот месяц. Эффект инвестиций может проявиться позже.','This month only. Investments may take longer.'))):'')+financials(r);
  }
  function companyStory(){
    const total=k=>s.history.reduce((a,r)=>a+cm(r,k),0);
    const keys=['api','scale','reason','chain'];
    const biggest=Math.max(...keys.map(k=>Math.abs(total(k))),1);
    const prev=s.history[s.month-2];
    return '<div class="story">'+heading(L('Вклад за партию','Lifetime contribution'))+
      keys.map(k=>'<div><span>'+productName(k)+'</span><span class="meter"><i class="'+(total(k)<0?'loss16':'')+'" style="width:'+100*Math.abs(total(k))/biggest+'%"></i></span><b>'+money(total(k))+'</b></div>').join('')+
      heading(L('Прибыль и стоимость','Profit and value'))+
      line(L('Чистая прибыль','Net profit'),spark(s.history.map(t=>t.profit))+' '+money(last.profit))+
      line(L('Стоимость капитала','Equity'),spark(s.history.map(t=>t.equityValue))+' '+money(last.equityValue))+
      (prev?line(L('За последний месяц','Last month change'),delta(last.equityValue-prev.equityValue)):'')+'</div>';
  }
  function result(){
    return `<section class="end"><div>${fleetScene(last.owned,last.rented)}<div class="eyebrow">${s.cash<0?L('Срочная продажа','Forced sale'):L('Продажа компании','Company sold')} · M${s.month}</div><h1>${exact(last.equityValue)}</h1>
      ${line(L('К старту','Since founding'),delta(last.equityValue-SEED_CAPITAL))}
      ${original?.history[s.month-1]?line(L('К прошлой партии','vs previous run'),delta(last.equityValue-original.history[s.month-1].equityValue)):''}
      ${line(L('Парк / поколение модели','Fleet / model'),last.owned+last.rented+' GPU · V'+(last.generation+1))}
      ${line(L('Решено за партию','Solved over run'),qty(s.history.reduce((a,r)=>a+r.success,0)))}
      ${companyStory()}
      ${board16.sale()}
      ${board16.pivots()}
      ${action('branch:1',L('С того же старта','Same start'))}
      ${original?action('swap',L('Открыть другую партию','Switch runs')):''}</div></section>`;
  }
  function editList(){
    return group(edits.map(k=>line(keyName(k),fmt(k,decisionsFor(s)[k])+' → '+fmt(k,plan[k])+' '+action('undo:'+k,'↶','minor','aria-label="'+L('Отменить ','Undo ')+keyName(k)+'"'))).join('')+
      (edits.length?action('reset',L('Снять все правки','Discard edits')):note(L('Настройки сохранены.','Settings unchanged.')))+
      line(L('Заказы','Orders'),money(x.order))+line(L('В месяц','Per month'),money(x.recurring))+queue()+deadlines());
  }
  function menu(){
    return group(heading('INFERENCE '+ATLAS_VERSION+' · '+s.seed)+
      note(L('Сохранение на этом устройстве после каждого изменения. Файл переносит игру вместе с черновиком.','Autosaved on this device after each edit. A file transfers your game and draft.'))+
      (original?action('swap',L('Открыть другую партию · M','Switch runs · M')+original.month):'')+
      action('save',L('Скачать партию','Download game'))+action('load',L('Открыть файл','Load file'))+action('fresh',L('Новый рынок','New market'))+
      heading(L('Как играть','How to play'))+note(L('Выбери направление слева или открой раздел компании. Сочетай решения. Они действуют при закрытии месяца. Изменения тарифа и модели остаются, новые покупки и проекты разовые.','Pick a market or a company panel. Mix decisions freely. They apply at close. Prices and models persist, purchases and projects are one-off.'))+
      note(L('Задача может потребовать нескольких запросов. Принято — хватило GPU, успех — получен правильный результат. Вклад равен выручке за вычетом облачных часов, энергии под нагрузкой, сети, проверок и сборов.','Jobs may take multiple calls. Served means sufficient capacity, solved means correct. Contribution deducts cloud hours, load power, network, checks and fees from revenue.'))+
      (s.done?'':`<div class="links">
        <button class="link" data-jump="capacity">${titles().plant} →</button>
        <button class="link" data-jump="pricing">${titles().prices} →</button>
        <button class="link" data-jump="tests">${titles().models} →</button>
      </div>`)+archive()+author()+
      note(L('Старые партии открывай в HTML 15.0.0. В этой версии нет сетевых сервисов.','Open older saves with the 15.0.0 HTML. No online services in this edition.')));
  }
  function panel(){
    const sections={evolution:board16.evolution,rivals:board16.rivals,profile:board16.bench,home:summary,route:()=>singleRoute(seg),plant,prices,models,lab,products,finance,segment,history,menu,edits:editList,review:()=>breakdown(prior[period])};
    return `<aside class="${page==='home'?'':'detail'}"><nav>${action('home',page==='home'?titles().home:'← '+L('Обзор','Overview'),'minor')}
      ${s.month?action('report:'+s.month,L('Итоги','Results'),'minor'):''}${action('history',titles().history,'minor')}${!s.done?action('edits',L('Правки','Edits')+' '+edits.length,'minor'):''}</nav>
      <div class="inspector">${page==='home'?'':'<h2>'+titles()[page]+'</h2>'}${s.done&&page==='home'?breakdown(last):sections[page]()}</div>
      ${s.done?'':action('edits',L('Заказы','Orders')+' '+money(x.order)+' · '+L('В месяц','Monthly')+' '+money(x.recurring)+' ›','bill')}</aside>`;
  }
  function receipt(){
    if(!s.month)return '';
    const r=last,b=prior[s.month-1];
    const same=withoutEdits(r);
    const move=changedOrders({...s,policy:b.d},r.d).length;
    return action('report:'+r.month,`<strong>M${r.month} · ${L('Прибыль','Profit')} ${money(r.profit)}
      ${b.month?' · '+L('к M','vs M')+b.month+' '+delta(r.profit-b.profit):''}</strong>
      <span>${L('Отказы','Rejects')} ${pc(1-b.filled/b.tasks)} → ${pc(1-r.filled/r.tasks)}</span>
      <b>${L('Разбор','Review')} ↗</b>
      ${move?'<span class="effect">'+L('Тот же M','Same M')+r.month+L(' без правок · прибыль ',' without edits · profit ')+money(same.profit)+
        ' · <b>'+L('Эффект правок ','Edit effect ')+delta(r.profit-same.profit)+'</b></span>':''}
      ${original?.history[s.month-1]?'<span>'+L('Стоимость к прошлой партии ','Value vs prior run ')+delta(r.equityValue-original.history[s.month-1].equityValue)+'</span>':''}`,'receipt');
  }
  function render(keep=false){
    document.documentElement.lang=en?'en':'ru';
    const offset=keep?root.querySelector('.inspector')?.scrollTop:0;
    const focus=keep?document.activeElement?.dataset?.go:null;
    if(!s.done){x=planningDesk(s,plan);edits=changedOrders(s,x.d)}
    board16=companyUI({s,plan,last,prior,x,seg,L,n,pc,qty,money,delta,label,productName,action,heading,
      line,note,group,order,gate,status,shares,date,spark,keyName,fmt,routes,link,view});
    root.innerHTML=(problem?'<div class="warning">'+L('Проверь сохранение. Скачай файл партии.','Check local save. Download a copy.')+'</div>':'')+
      (!entered?intro():top()+`<div class="board ${page==='home'?'':'inspecting'}"><div class="world">${s.done?result():receipt()+board16.impact(last)}${map()}${s.done?'':news()}</div>${panel()}</div>`)+
      '<input type="file" id="import16" accept=".json" hidden>';
    if(offset)root.querySelector('.inspector').scrollTop=offset;
    if(focus)root.querySelector('[data-go="'+focus+'"]')?.focus({preventScroll:true});
    mountHarbor();
  }
  function fresh(id){
    s=newAtlas(id);previous=null;plan=decisionsFor(s);page='home';entered=true;refresh();
  }
  const confirmReset=()=>confirm(L('Заменить текущую партию? Для сохранения копии сначала скачай файл.','Replace the current game? Download a copy first to keep it.'));
  root.addEventListener('change',async e=>{
    if(e.target.id!=='import16'||!e.target.files[0])return;
    try{
      const file=e.target.files[0];
      if(file.size>500000)throw Error();
      const found=restoreAtlas(await file.text());
      if((entered||resume)&&!confirmReset())return;
      ({s,plan,previous}=found);entered=true;page='home';refresh();persist();render();
    }catch{alert(L('Не удалось прочитать партию 16.0.','Could not read a 16.0 save.'))}
  });
  let returnY=0,busy=false;
  root.addEventListener('click',e=>{
    const button=e.target.closest('button[data-go],button[data-jump]');
    if(!button)return;
    const [cmd,arg,v,sample]=(button.dataset.go||JUMP_PANELS[button.dataset.jump]).split(':');
    let keep=false;
    const from=page;
    if(cmd==='lang'){
      en=!en;
      if(params.has('lang') && location.protocol!=='file:'){
        const url=new URL(location.href);
        url.searchParams.set('lang',getLang());
        window.history.replaceState(null,'',url);
      }
      try{localStorage.setItem(key+'-lang',en?'en':'ru')}catch{}
      keep=true;
    }else if(cmd==='start')entered=true;
    else if(cmd==='fresh'){
      if(!confirmReset())return;
      fresh('market-'+Date.now().toString(36));
    }else if(cmd==='load')return root.querySelector('#import16').click();
    else if(cmd==='save'){
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([saveAtlas(s,plan,previous)],{type:'application/json'}));
      a.download='INFERENCE-16-M'+s.month+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);return;
    }else if(cmd==='close'){
      if(busy||s.done)return;
      busy=true;setTimeout(()=>busy=false,450);
      s=step(s,plan).state;plan=decisionsFor(s);page='home';slot=-1;refresh();
    }else if(cmd==='swap'&&original){
      const backup={moves:s.history.map(r=>r.d),plan,anchor:!previous.anchor};
      s=original;plan=decisionsFor(s,previous.plan);previous=backup;page='home';refresh();
    }else if(cmd==='branch'){
      if(!previous?.anchor)previous={moves:s.history.map(r=>r.d),plan,anchor:true};
      s=replayAtlas(s.seed,s.history.slice(0,+arg-1).map(r=>r.d));
      plan=decisionsFor(s);page='home';refresh();
    }else if(cmd==='view'){view.map=arg;keep=true}
    else if(cmd==='cohort'){view.cohort=arg;keep=true}
    else if(cmd==='profile'){
      view.profile=+arg;view.sample=sample;seg=+v;view.effort=prior[+arg].d.effort;view.upgrade=false;page='profile';
    }else if(cmd==='think'){view.effort=+arg;keep=true}
    else if(cmd==='upgrade'){view.upgrade=!view.upgrade;keep=true}
    else if(cmd==='set'||cmd==='undo'){
      if(arg==='agent')view.cohort=null;
      plan=decisionsFor(s,{...plan,[arg]:cmd==='set'?+v:decisionsFor(s)[arg]});keep=true;
    }else if(cmd==='reset')plan=decisionsFor(s);
    else if(cmd==='seg'||cmd==='bench'||cmd==='hist'||cmd==='route'){
      view.cohort=null;seg=+arg;kind=0;page=cmd==='seg'?'segment':cmd==='bench'?'models':cmd==='route'?'route':'history';
    }else if(cmd==='kind'){kind=+arg;keep=true}
    else if(cmd==='slot'){slot=+arg;page='plant'}
    else if(cmd==='report'){view.cohort=null;period=+arg;page='review'}
    else page=cmd;
    if(!keep&&from==='home')returnY=scrollY;
    persist();render(keep);
    if(!keep)scrollTo(0,page==='home'&&from!=='home'&&cmd==='home'?returnY:0);
  });
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&page!=='home')root.querySelector('nav [data-go="home"]')?.click();
  });
  function showWelcome(){
    entered=false;
    render();
  }
  refresh();
  watchTables();
  const saved=resume;
  if (!saved) showWelcome();
  else render();
}
