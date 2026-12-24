// Replay one documented UI route. No instrumentation of game state.
// Run from the repository root with an already installed Playwright.
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright')
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
const out=path.resolve(process.env.ATLAS_OUT || 'screenshots/inference-15'),folder=path.resolve('games/inference')
fs.mkdirSync(path.join(out,'screenshots'),{recursive:true})
const standalone=pathToFileURL(folder+'/dist/inference-market-v15.0.0.html').href;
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

const back='← Обзор',cap='Мощности',dev='Разработка',prices='Тарифы',product='Продукты';
const moves={
1:[prices,'25%','Мощности →','4'],2:[cap,'8',back,dev,/Сборка пакетов · В план/],
3:['Чаты','Вкл.',back,cap,['8',1]],5:['Модели и тесты',['Документы',-1],['По сложности',-1]],
6:['Документы','Вкл.',back,cap,'24'],8:[cap,'32',back,dev,/Кеш префиксов · В план/],
11:[dev,/Квантизация · В план/,back,cap,['16',1],'64'],13:[prices,'110%'],
15:[dev,/Миграция модели · В план/],16:['Автоматизация','3 шага'],17:[cap,'32'],19:['Автоматизация','6 шагов'],
20:[cap,['32',1]],22:[product,'За результат'],23:['Модели и тесты','1024'],24:[dev,/Миграция модели · В план/,back,cap,'160'],
26:['Чаты','Выкл.','Тарифы →','80%'],28:[product,'Бизнес'],29:[cap,'32','64'],31:[prices,'50%'],32:[prices,'80%'],34:[product,'Массовый'],35:[product,'Бизнес']
}
{
await open(standalone)
await shot('00-intro');await click('Начать игру →')
const marketBefore=await p.locator('.map').innerText()
await click('Тарифы')
await click('80%',1)
assert.ok((await text()).includes('165,5'))
assert.equal(marketBefore,await p.locator('.map').innerText())
await click('100%',1)
assert.match(await text(),/Правки 0/)
assert.equal(marketBefore,await p.locator('.map').innerText())
await click(back)
const labels=async()=>{
 const names=await p.locator('[aria-label],[title],[alt]').evaluateAll(nodes=>nodes.map(el=>[el.getAttribute('aria-label'),el.title,el.getAttribute('alt')].join(' ')).join(' '))
 assert.doesNotMatch(names+' '+await text(),/прогноз|календарь|выигрышная|рекомендуем|next demand|forecast|optimal|next profit/i)
}
for (const name of [prices,cap,dev,'Модели и тесты','Финансы',product,'История','Партия','Код и API']) {
 await click(name);await labels();await p.keyboard.press('Escape')
}
await click('Мощности');await click('8',2)
assert.match(await text(),/ввод M3/);await labels();await click('Правки 1');await labels();await click('Снять все правки');await click(back)
for(let i=1;i<=36;i++){
if([1,16,29].includes(i)){await shot('M'+String(i).padStart(2,'0'));await fit()}
if(i===16){await click('Партия');await download('M16.json');await click(back)}
if(i===29){await click(cap);await shot('M29-gpu');await click(back)}
for(const a of moves[i]||[])await(Array.isArray(a)?click(...a):click(a));
if(i===13)await shot('M13-tariff')
await click('Закрыть M'+i+' →');await p.waitForTimeout(465)
console.log('Closed M'+i)
if(i===19||i===31){await click('Итоги');await shot('M'+i+'-report');await click(back)}
}
await shot('M36-sale',true);await fit()
assert.ok((await text()).replace(/\s/g,'').includes('53501624'))
await click('Партия');await download('M36.json');await click(back)
await click('Переиграть с M20');await click(cap);await click('32');await click('Закрыть M20 →');assert.match(await text(),/586,6K/)
}
await open('https://atlas.test/games/inference/index.html',390,844);
await click('EN');await click('Start game →');await fit();await shot('phone-EN')
await click('Catalogues');await click('25%');await click('Pricing →');await click('80%',1);await fit()
assert.match(await text(),/165.5/)
await p.reload();await click('Continue · M1');await click('Close M1 →');await click('Results');await fit()
assert.match(await text(),/Batch 25%/);await shot('phone-report-EN')
await click('RU');await click('Партия');await click('Открыть файл');await p.locator('input[type=file]').setInputFiles(out+'/M16.json')
await p.getByText('Закрыть M16 →',{exact:true}).waitFor();await shot('phone-RU');await fit()
await click('Автоматизация');await shot('phone-segment-RU');await click('Тест и маршрут · Автоматизация');await click('Изменить только это направление');await click('Lite → Pro');await click('Правки 1');await click('Снять все правки');await click(back)
await click('Автоматизация');await click('3 шага');await click('Закрыть M16 →');await click('Итоги');await fit()
assert.match(await text(),/339,2K/);
await p.setViewportSize({width:1366,height:768});await click('EN');await fit();await shot('desktop-EN')
await click('← Overview');await click('Game');await click('Load file');await p.locator('input[type=file]').setInputFiles(out+'/M36.json')
await p.getByText('Same start',{exact:true}).waitFor();await fit()
assert.ok((await text()).includes('53,501,624'));
await click('Same start');await click('Capacity');await click('64',1);await click('Close M1 →');
assert.match(await text(),/forced sale/i)
assert.deepEqual(errors,[]);console.log('PASS offline, modules, saves, RU/EN, mobile, forced sale')
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
