const {test,expect,frameLimitedSource,sayHello}=require('./fixtures.cjs');

async function chatRoutes(page,{loggedIn=true}={}){
 let authenticated=loggedIn,submitted,csrfSeen=false;
 const jobs=[];
 await page.route('**/api/lab/hermes-chat/session',route=>route.fulfill({json:{available:true,authenticated,csrf:authenticated?'home-test-csrf':null}}));
 await page.route('**/api/lab/hermes-chat/login',route=>{
  if(route.request().postDataJSON().password!=='test-password')return route.fulfill({status:401,json:{error:'Senha incorreta.'}});
  authenticated=true;return route.fulfill({json:{available:true,authenticated,csrf:'home-test-csrf'}});
 });
 const sessionJobs=()=>jobs.map(job=>({...job,conversation_id:job.conversation_id||'b'.repeat(32)}));
 await page.route('**/api/lab/hermes-chat/conversations',route=>{const conversations=new Map();for(const job of sessionJobs()){const value=conversations.get(job.conversation_id)||{id:job.conversation_id,title:job.question.slice(0,90),updated_at:job.created_at,messages:0};value.messages++;conversations.set(value.id,value);}return route.fulfill({json:{conversations:[...conversations.values()]}});});
 await page.route('**/api/lab/hermes-chat/history?**',route=>{const id=new URL(route.request().url()).searchParams.get('conversation_id');return route.fulfill({json:{jobs:sessionJobs().filter(job=>!id||job.conversation_id===id)}});});
 await page.route('**/api/lab/hermes-chat/jobs',route=>{
  submitted=route.request().postDataJSON();csrfSeen=route.request().headers()['x-chat-csrf']==='home-test-csrf';
  const job={id:submitted.request_id,conversation_id:submitted.conversation_id,robot_id:submitted.robot_id,question:submitted.question,status:'queued',created_at:Date.now()/1000};jobs.push(job);
  return route.fulfill({status:202,json:{id:job.id,status:'queued',job}});
 });
 return {jobs,get submitted(){return submitted;},get csrfSeen(){return csrfSeen;}};
}
const HELLO='Oi, sou o agente representante do Leonardo Sato, pode perguntar o que quiser.';
async function ready(page,{hello=true}={}){await page.goto('/');await expect(page.locator('body')).toHaveAttribute('data-ready','true',{timeout:45000});await expect(page.locator('#home-loading')).toBeHidden();if(hello)await sayHello(page);}
async function openSettings(page){if(!await page.locator('#home-settings').isVisible())await page.locator('#home-settings-toggle').click();await expect(page.locator('#home-settings')).toBeVisible();}
async function closeSettings(page){if(await page.locator('#home-settings').isVisible())await page.locator('#settings-close').click();await expect(page.locator('#home-settings')).toBeHidden();}
async function selectScene(page,kind){await openSettings(page);const input=page.locator(`[name="home-scenario"][value="${kind}"]`),changed=!await input.isChecked();await input.check();if(changed)await expect(page.locator('#home-settings')).toBeHidden({timeout:30000});await expect(page.locator('#home-scene')).toHaveAttribute('data-scenario',kind,{timeout:60000});}
async function chooseSession(page){await expect(page.locator('#home-history')).toBeVisible();if(await page.locator('#home-sessions').isVisible()){await expect(page.locator('.session-card').first()).toBeVisible();await page.locator('.session-card').first().click();}await expect(page.locator('.history-turn').first()).toBeVisible();}
async function resumeSeeded(page){await page.locator('#home-history-toggle').click();await chooseSession(page);await page.keyboard.press('Escape');}

// What a visitor can see or touch, whatever it is called: a control added later
// must stay out of the start too.
const onScreen=page=>page.locator('#home').evaluate(home=>[...home.querySelectorAll('button,a,input,textarea,progress,[role=status],#home-joystick,#home-moves,#home-speech,#last-question')].filter(el=>el.checkVisibility({visibilityProperty:true})&&el.getClientRects().length).map(el=>el.id||el.className));
for(const saved of [false,true])for(const phone of [true,false])test(`every visit starts with only "oi" and the answer brings the rest: ${saved?'saved conversation':'first visit'}, ${phone?'phone':'desktop'}`,async({browser})=>{
 const context=await browser.newContext({locale:'pt-BR',reducedMotion:'reduce',...(phone?{viewport:{width:393,height:852},hasTouch:true,isMobile:true}:{viewport:{width:1440,height:900}})}),page=await context.newPage();
 try{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));const chat=await chatRoutes(page);
  if(saved)chat.jobs.push({id:'before',question:'Quem é Sato?',answer:'Um desenvolvedor.',status:'done',created_at:Date.now()/1000-60});
  for(const visit of ['open','reload']){
   if(visit==='open')await ready(page,{hello:false});else{await page.reload();await expect(page.locator('#home-loading')).toBeHidden({timeout:45000});}
   const hello=page.locator('#home-hello-button');await expect(hello).toBeVisible();await expect(hello).toHaveText('oi');
   expect(await onScreen(page)).toEqual(['home-hello-button']);
   // The visitor's: it stands low on the screen, its leg coming from below it.
   await expect(page.locator('#home-hello')).toHaveAttribute('data-side',/./);const box=await hello.boundingBox();expect(box.y).toBeGreaterThan((phone?852:900)*.75);expect(box.y+box.height).toBeLessThan((phone?852:900)-30);
   await hello.click();await expect(page.locator('#home-hello')).toBeHidden();
   await expect(page.locator('#last-question')).toContainText('oi');await expect(page.locator('#home-speech')).toContainText(HELLO);
   await expect(page.locator('.home-header')).toBeVisible();await expect(page.locator('#home-input')).toBeVisible();await expect(page.locator('#home-settings-toggle')).toBeVisible();
  }
  // What was saved is still one tap away.
  if(saved){await page.locator('#home-history-toggle').click();await expect(page.locator('.session-card')).toHaveCount(1);await page.locator('.session-card').click();await expect(page.locator('#home-messages')).toContainText('Um desenvolvedor.');}
  expect(errors).toEqual([]);
 }finally{await context.close();}
});

// A balloon and its leg are one shape, whoever is speaking.
const shape=(page,id='home-hello')=>page.locator(`#${id} .balloon-shape`).evaluate(svg=>{const paths=[...svg.querySelectorAll(':scope>path')],d=paths[0].getAttribute('d'),b=paths[0].getBoundingClientRect();return {paths:paths.length,outlines:d.match(/M/g).length,leg:d.includes('C'),x:b.x,y:b.y,right:b.right,bottom:b.bottom};});
test('the "oi" balloon comes from below the screen as one shape, wherever the phone turns, and goes back',async({browser})=>{
 const context=await browser.newContext({locale:'pt-BR',reducedMotion:'no-preference',viewport:{width:390,height:844},hasTouch:true,isMobile:true}),page=await context.newPage();
 try{
  await chatRoutes(page);
  // Every size the outline goes through, from the first frame.
  await page.addInitScript(()=>{window.outlines=[];new MutationObserver(()=>{const path=document.querySelector('#home-hello .balloon-shape>path');if(path?.getAttribute('d'))window.outlines.push([path.getBBox().width,path.getAttribute('d').match(/M/g).length]);}).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['d']});});
  await ready(page,{hello:false});const hello=page.locator('#home-hello-button');await expect(hello).toBeVisible();
  await expect.poll(async()=>(await hello.boundingBox()).width,{timeout:15000}).toBeGreaterThan(103);
  const opening=await page.evaluate(()=>window.outlines);expect(opening[0][0]).toBeLessThan(60);expect(opening.every(([,count])=>count===1)).toBe(true);
  for(const [width,height] of [[390,844],[844,390],[320,568]]){
   await page.setViewportSize({width,height});
   await expect.poll(async()=>{const s=await shape(page),b=await hello.boundingBox();return s.paths===1&&s.outlines===1&&s.leg&&s.x>=0&&s.y>=0&&s.right<=width&&b.y+b.height<height-30&&s.bottom>=height;},{timeout:15000,message:`${width}x${height}`}).toBe(true);
  }
  await hello.tap();await expect(page.locator('#home-hello')).toBeHidden();
 }finally{await context.close();}
});

test('the robot answers in a dark balloon from its head and the suggestion opens out of the field',async({browser})=>{
 for(const [width,height,scheme] of [[390,844,'light'],[360,600,'dark'],[844,390,'dark'],[1440,900,'light']]){
  const context=await browser.newContext({locale:'pt-BR',reducedMotion:'no-preference',colorScheme:scheme,viewport:{width,height}}),page=await context.newPage(),label=`${width}x${height}`;
  try{
   const errors=[];page.on('pageerror',e=>errors.push(e.message));const chat=await chatRoutes(page);
   chat.jobs.push({id:'hint',question:'Quem é Sato?',answer:'Um desenvolvedor que mistura agentes de IA com 3D.',hint:'Quer ver os projetos atuais dele?',status:'done',created_at:Date.now()/1000});
   await ready(page);await resumeSeeded(page);await expect(page.locator('#home-speech')).toContainText('3D.');
   const words=()=>page.locator('#home-speech .speech-text').boundingBox();
   // The outline holds every word and its leg goes down, towards the robot.
   await expect.poll(async()=>{const s=await shape(page,'home-speech'),b=await words(),card=await page.locator('#home-speech .speech-card').boundingBox();return s.paths===1&&s.outlines===1&&s.leg&&s.x<b.x&&s.right>b.x+b.width&&s.y<b.y&&s.bottom>card.y+card.height+4;},{timeout:15000,message:label}).toBe(true);
   // Right over the hood, which the leg touches, and clear of the question.
   await expect.poll(async()=>{const head=await page.locator('#robot-touch').boundingBox(),s=await shape(page,'home-speech'),card=await page.locator('#home-speech .speech-card').boundingBox(),question=await page.locator('#last-question').boundingBox();return Math.abs(s.bottom-head.y)<head.height*.12&&head.y-(card.y+card.height)<60&&card.y+card.height<head.y+head.height*.12&&card.y>=question.y+question.height;},{timeout:15000,message:label}).toBe(true);
   // White on the shade is readable even over a white cloud.
   const ratio=await page.locator('#home-speech').evaluate(el=>{const rgb=v=>v.match(/[\d.]+/g).map(Number),lum=c=>c.slice(0,3).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);const fill=rgb(getComputedStyle(el.querySelector('.balloon-shape>path')).fill),ink=lum(rgb(getComputedStyle(el.querySelector('.speech-text')).color)),back=lum(fill.map((v,i)=>i<3?v*(fill[3]??1)+255*(1-(fill[3]??1)):v));return {ratio:(ink+.05)/(back+.05),alpha:fill[3]??1};});expect(ratio.ratio,label).toBeGreaterThan(4.5);expect(ratio.alpha,label).toBeLessThan(1);
   await page.evaluate(()=>{window.sizes=[];new MutationObserver(()=>{const b=document.querySelector('#home-suggestions .balloon-shape>path').getBoundingClientRect();window.sizes.push([b.width,b.top,b.bottom]);}).observe(document.querySelector('#home-suggestions .balloon-shape>path'),{attributes:true,attributeFilter:['d']});});
   await page.mouse.click(20,height*.6);await expect(page.locator('#home-suggestions [data-suggestion=hint]')).toBeVisible();await expect(page.locator('#home-speech')).toHaveCSS('opacity','0');
   await expect.poll(async()=>{const s=await shape(page,'home-suggestions'),b=await page.locator('#home-suggestions .suggestion-chip').boundingBox(),field=await page.locator('.home-composer').boundingBox();return s.outlines===1&&s.leg&&b.y+b.height<field.y-12&&Math.abs(s.bottom-field.y)<12;},{timeout:15000,message:label}).toBe(true);
   const [first,last]=await page.evaluate(()=>[window.sizes[0],window.sizes.at(-1)]),field=await page.locator('.home-composer').boundingBox();expect(first[0],label).toBeLessThan(last[0]/2);expect(Math.abs(first[2]-field.y),label).toBeLessThan(14);
   await page.locator('#home-suggestions [data-suggestion=hint]').click();await expect(page.locator('#home-suggestions')).toBeHidden();expect(chat.submitted.question).toBe('Quer ver os projetos atuais dele?');
   expect(errors).toEqual([]);
  }finally{await context.close();}
 }
});

