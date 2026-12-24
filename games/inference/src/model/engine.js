import { windowAvg, windowGrowthStable, distressedSale } from '../../../../shared/valuation.js';
import { financeMiscRate } from '../../../../shared/finance.js';
import { infraCost, platformUpkeep } from '../../../../shared/upkeep.js';
import {
  SEGMENTS, mixedRoute,
  HOURS,
  START,
  POLICY,
  PROJECTS,
  SWITCHES,
  decisionsFor,
  ratio,
  cap,
  totalOf,
} from './config.js';
import { marketAt, marketRows, contractOffer, react } from './market.js';
import { footprint, siteTerms, channelCost, openingValue, traceReady, SEED_CAPITAL, CHANNELS } from './growth.js';
import { productReport } from './lab.js';
import { dispatch } from './work.js';

export function newService(seed = 'inference') {
  const pilot = createInitialState(seed);
  pilot.serviceMode = true;
  pilot.cash = SEED_CAPITAL - 8*31000;
  pilot.fleet[0].units=8;
  pilot.leases=[];
  Object.assign(pilot.policy,{burst:0,portfolio:0,dev:0,corp:0,agent:0});
  for (const k of ['dev','corp','agent']) pilot.base[CHANNELS[k].segment]=0;
  return pilot;
}
// A single shared node serving self-serve API traffic and offline jobs.
// The 10.0 pilot keeps its original book and customer eligibility rules.
export function newCloud(seed='inference') {
  const s=newService(seed);
  s.neo=true;
  delete s.policy.dev;
  s.policy.live=0;
  s.base=SEGMENTS.map(x=>['dev','bulk'].includes(x.id)?x.market*.105:0);
  return s;
}
export function newLab(seed='inference', legacy11=false) {
  const s=newCloud(seed);
  s.lab=true;
  if(legacy11) s.legacy11=true;
  s.policy.effort=0;
  return s;
}
// The new edition changes initial access, never the older rule sets.
export function newExchange(seed='inference') {
  return {...newLab(seed),exchange:true};
}

export function newFoundry(seed='inference') {
  return {...newExchange(seed),foundry:true};
}

// One deployment team. v13 freezes scope at the start of the order month.
// v14 certifies the whole accepted plan, including orders in transit.
// Preemption preserves completed work and any already committed checks.
export function newCampus(seed='inference'){
  return {...newFoundry(seed),campus:true};
}
export function integration(state,name,plan=state.policy,market=null,ahead=null){
  const n=state.month+1, tests=[];
  if(state.foundry){
    const traffic=state.history.slice(-3);
    const uses=k=>(state.campus && plan[k]) || traffic.some(r=>r.d[k]);
    const gpus=new Set([...state.fleet.filter(a=>state.campus||a.start<=n),...state.leases.filter(a=>a.end>=n)].map(a=>a.speed));
    if(state.campus && (plan.rent||plan.buy))gpus.add((market||marketAt(state.seed,n,true)).speed);
    const hybrid=(state.campus && mixedRoute(plan)) || traffic.some(r=>mixedRoute(r.d));
    if(gpus.size>1 && ['quant','draft','batch'].includes(name))tests.push('kernels');
    if(hybrid && ['quant','upgrade','draft'].includes(name))tests.push('routes');
    if(uses('live') && ['batch','upgrade','draft'].includes(name))tests.push('stream');
    if((uses('agent')||state.deal?.end>=n||(state.campus&&plan.deal)) && ['upgrade','cache','quant'].includes(name))tests.push('long');
  }
  if(state.campus){
    // Test the pair on the deployment that goes live second.
    const stack=k=>(ahead||state.projects.filter(p=>p.start<=n)).some(p=>p.name===k);
    // Precision calibration is tied to weights. A speculative decoder
    // also has to be paired with the specific target model.
    if(name==='upgrade' && stack('quant'))tests.push('weights');
    if(name==='upgrade' && stack('draft'))tests.push('pair');
    if((name==='draft'&&stack('quant'))||(name==='quant'&&stack('draft')))tests.push('precision');
  }
  const work=PROJECTS[name][1]+tests.length;
  const release=state.campus&&name==='upgrade' ? (market||marketAt(state.seed,n,true)).models[state.projects.filter(x=>x.name===name).length] : 0;
  // At least the final month of a migration requires published weights.
  return {tests,months:Math.max(work,release?release+1-n:0)};
}

