const {test,expect,frameLimitedSource}=require('./fixtures.cjs');
test.describe('forest archery @scene',()=>{

// The ranking API is mocked: these tests cover the game and its page; the
// server rules have their own tests (tests/test_games.py).
async function setup(page,{claim}={}){
 await page.route('**/api/lab/hermes-chat/session',route=>route.fulfill({json:{available:false,authenticated:false}}));
 const api={scores:[],claims:[]};
 await page.route('**/api/games/player',route=>{const body=route.request().postDataJSON();api.claims.push(body);return claim?claim(route,body):route.fulfill({json:{name:body.name,token:'token-1'}});});
 await page.route('**/api/games/archery/runs',route=>route.fulfill({json:{run:'run-1'}}));
 await page.route('**/api/games/archery/scores',route=>{const body=route.request().postDataJSON();api.scores.push(body);return route.fulfill({json:{score:body.score,best:body.score,rank:1}});});
 await page.route('**/api/games/archery/leaderboard*',route=>route.fulfill({json:{game:'archery',entries:api.scores.length?[{rank:1,name:'Robô Azul',score:api.scores[0].score}]:[]}}));
 await page.route('**/js/home-scene.js',async route=>{
  const response=await route.fetch(),source=await response.text();
  const helpers=`window.__gameQA={get game(){return game;},get rig(){return rig.root.position.toArray();},place(x,z){rig.root.position.set(x,0,z);},get marker(){return sets.get(currentScenario).root.getObjectByName('game-marker')?.visible;},get bow(){return !!rig.root.getObjectByName('archery-bow');}};`;
  await route.fulfill({response,body:frameLimitedSource(source.replace('function report(){',helpers+'function report(){'))});
 });
 await page.goto('/');await expect(page.locator('body')).toHaveAttribute('data-ready','true',{timeout:45000});await page.locator('#home-settings-toggle').click();await page.locator('[name="home-scenario"][value="forest"]').check();
 await expect(page.locator('#home')).toHaveAttribute('data-scenario','forest',{timeout:30000});
 return api;
}
// Games start inside the scene: explore, walk up to the object under the big
// arrow and press E (there is no menu button for them).
async function open(page,x,z){
 await page.getByRole('button',{name:'Explorar cenário',exact:true}).click();await page.evaluate(([x,z])=>__gameQA.place(x,z),[x,z]);
 await expect(page.locator('#home-interact')).toBeVisible();await page.keyboard.press('e');await expect(page.locator('#game-dialog')).toBeVisible();
}
async function begin(page,name='Robô Azul'){
 await open(page,-2.7,2.8);
 await page.locator('#game-name').fill(name);await page.locator('#game-start').click();
 await expect(page.locator('#game-layer')).toBeVisible();await expect(page.locator('#game-dialog')).toBeHidden();
}
// Skips the countdown and waits for a target standing still, fully up, with
// time left for the arrow to reach it.
async function standingTarget(page){
 await page.evaluate(()=>__gameQA.game.qa.skip(3));
 await expect.poll(()=>page.evaluate(()=>__gameQA.game.qa.targets.findIndex(t=>t.state==='up'&&!t.to&&t.stay-t.age>1.2)),{timeout:20000}).toBeGreaterThan(-1);
 return page.evaluate(()=>__gameQA.game.qa.targets.findIndex(t=>t.state==='up'&&!t.to&&t.stay-t.age>1.2));
}

test('play from the forest: aim, draw, hit, then the round is ranked under the chosen name',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));const api=await setup(page);
 await expect(page.locator('#home-play')).toHaveCount(0);expect(await page.evaluate(()=>__gameQA.marker)).toBe(true);
 // The countdown lasts 3 s; record what it shows, so a slow runner cannot miss it.
 await page.evaluate(()=>{window.__countdown=[];const el=document.getElementById('game-countdown');new MutationObserver(()=>window.__countdown.push(el.textContent)).observe(el,{childList:true,characterData:true,subtree:true});});
 await begin(page);
 expect(await page.evaluate(()=>__gameQA.marker)).toBe(false);
 // The chat steps aside and the HUD counts down.
 await expect(page.locator('#home-chat')).toBeHidden();await expect(page.locator('#game-time')).toHaveText('60');
 await expect.poll(()=>page.evaluate(()=>window.__countdown.some(text=>/[123]/.test(text)))).toBe(true);
 // The robot stands on the range holding a bow.
 expect(await page.evaluate(()=>!!__gameQA.game&&__gameQA.bow)).toBe(true);
 const index=await standingTarget(page);
 const shot=await page.evaluate(async i=>{
  // The +points pop lives under a second; count it as it appears, so a slow
  // runner cannot miss it.
  window.__pops=0;new MutationObserver(list=>{for(const m of list)for(const n of m.addedNodes)if(n.classList?.contains('game-pop'))window.__pops++;}).observe(document.getElementById('game-layer'),{childList:true,subtree:true});
  const qa=__gameQA.game.qa,target=qa.targets[i],center=target.disc.getWorldPosition(target.disc.position.clone());
  qa.aimAt(center);qa.draw(1);await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));qa.release();
  return {shots:__gameQA.game.stats.shots};
 },index);
 expect(shot.shots).toBe(1);
 await expect.poll(()=>page.evaluate(()=>__gameQA.game.stats.hits),{timeout:5000}).toBe(1);
 const hit=await page.evaluate(()=>__gameQA.game.stats);expect(hit.score).toBeGreaterThan(0);
 await expect(page.locator('#game-score')).toHaveText(String(hit.score));expect(await page.evaluate(()=>window.__pops)).toBe(1);
 // Time's up: the score goes to the server with the run and the token.
 await page.evaluate(()=>__gameQA.game.qa.skip(61));
 await expect(page.locator('#game-dialog')).toBeVisible();await expect(page.locator('#game-final')).toHaveText(String(hit.score));
 expect(api.scores).toEqual([{run:'run-1',name:'Robô Azul',token:'token-1',score:hit.score,detail:{hits:1,shots:1,best_streak:1,bullseyes:hit.bullseyes}}]);
 await expect(page.locator('#game-rank')).toContainText('1');await expect(page.locator('#game-board li')).toHaveCount(1);
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('sato-games-player')))).toEqual({name:'Robô Azul',token:'token-1'});
 // Closing puts the page back and the robot back at its place.
 await page.locator('#game-close').click();await expect(page.locator('#game-layer')).toBeHidden();
 await expect(page.locator('#home')).not.toHaveAttribute('data-game',/./);await expect(page.locator('#home-chat')).toBeVisible();
 expect(await page.evaluate(()=>__gameQA.game)).toBe(null);
 const [x,,z]=await page.evaluate(()=>__gameQA.rig);expect(Math.hypot(x,z)).toBeLessThan(.01);
 expect(errors).toEqual([]);
});