test('the buttons fold away into one and come back',async({page})=>{
 await page.setViewportSize({width:393,height:852});await chatRoutes(page);await ready(page);
 await page.locator('#home-collapse').click();await expect(page.locator('#home')).toHaveAttribute('data-collapsed','true');
 await expect(page.locator('#home-chat')).toBeHidden();await expect(page.locator('.home-header')).toBeHidden();await expect(page.locator('#home-expand')).toBeFocused();
 await page.keyboard.press('Escape');await expect(page.locator('#home-chat')).toBeVisible();await expect(page.locator('#home')).not.toHaveAttribute('data-collapsed');
});

test('root starts empty with one robot, real chat protocol and a paper history',async({page},testInfo)=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));const chat=await chatRoutes(page);
 await ready(page);await expect(page.locator('#home-scene canvas')).toHaveCount(1);await expect(page.locator('#home-speech')).toContainText(HELLO);await expect(page.locator('#last-question')).toContainText('oi');await expect(page.locator('#home-progress')).toHaveAttribute('value','100');
 expect(await page.locator('#home').evaluate(el=>getComputedStyle(el).backgroundColor)).toBe('rgb(21, 32, 66)');

 await page.locator('#home-input').fill('O que a VM sabe sobre MCP?');await page.locator('#home-send').click();
 await expect(page.locator('#last-question')).toContainText('O que a VM sabe sobre MCP?');await expect(page.locator('#home-speech .thinking-dots circle')).toHaveCount(3);
 expect(await page.locator('#home-speech .thinking-indicator').evaluate(el=>el.lastChild.classList.contains('thinking-dots'))).toBe(true);
 expect(chat.submitted).toMatchObject({robot_id:'guide:hermes',question:'O que a VM sabe sobre MCP?'});expect(chat.submitted.conversation_id).toMatch(/^[a-f0-9]{32}$/);expect(chat.csrfSeen).toBe(true);
 chat.jobs[0].status='running';
 chat.jobs[0].progress=[{kind:'context',text:'Consultando a base de documentos.'}];
 await expect(page.locator('#home-speech')).toContainText('Consultando a base de documentos.');
 chat.jobs[0].progress.push({kind:'context',text:'Base local consultada · 6 trechos selecionados.'});
 await expect(page.locator('#home-speech')).toContainText('Base local consultada · 6 trechos selecionados.');
 chat.jobs[0].progress.push({kind:'model',text:'Analisando a pergunta e o contexto disponível.'});
 await expect(page.locator('#home-speech')).toContainText('Analisando a pergunta e o contexto disponível.');
 chat.jobs[0].status='done';chat.jobs[0].answer='MCP conecta o Hermes aos serviços configurados na VM.';
 await expect(page.locator('#home-speech .thinking-indicator')).toHaveCount(0);
 await expect(page.locator('#home-speech')).toContainText(chat.jobs[0].answer,{timeout:10000});
 await page.locator('#home-history-toggle').click();await chooseSession(page);await expect(page.locator('#home-messages')).toContainText(chat.jobs[0].question);await expect(page.locator('#home-messages')).toContainText(chat.jobs[0].answer);
 expect(await page.locator('#home-history .history-question').last().evaluate(el=>getComputedStyle(el).backgroundImage)).toContain('data:image');
 await page.keyboard.press('Escape');await expect(page.locator('#home-history')).toBeHidden();expect(errors).toEqual([]);
});

test('mobile research steps yield to a formatted Markdown answer',async({page},testInfo)=>{
 await page.emulateMedia({reducedMotion:'no-preference'});
 await page.setViewportSize({width:393,height:852});
 await page.addInitScript(()=>{
  const getContext=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(type,...args){
   return type==='webgl2'?null:getContext.call(this,type,...args);
  };
 });
 const chat=await chatRoutes(page);
 await ready(page);
 await page.locator('#home-input').fill('Compare os commits mais antigos em uma tabela.');
 await page.locator('#home-send').click();
 await expect(page.locator('#home-speech .thinking-indicator')).toBeVisible();
 const job=chat.jobs[0];
 job.status='running';
 job.progress=[
  {kind:'context',text:'Selecionando contexto para a pergunta.'},
  {kind:'context',text:'Base local consultada · 6 trechos selecionados.'},
  {kind:'model',text:'Analisando a pergunta e o contexto disponível.'},
 ];
 await page.locator('#home-history-toggle').click();
 await chooseSession(page);
 const steps=page.locator('.history-answer .thinking-step');
 await expect(steps).toHaveCount(3);
 await expect(steps.nth(1)).toHaveCSS('border-top-style','solid');
 await expect(steps.nth(2)).toContainText('Analisando a pergunta');


 job.answer=[
  '## Commits mais antigos nos exemplos',
  '',
  'Separei os **exemplos parciais** do índice. A comparação usa o primeiro registro disponível de cada projeto e indica de onde vêm os dados.',
  '',
  '| Repositório | Commit | Data | Assunto |',
  '| --- | --- | --- | --- |',
  '| satoLG/rpg_char_profile_gen | **1d6ab7a** | 2020-11-20 | Refatoração do seletor |',
  '| satoLG/assets | **e31b74f** | 2024-12-19 | Assets de vídeo |',
  '',
  '- [Ver a fonte](https://github.com/satoLG)',
 ].join('\n');
 job.status='done';
 const answer=page.locator('.history-answer .chat-markdown').last();
 await expect(steps).toHaveCount(0);
 await expect(page.locator('.history-answer > p').last()).toHaveAttribute('data-typing','true');
 await expect(answer).toBeHidden();
 await page.locator('.history-answer').last().getByRole('button',{name:'Ver mais'}).click();
 await expect(answer.getByRole('heading',{name:'Commits mais antigos nos exemplos'})).toBeVisible();
 await expect(answer.locator('strong').first()).toHaveText('exemplos parciais');
 await expect(answer.getByRole('columnheader')).toHaveCount(4);
 await expect(answer.locator('tbody tr')).toHaveCount(2);
 await expect(answer.getByRole('link',{name:'Ver a fonte'})).toHaveAttribute('href','https://github.com/satoLG');
 expect(await answer.locator('.chat-table').evaluate(el=>el.scrollWidth>el.clientWidth&&el.getBoundingClientRect().right<=innerWidth)).toBe(true);

 await page.locator('.history-answer').getByRole('button',{name:'Ver menos'}).click();
 await expect(answer).toBeHidden();
});

test('login preserves existing private access and handles incorrect passwords',async({page})=>{
 await chatRoutes(page,{loggedIn:false});await ready(page);await expect(page.locator('#home-login')).toBeVisible();await expect(page.locator('#home-form')).toBeHidden();
 await page.locator('#home-password').fill('wrong-password');await page.locator('#home-login button').click();await expect(page.locator('#home-chat-status')).toContainText('Senha incorreta');
 await page.locator('#home-password').fill('test-password');await page.locator('#home-login button').click();await expect(page.locator('#home-form')).toBeVisible();await expect(page.locator('#home-input')).toBeEnabled();await expect(page.locator('#home-password')).toHaveValue('');
});

test('touch reactions differ and the composer stays usable in a short viewport',async({browser},testInfo)=>{
 const context=await browser.newContext({viewport:{width:393,height:852},isMobile:true,hasTouch:true,deviceScaleFactor:1,reducedMotion:'no-preference'}),page=await context.newPage();
 try{
  await chatRoutes(page);await ready(page);await page.waitForTimeout(900);

  const texts=[];for(const kind of ['wave','boop','dance','shy']){await page.locator('#robot-touch').tap();await expect(page.locator('#home-scene')).toHaveAttribute('data-reaction',kind);texts.push(await page.locator('#home-speech .speech-text').innerText());}expect(new Set(texts).size).toBe(4);
  await page.setViewportSize({width:393,height:500});await page.locator('#home-input').fill('Uma mensagem para Hermes em uma tela menor.');
  const bounds=await page.locator('#home-form').boundingBox();expect(bounds.y+bounds.height).toBeLessThan(500);expect(bounds.x).toBeGreaterThan(0);
  await page.locator('#home-send').tap();await expect(page.locator('#last-question')).toContainText('Uma mensagem para Hermes');

 }finally{await context.close();}
});

test('home has no links to other pages',async({page})=>{
 await chatRoutes(page);await ready(page);await expect(page.locator('.home-nav,a[href="/dashboard"],a[href="/lab"],a[href="/orb"]')).toHaveCount(0);
});

test('a late older answer never replaces the latest question and history is text',async({page})=>{
 const chat=await chatRoutes(page);await ready(page);
 for(const question of ['Primeira pergunta','Segunda pergunta']){await page.locator('#home-input').fill(question);await page.locator('#home-send').click();await expect(page.locator('#home-input')).toHaveValue('');}
 chat.jobs[0].status='done';chat.jobs[0].answer='Esta resposta é da primeira pergunta.';
 await page.waitForTimeout(2200);await expect(page.locator('#last-question')).toContainText('Segunda pergunta');await expect(page.locator('#home-speech')).not.toContainText(chat.jobs[0].answer);
 chat.jobs[1].status='done';chat.jobs[1].answer='<img src="x" onerror="alert(1)"> Resposta da segunda pergunta.';
 await expect(page.locator('#home-speech')).toContainText(chat.jobs[1].answer,{timeout:10000});await page.locator('#home-history-toggle').click();await chooseSession(page);await expect(page.locator('#home-messages img')).toHaveCount(0);await expect(page.locator('#home-messages')).toContainText(chat.jobs[0].answer);
});

test('WebGL failure leaves the informative chat and navigation available',async({page})=>{
 await chatRoutes(page);await page.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:original.call(this,type,...args);};});
 await ready(page);await expect(page.locator('#home-fallback')).toBeVisible();await expect(page.locator('#home-input')).toBeEnabled();await expect(page.locator('.home-nav a')).toHaveCount(0);await expect(page.locator('#robot-touch')).toBeHidden();
});