// Add each new obligation once to unfinished work. A check on one
// deployment pushes everything behind it back by the same amount.
function certifyPending(state,projects,d,m,first){
  let shift=0;
  const queue=projects.filter(p=>p.start>m.month).sort((a,b)=>a.start-b.start);
  for(const p of queue){
    const ahead=state.projects.filter(job=>job.start<p.start);
    if(first)ahead.push({name:first});
    const tests=integration(state,p.name,d,m,ahead).tests;
    // An interrupted integration must be validated on the replacement weights.
    if(first==='upgrade'&&p.name==='draft')tests.push('pair');
    if(first==='upgrade'&&p.name==='quant')tests.push('weights');
    const added=tests.filter(k=>!p.tests.includes(k));
    shift+=added.length;
    if(shift)projects[projects.indexOf(p)]={...p,start:p.start+shift,tests:p.tests.concat(added)};
  }
}

export function createInitialState(seed = 'inference') {
  if (typeof seed==='object') return seed.campus ? newCampus(seed.seed) : seed.foundry ? newFoundry(seed.seed) : seed.exchange ? newExchange(seed.seed) : seed.lab ? newLab(seed.seed,seed.legacy11) : seed.neo ? newCloud(seed.seed) : seed.serviceMode ? newService(seed.seed) : createInitialState(seed.seed);
  return {
    seed,
    month: 0,
    cash: START - 32 * 31000,
    debt: 0,
    receivable: [0, 0],
    policy: { ...POLICY },
    fleet: [{ units: 32, speed: 1, cost: 31000, gen: 0, start: 1 }],
    leases: [{ units: 32, speed: 1, rate: 1.98, end: 6 }],
    projects: [],
    deal: null,
    reputation: SEGMENTS.map(() => 1),
    base: SEGMENTS.map((s) => s.market * 0.21),
    prices: SEGMENTS.map(() => 1),
    rivals: [0.94, 1.14].map((price) => ({
      capacity: 62000,
      cash: 650000,
      profit: 0,
      invest: 0,
      price,
      efficiency: 1,
      util: 0,
      reputation: 1,
    })),
    history: [],
    done: false,
  };
}

export function projectAvailable(state, name, market) {
  if(state.foundry && name==='upgrade' && state.projects.some(x=>x.name===name && x.start>state.month+1))return false;
  if (!traceReady(state,name)) return false;
  if(state.campus && name==='upgrade'){
    const release=market.models[state.projects.filter(p=>p.name===name).length];
    return !!release && release<=market.month+(state.atlas?0:3);
  }
  return name === 'upgrade'
    ? market.version > totalOf(state.projects, (x) => Number(x.name === name))
    : !state.projects.some((x) => x.name === name);
}

function inventory(plant,month){
  const banks=[];
  for(const [type,items] of [plant.fleet.filter(a=>a.start<=month),plant.leases,plant.fleet.filter(a=>a.start>month)].entries()){
    for(const a of items){
      const gen=a.speed>2?3:a.speed>1?2:1, date=type===2?a.start:0;
      const bank=banks.find(x=>x.type===type&&x.gen===gen&&x.date===date);
      if(bank)bank.units+=a.units;
      else banks.push({type,gen,date,units:a.units});
    }
  }
  return banks;
}

