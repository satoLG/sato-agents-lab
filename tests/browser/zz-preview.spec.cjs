// TEMPORARY: renders the bedroom for a visual review in CI artifacts. Removed before merge.
const {test,expect}=require('./fixtures.cjs');
const fs=require('fs'),path=require('path');
const out=path.join(__dirname,'..','..','test-results','preview');
// The artifacts cannot be fetched from the review machine, so each picture is
// also printed to the log, small, between markers.
async function print(page,name,dataUrl){
 const small=await page.evaluate(async src=>{const img=new Image();img.src=src;await img.decode();const k=Math.min(1,640/img.width),c=document.createElement('canvas');c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);c.getContext('2d').drawImage(img,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.7).split(',')[1];},dataUrl);
 console.log(`@@IMG ${name} BEGIN`);for(let i=0;i<small.length;i+=8000)console.log('@@'+small.slice(i,i+8000));console.log(`@@IMG ${name} END`);
}
async function open(page,scheme){
 await page.emulateMedia({colorScheme:scheme});
 await page.route('**/api/lab/hermes-chat/session',route=>route.fulfill({json:{available:false,authenticated:false}}));
 await page.route('**/js/home-scene.js',async route=>{
  const response=await route.fetch(),source=await response.text();
  const helpers=`window.__shot=(p,t,fov)=>{rig.root.position.set(0,0,0);camera.clearViewOffset();camera.aspect=renderer.domElement.width/renderer.domElement.height;camera.position.set(...p);camera.lookAt(...t);camera.fov=fov;camera.updateProjectionMatrix();camera.updateMatrixWorld(true);world.updateMatrixWorld(true);renderer.render(world,camera);return renderer.domElement.toDataURL('image/jpeg',.88);};`;
  await route.fulfill({response,body:source.replace('function report(){',helpers+'function report(){')});
 });
 await page.goto('/');await expect(page.locator('body')).toHaveAttribute('data-ready','true',{timeout:60000});
 await page.locator('#home-settings-toggle').click();await page.locator('[name="home-scenario"][value="room"]').check();
 await expect(page.locator('#home-scene')).toHaveAttribute('data-scenario','room',{timeout:30000});await page.waitForTimeout(6000);
}
const views={front:[[0,2.3,6.8],[0,1.6,-3.6],62],left:[[3.2,2.1,2.2],[-6,1.5,1.2],64],right:[[-3,2.1,2.6],[6,1.6,3.2],64],desk:[[2.2,1.9,.4],[3.3,1.25,-3.3],56],bed:[[-1.2,2.1,1.8],[-5,1,-2.6],60],door:[[-2,2,0],[6,1.4,7],62]};
for(const scheme of ['light','dark'])test(`room preview @scene ${scheme}`,async({page})=>{
 test.setTimeout(240000);fs.mkdirSync(out,{recursive:true});await open(page,scheme);
 const page64=(await page.screenshot({path:path.join(out,`${scheme}-page.png`)})).toString('base64');await print(page,`${scheme}-page`,'data:image/png;base64,'+page64);
 for(const [name,[p,t,fov]] of Object.entries(views)){const data=await page.evaluate(([p,t,fov])=>window.__shot(p,t,fov),[p,t,fov]);fs.writeFileSync(path.join(out,`${scheme}-${name}.jpg`),Buffer.from(data.split(',')[1],'base64'));await print(page,`${scheme}-${name}`,data);}
});
test('room preview @scene phone',async({page})=>{
 test.setTimeout(240000);fs.mkdirSync(out,{recursive:true});await page.setViewportSize({width:390,height:844});await open(page,'light');
 const shot=(await page.screenshot({path:path.join(out,'phone-page.png')})).toString('base64');await print(page,'phone-page','data:image/png;base64,'+shot);
});
