const {test,expect,frameLimitedSource}=require('./fixtures.cjs');
test.describe('lab combat @scene',()=>{

// The ranking API is mocked: these tests cover the game and its page; the
// server rules have their own tests (tests/test_games.py).
async function setup(page){
 await page.route('**/api/lab/hermes-chat/session',route=>route.fulfill({json:{available:false,authenticated:false}}));
 const api={scores:[]};
 await page.route('**/api/games/player',route=>route.fulfill({json:{name:route.request().postDataJSON().name,token:'token-1'}}));
 await page.route('**/api/games/combat/runs',route=>route.fulfill({json:{run:'run-1'}}));
 await page.route('**/api/games/combat/scores',route=>{const body=route.request().postDataJSON();api.scores.push(body);return route.fulfill({json:{score:body.score,best:body.score,rank:1}});});
 await page.route('**/api/games/combat/leaderboard*',route=>route.fulfill({json:{game:'combat',entries:api.scores.map((s,i)=>({rank:i+1,name:s.name,score:s.score}))}}));
 await page.route('**/js/home-scene.js',async route=>{
  const response=await route.fetch(),source=await response.text();
  const helpers=`window.__gameQA={get game(){return game;},get rig(){return rig;},place(x,z){rig.root.position.set(x,0,z);},get marker(){return sets.get(currentScenario).root.getObjectByName('game-marker')?.visible;},};`;
  await route.fulfill({response,body:frameLimitedSource(source.replace('function report(){',helpers+'function report(){'))});
 });
 await page.goto('/');await expect(page.locator('body')).toHaveAttribute('data-ready','true',{timeout:45000});await page.locator('#home-settings-toggle').click();await page.locator('[name="home-scenario"][value="lab"]').check();
 await expect(page.locator('#home')).toHaveAttribute('data-scenario','lab',{timeout:30000});
 return api;
}
// Games start inside the scene: explore, walk up to the object under the big
// arrow and press E (there is no menu button for them).
async function open(page,x,z){
 await page.getByRole('button',{name:'Explorar cenário',exact:true}).click();await page.evaluate(([x,z])=>__gameQA.place(x,z),[x,z]);
 await expect(page.locator('#home-interact')).toBeVisible();await page.keyboard.press('e');await expect(page.locator('#game-dialog')).toBeVisible();
}
async function begin(page,name='Espada Azul'){
 await open(page,-2.6,2.6);
 await expect(page.locator('#game-title')).toHaveText('Teste de combate');await expect(page.locator('#combat-intro')).toBeVisible();await expect(page.locator('#game-intro')).toBeHidden();
 await page.locator('#game-name').fill(name);await page.locator('#game-start').click();
 await expect(page.locator('#game-layer')).toBeVisible();await expect(page.locator('#game-dialog')).toBeHidden();
 await expect.poll(()=>page.evaluate(()=>!!__gameQA.game)).toBe(true);
}
const qa=(page,fn,arg)=>page.evaluate(fn,arg);
// Skips the countdown and stops the automatic waves, for robots placed by hand.
async function arena(page){
 await qa(page,()=>__gameQA.game.qa.skip(3));
 await expect.poll(()=>qa(page,()=>__gameQA.game.phase)).toBe('play');
 await qa(page,()=>__gameQA.game.qa.manual());
}

test('the sword cuts robots down, they fall like rag dolls, and a lost fight is ranked',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));const api=await setup(page);
 expect(await page.evaluate(()=>__gameQA.marker)).toBe(true);
 await begin(page);
 expect(await page.evaluate(()=>__gameQA.marker)).toBe(false);
 await expect(page.locator('#home-chat')).toBeHidden();await expect(page.locator('[data-for=combat].game-hud')).toBeVisible();await expect(page.locator('[data-for=archery].game-hud')).toBeHidden();
 await expect(page.locator('#game-hp')).toHaveAttribute('aria-valuenow','100');
 // The right arm stretches into a long blade.
 await expect.poll(()=>qa(page,()=>__gameQA.rig.arms[1].mesh.scale.y),{timeout:5000}).toBeGreaterThan(3);
 await arena(page);
 await qa(page,()=>{const q=__gameQA.game.qa;q.spawnAt(-.5,-1.7,{hp:3,peaceful:true});q.spawnAt(.7,-1.8,{hp:3,peaceful:true});});
 // A three-hit combo: the last swing spins all the way round.
 await page.keyboard.press('j');
 // The blade leaves a short blue trail behind it.
 await expect.poll(()=>qa(page,()=>__gameQA.game.qa.trail)).toBeGreaterThan(1);
 for(let i=0;i<3;i++){await page.waitForTimeout(300);await page.keyboard.press('j');}
 await expect.poll(()=>qa(page,()=>__gameQA.game.stats.kills),{timeout:8000}).toBe(2);
 const stats=await qa(page,()=>__gameQA.game.stats);expect(stats.hits).toBeGreaterThanOrEqual(4);expect(stats.score).toBeGreaterThan(0);expect(stats.best_combo).toBeGreaterThanOrEqual(4);
 await expect(page.locator('.game-pop').first()).toBeVisible();await expect(page.locator('#game-points')).toHaveText(String(stats.score));
 // Knocked away, tumbling, then lying with the ball on the floor.
 await expect.poll(()=>qa(page,()=>__gameQA.game.qa.enemies.filter(e=>e.state==='dead').map(e=>+e.pos.y.toFixed(2))),{timeout:4000}).toEqual([-.66,-.66]);
 // A punch hurts and throws the robot back; the last one ends the round.
 const index=await qa(page,()=>__gameQA.game.qa.spawnAt(0,-2,{hp:3,peaceful:true}));
 expect(await qa(page,i=>__gameQA.game.qa.hurt(i),index)).toBe(true);
 await expect(page.locator('#game-hp')).not.toHaveAttribute('aria-valuenow','100');
 await qa(page,i=>{const q=__gameQA.game.qa;q.player.hp=5;q.player.guard=0;q.hurt(i);},index);
 await expect(page.locator('#game-dialog')).toBeVisible({timeout:8000});await expect(page.locator('#game-final')).toHaveText(String(stats.score));
 expect(api.scores).toEqual([{run:'run-1',name:'Espada Azul',token:'token-1',score:stats.score,detail:{kills:2,wave:1,hits:stats.hits,best_combo:stats.best_combo}}]);
 await expect(page.locator('#game-board li')).toHaveCount(1);
 // Closing puts the page back and the arm back to its paddle.
 await page.locator('#game-close').click();await expect(page.locator('#game-layer')).toBeHidden();await expect(page.locator('#home-chat')).toBeVisible();
 expect(await qa(page,()=>__gameQA.game)).toBe(null);
 await expect.poll(()=>qa(page,()=>__gameQA.rig.arms[1].mesh.scale.y),{timeout:5000}).toBeLessThan(1.2);
 expect(errors).toEqual([]);
});

