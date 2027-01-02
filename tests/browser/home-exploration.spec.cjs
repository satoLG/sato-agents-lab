const {test,expect,frameLimitedSource,sayHello,showScenario}=require('./fixtures.cjs');
test.describe('home exploration @scene',()=>{

// The site always opens on the drawn wallpaper; other scenarios are chosen in the settings.
async function pickScenario(page,kind){if(kind==='black')return;await showScenario(page,kind);await expect(page.locator('#home-scene')).toHaveAttribute('data-scenario',kind,{timeout:30000});}
async function setup(page,scenario='lab'){
 await page.route('**/api/lab/hermes-chat/session',route=>route.fulfill({json:{available:false,authenticated:false}}));
 await page.route('**/js/home-scene.js',async route=>{
  const response=await route.fetch(),source=await response.text();
  const sample=`window.__homeSample={position:rig.root.position.toArray(),heading:rig.root.rotation.y,camera:camera.position.toArray(),eye:[rig.face.gaze.x,rig.face.gaze.y],head:rig.head.rotation.toArray(),scenario:currentScenario,active:navigation.active,draws:renderer.info.render.calls,triangles:renderer.info.render.triangles,center:rig.root.localToWorld(new T.Vector3(0,1.2,0)).project(camera).toArray(),fov:camera.fov};`;
  const helpers=`window.__homeQA={place(x,z){rig.root.position.set(x*2,0,z*2);},occluded(){
   const set=sets.get(currentScenario),ray=new T.Raycaster();
   return [-.3,0,.3].some(x=>{const end=rig.root.localToWorld(new T.Vector3(x,1.2,0)),direction=end.clone().sub(camera.position);ray.set(camera.position,direction.clone().normalize());ray.far=direction.length()-.3;return ray.intersectObject(set.root,true).length>0;});
  }};`;
  await route.fulfill({response,body:frameLimitedSource(source.replace('function report(){',helpers+'function report(){'+sample))});
 });
 // The wallpaper is one canvas; its drawings are read from the module.
 await page.route('**/js/home-wallpaper.js',async route=>{
  const response=await route.fetch(),source=await response.text();
  const qa=`window.__wallpaperQA={drawings:()=>drawings.map(d=>({x:d.x+d.dx,y:d.y+d.dy,s:d.s,size:d.size,moved:d.dx!==0||d.dy!==0||d.s!==1}))};`;
  await route.fulfill({response,body:source.replace('const awake=new Set();','const awake=new Set();'+qa)});
 });
 await page.goto('/');await expect(page.locator('body')).toHaveAttribute('data-ready','true',{timeout:45000});await sayHello(page);
 await expect(page.locator('#home-scene')).toHaveAttribute('data-scenario','black');await pickScenario(page,scenario);
}
const sample=page=>page.evaluate(()=>window.__homeSample);
// It brakes when the key goes up, so its place is read once it stands still.
async function rest(page){await page.evaluate(()=>{window.__restAt=null;});await page.waitForFunction(()=>{const [x,,z]=window.__homeSample.position,before=window.__restAt;window.__restAt=[x,z];return !!before&&Math.hypot(x-before[0],z-before[1])<.001;},null,{polling:250,timeout:30000});}
async function hold(page,key,ms){await page.keyboard.down(key);await page.waitForTimeout(ms);await page.keyboard.up(key);await rest(page);}
async function drag(page,x,y,dx,dy){await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+dx,y+dy,{steps:4});await page.mouse.up();}
// The drawn wallpaper has no button any more: it is what shows without 3D.
async function wallpaper(page){await showScenario(page,'black');await expect(page.locator('#home')).toHaveAttribute('data-scenario','black');await expect(page.locator('#home-art')).toHaveCSS('opacity','0.16');}

test('play, movement, orbit, wall collision and a front view at the stopped location',async({page},info)=>{
 const errors=[];page.on('pageerror',error=>errors.push(error.message));await setup(page);
 const order=await page.locator('.composer-row').evaluate(el=>[...el.querySelectorAll('button')].map(b=>b.id));expect(order.indexOf('home-explore')).toBe(order.indexOf('home-send')+1);expect(order.indexOf('home-settings-toggle')).toBe(order.indexOf('home-explore')+1);
 await page.getByRole('button',{name:'Explorar cenário',exact:true}).click();await expect(page.locator('#home-explore')).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('#home-form')).toBeHidden();await expect(page.locator('#home-history-toggle')).toBeHidden();await expect(page.locator('#home-settings-toggle')).toBeVisible();
 const before=await sample(page);await hold(page,'w',2400);const moved=await sample(page);expect(Math.hypot(moved.position[0]-before.position[0],moved.position[2]-before.position[2])).toBeGreaterThan(.6);
 await drag(page,1100,400,-350,70);await page.waitForTimeout(700);const orbited=await sample(page);expect(Math.hypot(orbited.camera[0]-moved.camera[0],orbited.camera[2]-moved.camera[2])).toBeGreaterThan(2);

 await hold(page,'s',6500);const boundary=await sample(page);expect(Math.abs(boundary.position[0])).toBeLessThan(17);expect(Math.abs(boundary.position[2])).toBeLessThan(19);
 await page.keyboard.press('Escape');await expect(page.locator('#home-explore')).toHaveAttribute('aria-pressed','false');await expect(page.locator('#home-form')).toBeVisible();await page.waitForTimeout(1700);const stopped=await sample(page);
 expect(stopped.position[0]).toBeCloseTo(boundary.position[0],2);expect(stopped.position[2]).toBeCloseTo(boundary.position[2],2);
 const dx=stopped.camera[0]-stopped.position[0],dz=stopped.camera[2]-stopped.position[2];expect((Math.sin(stopped.heading)*dx+Math.cos(stopped.heading)*dz)/Math.hypot(dx,dz)).toBeGreaterThan(.95);expect(await page.evaluate(()=>__homeQA.occluded())).toBe(false);
 expect(Math.abs(stopped.camera[0])).toBeLessThan(17.6);expect(Math.abs(stopped.camera[2])).toBeLessThan(19.6);
 expect(Math.abs(stopped.center[0])).toBeLessThan(.5);expect(Math.abs(stopped.center[1])).toBeLessThan(.85);expect(errors).toEqual([]);
});