function machines(state, d, m) {
  const t = m.month;
  const fleet = state.fleet.slice();
  if (d.buy) fleet.push({ units: d.buy, speed: m.speed, gen: m.gen, cost: m.unit, start: t + 2 });
  const leases = state.leases.filter((x) => x.end >= t);
  if (d.rent) leases.push({ units: d.rent, speed: m.speed, rate: m.rent, end: t + 11 });
  const active = fleet.filter((x) => x.start <= t);
  const own = totalOf(active, (x) => x.units),
    rented = totalOf(leases, (x) => x.units);
  const ownEq = totalOf(active, (x) => x.units * x.speed);
  const capacity = (ownEq + totalOf(leases, (x) => x.units * x.speed)) * HOURS;
  const rentCost = totalOf(leases, (x) => x.rate * x.units * 4 * HOURS);
  const dep = totalOf(active, (x) => (t - x.start < 36 ? (x.units * x.cost) / 36 : 0));
  const book = totalOf(fleet, (x) => x.units * x.cost * cap(1 - (t - x.start + 1) / 36, 0, 1));
  // A paid, transferable order is an asset, not productive capacity.
  // Mark it to the cheaper of invoice and equivalent replacement, net
  // of 6% assignment costs and the time remaining before delivery.
  const pipeline = fleet.filter((x) => x.start > t);
  const pendingCost = totalOf(pipeline, (x) => x.units * x.cost);
  const pendingUnits = totalOf(pipeline, (x) => x.units);
  const pendingValue = totalOf(
    pipeline,
    (x) =>
      (x.units * Math.min(x.cost, (m.unit * x.speed) / m.speed) * 0.94) / (1 + 0.16 / 12) ** (x.start - t),
  );
  const salvage = totalOf(
    active,
    (x) =>
      x.units *
      Math.min(x.cost, (m.unit * x.speed) / m.speed) *
      cap(0.84 - (t - x.start + 1) * 0.021, 0.06, 0.86),
  );
  // Credit only the part of a newly commissioned asset that has not yet
  // contributed to the earnings sample. On resale use the fleet price alone.
  const rampValue = totalOf(active, (x) => {
    const age = t - x.start + 1;
    const coverage = (n) => Math.min(1, age / Math.min(n, t));
    const missing = 1 - (coverage(6) + coverage(12)) / 2;
    return x.units * Math.min(x.cost, (m.unit * x.speed) / m.speed) * 0.94 * missing;
  });
  const overhang = totalOf(
    leases,
    (x) => Math.max(0, x.rate - (m.rent * x.speed) / m.speed) * 720 * x.units * (x.end - t),
  );
  return {
    fleet,
    leases,
    own,
    rented,
    ownEq,
    capacity,
    rentCost,
    dep,
    book,
    pendingCost,
    pendingUnits,
    pendingValue,
    rampValue,
    salvage,
    overhang,
  };
}

// Representative day repeated over the month. Batch jobs keep their
// tariff and intake window. Only their execution may move, up to 18 h.
// Fill native slots first, then defer into spare installed capacity,
// then use available cloud hours before the 24 h deadline.
export function scheduleBatch(rows, capacity, extra, service) {
  const flex = rows.filter((x) => x.batch);
  if (!flex.length) return rows;
  const jobs = rows.filter((x) => !x.batch);
  const used = [0, 1, 2, 3].map((w) => {
    const a = dispatch(
      jobs.filter((x) => x.w === w),
      capacity,
      extra,
      service,
    );
    return a.used + a.held;
  });
  const left = flex.map((x) => x.want);
  for (const limit of [capacity, capacity + extra]) {
    for (let lag = 0; lag < 4; lag++) {
      flex.forEach((row, i) => {
        const slot = (row.w + lag) % 4;
        const want = Math.max(0, Math.min(left[i], limit - used[slot]));
        if (!want) return;
        jobs.push({ ...row, slot, lag, want,...(row.kind&&{removed:row.removed*ratio(want,row.want)}), tasks: row.tasks * ratio(want, row.want) });
        used[slot] += want;
        left[i] -= want;
      });
    }
  }
  flex.forEach((row, i) => {
    if (left[i] > 1e-8) jobs.push({ ...row, want: left[i],...(row.kind&&{removed:row.removed*ratio(left[i],row.want)}), tasks: row.tasks * ratio(left[i], row.want) });
  });
  return jobs;
}

