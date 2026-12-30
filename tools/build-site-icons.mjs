// Draws the site's icons and sharing picture from the chalk robot of the opening
// (static/js/chalk-robot.js), without clouds or ground (ADR 0052).
//   node tools/build-site-icons.mjs        (LAB_BROWSER=bundled for Playwright's own Chromium)
// Writes static/icons/site/. From 180 px up it is the opening's own chalk; tabs
// get fewer, thicker lines, because chalk turns to dust at 16 px.
import {createServer} from 'node:http';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {extname,join} from 'node:path';
import {chromium} from '@playwright/test';

const root=fileURLToPath(new URL('..',import.meta.url)),out=join(root,'static/icons/site');
const SKY='#5b97ad',CHALK='#fbf7e8',HOOD='#e3ab7c',EYE='#c4f0ff';
// The tab icon: the hood and the visor, which is what still reads at 16 px;
// the visor and the eyes sit on that size's pixels (4 units each).
const small=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="14" fill="${SKY}"/>
  <g fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path d="M20 21 30 13M46 18l4 6" stroke="${HOOD}" stroke-width="4"/>
    <path d="M16 56C7 44 8 24 24 14 31 10 38 7 44 6 43 11 45 14 48 18 57 28 57 46 48 56" stroke="${CHALK}" stroke-width="4.5"/>
    <path d="M16 56C26 59 38 59 48 56" stroke="${CHALK}" stroke-width="4.5"/>
    <rect x="18" y="26" width="28" height="20" rx="7" stroke="${CHALK}" stroke-width="4"/>
    <path d="M26 32v8M38 32v8" stroke="${EYE}" stroke-width="4" stroke-linecap="butt"/>
  </g>
</svg>
`;
const types={'.js':'text/javascript','.ttf':'font/ttf'};
const server=createServer(async(req,res)=>{
 const path=new URL(req.url,'http://x').pathname;
 if(path==='/'){res.writeHead(200,{'content-type':'text/html'});res.end('<!doctype html><style>@font-face{font-family:Title;src:url(/static/fonts/ShipporiMincho.ttf)}</style>');return;}
 try{if(!/^\/static\/(js|fonts)\/[\w.-]+$/.test(path))throw 0;const body=await readFile(join(root,path));res.writeHead(200,{'content-type':types[extname(path)]||'application/octet-stream'});res.end(body);}catch{res.writeHead(404);res.end();}
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const browser=await chromium.launch(process.env.LAB_BROWSER==='bundled'?{}:{channel:'chrome'});
try{
 const page=await browser.newPage();await page.goto(`http://127.0.0.1:${server.address().port}/`);
 // `fill` is how much of the height the robot takes; `at` its centre across.
 const chalked=options=>page.evaluate(async({width,height,fill,at=.5,title,SKY,CHALK})=>{
  const {SKETCH,ROBOT,chalk}=await import('/static/js/chalk-robot.js');
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;const context=canvas.getContext('2d');
  context.fillStyle=SKY;context.fillRect(0,0,width,height);
  // The robot spans 90-312 across and 41-353 down in the opening's square.
  const scale=height*fill/312;context.translate(width*at-201*scale,height/2-197*scale);context.scale(scale,scale);
  for(const stroke of ROBOT){const {color,grains}=chalk(stroke,SKETCH.indexOf(stroke));context.fillStyle=color;for(const [x,y,size,alpha] of grains.flat()){context.globalAlpha=alpha;context.fillRect(x-size/2,y-size/2,size,size);}}
  if(title){await document.fonts.load('80px Title');context.resetTransform();context.globalAlpha=1;context.fillStyle=CHALK;context.textBaseline='middle';context.letterSpacing='10px';
   context.font='500 84px Title';title.forEach((line,i)=>context.fillText(line,width*.5,height/2+(i-(title.length-1)/2)*112));}
  return canvas.toDataURL('image/png').split(',')[1];
 },{SKY,CHALK,...options}).then(data=>Buffer.from(data,'base64'));
 const simple=size=>page.evaluate(async({svg,size})=>{const image=new Image();image.src='data:image/svg+xml,'+encodeURIComponent(svg);await image.decode();const canvas=document.createElement('canvas');canvas.width=canvas.height=size;canvas.getContext('2d').drawImage(image,0,0,size,size);return canvas.toDataURL('image/png').split(',')[1];},{svg:small,size}).then(data=>Buffer.from(data,'base64'));
 // An .ico is a small directory followed by the PNG files themselves.
 const ico=images=>{let offset=6+16*images.length;const head=Buffer.alloc(offset);head.writeUInt16LE(1,2);head.writeUInt16LE(images.length,4);
  images.forEach(({size,data},i)=>{const at=6+16*i;head[at]=head[at+1]=size;head.writeUInt16LE(1,at+4);head.writeUInt16LE(32,at+6);head.writeUInt32LE(data.length,at+8);head.writeUInt32LE(offset,at+12);offset+=data.length;});
  return Buffer.concat([head,...images.map(image=>image.data)]);};
 const files={
  'favicon.svg':small,
  'favicon.ico':ico(await Promise.all([16,32,48].map(async size=>({size,data:await simple(size)})))),
  'favicon-32.png':await simple(32),
  'apple-touch-icon.png':await chalked({width:180,height:180,fill:.8}),
  'icon-192.png':await chalked({width:192,height:192,fill:.82}),
  'icon-512.png':await chalked({width:512,height:512,fill:.82}),
  // Launchers may cut a maskable icon to its middle 80%.
  'icon-maskable-512.png':await chalked({width:512,height:512,fill:.6}),
  'share.png':await chalked({width:1200,height:630,fill:.82,at:.27,title:['SATO','AGENTS']}),
 };
 await mkdir(out,{recursive:true});for(const [name,body] of Object.entries(files))await writeFile(join(out,name),body);
 console.log(Object.keys(files).join('\n'));
}finally{await browser.close();server.close();}
