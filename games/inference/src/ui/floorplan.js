// Oblique projection. Each blade is one GPU at small scale. Large clusters
// aggregate identical racks; lighting is the occupied fraction of the window.
// The simulator dispatches a common utilization fraction to all permanent GPUs.
import { ratio } from '../model/config.js';

export function rackPlan(s,r,i,id='hall'){
  const m=r.month,w=r.windows[i],fill=ratio(w.base,w.capacity);
  const own=s.fleet.filter(a=>a.start<=m);
  const leased=s.leases.filter(a=>a.end>=m);
  const orders=s.fleet.filter(a=>a.start>m);
  if(!s.done){
    if(r.d.rent)leased.push({units:r.d.rent,speed:r.market.speed});
    if(r.d.buy)orders.push({units:r.d.buy,speed:r.market.speed});
  }
  const banks=[];
  for(const [type,items] of [own,leased,orders,[{units:r.d.burst,speed:r.market.speed}]].entries()){
    for(const a of items){
      if(!a.units)continue;
      const gen=a.speed>2?3:a.speed>1?2:1;
      const same=banks.find(x=>x.type===type&&x.gen===gen);
      if(same)same.units+=a.units;
      else banks.push({type,gen,units:a.units});
    }
  }
  const size=banks.reduce((a,b)=>a+b.units,0);
  const unit=Math.max(8,Math.ceil(size/32/8)*8);
  const tiles=banks.flatMap(b=>Array.from({length:Math.ceil(b.units/unit)},(_,j)=>({
    ...b,n:Math.min(b.units-j*unit,unit),lit:b.type===2?0:b.type===3?ratio(w.cloudHours,b.units*180):fill
  })));
  const cols=Math.ceil(Math.sqrt(tiles.length*1.65)),rows=Math.ceil(tiles.length/cols);
  const width=cols*46+rows*32, height=90+cols*15+rows*20;
  const zoom=Math.min(2.15,392/(width+3),179/(height-18));
  const pos=(j)=>{const a=j%cols,b=Math.floor(j/cols);return [46*a-32*b,15*a+20*b]};
  const faces=[
    ['#3169ed','#eff5ff','#133892'],['#e6652b','#fff1e0','#843617'],
    ['#758597','#f4f6fb','#6a7a93'],['#7854cd','#f5efff','#453682']
  ];
  const traffic=w.mix.map((u,j)=>({u,j})).filter(a=>a.u>0);
  const xStart=215+(-width/2+(rows-1)*32+8)*zoom, yStart=109+(81-height/2)*zoom;
  const feeds=traffic.map(({u,j},k)=>{
    const y=70+k*21;
    const c=['#19866e','#8754b1','#c78a25','#bc427c','#3262bb'][j];
    const share=ratio(u,w.used);
    return `<path d="M56 ${y}H70L${Math.max(92,xStart-5)} ${yStart-10}H${xStart+13}" fill="none" stroke="${c}" stroke-width="${1+share*4}" opacity=".72"/>
      <rect x="8" y="${y-10}" width="75" height="19" rx="3" fill="#f3f8fc"/>
      <rect x="8" y="${y-10}" width="4" height="19" fill="${c}"/>
      <text x="79" y="${y+4}" text-anchor="end" font-size="12" font-weight="680" fill="#293d4b">${['dev','B2B','live','agent','batch'][j]} ${Math.round(share*100)}%</text>`;
  }).join('');
  const circuit=tiles.map((b,j)=>{
    const [x,y]=pos(j);
    return '<path d="M'+x+' '+y+'l'+(-42-j%cols*46)+' '+(-14-j%cols*15)+'l-90 56" stroke="'+faces[b.type][0]+'" fill="none" stroke-width="1.6" opacity=".58"/>';
  }).join('');
  const blocks=tiles.map(({type,gen,n,lit},idx)=>{
    const [x,y]=pos(idx);
    const [band,cap,side]=faces[type];
    const pending=type===2;
    const slots=Math.ceil(8*n/unit);
    const z=slots*6.6+17;
    const q=(gen===1?'#1e2a38':gen===2?'#1b3851':'#342554');
    const strip=Array.from({length:slots},(_,j)=>{
      const brightness=Math.min(1,Math.max(0,lit*slots-j));
      return `<g transform="translate(0 ${-6.6*(j+1)})">
        <rect x="2" width="31" height="5.6" fill="#101825"/>
        <path d="M3 1h29M4 3h7" stroke="#45505f" stroke-width=".8"/>
        <rect x="12" y="2" height="2.5" width="16" fill="#2c3b4b"/>
        <rect x="12" y="2" height="2.5" width="${16*brightness}" fill="#64f8db"/>
        <path d="M30 3h1.7" stroke="${brightness?'#b8ff6b':'#516070'}" stroke-width="2"/>
      </g>`;
    }).join('');
    return `<g transform="translate(${x} ${y})">
      <path d="M-5 -2l42 14 29 -18 -42 -14Z" fill="#93a4b5" stroke="#fcfdff"/>
      <path d="M0 0l38 13 54 -4 -36 -24Z" fill="#334558" opacity=".19"/>
      <g ${pending?'opacity=".45" stroke="#5b7183" stroke-dasharray="3,2"':''}>
      <g transform="matrix(1 .326 0 1 0 0)">
        <rect width="35" y="${-z}" height="${z}" fill="${q}"/>
        <rect x="2" y="${1-z}" width="31" height="11" fill="${band}"/>
        <text x="5" y="${9-z}" font-size="7.5" font-weight="800" fill="white">G${gen}</text>
        <rect x="20" y="${4-z}" height="4" width="9" fill="${cap}"/>
        ${strip}
      </g>
      <g transform="matrix(1 -.62 0 1 35 11.41)">
        <rect width="22" y="${-z}" height="${z}" fill="${side}"/>
        <rect x="1" width="20" y="${3-z}" height="${z-4}" fill="${q}"/>
        <path d="M4 -2v-${z-8} M6 -2v-${z-8} M8 -2v-${z-8} M10 -2v-${z-8} M12 -2v-${z-8}M14 -2v-${z-8}M16 -2v-${z-8}" stroke="#071626" stroke-width=".9"/>
        <rect width="2" x="19" y="${3-z}" height="${z-7}" fill="${band}"/>
      </g>
      <g transform="matrix(1 .326 -1 .62 22 ${-z-13.64})">
        <rect width="35" height="22" fill="${cap}" stroke="#617285" stroke-width=".7"/>
        ${[9,25].map(a=>`<circle cx="${a}" cy="11" r="6" fill="#75889a"/><circle cx="${a}" cy="11" r="4" fill="none" stroke="#c3cfda"/><circle cx="${a}" cy="11" r="2" fill="#2f4158"/>`).join('')}
      </g></g></g>`;
  }).join('');
  return `<svg class="plant13" viewBox="0 0 400 196" role="img" aria-label="${r.owned+r.rented} GPU">
   <defs><pattern id="${id}-grid" x="0" y="0" width="28" height="28" patternUnits="userSpaceOnUse" patternTransform="matrix(1 .326 -1 .62 0 0)">
   <path d="M0 28V0H28" stroke="#b6c4d2" fill="none" stroke-width=".9"/></pattern></defs>
   <path class="planGrid" fill="url(#${id}-grid)" d="M0 0H400V196H0Z"/>
   ${tiles.length<9&&id!=='finish'?'<g class="feeds13">'+feeds+'</g>':''}
   <g transform="translate(215 109) scale(${zoom}) translate(${-width/2+(rows-1)*32+8} ${81-height/2})">${tiles.length<9&&id!=='finish'?'':circuit}${blocks}</g>
  </svg>`;
}