// Shares measure incoming orders, not completions. A chain counts once.
// Unplaced work (including latent, self-hosted and idle) stays in the
// residual. Remove displaced calls before including the new cohorts.
function orderBook(o,part,q,tasks){
  const awards=o.awards||[];
  const displaced=totalOf(awards,x=>x.displaced);
  const contract=totalOf(part,x=>x.reserved?x.tasks:0);
  const pool=q.volume-displaced+totalOf(awards,x=>x.pool)+Math.max(0,contract-o.contracted);
  const rivals=o.rivals.map((n,j)=>n+totalOf(awards,x=>x.rivals[j]));
  const profile=part.filter(x=>x.filled>0).map(x=>({
    kind:x.kind||'api',
    reserved:!!x.reserved, count:x.filled, mix:x.mix||0, night:!x.w,
    bill:x.bill, work:x.used, cm:x.revenue-x.variable
  }));
  return {profile,repeat:o.repeat,pool,rivals,other:pool-tasks-rivals[0]-rivals[1],
    migrated:totalOf(awards,x=>x.ownLost),displaced,
    products:awards.map(x=>({kind:x.kind,steps:x.steps,pool:x.pool,won:x.won,rivals:x.rivals}))};
}

// Preserve the two fee components after discounts, before SLA credits.
// Contracts have a fixed quote and do not belong in the tariff comparison.
function tariffSample(rows){
  const spot=rows.filter(x=>!x.reserved);
  const sum=f=>totalOf(spot,f);
  const gross=sum(x=>x.bill*x.filled);
  const input=sum(x=>x.bill*x.filled*ratio(x.u.promptBill-x.u.cacheDiscount,x.u.bill));
  return {gross,input,output:gross-input,tokens:sum(x=>x.filled*(x.u.input+x.u.output)),
    credits:sum(x=>x.credits),cost:sum(x=>x.variable)};
}

