const {test,expect,frameLimitedSource}=require('./fixtures.cjs');

async function routes(page,{authenticated=false}={}){
 const posts=[];
 await page.route('**/api/lab/hermes-chat/session',route=>route.fulfill({json:{available:true,authenticated,csrf:'test-csrf'}}));
 await page.route('**/api/lab/hermes-chat/conversations*',route=>route.fulfill({json:{conversations:[]}}));
 await page.route('**/api/lab/hermes-chat/history?**',route=>route.fulfill({json:{jobs:[]}}));
 await page.route('**/api/lab/hermes-chat/jobs',route=>{posts.push(route.request().postDataJSON());return route.fulfill({status:500,json:{error:'Unexpected model request'}});});
 await page.route('**/api/sato-agent/suggestions*',route=>route.fulfill({json:{suggestions:[
  {id:'about',question:'Quem é Sato?',answer:'Léo Sato é desenvolvedor de software, com experiência em back-end e formação em Engenharia de Software.'},
  {id:'work',question:'No que ele tem trabalhado?',answer:'Léo tem desenvolvido jogos e experiências interativas, além de projetos de software.'},
  {id:'rabbit',question:'Imite um coelho',command:'/mimic coelho'},
 ]}}));
 return posts;
}

test('suggestion chips work before login, pop in above the composer and leave after the first message',async({page})=>{
 await page.setViewportSize({width:393,height:852});
 await page.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:original.call(this,type,...args);};});
 const posts=await routes(page);await page.goto('/');await expect(page.locator('body')).toHaveAttribute('data-ready','true');
 const chips=page.locator('#home-suggestions .suggestion-chip');await expect(page.locator('#home-suggestions')).toBeVisible();await expect(chips).toHaveCount(3);
 await expect(page.locator('#robot-curiosity')).toHaveCount(0);
 const row=await page.locator('#home-suggestions').boundingBox(),composer=await page.locator('.home-composer').boundingBox();
 expect(row.y+row.height).toBeLessThanOrEqual(composer.y+2);expect(row.x).toBeGreaterThanOrEqual(0);expect(row.x+row.width).toBeLessThanOrEqual(393);
 expect(await page.locator('#home-suggestions').evaluate(el=>getComputedStyle(el).overflowX)).toBe('auto');
 await expect(page.locator('#home-input')).toHaveAttribute('placeholder','Pergunte algo…');
 await page.getByRole('button',{name:'Quem é Sato?',exact:true}).click();
 await expect(page.locator('#home-speech')).toContainText('Léo Sato é desenvolvedor');
 await expect(page.locator('#home-suggestions')).toBeHidden();
 await page.locator('#home-history-toggle').click();await page.locator('#history-close').click();
 await expect(page.locator('#home-suggestions')).toBeHidden();
 expect(posts).toEqual([]);
});

test.describe('on a touch screen',()=>{
 test.use({hasTouch:true,isMobile:true,viewport:{width:393,height:852}});
 test('a suggestion chip answers without focusing the field (no keyboard pops up)',async({page})=>{
  await page.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:original.call(this,type,...args);};});
  await routes(page);await page.goto('/');await expect(page.locator('body')).toHaveAttribute('data-ready','true');
  expect(await page.evaluate(()=>matchMedia('(pointer: coarse)').matches)).toBe(true);
  await page.getByRole('button',{name:'Quem é Sato?',exact:true}).tap();
  await expect(page.locator('#home-speech')).toContainText('Léo Sato é desenvolvedor');
  await expect(page.locator('#home-input')).not.toBeFocused();
 });
});