test('mouse hold, keyboard Space and a touch slingshot each shoot an arrow',async({page})=>{
 await setup(page);await begin(page);await page.evaluate(()=>__gameQA.game.qa.skip(3));await page.waitForTimeout(100);
 const shots=()=>page.evaluate(()=>__gameQA.game.stats.shots);
 await page.mouse.move(700,380);await page.mouse.down();await page.waitForTimeout(450);await page.mouse.up();
 await expect.poll(shots).toBe(1);
 await page.waitForTimeout(350);await page.keyboard.press('ArrowLeft');await page.keyboard.down('Space');await page.waitForTimeout(450);await page.keyboard.up('Space');
 await expect.poll(shots).toBe(2);
 await page.waitForTimeout(350);
 await page.locator('#game-layer').evaluate(layer=>{
  const fire=(type,x,y)=>layer.dispatchEvent(new PointerEvent(type,{pointerType:'touch',pointerId:7,button:0,clientX:x,clientY:y,bubbles:true}));
  fire('pointerdown',700,600);fire('pointermove',680,720);fire('pointermove',660,800);fire('pointerup',660,800);
 });
 await expect.poll(shots).toBe(3);
 // A tap that barely moves does not shoot.
 await page.waitForTimeout(350);
 await page.locator('#game-layer').evaluate(layer=>{const fire=type=>layer.dispatchEvent(new PointerEvent(type,{pointerType:'touch',pointerId:8,button:0,clientX:500,clientY:500,bubbles:true}));fire('pointerdown');fire('pointerup');});
 await page.waitForTimeout(200);expect(await shots()).toBe(3);
 // Esc leaves the game.
 await page.keyboard.press('Escape');await expect(page.locator('#game-layer')).toBeHidden();
});

test('a name owned by someone else keeps the dialog open with the reason',async({page})=>{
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
 await page.keyboard.press('e');await expect(page.locator('#game-dialog')).toBeVisible();
});
});
