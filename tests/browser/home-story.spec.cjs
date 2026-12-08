const {test,expect,frameLimitedSource}=require('./fixtures.cjs');
test.describe('computer story @scene',()=>{

// The ranking API is mocked: these tests cover the story screen and its page;
// the server rules (distinct endings) have their own tests in test_games.py.
async function setup(page){
 await page.route('**/api/lab/hermes-chat/session',route=>route.fulfill({json:{available:false,authenticated:false}}));
 const api={scores:[],runs:0};
 await page.route('**/api/games/player',route=>route.fulfill({json:{name:route.request().postDataJSON().name,token:'token-1'}}));
 await page.route('**/api/games/*/runs',route=>{api.runs++;return route.fulfill({json:{run:`run-${api.runs}`}});});
 await page.route('**/api/games/story/scores',route=>{const body=route.request().postDataJSON();api.scores.push(body);const found=new Set(api.scores.map(s=>s.score)).size;return route.fulfill({json:{score:found,best:found,rank:1,endings:8}});});
 await page.route('**/api/games/*/leaderboard*',route=>route.fulfill({json:{entries:[]}}));
 await page.route('**/js/home-scene.js',async route=>{
  const response=await route.fetch(),source=await response.text();
  const helpers=`window.__gameQA={get game(){return game;},get rig(){return rig;},place(x,z){rig.root.position.set(x,0,z);},get marker(){return sets.get(currentScenario).root.getObjectByName('game-marker')?.visible;},};`;
  await route.fulfill({response,body:frameLimitedSource(source.replace('function report(){',helpers+'function report(){'))});
 });
 await page.goto('/');await expect(page.locator('body')).toHaveAttribute('data-ready','true',{timeout:45000});
 await toRoom(page);
 return api;
}
// The story's computer is in the bedroom, chosen in the settings (the site opens on the wallpaper).
async function toRoom(page){await page.locator('#home-settings-toggle').click();await page.locator('[name="home-scenario"][value="room"]').check();await expect(page.locator('#home-scene')).toHaveAttribute('data-scenario','room',{timeout:30000});}
const qa=(page,fn,arg)=>page.evaluate(fn,arg);
const story=page=>qa(page,()=>{const q=__gameQA.game.qa;return {phase:q.phase,node:q.node,menu:q.menu,index:q.index,found:q.found,typing:q.typing};});
// Games start inside the scene: explore, walk up to the object under the big
// arrow and press E (there is no menu button for them).
async function open(page,x,z){
 await page.getByRole('button',{name:'Explorar cenário',exact:true}).click();await page.evaluate(([x,z])=>__gameQA.place(x,z),[x,z]);
 await expect(page.locator('#home-interact')).toBeVisible();await page.keyboard.press('e');await expect(page.locator('#game-dialog')).toBeVisible();
}
async function begin(page,name='Leitor Azul'){
 await open(page,2.4,-1.2);
 await expect(page.locator('#game-title')).toHaveText('Código-Fonte');await expect(page.locator('#story-intro')).toBeVisible();await expect(page.locator('#game-intro')).toBeHidden();
 await page.locator('#game-name').fill(name);await page.locator('#game-start').click();
 await expect(page.locator('.story-screen canvas')).toBeVisible();await expect(page.locator('#game-dialog')).toBeHidden();
 await expect.poll(()=>qa(page,()=>__gameQA.game?.qa.phase)).toBe('title');
}
// Lets the text type out (or skips it) and waits for the choices.
async function choices(page,skip=true){
 if(skip)await qa(page,()=>__gameQA.game.qa.skip());
 await expect.poll(async()=>(await story(page)).menu.length).toBeGreaterThan(0);
}

test('the 8-bit screen boots, types the story and branches to a ranked ending',async({page})=>{
 // With motion allowed the text types letter by letter.
 await page.emulateMedia({reducedMotion:'no-preference'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));const api=await setup(page);await begin(page);
 const options=page.locator('.story-option');
 await expect(options).toHaveCount(3);await expect(options.first()).toHaveText('Começar');
 await page.keyboard.press('Enter');
 await expect.poll(async()=>(await story(page)).node).toBe('start');
 // The text types letter by letter; Enter completes it, then the choices show.
 await expect.poll(async()=>(await story(page)).typing).toBe(true);
 await page.keyboard.press('Enter');await choices(page,false);
 await expect(options).toHaveCount(2);await expect(options.nth(1)).toHaveText('Ler o livro');
 // The two choices are the giant buttons on the desk: red left, blue right.
 await expect(page.locator('.story-choice')).toHaveCount(2);await expect(page.locator('.story-choice').first()).toHaveAttribute('data-side','left');await expect(page.locator('.story-choice').nth(1)).toHaveAttribute('data-side','right');
 await expect(page.locator('.story-screen [aria-live]')).toContainText('2: Ler o livro');
 await page.keyboard.press('ArrowDown');expect((await story(page)).index).toBe(1);await page.keyboard.press('Enter');
 await expect.poll(async()=>(await story(page)).node).toBe('read');await choices(page);
 // Mouse: a click on the red button closes the book.
 await options.first().click();await expect.poll(async()=>(await story(page)).node).toBe('closed');
 await choices(page);await page.keyboard.press('1');await expect.poll(async()=>(await story(page)).node).toBe('me');
 await choices(page);await page.keyboard.press('2');await expect.poll(async()=>(await story(page)).node).toBe('puppet');
 await qa(page,()=>__gameQA.game.qa.skip());await qa(page,()=>__gameQA.game.qa.skip());
 await expect.poll(async()=>(await story(page)).phase).toBe('ending');
 await expect.poll(()=>api.scores.length).toBe(1);
 expect(api.scores[0]).toMatchObject({run:'run-1',name:'Leitor Azul',token:'token-1',score:1,detail:{ending:1}});
 await expect(page.locator('#game-banner')).toContainText('1/8');
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('sato-story-endings')))).toEqual([1]);
 await expect(options).toHaveCount(2);await expect(options.first()).toHaveText('Voltar à última escolha');
 // Back to the last choice, the other branch is a good ending with a fresh run.
 await options.first().click();await expect.poll(async()=>(await story(page)).node).toBe('me');
 await choices(page);await page.keyboard.press('1');await expect.poll(async()=>(await story(page)).node).toBe('free');
 await qa(page,()=>__gameQA.game.qa.skip());await qa(page,()=>__gameQA.game.qa.skip());
 await expect.poll(()=>api.scores.length).toBe(2);expect(api.scores[1]).toMatchObject({run:'run-2',score:2,detail:{ending:2}});
 expect((await story(page)).found).toEqual([1,2]);
 // The 3D robot stands beside the desk; the story is drawn on the computer's own screen.
 const robot=await qa(page,()=>__gameQA.rig.root.position.toArray());expect(robot[0]).toBeCloseTo(2.05,1);expect(robot[2]).toBeCloseTo(-1.55,1);
 await page.locator('#game-quit').click();await expect(page.locator('.story-screen')).toHaveCount(0);await expect(page.locator('#game-layer')).toBeHidden();
 expect(errors).toEqual([]);
});