test('long previews open full chat bubbles without spilling into the scene',async({page},testInfo)=>{
 await page.setViewportSize({width:393,height:852});const chat=await chatRoutes(page);
 const answer='Uma resposta longa com detalhes, código e referências.\n'.repeat(160)+'https://example.com/'+('a'.repeat(300));
 chat.jobs.push({id:'long',question:'Minha pergunta com vários detalhes. '.repeat(25),status:'done',answer,created_at:Date.now()/1000});
 await ready(page);await resumeSeeded(page);await expect(page.locator('#speech-more')).toBeVisible({timeout:10000});
 expect((await page.locator('#home-speech .speech-text').innerText()).length).toBeLessThanOrEqual(421);
 const metrics=await page.locator('#home-speech .speech-text').evaluate(el=>({height:el.clientHeight,line:parseFloat(getComputedStyle(el).lineHeight),width:el.clientWidth,scrollWidth:el.scrollWidth}));expect(metrics.height).toBeLessThanOrEqual(metrics.line*5+1);expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.width);

 await page.locator('#speech-more').click();await expect(page.locator('#home-history')).toBeVisible();await expect(page.locator('.history-answer p')).toHaveText(answer);await expect(page.locator('#last-question')).toBeHidden();
 const chatGeometry=await page.locator('.history-answer').evaluate(el=>({width:el.clientWidth,scrollWidth:el.scrollWidth}));expect(chatGeometry.scrollWidth).toBeLessThanOrEqual(chatGeometry.width);
 await page.keyboard.press('Escape');await expect(page.locator('#home-history')).toBeHidden();
});

async function instrumentScene(page){
 await page.route('**/js/home-scene.js',async route=>{
  const response=await route.fetch(),source=await response.text();
  const sample=`if(window.__companionFrames){
   const cloth=cloak?.stats();
   window.__companionFrames.push({stage:container.dataset.arrival,reaction:container.dataset.reaction,y:rig.root.position.y,cameraY:camera.position.y,body:rig.root.rotation.y,arm:rig.arms[0].travel,power:rig.face.power,cloak:!!cloak?.group.visible,clothLow:cloth?.low,clothHigh:cloth?.high,clothBad:cloth?.bad,looseArms:looseArms.filter(m=>m.visible).length,looseFeet:looseFeet.filter(m=>m.visible).length,feet:rig.feet.filter(foot=>foot.mesh.visible).length});
  }`;
  await route.fulfill({response,body:frameLimitedSource(source.replace('return {arrive,react,setScenario,','window.__companionQA={world,rig,renderer,camera,get transition(){return transition;},get time(){return time;}};return {arrive,react,setScenario,').replace(/draw\(\);report\(\);(\r?\n) \}/,`draw();report();${sample}\n }`))});
 });
}

test('settings lazily reuse miniature lab and forest with smooth scenario changes @scene',{tag:'@smoke'},async({page},testInfo)=>{
 await page.setViewportSize({width:393,height:852});await chatRoutes(page);await instrumentScene(page);let environmentRequests=0;page.on('request',request=>{if(request.url().includes('/js/home-laboratory.js'))environmentRequests++;});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await ready(page);expect(environmentRequests).toBe(0);await page.locator('#home-settings-toggle').click();await expect(page.getByRole('dialog')).toBeVisible();
 await page.evaluate(()=>{const r=__companionQA.renderer,compile=r.compileAsync.bind(r);r.compileAsync=async(...args)=>{await new Promise(resolve=>{window.__releaseCompanionCompile=resolve;});return compile(...args);};window.__restoreCompanionCompile=()=>{r.compileAsync=compile;};});
 await page.locator('[name="home-scenario"][value="lab"]').check();await page.waitForFunction(()=>window.__releaseCompanionCompile);expect(await page.evaluate(()=>__companionQA.world.getObjectByName('companion-lab').visible)).toBe(false);await expect(page.locator('#home-scene')).toHaveAttribute('data-scenario','black');await page.evaluate(()=>{__releaseCompanionCompile();__restoreCompanionCompile();});
 for(const kind of ['lab','forest']){await selectScene(page,kind);await page.waitForTimeout(700);await closeSettings(page);await page.locator('#home-settings-toggle').click();}
 expect(environmentRequests).toBe(1);const memory=await page.evaluate(()=>({...__companionQA.renderer.info.memory}));
 for(const kind of ['lab','black','forest']){await selectScene(page,kind);}await expect(page.locator('#home-scene')).toHaveAttribute('data-scenario','forest');await page.waitForTimeout(800);
 const actual=await page.evaluate(()=>({memory:{...__companionQA.renderer.info.memory},calls:__companionQA.renderer.info.render.calls,sets:__companionQA.world.children.filter(o=>o.name.startsWith('companion-')).length,saved:localStorage.getItem('sato-home-scenario')}));expect(actual.memory).toEqual(memory);expect(actual.calls).toBeLessThan(220);expect(actual.sets).toBe(2);expect(actual.saved).toBeNull();expect(errors).toEqual([]);
 await page.keyboard.press('Escape');await expect(page.getByRole('dialog')).toBeHidden();// The site always opens again on the light default wallpaper.
 await page.reload();await expect(page.locator('body')).toHaveAttribute('data-ready','true',{timeout:45000});await sayHello(page);await expect(page.locator('#home-scene')).toHaveAttribute('data-scenario','black');
});

test('its parts fall from the sky, the cloak covers them, the robot rises and dance makes complete turns @scene',{tag:'@smoke'},async({browser},testInfo)=>{
 const context=await browser.newContext({viewport:{width:393,height:852},isMobile:true,hasTouch:true,reducedMotion:'no-preference'}),page=await context.newPage();
 try{
  await chatRoutes(page);await instrumentScene(page);await page.addInitScript(()=>{window.__companionFrames=[];window.__fullArrival=true;});await page.goto('/');
  await expect(page.locator('#home-scene')).toHaveAttribute('data-arrival','sky',{timeout:10000});await expect(page.locator('#home-loading')).toBeHidden();await page.waitForTimeout(1100);
  for(const name of ['drop','cloak','rise','reveal'])await expect(page.locator('#home-scene')).toHaveAttribute('data-arrival',name,{timeout:10000});
  await expect(page.locator('#home-scene')).toHaveAttribute('data-arrival','settled',{timeout:10000});await expect(page.locator('body')).toHaveAttribute('data-ready','true');await sayHello(page);await expect(page.locator('#home-speech')).toContainText(HELLO,{timeout:10000});
  const stages=await page.evaluate(()=>[...new Set(__companionFrames.map(f=>f.stage))]);expect(stages).toEqual(expect.arrayContaining(['sky','drop','cloak','rise','reveal','settled']));
  // The camera stands still; only the thump of a heavy part shakes it.
  const cameraRange=await page.evaluate(()=>{const frames=__companionFrames.filter(f=>['sky','drop','cloak','rise','reveal'].includes(f.stage));return Math.max(...frames.map(f=>f.cameraY))-Math.min(...frames.map(f=>f.cameraY));});expect(cameraRange).toBeLessThan(.14);
  // The arms and the feet fall loose, the LEDs stay dark until the reveal, and the
  // cloth never goes through the floor or flies above where it starts, up
  // in the sky (out of sight: its hood tip about 10.5 units up).
  const entrance=await page.evaluate(()=>{const f=__companionFrames;return {loose:Math.max(...f.filter(v=>v.stage==='drop').map(v=>v.looseArms)),looseFeet:Math.max(...f.filter(v=>v.stage==='drop').map(v=>v.looseFeet)),feet:f.at(-1).feet,dark:Math.max(...f.filter(v=>['drop','cloak','rise'].includes(v.stage)).map(v=>v.power)),lit:Math.max(...f.filter(v=>v.stage==='settled').map(v=>v.power)),low:Math.min(...f.filter(v=>v.cloak).map(v=>v.clothLow)),high:Math.max(...f.filter(v=>v.cloak).map(v=>v.clothHigh)),bad:Math.max(...f.filter(v=>v.cloak).map(v=>v.clothBad)),worn:f.at(-1).cloak};});
  expect(entrance.loose).toBe(2);expect(entrance.looseFeet).toBe(2);expect(entrance.feet).toBe(2);expect(entrance.dark).toBe(0);expect(entrance.lit).toBe(1);expect(entrance.worn).toBe(true);expect(entrance.bad).toBe(0);expect(entrance.low).toBeGreaterThanOrEqual(-.01);expect(entrance.high).toBeLessThan(10.8);
  // The opening pops scale the chat bar; measure the settled layout after them.
  await page.waitForFunction(()=>!document.getElementById('home').dataset.juiceIntro&&!document.getElementById('home-chat').getAnimations().length,null,{timeout:5000});
  const gap=await page.evaluate(()=>{const robot=document.getElementById('robot-touch').getBoundingClientRect(),chat=document.getElementById('home-chat').getBoundingClientRect();return chat.top-robot.bottom;});expect(gap).toBeGreaterThanOrEqual(0);expect(gap).toBeLessThan(70);
  // The scene's clock counts at most 60 ms a frame, so on a slow runner the 4.2 s
  // dance takes longer than that: wait for its end, not for the wall clock.
  for(let i=0;i<3;i++)await page.locator('#robot-touch').tap();await expect(page.locator('#home-scene')).toHaveAttribute('data-reaction','dance');await expect(page.locator('#home-scene')).toHaveAttribute('data-reaction','idle',{timeout:20000});
  const turns=await page.evaluate(()=>{const f=__companionFrames.filter(f=>f.reaction==='dance');return {body:Math.max(...f.map(v=>v.body))-Math.min(...f.map(v=>v.body)),arm:Math.max(...f.map(v=>v.arm))-Math.min(...f.map(v=>v.arm)),last:__companionQA.rig.arms[0].dir.angleTo(__companionQA.rig.arms[0].rest)};});expect(turns.body).toBeGreaterThan(6);expect(turns.arm).toBeGreaterThan(12);expect(Math.abs(turns.last)).toBeLessThan(.6);
  await page.evaluate(()=>window.__companionFrames=[]);await page.waitForTimeout(4000);
  const hover=()=>page.evaluate(()=>{const f=__companionFrames.filter(f=>f.reaction==='idle');return Math.max(...f.map(v=>v.y))-Math.min(...f.map(v=>v.y));});await expect.poll(hover,{timeout:15000}).toBeGreaterThan(.075);expect(await hover()).toBeLessThan(.10);
 }finally{await context.close();}
});

test('copy preserves complete previews and history, and thinking SVG changes then stops',async({page,context})=>{
 await context.grantPermissions(['clipboard-read','clipboard-write']);const chat=await chatRoutes(page);await ready(page);
 const question='Uma pergunta longa. '.repeat(30),answer='Texto completo, com quebras de linha.\n'.repeat(40)+'Fim da resposta.';
 await page.locator('#home-input').fill(question);await page.locator('#home-send').click();
 await expect(page.locator('#home-speech .thinking-indicator svg')).toBeVisible();const before=await page.locator('#home-speech .thinking-indicator').innerText();
 await page.evaluate(()=>{const now=Date.now;Date.now=()=>now()+10000;});await expect(page.locator('#home-speech .thinking-indicator')).not.toHaveText(before,{timeout:10000});
 await page.locator('#question-copy').click();expect(await page.evaluate(()=>navigator.clipboard.readText())).toBe(question.trim());
 chat.jobs[0].status='done';chat.jobs[0].answer=answer;
 await expect(page.locator('#home-speech .thinking-indicator')).toHaveCount(0,{timeout:10000});await expect(page.locator('#speech-more')).toBeVisible();
 await page.locator('#home-speech .copy-button').click();expect((await page.evaluate(()=>navigator.clipboard.readText())).replace(/\r\n/g,'\n')).toBe(answer);
 await page.locator('#speech-more').click();
 await page.locator('.history-question .copy-button').last().click();expect(await page.evaluate(()=>navigator.clipboard.readText())).toBe(question.trim());
 await page.locator('.history-answer .copy-button').last().click();expect((await page.evaluate(()=>navigator.clipboard.readText())).replace(/\r\n/g,'\n')).toBe(answer);
 await expect(page.locator('#home-messages')).not.toContainText('HERMES');
});

