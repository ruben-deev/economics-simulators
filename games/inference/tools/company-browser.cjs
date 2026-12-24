// Replay one documented UI route. No instrumentation of game state.
// Run from the repository root with an already installed Playwright.
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright')
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
const out=path.resolve(process.env.COMPANY_OUT || 'screenshots/inference-16'),folder=path.resolve('games/inference')
fs.mkdirSync(path.join(out,'screenshots'),{recursive:true})
const standalone=pathToFileURL(folder+'/dist/inference-company-v16.0.0.html').href;
(async()=>{
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH})
try {
let p;const errors=[];
const open=async(url,w=1440,h=1024)=>{
const ctx=await browser.newContext({viewport:{width:w,height:h},offline:true,serviceWorkers:'block',reducedMotion:'reduce'})
p=await ctx.newPage(); p.setDefaultTimeout(2300)
p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
p.on('dialog',d=>d.accept())
await ctx.route('**/*',route=>{
const url=new URL(route.request().url());
if(url.protocol==='file:')return route.continue()
if(url.origin==='https://atlas.test' && /^\/(shared|games\/inference)\/[a-zA-Z0-9._/-]+\.(js|css|html)$/.test(url.pathname))
return route.fulfill({path:path.resolve('.'+url.pathname)})
errors.push('external '+url.href);return route.abort()
})
await p.goto(url)
}
const click=async (label,i=0)=>p.getByText(label,{exact:typeof label==='string'}).nth(i).click();
const text=async()=>p.locator("body").innerText();
const shot=async(name,fullPage=false)=>{await p.waitForTimeout(120);await p.screenshot({path:out+'/screenshots/'+name+'.png',fullPage})};
const fit=async()=>assert.ok(await p.locator('body').evaluate(el=>el.scrollWidth<=innerWidth),'horizontal overflow '+await p.title());
const download=async file=>{
const down=p.waitForEvent('download');await click('Скачать партию');await(await down).saveAs(out+'/'+file);
}

const back='← Обзор',cap='Мощности',dev='Разработка',prices='Тарифы',shield=/^Защитить при/;
const moves={
  1:['Моя компания','Каталоги',shield,'25%'],
  2:[cap,'16','Тарифы →','80%'],
  4:[dev,/Сборка пакетов · В план/,'Чаты','Вкл.'],
  7:['Документы','Pro',back,dev,/Кеш префиксов · В план/],
  8:[cap,'32'],9:['Документы','Вкл.',shield],
  11:['Документы','Сравнить на этом профиле','Изменить маршрут','Lite → Pro','Код и API',shield],
  13:['Автоматизация','Pro','Мощности →','48'],14:['Автоматизация','3 шага'],
  15:['Автоматизация',shield,'Сравнить на этом профиле','Проверить V2','Миграция →',/Миграция модели · В план/],
  17:['Код и API',shield,'Мощности →','128'],20:[prices,'50%',['65%',1]],
  22:['Автоматизация','Выкл.',back,dev,/Квантизация · В план/],25:[cap,['64',2]],
  29:[prices,'35%','30%'],31:[prices,['50%',1]],33:['Каталоги',shield]
};
const close=async i=>{await click('Закрыть M'+i+' →');await p.waitForTimeout(470)};
const labels=async()=>{
  const names=await p.locator('[aria-label],[title],[alt]').evaluateAll(nodes=>nodes.map(el=>[el.getAttribute('aria-label'),el.title,el.getAttribute('alt')].join(' ')).join(' '));
  assert.doesNotMatch(names+' '+await text(),/прогноз|календарь|выигрышная|рекомендуем|next demand|forecast|optimal|next profit/i);
};
const load=async file=>p.locator('input[type=file]').setInputFiles(out+'/'+file);
const mobile=async()=>{
  await open('https://atlas.test/games/inference/index.html',390,844);
  await click('EN');await click('Start game →');await fit();await shot('phone-EN');
  await click('My company');await click('Catalogues');await click('Protect in overload');
  await click('25%');await click('Pricing →');await click('80%',1);await fit();
  assert.match(await text(),/165.5/);
  await p.reload();await click('Continue · M1');await click('Close M1 →');await click('Results');await fit();
  assert.match(await text(),/Batch 25%/);assert.match(await text(),/Catalogues/);
  await click('RU');await click('Партия');await click('Открыть файл');await load('M16.json');
  await p.getByText('Закрыть M16 →',{exact:true}).waitFor();await click('Моя компания');await fit();await shot('phone-RU');
  await click('Автоматизация');await fit();await shot('phone-segment-RU');
  await click('×6');await labels();await click('×3');await click('Сравнить на этом профиле');await click('1024');await fit();await shot('phone-bench',true);
  await click('Изменить маршрут');await click('Lite → Pro');await click('Правки 1');await click('Снять все правки');await click(back);
  await close(16);await fit();assert.match(await text(),/250,7K/);
  await p.setViewportSize({width:1366,height:900});await click('EN');await fit();await shot('desktop-EN');
  await click('Game');await click('Load file');await load('branch.json');
  await p.getByText('Close M25 →',{exact:true}).waitFor();await click('Game');await click(/Switch runs/);
  await fit();assert.ok((await text()).includes('26,937,177'));
  await click('Same start');await click('Capacity');await click('64',1);await click('Close M1 →');
  assert.match(await text(),/forced sale/i);
};
if(!process.env.PHONE_ONLY){
  await open(standalone);
  await shot('00-intro');await click('Начать игру →');
  const marketBefore=await p.locator('.map').innerText();
  await click(prices);await click('80%',1);
  assert.match(await text(),/165,5/);
  assert.equal(marketBefore,await p.locator('.map').innerText());
  await click('100%',1);assert.match(await text(),/Правки 0/);
  assert.equal(marketBefore,await p.locator('.map').innerText());
  await click(back);
  for(const name of [prices,cap,dev,'Модели и тесты','Финансы','Продукты','История','Партия','Код и API','Flux · Meridian ↗']){
    await click(name);await labels();await p.keyboard.press('Escape');
  }
  await shot('01-start');
  await p.getByRole('button',{name:'Защитить при перегрузке · Код и API'}).click();
  assert.match(await text(),/Защита при перегрузке · Код и API/);
  await p.getByRole('button',{name:'Снять защиту · Код и API'}).click();
  assert.equal(marketBefore,await p.locator('.map').innerText());
  for(let i=1;i<=36;i++){
    if(i===16){await click('Партия');await download('M16.json');await click(back)}
    for(const a of moves[i]||[])await (Array.isArray(a)?click(...a):click(a));
    await close(i);
    if([1,10,14,16,24,28,32,36].includes(i)){await fit();await shot('M'+i,i===36)}
    if(i===14){
      assert.match(await p.locator('.receipt').innerText(),/Эффект правок/);await click('Автоматизация');await shot('M14-demand');await click(back)}
    if(i===32){await click('С M1 ↗');await shot('M32-history');await click(back)}
  }
  assert.ok((await text()).replace(/\s/g,'').includes('26937177'));
  await click('Партия');await download('M36.json');await click(back);
  await click('История');await click(/^M22 · 50/);await click('Переиграть с M22',-1);
  await click(dev);await click(/Квантизация · В план/);
  for(const i of [22,23,24])await close(i);
  assert.match(await text(),/378,3K/);await shot('M24-other');
  await click('Партия');await download('branch.json');
  await click(back);
  const alternate={
    25:['Автоматизация','6 шагов',shield,back,'Продукты','За результат',back,dev,/Миграция модели · В план/],
    28:[cap,'128'],30:['Автоматизация','3 шага','Тарифы →',['90%',1]],33:['Автоматизация','6 шагов']
  };
  for(let i=25;i<=36;i++){
    for(const a of alternate[i]||[])await (Array.isArray(a)?click(...a):click(a));
    await close(i);
    if(i===27)await shot('M27-chains');
    if(i===29){
      await click('Автоматизация');assert.match(await text(),/41,1 млн → 26,3 млн/);
      await shot('M29-chains');await click('×3');
      assert.equal(await p.getByText('Сравнить на этом профиле',{exact:true}).count(),0);
      await click('×6');await click('Сравнить на этом профиле');await fit();await shot('M29-profile');
      await click(back);
    }
  }
  assert.ok((await text()).replace(/\s/g,'').includes('46938441'));
  await shot('M36-alternate',true);
  await click('Из каких работ складывается вклад · M36');await click('Активы и обязательства');
  await shot('buyer',true);
  await click('Партия');await download('two-sales.json');
  console.log('Desktop sale and replay OK');
}
await mobile();
const legacy=pathToFileURL(folder+'/dist/inference-market-v15.0.0.html').href;
await open(legacy);await click('Начать игру →');await close(1);await p.goto(standalone);await click('Начать игру →');
await click('Моя компания');await p.goto(legacy);await click(/Продолжить/);assert.match(await text(),/Закрыть M2/);
assert.deepEqual(errors,[]);console.log('PASS offline, modules, saves, RU/EN, mobile, forced sale, legacy');
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