test('the timer picks the highlighted choice and can be turned off on the title screen',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await setup(page);
 await page.addInitScript(()=>localStorage.setItem('sato-story-timer','on'));await page.reload();
 await expect(page.locator('body')).toHaveAttribute('data-ready','true',{timeout:45000});await toRoom(page);
 await begin(page);
 await page.locator('.story-option').first().click();await choices(page);
 await expect.poll(()=>qa(page,()=>__gameQA.game.qa.timeLeft),{timeout:15000}).toBeLessThan(9);
 await expect.poll(async()=>(await story(page)).node,{timeout:15000}).toBe('dream');
 await choices(page);await expect(page.locator('.story-option')).toHaveText(['> continuar']);await page.keyboard.press('Enter');
 await expect.poll(async()=>(await story(page)).node).toBe('again');
 await page.locator('#game-quit').click();
 await begin(page);
 await page.locator('.story-option').nth(2).click();
 expect(await qa(page,()=>__gameQA.game.qa.timer)).toBe(false);await expect(page.locator('.story-option').nth(2)).toHaveText('Tempo: desligado');
 expect(await page.evaluate(()=>localStorage.getItem('sato-story-timer'))).toBe('off');
 expect(errors).toEqual([]);
});

test('production on fire sends the robot to defend the lab',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));const api=await setup(page);await begin(page);
 await qa(page,()=>__gameQA.game.qa.go('fire'));await qa(page,()=>__gameQA.game.qa.skip());await qa(page,()=>__gameQA.game.qa.skip());
 await expect.poll(async()=>(await story(page)).phase).toBe('ending');await expect.poll(()=>api.scores.length).toBe(1);
 await expect(page.locator('.story-option').nth(2)).toHaveText('Defender o lab');
 await page.locator('.story-option').nth(2).click();
 await expect(page.locator('#home')).toHaveAttribute('data-scenario','lab',{timeout:30000});
 await expect(page.locator('#game-dialog')).toBeVisible({timeout:30000});await expect(page.locator('#game-title')).toHaveText('Teste de combate');
 expect(errors).toEqual([]);
});

test('on a phone the computer fills the view and the desk buttons answer to taps',async({page})=>{
 await page.setViewportSize({width:393,height:852});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await setup(page);await begin(page);
 // The screen overlay follows the zoomed-in CRT; the blue button confirms START.
 await expect.poll(async()=>(await page.locator('.story-display').boundingBox())?.width??0).toBeGreaterThan(160);
 const box=await page.locator('.story-display').boundingBox();
 expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(393);expect(box.y+box.height).toBeLessThan(852*.7);
 const red=await page.locator('.story-pad[data-side=left]').boundingBox(),blue=await page.locator('.story-pad[data-side=right]').boundingBox();
 expect(red.y).toBeGreaterThan(box.y+box.height);expect(blue.x).toBeGreaterThan(red.x);
 await page.locator('.story-pad[data-side=left]').click();await expect.poll(async()=>(await story(page)).index).toBe(1);
 await page.locator('.story-pad[data-side=left]').click();await page.locator('.story-pad[data-side=left]').click();await expect.poll(async()=>(await story(page)).index).toBe(0);
 await page.locator('.story-pad[data-side=right]').click();
 await expect.poll(async()=>(await story(page)).node).toBe('start');
 await page.locator('.story-display').click({position:{x:20,y:20}});await choices(page,false);
 expect(errors).toEqual([]);
});
});