test('themes are legible across skyboxes, scene is not selectable and sound SVG is centered @scene',async({page},testInfo)=>{
 await page.setViewportSize({width:393,height:852});const chat=await chatRoutes(page);await instrumentScene(page);
 chat.jobs.push({id:'palette',question:'Como funciona a flutuação?',answer:'A base magnética mantém o Sato Agent flutuando.',status:'done',created_at:Date.now()/1000});await ready(page);await resumeSeeded(page);
 await expect(page.locator('#home-speech')).toContainText(chat.jobs[0].answer,{timeout:10000});await expect(page.locator('.composer-heading')).toHaveCount(0);
 await expect(page.locator('#home-chat-status')).toHaveCSS('position','absolute');
 const selection=await page.evaluate(()=>['#home','#home-scene canvas','.home-header','#home-speech .speech-text','#last-question-text','#home-input'].map(selector=>getComputedStyle(document.querySelector(selector)).userSelect));expect(selection).toEqual(['none','none','none','text','text','text']);
 await page.locator('#home-settings-toggle').click();await expect(page.locator('#settings-title')).toHaveText('Configurações');
 for(const kind of ['black','lab','forest']){
  await selectScene(page,kind);await openSettings(page);
  for(const theme of ['cyan','mint','red','amber']){
   await page.locator(`[name="home-theme"][value="${theme}"]`).check();
   const ratios=await page.evaluate(()=>{
    const rgb=value=>value.match(/[\d.]+/g).map(Number),luminance=values=>values.slice(0,3).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
    return ['.history-question','#last-question'].map(selector=>{
     const el=document.querySelector(selector),text=el.querySelector('p,.speech-text,#last-question-text'),style=getComputedStyle(el),bg=rgb(style.backgroundColor),ink=luminance(rgb(getComputedStyle(text).color));
     return [0,255].map(scene=>{const back=luminance(bg.map((v,i)=>i<3?v*(bg[3]??1)+scene*(1-(bg[3]??1)):v));return (Math.max(ink,back)+.05)/(Math.min(ink,back)+.05);});
    }).flat();
   });expect(Math.min(...ratios)).toBeGreaterThan(4.5);
  }
  await page.locator('[name="home-theme"][value="cyan"]').check();await closeSettings(page);
  await page.locator('#home-settings-toggle').click();
 }
 await page.locator('[name="home-theme"][value="red"]').check();
 for(const active of [false,true]){
  if(active)await page.locator('#home-sound').click();
  const offset=await page.locator('#home-sound').evaluate(button=>{const b=button.getBoundingClientRect(),svg=[...button.querySelectorAll('svg')].find(svg=>svg.getBoundingClientRect().width),s=svg.getBoundingClientRect();return Math.hypot(b.x+b.width/2-s.x-s.width/2,b.y+b.height/2-s.y-s.height/2);});expect(offset).toBeLessThan(.5);
 }
 await closeSettings(page);await page.locator('#home-history-toggle').click();
 const blur=await page.locator('#home-history').evaluate(el=>getComputedStyle(el).backdropFilter);expect(blur).toBe('blur(1px)');
 const terrain=await page.evaluate(()=>{const mesh=__companionQA.world.getObjectByName('forest-terrain');const positions=mesh.geometry.getAttribute('position');return {soils:!!mesh.geometry.getAttribute('soils'),variation:Math.max(...Array.from({length:positions.count},(_,i)=>positions.getY(i)))-Math.min(...Array.from({length:positions.count},(_,i)=>positions.getY(i))),sky:__companionQA.world.getObjectByName('forest-skybox').visible};});expect(terrain.soils).toBe(true);expect(terrain.variation).toBeGreaterThan(.1);expect(terrain.sky).toBe(true);
 await page.reload();await expect(page.locator('#home')).toHaveAttribute('data-theme','red');
});

test('the top-right toggle flips light and dark, keeps the cream paper and returns to the system',async({page})=>{
 await page.emulateMedia({colorScheme:'dark'});await page.setViewportSize({width:393,height:852});await chatRoutes(page);await ready(page);
 const look=()=>page.evaluate(()=>({meta:document.querySelector('meta[name="color-scheme"]').content,icon:document.querySelector('#home-scheme').dataset.scheme,page:getComputedStyle(document.querySelector('#home')).backgroundColor,composer:getComputedStyle(document.querySelector('.home-composer')).color,bubble:getComputedStyle(document.querySelector('#last-question')).color}));
 expect(await look()).toMatchObject({meta:'light dark',icon:'dark',page:'rgb(21, 32, 66)'});
 const toggle=page.locator('#home-scheme');const box=await toggle.boundingBox();expect(box.x+box.width).toBeGreaterThan(393-40);expect(box.y).toBeLessThan(80);
 await toggle.click();
 await expect.poll(look).toMatchObject({meta:'light',icon:'light',page:'rgb(71, 147, 196)',composer:'rgb(47, 48, 44)',bubble:'rgb(47, 48, 44)'});
 await page.reload();await expect(page.locator('body')).toHaveAttribute('data-ready','true',{timeout:45000});await sayHello(page);
 expect(await look()).toMatchObject({meta:'light',icon:'light'});
 await toggle.click();
 await expect.poll(look).toMatchObject({meta:'light dark',icon:'dark',page:'rgb(21, 32, 66)'});
 expect(await page.evaluate(()=>localStorage.getItem('sato-color-scheme'))).toBeNull();
 await expect(page.locator('[name="home-appearance"]')).toHaveCount(0);
 const thumb=await page.evaluate(()=>getComputedStyle(document.querySelector('#home-settings'),'::-webkit-scrollbar-thumb').backgroundColor);expect(thumb).toBe('rgba(0, 0, 0, 0)');
});

test('loading draws the robot in chalk while its title stays still',async({page})=>{
 await page.setViewportSize({width:393,height:852});await chatRoutes(page);await ready(page,{hello:false});
 // The canvas keeps its own place, so the finished drawing never moves the title.
 const result=await page.evaluate(()=>{const loading=document.getElementById('home-loading');loading.hidden=false;const label=loading.querySelector('.loading-label'),art=loading.querySelector('canvas.opening-art'),box=art.getBoundingClientRect();return {progress:art.dataset.progress,gap:label.getBoundingClientRect().top-box.bottom,width:box.width};});
 expect(result.progress).toBe('100');expect(result.gap).toBeGreaterThanOrEqual(0);expect(result.width).toBeGreaterThan(200);
});

test('the chalk drawing advances stroke by stroke and never jumps after a stall',async({page})=>{
 await page.emulateMedia({reducedMotion:'no-preference'});await chatRoutes(page);
 await page.addInitScript(()=>{window.__progress=[];const tick=()=>{const art=document.querySelector('canvas.opening-art');if(art?.dataset.progress)window.__progress.push(+art.dataset.progress);if(window.__progress.at(-1)!==100)requestAnimationFrame(tick);};requestAnimationFrame(tick);});
 await page.goto('/',{waitUntil:'commit'});await page.waitForFunction(()=>window.__progress.at(-1)>5);
 await page.evaluate(()=>{const until=performance.now()+1500;while(performance.now()<until);});
 await page.waitForFunction(()=>window.__progress.at(-1)===100,null,{timeout:45000});
 const steps=await page.evaluate(()=>window.__progress);
 expect(Math.max(...steps.slice(1).map((value,i)=>value-steps[i]))).toBeLessThanOrEqual(3);
});

test('history collapses long messages by default and keeps completed footers during thinking',async({page},testInfo)=>{
 await page.setViewportSize({width:393,height:852});const chat=await chatRoutes(page);
 const answer='Detalhes importantes desta resposta.\n'.repeat(50),question='Uma pergunta longa para o histórico. '.repeat(20);
 chat.jobs.push({id:'completed',question,answer,status:'done',created_at:Date.now()/1000},{id:'pending',question:'Outra pergunta',status:'running',created_at:Date.now()/1000});
 await ready(page);await page.locator('#home-history-toggle').click();await chooseSession(page);const completed=page.locator('[data-job="completed"]');
 for(const role of ['question','answer']){await expect(completed.locator(`.history-${role} .history-more`)).toHaveText('Ver mais');expect((await completed.locator(`.history-${role} p`).innerText()).length).toBeLessThan(role==='question'?question.length:answer.length);}

 await completed.locator('.history-answer .history-more').click();await expect(completed.locator('.history-answer p')).toHaveText(answer);
 await page.evaluate(()=>{const article=document.querySelector('[data-job="completed"]');window.__retainedFooterNodes=[...article.querySelectorAll('footer,footer *')];window.__completedChanges=[];window.__completedObserver=new MutationObserver(records=>__completedChanges.push(...records.map(record=>record.type)));__completedObserver.observe(article,{childList:true,subtree:true});const now=Date.now;Date.now=()=>now()+10000;});
 await page.waitForTimeout(2200);
 expect(await page.evaluate(()=>__retainedFooterNodes.every(node=>node.isConnected)&&__completedChanges.length===0)).toBe(true);await expect(completed.locator('.history-answer p')).toHaveText(answer);
 chat.jobs[1].status='done';chat.jobs[1].answer='A segunda resposta chegou.';await expect(page.locator('[data-job="pending"] .history-answer p')).toHaveText(chat.jobs[1].answer,{timeout:10000});
 expect(await page.evaluate(()=>__retainedFooterNodes.every(node=>node.isConnected)&&__completedChanges.length===0)).toBe(true);
 await page.locator('#history-sessions').click();await chooseSession(page);await expect(completed.locator('.history-answer p')).toHaveText(answer);
 await completed.locator('.history-answer .history-more').click();await expect(completed.locator('.history-answer .history-more')).toHaveText('Ver mais');
 await page.reload();await expect(page.locator('body')).toHaveAttribute('data-ready','true');await sayHello(page);await page.locator('#home-history-toggle').click();await chooseSession(page);await expect(completed.locator('.history-answer .history-more')).toHaveText('Ver mais');
});