test('the robot jumps, jumps again in the air and dashes on the keyboard',async({page})=>{
 const errors=[];page.on('pageerror',error=>errors.push(error.message));await setup(page);await expect(page.locator('#home-moves')).toBeHidden();
 await page.getByRole('button',{name:'Explorar cenário',exact:true}).click();await page.waitForTimeout(300);
 await page.evaluate(()=>{window.__top=0;const tick=()=>{window.__top=Math.max(window.__top,window.__homeSample.position[1]);requestAnimationFrame(tick);};tick();});
 await page.keyboard.down(' ');await expect.poll(()=>page.evaluate(()=>window.__top),{intervals:[50]}).toBeGreaterThan(1.2);await page.keyboard.up(' ');
 await page.keyboard.press(' ');await expect.poll(()=>page.evaluate(()=>window.__top),{intervals:[50]}).toBeGreaterThan(2.4);
 await expect.poll(async()=>(await sample(page)).position[1],{timeout:15000}).toBeLessThan(.1);await rest(page);
 const before=await sample(page);await page.keyboard.press('Shift');await page.waitForTimeout(300);await rest(page);const after=await sample(page);
 expect(Math.hypot(after.position[0]-before.position[0],after.position[2]-before.position[2])).toBeGreaterThan(2);expect(errors).toEqual([]);
});

test('front view stays visible beside walls and laboratory equipment',async({page},info)=>{
 await setup(page);
 for(const [i,[x,z]]of [[7.8,0],[-7.8,0],[0,8.8],[0,-8.3],[3.6,-7.4],[-4.35,-6.8],[7.8,8.9]].entries()){
  await page.getByRole('button',{name:'Explorar cenário',exact:true}).click();await page.evaluate(([x,z])=>__homeQA.place(x,z),[x,z]);await page.waitForTimeout(120);
  await page.getByRole('button',{name:'Parar exploração',exact:true}).click();await page.waitForTimeout(1600);const s=await sample(page);
  expect(Math.abs(s.center[0])).toBeLessThan(.5);expect(Math.abs(s.center[1])).toBeLessThan(.85);expect(await page.evaluate(()=>__homeQA.occluded()),`view ${x},${z}`).toBe(false);

 }
});

