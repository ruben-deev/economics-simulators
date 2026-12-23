import { harborData, paintHarbor } from './campus.js';
import { openingValue } from '../model/growth.js';
import { say, usd } from './render.js';
import { companyProfile } from './journey.js';

// One square composition for chat previews and saved PNGs. Month zero
// anchors the scale, even when a forced sale ends the series in year one.
export function companyPoster(s, replayed) {
  const {r,name,focus}=companyProfile(s);
  const el=document.createElement('canvas');
  el.width=el.height=1440;
  el.setAttribute('role','img');
  el.setAttribute('aria-label',name+' · '+usd(r.equityValue,0)+' · '+s.seed);
  const c=el.getContext('2d');
  c.scale(2,2);
  const mint='#65f0c4',blue='#86afff',white='#f3f8ff',dim='#adc6e6';
  const fg=s.cash<0?'#ffb17c':mint;
  const box=(x,y,w,h,fill)=>{c.fillStyle=fill;c.fillRect(x,y,w,h)};
  const text=(line,x,y,size,color=white,width=638,weight=650,align='left')=>{
    c.font=weight+' '+size+'px system-ui,sans-serif';
    c.textAlign=align;
    c.fillStyle=color;
    c.fillText(line,x,y,width);
  };
  const path=(pts,fill,stroke,width=1)=>{
    c.beginPath();for(const [x,y] of pts)c.lineTo(x,y);
    if(fill){c.closePath();c.fillStyle=fill;c.fill()}
    if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke()}
  };
  if(s.campus){
    const gold='#ffb559',light='#fff9eb',soft='#bfdbd9';
    box(0,0,720,720,'#102733');
    for(let i=2;i>=0;i--){
      const u=27,y=14+i*10;
      path([[u,y+10],[u+18,y],[u+36,y+10],[u+18,y+20]],['#ffc56b','#ff9951','#f57543'][i]);
    }
    text('I N F E R E N C E',76,43,21,light);
    text((replayed?say('Реванш','Rematch')+'   /   ':'')+s.seed+'   /   M'+s.month,690,43,19,soft,375,630,'right');
    c.save();c.translate(0,68);c.scale(.72,.72);
    c.beginPath();c.rect(0,0,1000,454);c.clip();paintHarbor(c,harborData(r),454,false,true);c.restore();
    text(name,29,442,33,light,663,730);
    text(focus+'   ·   8 → '+(r.owned+r.rented)+' GPU   ·   V'+(r.generation+1),31,478,21,soft,652,520);
    text(s.cash<0?say('После вынужденной продажи','After forced sale'):say('Стоимость компании','Equity value'),31,532,20,gold,502,600);
    text(usd(r.equityValue,0),27,602,68,light,466,750);
    const values=[openingValue(s),...s.history.map(x=>x.equityValue)],hi=Math.max(...values);
    const pts=values.map((v,i)=>[516+i*169/s.month,599-77*v/hi]);
    box(514,601,175,1,'#47636d');c.lineJoin='round';path(pts,null,'#77dfc4',3.3);
    const [x,y]=pts.at(-1);c.fillStyle='#77dfc4';c.beginPath();c.arc(x,y,5,0,Math.PI*2);c.fill();
    box(0,638,720,82,gold);
    text(s.cash<0?say('Продержишься дольше?','Can you last longer?'):say('Сможешь обойти меня на этом рынке?','Can you beat me on this market?'),30,688,27,'#122333',608,720);
    text('↗',687,692,39,'#122333',49,650,'right');
    return el;
  }
  const bg=c.createLinearGradient(0,0,410,690);
  bg.addColorStop(0,'#1b3851');bg.addColorStop(.52,'#102442');bg.addColorStop(1,'#0d162a');
  box(0,0,720,720,bg);
  for(let i=0;i<9;i++)box(40+i%3*12,32+Math.floor(i/3)*12-i%3*2,9,9,[mint,blue,'#6794ff'][i%3]);
  text('I N F E R E N C E',90,58,22);
  text((replayed?say('Реванш','Rematch')+'   /   ':'')+'M'+s.month+'   /   36',680,57,20,dim,270,650,'right');
  text(s.cash<0?say('Вынужденная продажа','Forced sale'):say('Стоимость моей компании','My company’s equity value'),40,120,23,dim,640,500);
  text(usd(r.equityValue,0),35,203,79,fg,650,760);
  text(name,40,266,34,white,642,740);
  text(focus+'   ·   '+(r.owned+r.rented===8?'':'8 → ')+(r.owned+r.rented)+' GPU',40,305,23,dim,628,510);
  // A small server floor. A column corresponds to a block of eight GPUs,
  // grouped for large fleets. The literal count stays in the caption.
  const count=Math.min(14,Math.ceil((r.owned+r.rented)/8));
  for(let i=0;i<count;i++){
    const x=667-20*(count-1-i),y=371-(count-1-i)*1.6;
    path([[x-20,y-25],[x-11,y-31],[x+5,y-29],[x-4,y-23]],'#5376a9');
    path([[x-4,y-23],[x+5,y-29],[x+5,y-3],[x-4,y+3]],'#0a172a');
    path([[x-20,y-25],[x-4,y-23],[x-4,y+3],[x-20,y+1]],'#234064');
    for(let k=0;k<4;k++)box(x-18,y-21+k*5,12,2.7,k<Math.ceil(r.utilization*4)?(i<count*r.owned/(r.owned+r.rented)?mint:blue):'#122138');
  }
  text(say('Старт','Start')+'   '+usd(openingValue(s)),40,368,21,dim,275,500);
  const values=[openingValue(s),...s.history.map(x=>x.equityValue)];
  const hi=Math.max(...values),lo=Math.min(...values);
  const pts=values.map((v,i)=>[41+636*i/Math.max(1,s.month),541-138*(v-lo)/Math.max(1,hi-lo)]);
  for(const y of [399,448,497,546])box(41,y,636,1,'#31455e');
  for(const m of [0,12,24,36].filter(i=>i<=s.month && (i===0||i===s.month||s.month-i>2)).concat(s.month%12?[s.month]:[])){
    const x=pts[m][0];box(x,399,1,147,'#36516b');text('M'+m,x,577,18,dim,72,540,m===0?'left':m===s.month?'right':'center');
  }
  const shade=c.createLinearGradient(0,399,0,548);
  shade.addColorStop(0,fg+'59');shade.addColorStop(1,fg+'06');
  path([...pts,[677,547],[41,547]],shade);
  c.lineJoin='round';path(pts,null,fg,4);
  for(const [x,y] of [pts[0],pts.at(-1)]){
    c.fillStyle=fg;c.beginPath();c.arc(x,y,6,0,2*Math.PI);c.fill();
  }
  box(0,606,720,114,'#162b40');
  text(s.cash<0?say('Сможешь продержаться дольше?','Can you keep the business alive?'):say('Сможешь обойти меня на этом рынке?', 'Can you beat me on the same market?'),40,652,28,white,640,700);
  text(say('Код рынка  /  ','Market code  /  ')+s.seed,40,690,21,mint,640,560);
  return el;
}