test('full viewport backgrounds keep one canvas and resize only inside a rendered frame @scene',async({page},testInfo)=>{
 await page.setViewportSize({width:393,height:852});const chat=await chatRoutes(page);await instrumentScene(page);await ready(page);
 await page.evaluate(()=>{window.__canvas=document.querySelector('#home-scene canvas');window.__drawingEvents=[];const renderer=__companionQA.renderer;for(const name of ['setSize','render']){const original=renderer[name].bind(renderer);renderer[name]=(...args)=>{__drawingEvents.push(name);return original(...args);};}});
 await page.locator('#home-input').fill('Uma pergunta para variar a altura do chat.');await page.locator('#home-send').click();await page.waitForTimeout(350);
 expect(await page.evaluate(()=>__drawingEvents.filter(event=>event==='setSize').length)).toBe(0);
 await page.setViewportSize({width:393,height:640});await page.waitForTimeout(300);
 const events=await page.evaluate(()=>__drawingEvents);expect(events.filter(event=>event==='setSize').length).toBe(1);expect(events[events.indexOf('setSize')+1]).toBe('render');
 for(const kind of ['lab','forest']){
  await page.locator('#home-settings-toggle').click();await selectScene(page,kind);await page.waitForTimeout(700);await closeSettings(page);
  const background=await page.evaluate(()=>{const {renderer,world,camera}=__companionQA;renderer.render(world,camera);const gl=renderer.getContext(),pixel=new Uint8Array(4);gl.readPixels(2,2,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);return {same:__canvas===renderer.domElement,height:renderer.domElement.getBoundingClientRect().height,pixel:[...pixel]};});expect(background.same).toBe(true);expect(background.height).toBe(640);// Painted edge to edge (opaque), whatever the time of day.
  expect(background.pixel[3]).toBe(255);

 }
 // A reload opens on the default wallpaper again, without loading any 3D set.
 let environments=0;page.on('request',request=>{if(request.url().includes('/js/home-environments.js'))environments++;});await page.reload();await expect(page.locator('body')).toHaveAttribute('data-ready','true');await sayHello(page);await expect(page.locator('#home')).toHaveAttribute('data-scenario','black');expect(environments).toBe(0);
});

test('robot touch never stretches the sphere or arms @scene',async({browser},testInfo)=>{
 const context=await browser.newContext({viewport:{width:393,height:852},reducedMotion:'no-preference'}),page=await context.newPage();
 try{
  await chatRoutes(page);await instrumentScene(page);await ready(page);
  await page.locator('#robot-touch').click();await page.waitForTimeout(400);await page.locator('#robot-touch').click();await page.waitForTimeout(650);
  const scales=await page.evaluate(()=>{const {rig}=__companionQA;return {root:rig.root.scale.toArray(),arms:rig.arms.map(arm=>{const mesh=arm.upper.getObjectByName('smooth-arm'),e=mesh.matrixWorld.elements;return [Math.hypot(e[0],e[1],e[2]),Math.hypot(e[4],e[5],e[6]),Math.hypot(e[8],e[9],e[10])];})};});expect(scales.root).toEqual([1,1,1]);for(const scale of scales.arms){expect(scale[0]).toBeCloseTo(1);expect(scale[1]).toBeCloseTo(1);expect(scale[2]).toBeCloseTo(1);}

  await page.locator('#robot-touch').click();await page.waitForTimeout(2100);
 }finally{await context.close();}
});

test('a rift opens behind the robot, shows the next scenario and carries it across @scene',{tag:'@smoke'},async({browser})=>{
 const context=await browser.newContext({viewport:{width:393,height:852},reducedMotion:'no-preference'}),page=await context.newPage();
 try{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));await chatRoutes(page);await instrumentScene(page);await ready(page);
  await page.evaluate(()=>{window.__portal=[];const scene=document.querySelector('#home-scene');new MutationObserver(()=>{const stage=scene.dataset.portal,{rig,world}=__companionQA;if(stage&&__portal.at(-1)?.stage!==stage)__portal.push({stage,scenario:scene.dataset.scenario,z:rig.root.position.z,rift:world.getObjectByName('scenario-portal').position.z,lab:world.getObjectByName('companion-lab')?.position.z,dialog:document.getElementById('home-settings').open});}).observe(scene,{attributes:true,attributeFilter:['data-portal']});});
  await page.locator('#home-settings-toggle').click();await page.locator('[name="home-scenario"][value="lab"]').check();
  await expect(page.locator('#home-scene')).toHaveAttribute('data-portal','arrive',{timeout:30000});await expect(page.locator('#home-scene')).toHaveAttribute('data-scenario','lab');
  const stages=await page.evaluate(()=>__portal);expect(stages.map(s=>s.stage)).toEqual(['open','enter','dive','arrive']);
  // The rift sits behind the robot with the lab parked beyond it; the scenario only changes on arrival.
  expect(stages[0].scenario).toBe('black');expect(stages[0].rift).toBeLessThan(-1);expect(stages[0].lab).toBeLessThan(stages[0].rift);expect(stages[2].scenario).toBe('black');expect(stages[2].z).toBeLessThan(stages[0].rift);
  await expect(page.getByRole('dialog')).toBeHidden();
  const settled=await page.evaluate(()=>{const {rig,world,renderer}=__companionQA;return {robot:rig.root.position.toArray(),visible:rig.root.visible,lab:world.getObjectByName('companion-lab').position.toArray(),rift:world.getObjectByName('scenario-portal').visible,autoClear:renderer.autoClear,portal:document.getElementById('home').dataset.portal};});
  expect(settled.robot[0]).toBe(0);expect(settled.robot[2]).toBe(0);expect(settled.visible).toBe(true);expect(settled.lab).toEqual([0,0,0]);expect(settled.rift).toBe(false);expect(settled.portal).toBeUndefined();
  await page.waitForTimeout(200);expect(await page.evaluate(()=>__companionQA.renderer.autoClear)).toBe(true);expect(errors).toEqual([]);
 }finally{await context.close();}
});

test('each new rift opens closed, never at the size the last crossing left it @scene',async({browser})=>{
 const context=await browser.newContext({viewport:{width:393,height:852},reducedMotion:'no-preference'}),page=await context.newPage();
 try{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));await chatRoutes(page);await instrumentScene(page);await ready(page);
  // The observer runs right after the frame that opened the rift, so the size
  // it reads is the one that frame drew. A rift left wide would show the whole
  // next scenario for that frame, before the crossing starts.
  // The robot's power before each rift: when it starts gathering, the chat
  // bubbles are already folded away, and it always gathers and strikes for
  // a while (GATHER + WIND + THRUST = 1.99 s), even with the forest loaded.
  await page.evaluate(()=>{window.__opened=[];window.__gathered=[];const scene=document.querySelector('#home-scene'),home=document.getElementById('home');new MutationObserver(()=>{
   if(scene.dataset.power==='gather'&&(!__gathered.length||__gathered.at(-1).open!==undefined))__gathered.push({at:__companionQA.time,folded:home.dataset.previewCollapsed==='true'||['home-speech','last-question'].every(id=>document.getElementById(id).hidden)});
   if(scene.dataset.portal==='open'&&__gathered.at(-1)&&__gathered.at(-1).open===undefined)__gathered.at(-1).open=__companionQA.time;
   if(scene.dataset.portal==='open')__opened.push(__companionQA.world.getObjectByName('portal-mask').material.uniforms.uOpen.value);
  }).observe(scene,{attributes:true,attributeFilter:['data-portal','data-power']});});
  await selectScene(page,'lab');await expect(page.locator('#home-scene')).toHaveAttribute('data-portal','arrive',{timeout:30000});
  await selectScene(page,'forest');await expect(page.locator('#home-scene')).toHaveAttribute('data-portal','arrive',{timeout:30000});
  const opened=await page.evaluate(()=>__opened);expect(opened.length).toBe(2);
  for(const open of opened)expect(open).toBeLessThan(.05);
  const gathered=await page.evaluate(()=>__gathered);expect(gathered.length).toBe(2);
  for(const g of gathered){expect(g.folded).toBe(true);expect(g.open-g.at).toBeGreaterThan(1.95);}
  expect(errors).toEqual([]);
 }finally{await context.close();}
});

for(const [width,height] of [[393,852],[1440,1100]])test(`the next scenario only shows inside the rift until it fills the screen ${width} @scene`,async({browser})=>{
 const context=await browser.newContext({viewport:{width,height},reducedMotion:'no-preference'}),page=await context.newPage();
 try{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));await chatRoutes(page);await instrumentScene(page);await ready(page);
  // Sample the crossing every animation frame: scene time since the rift
  // opened, how far the sweep has cut the world being left, and the rift size.
  await page.evaluate(()=>{window.__crossing=[];const tick=()=>{const qa=window.__companionQA,tr=qa.transition;if(tr)__crossing.push({age:qa.time-tr.at,cut:tr.cut||0,coverAt:tr.coverAt,open:qa.world.getObjectByName('portal-mask').material.uniforms.uOpen.value});if(!window.__crossingDone)requestAnimationFrame(tick);};requestAnimationFrame(tick);});
  await page.locator('#home-settings-toggle').click();await page.locator('[name="home-scenario"][value="lab"]').check();
  await expect(page.locator('#home-scene')).toHaveAttribute('data-portal','arrive',{timeout:30000});
  const frames=await page.evaluate(()=>{window.__crossingDone=true;return __crossing;});
  expect(frames.length).toBeGreaterThan(10);
  // Nothing of the world being left is cut while the rift is still a hole in it.
  const first=frames.find(f=>f.cut>0);expect(first).toBeTruthy();
  expect(first.age).toBeGreaterThan(1.45);expect(first.open).toBeGreaterThan(3);
  for(const f of frames)if(f.coverAt===null||f.age<f.coverAt)expect(f.cut,`age ${f.age.toFixed(2)}`).toBe(0);
  // The sweep still completes as the crossing ends.
  expect(Math.max(...frames.map(f=>f.cut))).toBeGreaterThan(.8);
  await expect(page.locator('#home-scene')).toHaveAttribute('data-scenario','lab');expect(errors).toEqual([]);
 }finally{await context.close();}
});

test('the ground gives way inside the rift all at once when it swallows the view, never as a strip @scene',async({browser})=>{
 const context=await browser.newContext({viewport:{width:960,height:600},reducedMotion:'no-preference'}),page=await context.newPage();
 try{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));await chatRoutes(page);await instrumentScene(page);await ready(page);
  await selectScene(page,'lab');await expect(page.locator('#home-scene')).toHaveAttribute('data-portal','arrive',{timeout:30000});
  // Every frame of the lab → forest crossing: whether a ground point just in
  // front of the rift, one far off to its side, and one high above it are
  // inside the clipped cone.
  await page.evaluate(()=>{window.__ground=[];const tick=()=>{
   const qa=window.__companionQA,tr=qa.transition;
   if(tr){
    const rift=qa.world.getObjectByName('scenario-portal').position,side=[tr.back.z,-tr.back.x],point=(along,across,up=-.05)=>tr.back.clone().set(rift.x-tr.back.x*along+side[0]*across,tr.floorFrom+up,rift.z-tr.back.z*along+side[1]*across);
    const inside=p=>!!tr.shape&&tr.reveal>0&&tr.shape.every(plane=>plane.distanceToPoint(p)<0);
    __ground.push({age:qa.time-tr.at,reveal:tr.reveal||0,near:inside(point(.6,0)),far:inside(point(.6,25)),high:inside(point(.6,0,40))});
   }
   if(!window.__groundDone)requestAnimationFrame(tick);};requestAnimationFrame(tick);});
  await selectScene(page,'forest');
  const frames=await page.evaluate(()=>{window.__groundDone=true;return __ground;});
  expect(frames.length).toBeGreaterThan(10);
  // Nothing gives way before the rift dives over the view (DIVE = 1.25 s).
  for(const f of frames)if(f.age<1.2)expect(f.reveal,`age ${f.age.toFixed(2)}`).toBe(0);
  // From the dive on, the ground right in front of the rift is the next
  // scenario, bounded by the rift's outline (not far to the side, not above).
  const early=frames.find(f=>f.near);expect(early).toBeTruthy();expect(early.age).toBeLessThan(1.6);
  for(const f of frames)if(f.reveal&&f.age<1.4){expect(f.far,`age ${f.age.toFixed(2)}`).toBe(false);expect(f.high,`age ${f.age.toFixed(2)}`).toBe(false);}
  await expect(page.locator('#home-scene')).toHaveAttribute('data-scenario','forest',{timeout:30000});
  expect(errors).toEqual([]);
 }finally{await context.close();}
});