test('forest works all around, stops where the wood closes and returns to the robot',{tag:'@smoke'},async({page})=>{
 const errors=[];page.on('pageerror',error=>errors.push(error.message));await setup(page,'forest');await page.getByRole('button',{name:'Explorar cenário',exact:true}).click();
 // The limit comes from the map itself, so a bigger forest does not break this:
 // from a metre and a half inside the edge, on either side, it walks up to it and no further.
 const edge=side=>page.evaluate(async side=>{const {walkable}=await import('/static/js/forest-layout.js');let x=0;while(Math.abs(x)<40&&walkable(x+side*.05,4,.45))x+=side*.05;return x*2;},side);
 let pos;
 for(const [key,side] of [['a',-1],['d',1]]){
  const limit=await edge(side);await page.evaluate(x=>__homeQA.place(x,4),limit/2-side*1.5);await hold(page,key,2500);pos=(await sample(page)).position;
  expect(pos[0]*side,`side ${side}`).toBeGreaterThan(limit*side-2.5);expect(pos[0]*side,`side ${side}`).toBeLessThanOrEqual(limit*side+.1);
 }
 // Looking around and the front view, in the clearing: up against the trees a software GPU takes seconds a frame.
 await page.evaluate(()=>__homeQA.place(2,3));await page.waitForTimeout(500);
 for(let i=0;i<4;i++){await drag(page,1100,400,-262,0);await page.waitForTimeout(500);const view=await sample(page);expect(Math.hypot(view.camera[0]-view.position[0],view.camera[1]-view.position[1]-1.15,view.camera[2]-view.position[2])).toBeGreaterThan(1.5);expect(Math.abs(view.center[0])).toBeLessThan(.5);expect(Math.abs(view.center[1])).toBeLessThan(.85);}
 // It stops where it is.
 await rest(page);pos=(await sample(page)).position;
 await page.getByRole('button',{name:'Parar exploração',exact:true}).click();await page.waitForTimeout(1700);const stopped=await sample(page);expect(stopped.position[0]).toBeCloseTo(pos[0],2);
 await wallpaper(page);await expect(page.locator('#home-explore')).toBeHidden();expect((await sample(page)).position[0]).toBeCloseTo(0,2);expect(errors).toEqual([]);
});

test('forest front view keeps its framing; exploring starts farther and the wheel or a pinch zooms',async({page})=>{
 const errors=[];page.on('pageerror',error=>errors.push(error.message));await setup(page,'forest');
 await expect(page.locator('#home')).toHaveAttribute('data-scenario','forest',{timeout:30000});await page.waitForTimeout(800);
 // The archery stump in front of the robot no longer pulls the camera in (and the fov out).
 expect((await sample(page)).fov).toBeLessThan(50);
 await page.getByRole('button',{name:'Explorar cenário',exact:true}).click();await page.waitForTimeout(900);
 const reach=s=>Math.hypot(s.camera[0]-s.position[0],s.camera[1]-s.position[1]-1.15,s.camera[2]-s.position[2]);
 const start=reach(await sample(page));expect(start).toBeGreaterThan(5.3);
 // Playing, the page is a game screen: no text selection, no browser gestures.
 expect(await page.locator('#home').evaluate(el=>[getComputedStyle(el).userSelect,getComputedStyle(el).touchAction])).toEqual(['none','none']);
 await page.mouse.move(1100,400);await page.mouse.wheel(0,-900);await page.waitForTimeout(700);
 const near=reach(await sample(page));expect(near).toBeLessThan(start-1.5);
 // Pinching two fingers together pulls the camera back out (spreading them zooms in).
 await page.locator('#home').evaluate(home=>{
  const fire=(type,id,x,y)=>home.dispatchEvent(new PointerEvent(type,{pointerType:'touch',pointerId:id,isPrimary:id===11,button:0,clientX:x,clientY:y,bubbles:true,cancelable:true}));
  fire('pointerdown',11,1000,400);fire('pointerdown',12,1300,400);fire('pointermove',12,1100,400);fire('pointerup',12,1100,400);fire('pointerup',11,1000,400);
 });
 await page.waitForTimeout(700);expect(reach(await sample(page))).toBeGreaterThan(near+2);
 expect(errors).toEqual([]);
});

