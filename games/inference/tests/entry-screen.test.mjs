import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';
// Frozen v14 boot and migration contract. v15 uses a separate storage key.

// Exercise the actual boot path. Testing the welcome component alone would
// miss init() clearing the flag or the trading screen rendering first.
const file = new URL('../dist/inference-ai-simulator-v14.1.1.html', import.meta.url);
const html = readFileSync(file, 'utf8');
const script = new Script(html.match(/<script>([\s\S]*?)<\/script>/)[1]);
function boot(lang, data = new Map(), mobile = false) {
  const events = {};
  const noop = () => {};
  const element = () => ({
    classList: { toggle: noop, contains: () => false }, style: { setProperty: noop },
    addEventListener: noop, appendChild: noop, querySelectorAll: () => [],
    focus: noop, scrollTop: 0, dataset: {}
  });
  const ids = { game: element(), header: element(), footer: element(), overlay: element() };
  const document = {
    body: element(), documentElement: element(), createElement: element,
    getElementById: name => ids[name] ?? null, querySelectorAll: () => [],
    querySelector: key => ['.xleft','.xright','.xcontext'].includes(key) ? element() : null,
    addEventListener: (key, fn) => { events[key] = fn; }
  };
  const env = {
    URL, URLSearchParams, document, scrollY: 0, innerHeight: 840,
    addEventListener: noop, scrollTo: noop, matchMedia: () => ({ matches: mobile }),
    location: new URL('file:///inference.html?code=play-83&lang=' + lang),
    localStorage: { getItem: k => data.get(k) ?? null, setItem: (k,v) => data.set(k,v) }
  };
  env.window = env;
  script.runInNewContext(env, { timeout: 5000 });
  return {
    html: () => ids.game.innerHTML,
    click: dataset => events.click({target:{closest:()=>({...element(),dataset})}})
  };
}

test('A fresh start explains the game and offers one start button before any decisions', async () => {
  for (const lang of ['ru', 'en']) {
    const app = boot(lang);
    const page = app.html();
    assert.match(page, /id="first-title"/);
    assert.match(page, lang === 'ru' ? /Экономическая игра/ : /Economic strategy game/);
    assert.match(page, lang === 'ru' ? /Зачем играть/ : /Why play/);
    const start = page.match(/<button\b[^>]*data-action="firstMap"[^>]*>[\s\S]*?<\/button>/g) ?? [];
    assert.equal(start.length, 1);
    assert.match(start[0], lang === 'ru' ? /Начать игру/ : /Start game/);
    assert.doesNotMatch(page, /data-action="(?:play|firstTool|reset)"|data-xset=|data-x="(?:burst|rent|buy|output|edits)"|class="first-turn"/);
    await app.click({action: 'firstMap'});
    assert.doesNotMatch(app.html(), /id="first-title"/);
    assert.match(app.html(), /class="first-turn"/);
    assert.match(app.html(), /data-action="play"/);
  }
});

test('First-turn links open the relevant inspectors without placing orders or ending the month', async () => {
  for (const tool of ['burst','rent','output']) {
    const storage = new Map();
    const app = boot('ru',storage);
    await app.click({action: 'firstMap'});
    assert.match(app.html(), new RegExp('data-x="' + tool + '"'));
    await app.click({x: tool});
    assert.match(app.html(), new RegExp('data-xset="' + tool + '"'));
    const draft = JSON.parse(storage.get('inference-v14'));
    assert.equal(draft.sawGameIntro, true);
    assert.equal(draft.plan.rent,0);
    assert.equal(draft.plan.burst,0);
    assert.equal(draft.plan.output,100);
    assert.equal(JSON.parse(draft.log).moves.length,0);
    assert.doesNotMatch(boot('ru',storage).html(), /id="first-title"/);
  }
});

test('An earlier first-turn draft sees the new introduction once and keeps its plan', async () => {
  const storage = new Map();
  await boot('ru',storage).click({action: 'firstMap'});
  const draft = JSON.parse(storage.get('inference-v14'));
  delete draft.sawGameIntro;
  draft.enteredCampus = true;
  draft.plan.rent = 8;
  storage.set('inference-v14', JSON.stringify(draft));
  const returning = boot('ru',storage);
  assert.match(returning.html(), /id="first-title"/);
  await returning.click({action: 'firstMap'});
  const resumed = JSON.parse(storage.get('inference-v14'));
  assert.equal(resumed.sawGameIntro, true);
  assert.equal(resumed.plan.rent, 8);
  assert.equal(JSON.parse(resumed.log).moves.length, 0);
  assert.doesNotMatch(boot('ru',storage).html(), /id="first-title"/);
});

test('Back to map keeps all three first choices and the draft on mobile', async () => {
  const storage=new Map();
  const app=boot('ru',storage,true);
  await app.click({action:'firstMap'});
  for(const x of ['burst','rent','output']){
    await app.click({x});
    assert.ok(app.html().includes('data-side="inspect"'));
    await app.click({x:'dismiss'});
    const strip=app.html().split('class="first-turn"')[1].split('</section>')[0];
    for(const k of ['burst','rent','output'])assert.ok(strip.includes('data-x="'+k+'"'));
    assert.ok(!app.html().includes('class="intro14"'));
  }
  for(const [x,v] of [['output','125'],['burst','4']]){
    await app.click({x});
    await app.click({xset:x,v});
    await app.click({x:'dismiss'});
  }
  const plan=JSON.parse(storage.get('inference-v14')).plan;
  assert.equal(plan.output,125);
  assert.equal(plan.burst,4);
  const resumed=boot('ru',storage,true);
  await resumed.click({x:'burst'});
  const view=resumed.html().replace(/\s/g,'');
  assert.ok(view.includes('$28590→$0'));
  assert.ok(view.includes('Эффектоднойправки'));
  assert.ok(view.includes('−$12,0K'));
});
