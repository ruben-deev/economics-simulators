// From the repository root. No web server or live analytics. AUDIT_DIR holds screenshots.
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { replay, exportRun } from '../src/model/analysis.js';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const dir = process.env.AUDIT_DIR || '/tmp/inference-layout';
await mkdir(dir,{recursive:true});
const site = 'https://simulator.test';
const dims = [[360,740],[1366,768],[320,640],[375,667],[390,844],[412,915],[768,1024],[884,768],[1280,720],[1440,900],[1920,1080],[2560,1080]];
const seed = '2026-w52';
const moves = Object.assign(Array(36).fill({}),{
  0:{night:30},1:{burst:24},6:{rent:32},11:{project:2,sales:2},18:{rent:32},27:{output:35}
});
const prefix = n => replay(seed,moves.slice(0,n));
const saved = s => ({log:exportRun(s),guided:true,intro:false});
const end = saved(prefix(36));
const other = replay(seed,Object.assign(moves.slice(),{9:{project:5}}));
assert.equal(Math.round(other.history.at(-1).equityValue),3554523);
assert.equal(Math.round(prefix(36).history.at(-1).equityValue),2187454);
const retry = {...saved(other),retry:{origin:end.log,suggested:exportRun(other),month:10,submitted:false}};
const errors=[], report=[];
const browser = await chromium.launch({executablePath:process.env.CHROME_BIN});
try {
  for (const [width,height] of dims) {
    if(process.env.WIDTHS && !process.env.WIDTHS.split(',').includes(String(width))) continue;
    for (const lang of ['ru','en']) {
      const p=await browser.newPage({locale:lang,hasTouch:width<1000,viewport:{width,height},serviceWorkers:'block'});
      p.setDefaultTimeout(7500);
      p.on('pageerror',err=>errors.push(err.message));
      await p.route('**/*',route=>{
        const url=new URL(route.request().url());
        if(url.origin===site && /^\/(shared|games\/inference)\//.test(url.pathname))
          return route.fulfill({path:url.pathname.slice(1)+(url.pathname.endsWith('/')?'index.html':'')});
        if(url.hostname==='script.google.com') return route.fulfill({json:{ok:true,top:[],total:0},headers:{'access-control-allow-origin':'*'}});
        return route.abort();
      });
      const snap=async label=>{
        await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
        const dims=await p.evaluate(()=>{
          const box=sel=>{
            const r=document.querySelector(sel)?.getBoundingClientRect();
            return r?.height?[Math.round(r.top),Math.round(r.bottom)]:null;
          };
          const targetHeights=selector=>Array.from(document.querySelectorAll(selector),node=>{
            const h=node.getBoundingClientRect().height;
            return h ? [node.className||node.tagName,h] : null;
          }).filter(Boolean);
          const targets=targetHeights('.receipt summary,.receipt .fact-link,.choice .stops button,.peak-tools button,.choice .forehead button,.choice .answers button,.turn-dock button,.choice select');
          const plan=document.querySelector('.plan-scroll');
          return {viewport:[innerWidth,innerHeight],over:Math.max(document.documentElement.scrollWidth-innerWidth,plan?plan.scrollWidth-plan.clientWidth:0),
            minTarget:targets.length?Math.min(...targets.map(t=>t[1])):null,small:targets.filter(t=>t[1]<39.9),topic:document.querySelector('.choice')?.dataset.current,
            question:box('.choice h2'),forecast:box('.outlook'),bar:box('.turn-dock'),controls:box('.forehead'),
            play:box('.turn-dock [data-action=play]'),start:box('[data-action=start]'),scroll:scrollY};
        });
        report.push({width,height,lang,label,...dims});
        await p.screenshot({path:`${dir}/${label}-${width}-${lang}.png`});
      };
      const load=async(state,selector='.choice')=>{
        await p.evaluate(s=>localStorage.setItem('inference-v9',JSON.stringify(s)),state);
        await p.reload();
        await p.waitForSelector(selector);
      };
      const url = site+'/games/inference/?classic=1&lang='+lang+'&code=';
      await p.goto(url+seed);
      await p.waitForSelector('.briefing');
      await snap('intro');
      const note=await p.locator('.opening-note').boundingBox();
      assert.ok(note && note.y+note.height<=height,JSON.stringify({note,width,lang}));
      const nav = await p.evaluate(()=>{
        const rect=action=>document.querySelector('.guide-nav [data-action='+action+']').getBoundingClientRect();
        const text=action=>{
          const range=document.createRange();
          range.selectNodeContents(document.querySelector('.guide-nav [data-action='+action+']'));
          return range.getBoundingClientRect();
        };
        return {height:rect('menu').height,width:rect('rules').width,gap:rect('rules').left-rect('menu').right,
          textGap:text('rules').left-text('menu').right,top:rect('menu').top};
      });
      assert.ok(nav.height>=40 && nav.width>=40 && nav.gap>=4 && nav.textGap>=20, JSON.stringify({width,lang,nav}));
      await p.click('.guide-nav [data-action=menu]');
      await p.waitForSelector('#seed');
      await p.click('[data-action=close]');
      await p.click('.guide-nav [data-action=rules]');
      await p.waitForSelector('.dialog');
      await p.click('[data-action=close]');
      await writeFile(`${dir}/nav-${width}-${lang}.json`,JSON.stringify(nav));
      await p.click('[data-action=start]');
      await snap('m1');
      assert.doesNotMatch(await p.innerText('.current-case'),/31[,.]6/);
      if(process.env.HEADER) {await p.close(); continue;}
      if (process.env.PLAY && width===360) {
        const tap=action=>p.tap('[data-action='+action+']');
        const choose=async(key,value)=>{
          if (await p.locator('.choice').getAttribute('data-current')!==key) {
            await tap('topics');
            await p.tap('[data-topic='+key+']');
          }
          const select=p.locator('#guide-choice');
          if(await select.count()) await select.selectOption(String(value));
          else await p.tap(`[data-policy="${key}"] [data-policy-value="${value}"]`);
        };
        const read=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('inference-v9')));
        // A new player follows the suggested topics. Preserve the time
        // horizon when the player opens Options in the following month.
        await choose('burst',24);
        assert.match(await p.innerText('.current-case h2'),/мощности хватает|covers forecast/);
        await p.tap('[data-drill=scenarios]');
        await p.tap('[data-measure=value]');
        await p.tap('[data-horizon="1"]');
        await p.tap('[data-sheet-close]');
        for (const [k,v] of [['burst',24],['night',15],['project',2],['billing',0],['rent',0]]) {
          assert.equal(await p.getAttribute('.choice','data-current'),k);
          if(k==='night') {
            await p.tap('[data-drill=scenarios]');
            for (const selector of ['[data-horizon="1"]','[data-measure=value]'])
              assert.equal(await p.getAttribute(selector,'aria-pressed'),'true');
            await p.tap('[data-sheet-close]');
          }
          if (v && k!=='burst') await choose(k,v);
          await snap('opening-'+k);
          await tap('play');
        }
        await p.tap('.receipt [data-investment=project3]');
        await p.waitForSelector('.right-column [data-pane=investments][aria-pressed=true]');
        await p.tap('.right-column [data-pane=scenarios]');
        await p.waitForSelector('.right-column [data-try]');
        await load(saved(prefix(0)));
        for(let i=0;i<36;i++) {
          for(const [key,val] of Object.entries(moves[i])) await choose(key,val);
          if(i===1){
            await p.reload();
            await p.waitForSelector('.choice');
            assert.equal((await read()).plan.burst,24);
            await tap('lang');
            await tap('lang');
          }
          if(i===23) {
            const log = await read();
            const old = {...log,log:JSON.stringify({...JSON.parse(log.log),version:'9.4.0'})};
            await load(old);
            assert.equal(JSON.parse((await read()).log).moves.length,23);
            const mobile=await p.context().newCDPSession(p);
            await mobile.send('Emulation.setSafeAreaInsetsOverride',{insets:{bottom:28,top:15}});
            await p.setViewportSize({width:360,height:650});
            await snap('browser-bars');
            await p.setViewportSize({width:740,height:360});
            await p.locator('.forehead').scrollIntoViewIfNeeded();
            await snap('landscape');
            await mobile.send('Emulation.setSafeAreaInsetsOverride',{insets:{bottom:0,top:0}});
            await mobile.detach();
            await p.setViewportSize({width,height});
            const scroll=p.locator('.plan-scroll');
            await scroll.evaluate(el=>el.scrollTop=80);
            const before=await scroll.evaluate(el=>el.scrollTop);
            await p.tap('[data-sheet-open=right]');
            await p.tap('[data-pane=pnl]');
            await snap('pnl');
            await p.tap('[data-sheet-close]');
            assert.equal(await scroll.evaluate(el=>el.scrollTop),before);
            await p.tap('[data-pair-open]');
            await snap('pair');
            await p.tap('[data-sheet-close]');
            await p.tap('.guide-links [data-hall]');
            await snap('room');
            await tap('close');
            await tap('rules');
            await snap('rules');
            await tap('close');
          }
          await tap('play');
        }
        await p.waitForSelector('.opportunity [data-restart]',{timeout:50000});
        assert.deepEqual(JSON.parse((await read()).log).moves,JSON.parse(end.log).moves);
        assert.equal((await p.inputValue('#result-line')).split('|')[3],'2187454');
        await tap('world');
        await p.waitForSelector('#lb-send');
        await snap('leaderboard');
        await p.tap('.opportunity [data-restart]');
        assert.equal((await read()).retry.month,10);
        for(let i=9;i<36;i++) {
          if(await p.locator('[data-action=suggested]').count()) await tap('suggested');
          await tap('play');
          if(i===9) {await p.reload();await p.waitForSelector('.choice');await snap('m11-retry');}
        }
        await p.waitForSelector('[data-gap-probe]');
        assert.equal((await p.inputValue('#result-line')).split('|')[3],'3554523');
        assert.equal(await p.locator('#lb-send').count(),0);
        await tap('restoreRun');
        assert.equal((await p.inputValue('#result-line')).split('|')[3],'2187454');
        for(const [code,label] of [[seed,'sale'],['inference','bankrupt']]) {
          await p.goto(url+code);
          await load(saved(replay(code,[])));
          await choose('buy',64);
          assert.match(await p.innerText('.turn-dock [data-action=play]'),/продажи|forced sale/i);
          await snap('warning-'+label);
          await tap('play');
          await p.waitForSelector('.run-story');
          await snap(label);
          assert.match(await p.innerText('.finish-total'),label==='sale'?/Вынужденная продажа|Forced sale/i:/Банкротство|Bankruptcy/i);
        }
        await p.goto(url+seed);
        console.log('Verified control, M10 replay, save upgrade, safe area and exits',lang);
      }
      // Exercise the post-turn summary and both lease start dates without network access.
      if ([320,360,1366].includes(width)) {
        await load(saved(replay(seed,[{}])));
        assert.doesNotMatch(await p.innerText('.receipt'),/30%/);
        await p.click('[data-fact-ledger]');
        assert.equal(await p.inputValue('[data-comparison]'),'forecast');
        await snap('first-forecast');
        await load(saved(replay(seed,[{output:80},{output:145}])));
        const line=await p.innerText('.profit-contrast');
        assert.match(line.replace(/[\s,]/g,''),/24092.*33025.*37%.*44425.*−\$11400/);
        assert.match(line,/\$1[,.]67.*\$2[,.]43/);
        await snap('price-contrast');
        await load(saved(replay(seed,[{burst:24},{night:15},{project:2},{},{}])));
        await p.selectOption('#guide-choice','32');
        const timing=p.locator('.choice .lease-timing');
        const leaseText=await timing.innerText();
        assert.match(leaseText.replace(/[\s,]/g,''),/M6–11.*456414.*480652.*\+\$24238/);
        await snap('rent-start');
        await timing.scrollIntoViewIfNeeded();
        await snap('rent-detail');
        await p.click('.forehead [data-drill=scenarios]');
        await p.click('[data-horizon="6"]');
        assert.equal(await p.innerText('.ledger .lease-timing'),leaseText);
        await snap('rent-options');
      }
      await load(saved(replay(seed,[{burst:24},{night:15}])));
      await snap('discovery');
      const cause=await p.locator('.receipt .discovery').innerText();
      assert.match(cause,/7[,.]37.+3[,.]12/);
      assert.match(cause,/3.491/);
      for(const m of [2,3,4,5,6,10,23,24,29,36]) {
        await load(saved(prefix(m-1)));
        await snap('m'+m);
      }
      if(width===360 || width===1366 || width===390 || width===320){
        await p.goto(site+'/games/inference/?classic=1&lang='+lang+'&code=inference');
        await load(saved(replay('inference',[{night:30}])));
        await snap('loss');
        await p.goto(site+'/games/inference/?classic=1&lang='+lang+'&code='+seed);
      }
      if (width===320) {
        const stress=[{burst:24},{night:15},{project:2},{},{rent:32},{sales:1},{},{burst:64},{},{project:1},{buy:8}];
        await load(saved(replay(seed,stress)));
        await snap('long-receipt');
        await p.tap('.choice .peak-tools [data-pick=project]');
        await p.selectOption('#guide-choice','4');
        await snap('project-name');
        await p.tap('[data-pair-open]');
        const price=p.locator('[data-pair-key="1"]');
        if(await price.inputValue()!=='input')await price.selectOption('input');
        await p.selectOption('[data-pair-value="1"]','80');
        assert.equal(await p.inputValue('[data-pair-value="1"]'),'80');
        await snap('pair-small');
        const first=[{night:15,burst:24}];
        await p.goto(site+'/games/inference/?classic=1&lang='+lang+'&code=inference');
        await load(saved(replay('inference',first)));
        await p.tap('[data-action=topics]');
        await p.tap('[data-topic=input]');
        const minus=p.locator('.quick-steps [data-adjust="-1"]');
        const y=(await minus.boundingBox()).y;
        await minus.tap();
        assert.ok(Math.abs((await minus.boundingBox()).y-y)<2,'Price control moved during a tap');
        await load(saved(replay('inference',[...first,{}])));
        await p.tap('[data-action=topics]');
        await p.tap('[data-topic=project]');
        await p.selectOption('#guide-choice','2');
        await snap('project-quote');
        await p.tap('[data-action=play]');
        await p.tap('.equity-path');
        await p.waitForSelector('.value-comparison');
        const comparison=(await p.innerText('.value-comparison')).replace(/\D/g,'');
        for (const n of ['180181','271194','417939']) assert.ok(comparison.includes(n));
        await snap('value-gap');
        await p.goto(site+'/games/inference/?classic=1&lang='+lang+'&code='+seed);
      }
      await load(end,'.run-story');
      if(width===360||width===1366) await p.waitForSelector('[data-restart]',{timeout:50000});
      await snap('finish');
      if (width===1366) {
        await p.locator('#poster canvas').screenshot({path:`${dir}/card-${width}-${lang}.png`});
        await p.click('[data-action=world]');
        await p.waitForSelector('#lb-send');
        await snap('leaderboard');
      }
      await load(retry,'[data-gap-probe]');
      await p.locator('[data-gap-probe]').focus();
      await p.keyboard.press('Home');
      for(let i=0;i<10;i++) await p.keyboard.press('ArrowRight');
      await snap('replay');
      await p.close();
      await writeFile(dir+'/layout.json',JSON.stringify(report,null,2));
      console.log(width,lang,report.filter(x=>x.width===width&&x.lang===lang&&x.forecast&&x.forecast[1]>x.bar[0]+1).map(x=>x.label).join(','));
    }
  }
  assert.deepEqual(errors,[]);
  assert.deepEqual(report.filter(row=>row.over>1),[]);
  assert.deepEqual(report.filter(row=>row.start && row.start[1]>row.height),[]);
  assert.deepEqual(report.filter(row=>row.bar&&row.play[1]>row.viewport[1]+1),[]);
  assert.deepEqual(report.filter(row=>row.minTarget && row.minTarget<39.9 && row.width<986).map(({width,label,small})=>[width,label,small]),[]);
  assert.deepEqual(report.filter(row=>/^(m\d+|loss|discovery|price-contrast|rent-start|long-receipt|project-name|opening-.+)$/.test(row.label) && row.forecast[1]>row.bar[0]+1),[]);
} finally { await browser.close(); }