test('the doors, the curtains and the mailbox answer the hand, and the front door a push',async({page})=>{
 const errors=[];page.on('pageerror',error=>errors.push(error.message));await setup(page,'room');
 const interact=page.locator('#home-interact');await page.getByRole('button',{name:'Explorar cenário',exact:true}).click();await expect(page.locator('#home-explore')).toHaveAttribute('aria-pressed','true');
 for(const [x,z,shut,open] of [[1.5,6.9,'Abrir a porta','Fechar a porta'],[-4,1.8,'Abrir a porta da varanda','Fechar a porta da varanda'],[0,-2.4,'Fechar as cortinas','Abrir as cortinas'],[3.8,11.1,'Abrir a caixa de correio','Fechar a caixa de correio']]){
  await page.evaluate(([x,z])=>__homeQA.place(x,z),[x,z]);await expect(interact).toBeVisible();await expect(interact).toContainText(shut);
  await expect(interact.locator('.interact-hand')).toBeVisible();await interact.click();await expect(interact).toContainText(open);
  await page.keyboard.press('e');await expect(interact).toContainText(shut);await expect(page.locator('#game-layer')).toBeHidden();
 }
 // The hand gives the button back to the games.
 await page.evaluate(()=>__homeQA.place(2.4,-1.2));await expect(interact).toContainText('Ligar o computador');await expect(interact.locator('.interact-hand')).toBeHidden();
 expect(errors).toEqual([]);
});

test('the tunnel opens, the dark asks first, and it leads to the overlook',async({page})=>{
 const errors=[];page.on('pageerror',error=>errors.push(error.message));await setup(page,'room');const home=page.locator('#home'),interact=page.locator('#home-interact'),talk=page.locator('.scene-talk');
 await page.getByRole('button',{name:'Explorar cenário',exact:true}).click();await page.evaluate(()=>__homeQA.place(-2.42,60.28));
 await expect(interact).toContainText('Abrir a porta do túnel');await page.keyboard.press('e');await expect(interact).toContainText('Fechar');
 await page.evaluate(()=>__homeQA.place(-5.72,76.3));await expect(talk).toContainText('Tem certeza que deseja voltar?');await page.waitForTimeout(700);
 await talk.getByRole('button',{name:'Não'}).click({force:true});await expect(home).not.toHaveAttribute('data-talk','ask');await expect(home).toHaveAttribute('data-scenario','room');
 await expect(interact).toContainText('Entrar na passagem');await page.keyboard.press('e');await expect(home).toHaveAttribute('data-talk','ask');await page.waitForTimeout(700);
 await talk.getByRole('button',{name:'Sim'}).click({force:true});await expect(home).toHaveAttribute('data-crossing','true');
 await expect(home).toHaveAttribute('data-scenario','overlook',{timeout:60000});await expect(home).not.toHaveAttribute('data-crossing','true',{timeout:60000});
 const before=await sample(page);expect(before.position[2]).toBeGreaterThan(.5);await hold(page,'s',1500);expect((await sample(page)).position[2]).toBeGreaterThan(before.position[2]+1);expect(errors).toEqual([]);
});

test('the house by the sea is explorable and offers the computer within reach',{tag:'@smoke'},async({page})=>{
 const errors=[];page.on('pageerror',error=>errors.push(error.message));await setup(page,'room');
 await expect(page.locator('#home-art')).toHaveCSS('opacity','0');
 const interact=page.locator('#home-interact');await expect(interact).toBeHidden();
 await page.getByRole('button',{name:'Explorar cenário',exact:true}).click();await expect(page.locator('#home-explore')).toHaveAttribute('aria-pressed','true');
 await page.evaluate(()=>__homeQA.place(2.4,-1.2));await expect(interact).toBeVisible();await expect(interact).toContainText('Ligar o computador');
 await page.evaluate(()=>__homeQA.place(-2.4,2.6));await expect(interact).toBeHidden();
 // A cushion on the floor is offered, taken and thrown with the same button.
 await page.evaluate(()=>__homeQA.place(-2.1,3.8));await expect(interact).toContainText('Pegar');await page.keyboard.press('e');await expect(interact).toContainText('Arremessar');
 await page.keyboard.press('e');await expect(interact).not.toContainText('Arremessar');await page.evaluate(()=>__homeQA.place(-2.4,2.6));
 // Walls and furniture stop the robot inside the house.
 await hold(page,'a',4000);const left=await sample(page);expect(left.position[0]).toBeGreaterThan(-9.6);
 // E at the computer: the gamepad becomes the X in the corner and the story
 // starts straight away. Leaving the game goes back to the playable mode, not
 // the chat; only pause ends that.
 await page.evaluate(()=>__homeQA.place(2.4,-1.2));await expect(interact).toBeVisible();await expect(interact).toHaveAccessibleName('Ligar o computador');
 await page.keyboard.press('e');await expect(interact).toHaveAttribute('data-state','quit');
 await expect(page.locator('#game-layer')).toBeVisible();await expect(page.locator('#game-layer-title')).toHaveText('Código-Fonte');await expect(page.locator('#game-dialog')).toBeHidden();
 await page.locator('#game-quit').click();await expect(page.locator('#game-layer')).toBeHidden();await expect(page.locator('#home-explore')).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('#home-form')).toBeHidden();await expect(interact).toBeVisible();await expect(interact).toHaveAttribute('data-state','idle');
 // Esc in a game also leaves only the game.
 await page.keyboard.press('e');await expect(page.locator('#game-layer')).toBeVisible();await page.keyboard.press('Escape');
 await expect(page.locator('#game-layer')).toBeHidden();await expect(page.locator('#home-explore')).toHaveAttribute('aria-pressed','true');
 await page.locator('#home-explore').click();await expect(page.locator('#home-explore')).toHaveAttribute('aria-pressed','false');await expect(page.locator('#home-form')).toBeVisible();
 expect(errors).toEqual([]);
});

