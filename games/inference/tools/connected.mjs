// Run from the repo root. All requests are intercepted, including beacons.
// The real Apps Script handlers use two in-memory sheets. No public writes.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import vm from 'node:vm';
const VERSION='11.2.0'; // existing competition and result format
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const source = await readFile('server/leaderboard.gs','utf8');
const book = new Map();
const sheet = name => {
  const values = [];
  const handle = {
    values,
    getLastRow:()=>values.length,
    appendRow:r=>values.push(Array.from(r)),
    getRange:(row,col,n,k)=>({getValues:()=>values.slice(row-1,row-1+n).map(r=>r.slice(col-1,col-1+k))}),
  };
  book.set(name,handle);
  return handle;
};
const ctx = vm.createContext({
  SpreadsheetApp:{getActiveSpreadsheet:()=>({getSheetByName:n=>book.get(n),insertSheet:sheet})},
  ContentService:{MimeType:{JSON:'json'},createTextOutput:t=>({setMimeType:()=>t})},
  PropertiesService:{getScriptProperties:()=>({getProperty:()=>null})},
  LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},
  CacheService:{getScriptCache:()=>null},
});
vm.runInContext(source,ctx);
const endpoint = async game => (await readFile('games/'+game+'/index.html','utf8'))
  .match(/window\.__lbEndpoint\s*=\s*'([^']+)'/)[1];
