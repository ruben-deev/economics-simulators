// The two rooms show the SAME fleet at different hours. The lights
// represent capacity shares as the mix of GPU generations changes.
import { t } from '../../../../shared/i18n.js';
import { num } from '../../../../shared/format.js';
import { HOURS, ratio, OPTIONS } from '../model/config.js';
import { say, usd, rateText } from './render.js';

const drawN = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');

function rackTower(x, y, load, night, leased=false) {
  const edge = leased ? '#83acff' : night ? '#889dff' : '#ffce98';
  const neon = leased ? '#87baff' : night ? '#66f8e0' : '#ffdb77';
  return `<g transform="translate(${x} ${y})">
    <path d="M-8 84l23 10h39l9-13-24-9z" fill="#030f22" opacity=".8"/>
    <path d="M0 72v10l40 6 14-8V68" fill="#070f1e" stroke="${edge}" stroke-width="1"/>
    <path d="M40 5l14-8v81l-14 8z" fill="#10192c" stroke="#475578"/>
    <path d="M44 11l7-4m-7 9 7-4m-7 9 7-4m-7 9 7-4m-7 9 7-4m-7 9 7-4m-7 9 7-4m-7 9 7-4m-7 9 7-4m-7 9 7-4" stroke="#344661" stroke-width="2.6"/>
    <path d="M0 0l14-8 40 5-14 8z" fill="${night ? '#5269ac' : '#8d8890'}" stroke="${edge}"/>
    <path d="M8 0l8-5 30 3.5-8 5z" fill="#323f56"/>
    <g transform="skewY(7)">
    <rect width="40" height="81" rx="1" fill="#253752" stroke="#627da1"/>
    <rect x="3" y="3" width="34" height="75" fill="#071126" rx="1"/>
    <rect x="6" y="6" width="12" height="2" fill="${load ? neon : '#3b4860'}"/>
    <circle cx="32" cy="7" r="1.5" fill="${load ? neon : '#3b4860'}"/>
    ${drawN(
      8,
      (i) => `<g transform="translate(5 ${12 + i * 8})">
      <rect width="30" height="7" rx="1" fill="#293d59"/>
      ${drawN(
        2,
        (
          j,
        ) => `<rect x="${j * 15 + 1}" y="1" rx="1" width="13" height="5" fill="${load > i * 2 + j ? neon : '#12213b'}"/>
      <path d="M${j * 15 + 3} 3.5h5" stroke="${load > i * 2 + j ? '#fff' : '#41516b'}" opacity=".72"/>`,
      )}</g>`,
    )}
    </g></g>`;
}

function skyView(night) {
  return (
    (night
      ? `<circle cx="248" cy="28" r="16" fill="#fffadc"/><circle cx="255" cy="22" r="15" fill="#26316c"/>
    ${drawN(22, (i) => `<circle cx="${(i * 53) % 298}" cy="${4 + ((i * 29) % 40)}" r="${i % 4 ? 0.8 : 1.6}" fill="#bceaff"/>`)}`
      : `<circle cx="250" cy="31" r="27" fill="#fff6ae" opacity=".16"/><circle cx="250" cy="31" r="19" fill="#fff7bc"/>
    <path d="M0 18h28l9-5h32l7 5h24M120 32h30l13-5h20l12 5h20" fill="#ffe2c1" opacity=".63"/>`) +
    drawN(19, (i) => {
      const h = 12 + ((i * 7 + i * i * 3) % 37),
        x = i * 17 - 6;
      return `<g transform="translate(${x} ${82 - h})"><rect y="-3" width="15" height="${h + 3}" fill="${night ? '#162447' : '#a66c70'}" opacity=".73"/>
      ${i % 4 ? '' : '<path d="M5-3v-10" stroke="#615580"/>'}
      ${drawN(Math.floor(h / 7), (j) => `<path d="M3 ${j * 7 + 1}h3m2 0h3" stroke="${night ? '#8fbdff' : '#ffcf95'}" stroke-width="2" opacity=".55"/>`)}</g>`;
    })
  );
}