test('a dash slips through a punch and leaves afterimages',async({page})=>{
 await setup(page);await begin(page);await arena(page);
 const index=await qa(page,()=>__gameQA.game.qa.spawnAt(0,-2,{hp:3,peaceful:true}));
 const start=await qa(page,()=>__gameQA.game.qa.player.pos.toArray());
 await page.keyboard.down('d');await page.keyboard.press('Shift');
 await expect.poll(()=>qa(page,()=>!!__gameQA.game.qa.player.dash)).toBe(true);
 expect(await qa(page,i=>__gameQA.game.qa.hurt(i),index)).toBe(false);
 await expect.poll(()=>qa(page,()=>__gameQA.game.qa.afterimages)).toBeGreaterThan(1);
 await page.waitForTimeout(400);await page.keyboard.up('d');
 const end=await qa(page,()=>__gameQA.game.qa.player.pos.toArray());expect(end[0]-start[0]).toBeGreaterThan(2);
 expect(await qa(page,()=>__gameQA.game.stats.hp)).toBe(100);
});

test('touch: drag on the left to move, buttons to attack and dash',async({page})=>{
 await setup(page);await begin(page);await arena(page);
 const start=await qa(page,()=>__gameQA.game.qa.player.pos.toArray());
 await page.locator('#game-layer').evaluate(layer=>{
  const r=layer.getBoundingClientRect(),fire=(type,x,y)=>layer.dispatchEvent(new PointerEvent(type,{pointerType:'touch',pointerId:3,button:0,clientX:r.left+x,clientY:r.top+y,bubbles:true}));
  fire('pointerdown',120,500);fire('pointermove',120,420);window.__lift=()=>fire('pointerup',120,420);
 });
 await expect(page.locator('.combat-stick')).toBeVisible();
 await expect.poll(()=>qa(page,s=>__gameQA.game.qa.player.pos.z-s,start[2])).toBeLessThan(-1);
 await page.evaluate(()=>window.__lift());await expect(page.locator('.combat-stick')).toBeHidden();
 // The attack pad is a stick: drag to aim, let go to strike that way.
 await page.locator('#combat-attack').evaluate(pad=>{
  const r=pad.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;
  window.__pad=(type,x,y)=>pad.dispatchEvent(new PointerEvent(type,{pointerType:'touch',pointerId:4,button:0,clientX:cx+x,clientY:cy+y,bubbles:true,cancelable:true}));
  window.__pad('pointerdown',0,0);window.__pad('pointermove',40,0);
 });
 expect(await qa(page,()=>!!__gameQA.game.qa.player.swing)).toBe(false);
 await page.evaluate(()=>window.__pad('pointerup',40,0));
 expect(await qa(page,()=>!!__gameQA.game.qa.player.swing)).toBe(true);
 expect(await qa(page,()=>__gameQA.game.qa.player.yaw)).toBeCloseTo(Math.PI/2,1);
 // Held until charged, letting go spins the blade all the way round.
 await page.waitForTimeout(600);
 await page.evaluate(()=>window.__pad('pointerdown',0,0));
 await expect.poll(()=>qa(page,()=>!!__gameQA.game.qa.player.charge?.full),{timeout:4000}).toBe(true);
 await expect(page.locator('#combat-attack')).toHaveAttribute('data-full','true');
 await page.evaluate(()=>window.__pad('pointerup',0,0));
 expect(await qa(page,()=>!!__gameQA.game.qa.player.swing?.spin)).toBe(true);
 expect(await qa(page,()=>__gameQA.game.qa.hilt)).toBe(true);
 await page.waitForTimeout(700);
 await page.locator('#combat-dash').dispatchEvent('pointerdown',{pointerType:'touch',pointerId:5,button:0});
 expect(await qa(page,()=>!!__gameQA.game.qa.player.dash)).toBe(true);
});

