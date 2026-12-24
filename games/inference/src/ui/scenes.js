// Hand-drawn miniatures on a shared axonometric grid.
const isoBox=(x,y,w,h,d,face,side,top)=>`<g transform="translate(${x} ${y})">
 <path fill="${top}" d="M0 0l${w} ${w/2} ${d} ${-d/2} ${-w} ${-w/2}Z"/>
 <path fill="${face}" d="M0 0l${w} ${w/2}v${h}l${-w} ${-w/2}Z"/>
 <path fill="${side}" d="M${w} ${w/2}l${d} ${-d/2}v${h}l${-d} ${d/2}Z"/></g>`;
const ink15=['#21465b','#123347','#497089'];
const ivory15=['#c2d9d8','#719698','#fbf9e9'];
const parcel15=(x,y)=>isoBox(x,y,20,16,16,'#f9b761','#cf7846','#ffdb95')+
 `<path fill="#fff1ce" d="M${x+8} ${y+4}l16 -8 4 2 -16 8v7l-4 -2Z"/>`;
function screen15(x,y,code){
  return isoBox(x+9,y+19,16,2,10,...ink15)+isoBox(x+14,y+11,4,8,4,...ink15)+
    isoBox(x,y-10,36,23,3,...ink15)+
    `<g transform="translate(${x+2} ${y-8}) skewY(26.56)">
    <path fill="#0a2e3a" d="M0 0h32v19H0z"/>
    ${code?'<path stroke="#78e0c3" stroke-width="2" d="M11 5l-6 4 6 4M21 5l6 4-6 4M18 3l-4 12"/>':
    '<path fill="#f3c667" d="M2 2h21v6H6l-4 3z"/><path fill="#72dccf" d="M30 10H11v5h15l4 3z"/>'}</g>`+
    isoBox(x-5,y+20,19,1,6,...ivory15);
}
function operator15(x,y,shirt){
  return `<g transform="translate(${x} ${y})"><path d="M-9 12l-2 16 6 3 6-14" fill="#26465e"/>
   <path d="M-12 20v-9q0-12 10-12T8 10v13l-9 4z" fill="${shirt}"/>
   <circle cy="-5" r="8" fill="#f2ae77"/><path fill="#342e3c" d="M-8-4q-3-13 9-11Q13-13 8 0L3 3l-5-8z"/>
   <path stroke="#ecad7f" stroke-linecap="round" stroke-width="5" fill="none" d="M-5 11l-7 6-9-5"/>
   <path fill="#244e61" d="M-1 35V17l15-6v17z"/></g>`;
}
export function vignette(i){
  const desk=isoBox(14,32,55,14,32,'#699996','#3c6b71','#ffe4aa');
  const pallet=isoBox(7,40,58,4,39,...ivory15);
  const scene=[
    desk+screen15(40,13,true)+operator15(47,42,'#36aca5'),
    desk+isoBox(30,18,24,18,20,...ivory15)+isoBox(35,0,14,15,2,...ivory15)+
      '<path stroke="#375569" stroke-width="3" d="M34 28l16 8M38 5l8 4M38 10l5 2"/>'+
      isoBox(52,37,19,8,14,...ink15)+isoBox(49,33,17,3,14,...ivory15),
    desk+screen15(40,13,false)+operator15(46,41,'#e2774e')+
      '<path stroke="#284155" fill="none" stroke-width="3" d="M36 35Q38 15 54 28v13l-13 2"/><circle fill="#f5dd9b" cx="52" cy="36" r="4"/>',
    pallet+isoBox(40,29,21,19,19,...ink15)+
      '<path stroke="#b65c39" stroke-width="15" stroke-linecap="round" stroke-linejoin="round" fill="none" d="M59 29L76 15 49 6 28 20"/><path stroke="#ffb951" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" fill="none" d="M59 26L76 12 49 4 28 18"/><circle cx="76" cy="13" r="5" fill="#315166"/><path stroke="#345367" stroke-width="4" fill="none" d="M26 20l-8 7v7M26 20l7 7v7"/>'+parcel15(13,36),
    pallet+isoBox(29,13,49,20,18,...ink15)+parcel15(32,9)+parcel15(55,20)+parcel15(15,35)+parcel15(38,46)
  ][i];
  return `<svg viewBox="0 -6 112 90" class="scene" aria-hidden="true">
  <path fill="#bad6ce" d="M0 46L50 21l61 30-50 26z"/>
  <path fill="#68948c" opacity=".35" d="M8 45l47-18 46 23-38 23z"/>${scene}</svg>`;
}

// One rack per eight accelerators, grouped at large scale. Blue is owned,
// copper leased. The offset skyline changes with installed capacity.
export function fleetScene(owned,leased){
  const step=Math.max(8,Math.ceil((owned+leased)/96)*8);
  const count=Math.ceil(owned/step)+Math.ceil(leased/step);
  let rows='';
  for(let n=0;n<count;n++){
    const j=n%7,k=Math.floor(n/7),x=110+j*18-k*22,y=11+j*5+k*20;
    const rent=n>=Math.ceil(owned/step);
    const color=rent?'#eb9d54':'#5dd4ca';
    rows+=isoBox(x,y,14,29,18,...(rent?['#a6623b','#8b4934','#ffcb83']:ink15));
    for(let i=0;i<5;i++)rows+=`<path d="M${x+2} ${y+4+i*5}l10 5" stroke="${color}" stroke-width="2"/>`;
  }
  return `<svg class="fleet" viewBox="0 0 260 107" aria-hidden="true">
  <path fill="#214854" d="M2 42L88 2l170 53-95 50z"/>
  <path stroke="#49808a" stroke-dasharray="3 2" fill="none" d="M40 43L190 90M65 30L215 77M127 23L45 56M174 35l-80 37"/>
  ${rows}${isoBox(42,34,32,25,32,...ivory15)}${isoBox(53,26,20,4,19,...ink15)}
  <path stroke="#15787a" stroke-width="4" d="M46 42l24 12M46 51l24 12"/></svg>`;
}