test('LED eyes follow all pointer quadrants and stay on the visor',async({page},info)=>{
 await setup(page);
 const views=[];
 for(const [x,y]of [[120,150],[1300,150],[1300,850],[120,850]]){
  await page.mouse.move(x,y);await page.waitForTimeout(500);const s=await sample(page);views.push(s.eye);expect(Math.abs(s.eye[0])).toBeLessThanOrEqual(34*.27+.5);expect(Math.abs(s.eye[1])).toBeLessThanOrEqual(19*.2+.5);expect(s.head.slice(0,3)).toEqual([0,0,0]);

 }
 expect(views[0][0]).toBeLessThan(0);expect(views[1][0]).toBeGreaterThan(0);expect(views[0][1]).toBeGreaterThan(0);expect(views[2][1]).toBeLessThan(0);
});

test('wallpaper bounces, displaces neighbors, restores and ignores composer input',async({page},info)=>{
 // The drawn wallpaper is the default scenario, with nothing 3D behind the robot; a few drawings take a 2x2 block.
 let roomRequests=0;page.on('request',request=>{if(request.url().includes('/js/home-seaside.js'))roomRequests++;});
 await setup(page,'black');await expect(page.locator('#home-art>canvas')).toBeVisible();await expect(page.locator('#home-art')).toHaveCSS('opacity','0.16');await expect(page.locator('#home-explore')).toBeHidden();expect(roomRequests).toBe(0);
 const drawings=()=>page.evaluate(()=>window.__wallpaperQA.drawings()),origins=await drawings();
 const big=origins.filter(d=>d.size>1).length;expect(big).toBeGreaterThan(0);expect(big).toBeLessThan(origins.length*.15);
 const home=await page.locator('#home').boundingBox(),index=origins.findIndex(d=>d.size===1&&d.x>185&&d.x<265&&d.y>265&&d.y<365),o=origins[index];expect(index).toBeGreaterThan(-1);
 await page.mouse.move(home.x+o.x,home.y+o.y);await page.waitForTimeout(280);
 const changes=await drawings();expect(changes[index].s).toBeGreaterThan(1.2);expect(changes.filter(d=>d.moved).length).toBeGreaterThan(4);
 await page.mouse.move(700,960);await page.waitForTimeout(2200);
 const restored=await drawings();expect(restored[index].moved).toBe(false);expect(restored.filter(d=>d.moved).length).toBe(0);
});

