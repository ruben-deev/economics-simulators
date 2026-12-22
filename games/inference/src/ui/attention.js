// Observe the inherited plan before testing any alternatives. An observation
// is a reason to compare two levers, not a prediction of which one will win.
import { totalOf } from '../model/config.js';
import { materialChange } from '../model/analysis.js';

export function businessQuestion(s,r,regular,available) {
  const last=s.history.at(-1), n=r.month;
  const question=(issue,...keys)=>{
    const [primary,secondary=null]=[...new Set(keys)].filter(available);
    return {issue,primary,secondary};
  };
  if (!last) return question('opening','burst','night');
  const bill=x=>x.cloudCost+x.standby;
  const price = (r.promptBill>=r.outputBill) ? 'input' : 'output';
  const event=materialChange(s.history.at(-2),last);
  const due = totalOf(s.leases,x=>x.end===n ? x.units : 0);
  const spare = r.utilization<.85 && r.loss<1;
  const ready = k => s.projects.some(x=>x.start===n && x.name===k);
  // Payment deadlines and contract expirations cannot be put off.
  if(r.cash<150000 && s.debt<2400000)
    return question('cash','loan',r.d.sales?'sales':'billing');
  if (n<=5) return question('opening',regular,...(n===2?['burst','night']:[]));
  if (due && !s.serviceMode) return question('due','rent',spare?'sales':'burst');
  if (event && last.filled<s.history.at(-2).filled*.8 && spare)
    return question('lost',price,'project','portfolio');
  if (r.market.models.includes(n) && r.generation<r.market.version && n<=34)
    return question('release','project','portfolio','billing');
  if (ready('cache')) return question('cache','caching','input');
  if (ready('quant')) return question('quant','compression','portfolio');
  const before = s.history.at(-2);
  const expensive = x=>bill(x)>=x.rentCost && bill(x)>.12*x.revenue;
  const exposed = x=>x.loss>0 && x.loss>.03*x.revenue;
  const transit = r.pendingUnits>0;
  if (transit && (exposed(r) || expensive(r)) && last.d.buy)
    return question('transit','burst','night');
  // A ladder of small leases must not drown out a price shock or a model launch.
  // Show the deadline in the plan even when it isn't the central decision.
  const expiring = totalOf(s.leases,x=>x.end===n+1?x.units:0);
  if (expiring && !transit && n<=34 && (!s.serviceMode ||
      (expiring>=.25*(r.owned+r.rented) && !due && !r.market.releases.includes(n))))
    return question('lead','buy','rent');
  // A large recurring cloud invoice exposes the duration of a commitment.
  if (expensive(r) && !transit && n<=34 &&
      (!expensive(last) || !expensive(before) || bill(r)>1.3*bill(last) || n===6))
    return question('fleet','buy','rent');
  if (exposed(r) && (!exposed(last) || r.loss>1.3*last.loss || !exposed(before))) {
    if (r.windows[0].base < .8*r.capacity && r.windows[2].loss>0)
      return question('peak','burst','night');
    return question('queue','rent',price);
  }
  if (r.market.industry.checks!==last.market.industry.checks)
    return question('checks','billing','portfolio');
  if (r.market.releases.includes(n) && n<=34 && !transit)
    return question('hardware','buy','rent');
  if (spare && last.utilization<.8 && r.d.sales===0 && r.filled>last.filled && (before.utilization>=.8 || last.filled<=before.filled))
    return question('growth','sales','deal','batchDeal');
  // Compare changes in quantities the player can see, measured in dollars.
  // This is turnover at stake, never a forecast of the gain from a policy.
  const signals = [
    [r.loss-last.loss,question('queue','burst','rent')],
    [bill(r)-bill(last),question('bill','night','project','burst')],
    [last.revenue-r.revenue,question('customers',price,'sales')],
    [r.credits-last.credits,question('wait','service','portfolio')],
    [r.batchDiscount-last.batchDiscount,question('batch','batchDeal','night')],
    [r.nightRebate-last.nightRebate,question('discount','night','burst')],
    [r.verification-last.verification,question('checks','billing','portfolio')],
  ];
  const [change,rising]=signals.sort((a,b)=>b[0]-a[0])[0];
  if(change>=Math.max(5000,.03*last.revenue)) return rising;
  if(spare && r.utilization<.65 && last.utilization>=.65) return question('idle','sales',price);
  // In a stable month there is no emergency. Offer another way to investigate
  // a standing issue (from the existing calendar), with no compulsory change.
  const companion={
    input:'output',output:'input',service:'burst',night:'batchDeal',batchDeal:'night',
    sales:'deal',deal:'sales',portfolio:'billing',billing:'portfolio',buy:'rent',rent:'buy',
    loan:'sales',burst:'night',project:'portfolio',compression:'portfolio',caching:'input',
  };
  if (transit && regular==='buy') return question('transit','night','burst');
  return question('review',regular,companion[regular],price,'service');
}
