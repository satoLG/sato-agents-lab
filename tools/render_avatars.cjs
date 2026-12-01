// Gera as imagens paradas padrão (static/avatars/<slug>.png) de quem tem avatar 3D fora do quarteto
// original: o Sato (cabeça de static/js/sato-head.js), o Líder e o Vendedor (o robô de
// static/js/companion-bot.js nas cores deles). Fundo radial igual ao do .kb-bot. Uso, com o site rodando:
//   SITE_TEST_URL=http://127.0.0.1:8080 node tools/render_avatars.cjs [slug...]
// `loading` gera static/images/loading-bot.png: o robô do Vendedor sem fundo, que a
// tela de carregamento da home monta quadradinho por quadradinho.
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
const BASE=process.env.SITE_TEST_URL||'http://127.0.0.1:8080',SIZE=256;
const AVATARS={   // mesmas cores de hermes_dashboard/kanbagent_team.py e kanbagent_avatars.SATO_3D
 sato:{accent:'#5b6fd8',shell:'#5b6fd8',led:''},
 hermes:{accent:'#ff4d4d',shell:'#1c1e23',led:'#ff2a2a'},
 vendedor:{accent:'#2aa8ff',shell:'#f4f6f3',led:'#2aa8ff'},
};
(async()=>{
 const wanted=process.argv.slice(2).length?process.argv.slice(2):Object.keys(AVATARS);
 const browser=await chromium.launch();const page=await browser.newPage();
 await page.goto(BASE+'/login');
 if(wanted.includes('loading')){
  const {shell,led}=AVATARS.vendedor;
  const data=await page.evaluate(async([shell,led])=>{
   const m=await import('/static/js/team-bots.js?v='+Date.now());
   const bot=new Image();bot.src=m.stillBot(shell,led,384,'vendedor');await bot.decode();
   const c=document.createElement('canvas');c.width=c.height=192;c.getContext('2d').drawImage(bot,0,0,192,192);
   return c.toDataURL('image/png');
  },[shell,led]);
  fs.writeFileSync(path.join(__dirname,'..','static','images','loading-bot.png'),Buffer.from(data.split(',')[1],'base64'));
 }
 for(const slug of wanted.filter(slug=>slug!=='loading')){
  const {accent,shell,led}=AVATARS[slug];
  const data=await page.evaluate(async([size,slug,accent,shell,led])=>{
   const m=await import('/static/js/team-bots.js?v='+Date.now());
   const bot=new Image();bot.src=m.stillBot(shell,led,size*2,slug);await bot.decode();
   const c=document.createElement('canvas');c.width=c.height=size;const g=c.getContext('2d');
   g.beginPath();g.arc(size/2,size/2,size/2,0,Math.PI*2);g.clip();
   const mix=document.createElement('div');mix.style.color=`color-mix(in srgb, ${accent} 32%, #1b2430)`;document.body.append(mix);
   const grad=g.createRadialGradient(size/2,size*.38,0,size/2,size*.38,size*.72);
   grad.addColorStop(0,getComputedStyle(mix).color);grad.addColorStop(1,'#0f151b');mix.remove();
   g.fillStyle=grad;g.fillRect(0,0,size,size);g.drawImage(bot,0,0,size,size);
   return c.toDataURL('image/png');
  },[SIZE,slug,accent,shell,led]);
  fs.writeFileSync(path.join(__dirname,'..','static','avatars',`${slug}.png`),Buffer.from(data.split(',')[1],'base64'));
 }
 await browser.close();
})();
