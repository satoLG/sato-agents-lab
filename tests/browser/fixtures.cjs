const {test:base,expect}=require('@playwright/test');

// Keep real WebGL draws and shader compilation, but avoid saturating a software
// GPU while tests wait for chat, navigation, collision and DOM assertions: a
// draw a second, and further apart when one takes long, so the scene's own
// clock (which counts at most 60 ms a frame) always gets most of the time.
// `__testDraws` keeps what each draw cost, printed when a scene test fails.
// With motion on, the robot takes 10 s to arrive before the page answers. Only
// the arrival test watches it (`__fullArrival`); the others join at its end.
// The page opens in the painted meadow, whose sea, grass and house are far more
// than a software GPU draws in time: tests open in the plain drawn wallpaper,
// and those about the opening itself ask for the real one (`__opening='room'`).
function frameLimitedSource(source){
 return 'let __testLastFrame=-Infinity,__testCost=0;const __testDraws=window.__testDraws=[];\n'
  +'function __testDrew(start){__testLastFrame=performance.now();requestAnimationFrame(()=>requestAnimationFrame(()=>{__testCost=performance.now()-start;__testDraws.push(Math.round(__testCost));__testLastFrame=Math.max(__testLastFrame,start+__testCost);}));}\n'
  +source
  .replace('let coarseness=0', 'let coarseness=2')
  .replace('PATIENCE=30000','PATIENCE=75000')
  .replace("scenario='room'","scenario=window.__opening||'black'")
  .replace('arrival={at:time,','arrival={at:time-(window.__fullArrival?0:SPAWN_SECONDS-.3),')
  // Getting the other scenarios ready in the background freezes a software GPU.
  .replace('setTimeout(preload,2500)','if(window.__fullArrival)setTimeout(preload,2500)')
  .replace('function applyResize(){', 'function applyResize(){__testLastFrame=-Infinity;')
  // The anime look works over the finished picture, so it waits for a new one.
  .replace('draw();report();','if(!anime?.on||performance.now()-__testLastFrame>=Math.max(1000,Math.min(4000,2*__testCost)))draw();report();')
  .replaceAll('renderer.render(world,camera);',
   'world.updateMatrixWorld(true);camera.updateMatrixWorld(true);if(performance.now()-__testLastFrame>=Math.max(1000,Math.min(4000,2*__testCost))){const start=performance.now();renderer.render(world,camera);__testDrew(start);}');
}
const test=base.extend({
 browser:[async({browser},use)=>{
  const createContext=browser.newContext.bind(browser);
  browser.newContext=async(...args)=>{
   const context=await createContext(...args);
   await context.route('**/js/home-scene.js*',async route=>{
    const response=await route.fetch();await route.fulfill({response,body:frameLimitedSource(await response.text())});
   });
   return context;
  };
  try{await use(browser);}finally{browser.newContext=createContext;}
 },{scope:'worker'}],
 sceneDraws:[async({page},use,info)=>{
  await use();
  if(info.status===info.expectedStatus)return;
  const draws=await Promise.race([page.evaluate(()=>window.__testDraws).catch(()=>null),new Promise(done=>setTimeout(done,5000))]);
  if(draws?.length)console.log(`scene draws in "${info.title}" (ms): ${draws.join(' ')}`);
 },{auto:true}],
});
// Every visit first shows only the "oi" balloon; the rest of the interface follows its click.
async function sayHello(page){const hello=page.locator('#home-hello-button');if(await hello.isVisible()){await hello.click();await expect(page.locator('#home')).not.toHaveAttribute('data-greet');}}
// The page offers one scenario, the house. The others are still there, and the
// tests ask for them the way the page will when the forest joins it.
async function showScenario(page,kind){await page.evaluate(kind=>document.dispatchEvent(new CustomEvent('home:scenario',{detail:kind})),kind);}
module.exports={test,expect,frameLimitedSource,sayHello,showScenario};
