// Gera static/avatars/sato.png: a cabeça 3D (static/js/sato-head.js) parada, num círculo com o
// mesmo fundo radial dos avatares dos robôs. Uso, com o site rodando:
//   SITE_TEST_URL=http://127.0.0.1:8080 node tools/render_sato_avatar.cjs
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
const BASE=process.env.SITE_TEST_URL||'http://127.0.0.1:8080',SIZE=256,ACCENT='#5b6fd8';
(async()=>{
 const browser=await chromium.launch();const page=await browser.newPage();
 await page.goto(BASE+'/login');
 const data=await page.evaluate(async([size,accent])=>{
  const m=await import('/static/js/team-bots.js?v='+Date.now());
  const head=new Image();head.src=m.stillBot(accent,'',size*2,'sato');await head.decode();
  const c=document.createElement('canvas');c.width=c.height=size;const g=c.getContext('2d');
  g.beginPath();g.arc(size/2,size/2,size/2,0,Math.PI*2);g.clip();
  const mix=document.createElement('div');mix.style.color=`color-mix(in srgb, ${accent} 32%, #1b2430)`;document.body.append(mix);
  const grad=g.createRadialGradient(size/2,size*.38,0,size/2,size*.38,size*.72);
  grad.addColorStop(0,getComputedStyle(mix).color);grad.addColorStop(1,'#0f151b');
  g.fillStyle=grad;g.fillRect(0,0,size,size);g.drawImage(head,0,0,size,size);
  return c.toDataURL('image/png');
 },[SIZE,ACCENT]);
 fs.writeFileSync(path.join(__dirname,'..','static','avatars','sato.png'),Buffer.from(data.split(',')[1],'base64'));
 await browser.close();
})();
