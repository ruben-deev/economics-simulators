// The site is an inventory view, not a routing diagram. Every customer
// terminates at the same exchange. Permanent machines share the utilization.
import { ratio, HOURS } from '../model/config.js';

export const brand14='<svg class="mark14" width="35" height="36" viewBox="0 0 36 36" aria-hidden="true"><path d="M1 9L18 0l17 9-17 9Z" fill="#ffb053"/><path d="M1 14l17 9 17-9v5l-17 9-17-9zM1 24l17 9 17-9v5l-17 9-17-9z" fill="#ff7945"/></svg>';
export const circuitColors=['#088d7c','#da5788','#e59311','#6173bd','#318bd2'];
export const circuitOrder=[0,4,2,1,3];

const glyphs14={
  dev:'M8 6l-6 6 6 6M16 6l6 6-6 6M14 4l-4 16',
  bulk:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  live:'M14 2L4 14h7l-1 8 10-13h-7z',
  corp:'M2 21h20M5 21V5l10-3v19M15 10h5v11M9 8h2M9 12h2M9 16h2',
  agent:'M6 4h12v5H6zM2 16h7v5H2zm13 0h7v5h-7zM12 9v4M5 16v-3h14v3',
  burst:'M17 19H6a4.5 4.5 0 1 1 0-9 6.5 6.5 0 0 1 12.7 1A4 4 0 0 1 17 19z',
  fleet:'M3 3h18v7H3z M3 14h18v7H3zM6 6h2M6 17h2M16 6h1M16 17h1',
  rent:'M3 5h18v16H3zM7 3v5 M17 3v5 M3 10h18M7 15h5 M7 18h3',
  project:'M5 5h14v14H5zM9 9h6v6H9zM8 2v3M16 2v3M8 19v3M16 19v3M2 8h3M2 16h3M19 8h3M19 16h3',
  price:'M3 5h18M3 12h18M3 19h18M8 2v6M15 9v6M6 16v6',
  products:'M12 2l10 6v10l-10 5-10-5V8zM2 8l10 5 10-5M12 13v10',
  events:'M3 6h18v15H3zM7 3v6M17 3v6M3 11h18M7 15h3M14 15h3',
  trail:'M3 12a9 9 0 1 1 3 6M2 6v6h6M12 7v5l4 2',
  overview:'M3 19V9h4v10zM10 19V3h4v16zM17 19v-7h4v7z',
  day:'M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
  night:'M19 16A10 10 0 0 1 8 3a9 9 0 1 0 12 13z',
  sun:'M2 16h20M6 20h12M6 16a6 6 0 1 1 12 0M12 3v4M3 7l3 3M21 7l-3 3'
};
export const icon14=k=>'<svg class="glyph14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+glyphs14[k]+'"/></svg>';

// The same physical scene is drawn in the game and on the exported poster.
// Pixel positions never enter the simulation. Traffic terminates at the
// exchange, the dispatch model only knows the aggregate pool.
export function harborData(r,slot=-1,focus=-1){
  const w=r.windows[slot],blocks=w?[w]:r.windows;
  const sum=f=>blocks.reduce((a,b)=>a+f(b),0);
  const busy=sum(x=>x.base)/sum(x=>x.capacity);
  const flows=circuitOrder.map(i=>({
    color:circuitColors[i],dim:focus>=0&&focus!==i,
    wanted:sum(x=>x.asked[i]),lost:sum(x=>x.lost[i]),work:sum(x=>x.mix[i])
  }));
  return {
    slot,busy,flows,load:sum(x=>x.used),demand:sum(x=>x.demand),
    cap:r.d.burst,cloud:sum(x=>x.cloudHours),paid:sum(x=>x.paidHours),
    hours:HOURS*blocks.length,
    banks:r.banks,tech:r.tech,model:r.generation+1,live:r.d.live,
    agents:r.d.agent,reason:r.d.effort,corp:r.d.corp,queue:r.schedule.some(p=>p.start>r.month)
  };
}
export function campusArt(r,slot=-1,end=false,focus=-1){
  const data=encodeURIComponent(JSON.stringify(harborData(r,slot,focus)));
  return `<span class="view141" data-harbor="${data}" data-end="${end}" aria-hidden="true"><canvas></canvas><canvas></canvas></span>`;
}

const harborHits=new WeakMap();
export function siteHit(el,event){
  const field=el.querySelector('[data-harbor]'),zones=harborHits.get(field);
  if(!zones||!event.detail)return 'fleet';
  const b=field.getBoundingClientRect();
  const x=(event.clientX-b.left)*1000/b.width,y=(event.clientY-b.top)*zones.h/b.height;
  return zones.hits.slice().reverse().find(a=>Math.abs(a.x-x)<a.w&&Math.abs(a.y-y)<a.h)?.key||'fleet';
}

