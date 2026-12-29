const {test,expect,frameLimitedSource,sayHello}=require('./fixtures.cjs');
test.describe('forest archery @scene',()=>{

// The ranking API is mocked: these tests cover the game and its page; the
// server rules have their own tests (tests/test_games.py).
async function setup(page,{claim,range=true}={}){
 // The range is closed for now (RANGE_OPEN in home-forest.js); the game keeps
 // its tests, played with it open.
 if(range)await page.route('**/js/home-forest.js*',async route=>{const response=await route.fetch(),body=(await response.text()).replace('RANGE_OPEN=false','RANGE_OPEN=true');expect(body).toContain('RANGE_OPEN=true');await route.fulfill({response,body});});
 await page.route('**/api/lab/hermes-chat/session',route=>route.fulfill({json:{available:false,authenticated:false}}));
 const api={scores:[],claims:[]};
 await page.route('**/api/games/player',route=>{const body=route.request().postDataJSON();api.claims.push(body);return claim?claim(route,body):route.fulfill({json:{name:body.name,token:'token-1'}});});
 await page.route('**/api/games/archery/runs',route=>route.fulfill({json:{run:'run-1'}}));
 await page.route('**/api/games/archery/scores',route=>{const body=route.request().postDataJSON();api.scores.push(body);return route.fulfill({json:{score:body.score,best:body.score,rank:1}});});
 await page.route('**/api/games/archery/leaderboard*',route=>route.fulfill({json:{game:'archery',entries:api.scores.length?[{rank:1,name:'Robô Azul',score:api.scores[0].score}]:[]}}));
 await page.route('**/js/home-scene.js',async route=>{
  const response=await route.fetch(),source=await response.text();
  const helpers=`window.__gameQA={get game(){return game;},get rig(){return rig.root.position.toArray();},place(x,z){rig.root.position.set(x*2,0,z*2);},get marker(){return !!sets.get(currentScenario).root.getObjectByName('game-marker');},get bow(){return !!rig.root.getObjectByName('archery-bow');}};`;
  await route.fulfill({response,body:frameLimitedSource(source.replace('function report(){',helpers+'function report(){'))});
 });
 await page.goto('/');await expect(page.locator('body')).toHaveAttribute('data-ready','true',{timeout:45000});await sayHello(page);await page.locator('#home-settings-toggle').click();await page.locator('[name="home-scenario"][value="forest"]').check();
 await expect(page.locator('#home')).toHaveAttribute('data-scenario','forest',{timeout:30000});
 return api;
}
// Games start inside the scene: explore, walk up to the object under the big
// arrow and press E (there is no menu button for them).
async function open(page,x,z){
 if(await page.locator('#home-explore').getAttribute('aria-pressed')!=='true')await page.locator('#home-explore').click();await page.evaluate(([x,z])=>__gameQA.place(x,z),[x,z]);
 await expect(page.locator('#home-interact')).toBeVisible();await page.keyboard.press('e');await expect(page.locator('#game-layer')).toBeVisible();await expect(page.locator('#game-dialog')).toBeHidden();
 // The layer shows before the game module has loaded.
 await page.waitForFunction(()=>!!__gameQA.game,null,{timeout:30000});
}
async function begin(page,name='Robô Azul'){
 await open(page,-2.7,2.8);
 await expect(page.locator('#game-layer')).toBeVisible();await expect(page.locator('#game-dialog')).toBeHidden();
}
// Freezes the round (a slow runner cannot move it between two checks), skips
// the countdown and steps until a target stands still, fully up, with time
// left for the arrow to reach it.
async function standingTarget(page){
 const index=await page.evaluate(()=>{
  const qa=__gameQA.game.qa,pick=()=>qa.targets.findIndex(t=>t.state==='up'&&!t.to&&t.stay-t.age>1.2);
  qa.freeze(true);qa.skip(3);for(let i=0;i<20*60&&pick()<0;i++)qa.step(1/60);return pick();
 });
 expect(index).toBeGreaterThan(-1);return index;
}

test('play from the forest: aim, draw, hit, then the score shows and the playable mode comes back',{tag:'@smoke'},async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));const api=await setup(page);
 await expect(page.locator('#home-play')).toHaveCount(0);expect(await page.evaluate(()=>__gameQA.marker)).toBe(false);
 // The countdown lasts 3 s; record what it shows, so a slow runner cannot miss it.
 await page.evaluate(()=>{window.__countdown=[];const el=document.getElementById('game-countdown');new MutationObserver(()=>window.__countdown.push(el.textContent)).observe(el,{childList:true,characterData:true,subtree:true});});
 await begin(page);
 // The chat steps aside and the HUD counts down.
 await expect(page.locator('#home-chat')).toBeHidden();await expect(page.locator('#game-time')).toHaveText('60',{timeout:30000});
 await expect.poll(()=>page.evaluate(()=>window.__countdown.some(text=>/[123]/.test(text))),{timeout:30000}).toBe(true);
 // The robot stands on the range holding a bow.
 expect(await page.evaluate(()=>!!__gameQA.game&&__gameQA.bow)).toBe(true);
 const index=await standingTarget(page);
 const shot=await page.evaluate(async i=>{
  // The +points pop lives under a second; count it as it appears, so a slow
  // runner cannot miss it.
  window.__pops=0;new MutationObserver(list=>{for(const m of list)for(const n of m.addedNodes)if(n.classList?.contains('game-pop'))window.__pops++;}).observe(document.getElementById('game-layer'),{childList:true,subtree:true});
  const qa=__gameQA.game.qa,target=qa.targets[i],center=target.disc.getWorldPosition(target.disc.position.clone());
  qa.aimAt(center);qa.draw(1);qa.release();qa.step(1.5);
  return {shots:__gameQA.game.stats.shots};
 },index);
 expect(shot.shots).toBe(1);
 expect(await page.evaluate(()=>__gameQA.game.stats.hits)).toBe(1);
 const hit=await page.evaluate(()=>__gameQA.game.stats);expect(hit.score).toBeGreaterThan(0);
 await expect(page.locator('#game-score')).toHaveText(String(hit.score));expect(await page.evaluate(()=>window.__pops)).toBe(1);
 // Time's up: the score shows in the middle (no ranking for now) and the
 // scene goes back to the playable mode, the robot where it stood.
 await page.evaluate(()=>{const qa=__gameQA.game.qa;qa.freeze(false);qa.skip(61);});
 await expect(page.locator('#game-banner')).toHaveText(`Pontuação: ${hit.score}`);await expect(page.locator('#game-dialog')).toBeHidden();
 await expect(page.locator('#game-layer')).toBeHidden({timeout:5000});await expect(page.locator('#home-explore')).toHaveAttribute('aria-pressed','true');
 expect(api.scores).toEqual([]);expect(api.claims).toEqual([]);
 await expect(page.locator('#home')).not.toHaveAttribute('data-game',/./);await expect(page.locator('#home-interact')).toBeVisible();
 expect(await page.evaluate(()=>__gameQA.game)).toBe(null);
 const [x,,z]=await page.evaluate(()=>__gameQA.rig);expect(Math.hypot(x/2+2.7,z/2-2.8)).toBeLessThan(1.5);
 expect(errors).toEqual([]);
});

