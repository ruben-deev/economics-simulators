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

const copies14=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
function rotor14(x,y){
  return `<g transform="translate(${x} ${y}) scale(1 .52)"><circle r="8" fill="#243d52" stroke="#8599a1" stroke-width="1.6"/>
  ${copies14(6,i=>'<path transform="rotate('+60*i+')" d="M1 0Q2-7 6-3Q6 0 1 0" fill="#94acb6"/>')}<circle r="1.9" fill="#eff3ea"/></g>`;
}
// Each building represents a bank of up to eight cards at the first scale.
// Group only like-for-like units when the footprint exceeds the plot.
function vault14(a,fill){
  const color=['#147db9','#dc6b27','#c48b37','#7763bb'][a.type];
  const face=['#254458','#2b4959','#193550'][a.gen-1];
  const h=37+5*a.gen,active=Math.round(fill*8);
  const tower=`<path d="M-30 1l26 14 35-17 13 5L0 22l-36-17Z" fill="#596f70" opacity=".32"/>
    <path d="M-30 -3L-2 11 30 -5v7L-2 18 -30 4Z" fill="#435b68"/>
    <path d="M-30 -3L2 -19 30 -5 -2 11Z" fill="#f3f5e7"/>
    <path d="M-26 0l24 12V${12-h}l-24-12z" fill="#93a9b5"/>
    <path d="M-2 12L26 -2v-${h}L-2 ${12-h}z" fill="${face}"/>
    <g transform="translate(-26 -${h}) skewY(26.565)">
      <path d="M0 0h24v${h}H0Z" fill="#e1e9e9"/><path d="M0 0h24v10H0z" fill="${color}"/>
      <text x="12" y="7.6" text-anchor="middle" fill="#fff" font-family="monospace" font-size="8" font-weight="bold">G${a.gen}</text>
      ${copies14(6,i=>'<rect x="'+(3+i*3.25)+'" y="13" width="1.6" height="'+(h-17)+'" fill="#657e89"/>')}
    </g>
    <g transform="translate(-2 ${12-h}) skewY(-26.565)">
      <path d="M0 0h28v6H0z" fill="${color}"/><path d="M1 7h26v${h-9}H1z" fill="#132f41"/>
      ${copies14(8,j=>'<path d="M3 '+(h-4-j*(h-14)/7)+'h19" stroke="'+(j<active?'#52e1bd':'#3e5b6b')+'" stroke-width="2.1"/><circle cx="24" cy="'+(h-4-j*(h-14)/7)+'" r=".86" fill="'+(j<active?'#ffe177':'#6a8593')+'"/>')}
    </g>
    <g transform="translate(0 -${h})"><path d="M-27 0L1 -14 27 -1 -2 13Z" stroke="#b1c3c0" stroke-width=".7" fill="#fcfcf1"/>
      ${rotor14(-8,2)}${rotor14(8,-3)}<path d="M-18 2l-5-2 20-10" fill="none" stroke="#bbcbcc"/></g>`;
  return a.type===2?`<g opacity=".43">${tower}</g><path d="M-27 -${h}L1 -${h+14} 27 -${h+1}V0L-2 15 -27 2Z" fill="none" stroke="#ab681e" stroke-width="2" stroke-dasharray="4 2"/>`:tower;
}
function yard14(banks,load,x,y,space,ceiling){
  let group=8;
  const count=()=>banks.reduce((s,b)=>s+Math.ceil(b.units/group),0);
  while(count()>27)group+=8;
  const tiles=banks.flatMap(b=>Array.from({length:Math.ceil(b.units/group)},()=>b));
  if(!tiles.length)return '';
  const cols=Math.ceil(Math.sqrt(tiles.length)),rows=Math.ceil(tiles.length/cols);
  const z=Math.min(1.38+tiles.length*.06,space/(33*(rows+cols)+16),ceiling/(16.5*(rows+cols)+60));
  const pad=4,dx=33,dy=16.5;
  const cells=tiles.map((a,i)=>({a,col:i%cols,row:Math.floor(i/cols)})).sort((a,b)=>a.col+a.row-b.col-b.row);
  return `<g transform="translate(${x} ${y}) scale(${z}) translate(${(rows-cols)*dx/2} ${(2-cols-rows)*dy/2+21})">
   <path d="M0 -${dy+pad}l${cols*dx+2*pad} ${cols*dy+pad} -${rows*dx+2*pad} ${rows*dy+pad} -${cols*dx+2*pad} -${cols*dy+pad}Z" fill="#6a8490" stroke="#e8eedb" stroke-width="3"/>
   ${cells.map(({a,col,row})=>'<g transform="translate('+((col-row)*dx)+' '+((col+row)*dy)+')">'+vault14(a,a.type===2?0:load)+'</g>').join('')}</g>`;
}
export function pipes14(r,slot,focus){
  const w=r.windows[slot],blocks=slot<0?r.windows:[w];
  const all=blocks.reduce((v,p)=>v+p.demand,0);
  return `<svg class="pipes14" viewBox="0 0 100 300" preserveAspectRatio="none" aria-hidden="true">${circuitOrder.map((i,j)=>{
    const work=blocks.reduce((v,p)=>v+p.mix[i],0),want=blocks.reduce((v,p)=>v+p.asked[i],0);
    const d='M0 '+(30+j*60)+' C60 '+(30+j*60)+' 32 '+(150+(j-2)*4)+' 100 '+(150+(j-2)*4);
    const width=2+12*Math.sqrt(ratio(want,all));
    return '<g opacity="'+(focus<0||focus===i?1:.2)+'"><path d="'+d+'" stroke="'+(want?'#fffff3':'#9cb4b9')+'" stroke-width="'+(want?width+3:1.6)+'" '+(want?'':'stroke-dasharray="3 5"')+'/>'+
      (want?'<path d="'+d+'" stroke="'+circuitColors[i]+'" stroke-width="'+width+'"/><path d="'+d+'" pathLength="100" stroke="#fff" opacity=".87" stroke-width="2.7" stroke-dasharray="3 12" class="transit14"/>':'')+
      (want-work>.05?'<circle class="stop14" cx="13" cy="'+(30+j*60)+'" r="6.8" fill="#e45036" stroke="#fff" stroke-width="2"/><path d="M10 '+(30+j*60)+'h6" stroke="white" stroke-width="2"/>':'')+'</g>';
  }).join('')}</svg>`;
}
export function campusArt(r,slot=-1,end=false){
  const w=r.windows[slot],util=w?ratio(w.base,w.capacity):r.utilization;
  const billed=w?w.paidHours:r.cloud;
  const cloud=r.d.burst, share=ratio(w?w.cloudHours:r.windows.reduce((v,p)=>v+p.cloudHours,0),cloud*HOURS*(w?1:4));
  const banks=r.banks,linked=billed>.1,cl=linked?'#7355c0':'#97a5ab';
  const size=r.owned+r.rented+r.pendingUnits;
  return `<svg class="art14" viewBox="${end?'80 25 340 248':'0 0 530 300'}" aria-hidden="true">
   <defs>
    <pattern id="slab14" width="48" height="24" patternUnits="userSpaceOnUse"><path d="M24 0L48 12 24 24 0 12Z" stroke="#a9bebc" fill="none" stroke-width=".58"/></pattern>
    <pattern id="wave14" width="47" height="18" patternUnits="userSpaceOnUse"><path d="M4 3l8 -3m12 16l12 -5" fill="none" stroke="#d7f0e5" stroke-width="1.5"/></pattern>
    <pattern id="hazard14" width="6" height="5" patternUnits="userSpaceOnUse"><path d="M0 5l6-5" stroke="#ffb237" stroke-width="3"/></pattern>
   </defs>
   <path fill="#cadcd5" d="M-400-200H950V500H-400z"/>
   <path fill="url(#slab14)" d="M-400-200H950V500H-400z"/>
   <path fill="#a6c5a5" d="M-85 20L140-91l116 58L33 79ZM215 344l155-78 93 47-150 77Z"/>
   <path d="M-150 122L102 -4 234 62 540 -91M-84 160L190 297 553 115M113 340L481 156" fill="none" stroke="#edeee0" stroke-width="21"/>
   <path d="M-150 122L102 -4 234 62 540 -91M-84 160L190 297 553 115M113 340L481 156" fill="none" stroke="#8ba3a5" stroke-width="16"/>
   <path d="M-150 122L102 -4 234 62 540 -91M-84 160L190 297 553 115M113 340L481 156" fill="none" stroke="#f8efcf" stroke-dasharray="8 6" stroke-width="1.3"/>
   <path d="M-60 250L140 350M290 5L460 90" fill="none" stroke="#fff" stroke-width="2"/>
   <path d="M660 -95L357 72 643 216 395 353" fill="none" stroke="#e9ebd9" stroke-width="68" stroke-linejoin="round"/>
   <path d="M660 -95L357 72 643 216 395 353" fill="none" stroke="#6b9fa4" stroke-width="58" stroke-linejoin="round"/>
   <path d="M660 -95L357 72 643 216 395 353" fill="none" stroke="#88c9ca" stroke-width="51" stroke-linejoin="round"/>
   <path d="M660 -95L357 72 643 216 395 353" fill="none" stroke="url(#wave14)" stroke-width="47" stroke-linejoin="round"/>
   ${[[30,42],[54,31],[79,20],[366,254],[346,263],[387,265],[494,193],[518,204],[19,263],[41,274],[62,285]].map(([x,y])=>`<g transform="translate(${x} ${y})"><ellipse cy="2" rx="11" ry="5" fill="#668b7c" opacity=".55"/><path d="M-8 0L0 -22 8 0 0 5Z" fill="#367d6b"/><path d="M-8 0L0 -22 1 4Z" fill="#6ba978"/></g>`).join('')}
   <path d="M74 150H95l81-40L286 165l139-70" stroke="#fcf5dd" stroke-width="15" fill="none"/>
   <path d="M74 150H95l81-40L286 165l139-70" stroke="#455d6b" stroke-width="10" fill="none"/>
   <path d="M74 150H95l81-40L286 165l139-70" stroke="#8eecbb" stroke-width="3" stroke-dasharray="5 6" fill="none"/>
   <path d="M300 156l140-70" stroke="${cl}" stroke-width="9"/>
   <path d="M300 156l140-70" stroke="#fff" stroke-width="3" stroke-dasharray="4 7" class="${linked?'transit14':''}"/>
   <g transform="translate(78 150)"><path d="M-25 0L0-13 25 0v9L0 22 -25 9Z" fill="#304e60"/><path d="M-25 0L0 -13 25 0 0 13Z" fill="#edf2e8"/>
    <path d="M-12 0L0 -6 12 0 0 6Z" fill="#1b433e"/><path d="M-6 0H6M1-3L6 0 1 3" fill="none" stroke="#acf6dd" stroke-width="2"/>
   </g>
   <path d="M90 164L235 92 390 168 242 245Z" fill="#627f85"/>
   <path d="M90 157L235 85 390 161 242 238Z" fill="#faf6e5" stroke="#f5f2e7" stroke-width="5"/>
   <path d="M90 157L235 85 390 161 242 238Z" fill="url(#slab14)"/>
   <path d="M108 166l133 66 138-70" stroke="#aeada0" stroke-width="3" fill="none"/>
   <path d="M117 154l118-59 130 65-124 62Z" stroke="#91aaa7" stroke-width="2.2" stroke-dasharray="6 4" fill="none"/>
   ${size<40?`<g transform="translate(155 165)"><path d="M-23 -16L5 -30 30 -18V3L1 17 -23 5Z" fill="#344e5a"/><path d="M-23 -16L5 -30 30 -18 1 -4Z" fill="#e1e6d9"/>
    <path d="M-23 -16L1 -4V17L-23 5Z" fill="#8da8b1"/>${rotor14(1,-17)}<path d="M4 4L27 -7" stroke="#ffba58" stroke-width="4"/><path d="M4 10L27 -1" stroke="#799097" stroke-width="2"/></g>`:''}
   ${yard14(banks,util,237,146,304,218)}
   <g class="externalSite14" transform="translate(459 98)"><path d="M-70 0l70-35 70 35v11L2 46 -70 11Z" fill="#516b82"/><path d="M-70 0l70-35 70 35L2 35Z" fill="#f3f5ef" stroke="${cl}" stroke-width="3"/>
   ${cloud?yard14([{units:Math.min(cloud,32),gen:r.market.gen+1,type:3}],share,0,-12,115,91):'<path d="M-17 7C-30 6-29-9-18-9C-14-25 11-27 14-13C34-14 32 7 19 7Z" fill="#d2c8e8" stroke="#65549c" stroke-width="3"/>'}
   </g>
   <path d="M127 215l45 23M291 245l41-21" stroke="#efb548" stroke-width="6" stroke-dasharray="4 2"/>
   </svg>`;
}
