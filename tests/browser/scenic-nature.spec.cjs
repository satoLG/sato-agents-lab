const {test,expect,frameLimitedSource}=require('./fixtures.cjs');

test('leaf and water shaders compile, animate on the GPU and honor reduced motion @scene',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.route('**/js/home-scene.js*',async route=>{const response=await route.fetch();await route.fulfill({response,body:frameLimitedSource((await response.text()).replace('return {arrive,react,setScenario,','window.natureQA={world,renderer};return {arrive,react,setScenario,'))});});
 await page.goto('/');await expect(page.locator('body')).toHaveAttribute('data-ready','true',{timeout:45000});await page.locator('#home-settings-toggle').click();await page.locator('[name="home-scenario"][value="forest"]').check();await expect(page.locator('#home')).toHaveAttribute('data-scenario','forest',{timeout:30000});
 const initial=await page.evaluate(async()=>{
  const {ShaderLib}=await import('/static/vendor/three.module.min.js'),{world,renderer}=natureQA;
  const foliage=world.getObjectByName('wind-canopies'),water=world.getObjectByName('forest-river');
  const compile=material=>{const shader={uniforms:{},vertexShader:ShaderLib.basic.vertexShader,fragmentShader:ShaderLib.basic.fragmentShader};material.onBeforeCompile(shader,renderer);return shader.uniforms;};
  window.natureUniforms={leaf:compile(foliage.material),water:compile(water.material)};
  return {cards:foliage.geometry.attributes.position.count/4,texture:foliage.material.alphaMap.userData.original,pixels:Math.max(foliage.material.alphaMap.image.width,foliage.material.alphaMap.image.height),calls:renderer.info.render.calls,programs:renderer.info.programs.every(p=>p.diagnostics?.runnable!==false),waterTransparent:water.material.transparent};
 });
 expect(initial.cards).toBe(80);expect(initial.texture).toContain('folio-2025/foliageSDF.png');expect(initial.pixels).toBeLessThanOrEqual(64);expect(initial.calls).toBeLessThan(80);expect(initial.programs).toBe(true);expect(initial.waterTransparent).toBe(false);
 const times=()=>page.evaluate(()=>[natureUniforms.leaf.natureTime.value,natureUniforms.water.waterTime.value]);
 expect(await times()).toEqual([0,0]);
 await page.emulateMedia({reducedMotion:'no-preference'});await expect.poll(async()=>Math.min(...await times())).toBeGreaterThan(.1);
 const first=await times();await expect.poll(async()=>Math.min(...await times())).toBeGreaterThan(Math.max(...first)+.1);
 await page.emulateMedia({reducedMotion:'reduce'});await expect.poll(times).toEqual([0,0]);
 expect(errors).toEqual([]);
});