function produce(state, d, m, plant, deal, tech, generation) {
  const { rows: requested, offers } = marketRows(state, m, d, tech, generation, deal);
  const rows = scheduleBatch(requested, plant.capacity, d.burst * HOURS * m.speed, d.service);
  const windows = [0, 1, 2, 3].map((w) => {
    const group = rows.filter((x) => (x.slot ?? x.w) === w);
    const a = dispatch(group, plant.capacity, d.burst * HOURS * m.speed, d.service, d.protect);
    // Physical load by execution window, after deferral and admission.
    // Demand that did not fit stays in its original window.
    if(state.exchange) a.mix=SEGMENTS.map((_,i)=>totalOf(group,x=>x.i===i?x.used:0));
    if(state.campus){
      a.asked=SEGMENTS.map((_,i)=>totalOf(group,x=>x.i===i?x.want:0));
      a.chain=totalOf(group,x=>x.kind==='chain'?x.used:0);
    }
    const fraction = ratio(a.base, a.capacity);
    a.baseHours = (plant.own + plant.rented) * HOURS * fraction;
    a.ownHours = plant.own * HOURS * fraction;
    a.cloudHours = a.burst / m.speed;
    a.paidHours = (a.provisioned - a.capacity) / m.speed;
    // Productive hours use the fleet first. Attribute any extra capacity
    // to the contractual hold before counting warm queue headroom.
    a.cloudHeld = Math.min(a.held / m.speed, Math.max(0, a.paidHours - a.cloudHours));
    a.cloudBuffer = Math.max(0, a.paidHours - a.cloudHours - a.cloudHeld);
    a.loss = 0;
    for (const x of group) {
      x.filled = x.tasks * ratio(x.used, x.want);
      x.delay = (x.lag || 0) * 6 * 3600000 + x.u.latency + a.wait + (tech.batch ? 90 : 0);
      x.breach = x.batch ? 0 : cap((x.delay / (x.sla || SEGMENTS[x.i].sla) - 0.78) * 0.42, 0, 0.85);
      x.successes = x.filled * x.u.success;
      x.credits =
        x.filled * x.bill * x.breach * (x.reserved ? 0.78 : 0.18) +
        (x.reserved ? (x.tasks - x.filled) * x.bill * 0.5 : 0);
      x.revenue = x.filled * x.bill + (x.minimum || 0) * ratio(x.held, x.hold) - x.credits;
      x.loss = (x.tasks - x.filled) * x.bill;
      a.loss += x.loss;
      x.hours = (a.baseHours + a.cloudHours) * ratio(x.used, a.used);
      x.network = infraCost(x.filled * x.u.requests, 63);
      x.processing = Math.max(x.revenue, 0) * financeMiscRate({ miscRateBase: 0.048, miscRateCut: 0.016 });
      x.verification = (d.billing && !x.reserved ? x.filled * x.mix * offers[x.i].checkCost : 0) + (x.check||0)*x.filled;
      x.variable =
        x.verification +
        ratio(x.used, a.used) * (a.paidHours * m.spot + a.ownHours * 0.78 * m.power) +
        x.network +
        x.processing;
    }
    if(state.campus){
      a.lost=SEGMENTS.map((_,i)=>totalOf(group,x=>x.i===i?x.loss:0));
      a.deferred=totalOf(group,x=>x.lag?x.filled:0);
    }
    return a;
  });
  const segments = SEGMENTS.map((s, i) => {
    const part = rows.filter((x) => x.i === i);
    const sum = (fn) => totalOf(part, fn);
    const tasks = sum((x) => x.tasks),
      filled = sum((x) => x.filled),
      requests = sum((x) => x.filled * x.u.requests);
    const success = sum((x) => x.successes),
      hours = sum((x) => x.hours);
    const revenue = sum((x) => x.revenue),
      variable = sum((x) => x.variable);
    const bad = ratio(
      sum((x) => x.breach * x.filled),
      filled,
    );
    const quality = ratio(success, tasks) * (1 - bad * 0.64);
    const rep = cap(state.reputation[i] * 0.69 + (0.31 * quality) / 0.92, 0.18, 1.12);
    const conversion = ratio(filled, tasks);
    const next = offers[i].demand * conversion * (1 - 0.34 * bad);
    return {
      id: s.id,
      ...(state.atlas && {book: orderBook(offers[i],part,m.rows[i],tasks)}),
      tasks,
      filled,
      requests,
      success,
      hours,
      revenue,
      variable,
      cm: revenue - variable,
      // Keep the same memory horizon while closed. With no service
      // observations the quality signal fades towards the initial prior.
      rep: state.atlas && d[s.id]===0 ? 1+.69*(state.reputation[i]-1)
        : state.serviceMode && !tasks ? state.reputation[i] : rep,
      next,
      bad,
      attempts: ratio(requests, filled),
      unit: offers[i].u,
      tokenPerSuccess: offers[i].tokenPerSuccess,
      outcomePerSuccess: offers[i].u.successFee,
      verification: sum((x) => x.verification),
      verifiable: offers[i].verifiable,
      resultShare: offers[i].resultShare,
      checked: sum((x) => (x.reserved ? 0 : x.filled * x.mix)),
      checkCost: offers[i].checkCost,
      ttft: ratio(
        sum((x) => x.filled * x.delay),
        filled,
      ),
      loss: sum((x) => x.loss),
      price: offers[i].price,
      qualifies: offers[i].qualifies,
      coverage: offers[i].coverage,
      build: offers[i].build,
      hostCost: offers[i].hostCost,
      credits: sum((x) => x.credits),
      input: sum((x) => x.filled * x.u.input),
      output: sum((x) => x.filled * x.u.output),
      retries: state.lab ? sum(x=>x.filled*x.u.retry) : requests - filled,
      fallback: sum((x) => x.filled * x.u.fallback),
      prefill: sum((x) => x.filled * x.u.prefill * x.factor),
      decode: sum((x) => x.filled * x.u.decode * x.factor),
      organic: offers[i].base,
      moved: offers[i].moved,
      added: offers[i].added,
    };
  });
  const sum = (k) => totalOf(segments, (x) => x[k]);
  const all = {};
  for (const k of [
    'tasks',
    'filled',
    'requests',
    'success',
    'revenue',
    'variable',
    'verification',
    'checked',
    'cm',
    'loss',
    'input',
    'output',
    'hours',
    'credits',
    'organic',
    'moved',
    'added',
    'prefill',
    'decode',
    'retries',
    'fallback',
  ])
    all[k] = sum(k);
  const utilization = ratio(
    totalOf(windows, (x) => x.base),
    plant.capacity * 4,
  );
  const cloud = totalOf(windows, (x) => x.paidHours);
  const kWh = plant.own * 720 * 0.34 + totalOf(windows, (x) => x.ownHours) * 0.78;
  return {
    ...all,
    ...(state.lab && {products:productReport(rows)}),
    ...(state.atlas && {sample:tariffSample(rows),quotes:state.rivals.map(r=>r.price)}),
    utilization,
    verifiable: ratio(
      totalOf(m.rows, (x) => x.volume * x.verifiable),
      totalOf(m.rows, (x) => x.volume),
    ),
    cloud,
    cloudCost: cloud * m.spot,
    cloudWorkCost: totalOf(windows, w => w.cloudHours) * m.spot,
    cloudHeldCost: totalOf(windows, w => w.cloudHeld) * m.spot,
    cloudBufferCost: totalOf(windows, w => w.cloudBuffer) * m.spot,
    promptBill: totalOf(rows, (x) => (x.reserved ? 0 : x.u.promptBill * x.filled)),
    outputBill: totalOf(rows, (x) => (x.reserved ? 0 : x.u.outputBill * x.filled)),
    cacheDiscount: totalOf(rows, (x) => (x.reserved ? 0 : x.u.cacheDiscount * x.filled)),
    contractBill: totalOf(rows, (x) => (x.reserved ? x.revenue + x.credits : 0)),
    batchDiscount: totalOf(rows, (x) => (x.batch ? (x.u.bill * x.filled * d.batchDeal) / 100 : 0)),
    network: totalOf(rows, (x) => x.network),
    processing: totalOf(rows, (x) => x.processing),
    energyUse: totalOf(windows, (x) => x.ownHours) * 0.78 * m.power,
    kWh,
    windows,
    segments,
    batchShift: totalOf(rows, (x) => (x.lag ? x.filled : 0)),
    batchWait: ratio(
      totalOf(rows, (x) => (x.lag || 0) * 6 * x.filled),
      totalOf(rows, (x) => (x.batch ? x.filled : 0)),
    ),
    contractWork: totalOf(rows, (x) => (x.reserved ? x.tasks : 0)),
    held: totalOf(windows, (x) => x.held),
    contractRevenue: totalOf(rows, (x) => (x.reserved ? x.revenue : 0)),
    cannibalized: totalOf(rows, (x) => {
      if (x.w !== 0 || x.reserved) return 0;
      const o = offers[x.i];
      const rebate = x.u.bill * (x.batch ? 1 - d.batchDeal / 100 : 1) - x.bill;
      return rebate * x.filled * (x.kind?1:ratio(o.base + o.moved, o.base + o.moved + o.added));
    }),
    nightRebate: totalOf(rows, (x) =>
      x.w === 0 && !x.reserved ? x.filled * (x.u.bill * (x.batch ? 1 - d.batchDeal / 100 : 1) - x.bill) : 0,
    ),
    nightSold: totalOf(rows, (x) => (x.w === 0 && !x.reserved ? x.filled : 0)),
    dayRejected: totalOf(rows, (x) => (x.w !== 0 && !x.reserved ? x.tasks - x.filled : 0)),
    daySold: totalOf(rows, (x) => (x.w !== 0 && !x.reserved ? x.filled : 0)),
    rivals: react(state.rivals, offers, m),
  };
}