// Draw in a fixed ground projection. Camera height follows the available
// space. A local deterministic sequence only places trees and wavelets.
export function paintHarbor(c,d,H=478,mobile=false,portrait=false){
  const installed=d.banks.reduce((a,b)=>a+(b.date?0:b.units),0);
  const W=1000,center=485,cy=H*(.566+Math.min(.032,Math.max(0,installed-96)/3200)),sy=.47;
  const hits=[],traffic=[],lights=[];
  let seed=812;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
  const night=d.slot===0,dusk=d.slot===3;
  const path=pts=>{c.beginPath();for(const [x,y] of pts)c.lineTo(x,y)};
  const fill=(col,pts,edge,sz=1)=>{path(pts);c.closePath();c.fillStyle=col;c.fill();if(edge){c.strokeStyle=edge;c.lineWidth=sz;c.stroke()}};
  const line=(col,sz,...pts)=>{path(pts);c.strokeStyle=col;c.lineWidth=sz;c.stroke()};
  const dash=(col,sz,pattern,...p)=>{c.setLineDash(pattern);line(col,sz,...p);c.setLineDash([])};
  const grad=(x,y,X,Y,...colors)=>{const a=c.createLinearGradient(x,y,X,Y);colors.forEach((v,i)=>a.addColorStop(i/(colors.length-1),v));return a};
  const flat=(col,x,y,w,h)=>{c.fillStyle=col;c.fillRect(x,y,w,h)};
  const dot=(col,x,y,a,b=a)=>{c.fillStyle=col;c.beginPath();c.ellipse(x,y,a,b,0,0,Math.PI*2);c.fill()};
  const glow=(x,y,r,col)=>{
    const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col+'bb');g.addColorStop(1,col+'00');dot(g,x,y,r);
  };
  const arc=(col,x,y,r,sz)=>{c.beginPath();c.ellipse(x,y,r,r*.49,0,0,Math.PI*2);c.lineWidth=sz;c.strokeStyle=col;c.stroke()};
  const P=(u,v,z=0)=>[center+u-v,cy+(u+v)*sy-z];
  const face=(col,...pts)=>fill(col,pts.map(pt=>P(...pt)));
  const rail=(col,sz,...pts)=>line(col,sz,...pts.map(pt=>P(...pt)));
  const land=(col,u,v,w,l,z=0)=>face(col,[u,v,z],[u+w,v,z],[u+w,v+l,z],[u,v+l,z]);
  const box=(u,v,w,l,z,h,top,west,east)=>{
    const y=z+h;
    face(west,[u,v+l,z],[u+w,v+l,z],[u+w,v+l,y],[u,v+l,y]);
    face(east,[u+w,v,z],[u+w,v+l,z],[u+w,v+l,y],[u+w,v,y]);
    land(top,u,v,w,l,y);
  };
  const shadow=(u,v,w,l,h)=>face('#17324952',[u,v+l],[u+w,v+l],[u+w,v],[u+w+h*.43,v-h*.24],[u+w+h*.45,v+l-h*.12],[u+w*.6,v+l+h*.18]);
  const pine=(x,y,h)=>{
    dot('#183e483d',x+h*.15,y,h*.36,h*.105);
    line('#664c39',h*.065,[x,y],[x,y-h*.4]);
    for(let i=0;i<3;i++){
      const y0=y-h*(.18+i*.2),k=h*(.28-i*.046);
      fill(['#145047','#196158','#24755d'][i],[[x-k,y0],[x-.025*h,y0-.51*h],[x+k,y0],[x,y0+.11*h]]);
      fill(['#368259','#46935f','#67aa68'][i],[[x-k,y0],[x-.025*h,y0-.51*h],[x+.024*h,y0+.1*h]]);
      line('#c4d97680',.9,[x-k,y0],[x-.025*h,y0-.5*h]);
    }
  };
  const stone=(x,y,h)=>{
    fill('#638180',[[x-h,y],[x-.6*h,y-.62*h],[x+.35*h,y-.86*h],[x+h,y],[x+.3*h,y+h*.36]]);
    fill('#e0d9b8',[[x-h,y],[x-.6*h,y-.62*h],[x+.35*h,y-.86*h],[x+.1*h,y]]);
  };
  c.save();
  c.lineJoin='round';c.lineCap='round';
  // Fjord. Receding ridges, reflections and a working port on the far bank.
  const horizon=H*.207;
  flat(grad(0,0,0,H,'#a5e3f6','#fff0c8','#f0c886'),0,0,W,H);
  flat(grad(0,0,0,horizon,dusk?'#ffb691':'#75cbe9','#ffefc3'),0,0,W,horizon);
  dot('#fff8d8',256,horizon*.51,21);glow(256,horizon*.51,68,'#ffe9b1');
  for(let i=0;i<3;i++){
    const pts=[[0,horizon+6]];
    for(let j=0;j<=32;j++){
      const x=j*W/32;
      const y=horizon*(.51+i*.20)-random()*21+11*Math.sin(j/2+i*.9)+9*Math.cos(j*.31+i);
      pts.push([x,y]);
    }
    pts.push([W,horizon+5]);
    fill(['#a5c8cb','#739ea6','#477c80'][i],pts);
    for(let j=2;j<pts.length-2;j++){
      const [x,y]=pts[j];
      if(y<pts[j-1][1])fill(i?'#b8d7c64a':'#f8f6ddad',[pts[j-1],[x,y],[x+10,y+11],[x+2,y+7],[x-24,y+31]]);
    }
  }
  flat(grad(0,horizon,0,H,'#9cced1','#338eab','#17a5af','#48c1b1'),0,horizon,W,H);
  for(let i=0;i<7;i++)fill('#eaf3d45c',[[138+i*15,horizon],[373-i*25,horizon],[217+i*16,horizon+68]]);
  for(let i=0;i<520;i++){
    let x=random()*W,y=horizon+random()*(H-horizon);
    line(i%4?'#ddffef57':'#1c638446',random()*1.7+.3,[x,y],[x+random()*20+1,y-.45]);
  }
  for(const [x,y,sz] of [[48,horizon+46,187],[608,horizon+12,119],[965,horizon+25,88]]){
    dot('#cadeac',x,y,sz,sz*.1);
    fill('#478773',[[x-sz,y],[x-sz*.48,y-29],[x,y-38],[x+sz,y],[x,y+sz*.08]]);
    for(let j=0;j<55;j++)pine(x+(random()-.5)*sz*1.73,y-random()*14,8+random()*23);
  }
  for(const [x,y,h] of [[654,horizon-6,64],[702,horizon-2,49],[742,horizon-1,39]]){
    line('#e1f4eb',3,[x,y],[x,y-h]);line('#638f9e',1,[x+2,y],[x+1,y-h]);
    for(let k=0;k<3;k++){
      const t=k*2.094+x;
      line('#fffef3',2,[x,y-h],[x+Math.cos(t)*h*.42,y-h+Math.sin(t)*h*.42]);
    }
  }
  // Mooring walls with a rock shelf and a grass verge.
  const coast=[[-2,cy-116],[140,cy-105],[center-60,cy-163],[center+80,cy-156],[698,cy-93],[838,cy-12],[826,cy+35],[center+84,cy+192],[center-62,cy+195],[171,cy+112],[113,cy+52],[-2,cy+35]];
  for(const [dy,col] of [[31,'#70ded0'],[25,'#d7f0d7'],[20,'#365c6c'],[15,'#648080'],[7,'#a0ae90'],[0,'#83b478']]){
    fill(col,coast.map(([x,y])=>[x,y+dy]));
  }
  for(let i=4;i<10;i++){
    const [x,y]=coast[i],[x1,y1]=coast[i+1];
    for(let j=0;j<35;j++){
      const k=random(),xx=x+(x1-x)*k,yy=y+(y1-y)*k;
      line('#253e5266',1+random()*4,[xx,yy+4],[xx-random()*2,yy+16+random()*6]);
      if(j%4===0)stone(xx,yy+18,3+random()*9);
    }
  }
  for(let i=0;i<360;i++){
    const u=(random()-.5)*362,v=(random()-.5)*340;
    land(i%2?'#acd17280':'#57956570',u,v,random()*24,random()*16);
  }
  for(let i=0;i<68;i++){
    const x=20+random()*270;
    pine(x,cy-80+random()*59-(x/260)*30,21+random()*46);
  }
  const span=(x,y,X,Y,w)=>{
    line('#0847696b',w+9,[x,y+15],[X,Y+15]);
    for(let i=0;i<6;i++){
      const a=i/6,px=x+(X-x)*a,py=y+(Y-y)*a;
      line('#41536a',w*.55,[px,py],[px,py+27]);
    }
    line('#314e5a',w+7,[x,y+6],[X,Y+6]);
    line('#d8e3d6',w+7,[x,y],[X,Y]);line('#53687b',w,[x,y],[X,Y]);
    dash('#fbe7ae',1.8,[7,7],[x,y],[X,Y]);
  };
  const ox=889,oy=cy-71;
  span(735,cy+5,ox,oy,17);
  const hull=(a,b,x,y,z,col)=>fill(col,[[x-a,y+z],[x,y+z-b],[x+a,y+z],[x,y+z+b]]);
  for(const [z,color] of [[16,'#13415d'],[10,'#7f8e98'],[5,'#adbab3'],[0,'#eeebcf']])hull(105,50,ox,oy,z,color);
  hull(95,44,ox,oy,0,'#76889d');
  // Cloud hardware is on a separate platform. Standby and work are distinct.
  for(let j=0;j<Math.min(4,Math.max(1,Math.ceil(d.cap/8)));j++){
    const x=ox+(j%2-Math.floor(j/2))*37,y=oy+18*(j%2+Math.floor(j/2)-1)+9;
    const h=d.cap?27+Math.min(35,d.cap*.48):12;
    fill('#514a7d',[[x-33,y-16],[x,y],[x,y-h],[x-33,y-h-16]]);
    fill('#38345e',[[x+33,y-16],[x,y],[x,y-h],[x+33,y-h-16]]);
    hull(33,16,x,y,-h-16,d.cap?'#d8d1ff':'#bccad2');
    for(let i=0;i<4;i++)line(d.cloud>d.cap*d.hours*i/4?'#c5b5ff':'#696b96',2.4,[x+3,y-h+4+i*4],[x+29,y-h-9+i*4]);
    dot('#575586',x,y-h-16,15,7);arc('#e4e6f8',x,y-h-16,11,1.3);
  }
  hits.push({x:ox,y:oy-21,w:104,h:73,key:'burst'});
  if(d.paid>0){
    line(d.cloud?'#a387f1':'#888997',4,[702,cy+16],[834,oy+28]);
    if(d.cloud)traffic.push({p:[[702,cy+16],[752,cy-9],[800,oy+45],[834,oy+28]],color:'#efeaff',freq:Math.ceil(1+5*d.cloud/(d.cap*d.hours))});
  }
  // Site roads and thermally isolated concrete plots.
  const roads=[P(-174,-132),P(166,-132),P(166,135),P(-174,135),P(-174,-132)];
  line('#c5d5ba',29,...roads);line('#526672',21,...roads);dash('#ecdfb0',1.5,[9,8],...roads);
  for(let u=-156;u<150;u+=19){
    land('#c5c7b4',u,-117,18,233);
  }
  land('#dfe1cf',-153,-116,302,231);
  for(let u=-150;u<148;u+=25)rail('#b4c1b6',.82,[u,-116],[u,115]);
  for(let v=-115;v<116;v+=23)rail('#b4c1b6',.82,[-153,v],[149,v]);
  for(let i=0;i<22;i++)land('#fbcd52',153,-108+i*10,3,6,1);
  // A real service adds a physical landmark at the back of the campus.
  const antenna=(u,v,height)=>{
    const [x,y]=P(u,v,20);
    for(const dir of [-1,1])line('#e6eff0',2,[x+dir*6,y],[x,y-height]);
    for(let j=0;j<6;j++){
      const yy=y-height*j/8;
      line('#50717f',1.6,[x-4,yy],[x+4,yy-6]);
    }
    for(let j=1;j<=3;j++)line('#f8dfb0',3,[x-9,y-height+8*j],[x+9,y-height+8*j]);
    lights.push([x,y-height]);dot('#ef5229',x,y-height,2.4);
  };
  const hub=(u,v,w,l,h,col)=>{
    shadow(u,v,w,l,h);
    box(u,v,w,l,0,h,'#fff6d8','#a7bbbe','#395369');
    for(let z=6;z<h-3;z+=9){
      face('#225064',[u+2,v+l,z],[u+w-2,v+l,z],[u+w-2,v+l,z+5],[u+2,v+l,z+5]);
      for(let j=4;j<w-3;j+=6)rail('#73bcba',1.8,[u+j,v+l,z+1],[u+j,v+l,z+4]);
    }
    box(u-1,v-1,w+2,l+2,h-4,5,'#f8efd9',col,col);
    land('#8a9b9b',u+4,v+4,w-8,l-8,h+1.5);
    box(u+w*.3,v+5,w*.4,l*.45,h+1.6,6,'#e3e3d9','#a2b3b0','#768594');
  };
  hub(-220,-98,33,65,d.live?38:17,'#cf7055');
  if(d.live)antenna(-204,-65,66);
  if(d.corp)hub(-223,-24,36,45,43,'#c44979');
  if(d.agents){
    const u=-77,v=-178;
    hub(u,v,83,34,34,'#6a67c7');
    for(let i=0;i<(d.agents>1?d.agents:1);i++){
      const [x,y]=P(u+i*12+12,v+20,50);
      dot('#3d517f',x,y,7,5);arc('#c9bfff',x,y,7,1.3);
      if(d.agents>1)line('#bdabf7',2,[x-5,y],[x+5,y]);
    }
    if(d.reason)antenna(u+60,v+12,50);
  }
  if(d.tech.cache)for(let k=0;k<3;k++){
    const [x,y]=P(51+k*21,-151);
    flat('#48657a',x-11,y-42,22,42);
    flat('#b6dadd',x-10,y-42,11,42);
    for(const z of [0,-19,-41]){dot(z===-41?'#e4f6e8':'#3b8496',x,y+z,11,5);if(z!==-41)flat('#b6dadd',x-9,y+z-5,10,5)}
    arc('#4f9ea5',x,y-41,7,2);
  }
  for(let k=0;k<10;k++)pine(...P(111+k*7,-159+random()*12),17+random()*15);


  // Electrical substation, cooling mains and fiber run to the intake.
  const spur=mobile?[444,cy+149]:[203,cy+16];
  if(portrait){
    hub(-161,95,34,32,28,'#2094a7');
    dot('#344e5f',...spur,19,10);arc('#80dcca',...spur,13,2.4);
  }
  const feeder=[spur,P(-102,91),P(-102,20),P(-6,20)];
  for(const [w,col] of [[11,'#385260'],[7,'#8ba4a6'],[3,'#ecdfb7']])line(col,w,...feeder);
  for(let n=0;n<3;n++){
    const u=-144+n*13,v=58;
    box(u,v,10,32,1,14,'#819eab','#6d8392','#334f60');
    for(let i=0;i<5;i++)box(u+1,v+2+i*6,7,3,14,4,'#eee8d6','#899da3','#4f6673');
  }
  // A separate bank is occupied only by clients running workflows.
  if(d.agents){
    const steps=d.agents;
    const base=cy+69;
    hull(69,32,115,base,6,'#395471');hull(69,32,115,base,0,'#e6e2d4');
    const station=(x,y,n)=>{
      const h=14+n*3;
      flat('#515687',x-11,y-h,22,h);flat('#958ccc',x-10,y-h,6,h);
      dot('#fff8e9',x,y-h,11,5);arc('#756ac1',x,y-h,7,2);
      for(let j=0;j<n;j++)flat('#c7e9f9',x-4,y-h+7+j*3,11,1.3);
    };
    for(let i=0;i<steps;i++){
      const u=i%3-1,v=Math.floor(i/3)-.5;
      station(115+u*21-v*29,base+u*10+v*14,steps);
    }
    hits.push({x:115,y:base-12,w:57,h:35,key:'seg3'});
  }
  for(let i=0;i<27;i++)pine(142+random()*107,cy+48+random()*40,16+random()*37);
  if(d.tech.draft||d.model>=2){
    hub(97,-184,54,30,22+d.model*5,'#039e95');
    if(d.tech.draft)antenna(132,-171,54);
  }
  if(d.reason&&!d.agents)antenna(-203,-68,97);
  // Keep the footprint of small installations. When the yard fills up,
  // add floors. Never merge inventory across generations or delivery dates.
  const blocks=d.banks.map(b=>({...b,halls:1}));
  for(let i=blocks.length;i<12;i++){
    const block=blocks.filter(b=>b.halls*8<b.units).sort((a,b)=>b.units/b.halls-a.units/a.halls)[0];
    if(!block)break;
    block.halls++;
  }
  const wings=blocks.flatMap(b=>Array.from({length:b.halls},(_,i)=>({...b,
    size:Math.ceil((i+1)*b.units/b.halls)-Math.ceil(i*b.units/b.halls)
  })));
  const count=wings.length,cols=count<=1?1:count<=4?2:count<10?3:4,rows=Math.ceil(count/cols);
  const sx=Math.min(122,294/cols),sv=Math.min(104,222/rows);
  const fan=(u,v,z,r,gen)=>{
    const [x,y]=P(u,v,z);
    dot('#405268',x,y+3,r+2,r*.5+1);dot('#f7f3e5',x,y,r+2,r*.5+1);
    dot('#1e384e',x,y,r,r*.49);
    for(let i=0;i<10;i++){
      const a=i*.628;
      line('#91adbb',1.45,[x+Math.cos(a)*r*.23,y+Math.sin(a)*r*.11],[x+Math.cos(a+.46)*r*.87,y+Math.sin(a+.46)*r*.42]);
    }
    arc(gen>1?'#7cebe3':'#647888',x,y,r*.84,1);dot('#ffefce',x,y,3,1.8);
  };
  const builds=wings.map((b,i)=>{
    const w=sx-17,l=sv-19,band=Math.floor(i/cols);
    const u=(i%cols-(Math.min(cols,count-band*cols)-1)*.5)*sx-w*.5;
    const v=(band-(rows-1)*.5)*sv-l*.5;
    return {...b,u,v,w,l,height:Math.round(41+b.gen*10+Math.sqrt(b.size/8)*22+(count===1?7:0)+(b.size>8?(b.size-8)*2.8:0))};
  }).sort((a,b)=>a.u+a.v-b.u-b.v);
  for(const a of builds){
    const {u,v,w,l}=a;
    shadow(u-3,v-3,w+6,l+6,a.type===2?16:a.height);
    land('#82959b',u-4,v-4,w+8,l+8);
    box(u-2,v-2,w+4,l+4,0,6,'#f1ecd9','#a4a99e','#4e6780');
    rail('#f8df91',2,[u+w+7,v-5,1],[u+w+7,v+l+7,1],[u-7,v+l+7,1]);
  }
  for(const a of builds){
    const {u,v,w,l,type,gen}=a,h=Math.min(a.height,154,cy+(u+v)*sy-26);
    const [x,y]=P(u+w/2,v+l/2);
    hits.push({x,y:y-h*.45,w:(w+l)*.44,h:h*.5+(w+l)*.135,key:type===1?'rent':'buy'});
    if(type===2){
      land('#e4b979',u,v,w,l,7);
      for(let j=2;j<w-2;j+=13){
        box(u+j,v+3,4,4,7,28,'#fff6d8','#9b6329','#434c5f');
        box(u+j,v+l-7,4,4,7,28,'#fff6d8','#9b6329','#434c5f');
        rail('#f4cb69',2,[u+j,v,34],[u+j,v+l,34]);
      }
      for(const z of [16,34])rail('#965639',3,[u,v,z],[u+w,v,z],[u+w,v+l,z],[u,v+l,z]);
      const [cx,by]=P(u+7,v+13);
      const top=by-103;
      for(let k=0;k<8;k++)line('#a76437',2,[cx-5,by-k*12],[cx+6,by-k*12-12]);
      for(const dir of [-5,5])line('#fcaa25',4,[cx+dir,by],[cx+dir,top-13]);
      line('#344852',1.6,[cx-34,top],[cx,top-19],[cx+73,top],[cx+73,top+40]);
      line('#ffb825',7,[cx-36,top],[cx+83,top]);
      flat('#536477',cx-37,top,18,14);flat('#ff983e',cx+66,top+37,15,7);
      continue;
    }
    const hot=type===1;
    const accent=hot?'#ff933b':'#188ece',deep=hot?'#b95124':'#09669b';
    const steel=['','#fff2d6','#a7dfdb','#85a4ba'][gen],side=hot?'#c2af93':'#b2c7ca';
    const floor=gen===1?24:gen===2?32:42;
    box(u,v,w,l,6,h-6,steel,'#526776','#263d51');
    const light=hot?'#ffe193':'#73fff1';
    for(let z=9;z<h-9;z+=floor){
      const size=Math.min(floor-4,h-z-7);
      box(u-1,v-1,w+2,l+2,z-3,3,steel,side,'#6a7d84');
      face('#283d4f',[u+5,v+l,z],[u+w-4,v+l,z],[u+w-4,v+l,z+size],[u+5,v+l,z+size]);
      for(let j=6;j<w-5;j+=7){
        rail('#839ba5',2.4,[u+j,v+l,z],[u+j,v+l,z+size]);
        rail(steel,1,[u+j+.8,v+l,z],[u+j+.8,v+l,z+size]);
      }
      for(let j=4;j<size-1;j+=5){
        rail('#122b42',3.3,[u+w,v+4,z+j],[u+w,v+l-5,z+j]);
        rail(light,1.7,[u+w,v+l-5,z+j],[u+w,v+l-5-(l-9)*Math.max(0,Math.min(1,d.busy)),z+j]);
      }
    }
    for(const a of [u,u+w-6]){
      box(a,v+l-3,6,6,7,h-8,steel,side,'#627988');
      rail(steel,1,[a,v+l+3,7],[a,v+l+3,h]);
    }
    for(const b of [v,v+l-6])box(u+w-2,b,5,6,7,h-8,steel,deep,accent);
    box(u-3,v-3,w+6,l+6,h-6,9,steel,accent,deep);
    box(u-2,v-2,w+4,l+4,h+3,3,steel,'#fff7dd','#889eaa');
    land(gen===3?'#1e404e':'#647a89',u+4,v+4,w-8,l-8,h+6.1);
    const f=Math.min(w*.285,l*.38);
    if(gen===1){
      fan(u+w*.32,v+l*.36,h+11,f,gen);
      fan(u+w*.68,v+l*.36,h+11,f,gen);
    }else if(gen===2){
      for(let i=0;i<3;i++)fan(u+w*(.23+.27*i),v+l*.32,h+13,f*.78,gen);
      rail('#97ffff',3,[u+5,v+6,h+7],[u+w-5,v+6,h+7],[u+w-5,v+l-6,h+7]);
    }else{
      fan(u+w*.5,v+l*.38,h+14,f*1.38,gen);
      const [a,b]=P(u+w*.5,v+l*.38,h+14);
      arc('#b1ffff',a,b,f*1.57,2.4);
    }
    for(let i=0;i<3;i++){
      const a=u+6+(w-12)/3*i;
      box(a,v+l*.64,(w-14)/3,l*.26,h+6.2,6,'#bfd1d6','#5b6d74','#334a5c');
      for(let j=1;j<=4;j++)rail('#496175',1.4,[a+2,v+l*(.65+j*.05),h+12.3],[a+(w-14)/3-2,v+l*(.65+j*.05),h+12.3]);
    }
    if(a.size>12){
      // A clearly visible horizontal service deck for multistory modules.
      const level=h*.48;
      box(u-2,v+l-1,w+5,4,level,4,steel,accent,deep);
      box(u+w-1,v-1,4,l+4,level,4,steel,deep,accent);
      for(let j=7;j<w;j+=13)rail('#fef4bd',1.8,[u+j,v+l+3,level+4],[u+j,v+l+3,level+10]);
      rail('#ecbc6a',1.2,[u,v+l+3,level+10],[u+w+3,v+l+3,level+10]);
    }
    if(d.tech.quant)rail('#85e3ac',3,[u-3,v+l+3,h],[u+w+3,v+l+3,h],[u+w+3,v-3,h]);
    const [tx,ty]=P(u+4,v+l+4,h+3);
    c.save();c.transform(1,sy,0,1,tx,ty);flat(deep,-2,0,32,20);
    c.fillStyle='#fffcde';c.font='bold 16px sans-serif';c.fillText('G'+gen,2,16);c.restore();
    lights.push(P(u+w,v,h+9));
    if(count<=3){
      // A low plant room and an enclosed service stair give the compact
      // halls a human scale before the second building phase.
      const k=u+w*.12,m=v+l+4;
      box(k,m,w*.53,12,1,19,'#fffae9','#d9d4bc','#7e9399');
      box(k+4,m+11,w*.27,2,1,13,'#41647b','#567180','#345576');
      for(let j=2;j<13;j+=3)rail('#a8b8b8',1,[k+4,m+13,j],[k+w*.27+4,m+13,j]);
      box(k+w*.38,m+11,8,2,1,11,accent,deep,'#345576');
      for(let j=0;j<3;j++)box(k+6+j*10,m+3,7,6,20,3,'#7c9299','#bfc4bf','#42515a');
    }
    if(d.tech.batch)box(u+w-9,v+l+4,6,3,7,h-12,'#8fa6ae','#ffe09b','#b97754');
  }


  // Multi-storey halls add cooling galleries on the south service road.
  // Stacks follow installed hardware only, not orders awaiting delivery.
  const auxiliary=Math.max(0,Math.min(8,Math.ceil((installed-96)/16)));
  for(let i=0;i<auxiliary;i++){
    const u=-120+i*29,v=164;
    shadow(u,v,25,29,25);
    box(u,v,25,29,0,9,'#dae9dc','#8babb1','#627b86');
    const [x,y]=P(u+12,v+15,9);
    flat('#40556b',x-14,y-29,28,29);
    flat('#b4cacf',x-14,y-29,14,29);
    for(let j=0;j<3;j++){
      dot('#5b7a89',x,y-j*9,14,6);
      if(j!==2)dot('#85a8b7',x,y-j*9-3,14,6);
    }
    fan(u+12,v+15,39,13,2);
    rail('#db9140',2,[u+24,v+24,0],[u+24,v+24,28]);
  }
  // The waterfront intake feeds the whole yard. Packet density encodes
  // requested compute. Red beacons flag unserved demand at this intake.
  for(let i=0;i<36;i++){
    const u=-114+random()*260,v=154+random()*24;
    if(u< -120||u> -120+auxiliary*29)pine(...P(u,v),13+random()*28);
  }
  for(let i=0;i<32;i++){
    const u=186+random()*21,v=-96+random()*208;
    pine(...P(u,v),17+random()*32);
  }
  for(let j=0;j<2;j++){
    const v=j*38-53;
    box(158,v,12,23,1,7,'#f1e4ce','#a4a8a4','#496074');
    box(159,v+22,11,7,1,5,'#ee6d35','#a54e23','#654332');
  }
  if(d.queue)antenna(151,82,61);
  for(const [u,v] of [[-120,147],[188,72],[-30,149],[185,-83],[98,150]]){
    const [x,y]=P(u,v);
    line('#335366',2,[x,y],[x,y-26],[x+5,y-27]);dot('#ffe19b',x+5,y-27,3,1.5);
    lights.push([x+5,y-27]);
  }
  if(dusk||night)flat(night?'#0c214e92':'#c656241e',0,0,W,H);
  if(night)for(const a of builds){
    if(a.type===2)continue;
    const [x,y]=P(a.u+a.w,a.v+a.l,20);
    glow(x+a.l*.4,y-a.l*.24,32,a.type?'#faba62':'#6deaff');
  }
  if(!portrait){
    const [x,y]=spur;

    for(let i=0;i<d.flows.length;i++){
      const a=d.flows[i];
      const p=mobile?[[100+200*i,H+2],[100+200*i,H-34],[x+(i-2)*28,y+43],[x+(i-2)*9,y]]:
        [[-5,H*(.5+i)/5],[78,H*(.5+i)/5],[x-71,y+(i-2)*15],[x,y+(i-2)*10]];
      if(a.wanted<.001)continue;
      c.globalAlpha=a.dim ? .3 : 1;
      const weight=4+Math.sqrt(ratio(a.wanted,d.demand))*13;
      const stroke=(color,width)=>{
        c.beginPath();c.moveTo(...p[0]);c.bezierCurveTo(...p[1],...p[2],...p[3]);
        c.strokeStyle=color;c.lineWidth=width;c.stroke();
      };
      stroke('#1230478f',weight+6);stroke('#fff7da',weight+3);stroke(a.color,weight);
      const px=mobile?p[0][0]:24,py=mobile?H-18:p[0][1];
      hits.push({x:px,y:py,w:mobile?70:38,h:mobile?28:H/11,key:'seg'+circuitOrder[i]});
      if(a.lost>.5){
        dot('#fff8e6',px,py,12);dot('#db4427',px,py,10);
        line('#fff',3,[px-5,py],[px+5,py]);
      }
      if(!a.dim&&a.work>0)traffic.push({p,color:'#fafee7',freq:Math.ceil(ratio(a.work,d.demand)*6)});
    }
    for(const dy of [6,0,-8]){
      hull(39,19,x,y,dy,dy>0?'#344b58':dy?'#ffebc1':'#426176');
    }
    dot('#253d56',x,y-8,20,10);arc('#4ee3df',x,y-8,13,2.4);
    if(d.demand-d.load>.1){glow(x,y-8,26,'#ff6944');arc('#ff542d',x,y-8,17,4)}
    hits.push({x,y,w:34,h:30,key:'fleet'});
  }
  for(const [x,y] of lights){dot('#fc5629',x,y,2);if(night||dusk)glow(x,y,10,'#ffc075')}
  c.restore();
  return {h:H,hits,traffic,lights};
}