test('mouse hold, keyboard Space and a touch hold each shoot an arrow',async({page})=>{
 await setup(page);await begin(page);
 // The round is frozen; holding the draw and the reload are stepped by hand.
 const step=seconds=>page.evaluate(seconds=>__gameQA.game.qa.step(seconds),seconds);
 await page.evaluate(()=>{const qa=__gameQA.game.qa;qa.freeze(true);qa.skip(3);qa.step(.1);});
 const shots=()=>page.evaluate(()=>__gameQA.game.stats.shots);
 await page.mouse.move(700,380);await page.mouse.down();await step(.45);await page.mouse.up();
 await expect.poll(shots).toBe(1);
 await step(.35);await page.keyboard.press('ArrowLeft');await page.keyboard.down('Space');await step(.45);await page.keyboard.up('Space');
 await expect.poll(shots).toBe(2);
 await step(.35);
 // Touch: press where the arrow should land and hold. The shot starts short
 // of that point (lower on screen) and climbs to it as the draw fills; moving
 // the finger only moves the point, never the draw.
 const fire=(type,x,y)=>page.locator('#game-layer').evaluate((layer,[type,x,y])=>{const r=layer.getBoundingClientRect();layer.dispatchEvent(new PointerEvent(type,{pointerType:'touch',pointerId:7,button:0,clientX:r.left+x,clientY:r.top+y,bubbles:true}));},[type,x,y]);
 const state=()=>page.evaluate(()=>{const qa=__gameQA.game.qa;return {power:qa.power,...qa.landing()};});
 await fire('pointerdown',700,500);
 const pressed=await state();expect(pressed.power).toBe(0);expect(pressed.y).toBeGreaterThan(560);
 await step(.45);const half=await state();
 expect(half.power).toBeGreaterThan(.4);expect(half.y).toBeLessThan(pressed.y);expect(half.y).toBeGreaterThan(500);
 await fire('pointermove',760,500);const moved=await state();
 expect(moved.power).toBeCloseTo(half.power,5);expect(moved.x).toBeCloseTo(760,0);
 await step(.6);const full=await state();expect(full.power).toBe(1);expect(full.y).toBeCloseTo(500,0);
 await fire('pointerup',760,500);
 await expect.poll(shots).toBe(3);
 // A tap that is not held does not shoot.
 await step(.35);
 await page.locator('#game-layer').evaluate(layer=>{const fire=type=>layer.dispatchEvent(new PointerEvent(type,{pointerType:'touch',pointerId:8,button:0,clientX:500,clientY:500,bubbles:true}));fire('pointerdown');fire('pointerup');});
 await page.waitForTimeout(200);expect(await shots()).toBe(3);
 // Esc leaves the game.
 await page.keyboard.press('Escape');await expect(page.locator('#game-layer')).toBeHidden();
});