// Blend run rate with a full year of evidence. A weak comparison period
// cannot raise the multiple. Sales growth remains a diagnostic only.
export function valuation(history, r) {
  const recentEBIT = windowAvg(history, 6, (x) => x.ebit);
  const annualEBIT = windowAvg(history, 12, (x) => x.ebit);
  const margin = (recentEBIT + annualEBIT) / 2;
  const growth = cap(
    windowGrowthStable(history, 3, (x) => x.revenue, 0),
    -0.35,
    0.35,
  );
  const multiple = 1 / 0.16;
  const operating = Math.max(0, margin) * 0.79 * 12 * multiple;
  // Build a six-month earnings record before paying the full multiple.
  // At opening, the only observable valuation is the invested capital.
  const evidence = Math.min(1, history.length / 6);
  const activeBook = r.book - r.pendingCost;
  const franchise = (1 - evidence) * activeBook + evidence * (operating + r.rampValue);
  const ev = Math.max(r.salvage, franchise) + r.pendingValue - r.overhang;
  const net = r.cash + r.ar - r.debt;
  const equityValue = r.cash < 0 ? distressedSale(Math.max(0, ev), 0) + net : Math.max(0, ev + net);
  return {
    ev,
    equityValue: Math.max(0, equityValue),
    multiple,
    operating,
    evidence,
    growth,
    margin,
    recentEBIT,
    annualEBIT,
    franchise,
  };
}