test('typing / lists the commands; arrows and Enter pick one, and a typed command is recognized',async({page})=>{
 await page.setViewportSize({width:393,height:852});
 await page.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:original.call(this,type,...args);};});
 const posts=await routes(page,{authenticated:true});await page.goto('/');await expect(page.locator('body')).toHaveAttribute('data-ready','true');
 const input=page.locator('#home-input'),menu=page.locator('#home-commands');
 await input.click();await page.keyboard.type('/');await expect(menu).toBeVisible();
 await expect(menu.locator('.command-option')).toHaveCount(4);await expect(input).toHaveAttribute('aria-expanded','true');
 await page.keyboard.type('mi');await expect(menu.locator('.command-option')).toHaveCount(2);
 await page.keyboard.press('Enter');await expect(input).toHaveValue('/mimic ');
 await expect(page.locator('.home-composer')).toHaveAttribute('data-command','true');
 await input.fill('');await page.keyboard.type('/');await page.keyboard.press('ArrowDown');await page.keyboard.press('ArrowDown');
 await expect(menu.locator('[aria-selected=true]')).toContainText('/nova');
 await page.keyboard.press('Escape');await expect(menu).toBeHidden();await expect(input).toHaveValue('/');
 await page.getByRole('button',{name:'Quem é Sato?',exact:true}).click();await expect(page.locator('#home-suggestions')).toBeHidden();
 await input.fill('/nova');await input.press('Enter');
 await expect(page.locator('#home-suggestions')).toBeVisible();await expect(page.locator('#home-speech')).toBeHidden();await expect(input).toHaveValue('');
 await input.fill('/hist');await menu.getByText('/historico').click();await expect(page.locator('#home-history')).toBeVisible();
 await expect(input).toHaveValue('');
 expect(posts).toEqual([]);
});

test('rabbit draws on the panel, deforms arms, hops and settles; missing mimic target is explained @scene',async({page},testInfo)=>{
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 const posts=await routes(page,{authenticated:true});
 await page.setViewportSize({width:393,height:852});
 await page.route('**/js/home-scene.js*',async route=>{const response=await route.fetch(),source=await response.text();await route.fulfill({response,body:frameLimitedSource(source.replace('return {arrive,react,setScenario,','window.__mimicQA={rig,world,camera,renderer,mimic};return {arrive,react,setScenario,'))});});
 await page.goto('/');await expect(page.locator('body')).toHaveAttribute('data-ready','true',{timeout:45000});
 await expect(page.locator('#home-suggestions')).toBeVisible();await page.evaluate(()=>{const {renderer,world,camera}=__mimicQA;renderer.render(world,camera);});await page.screenshot({path:testInfo.outputPath('suggestions-mobile.png')});
 await page.getByRole('button',{name:'Imite um coelho'}).click();await expect(page.locator('#home-scene')).toHaveAttribute('data-reaction','rabbit');
 await page.waitForFunction(()=>window.__mimicQA?.rig.arms.every(arm=>arm.dir.y>.85&&arm.mesh.scale.y>1.4));
 expect(await page.evaluate(()=>__mimicQA.rig.visor.material.uniforms.uDrawing.value)).toBe(1);
 await page.emulateMedia({reducedMotion:'no-preference'});
 await page.waitForFunction(()=>__mimicQA.rig.root.position.y>.08);
 await page.evaluate(()=>{const {renderer,world,camera}=__mimicQA;renderer.render(world,camera);});
 await page.screenshot({path:testInfo.outputPath('rabbit-mobile.png')});
 await expect(page.locator('#home-scene')).toHaveAttribute('data-reaction','idle',{timeout:15000});
 await page.waitForFunction(()=>__mimicQA.rig.arms.every(arm=>arm.mesh.scale.y<1.05));
 expect(await page.evaluate(()=>__mimicQA.rig.visor.material.uniforms.uDrawing.value)).toBe(0);
 await page.locator('#home-input').fill('/mimic');await page.locator('#home-send').click();
 await expect(page.locator('#home-speech')).toContainText('Me diga o que você quer que eu imite');
 await page.locator('#home-input').fill('/mimic coelho');await page.locator('#home-send').click();
 await expect(page.locator('#home-scene')).toHaveAttribute('data-reaction','rabbit');
 await page.locator('#robot-touch').click();await expect(page.locator('#home-scene')).toHaveAttribute('data-reaction','wave');
 expect(await page.evaluate(()=>__mimicQA.rig.visor.material.uniforms.uDrawing.value)).toBe(0);
 await page.setViewportSize({width:1440,height:900});
 await page.locator('#home-input').fill('/mimic coelho');await page.locator('#home-send').click();await expect(page.locator('#home-scene')).toHaveAttribute('data-mimic','playing');
 await page.keyboard.press('Escape');await expect(page.locator('#home-scene')).toHaveAttribute('data-mimic','idle');
 await page.locator('#home-input').fill('/mimic coelho');await page.locator('#home-send').click();await page.locator('#home-input').fill('/mimic parar');await page.locator('#home-send').click();
 await expect(page.locator('#home-speech')).toContainText('Pronto, parei a imitação');await expect(page.locator('#home-scene')).toHaveAttribute('data-mimic','idle');
 expect(posts).toEqual([]);expect(errors).toEqual([]);
});
const fs=require('node:fs'),path=require('node:path');