test('waves announce themselves and a cleared wave brings the next, bigger one',async({page})=>{
 await setup(page);await begin(page);await qa(page,()=>__gameQA.game.qa.skip(3));
 await expect(page.locator('#game-banner')).toHaveText('Onda 1');await expect(page.locator('#game-wave')).toHaveText('1');
 // Robots are marked on the floor, then drop in and come for the player.
 await expect.poll(()=>qa(page,()=>__gameQA.game.qa.enemies.some(e=>e.state==='chase'||e.state==='windup')),{timeout:10000}).toBe(true);
 await qa(page,()=>__gameQA.game.qa.clearWave());
 await expect(page.locator('#game-banner')).toHaveText('Onda 1 concluída',{timeout:5000});
 await expect(page.locator('#game-wave')).toHaveText('2',{timeout:8000});await expect(page.locator('#game-banner')).toHaveText('Onda 2');
 expect(await qa(page,()=>__gameQA.game.stats.score)).toBeGreaterThanOrEqual(500);
 await page.keyboard.press('Escape');await expect(page.locator('#game-layer')).toBeHidden();
});

test('exploring to the lab console offers the combat test',async({page})=>{
 await setup(page);
 await page.getByRole('button',{name:'Explorar cenário',exact:true}).click();
 await page.evaluate(()=>__gameQA.place(-2.6,2.6));
 const interact=page.locator('#home-interact');await expect(interact).toBeVisible();await expect(interact).toContainText('Entrar no teste de combate');
 await page.keyboard.press('e');await expect(page.locator('#game-dialog')).toBeVisible();await expect(page.locator('#game-title')).toHaveText('Teste de combate');
});
});