test('arms reshape between ball and paddle, point and spin on request @scene',async({browser})=>{
 const context=await browser.newContext({viewport:{width:393,height:852},reducedMotion:'no-preference'}),page=await context.newPage();
 try{
  await chatRoutes(page);await instrumentScene(page);await ready(page);
  // The page is ready while the robot still arrives; until it stands up the
  // entrance poses the arms itself, so wait for it.
  await expect(page.locator('#home-scene')).toHaveAttribute('data-arrival','settled',{timeout:30000});
  const read=()=>page.evaluate(()=>__companionQA.rig.arms.map(arm=>({ball:arm.mesh.morphTargetInfluences[0],reach:Math.abs(arm.lower.position.x),axis:arm.axis.toArray(),dir:arm.dir.toArray(),spin:arm.spinAngle})));
  await page.evaluate(()=>__companionQA.rig.gesture('moons',8));await page.waitForTimeout(1200);
  for(const arm of await read())expect(arm.ball).toBeGreaterThan(.95);
  await page.evaluate(()=>{const {rig}=__companionQA;rig.setArms('left',{spot:[-.4,.6,.7],shape:1,aim:'out',reach:1.4},8);rig.setArms('right',{shape:.5,spin:6});});await page.waitForTimeout(1300);
  const [left,right]=await read();expect(left.ball).toBeLessThan(.05);expect(left.reach).toBeCloseTo(.76*1.4,1);
  // Pointing out: the long axis follows the orbit direction, which reached the requested spot.
  expect(left.axis[0]*left.dir[0]+left.axis[1]*left.dir[1]+left.axis[2]*left.dir[2]).toBeGreaterThan(.9);expect(left.dir[1]).toBeGreaterThan(.4);expect(left.dir[2]).toBeGreaterThan(.5);
  expect(right.ball).toBeGreaterThan(.4);expect(right.ball).toBeLessThan(.6);expect(Math.abs(right.spin)).toBeGreaterThan(3);
 }finally{await context.close();}
});

test('ambient audio follows the scenario, mutes and resumes without duplicate loops @scene',async({page})=>{
 await chatRoutes(page);await page.route('**/js/home-audio.js',async route=>{const response=await route.fetch();await route.fulfill({response,body:(await response.text()).replace('return {startTyping,stopTyping,','window.__homeAudioQA={loops,buses:()=>buses,buffers,context:()=>context,place:()=>place};return {startTyping,stopTyping,')});});await ready(page);await page.locator('#home-settings-toggle').click();
 await selectScene(page,'lab');await page.waitForFunction(()=>__homeAudioQA.loops.has('hum'));
 expect(await page.evaluate(()=>{const {loops,context}=__homeAudioQA,voice=loops.get('hum');return {size:loops.size,loop:voice.source.loop,state:context().state,buffer:!!voice.source.buffer};})).toEqual({size:1,loop:true,state:'running',buffer:true});
 // The forest brings its own mixer: wind, crickets (the page is dark, so it is
 // night there) and creek from the clearing.
 await selectScene(page,'forest');await page.waitForFunction(()=>['leaves','night','creek'].every(name=>__homeAudioQA.place()?.loops.get(name)?.source.buffer));expect(await page.evaluate(()=>__homeAudioQA.loops.size)).toBe(0);
 await openSettings(page);await expect(page.locator('#home-sound')).toHaveAttribute('aria-pressed','true');await page.locator('#home-sound').click();await expect(page.locator('#home-sound')).toHaveAttribute('aria-pressed','false');expect(await page.evaluate(()=>__homeAudioQA.place())).toBe(null);
 await page.locator('#home-sound').click();await page.waitForFunction(()=>__homeAudioQA.place()?.loops.has('creek'));
 // The house by the sea has the same mixer: the open sea instead of the creek.
 await selectScene(page,'room');await page.waitForFunction(()=>{const loops=__homeAudioQA.place()?.loops;return loops?.get('sea')?.source.buffer&&!loops.has('creek');});await openSettings(page);
 // Effects and ambience have their own volume; one leaves the other alone.
 const gains=()=>page.evaluate(()=>{const buses=__homeAudioQA.buses();return Object.fromEntries(Object.keys(buses).map(kind=>[kind,buses[kind].gain.value]));});
 await page.locator('#home-ambience').click();await expect(page.locator('#home-ambience')).toHaveAttribute('aria-pressed','false');await expect.poll(async()=>(await gains()).ambient).toBeLessThan(.01);expect((await gains()).effects).toBeGreaterThan(.9);
 await page.locator('#home-ambience').click();await expect.poll(async()=>(await gains()).ambient).toBeGreaterThan(.9);
 await page.locator('#home-effects-level').fill('0');await expect(page.locator('#home-effects')).toHaveAttribute('aria-pressed','false');await expect.poll(async()=>(await gains()).effects).toBeLessThan(.01);
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('sato-sound-levels')).effects.v)).toBe(0);
 await page.locator('[name="home-scenario"][value="black"]').check();await expect(page.locator('#home-scene')).toHaveAttribute('data-scenario','black');await page.waitForFunction(()=>!__homeAudioQA.place()&&!__homeAudioQA.loops.size&&![...__homeAudioQA.buffers.keys()].some(key=>key.startsWith('scenic-')));
});

for(const viewport of [{width:1440,height:1000},{width:393,height:852}])test(`input clears with its balloon before a delayed acknowledgement ${viewport.width}`,async({page})=>{
 await page.setViewportSize(viewport);const chat=await chatRoutes(page);let release,body;
 await page.route('**/api/lab/hermes-chat/jobs',async route=>{body=route.request().postDataJSON();await new Promise(resolve=>release=resolve);const job={id:body.request_id,conversation_id:body.conversation_id,question:body.question,status:'queued',created_at:Date.now()/1000};chat.jobs.push(job);await route.fulfill({status:202,json:{id:job.id,status:job.status,job}});});
 await ready(page);await page.locator('#home-input').fill('Mensagem com confirmação demorada');await page.locator('#home-input').press('Enter');
 await expect(page.locator('#last-question')).toContainText('Mensagem com confirmação demorada');await expect(page.locator('#home-input')).toHaveValue('');await expect(page.locator('#home-input')).toBeDisabled();
 release();await expect(page.locator('#home-input')).toBeEnabled();await expect(page.locator('.history-turn')).toHaveCount(2);expect(body.request_id).toMatch(/^[a-f0-9]{32}$/);
});

test('failed sends restore the draft and reuse the message ID on retry',async({page})=>{
 const chat=await chatRoutes(page);let requestId,attempts=0;
 await page.route('**/api/lab/hermes-chat/jobs/*',route=>route.fulfill({status:404,json:{error:'Mensagem não encontrada'}}));
 await page.route('**/api/lab/hermes-chat/jobs',route=>{const body=route.request().postDataJSON();attempts++;if(attempts===1){requestId=body.request_id;return route.fulfill({status:503,json:{error:'Falha temporária'}});}expect(body.request_id).toBe(requestId);const job={id:body.request_id,conversation_id:body.conversation_id,question:body.question,status:'queued',created_at:Date.now()/1000};chat.jobs.push(job);return route.fulfill({status:202,json:{id:job.id,status:job.status,job}});});
 await ready(page);await page.locator('#home-input').fill('Texto que não pode se perder');await page.locator('#home-send').click();await expect(page.locator('#home-chat-status')).toContainText('Falha temporária');await expect(page.locator('#home-input')).toHaveValue('Texto que não pode se perder');await expect(page.locator('#last-question')).not.toContainText('Texto');
 await page.locator('#home-send').click();await expect(page.locator('#home-input')).toHaveValue('');await expect(page.locator('#home-input')).toBeEnabled();expect(chat.jobs).toHaveLength(1);
});

test('sessions start empty, resume independently and keep their title after a reload',async({page},testInfo)=>{
 const chat=await chatRoutes(page);await ready(page);await expect(page.locator('#last-question')).toContainText('oi');await expect(page.locator('#home-speech')).toContainText(HELLO);
 await page.locator('#home-input').fill('Planejamento da floresta');await page.locator('#home-send').click();await expect(page.locator('#home-input')).toBeEnabled();const first=chat.jobs[0].conversation_id;
 await page.locator('#home-history-toggle').click();await expect(page.locator('#history-thread')).toHaveJSProperty('hidden',false);await expect(page.locator('#home-messages')).toBeVisible();await expect(page.locator('#home-sessions')).toBeHidden();await expect(page.locator('#history-new')).toBeHidden();await expect(page.locator('#history-sessions')).toHaveText('Lista de sessões');await page.locator('#history-close').click();await expect(page.locator('#home-history')).toBeHidden();await page.locator('#home-history-toggle').click();await expect(page.locator('#history-title')).toHaveText('Planejamento da floresta');await page.locator('#history-sessions').click();await expect(page.locator('#home-sessions')).toBeVisible();await expect(page.locator('#history-sessions')).toBeHidden();await page.locator('#history-new').click();await expect(page.locator('#home-speech')).toBeHidden();await expect(page.locator('#last-question')).toBeHidden();
 await page.locator('#home-input').fill('Equipamentos do laboratório');await page.locator('#home-send').click();await expect(page.locator('#home-input')).toBeEnabled();const second=chat.jobs[1].conversation_id;expect(first).not.toBe(second);
 chat.jobs[0].status='done';chat.jobs[0].answer='Resposta sobre a floresta.';await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await expect(page.locator('#last-question')).toContainText('Equipamentos');await expect(page.locator('#home-speech')).not.toContainText('Resposta sobre a floresta');
 await page.reload();await expect(page.locator('body')).toHaveAttribute('data-ready','true');await sayHello(page);await expect(page.locator('#home-speech')).toContainText(HELLO);await expect(page.locator('#last-question')).not.toContainText('Equipamentos');await page.locator('#home-history-toggle').click();await expect(page.locator('.session-card')).toHaveCount(2);
 await page.locator(`[data-conversation="${first}"]`).click();await expect(page.locator('#history-title')).toHaveText('Planejamento da floresta');await expect(page.locator('#home-messages')).toContainText('Resposta sobre a floresta');await expect(page.locator('#home-messages')).not.toContainText('Equipamentos');
 await page.locator('#home-input').fill('Continue o plano');await page.locator('#home-send').click();await expect(page.locator('#home-input')).toBeEnabled();expect(chat.jobs[2].conversation_id).toBe(first);await expect(page.locator('#history-title')).toHaveText('Planejamento da floresta');
 await page.setViewportSize({width:393,height:852});
});