test('suggestion chips pop in one at a time',async({page})=>{
 await page.emulateMedia({reducedMotion:'no-preference'});await page.setViewportSize({width:393,height:852});
 await page.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:original.call(this,type,...args);};
  // Which chips are opaque on each frame, from the first frame the row is shown.
  window.__chips=[];const tick=()=>{const row=document.getElementById('home-suggestions');if(row&&!row.hidden)window.__chips.push([...row.children].map(el=>+getComputedStyle(el).opacity>.5?1:0).join(''));if(window.__chips.length<400)requestAnimationFrame(tick);};requestAnimationFrame(tick);});
 await routes(page);await page.goto('/');await expect(page.locator('body')).toHaveAttribute('data-ready','true');
 await expect(page.locator('#home-suggestions')).toBeVisible();await page.waitForTimeout(1200);
 const states=await page.evaluate(()=>window.__chips.filter((value,index,all)=>value!==all[index-1]));
 expect(states.at(-1)).toBe('111');
 for(let i=1;i<states.length;i++)expect([...states[i]].filter(c=>c==='1').length-[...states[i-1]].filter(c=>c==='1').length).toBeLessThanOrEqual(1);
 expect(states).toContain('100');expect(states).toContain('110');
});

test('a generated tool timeline executes once and reports the actual browser outcome @scene',async({page},testInfo)=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await routes(page,{authenticated:true});
 // Captured from the real model, not a runtime preset. Only shorten playback for the test.
 const plan=JSON.parse(fs.readFileSync(path.join(__dirname,'../fixtures/mimic-bird.json'),'utf8'));plan.duration=3;
 const jobs=[],reports=[];
 await page.route('**/api/lab/hermes-chat/history?**',route=>route.fulfill({json:{jobs}}));
 await page.route('**/api/lab/hermes-chat/jobs',route=>{const body=route.request().postDataJSON(),job={id:body.request_id,conversation_id:body.conversation_id,robot_id:body.robot_id,question:body.question,status:'queued',created_at:Date.now()/1000};jobs.push(job);setTimeout(()=>Object.assign(job,{status:'done',answer:'Vou tentar representar um pássaro bravo.',mimic_plan:plan,mimic_result:{status:'planned'}}),80);return route.fulfill({status:202,json:{id:job.id,status:'queued',job}});});
 await page.route('**/api/lab/hermes-chat/jobs/*/mimic-result',route=>{const {status}=route.request().postDataJSON();reports.push(status);Object.assign(jobs[0],{mimic_result:{status},answer:status==='completed'?'Representei um pássaro bravo.':'Estou representando um pássaro bravo.'});return route.fulfill({json:{job:jobs[0]}});});
 await page.route('**/js/home-scene.js*',async route=>{const response=await route.fetch(),source=await response.text();await route.fulfill({response,body:frameLimitedSource(source.replace('return {arrive,react,setScenario,','window.__generatedMimicQA={rig,world,camera,renderer};return {arrive,react,setScenario,'))});});
 await page.goto('/');await expect(page.locator('body')).toHaveAttribute('data-ready','true',{timeout:45000});
 await page.locator('#home-input').fill('Imite um pássaro bravo');await page.locator('#home-send').click();
 await expect(page.locator('#home-scene')).toHaveAttribute('data-reaction','passaro_bravo');
 await page.waitForFunction(()=>__generatedMimicQA.rig.arms.every(arm=>arm.mesh.scale.x>1.15));
 expect(await page.evaluate(()=>__generatedMimicQA.rig.arms.length)).toBe(2);expect(await page.evaluate(()=>__generatedMimicQA.rig.arms.every(arm=>Math.abs(arm.dir.x)>.5))).toBe(true);expect(await page.evaluate(()=>__generatedMimicQA.rig.visor.material.uniforms.uDrawing.value)).toBe(1);
 await page.evaluate(()=>{const {renderer,world,camera}=__generatedMimicQA;renderer.render(world,camera);});await page.screenshot({path:testInfo.outputPath('generated-bird.png')});
 await expect(page.locator('#home-speech')).toContainText('Representei um pássaro bravo');await expect(page.locator('#home-scene')).toHaveAttribute('data-mimic','idle');
 await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await page.waitForTimeout(1100);
 expect(reports).toEqual(['started','completed']);expect(errors).toEqual([]);
});


