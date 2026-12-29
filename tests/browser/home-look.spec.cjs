const {test,expect,frameLimitedSource,sayHello}=require('./fixtures.cjs');
test.describe('retro anime look @scene',()=>{

const scene=page=>page.locator('#home-scene');
async function ready(page){await page.goto('/');await expect(page.locator('body')).toHaveAttribute('data-ready','true',{timeout:45000});await sayHello(page);}
async function setup(page){
 const asked=[],errors=[];page.on('request',r=>{if(r.url().includes('/anime-look.js'))asked.push(r.url());});page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/lab/hermes-chat/session',route=>route.fulfill({json:{available:false,authenticated:false}}));
 await page.route('**/js/home-scene.js*',async route=>{
  const response=await route.fetch(),source=await response.text();
  const helpers='window.__lookQA={renderer,rig,camera,world,get anime(){return anime;},};';
  await route.fulfill({response,body:frameLimitedSource(source.replace('function report(){',helpers+'function report(){'))});
 });
 await ready(page);return {asked,errors};
}

test('the look is on from the first sight, in every scenario, and there is no other to choose',{tag:'@smoke'},async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('sato-home-look','standard'));
 const {asked,errors}=await setup(page);
 expect(asked.length).toBe(1);await expect(scene(page)).toHaveAttribute('data-look','anime');
 await expect(page.locator('[name="home-look"]')).toHaveCount(0);expect(await page.evaluate(()=>localStorage.getItem('sato-home-look'))).toBe(null);
 await expect.poll(()=>page.evaluate(()=>__lookQA.anime.size?.width||0),{timeout:20000}).toBeGreaterThan(0);

 // The robot is redrawn 12 times a second, however many frames the screen shows.
 const drawings=await page.evaluate(()=>{
  const {anime,rig,camera}=__lookQA,shown=new Set(),rest=rig.head.rotation.y;
  const inverse=rig.root.matrixWorld.clone(),relative=rig.root.matrixWorld.clone();let head=null;rig.head.traverse(o=>{if(!head&&o.isMesh)head=o;});
  for(let i=0;i<60;i++){rig.head.rotation.y=i*.01;anime.begin(camera,1000+(i+.5)/60,{still:false});relative.multiplyMatrices(inverse.copy(rig.root.matrixWorld).invert(),head.matrixWorld);shown.add(relative.elements.map(v=>v.toFixed(5)).join());}
  anime.finish(camera,1001,{dark:0});rig.head.rotation.y=rest;return shown.size;
 });
 expect(drawings).toBe(12);

 await page.locator('#home-settings-toggle').click();await page.locator('[name="home-scenario"][value="lab"]').check({force:true});
 await expect(scene(page)).toHaveAttribute('data-scenario','lab',{timeout:40000});await expect(scene(page)).toHaveAttribute('data-look','anime');
 expect(await page.evaluate(()=>__lookQA.anime.on)).toBe(true);expect(errors).toEqual([]);
});

for(const [name,break_] of [
 ['does not load',route=>route.abort()],
 ['is refused by the graphics chip',async route=>{const response=await route.fetch();await route.fulfill({response,body:(await response.text()).replaceAll('void main(){','void main(){ not_glsl;')});}],
])test(`the scene goes on as it was when the look ${name}`,async({page})=>{
 await page.route('**/js/anime-look.js*',break_);const {errors}=await setup(page);
 // The robot wears its own materials, and the page answers as always.
 await expect(scene(page)).not.toHaveAttribute('data-look');
 expect(await page.evaluate(()=>{let own=true;__lookQA.rig.root.traverse(o=>{if(o.isMesh&&o.material.isMeshStandardMaterial&&/-cel/.test(o.material.customProgramCacheKey()))own=false;});return [!!__lookQA.anime?.on,own];})).toEqual([false,true]);
 expect(errors).toEqual([]);
});
});