test('copy and clock stay together at the right edge with and without Ver mais',async({page})=>{
 const chat=await chatRoutes(page);chat.jobs.push({id:'footer',question:'Pergunta com muitos detalhes. '.repeat(20),answer:'Resposta longa. '.repeat(60),status:'done',created_at:Date.now()/1000});await ready(page);await resumeSeeded(page);
 for(const selector of ['#home-speech .bubble-actions','#last-question .bubble-actions']){
  const alignment=await page.locator(selector).evaluate(footer=>{const more=footer.querySelector('button'),copy=footer.querySelector('.copy-button'),time=footer.querySelector('time'),bounds=footer.getBoundingClientRect(),m=more.getBoundingClientRect(),c=copy.getBoundingClientRect(),t=time.getBoundingClientRect();return {left:m.left-bounds.left,gap:t.left-c.right,right:bounds.right-t.right};});expect(alignment.left).toBeLessThan(1);expect(alignment.gap).toBeLessThanOrEqual(6);expect(alignment.right).toBeLessThan(1);
 }
 await page.locator('#home-history-toggle').click();await chooseSession(page);
 for(const role of ['question','answer']){
  const footer=page.locator(`.history-${role} footer`),position=()=>footer.evaluate(el=>{const copy=el.querySelector('.copy-button').getBoundingClientRect(),time=el.querySelector('time').getBoundingClientRect();return time.left-copy.right;});expect(await position()).toBeLessThanOrEqual(6);
  await page.locator(`.history-${role} .history-more`).click();expect(await position()).toBeLessThanOrEqual(6);
 }
});

test('official typewriter renders literal text once and stops keyboard sound on completion or mute',async({browser})=>{
 const context=await browser.newContext({reducedMotion:'no-preference'}),page=await context.newPage();
 try{
  const chat=await chatRoutes(page);await page.route('**/js/home-audio.js',async route=>{const response=await route.fetch();await route.fulfill({response,body:(await response.text()).replace('return {startTyping,stopTyping,','window.__typingAudio=()=>typingVoice;return {startTyping,stopTyping,')});});
  await ready(page);await page.locator('#home-input').fill('Responda com texto literal');await page.locator('#home-send').click();await expect(page.locator('#home-input')).toBeEnabled();chat.jobs[0].status='done';chat.jobs[0].answer='<img src=x onerror=alert(1)> Texto ^99999 `código` & emoji 👩🏽‍💻. '.repeat(10);await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  // Markdown code delimiters are formatting, while HTML and pause-like text stay literal.
  const renderedAnswer='<img src=x onerror=alert(1)> Texto ^99999 código & emoji 👩🏽‍💻. '.repeat(10);
  const text=page.locator('#home-speech .speech-text');await expect(text).toHaveAttribute('data-typing','true',{timeout:10000});await page.waitForFunction(()=>!!__typingAudio());const partial=await text.textContent();expect(partial.length).toBeLessThan(421);expect(renderedAnswer.startsWith(partial)).toBe(true);await expect(text.locator('img')).toHaveCount(0);
  await page.locator('#home-settings-toggle').click();await page.locator('#home-sound').click();expect(await page.evaluate(()=>__typingAudio())).toBeFalsy();await closeSettings(page);await expect(text).not.toHaveAttribute('data-typing','true',{timeout:15000});const excerpt=await text.textContent();expect(excerpt.endsWith('…')).toBe(true);expect(renderedAnswer.startsWith(excerpt.slice(0,-1))).toBe(true);expect(excerpt.length).toBeLessThan(421);expect(await text.evaluate(el=>el.scrollHeight<=el.clientHeight+2)).toBe(true);expect(await page.evaluate(()=>__typingAudio())).toBeFalsy();
  await page.waitForTimeout(2200);await expect(text).not.toHaveAttribute('data-typing','true');await expect(text.locator('img')).toHaveCount(0);
 }finally{await context.close();}
});

test('a lost acknowledgement reconciles the saved message without restoring or duplicating the draft',async({page})=>{
 const chat=await chatRoutes(page);let saved;
 await page.route('**/api/lab/hermes-chat/jobs',route=>{const body=route.request().postDataJSON();saved={id:body.request_id,conversation_id:body.conversation_id,question:body.question,status:'queued',created_at:Date.now()/1000};chat.jobs.push(saved);return route.abort('failed');});
 await page.route('**/api/lab/hermes-chat/jobs/*',route=>route.fulfill({json:saved}));
 await ready(page);await page.locator('#home-input').fill('Confirmação perdida');await page.locator('#home-send').click();await expect(page.locator('#home-input')).toBeEnabled();await expect(page.locator('#home-input')).toHaveValue('');await expect(page.locator('#last-question')).toContainText('Confirmação perdida');await expect(page.locator('.history-turn')).toHaveCount(2);expect(chat.jobs).toHaveLength(1);
});

test('a history request started before submission cannot remove the newly registered balloon',async({page})=>{
 const chat=await chatRoutes(page);await ready(page);await page.locator('#home-input').fill('Mensagem anterior');await page.locator('#home-send').click();await expect(page.locator('#home-input')).toBeEnabled();let release;
 await page.route('**/api/lab/hermes-chat/history?**',async route=>{const snapshot=JSON.parse(JSON.stringify(chat.jobs));await new Promise(resolve=>release=resolve);await route.fulfill({json:{jobs:snapshot}});});
 await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await expect.poll(()=>!!release).toBe(true);
 await page.locator('#home-input').fill('Nova mensagem durante o refresh');await page.locator('#home-send').click();await expect(page.locator('#home-input')).toBeEnabled();release();await expect(page.locator('#last-question')).toContainText('Nova mensagem durante o refresh');await expect(page.locator('#home-input')).toHaveValue('');await expect(page.locator('.history-turn')).toHaveCount(3);
});

function seedLongConversation(chat,count=8){
 const answer='Resposta longa para ocupar a prévia inteira do balão e conferir que nada aparece cortado. '.repeat(4),now=Date.now()/1000;
 for(let i=0;i<count;i++)chat.jobs.push({id:`turn-${i}`,question:`Pergunta ${i+1} sobre o laboratório com texto suficiente para ocupar espaço?`,status:'done',answer:`Resposta ${i+1}. ${answer}`,created_at:now-900+i*60,updated_at:now-890+i*60});
}
function overlaps(a,b){return !!a&&!!b&&Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;}

test('opening a conversation lands on the latest turn and pops its bubbles in one by one',async({browser})=>{
 const context=await browser.newContext({viewport:{width:393,height:852},reducedMotion:'no-preference'}),page=await context.newPage();
 try{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));const chat=await chatRoutes(page);seedLongConversation(chat);await ready(page);
  // Every frame while the thread opens: is the log painted, where is it scrolled, is anything animating.
  await page.evaluate(()=>{window.__thread=[];const tick=()=>{const log=document.getElementById('home-messages');if(log.checkVisibility({checkVisibilityCSS:true,checkOpacity:true})&&log.clientHeight>40)__thread.push({end:log.scrollHeight-log.scrollTop-log.clientHeight,turns:log.querySelectorAll('.history-turn').length,shown:[...log.querySelectorAll('.history-question,.history-answer')].filter(el=>el.offsetTop+el.offsetHeight>log.scrollTop&&el.offsetTop<log.scrollTop+log.clientHeight&&+getComputedStyle(el).opacity>.5).length});if(!window.__threadDone)requestAnimationFrame(tick);};requestAnimationFrame(tick);});
  await page.locator('#home-history-toggle').click();await page.locator('.session-card').first().click();
  await expect(page.locator('#home-messages')).not.toHaveAttribute('data-juice-hold',/.*/);await page.waitForTimeout(2600);
  const frames=await page.evaluate(()=>{window.__threadDone=true;return __thread.filter(f=>f.turns>0);});
  expect(frames.length).toBeGreaterThan(0);
  // From its first painted frame the thread shows the end of the conversation, never its top.
  expect(Math.max(...frames.map(f=>f.end))).toBeLessThan(40);
  // And the bubbles on screen arrive one at a time, never several on one frame.
  for(let i=1;i<frames.length;i++)expect(frames[i].shown-frames[i-1].shown).toBeLessThanOrEqual(1);
  expect(frames[0].shown).toBeLessThanOrEqual(1);expect(frames.at(-1).shown).toBeGreaterThan(2);
  await expect(page.locator('#home-messages .history-turn').last()).toBeInViewport();expect(errors).toEqual([]);
 }finally{await context.close();}
});

test('leaving the history pops the latest bubbles and the logo in after the overlay',async({browser})=>{
 for(const [width,height] of [[393,852],[1440,900],[852,393]]){
  const context=await browser.newContext({viewport:{width,height},reducedMotion:'no-preference'}),page=await context.newPage();
  try{
   const errors=[];page.on('pageerror',e=>errors.push(e.message));const chat=await chatRoutes(page);seedLongConversation(chat,1);await ready(page);
   await page.locator('#home-history-toggle').click();await chooseSession(page);await expect(page.locator('#home-messages')).not.toHaveAttribute('data-juice-hold',/.*/);
   await page.evaluate(()=>{window.__leave=[];const ids=['home-speech','last-question','home-history'],seenWidth=()=>document.querySelector('#home-speech .balloon-shape>path').getBoundingClientRect().width;const tick=()=>{const frame={};const brand=document.querySelector('.home-header .brand');frame.logo=brand.checkVisibility({checkVisibilityCSS:true,visibilityProperty:true})&&+getComputedStyle(document.querySelector('.home-header')).opacity>.05;for(const id of ids){const el=document.getElementById(id),seen=!!el&&el.checkVisibility({checkVisibilityCSS:true,visibilityProperty:true})&&+getComputedStyle(el).opacity>.05;frame[id]=seen;if(id==='home-speech'||id==='last-question')frame[id+'Animating']=!!el&&el.getAnimations().length>0;}frame.balloon=seenWidth();__leave.push(frame);if(!window.__leaveDone)requestAnimationFrame(tick);};requestAnimationFrame(tick);});
   await page.locator('#history-close').click();await expect(page.locator('#home-speech')).toBeVisible();await page.waitForTimeout(900);
   const frames=await page.evaluate(()=>{window.__leaveDone=true;return __leave;});
   // While the overlay is still on screen, none of the bubbles shows beneath it.
   for(const f of frames)if(f['home-history'])expect(f['home-speech']||f['last-question']||f.logo,`${width}`).toBe(false);
   expect(frames.at(-1).logo,`${width}`).toBe(true);
   // Once it is gone they animate in rather than appearing at once.
   const seen=frames.filter(f=>f['home-speech']).map(f=>f.balloon);expect(seen[0],`${width}`).toBeLessThan(seen.at(-1)*.6);expect(frames.some(f=>f['last-questionAnimating'])||!frames.at(-1)['last-question'],`${width}`).toBe(true);
   const boxes=await page.evaluate(()=>Object.fromEntries(['home-speech','last-question'].map(id=>{const el=document.getElementById(id);const shown=el.checkVisibility({checkVisibilityCSS:true,visibilityProperty:true})&&+getComputedStyle(el).opacity>.05;const r=el.getBoundingClientRect();return [id,shown?{left:r.left,top:r.top,right:r.right,bottom:r.bottom}:null];})));
   const header=await page.locator('.home-header').boundingBox(),speech=boxes['home-speech'];expect(speech.top,`${width}`).toBeGreaterThanOrEqual(header.y+header.height);
   expect(errors).toEqual([]);
  }finally{await context.close();}
 }
});