test('curated library renders both choreography endpoints on the actual LED and arm rig @scene',async({page},testInfo)=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setViewportSize({width:1280,height:1375});
 await page.route('**/__mimic-gallery',route=>route.fulfill({contentType:'text/html',body:fs.readFileSync(path.join(__dirname,'../fixtures/mimic-gallery.html'),'utf8')}));
 await page.goto('/__mimic-gallery');const expected=Object.keys(JSON.parse(fs.readFileSync(path.join(__dirname,'../../static/data/mimic-presets.json'),'utf8'))).length;await page.waitForFunction(count=>window.mimicGallery?.length===count,expected);
 expect(await page.evaluate(()=>mimicGallery.every(item=>item.arms===2&&item.led===1))).toBe(true);
 await page.screenshot({path:testInfo.outputPath('mimic-library-a.png'),fullPage:true});
 await page.evaluate(()=>renderMimicPhase(1));await page.screenshot({path:testInfo.outputPath('mimic-library-b.png'),fullPage:true});
 expect(errors).toEqual([]);
});

test('an English browser gets the page, chips and commands in English and can switch to Portuguese',async({browser})=>{
 const context=await browser.newContext({locale:'en-US',viewport:{width:393,height:852}}),page=await context.newPage();
 try{
  await page.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:original.call(this,type,...args);};});
  const posts=await routes(page,{authenticated:true});
  await page.route('**/api/sato-agent/suggestions?lang=en',route=>route.fulfill({json:{suggestions:[
   {id:'about',question:'Who is Sato?',answer:'Léo Sato is a software developer.'},
   {id:'work',question:'What has he been working on?',answer:'Games and interactive experiences.'},
   {id:'rabbit',question:'Imitate a rabbit',command:'/mimic rabbit'},
  ]}}));
  await page.goto('/');await expect(page.locator('body')).toHaveAttribute('data-ready','true');
  await expect(page.locator('html')).toHaveAttribute('lang','en');
  const input=page.locator('#home-input');await expect(input).toHaveAttribute('placeholder','Ask something…');
  await expect(page.getByRole('button',{name:'Who is Sato?',exact:true})).toBeVisible();
  await input.click();await page.keyboard.type('/');await expect(page.locator('#home-commands')).toContainText('/new');await expect(page.locator('#home-commands')).toContainText('Starts a new conversation');
  await page.keyboard.press('Escape');await input.fill('');
  await page.getByRole('button',{name:'Who is Sato?',exact:true}).click();await expect(page.locator('#home-speech')).toContainText('Léo Sato is a software developer.');
  await input.fill('/new');await input.press('Enter');await expect(page.locator('#home-speech')).toBeHidden();
  await page.getByRole('button',{name:'Settings'}).click();await expect(page.locator('#settings-title')).toHaveText('Settings');
  await page.locator('.lang-option',{hasText:'Português'}).click();
  await expect(page.locator('#settings-title')).toHaveText('Configurações');await expect(page.locator('html')).toHaveAttribute('lang','pt-BR');
  await expect(input).toHaveAttribute('placeholder','Pergunte algo…');
  await expect(page.locator('#home-suggestions .suggestion-chip').first()).toHaveText('Quem é Sato?');
  await page.reload();await expect(page.locator('body')).toHaveAttribute('data-ready','true');await expect(input).toHaveAttribute('placeholder','Pergunte algo…');
  expect(posts).toEqual([]);
 }finally{await context.close();}
});