test.fixme('a name owned by someone else keeps the dialog open with the reason (ranking paused)',async({page})=>{
 await setup(page,{claim:route=>route.fulfill({status:409,json:{error:'Esse nome já está em uso. Escolha outro.'}})});
 await open(page,-2.7,2.8);await page.locator('#game-name').fill('Alpha');await page.locator('#game-start').click();
 await expect(page.locator('#game-status')).toHaveText('Esse nome já está em uso. Escolha outro.');
 await expect(page.locator('#game-dialog')).toBeVisible();await expect(page.locator('#game-layer')).toBeHidden();
 // Too short a name never reaches the server.
 await page.locator('#game-name').fill('ab');await page.locator('#game-start').click();
 await expect(page.locator('#game-status')).toHaveText('Use de 3 a 16 letras ou números.');
});

test('exploring to the stump offers the game',async({page})=>{
 await setup(page);
 await page.getByRole('button',{name:'Explorar cenário',exact:true}).click();
 await page.evaluate(()=>__gameQA.place(-2.7,2.8));
 const interact=page.locator('#home-interact');await expect(interact).toBeVisible();await expect(interact).toContainText('Jogar tiro ao alvo');
 await page.keyboard.press('e');await expect(page.locator('#game-layer')).toBeVisible();
});
test('for now the stump and its bow are only scenery: no game is offered',async({page})=>{
 await setup(page,{range:false});
 await page.getByRole('button',{name:'Explorar cenário',exact:true}).click();await page.evaluate(()=>__gameQA.place(-2.7,2.8));
 await expect.poll(()=>page.evaluate(()=>__gameQA.rig[2])).toBeGreaterThan(2);await page.waitForTimeout(600);
 await expect(page.locator('#home-interact')).toBeHidden();await page.keyboard.press('e');await expect(page.locator('#game-layer')).toBeHidden();
});
test.describe('with motion on',()=>{
 test.use({reducedMotion:'no-preference'});
 test('the robot picks up the bow in one shot, and lays it back when the visitor leaves',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));await setup(page);
  await open(page,-2.7,2.8);
  // The cutscene hides the HUD while the camera flies from the visit to the range.
  await expect(page.locator('#game-layer')).toHaveAttribute('data-cutscene','true');
  await expect(page.locator('#game-time')).toBeHidden();
  await expect(page.locator('#game-layer')).not.toHaveAttribute('data-cutscene',/./,{timeout:30000});
  await expect.poll(()=>page.evaluate(()=>__gameQA.game?.phase),{timeout:30000}).toMatch(/countdown|playing/);
  expect(await page.evaluate(()=>__gameQA.bow)).toBe(true);
  // Leaving plays the way back before the visit resumes.
  await page.keyboard.press('Escape');await expect(page.locator('#game-layer')).toBeHidden();
  await expect(page.locator('#home')).toHaveAttribute('data-game-leaving','true');
  await expect(page.locator('#home')).not.toHaveAttribute('data-game-leaving',/./,{timeout:30000});
  expect(await page.evaluate(()=>__gameQA.bow)).toBe(false);
  expect(errors).toEqual([]);
 });
});
});
