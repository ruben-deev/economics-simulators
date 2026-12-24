import { ratio,totalOf,routeFor,SEGMENTS,PROJECTS } from '../model/config.js';
import { workMix, workOf, workTypes, cohort, profileTest, unprotected, turningPoints } from '../model/company.js';
import { vignette } from './scenes.js';

export function companyUI(env){
  const {s,plan,last,prior,x,seg,L,n,pc,qty,money,delta,label,productName,action,heading,
    line,note,group,order,gate,status,shares,date,spark,keyName,fmt,routes,link,view}=env;
  const colors=['#107e74','#50b8cf','#8271c2','#e98832'];
  const shield='<svg width="20" height="22" viewBox="0 0 20 22" aria-hidden="true"><path d="M10 2L18 5V11Q17 16 10 20Q3 16 2 11V5Z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M6 10l3 3 5-6" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
  const protectedId=s.done?last.d.protect:plan.protect;
  const active=i=>plan[SEGMENTS[i].id]!==0;
  const guard=(i,full=false)=>{
    if(!active(i)||s.done)return '';
    const on=protectedId===i+1;
    const caption=on?L('Снять защиту','Remove protection'):L('Защитить при перегрузке','Protect in overload');
    const title=caption+' · '+label(i);
    return action('set:protect:'+(on?0:i+1),shield+(full?caption:''),'guard '+(on?'on':''),
      `aria-pressed="${on}" aria-label="${title}" title="${title}"`);
  };
  const rule=()=>L('Сначала договоры и резерв. После переноса пакетов щит забирает половину недостающих часов у срочных заказов без договора, но не больше половины их времени. Один щит до снятия, переноса или закрытия.','Contracts and holds first. After batch deferral, the shield takes half the time that could be shifted from ordinary live orders, only in a shortage. One shield until moved, removed or closed.');
  const policy=i=>!s.done&&active(i)?group(guard(i,true)+
    (protectedId&&protectedId!==i+1?note(L('Заменит защиту · ','Replaces shield · ')+label(protectedId-1)):'')+note(rule())):'';
  const mark=i=>protectedId===i+1?'<span class="protected">'+shield+'</span>':'';
  const hint=()=>s.done?'':`<div class="shieldkey">${shield}
    <span>${protectedId?L('Защита при перегрузке · ','Overload shield · ')+label(protectedId-1):
      L('Щитом можно защитить одно направление при перегрузке','Shield one market during overload')}</span>
    ${action('view:company',L('Часы и вклад →','Compute & margin →'),'trend')}</div>`;
  const tabs=()=>`<div class="views">${action('view:market',L('Рынок','Market'),view.map==='market'?'selected':'')}
    ${action('view:company',L('Моя компания','My company'),view.map==='company'?'selected':'')}
    <span>${date(last)}</span>${action('rivals','Flux · Meridian ↗','rivals')}</div>`;
  const sums=(arr,k)=>totalOf(arr,t=>t[k]);
  const absolute=arr=>arr.some(a=>a.cm<0)||sums(arr,'cm')<1;
  function stack(arr,k,compact=false){
    const gross=totalOf(arr,t=>Math.abs(t[k]));
    return '<span class="stack">'+arr.map((a,j)=>{
      const v=a[k],w=ratio(Math.abs(v),gross);
      const str=k==='cm'&&absolute(arr)?money(v):pc(w,0);
      return `<i title="${productName(a.kind)} · ${str}" style="width:${100*w}%;background-color:${colors[j]}" class="${v<0?'loss16':''}">${!compact&&w>.17?str:''}</i>`;
    }).join('')+'</span>';
  }
  function mix(r){
    const arr=workMix(r);
    return `<div class="mix16"><div><b>G1·h</b>${stack(arr,'work')}<strong>${n(sums(arr,'work'),0)}</strong></div>
      <div><b>${L('Вклад','Margin')}</b>${stack(arr,'cm')}<strong>${money(r.cm)}</strong></div>
      <div class="legend">${workTypes.map((k,j)=>`<span><i style="background:${colors[j]}"></i>${productName(k)}</span>`).join('')}
      ${s.month>1?action('evolution',L('С M1 ↗','Since M1 ↗'),'trend'):''}</div>
      ${absolute(arr)?note(L('Длина по модулю суммы, штриховка — убыток.','Lengths show absolute amounts. Hatching marks losses.')):''}</div>`;
  }
  function companyMap(){
    const a=last.segments,old=prior[s.month-1],w=totalOf(a,workOf),abs=absolute(a),base=totalOf(a,t=>Math.abs(t.cm));
    return '<section class="map">'+tabs()+mix(last)+order.map(i=>{
      const t=a[i],p=old?.segments[i],load=ratio(workOf(t),w),share=ratio(t.cm,base);
      const bar=(v,css,title)=>`<span class="pair"><span><i class="${css}" style="width:${100*Math.abs(v)}%"></i></span><b>${title}</b></span>`;
      const body=`<span class="topic">${vignette(i)}<strong>${label(i)}</strong></span>`+
        (t.tasks||t.cm||p?.cm?`<span>${bar(load,'cycles',pc(load))}${bar(share,t.cm<0?'loss16':'earned',abs?money(t.cm):pc(share))}</span>
          <span class="amount"><b>${money(t.cm)}</b><small>${p?'Δ '+delta(t.cm-p.cm):n(workOf(t),0)+' G1·h'}</small></span>`:
          `<span class="quiet">${s.done?L('Нет заказов','No orders'):status(i)?L('Доступно','Available'):gate(i)}</span>`);
      return `<div class="business">${action('seg:'+i,body,'marketrow firm '+(t.tasks?'active':''))}${s.done?mark(i):guard(i)}</div>`;
    }).join('')+`<div class="mapfoot">${L('Сверху — работа парка и облака в часах G1. Снизу — вклад до постоянных расходов. Δ к предыдущему замеру.','Top · fleet and cloud in G1 hours. Bottom · contribution before fixed costs. Δ vs previous sample.')}
      ${abs?L(' Суммы по модулю, штриховка — минус.',' Absolute amounts, hatched losses.'):''}
      ${s.done?'':'<details><summary>'+L('Как работает щит','How the shield works')+'</summary>'+rule()+'</details>'}</div></section>`;
  }
  function contributions(r){
    return '<details class="sources"><summary>'+L('Из каких работ складывается вклад','Contribution by work type')+' · '+date(r)+'</summary>'+
      note(L('Базовый API включает обычные вызовы во всех направлениях и договоры. Цепочка учитывается целиком.','Base API includes standard calls in every market and contracts. A chain counts once.'))+
      order.map(i=>{
        const a=r.segments[i];
        if(!a.tasks)return '';
        return line(label(i),money(a.cm))+'<small>'+workTypes.map(k=>{
          const part=a.book.profile.filter(x=>x.kind===k);
          return part.length?productName(k)+' '+money(sums(part,'cm')):'';
        }).filter(Boolean).join(' · ')+'</small>';
      }).join('')+'</details>';
  }
  function evolution(){
    return group(heading(L('Вычисления и вклад','Compute and contribution'))+mix(last)+contributions(last)+
      note(L('Каждый месяц — часы G1 сверху, вклад снизу. Штриховка отмечает отрицательные суммы. Нажми месяц для разбора.','G1 hours above contribution each month. Hatching marks losses. Select a month to inspect.'))+
      s.history.map(r=>action('report:'+r.month,'M'+r.month+'<span>'+stack(workMix(r),'work',true)+stack(workMix(r),'cm',true)+'</span>'+money(r.cm),'timeline')).join(''));
  }
  function impact(r){
    const b=unprotected(s,r);
    if(!b)return '';
    const i=r.d.protect-1;
    const events=order.map(j=>{
      const t=r.segments[j],o=b.segments[j];
      return {j,h:workOf(t)-workOf(o),q:t.filled-o.filled,cm:t.cm-o.cm};
    }).filter(e=>Math.abs(e.h)+Math.abs(e.cm)>1e-6);
    const signed=(v,d=1)=>(v>0?'+':'')+n(v,d);
    return `<div class="impact"><b>${shield} M${r.month} · ${label(i)} · ${events.length?L('прибыль ','profit ')+delta(r.profit-b.profit):L('без перераспределения · $0','no shift · $0')}</b>
      ${events.map(e=>`<span>${label(e.j)} <strong>${signed(e.q,Math.abs(e.q)<.1?3:1)}${L(' млн','M')}</strong> · ${signed(e.h,0)} G1·h · ${delta(e.cm)}</span>`).join('')}
      ${events.length?'<small>'+L('Против того же месяца без щита. Принято · часы · вклад. Прошлая история та же.','Same month without shield. Served · hours · contribution. Prior history unchanged.')+'</small>':''}</div>`;
  }
  const pp=v=>(v>0?'+':'')+n(v*100)+L(' п.п.',' pp');
  function rivals(){
    return [0,1].map(j=>{
      const name=['Flux','Meridian'][j],k=j+1,series=s.history.length?s.history:prior;
      const quotes=series.map(r=>r.quotes[j]);
      if(!s.done)quotes.push(s.rivals[j].price);
      return group(heading(name+' · '+date(last))+
        line(L('К базовой цене','vs base'),spark(quotes)+' '+pc(quotes[quotes.length-2]??quotes[0])+' → '+pc(quotes[quotes.length-1]))+
        note(L('Цена последнего и текущего предложения. Доли по входящим. Раскрой направление для заказов по продуктам, млн.','Previous and latest offer. Incoming shares. Expand for product orders in millions.'))+
        order.map(i=>{
          const t=last.segments[i],a=shares(t),old=prior[s.month-1]?.segments[i],q=a[k],lead=q>=Math.max(...a.slice(0,3));
          const sub=t.book.products;
          const pair=(v,z)=>(old?n(z||0)+' → ':'')+n(v);
          const base=a=>a.book.rivals[j]-totalOf(a.book.products,p=>p.rivals[j]);
          return `<details><summary>${label(i)} · ${pc(q)} ${old?pp(q-shares(old)[k]):''} ${lead?L('· первый из трёх','· leads the three'):''}</summary>
            ${line(productName('api'),pair(base(t),old&&base(old)))}
            ${sub.map(p=>line(productName(p.kind)+(p.steps>1?' ×'+p.steps:''),pair(p.rivals[j],old?.book.products.find(v=>v.kind===p.kind&&v.steps===p.steps)?.rivals[j]))).join('')}
            ${link('seg:'+i,label(i)+' →')}</details>`;
        }).join('')+
        '<details><summary>'+L('История предложений','Offer history')+'</summary>'+series.map(r=>line(date(r),pc(r.quotes[j]))).join('')+'</details>');
    }).join('');
  }
  const cohortName=k=>k==='all'?L('Все','All'):k.startsWith('x')?'×'+k.slice(1):productName(k);
  function demand(r,i){
    const t=r.segments[i],b=t.book;
    const ids=['all','api',...b.products.map(p=>p.kind==='chain'?'x'+p.steps:p.kind)];
    const length=r===last&&!s.done?plan.agent:r.d.agent;
    const chosen=view.cohort||(i===3&&length>1?'x'+length:'all');
    const k=ids.includes(chosen)?chosen:'all';
    const series=prior.slice(0,r.month+1);
    const rows=series.map(a=>cohort(a,i,k));
    const trail=(title,values,f)=>line(title,spark(values.map(v=>v??0))+' '+
      values.slice(-2).map(v=>v==null?'—':f(v)).join(' → '));
    const path=(title,fn,f=qty)=>trail(title,rows.map(fn),f);
    return group(heading(L('От рынка к вкладу','Market to contribution'))+
      note((r.month?date(prior[r.month-1])+' → ':'')+date(r)+' · '+label(i))+
      trail(L('Весь рынок','Full market'),series.map(r=>r.segments[i].book.pool),qty)+
      ids.map(id=>action('cohort:'+id,cohortName(id),k===id?'chosen':'')).join('')+
      (k==='all'?'':path(L('Сегмент','Segment'),a=>a.pool))+
      path(L('Наша доля','Our share'),a=>a.pool?a.share:null,v=>pc(v))+
      path(L('Входящие','Incoming'),a=>a.won)+path(L('Отказы','Rejected'),a=>a.won-a.filled)+
      path(L('Принято','Served'),a=>a.filled)+
      path(L('Вклад / 1000 принятых','Margin / 1,000 served'),a=>a.filled?a.unit:null,v=>'$'+n(v,2))+
      path(L('Вклад','Contribution'),a=>a.cm,v=>money(v))+
      (k==='all'||k==='api'?trail(L('В т. ч. из базы API','Of which retained API'),series.map(r=>r.segments[i].book.repeat),qty):'')+
      '<details><summary>'+L('История сегмента и база','Segment history and retention')+'</summary>'+
      note(L('Рынок сегмента · наша доля · принято. Под ними — часть обычных заказов направления, которую дала прежняя база. Это объём, а не число людей.','Segment size · our share · served. Below, ordinary orders in the full market attributable to the installed base. Volume, not people.'))+
      rows.map((a,j)=>line(date(series[j]),qty(a.pool)+' · '+(a.pool?pc(a.share):'—')+' · '+qty(a.filled)+'<small>'+L('Из базы ','Retained ')+qty(series[j].segments[i].book.repeat)+'</small>')).reverse().join('')+
      note(L('Отказы, ошибки и задержки меняют выбор клиентов в следующих месяцах. При закрытии поток прерывается, история качества постепенно забывается. Два замера не изолируют причину.','Rejections, errors and delays affect later demand. Closing stops recurring traffic and quality history fades. Two samples do not isolate a cause.'))+'</details>'+
      (r.month&&rows[rows.length-1].filled?link('profile:'+r.month+':'+i+':'+k,L('Сравнить на этом профиле','Compare on this profile')):''));
  }
  function bench(){
    const r=prior[view.profile],i=seg,d=s.done?last:x;
    const g=d.generation+Number(view.upgrade),sample=cohort(r,i,view.sample);
    const row=(caption,route,effort,tech,generation)=>{
      const u=profileTest(r,i,route,effort,tech,generation,view.sample);
      return `<tr><th>${caption}<small>${n(u.work*u.quality*sample.filled,0)} G1·h</small></th><td>${pc(u.quality)}</td><td>${n(u.work,1)}</td><td>${n(u.time,0)}</td><td>$${n(u.cost,2)}</td><td>$${n(u.bill,2)}</td></tr>`;
    };
    return group(heading(label(i)+' · '+cohortName(view.sample)+' · M'+r.month+' · '+qty(sample.filled))+
      note(L('Те же принятые заказы, контекст, скидки, доля проверок и тарифы. Договоры остаются на Pro.','Same served mix, context, discounts, verification share and rates. Contracts stay on Pro.'))+
      note(L('Под маршрутом — часы на весь прежний объём. В столбце G1·h — на миллион успехов.','Under each route · hours for the original volume. G1·h column · per million successes.'))+
      line(L('Ввод / ответ · оплата','Input / output · billing'),r.d.input+' / '+r.d.output+'% · '+fmt('billing',r.d.billing))+
      line(L('Тест · модель','Test model'),'V'+(g+1))+
      (!s.done&&x.generation<x.m.version?action('upgrade',L('Проверить V','Test V')+(x.generation+2),view.upgrade?'chosen':''):'')+
      line(L('Обдумывание в тесте','Test thinking'),view.effort)+
      [0,256,1024,3072].map(v=>action('think:'+v,v,v===view.effort?'chosen':'')).join('')+
      `<div class="scroll"><table class="data"><thead><tr><th>${L('Маршрут','Route')}</th><th>${L('Успех','Solved')}</th><th>G1·h</th><th>${L('мс','ms')}</th><th>${L('Нам','Cost')}</th><th>${L('Счёт','Bill')}</th></tr></thead><tbody>
      ${row('M'+r.month+' V'+(r.generation+1)+' · '+routes()[routeFor(r.d,i).portfolio]+' · '+r.d.effort,routeFor(r.d,i).portfolio,r.d.effort,r.tech,r.generation)}
      ${routes().map((v,j)=>row(v,j,view.effort,d.tech,g)).join('')}</tbody></table></div>`+
      note(L('Первый ряд — техника того месяца, далее текущий стек с выбранной моделью. До первого токена или конца цепочки, без очереди и переноса. Цены на 1000 успехов при $2/ч, с сетью, проверкой и сбором 4%, без фиксированных затрат, минимумов и компенсаций.','First row uses original technology, others the current stack with the selected model. First token or chain completion without queue or deferral. Per 1,000 successes at $2/h including network, checks and 4% fees. Excludes fixed costs, minimums and credits.'))+
      (s.done?'':link('route:'+i,L('Изменить маршрут','Change route'))+link('lab',L('Миграция →','Migration →'))+link('bench:'+i,L('Стенд и обдумывание','Bench and thinking'))));
  }
  function sale(){
    const first=workMix(s.history[0]),end=workMix(last);
    const top=(a,k)=>{const t=a.reduce((p,q)=>p[k]>q[k]?p:q);return t[k]>0?productName(t.kind):'—'};
    const leader=r=>{
      const i=order.reduce((a,b)=>r.segments[a].cm>r.segments[b].cm?a:b);
      return r.segments[i].cm>0?label(i):'—';
    };
    const build=s.history.filter(r=>r.capex+r.research>0);
    const before=build.length?s.history.slice(0,build[build.length-1].month-1).flatMap(workMix):[];
    const funds=workTypes.map(kind=>({kind,cm:sums(before.filter(t=>t.kind===kind),'cm')}));
    const lease=totalOf(s.leases,l=>Math.max(0,l.end-s.month)*l.units*l.rate*720);
    const chain=workMix(last).find(t=>t.kind==='chain');
    return heading(L('Что получает покупатель','What the buyer gets'))+
      note(L('Направления объединяют клиентов, типы работ показывают, за что они платят.','Markets group customers. Work types show what they pay for.'))+
      (chain.work?line(label(3)+' · '+L('в том числе цепочки','incl. chains'),money(last.segments[3].cm)+' · '+money(chain.cm)):'')+
      line(L('Лидер по вкладу · M1 → M','Contribution leader · M1 → M')+s.month,top(first,'cm')+' → '+top(end,'cm'))+
      line(L('Направление · M1 → M','Market · M1 → M')+s.month,leader(s.history[0])+' → '+leader(last))+
      mix(last)+contributions(last)+line(L('Больше всего G1·h','Most G1 hours'),top(end,'work'))+
      (funds.some(a=>a.cm>0)?note(L('До последней инвестиции в парк или разработку (M','Before the last purchase or engineering order (M')+build[build.length-1].month+
        L(') общий бюджет пополняли · ',') contributions to the shared budget · ')+funds.filter(a=>a.cm>0).map(a=>productName(a.kind)+' '+money(a.cm)).join(' · ')):'')+
      '<details><summary>'+L('Активы и обязательства','Assets and commitments')+'</summary>'+
      line(L('Деньги / дебиторка / долг','Cash / receivables / debt'),[s.cash,last.ar,s.debt].map(v=>money(v)).join(' / '))+
      line(L('Свои / ещё в поставке','Owned / pending'),last.owned+' / '+last.pendingUnits+' GPU')+
      line(L('Будущая аренда по договорам','Remaining lease payments'),money(lease))+
      s.leases.filter(l=>l.end>s.month).map(l=>line(l.units+' GPU',L('до M','through M')+l.end)).join('')+
      (last.deal?.end>s.month?line(L('Договор до M','Contract through M')+last.deal.end,qty(last.deal.tasks)):'')+
      s.projects.filter(p=>p.start>s.month).map(p=>line(fmt('project',Object.keys(PROJECTS).indexOf(p.name)+1),'M'+p.start)).join('')+'</details>';
  }
  function pivots(){
    return '<div class="pivots">'+turningPoints(s.history,prior[0].d).map(({r,category,changes})=>{
      const b=prior[r.month-1];
      return '<div>'+heading(L(['Капитал','Технология','Продукт'],['Capital','Technology','Product'])[category]+' · M'+r.month)+
        changes.map(k=>k==='project'?fmt(k,r.d[k]):keyName(k)+' '+fmt(k,r.d[k])).join(' · ')+
        note(date(b)+' · '+L('отказы ','rejected ')+pc(1-b.filled/b.tasks)+' · '+money(b.cm))+
        retry(r)+link('report:'+r.month,L('Разобрать','Review'))+'</div>';
    }).join('')+'</div>';
  }
  const retry=r=>action('branch:'+r.month,L('Переиграть с M','Retry from M')+r.month,'primary');
  return {tabs,hint,guard,companyMap,policy,mark,impact,evolution,rivals,demand,bench,sale,pivots,retry};
}