const api = await endpoint('foodtech');
for (const name of ['cinema','ecosystem','tickets','inference']) assert.equal(await endpoint(name),api);
const site='https://simulator.test', url=site+'/games/inference/';
const browser = await chromium.launch({executablePath:process.env.CHROME_BIN});
const failures=[], posts=[];
const milestoneRows = () => book.get('metrics')?.values.slice(1).map(row=>row.slice(1)) ?? [];
const scores = () => book.get('scores')?.values.slice(1) ?? [];
try {
  const context = await browser.newContext({locale:'ru', viewport:{width:360,height:800},serviceWorkers:'block'});
  await context.route('**/*',async route=>{
    const req=route.request(), dest=new URL(req.url());
    if (dest.origin===site) {
      if (!/^\/(games\/inference|shared)\//.test(dest.pathname)) return route.abort();
      if(dest.pathname.endsWith('inference-ai-simulator-v11.0.0.html')){
        // The build command cleans dist. In that case read the actual
        // published archive from the local release commit.
        const file=dest.pathname.slice(1);
        const body=await readFile(file).catch(()=>execFileSync('git',['show','fab6ac8:'+file],{maxBuffer:2e6}));
        return route.fulfill({body,contentType:'text/html; charset=utf-8'});
      }
      return route.fulfill({path:dest.pathname.slice(1)+(dest.pathname.endsWith('/')?'index.html':'')});
    }
    if (dest.origin+dest.pathname!==api) {failures.push(dest.origin);return route.abort();}
    const post=req.method()==='POST';
    if (post) posts.push(JSON.parse(req.postData()));
    const body=post ? ctx.doPost({postData:{contents:req.postData()}}) :
      ctx.doGet({parameter:Object.fromEntries(dest.searchParams)});
    return route.fulfill({status:200,body,contentType:'application/json',headers:{'access-control-allow-origin':'*'}});
  });
  const p=await context.newPage();
  p.setDefaultTimeout(7500);
  p.on('pageerror',err=>failures.push(err.message));
  const move=action=>p.click('[data-action='+action+']');
  const fit=async()=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  // The retired 10.0 pilot is local only.
  await p.goto(url+'?pilot=1&lang=ru&code=2026-w52');
  await move('start');
  for(let m=1;m<=36;m++) await move('play');
  await p.waitForSelector('.run-story');
  assert.equal(await p.locator('#lb-send').count(),0);
  assert.deepEqual(posts,[]);
  assert.deepEqual(milestoneRows(),[]);
  assert.deepEqual(scores(),[]);
  const dest=url+'?classic=1&lang=ru&code=2026-w52';
  await p.goto(dest);
  await p.click('.trophy');
  await p.waitForSelector('#top #lb-tab-world');
  assert.equal(await p.locator('#lb-send').count(),0);
  await move('close');
  assert.equal(posts.length,0);
  await move('start');
  await p.click('.peak-tools [data-pick=night]');
  await p.click('[data-policy=night] [data-policy-value="30"]');
  await move('play');
  await p.reload();
  for(let i=1;i<5;i++) await move('play');
  await p.reload();
  for(let i=5;i<36;i++) await move('play');
  await p.waitForSelector('#lb-send');
  assert.equal(scores().length,0);
  await move('world');
  assert.deepEqual(milestoneRows(),['start','turn5','finale'].map(x=>['INFERENCE',x]));
  assert.deepEqual(posts,['start','turn5','finale'].map(m=>({metric:{game:'INFERENCE',m}})));
  await p.fill('#lb-name','Local QA');
  await p.click('#lb-send');
  await p.locator('#lb-table').getByText('Local QA',{exact:false}).first().waitFor();
  assert.equal(scores().length,1);
  const [,tag,name,value,seed,turns,version,line]=scores()[0];
  assert.deepEqual([tag,name,seed,turns,version],['INFERENCE·9','Local QA','2026-w52',36,VERSION]);
  assert.equal(value,Number(line.split('|')[3]));
  await fit();
  await p.click('#lb-tab-week');
  await p.locator('#lb-week').getByText('Local QA',{exact:false}).first().waitFor();
  await p.click('#lb-tab-world');
  await p.click('#lb-seed-mine');
  assert.equal(await p.inputValue('#lb-seed'),seed);
  await p.waitForSelector('.opportunity [data-restart]',{timeout:45000});
  await p.click('.opportunity [data-restart]');
  await move('play');
  await move('restoreRun');
  assert.equal(await p.locator('#lb-send').count(),0);
  await p.reload();
  await p.waitForSelector('#lb-tab-world');
  assert.equal(await p.locator('#lb-send').count(),0);
  await move('replay');
  await move('start');
  await move('play');
  await p.goto(url+'?practice=28&lang=en');
  await move('start');
  for(let i=28;i<=36&&await p.locator('[data-action=play]').count();i++) await move('play');
  await p.waitForSelector('.run-story');
  assert.equal(await p.locator('#lb-send').count(),0);
  await fit();
  assert.equal(posts.length,4);
  assert.deepEqual(failures,[]);
  // A new ranking on the same endpoint, even for the same market code.
  await p.goto(url+'?neo=1&lang=en&code=2026-w52');
  await p.click('.trophy');
  await p.waitForSelector('#top #lb-tab-world');
  assert.equal(await p.locator('#top').getByText('Local QA',{exact:false}).count(),0);
  await move('close');
  await move('start');
  for(let m=1;m<=36;m++) await move('play');
  await p.waitForSelector('#lb-send');
  assert.equal(scores().length,1);
  assert.deepEqual(milestoneRows().slice(3),['start','turn5','finale'].map(x=>['INFERENCE',x]));
  await move('world');
  await p.fill('#lb-name','Neo QA');
  await p.click('#lb-send');
  await p.locator('#lb-table').getByText('Neo QA',{exact:false}).first().waitFor();
  assert.equal(scores().length,2);
  assert.equal(scores()[1][1],'INFERENCE·10.1');
  assert.equal(await p.locator('#lb-table').getByText('Local QA',{exact:false}).count(),0);
  await p.reload();
  await p.waitForSelector('#lb-tab-world');
  assert.equal(await p.locator('#lb-send').count(),0);
  await fit();
  assert.equal(posts.length,8);
  assert.deepEqual(failures,[]);
  // The production edition shares the spreadsheet and the event funnel,
  // but must neither read nor write scores in an older competition.
  await p.goto(url+'?v112=1&lang=en&code=2026-w52');
  await p.click('.trophy');
  await p.waitForSelector('#top #lb-tab-world');
  assert.equal(await p.locator('#top').getByText('Neo QA',{exact:false}).count(),0);
  await move('close');
  await move('start');
  for(let m=1;m<=36;m++) await move('play');
  await p.waitForSelector('#lb-send');
  assert.equal(scores().length,2);
  assert.deepEqual(milestoneRows().slice(6),['start','turn5','finale'].map(x=>['INFERENCE',x]));
  await move('world');
  await p.fill('#lb-name','Lab QA');
  await p.click('#lb-send');
  await p.locator('#lb-table').getByText('Lab QA',{exact:false}).first().waitFor();
  assert.equal(scores().length,3);
  assert.equal(scores()[2][1],'INFERENCE·11.1');
  assert.equal(await p.locator('#lb-table').getByText('Neo QA',{exact:false}).count(),0);
  await p.reload();
  await p.waitForSelector('#lb-tab-world');
  assert.equal(await p.locator('#lb-send').count(),0);
  await fit();
  assert.equal(posts.length,12);
  assert.deepEqual(failures,[]);
  // Populate the old slot using the actual shipped 11.0 file in this
  // same isolated browser origin. Then continue it under the old rules.
  const current=await p.evaluate(()=>localStorage.getItem('inference-v11.1'));
  await p.goto(url+'dist/inference-ai-simulator-v11.0.0.html?lang=en&code=save-check');
  await move('start');
  for(let m=1;m<=31;m++)await move('play');
  const old=await p.evaluate(()=>JSON.parse(localStorage.getItem('inference-v11')).log);
  assert.equal(JSON.parse(old).moves.length,31);
  assert.equal(JSON.parse(old).version,'11.0.0');
  await p.goto(url+'?lab11=1&lang=en');
  await p.waitForSelector('.plan-scroll[data-month="32"]');
  for(let m=32;m<=36;m++)await move('play');
  await p.waitForSelector('#lb-send');
  assert.equal(await p.evaluate(()=>localStorage.getItem('inference-v11.1')),current);
  assert.equal(await p.evaluate(()=>JSON.parse(JSON.parse(localStorage.getItem('inference-v11')).log).version),'11.0.0');
  await move('world');
  await p.fill('#lb-name','Lab Old QA');
  await p.click('#lb-send');
  await p.locator('#lb-table').getByText('Lab Old QA',{exact:false}).first().waitFor();
  assert.equal(scores()[3][1],'INFERENCE·11');
  assert.equal(await p.locator('#lb-table').getByText('Lab QA',{exact:false}).count(),0);
  assert.deepEqual(failures,[]);
  // Real UI, in-memory Apps Script. An older challenge must stay in
  // its old competition. Opening a fresh M1 sends no start beacon.
  const metricsBefore=milestoneRows().length;
  await p.goto(url+'?lang=en&code=play-83&target=1000000');
  await p.waitForSelector('[data-action=start]');
  await p.goto(url+'?v12=1&lang=en&code=play-83&target=1000000');
  await p.waitForSelector('.xfloor:not(.f13) .race-goal');
  await p.goto(url+'?v13=1&lang=en&code=play-83&target=1000000');
  await p.waitForSelector('.xfloor.f13:not(.world14) .race-goal');
  await p.goto(url+'?lang=en&code=play-83');
  await move('firstMap');
  await p.waitForSelector('.world14[data-month="1"]');
  await move('menu');
  await p.click('#overlay [data-action=records]');
  await p.waitForSelector('#top #lb-tab-world');
  assert.equal(await p.locator('#top').getByText('Lab QA',{exact:false}).count(),0);
  await move('close');
  assert.equal(milestoneRows().length,metricsBefore);
  for(let m=1;m<=36;m++) await p.click('[data-action=play]:visible');
  await p.waitForSelector('#lb-send');
  assert.deepEqual(milestoneRows().slice(metricsBefore),['start','turn5','finale'].map(x=>['INFERENCE',x]));
  assert.equal(scores().length,4);
  const challenge=new URL(await p.locator('#result-url').inputValue());
  assert.equal(challenge.searchParams.get('v14'),'1');
  await move('world');
  await p.fill('#lb-name','Campus QA');
  await p.click('#lb-send');
  await p.locator('#lb-table').getByText('Campus QA',{exact:false}).first().waitFor();
  assert.equal(scores()[4][1],'INFERENCE·14');
  assert.equal(scores()[4][6],'14.1.1');
  assert.equal(await p.evaluate(()=>localStorage.getItem('inference-v11.1')),current);
  await p.goto(challenge.href);
  await move('firstMap');
  await p.waitForSelector('.world14[data-month="1"] .race-goal');
  assert.equal(milestoneRows().length,metricsBefore+3);
  assert.deepEqual(failures,[]);
  console.log('OK: 14.1, previous 13.0 and 12.0 invitations, 11.1, original 11.0 save, 10.1 and classic scores separated, weekly and market views, restore, practice, pilot and retry');
} finally { await browser.close(); }
