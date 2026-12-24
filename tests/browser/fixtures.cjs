const {test:base,expect}=require('@playwright/test');

// Keep real WebGL draws and shader compilation, but avoid saturating a software
// GPU while tests wait for chat, navigation, collision and DOM assertions: a
// draw a second, and further apart when one takes long, so the scene's own
// clock (which counts at most 60 ms a frame) always gets most of the time.
// `__testDraws` keeps what each draw cost, printed when a scene test fails.
function frameLimitedSource(source){
 return 'let __testLastFrame=-Infinity,__testCost=0;const __testDraws=window.__testDraws=[];\n'
  +'function __testDrew(start){__testLastFrame=performance.now();requestAnimationFrame(()=>requestAnimationFrame(()=>{__testCost=performance.now()-start;__testDraws.push(Math.round(__testCost));__testLastFrame=Math.max(__testLastFrame,start+__testCost);}));}\n'
  +source
  .replace('let coarseness=0', 'let coarseness=2')
  .replace('function applyResize(){', 'function applyResize(){__testLastFrame=-Infinity;')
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
// ADR 0010: o dashboard exige o login do site. O servidor de teste sobe com o
// hash desta senha (veja .github/workflows/lab-checks.yml).
const SITE_PASSWORD=process.env.SITE_TEST_PASSWORD||'senha-de-teste-do-site';
async function login(page,next='/dashboard'){
 await page.goto(`/login?next=${encodeURIComponent(next)}`);
 await page.getByLabel('Senha').fill(SITE_PASSWORD);
 await page.getByRole('button',{name:'Entrar'}).click();
 await page.waitForURL(url=>url.pathname!=='/login');
}
module.exports={test,expect,frameLimitedSource,login};