test('latest messages fold above the robot, reopen and fold again without losing the conversation',async({browser},testInfo)=>{
 const context=await browser.newContext({viewport:{width:393,height:852},reducedMotion:'no-preference'}),page=await context.newPage();
 try{
  const chat=await chatRoutes(page);chat.jobs.push({id:'peek',question:'Última pergunta',answer:'Última resposta salva.',status:'done',created_at:Date.now()/1000});
  await ready(page);await resumeSeeded(page);await page.mouse.move(0,0);
  await expect(page.locator('#home-speech')).toContainText('Última resposta salva.');await expect(page.locator('#conversation-title')).toHaveCount(0);
  // Nothing folds by time; a tap on the empty scene does.
  await page.waitForTimeout(6000);await expect(page.locator('#home')).toHaveAttribute('data-preview-collapsed','false');
  await page.mouse.click(40,560);await expect(page.locator('#home')).toHaveAttribute('data-preview-collapsed','true');await expect(page.locator('#chat-peek')).toHaveCSS('opacity','1');
  const head=await page.locator('#robot-touch').boundingBox(),peek=await page.locator('#chat-peek').boundingBox();expect(peek.y+peek.height/2).toBeLessThan(head.y);await expect(page.locator('#home-speech')).toHaveCSS('opacity','0');

  // This control follows the floating head. Click its visible center instead
  // of waiting for an intentionally moving target to become stationary.
  const peekNow=await page.locator('#chat-peek').boundingBox();await page.mouse.click(peekNow.x+peekNow.width/2,peekNow.y+peekNow.height/2);await page.mouse.move(0,0);await expect(page.locator('#home-speech')).toHaveCSS('opacity','1');await expect(page.locator('#last-question')).toContainText('Última pergunta');
  await page.mouse.click(40,560);await expect(page.locator('#home')).toHaveAttribute('data-preview-collapsed','true');
  await page.locator('#home-history-toggle').click();await chooseSession(page);await expect(page.locator('#home-messages')).toContainText('Última resposta salva.');await page.locator('#history-sessions').click();await page.locator('#history-new').click();await expect(page.locator('#chat-peek')).toBeHidden();
 }finally{await context.close();}
});

for(const viewport of [{width:393,height:852},{width:1440,height:1000}])test(`camera stays fixed across messages, preview and history ${viewport.width} @scene`,async({page})=>{
 await page.setViewportSize(viewport);await chatRoutes(page);await instrumentScene(page);await ready(page);
 const camera=()=>page.evaluate(()=>({projection:__companionQA.camera.projectionMatrix.toArray(),position:__companionQA.camera.position.toArray(),canvas:[__companionQA.renderer.domElement.clientWidth,__companionQA.renderer.domElement.clientHeight]}));
 for(const kind of ['black','lab','forest']){
  await page.locator('#home-settings-toggle').click();await selectScene(page,kind);await closeSettings(page);const before=await camera();
  await page.locator('#home-input').fill(('Pergunta longa sobre a cena. ').repeat(15));await page.locator('#home-send').click();await expect(page.locator('#last-question')).toBeVisible();expect(await camera()).toEqual(before);
  await page.locator('#home-history-toggle').click();await chooseSession(page);expect(await camera()).toEqual(before);await page.keyboard.press('Escape');expect(await camera()).toEqual(before);
  await page.locator('#home-input').fill('Linha\n'.repeat(8));await expect(page.locator('#home-input')).toHaveValue('Linha\n'.repeat(8));expect(await camera()).toEqual(before);await page.locator('#home-input').fill('');
 }
});

test('default wallpaper sits behind the transparent canvas and is absent in lab and forest @scene',async({page},testInfo)=>{
 // The default scenario has no 3D set: the canvas stays transparent over the drawings.
 await chatRoutes(page);await instrumentScene(page);await ready(page);
 const layer=await page.evaluate(()=>{const {renderer,world,camera}=__companionQA;renderer.render(world,camera);const gl=renderer.getContext(),pixel=new Uint8Array(4);gl.readPixels(2,2,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);return {art:Number(getComputedStyle(document.getElementById('home-art')).zIndex),scene:Number(getComputedStyle(document.getElementById('home-scene')).zIndex),alpha:pixel[3]};});expect(layer.scene).toBeGreaterThan(layer.art);expect(layer.alpha).toBe(0);
 for(const button of await page.locator('#home button,#home a').all()){if(await button.isVisible()){await button.evaluate(el=>el.focus());await expect(button).toHaveCSS('outline-style','none');}}
 await page.keyboard.press('Tab');expect(await page.evaluate(()=>getComputedStyle(document.activeElement).outlineStyle)).toBe('none');
 await page.locator('#home-settings-toggle').click();await expect(page.locator('.scene-option')).toHaveText(['Desenhos','Casa','Laboratório','Floresta']);
 // Four round icons in one row, like the colours, and the chosen one has no ring around it.
 const boxes=await page.locator('.scene-option').evaluateAll(nodes=>nodes.map(el=>el.getBoundingClientRect().top));expect(new Set(boxes).size).toBe(1);
 await expect(page.locator('.scene-option:has(input:checked) .scene-preview')).toHaveCSS('outline-style','none');await expect(page.locator('.theme-option:has(input:checked) .theme-swatch')).toHaveCSS('outline-style','none');
 for(const kind of ['lab','forest']){await selectScene(page,kind);await expect(page.locator('#home-art')).toHaveCSS('opacity','0');}
});

for(const viewport of [{width:393,height:852},{width:393,height:480}])test(`typing sound ends at the visible preview without muting ${viewport.height}`,async({browser})=>{
 const context=await browser.newContext({viewport,reducedMotion:'no-preference'}),page=await context.newPage();
 try{
  const chat=await chatRoutes(page);await page.route('**/js/home-audio.js',async route=>{const response=await route.fetch();await route.fulfill({response,body:(await response.text()).replace('return {startTyping,stopTyping,','window.__typingAudio=()=>typingVoice;return {startTyping,stopTyping,')});});
  await ready(page);await page.locator('#home-input').fill('Resposta extensa');await page.locator('#home-send').click();await expect(page.locator('#home-input')).toBeEnabled();
  const answer='Detalhes extensos 👾 sobre videogames, robôs e seus cenários. '.repeat(25);chat.jobs[0].status='done';chat.jobs[0].answer=answer;await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  const text=page.locator('#home-speech .speech-text');await expect(text).toHaveAttribute('data-typing','true',{timeout:10000});await page.waitForFunction(()=>!!__typingAudio());await expect(text).not.toHaveAttribute('data-typing','true',{timeout:10000});
  const excerpt=await text.textContent();expect(answer.startsWith(excerpt.slice(0,-1))).toBe(true);expect(excerpt.endsWith('…')).toBe(true);expect(excerpt.length).toBeLessThan(420);expect(await text.evaluate(el=>el.scrollHeight<=el.clientHeight+2)).toBe(true);expect(await page.evaluate(()=>!!__typingAudio())).toBe(false);await expect(page.locator('#speech-more')).toBeVisible();
  await page.waitForTimeout(1200);expect(await text.textContent()).toBe(excerpt);expect(await page.evaluate(()=>!!__typingAudio())).toBe(false);
 }finally{await context.close();}
});

test('the reply hint waits as a chip while the bubbles are folded; background taps fold them and put the icon away',async({browser})=>{
 const context=await browser.newContext({viewport:{width:393,height:852},reducedMotion:'no-preference'}),page=await context.newPage();
 try{
  const chat=await chatRoutes(page);seedLongConversation(chat,12);chat.jobs.at(-1).hint='Quer ver os projetos atuais dele?';
  await ready(page);await resumeSeeded(page);await page.mouse.move(0,0);
  await expect(page.locator('#home-input')).toHaveAttribute('placeholder','Pergunte algo…');
  const hint=page.locator('#home-suggestions [data-suggestion=hint]');
  await expect(page.locator('#home-speech')).toHaveCSS('opacity','1');await expect(hint).toBeHidden();
  // A tap on the empty scene folds the bubbles, and only then the hint shows.
  await page.mouse.click(40,560);await expect(page.locator('#home')).toHaveAttribute('data-preview-collapsed','true');
  await expect(hint).toBeVisible();await expect(hint).toHaveText('Quer ver os projetos atuais dele?');
  await expect(page.locator('#home-suggestions .suggestion-chip:visible')).toHaveCount(1);
  // A second tap puts the icon away too; the icon is what brought them back.
  await expect(page.locator('#chat-peek')).toHaveCSS('opacity','1');await page.mouse.click(40,560);
  await expect(page.locator('#home')).toHaveAttribute('data-preview-dismissed','true');await expect(page.locator('#chat-peek')).toHaveCSS('opacity','0');
  // The bubbles' "See more" opens the history on the latest message, not the top.
  await page.locator('#home-history-toggle').click();await expect(page.locator('#home-history')).toBeVisible();await page.waitForTimeout(900);
  const gap=await page.locator('#home-messages').evaluate(log=>log.scrollHeight-log.scrollTop-log.clientHeight);expect(gap).toBeLessThan(40);
 }finally{await context.close();}
});

test('a second real tap while the theme wave grows sends it back, and the robot keeps rendering live',async({browser})=>{
 const context=await browser.newContext({viewport:{width:393,height:852},colorScheme:'dark',reducedMotion:'no-preference'}),page=await context.newPage();
 try{
  await chatRoutes(page,{loggedIn:false});await ready(page);
  const box=await page.locator('#home-scheme').boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
  await page.mouse.click(x,y);await expect(page.locator('#scheme-wave')).toHaveCount(1);
  // No page picture: the old background is a layer under the canvas and the UI.
  expect(await page.evaluate(()=>document.getAnimations().some(a=>String(a.effect?.pseudoElement||'').includes('view-transition')))).toBe(false);
  await page.waitForTimeout(200);await page.mouse.click(x,y);
  // Back to the system (dark) scheme at once, under the shrinking picture,
  // and the live drawings stay out of the page until the wave is over.
  await expect(page.locator('meta[name=color-scheme]')).toHaveAttribute('content','light dark');
  await expect(page.locator('#scheme-wave')).toHaveCount(1);await expect(page.locator('#home-art')).toHaveCSS('display','none');
  await page.mouse.click(x,y);
  await expect(page.locator('#scheme-wave')).toHaveCount(0,{timeout:6000});await expect(page.locator('#home-art')).toHaveCSS('display','block');
  await expect(page.locator('#home')).toHaveCSS('background-color','rgb(21, 32, 66)');
  expect(await page.evaluate(()=>localStorage.getItem('sato-color-scheme'))).toBe(null);
 }finally{await context.close();}
});