export function hallScene(r, i, id) {
  const w = r.windows[i],
    night = i === 0 || i === 3;
  const load = ratio(w.base, w.capacity);
  // Six racks fit on a small screen. Beyond that point each light
  // represents a larger share of capacity. The labels use actual GPU counts.
  const racks = Math.min(6, r.neo ? 1+r.site.cabinets+Math.ceil(r.rented/16) : Math.ceil((r.owned + r.rented) / 16));
  const scale = Math.min(1, 4 / racks);
  const on = Math.ceil(16 * racks * load - 1e-8);
  const sky = night ? ['#172354', '#4453a2', '#f192b1'] : ['#ec8764', '#ffb76c', '#fbe1a0'];
  const wire = night ? '#51e9fc' : '#ffba61';
  return `<svg class="hall-view" data-lit="${on}" data-racks="${racks}" aria-hidden="true" viewBox="0 0 300 158" xmlns="http://www.w3.org/2000/svg">
    <defs><linearGradient id="sky-${id}" x2="0" y2="1"><stop stop-color="${sky[0]}"/><stop offset=".68" stop-color="${sky[1]}"/><stop offset="1" stop-color="${sky[2]}"/></linearGradient></defs>
    <rect width="300" height="86" fill="url(#sky-${id})"/>
    ${skyView(night)}
    <path d="M0 78h300v80H0z" fill="${night ? '#172951' : '#31334b'}"/>
    <g stroke="${night ? '#334576' : '#5a4f5c'}" fill="none" stroke-width=".8">
    ${drawN(12, (j) => `<path d="M${j * 45 - 150} 158l145-80 M${j * 52 - 160} 78l239 80"/>`)}
    </g>
    <path d="M13 115L68 82 291 110 236 145z" stroke="#8690b1" stroke-width="2" fill="#0b182c"/>
    <path d="M13 116l223 30 55-35v5l-55 36-223-30z" fill="#516484"/>
    <g transform="translate(35 0) scale(${scale} 1) translate(-35 0)">
    ${drawN(racks, (j) => {
      const x = 35 + j * 57,
        y = 24 + j * 7.5 * scale,
        n = Math.max(0, Math.min(16, on - j * 16));
      return rackTower(x, y, n, night, r.lab && r.rented && j>=Math.ceil(racks*r.owned/(r.owned+r.rented)));
    })}
    </g>
    ${drawN(racks, (j) => {
      const x = 35 + (19 + j * 57) * scale,
        y = 110 + j * 7.5 * scale;
      const d = `M${x - (j < 2 ? 45 : 34)} 161V${y + 22}L${x} ${y}`;
      return `<path d="${d}" stroke="#607390" fill="none" stroke-width="3"/>
        ${
          on > j * 16
            ? `<path d="${d}" stroke="${wire}" fill="none" stroke-width="2"/>
        <path class="data-pulse" d="${d}" style="animation-delay:-${j * 0.33}s;animation-duration:${1.9 - load}s" fill="none" stroke="white" stroke-width="3"/>`
            : ''
        }`;
    })}
    ${r.lab && w.cloudHours>0 ? `<g transform="translate(214 10)">
      <rect x="0" y="0" width="79" height="23" fill="#142849" rx="7" stroke="#92bbfc"/>
      <path d="M9 15h13a4 4 0 0 0 -1 -8a6 6 0 0 0 -11 2a3 3 0 0 0 -1 6" fill="none" stroke="#c1dcff" stroke-width="1.5"/>
      <text x="29" y="15" font-size="11.5" font-weight="700" fill="#f3f7ff">+${Math.ceil(w.cloudHours/HOURS-1e-8)} GPU</text></g>`:''}
    </svg>`;
}

export function hallStatus(r, i) {
  const w = r.windows[i],
    count = r.owned + r.rented;
  const extra = Math.ceil(w.cloudHours / HOURS - 1e-8);
  const free = Math.floor(Math.max(0, 1 - ratio(w.base + w.held, w.capacity)) * count + 1e-8);
  if (w.loss >= 1 && r.serviceMode && r.month===1) return say(`Потери ${usd(w.loss)}`,`Lost ${usd(w.loss)}`);
  if (w.loss >= 1) return say(`Упущено $${num(w.loss)}`, `$${num(w.loss)} in lost revenue`);
  if (extra > 0) return say(`+${extra} GPU из облака`, `+${extra} cloud GPU${extra===1?'':'s'}`);
  if (free > 0) return say(`Свободно ${free} из ${count}`, `${free} of ${count} free`);
  if (w.held > 0) return say('Остальное в резерве', 'Rest reserved');
  return say('Все GPU заняты', 'All GPUs busy');
}

