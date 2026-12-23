// Offline acceptance run via the visible controls. Optional Playwright, no network.
// From repo root: SHOTS=/tmp/screens node games/inference/tools/exchange-browser.mjs
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { VERSION } from '../src/model/config.js';
import { readRun } from '../src/model/analysis.js';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const chrome=await chromium.launch({executablePath:process.env.CHROME_BIN});
const dir=process.env.SHOTS;
const file=new URL('../dist/inference-ai-simulator-v'+VERSION+'.html',import.meta.url);
const errors=[];
const launch=async (width,height,lang='ru')=>{
  const ctx=await chrome.newContext({locale:lang,offline:true,serviceWorkers:'block',viewport:{width,height},hasTouch:width<700});
  const p=await ctx.newPage();
  p.setDefaultTimeout(4800);
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  p.on('dialog',d=>d.accept());
  p.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url())});
  const go=async (code,extra='')=>p.goto(file.href+'?lang='+lang+'&code='+code+extra);
  const el=q=>p.locator(q).filter({visible:true}).first();
  const tap=async q=>width<700?el(q).tap():el(q).click();
  const act=k=>tap('[data-action='+k+']');
  const focus=k=>tap('[data-x='+k+']');
  const screen=async(name,fullPage=false)=>{
    await p.waitForTimeout(100);
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,name);
    assert.doesNotMatch(await p.locator('body').innerText(),/undefined|NaN|\[object Object\]|\bseg[0-4]\b/);
    if(dir)await p.screenshot({path:dir+'/'+name+'.png',fullPage,animations:'disabled'});
  };
  const pick=async (k,v)=>{
    if(width<1040)await focus('edit');
    await tap('.xleft [data-x='+k+']');
    await tap('.xright [data-xset='+k+'][data-v="'+v+'"]');
  };
  const save=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('inference-v12')));
  return {p,go,tap,act,focus,screen,pick,save};
};
try{
  if(dir)await mkdir(dir,{recursive:true});
  const {p,go,tap,act,focus,screen,pick,save}=await launch(1440,900);
  await go('prior','&v112=1');
  await p.evaluate(()=>localStorage.setItem('inference-v11.1',JSON.stringify({log:JSON.stringify({version:'11.2.0',game:'INFERENCE',mode:'lab',moves:[],seed:'prior'})})));
  const old=()=>p.evaluate(()=>localStorage.getItem('inference-v11.1'));
  const original=await old();
  await go('play-83');
  const actions={1:{rent:8,batchDeal:25,project:2},3:{burst:8,live:1},7:{rent:16},10:{project:5},11:{project:1},13:{rent:40,project:3},15:{portfolio:3},16:{agent:1},17:{project:4},18:{billing:1,rent:48},22:{night:15},24:{buy:64,project:5},25:{effort:256},27:{agent:3},30:{agent:6},31:{input:65,output:65},34:{output:100,burst:24,agent:3}};
  for(let m=1;m<=36;m++){
    const month=await p.locator('.xfloor').getAttribute('data-month');
    assert.equal(+month,m);
    if(m===1)await screen('M1');
    for(const [key,value] of Object.entries(actions[m]||{}))await pick(key,value);
    if(m===6)await focus('seg2');
    if(m===15)await tap('.xnav [data-x=test]');
    if([6,15,25,34].includes(m))await screen('M'+m,true);
    if(m===34||m===15){
      for(const [w,h] of [[320,640],[360,740],[768,900],[1280,720]]){
        await p.setViewportSize({width:w,height:h});
        await screen('M'+m+'-'+w);
        if(w===360){
          await focus('edit');await tap('[data-jump12=products]');
          await screen('M'+m+'-services');
          await tap('.xleft [data-x=dismiss]');
        }
      }
      await p.setViewportSize({width:1440,height:900});
    }
    if(m===15){
      const before=await save();
      await p.reload();
      assert.equal((await save()).log,before.log);
      assert.equal((await save()).plan.portfolio,3);
      await act('lang');await screen('desktop-en');await act('lang');
      await focus('value');await screen('value');
    }
    if(m===28){
      await focus('month');
      await screen('M28');
      await focus('reports');
      for(const tab of ['bridge','units','market','invest','pnl','load','value'])await tap('[data-report12='+tab+']');
      await tap('[data-period12="1"]');
      const [download]=await Promise.all([p.waitForEvent('download'),act('csv')]);
      assert.equal(download.suggestedFilename(),'inference-play-83.csv');
      await act('close');
    }
    await act('play');
  }
  await screen('final');
  const originalGame=(await save()).log;
  assert.equal(Math.round(readRun(originalGame).history.at(-1).equityValue),49703738);
  await act('poster');
  const invite=await p.locator('#result-url').inputValue();
  assert.equal(invite,'play-83~49703738');
  await act('rematch');await act('play');await p.reload();
  await screen('rematch',true);
  assert.equal((await save()).retry.origin,originalGame);
  await act('restoreRun');
  assert.equal((await save()).log,originalGame);
  await act('another');
  assert.equal((await save()).retry,null);
  const fresh=readRun((await save()).log).seed;
  assert.notEqual(fresh,'play-83');
  await act('play');
  await p.reload();
  assert.equal(await p.locator('.xfloor').getAttribute('data-month'),'2');
  assert.equal(readRun((await save()).log).seed,fresh);
  assert.equal(await old(),original);
  for(const [w,h,language] of [[320,640,'ru'],[390,844,'en']]){
    const mob=await launch(w,h,language);
    await mob.go('play-34');await mob.screen('mobile-'+w);
    await mob.p.locator('.xmix').scrollIntoViewIfNeeded();
    await mob.p.mouse.wheel(0,320);
    await mob.screen('mix-'+w);
    await mob.focus('edit');await mob.screen('rail-'+w);
    await mob.tap('[data-jump12=test]');await mob.tap('.xname[data-x=project]');
    await mob.tap('.xproject[data-v="2"]');
    await mob.tap('.xnav [data-x=test]');await mob.screen('benchmark-'+w);
    await mob.pick('rent',8);await mob.act('play');
    await mob.pick('output',80);
    for(const v of [125,145,110])await mob.tap('.xchoices [data-xset=output][data-v="'+v+'"]');
    assert.equal((await mob.save()).plan.output,110);
    await mob.act('play');await mob.focus('month');await mob.screen('month-'+w);
    await mob.focus('dismiss');await mob.act('menu');await mob.p.locator('#seed').fill(invite);
    await mob.act('newGame');await mob.p.waitForSelector('.race-goal');
    await mob.screen('challenge-'+w);
    await mob.pick('buy',64);await mob.act('play');await mob.screen('forced-'+w);
    assert(await mob.p.locator('[data-action=rematch]').count());
  }
  assert.deepEqual(errors,[]);
  console.log('Offline 12.0: all months, reports, replay, mobile, forced sale, challenge and saves OK');
}finally{await chrome.close()}