let stopScene;
export function mountHarbor(){
  if(stopScene)stopScene();
  const field=document.querySelector('[data-harbor]');
  if(!field)return;
  const [canvas,overlay]=field.querySelectorAll('canvas');
  const data=JSON.parse(decodeURIComponent(field.dataset.harbor));
  const motion=!matchMedia('(prefers-reduced-motion: reduce)').matches;
  let frame=0,previous=0;
  const draw=()=>{
    cancelAnimationFrame(frame);
    const w=field.clientWidth,h=field.clientHeight;
    if(!w||!h)return;
    const H=Math.max(418,Math.min(660,1000*h/w)),scale=Math.max(1.25,Math.min(2.4,w*devicePixelRatio/1000));
    const [bg,fx]=[canvas,overlay].map(el=>{
      el.width=Math.ceil(1000*scale);el.height=Math.ceil(H*scale);
      const c=el.getContext('2d');c.scale(scale,scale);return c;
    });
    const dataSet=paintHarbor(bg,data,H,matchMedia('(max-width: 610px)').matches,field.dataset.end==='true');
    harborHits.set(field,dataSet);
    const pulse=time=>{
      if(!field.isConnected)return;
      frame=requestAnimationFrame(pulse);
      if(time-previous<40||document.hidden)return;
      previous=time;
      fx.clearRect(0,0,1001,H+1);
      fx.lineCap='round';
      for(const {p,color,freq} of dataSet.traffic){
        fx.strokeStyle=color;fx.lineWidth=3.6;
        for(let i=0;i<freq;i++){
          const a=(time/2600+i/freq)%1;
          fx.beginPath();
          for(const t of [a,Math.min(1,a+.029)]){
            const u=1-t;
            const coord=k=>p[0][k]*u*u*u+3*p[1][k]*u*u*t+3*p[2][k]*u*t*t+p[3][k]*t*t*t;
            fx.lineTo(coord(0),coord(1));
          }
          fx.stroke();
        }
      }
      if(time%2100<400)for(const [x,y] of dataSet.lights){
        fx.fillStyle='#ffeed6';fx.beginPath();fx.arc(x,y,2.4,0,2*Math.PI);fx.fill();
      }
    };
    if(motion)frame=requestAnimationFrame(pulse);
  };
  const observer=typeof ResizeObserver==='function'?new ResizeObserver(draw):null;
  if(observer)observer.observe(field);
  else {draw();window.addEventListener('resize',draw)}
  stopScene=()=>{cancelAnimationFrame(frame);if(observer)observer.disconnect();window.removeEventListener('resize',draw)};
}
