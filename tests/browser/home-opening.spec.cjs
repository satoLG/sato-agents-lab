const {test,expect,frameLimitedSource,sayHello}=require('./fixtures.cjs');
test.describe('the opening in the painted meadow @scene',()=>{

const scene=page=>page.locator('#home-scene');
async function setup(page){
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.addInitScript(()=>{window.__opening='room';});
 await page.route('**/api/lab/hermes-chat/session',route=>route.fulfill({json:{available:false,authenticated:false}}));
 await page.route('**/js/home-scene.js*',async route=>{
  const response=await route.fetch(),source=await response.text();
  const sample='window.__openingQA=()=>{rig.root.updateMatrixWorld(true);const at=y=>(1-rig.root.localToWorld(new T.Vector3(0,y,0)).project(camera).y)/2;return {x:rig.root.position.x,z:rig.root.position.z,across:rig.root.localToWorld(new T.Vector3(0,1,0)).project(camera).x,hood:at(2.15),feet:at(0),exploring:navigation.active};};';
  await route.fulfill({response,body:frameLimitedSource(source.replace('function report(){',sample+'function report(){'))});
 });
 await page.goto('/');await expect(page.locator('body')).toHaveAttribute('data-ready','true',{timeout:80000});await sayHello(page);return errors;
}

test('the site opens in the meadow, the robot small at the bottom and the sky free above it',{tag:'@smoke'},async({page})=>{
 await page.setViewportSize({width:393,height:852});const errors=await setup(page);
 await expect(scene(page)).toHaveAttribute('data-scenario','room');await expect(scene(page)).toHaveAttribute('data-arrival','settled',{timeout:20000});
 for(const size of [{width:393,height:852},{width:1536,height:731}]){
  await page.setViewportSize(size);await expect.poll(()=>page.evaluate(()=>{const {width,height}=document.querySelector('#home-scene canvas').getBoundingClientRect();return [Math.round(width),Math.round(height)].join();})).toBe([size.width,size.height].join());
  await expect.poll(async()=>(await page.evaluate(()=>__openingQA())).hood).toBeGreaterThan(.54);
  const view=await page.evaluate(()=>__openingQA());expect(view.hood).toBeLessThan(.6);expect(view.feet).toBeGreaterThan(.8);expect(view.feet).toBeLessThan(.86);expect(Math.abs(view.across)).toBeLessThan(.02);
 }
 expect(errors).toEqual([]);
});

test('without the meadow the site still opens, in the plain drawn wallpaper',async({page})=>{
 await page.route('**/js/home-seaside.js*',route=>route.abort());const errors=await setup(page);
 await expect(scene(page)).toHaveAttribute('data-scenario','black');await expect(scene(page)).toHaveAttribute('data-arrival','settled',{timeout:20000});
 const view=await page.evaluate(()=>__openingQA());expect(Math.hypot(view.x,view.z)).toBeLessThan(.1);expect(errors).toEqual([]);
});
});