// Commitments and technical settings are deterministic. This function
// never clears customer orders, runs dispatch, or reacts for competitors.
export function preparePlant(state, input = {}, forecast = true, sample) {
  if (state.done) throw new RangeError('Closed run');
  const d = decisionsFor(state, input);
  const month = state.month + 1;
  const m = marketAt(state.seed, month, forecast,sample);
  if(state.atlas)m.atlas=true;
  // The leased pool includes hosting. Only owned hardware uses our
  // colocation slots, never an externally rented or on-demand GPU.
  if(state.neo) m.rent=m.rent*siteTerms(state.seed).leaseFactor+136/720;
  if(state.lab){
    // Cost of a new three-year fleet financed at 16% on average 60%
    // outstanding principal, one full cabinet and typical electricity.
    const host=siteTerms(state.seed).rate;
    const floor=m.unit*(1/36+.16*.6/12)/720 + host/720 + .8*m.power;
    m.rent=Math.max(m.rent,floor);
  }
  const p = machines(state, d, m);
  const projects = state.projects.slice();
  const project = Object.keys(PROJECTS)[d.project - 1];
  const accepted=project && projectAvailable(state, project, m);
  if(state.campus)certifyPending(state,projects,d,m,accepted?project:null);
  let research = 0;
  if (accepted) {
    const [cost] = PROJECTS[project];
    const scope=integration(state,project,d,m);
    const time=scope.months;
    if(state.foundry) for(let j=0;j<projects.length;j++){
      const running=projects[j];
      if(running.start>month)projects[j]={...running,start:running.start+time};
    }
    projects.push({ name: project, start: month + time, ...(state.foundry && {ordered:month}), ...(state.campus && {tests:scope.tests}) });
    research = cost;
  } else d.project = 0;
  const ready = projects.filter((x) => x.start <= month);
  const tech = Object.fromEntries(ready.map((x) => [x.name, true]));
  for (const [k, name] of Object.entries(SWITCHES)) {
    if (!d[k]) tech[name] = false;
  }
  const generation = ready.filter((x) => x.name === 'upgrade').length;
  const upkeep = totalOf(ready, (x) =>
    platformUpkeep(PROJECTS[x.name][0], PROJECTS[x.name][2] / PROJECTS[x.name][0]),
  );
  let deal = state.deal && state.deal.end >= month ? state.deal : null;
  if (deal) d.deal = 0;
  if (d.deal) deal = contractOffer(m, d.deal);

  const standby = d.burst * m.spot * 720 * 0.047;
  const contractSupport=state.lab && deal && !d.corp ? CHANNELS.corp.cost*.6 : 0;
  const payroll = state.serviceMode ? channelCost(d)+contractSupport : 137000;
  const stack = [0, 11000, 0, 23500][d.portfolio] ||
    (state.atlas && mixedRoute(d) ? 23500 : 0);
  const site=state.neo?footprint(state.seed,p.own):null;
  const racks = site ? site.cost : (p.own + p.rented) * 136;
  const idlePower = p.own * 720 * 0.34 * m.power;
  const fixed = payroll + standby + stack + racks + idlePower;
  const commercial = [0, 26000, 39000][d.sales];
  const support = [0, 11500, 28500][d.service];
  return {month,d,m,p,projects,ready,research,tech,generation,upkeep,deal,standby,contractSupport,
    payroll,stack,site,racks,idlePower,fixed,commercial,support};
}

