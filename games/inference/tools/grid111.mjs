// Exhaustive one-period check. No access to the realized M30 market.
import { control } from './lab-strategies.mjs';
import { newLab, step } from '../src/model/engine.js';
import { optionsFor } from '../src/model/config.js';
for (const seed of process.argv.slice(2)) {
  let s=newLab(seed);
  while (s.month<29 && !s.done) s=step(s,control(s.month+1)).state;
  if (s.done) continue;
  const best={};
  let plans=0;
  for (const agent of [1,3,6])
    for (const input of optionsFor('input',s))
      for (const output of optionsFor('output',s))
        for (const portfolio of optionsFor('portfolio',s))
          for (const billing of [0,1])
            for (const burst of optionsFor('burst',s)){
              const trial={input,output,portfolio,billing,agent,burst,effort:256};
              const r=step(s,trial,true).report;
              plans++;
              if(r.cash>=0 && (!best[agent]||best[agent].profit<r.profit))
                best[agent]={...trial,profit:r.profit};
            }
  console.log(JSON.stringify({seed,plans,best}));
}