test('mobile reveals one floating stick only during movement and supports simultaneous look',{tag:'@smoke'},async({browser},info)=>{
 const context=await browser.newContext({viewport:{width:393,height:852},isMobile:true,hasTouch:true,deviceScaleFactor:1,reducedMotion:'no-preference'}),page=await context.newPage();
 try{
  const errors=[];page.on('pageerror',error=>errors.push(error.message));await setup(page,'forest');await page.getByRole('button',{name:'Explorar cenário',exact:true}).tap();await expect(page.locator('#home-joystick')).toBeHidden();
  const cdp=await context.newCDPSession(page),point=(id,x,y)=>({id,x,y,radiusX:4,radiusY:4,force:1});const before=await sample(page);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point(0,80,530)]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[point(0,80,465)]});await expect(page.locator('#home-joystick')).toBeVisible();
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point(0,80,465),point(1,300,420)]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[point(0,80,465),point(1,230,455)]});
  await page.waitForTimeout(1200);const moved=await sample(page);expect(Math.hypot(moved.position[0]-before.position[0],moved.position[2]-before.position[2])).toBeGreaterThan(.7);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await expect(page.locator('#home-joystick')).toBeHidden();
  await rest(page);const atRelease=(await sample(page)).position;await page.waitForTimeout(350);expect((await sample(page)).position[0]).toBeCloseTo(atRelease[0],2);
  // The robot's moves have their own buttons there: up, across and a blow.
  for(const name of ['Pular','Dash','Atacar'])await expect(page.getByRole('button',{name,exact:true})).toBeVisible();
  const ground=(await sample(page)).position[1];await page.getByRole('button',{name:'Pular',exact:true}).tap();
  await expect.poll(async()=>(await sample(page)).position[1]-ground,{intervals:[60]}).toBeGreaterThan(.25);await expect.poll(async()=>(await sample(page)).position[1]-ground,{timeout:15000}).toBeLessThan(.1);
  await page.getByRole('button',{name:'Parar exploração',exact:true}).tap();await expect(page.locator('#home-moves')).toBeHidden();await page.waitForTimeout(1700);
  await wallpaper(page);
  const drawings=()=>page.evaluate(()=>window.__wallpaperQA.drawings());expect((await drawings()).filter(d=>d.moved).length).toBe(0);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point(0,70,220)]});
  for(const x of [95,125,155]){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[point(0,x,220)]});await page.waitForTimeout(90);}
  expect((await drawings()).filter(d=>d.moved).length).toBeGreaterThan(4);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForTimeout(1500);
  expect((await drawings()).filter(d=>d.s!==1).length).toBe(0);expect(errors).toEqual([]);
 }finally{await context.close();}
});

test.describe('with motion',()=>{
 test.use({reducedMotion:'no-preference'});
 // Every animation frame, between toggling and settling, stays close to the
 // previous one: no cut in position, field of view or where the robot sits.
 async function record(page,act,ms){
  await page.evaluate(()=>{window.__cameraLog=[];const tick=()=>{if(!window.__cameraLog)return;window.__cameraLog.push(JSON.parse(JSON.stringify(window.__homeSample)));requestAnimationFrame(tick);};requestAnimationFrame(tick);});
  await act();await page.waitForTimeout(ms);
  return page.evaluate(()=>{const log=window.__cameraLog;window.__cameraLog=null;return log;});
 }
 function steps(log){
  let position=0,fov=0,center=0;
  for(let i=1;i<log.length;i++){const a=log[i-1],b=log[i];position=Math.max(position,Math.hypot(...b.camera.map((v,k)=>v-a.camera[k])));fov=Math.max(fov,Math.abs(b.fov-a.fov));center=Math.max(center,Math.hypot(b.center[0]-a.center[0],b.center[1]-a.center[1]));}
  return {position,fov,center,travel:Math.hypot(...log.at(-1).camera.map((v,k)=>v-log[0].camera[k])),zoom:Math.abs(log.at(-1).fov-log[0].fov)};
 }
 test('play and stop glide the camera frame by frame instead of cutting',async({page})=>{
  const errors=[];page.on('pageerror',error=>errors.push(error.message));await setup(page);
  await expect(page.locator('#home-scene')).toHaveAttribute('data-arrival','settled',{timeout:30000});await page.waitForTimeout(800);
  const play=await record(page,()=>page.getByRole('button',{name:'Explorar cenário',exact:true}).click(),1600);
  const enter=steps(play);
  expect(play.at(-1).active).toBe(true);
  // The exploration framing really differs from the front view...
  expect(enter.zoom+enter.travel).toBeGreaterThan(2);
  // ...but it is reached without any single-frame jump.
  expect(enter.position).toBeLessThan(.5);expect(enter.fov).toBeLessThan(3);expect(enter.center).toBeLessThan(.2);
  await hold(page,'w',900);
  const stop=await record(page,()=>page.getByRole('button',{name:'Parar exploração',exact:true}).click(),1800);
  const leave=steps(stop);
  expect(stop.at(-1).active).toBe(false);
  expect(leave.position).toBeLessThan(.5);expect(leave.fov).toBeLessThan(3);expect(leave.center).toBeLessThan(.2);
  expect(errors).toEqual([]);
 });
});

});