export function step(state,input={},forecast=false,sample){
  const {month,d,m,p,projects,ready,research,tech,generation,upkeep,deal,standby,contractSupport,
    payroll,stack,site,racks,idlePower,fixed,commercial,support}=preparePlant(state,input,forecast,sample);
  const business=produce(state,d,m,p,deal,tech,generation);
  const { revenue, cm, segments, variable, contractRevenue } = business;
  const ebitda = cm - fixed - commercial - support - upkeep - research - p.rentCost;
  const ebit = ebitda - p.dep;
  const loan = cap(d.loan, -state.debt, 2400000 - state.debt);
  const debt = state.debt + loan;
  const interest = debt * 0.01;
  const tax = Math.max(0, ebit - interest) * 0.21;
  const profit = ebit - interest - tax;
  // Reserved minimum is prepaid each month, net of any immediate refund.
  // Never borrow against future service. Excess volumes settle in 60 days.
  const reserveCash = deal?.guaranteed ? Math.min(0.9 * deal.fee, Math.max(0, contractRevenue)) : 0;
  const delayed = Math.max(0, segments[1].revenue - reserveCash);
  const receivable = [state.receivable[1] + Math.max(0, segments[3].revenue), delayed];
  const ar = receivable[0] + receivable[1];
  const deltaAR = ar - state.receivable[0] - state.receivable[1];
  const cfo = profit + p.dep - deltaAR;
  const capex = d.buy * m.unit;
  const fcf = cfo - capex;
  const cash = state.cash + fcf + loan;
  const roic = ratio(12 * (ebit - Math.max(0, ebit) * 0.21), p.book + ar);
  const report = {
    ...(state.campus && {campus:true,banks:inventory(p,month)}),
    ...(state.foundry && {foundry:true,schedule:projects}),
    ...(state.exchange && {exchange:true}),
    ...(state.serviceMode && {serviceMode:true}),
    ...(state.neo && {neo:true,site}),
    ...(state.lab && {lab:true,contractSupport,tech}),
    standby,
    payroll,
    stack,
    racks,
    idlePower,
    month,
    d,
    market: m,
    ...business,
    fixed,
    commercial,
    support,
    upkeep,
    research,
    ebitda,
    ebit,
    tax,
    loan,
    debt,
    interest,
    profit,
    cfo,
    capex,
    fcf,
    cash,
    roic,
    ar,
    deltaAR,
    reserveCash,
    owned: p.own,
    rented: p.rented,
    capacity: p.capacity,
    rentCost: p.rentCost,
    dep: p.dep,
    book: p.book,
    pendingUnits: p.pendingUnits,
    pendingCost: p.pendingCost,
    pendingValue: p.pendingValue,
    rampValue: p.rampValue,
    salvage: p.salvage,
    overhang: p.overhang,
    generation,
    compressionReady: ready.some((x) => x.name === 'quant'),
    cacheReady: ready.some((x) => x.name === 'cache'),
    deal,
    contractRevenue,
    costPerMillion: ratio(
      variable + p.rentCost + p.dep + p.own * 720 * 0.34 * m.power + (state.lab?racks+standby:0),
      business.input + business.output,
    ),
    costPerSuccess: ratio(revenue - ebit, business.success * 1e6),
    revenueHour: ratio(revenue, business.hours),
    cmHour: ratio(cm, business.hours),
  };
  const history = state.history.concat(report);
  Object.assign(report, valuation(history, report));
  const policy = Object.fromEntries(Object.keys(state.policy).map((k) => [k, d[k]]));
  return {
    report,
    state: {
      ...(state.atlas && {atlas:true}),
      ...(state.campus && {campus:true}),
      ...(state.foundry && {foundry:true}),
      ...(state.exchange && {exchange:true}),
      ...(state.serviceMode && {serviceMode:true}),
      ...(state.neo && {neo:true}),
      ...(state.lab && {lab:true}),
      ...(state.legacy11 && {legacy11:true}),
      seed: state.seed,
      month,
      cash,
      debt,
      receivable,
      policy,
      fleet: p.fleet,
      leases: p.leases,
      projects,
      deal,
      rivals: business.rivals,
      base: segments.map((x) => x.next),
      prices: segments.map((x) => x.price),
      reputation: segments.map((x) => x.rep),
      history,
      done: cash < 0 || month >= 36,
    },
  };
}

export function finalScore(state) {
  const r = state.history[state.month - 1];
  return {
    equityValue: r ? r.equityValue : openingValue(state),
    bankrupt: state.cash < 0 && !r.equityValue,
    sold: state.cash < 0 && r.equityValue > 0,
  };
}
