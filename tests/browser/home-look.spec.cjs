const {test,expect,frameLimitedSource}=require('./fixtures.cjs');
test.describe('retro anime look @scene',()=>{

const scene=page=>page.locator('#home-scene'),choice=(page,value)=>page.locator(`[name="home-look"][value="${value}"]`);
async function ready(page){await page.goto('/');await expect(page.locator('body')).toHaveAttribute('data-ready','true',{timeout:45000});}
async function choose(page,value){await page.locator('#home-settings-toggle').click();await choice(page,value).check({force:true});}
async function setup(page){
 const asked=[],errors=[];page.on('request',r=>{if(r.url().includes('/anime-look.js'))asked.push(r.url());});page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/lab/hermes-chat/session',route=>route.fulfill({json:{available:false,authenticated:false}}));
 await page.route('**/js/home-scene.js*',async route=>{
  const response=await route.fetch(),source=await response.text();
  const helpers='window.__lookQA={renderer,rig,camera,world,get anime(){return anime;},materials(){const all=[];rig.root.traverse(o=>{if(o.isMesh)all.push(o.material.uuid);});return all;}};';
  await route.fulfill({response,body:frameLimitedSource(source.replace('function report(){',helpers+'function report(){'))});
 });
 await ready(page);return {asked,errors};
}

test('the look is a choice: off at first, kept on this device, and undone in full',{tag:'@smoke'},async({page})=>{
 const {asked,errors}=await setup(page);
 // Whoever does not choose it downloads nothing of it.
 expect(asked).toEqual([]);await expect(scene(page)).not.toHaveAttribute('data-look');await expect(choice(page,'standard')).toBeChecked();
 const before=await page.evaluate(()=>__lookQA.materials());
 await choose(page,'anime');await expect(scene(page)).toHaveAttribute('data-look','anime');expect(asked.length).toBe(1);
 await expect.poll(()=>page.evaluate(()=>__lookQA.anime.size?.width||0),{timeout:20000}).toBeGreaterThan(0);
 expect(await page.evaluate(()=>__lookQA.materials())).not.toEqual(before);

 // The robot is redrawn 12 times a second, however many frames the screen shows.
 const drawings=await page.evaluate(()=>{
  const {anime,rig,camera}=__lookQA,shown=new Set(),rest=rig.head.rotation.y;
  const inverse=rig.root.matrixWorld.clone(),relative=rig.root.matrixWorld.clone();let head=null;rig.head.traverse(o=>{if(!head&&o.isMesh)head=o;});
  for(let i=0;i<60;i++){rig.head.rotation.y=i*.01;anime.begin(camera,1000+(i+.5)/60,{still:false});relative.multiplyMatrices(inverse.copy(rig.root.matrixWorld).invert(),head.matrixWorld);shown.add(relative.elements.map(v=>v.toFixed(5)).join());}
  anime.finish(camera,1001,{dark:0});rig.head.rotation.y=rest;return shown.size;
 });
 expect(drawings).toBe(12);

 // Off again: the robot's own materials, and the look's textures let go.
 await choice(page,'standard').check({force:true});await expect(scene(page)).not.toHaveAttribute('data-look');
 expect(await page.evaluate(()=>[__lookQA.anime.on,__lookQA.anime.size,__lookQA.materials()])).toEqual([false,null,before]);
 await choice(page,'anime').check({force:true});await expect(scene(page)).toHaveAttribute('data-look','anime');

 // It stays on through a change of scenario and a new visit.
 await page.locator('[name="home-scenario"][value="lab"]').check();await expect(scene(page)).toHaveAttribute('data-scenario','lab',{timeout:40000});await expect(scene(page)).toHaveAttribute('data-look','anime');
 await ready(page);await expect(scene(page)).toHaveAttribute('data-look','anime');await expect(choice(page,'anime')).toBeChecked();
 await expect.poll(()=>page.evaluate(()=>__lookQA.anime.size?.width||0),{timeout:20000}).toBeGreaterThan(0);

 await choose(page,'standard');await expect(scene(page)).not.toHaveAttribute('data-look');expect(await page.evaluate(()=>localStorage.getItem('sato-home-look'))).toBe(null);
 await ready(page);await expect(scene(page)).not.toHaveAttribute('data-look');expect(errors).toEqual([]);
});

for(const [name,break_] of [
 ['does not load',route=>route.abort()],
 ['is refused by the graphics chip',async route=>{const response=await route.fetch();await route.fulfill({response,body:(await response.text()).replaceAll('void main(){','void main(){ not_glsl;')});}],
])test(`the scene goes on as it was when the look ${name}`,async({page})=>{
 await page.route('**/js/anime-look.js*',break_);const {errors}=await setup(page),before=await page.evaluate(()=>__lookQA.materials());
 await choose(page,'anime');
 await expect(page.locator('#settings-status')).toHaveText('O visual anime não funcionou neste aparelho.',{timeout:20000});
 await expect(choice(page,'standard')).toBeChecked();await expect(scene(page)).not.toHaveAttribute('data-look');
 expect(await page.evaluate(()=>[__lookQA.materials(),localStorage.getItem('sato-home-look')])).toEqual([before,null]);expect(errors).toEqual([]);
});
});