function cloudLabel(r, i) {
  const w = r.windows[i], cost = (w.cloudHeld + w.cloudBuffer) * r.market.spot;
  return cost >= 1 ? say(`Резерв в облаке ${usd(cost)}`, `Cloud reserve ${usd(cost)}`) : '';
}

export function twinHall(r, id) {
  const tile = (
    i,
    title,
  ) => `<button type="button" class="hall" data-hall="${i}" aria-label="${title} · ${hallStatus(r, i)} · ${cloudLabel(r, i)} ${say('Управлять мощностями', 'Manage capacity')}">
    <span class="hall-time">${title}<span>${i === 2 ? '12–18' : '00–06'} ↗</span></span>
    ${hallScene(r, i, id + i)}
    <strong class="${r.windows[i].loss >= 1 ? 'down' : ''}">${hallStatus(r, i)}
      ${cloudLabel(r, i) ? `<small class="spare-price">${cloudLabel(r, i)}</small>` : ''}</strong>
  </button>`;
  return `<div class="twin">${tile(2, say('Днём', 'Day'))}${tile(0, say('Ночью', 'Night'))}</div>`;
}

export function loadSwitch(r) {
  const v = r.d.night;
  return `<div class="switchboard" style="--power:${(v / 45) * 100}%">
    <div class="link-wire"></div>
    <input type="range" min="0" max="45" step="15" value="${v}" aria-label="${t('night')}" aria-valuetext="${v}%" id="shift-work">
    <div class="stops" data-policy="night">${OPTIONS.night.map((n) => `<button type="button" aria-pressed="${n === v}" data-policy-value="${n}">${n ? n + '%' : say('Без скидки', 'No discount')}</button>`).join('')}</div>
  </div>`;
}

export function roomDetails(r, i) {
  const w = r.windows[i],
    m = r.market;
  const split = (name, hours) => `<div class="between"><span>${name} · ${num(hours, 1)} ${say('ч','h')}</span><b>${usd(hours * m.spot)}</b></div>`;
  return `<div class="room-view">${hallScene(r, i, 'detail')}</div>
  <div class="row">${[0, 1, 2, 3].map((j) => `<button type="button" class="btn small ${j === i ? 'primary' : ''}" data-hall="${j}">${['00–06', '06–12', '12–18', '18–24'][j]}</button>`).join('')}</div>
  <div class="between"><b>${hallStatus(r, i)}</b><span>${say('Занято', 'Busy')} ${rateText(ratio(w.base, w.capacity), 0)}</span></div>
  <div class="cloud-detail">
    <div class="between"><b>${say('Облако · сумма за месяц в этом окне', 'Monthly cloud cost for this time slot')}</b><b>${usd(w.paidHours*m.spot)}</b></div>
    ${split(say('Вычисления','Compute'),w.cloudHours)}
    ${split(say('Защита от очередей','Queue buffer'),w.cloudBuffer)}
    ${w.cloudHeld > 0 ? split(say('Резерв по контракту','Unused contract capacity'),w.cloudHeld) : ''}
    <div class="fine">${num(w.paidHours,1)} ${say('ч','h')} × $${num(m.spot,2)} · ${say('Готовность за месяц','Monthly standby fee')} ${usd(r.standby)}</div>
  </div>
  <div class="fine">${say(`Свои GPU — ${r.owned}, в аренде — ${r.rented}.`, `${r.owned} owned GPUs, ${r.rented} leased.`)}</div>`;
}

// A physical rack holds eight cards at launch. Later blocks are scaled
// together so the two ownership types stay visually distinct.
export function fleetDrawing(r) {
  const size=Math.max(8,8*Math.ceil((r.owned+r.rented)/80));
  const owned=Math.ceil(r.owned/size), count=owned+Math.ceil(r.rented/size);
  const n=drawN(count,i=>{
    const j=i<owned?i:i-owned;
    const capacity=i<owned?r.owned:r.rented;
    const active=Math.ceil(Math.min(size,capacity-j*size)*16/size);
    return rackTower(i*59,0,active,true,i>=owned);
  });
  return `<svg class="fleet-drawing" viewBox="0 0 270 58" aria-hidden="true">
    <g transform="translate(6 7) scale(${Math.min(.5,254/(count*59))} .49)">${n}</g>
    <path d="M3 56H267" stroke="#435676" stroke-dasharray="3 4"/></svg>`;
}
