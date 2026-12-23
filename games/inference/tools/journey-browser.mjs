// Run from the repository root. Serve the checked out files via interception.
// No network or public scores. The reference decisions are entered in the UI.
import assert from 'node:assert/strict';
import { readFile,mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { readRun } from '../src/model/analysis.js';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const site='https://infer.test/',base=site+'games/inference/';
const dir=process.env.SHOTS;
if(dir) await mkdir(dir,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
const ctx=await browser.newContext({locale:'ru',viewport:{width:1366,height:768},serviceWorkers:'block',permissions:['clipboard-read','clipboard-write']});
const errors=[];
await ctx.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());
  if(req.method()!=='GET'||!req.url().startsWith(site))return route.abort();
  const file=resolve('.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));
  if(!file.startsWith(process.cwd()+'/'))return route.abort();
  return route.fulfill({path:file}).catch(()=>route.abort());
});
const p=await ctx.newPage();
p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
p.on('dialog',d=>d.accept());
p.setDefaultTimeout(3600);
const first=q=>p.locator(q).first(),click=q=>first(q).click(),act=x=>click('[data-action='+x+']:visible');
const resize=(width,height)=>p.setViewportSize({width,height});
const save=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('inference-v11.1')));
const capture=async (name,fullPage=false)=>{
  await p.waitForTimeout(125);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,name);
  assert.doesNotMatch(await p.locator('body').innerText(),/undefined|NaN|\[object Object\]/);
  if(dir)await p.screenshot({path:dir+'/'+name+'.png',fullPage,animations:'disabled'});
};
const pick=async (m,key,v)=>{
  if(await first('.choice').getAttribute('data-current')!==key){
    if(m===2)await click('.choice [data-pick='+key+']');
    else{await act('topics');await click('[data-topic='+key+']')}
  }
  const input=first('select[data-select='+key+']');
  if(await input.count())await input.selectOption(String(v));
  else await click(`.choice [data-policy=${key}] [data-policy-value="${v}"]`);
  assert.equal((await save()).plan[key],v,`M${m} ${key}`);
};
const fixture=async name=>JSON.parse(await readFile('games/inference/examples/11.1/play-'+name+'.json','utf8'));
const play=async (ref,start=1)=>{
  for(let m=start;m<=36;m++){
    const d=ref.moves[m-1];
    if(m===3)await resize(1440,900);
    await p.waitForSelector(`[data-month="${m}"].plan-scroll`);
    for(const [k,v] of Object.entries(d))if((await save()).plan[k]!==v)await pick(m,k,v);
    if(start===1 && [1,2,13,16,21,24,25,28,30].includes(m)){
      if(m===28){await act('topics');await click('[data-topic=agent]')}
      await capture('m'+m);
      if(m===21){
        await click('.right-column [data-pane=outlook]');
        await p.waitForSelector('.quote-bars');
        await capture('market');
        await click('.right-column [data-pane=fleet]');
      }
      if(m===13){
        await click('.bench-head');
        await capture('test');
        await click('.bench-head');
      }
    }
    if(start>1 && [28,32,33,35].includes(m)){
      await capture('rematch'+m);
      if(m===33){
        await resize(390,844);
        await capture('race-mobile');
        await resize(1366,768);
      }
    }
    if(start>1 && m===33)assert.match(await first('.path-gap').innerText(),/Обгон|Took the lead/);
    await act('play');
    const data=await save();
    assert.deepEqual(JSON.parse(data.log).moves.at(-1),d,`month ${m}`);
    if(start>1 && m===29){
      await p.reload();
      assert.equal((await save()).log,data.log);
      assert.equal(await first('.original-path').count(),1);
    }
  }
  await p.waitForSelector('.summary-story');
  const end=readRun((await save()).log);
  assert.equal(Math.round(end.history.at(-1).equityValue),start===1?75601189:85819198);
  console.log('play-83',start,end.month,end.history.at(-1).equityValue);
};
try{
  await p.goto(base+'?v112=1&lang=ru&code=play-83');
  await resize(390,844);
  await capture('intro');
  await act('start');
  await play(await fixture('83-agents'));
  await resize(390,844);
  await capture('finish-mobile',true);
  await resize(1366,768);
  await capture('finish');
  assert.equal(await p.locator('[data-restart]').count(),0);
  await act('challengeLink');
  const invitation=await p.evaluate(()=>navigator.clipboard.readText());
  const link=new URL(invitation);
  assert.deepEqual([...link.searchParams.keys()],['lang','code','v112','target']);
  assert.equal(link.searchParams.get('target'),'75601189');
  await act('poster');
  if(dir){
    const download=p.waitForEvent('download');
    await act('share');
    await (await download).saveAs(dir+'/card.png');
  }
  const data=await save();
  const friend=await ctx.newPage();
  await friend.setViewportSize({width:320,height:640});
  await friend.goto(invitation);
  await friend.waitForSelector('.goal-line');
  if(dir)await friend.screenshot({path:dir+'/friend.png'});
  await friend.click('[data-action=start]');
  await friend.click('[data-action=play]');
  await friend.reload();
  await friend.waitForSelector('.plan-scroll[data-month="2"]');
  assert.equal((await save()).log,data.log);
  await friend.close();
  await p.reload();
  await act('rematch');
  const retry=await save();
  assert.equal(retry.retry.suggested,null);
  assert.equal(retry.retry.origin,data.log);
  assert.equal(JSON.parse(retry.log).moves.length,27);
  assert.equal(retry.plan.agent,1);
  assert.equal(retry.plan.rent,0);
  await play(await fixture('83'),28);
  await capture('overtake-final');
  await act('lang');
  await resize(320,640);
  await capture('finish-en',true);
  const completedRetry=await save();
  await act('rematch');
  await p.reload();
  const second=await save();
  assert.equal(second.retry.rival,completedRetry.log);
  assert.equal(second.retry.origin,data.log);
  assert.equal(second.retry.suggested,null);
  await p.waitForSelector('.plan-scroll[data-month="26"]');
  await act('restoreRun');
  assert.equal((await save()).log,data.log);
  await act('another');
  assert.notEqual(JSON.parse((await save()).log).seed,'play-83');
  await p.waitForSelector('.plan-scroll[data-month="1"]');
  await capture('new-market');
  await act('play');
  await p.reload();
  await p.waitForSelector('.plan-scroll[data-month="2"]');
  await act('menu');
  const href=await p.locator('a[href*="lab11"]').getAttribute('href');
  assert.equal(new URL(href,base).searchParams.get('code'),JSON.parse((await save()).log).seed);
  await p.locator('a[href*="lab11"]').click();
  await act('menu');
  assert.ok((await first('.dialog').innerText()).includes(JSON.parse((await save()).log).seed));
  // Read two unmodified 11.1 journals as saved games in separate contexts.
  for(const [id,value] of [[34,29682686],[85,315481796]]){
    const ref=await fixture(id);
    const test=await ctx.newPage();
    await test.goto(base+'?v112=1&lang=ru&code='+ref.seed);
    await test.evaluate(log=>localStorage.setItem('inference-v11.1',JSON.stringify({log})),JSON.stringify(ref));
    await test.reload();
    await test.waitForSelector('.closing');
    assert.equal(Number((await test.locator('.exit-price strong').innerText()).replace(/[^0-9]/g,'')),value);
    if(dir)await test.screenshot({path:dir+'/play-'+id+'.png'});
    await test.close();
  }
  await p.goto(base+'?v112=1&lang=ru&code=play-34');
  await act('start');
  await act('play');await act('play');
  await pick(3,'buy',64);await act('play');
  await p.waitForSelector('.exit-price[data-exit=true]');
  await capture('failure-phone');
  await capture('failure',true);
  await act('rematch');
  await p.waitForSelector('.plan-scroll[data-month="1"]');
  assert.equal((await save()).plan.buy,0);
  await p.reload();
  await act('restoreRun');
  await p.waitForSelector('.exit-price[data-exit=true]');
  assert.deepEqual(errors,[]);
  console.log('OK: finish, share, friend, rematch, restore, new market, versions and forced sale');
} catch(e){
  console.log((await p.locator('body').innerText()).slice(0,580));
  if(dir)await p.screenshot({path:dir+'/error.png'});
  throw e;
} finally {await browser.close()}
