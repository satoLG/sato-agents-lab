const {test,expect,frameLimitedSource,sayHello}=require('./fixtures.cjs');

test('forest shaders compile, the creek is see-through, the plants are instanced and reduced motion holds still @scene',{tag:'@smoke'},async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.route('**/js/home-scene.js*',async route=>{const response=await route.fetch();await route.fulfill({response,body:frameLimitedSource((await response.text()).replace('return {arrive,react,setScenario,','window.natureQA={world,renderer};return {arrive,react,setScenario,'))});});
 await page.goto('/');await expect(page.locator('body')).toHaveAttribute('data-ready','true',{timeout:45000});await sayHello(page);await page.locator('#home-settings-toggle').click();await page.locator('[name="home-scenario"][value="forest"]').check();await expect(page.locator('#home')).toHaveAttribute('data-scenario','forest',{timeout:60000});
 const initial=await page.evaluate(async()=>{
  const {ShaderLib}=await import('/static/vendor/three.module.min.js'),{world,renderer}=natureQA,water=world.getObjectByName('forest-river');
  // The clock every forest material shares, read through the water's own hook.
  const shader={uniforms:{},vertexShader:ShaderLib.basic.vertexShader,fragmentShader:ShaderLib.basic.fragmentShader};water.material.onBeforeCompile(shader,renderer);window.forestClock=shader.uniforms.uForestTime;
  const plants=[];world.traverse(o=>{if(o.isInstancedMesh&&/^(fig|jequitiba|jucara|cecropia|treefern|shrub|shrub-tall|heliconia|philodendron|fern|bromeliad|log|rock-\d)-(solid|leaves)/.test(o.name))plants.push(o);});
  const gl=renderer.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info');
  return {software:/swiftshader|software|llvmpipe/i.test(info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):''),transparent:water.material.transparent,falls:!!world.getObjectByName('forest-falls'),fire:!!world.getObjectByName('forest-fire'),grass:!!world.getObjectByName('forest-grass-near'),drawn:plants.reduce((n,o)=>n+o.count,0),
   // What glows must leave the alpha of the picture alone: the anime look keeps the robot's pieces there.
   glows:(()=>{const seen=[];world.getObjectByName('companion-forest').traverse(o=>{for(const m of [o.material||[]].flat())if(m.blending===2&&!m.premultipliedAlpha)seen.push(o.name);});return seen;})(),
   calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,programs:renderer.info.programs.every(p=>p.diagnostics?.runnable!==false)};
 });
 expect(initial.programs).toBe(true);expect(initial.transparent).toBe(true);expect(initial.falls).toBe(true);expect(initial.fire).toBe(true);expect(initial.grass).toBe(true);expect(initial.glows).toEqual([]);
 // Thousands of plants stand in the wood; only those in view are drawn, a few draws in all.
 expect(initial.drawn).toBeGreaterThan(100);expect(initial.calls).toBeLessThan(110);// The budgets of docs/architecture.md: a software GPU gets the phone's plants.
 expect(initial.triangles).toBeLessThan(initial.software?270000:400000);
 const time=()=>page.evaluate(()=>forestClock.value);
 expect(await time()).toBe(0);
 await page.emulateMedia({reducedMotion:'no-preference'});await expect.poll(time).toBeGreaterThan(.1);
 const first=await time();await expect.poll(time).toBeGreaterThan(first+.1);
 await page.emulateMedia({reducedMotion:'reduce'});await expect.poll(time).toBe(0);
 expect(errors).toEqual([]);
});

test('the house by the sea compiles, holds its few draws and lets the sea show its bed @scene',{tag:'@smoke'},async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.route('**/js/home-scene.js*',async route=>{const response=await route.fetch();await route.fulfill({response,body:frameLimitedSource((await response.text()).replace('return {arrive,react,setScenario,','window.natureQA={world,renderer};return {arrive,react,setScenario,'))});});
 await page.goto('/');await expect(page.locator('body')).toHaveAttribute('data-ready','true',{timeout:45000});await sayHello(page);await page.locator('#home-settings-toggle').click();await page.locator('[name="home-scenario"][value="room"]').check();await expect(page.locator('#home')).toHaveAttribute('data-scenario','room',{timeout:60000});
 const seen=await page.evaluate(()=>{const {world,renderer}=natureQA,named=name=>world.getObjectByName(name);
  return {sea:named('seaside-sea').material.transparent,parts:['seaside-terrain','seaside-ship','coast-land','coast-road','room-crt-screen','room-button-red','room-button-blue','room-coffee-steam'].filter(name=>!named(name)),calls:renderer.info.render.calls,programs:renderer.info.programs.every(p=>p.diagnostics?.runnable!==false)};});
 expect(seen.parts).toEqual([]);expect(seen.sea).toBe(true);expect(seen.programs).toBe(true);expect(seen.calls).toBeLessThan(110);
 expect(errors).toEqual([]);
});
