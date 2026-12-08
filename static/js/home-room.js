import * as T from '../vendor/three.module.min.js';
import {createAsciiKit} from './ascii-material.js';

// The default scenario: a small bedroom. A window right behind the robot, a
// desk with an old computer, and the visitor's own sky outside. With the ASCII art
// setting on, every surface prints as text and the sky turns into code rain
// (see ascii-material.js). The robot stands on the rug at the origin; the
// camera's front view looks at the back wall from inside the room.
function plankTexture(){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=32;const ctx=canvas.getContext('2d');let seed=7;
 const random=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
 for(let row=0;row<4;row++){
  const shade=150+Math.floor(random()*40);ctx.fillStyle=`rgb(${shade},${shade},${shade})`;ctx.fillRect(0,row*8,32,8);
  ctx.fillStyle='#3a3a3a';ctx.fillRect(0,row*8,32,1);ctx.fillRect(Math.floor(random()*28)+2,row*8,1,8);
 }
 const map=new T.CanvasTexture(canvas);map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(6,6);map.magFilter=T.NearestFilter;return map;
}

// The sky behind the window follows the visitor's own clock: stars, moon and
// lit windows at night, a warm horizon at dawn and dusk, sun and clouds by day.
const mix=(a,b,t)=>{const p=s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16));const x=p(a),y=p(b);return `#${x.map((v,i)=>Math.round(v+(y[i]-v)*t).toString(16).padStart(2,'0')).join('')}`;};
const clamp=v=>Math.min(1,Math.max(0,v));
export function skyLight(date=new Date()){
 const hour=date.getHours()+date.getMinutes()/60,sun=Math.sin(Math.PI*(hour-6)/12);
 return {hour,sun,day:clamp((sun+.08)/.33),glow:clamp(1-Math.abs(sun+.02)/.28)};
}
function paintSky(ctx,date){
 const {hour,sun,day,glow}=skyLight(date);let seed=11;
 const random=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
 // Only the middle of this plane shows through the window: the horizon sits
 // a little below its centre.
 const horizon=30,sky=ctx.createLinearGradient(0,0,0,horizon);
 sky.addColorStop(0,mix('#050a1d','#2f7fd0',day));sky.addColorStop(.75,mix('#16244a','#73b3ea',day));sky.addColorStop(1,mix(mix('#33406e','#bfe0f5',day),'#f2995a',glow*.85));
 ctx.fillStyle=sky;ctx.fillRect(0,0,64,horizon);
 ctx.fillStyle=mix('#070a14','#3b4656',day);ctx.fillRect(0,horizon,64,48-horizon);
 for(let i=0;i<40;i++){const v=120+Math.floor(random()*135),x=Math.floor(random()*64),y=Math.floor(random()*(horizon-4)),a=(.5+random()*.5)*(1-day);if(a>.05){ctx.fillStyle=`rgba(${v},${v},${Math.min(255,v+30)},${a})`;ctx.fillRect(x,y,1,1);}}
 // Sun or moon crossing the window from left to right.
 const arc=((hour+18)%12)/12,body={x:6+arc*52,y:horizon-6-Math.abs(sun)*15};
 if(sun>-.1){ctx.fillStyle=`rgba(255,${Math.round(190+60*day)},${Math.round(120+100*day)},.35)`;ctx.beginPath();ctx.arc(body.x,body.y,5,0,Math.PI*2);ctx.fill();ctx.fillStyle=mix('#ffb15c','#fff6d0',day);ctx.beginPath();ctx.arc(body.x,body.y,3,0,Math.PI*2);ctx.fill();}
 else{ctx.fillStyle='#f4ecc8';ctx.beginPath();ctx.arc(body.x,body.y,3,0,Math.PI*2);ctx.fill();ctx.fillStyle='#0f1a3a';ctx.beginPath();ctx.arc(body.x+1.4,body.y-.8,2.6,0,Math.PI*2);ctx.fill();}
 if(day>.3){ctx.fillStyle=`rgba(255,255,255,${(day-.3)*.9})`;for(const [x,y,w] of [[8,8,9],[12,6,6],[40,12,11],[45,10,6],[24,18,7]])ctx.fillRect(x,y,w,2);}
 let x=0;while(x<64){const w=3+Math.floor(random()*5),h=2+Math.floor(random()*7);ctx.fillStyle=mix('#0a0e1c','#56657a',day);ctx.fillRect(x,horizon-h,w,h+2);
  for(let wy=horizon-h+1;wy<horizon+1;wy+=2)for(let wx=x+1;wx<x+w-1;wx+=2){const lit=random()<.35,warm=random()<.7;if(lit&&day<.6){ctx.fillStyle=warm?'#ffd27a':'#9fd8ff';ctx.fillRect(wx,wy,1,1);}else if(day>.5){ctx.fillStyle='#9fb6cc';ctx.fillRect(wx,wy,1,1);}}
  x+=w+Math.floor(random()*2);}
}
function skyTexture(){
 const canvas=document.createElement('canvas');canvas.width=64;canvas.height=48;const ctx=canvas.getContext('2d');paintSky(ctx,new Date());
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.magFilter=T.NearestFilter;
 let minute=-1;map.userData.refresh=()=>{const now=new Date(),key=now.getHours()*60+now.getMinutes();if(key===minute)return;minute=key;paintSky(ctx,now);map.needsUpdate=true;};
 return map;
}

// The old computer's screen between games: a blue BASIC prompt with a
// blinking cursor. The story game swaps this texture for its own while it runs.
function idleScreen(){
 const canvas=document.createElement('canvas');canvas.width=288;canvas.height=216;const ctx=canvas.getContext('2d');
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.magFilter=T.NearestFilter;map.minFilter=T.LinearFilter;
 let shown=null;
 map.userData.paint=(cursor,bright)=>{const key=`${cursor}${bright}`;if(key===shown)return;shown=key;
  ctx.fillStyle=bright?'#3c3cff':'#2a2ad0';ctx.fillRect(0,0,288,216);ctx.fillStyle='#0d0d7a';ctx.fillRect(16,12,256,192);
  ctx.fillStyle='#9a9aff';ctx.font='bold 13px monospace';ctx.textBaseline='top';
  ctx.fillText('SATO-80 BASIC V2',26,22);ctx.fillText('64K RAM SYSTEM',26,40);ctx.fillText('READY.',26,70);
  ctx.fillText('LOAD "CODIGO-FONTE"',26,88);if(cursor){ctx.fillRect(26,108,9,13);}
  map.needsUpdate=true;};
 map.userData.paint(true,false);return map;
}
export const ROOM={minX:-6,maxX:6,minZ:-3.6,maxZ:8.6,height:4.6};
// The old computer on the desk: its screen (4:3) and the two big buttons.
export const CRT={x:3.2,y:1.44,z:-2.728,width:.66,height:.495};
export const PADS={y:1.08,z:-2.42,red:3.01,blue:3.39,radius:.12};
export const COMPUTER=new T.Vector3(CRT.x,1.4,-2.75);

export function createHomeRoom(root,art,{ascii=false}={}){
 const kit=createAsciiKit({ascii}),M=kit.material,{box,cylinder}=art;
 // Each finish has its plain colour, which its ASCII text keeps too; `print`
 // keeps the darker tones the room was drawn with, so the text stays as sparse.
 const wall=M({color:'#b9ab95',print:'#5d6661'}),trim=M({color:'#e9e3d6',print:'#8d958f'}),floor=M({color:'#b98a5c',print:'#9c9c94',map:plankTexture()});
 const ceiling=M({color:'#d9d2c4',emissive:'#5e584c',tone:.05});
 const wood=M({color:'#8d5b3b',print:'#8a7058'}),dark=M({color:'#3d2b21',print:'#3a3230'}),cloth=M({color:'#3f6ea6',print:'#5f7488'}),sheet=M({color:'#f1ede4',print:'#d6d8cf'}),rug=M({color:'#b4553f',print:'#4f6b5c'});
 const metal=M({color:'#33383d',print:'#5c6266'}),lampGlow=M({color:'#fff1c4',emissive:'#b8913f',print:'#dcd2a8',tone:.75});
 const {minX,maxX,minZ,maxZ,height}=ROOM,w=maxX-minX,d=maxZ-minZ,cx=(minX+maxX)/2,cz=(minZ+maxZ)/2;

 // Shell, with a window opening in the back wall behind the robot, so the
// opening view frames it.
 box(root,w,.1,d,floor,cx,-.05,cz).name='room-floor';
 box(root,w,.1,d,ceiling,cx,height+.05,cz).name='room-ceiling';
 const win={x0:-1.3,x1:1.3,y0:1.35,y1:3.45};
 box(root,win.x0-minX,height,.2,wall,(minX+win.x0)/2,height/2,minZ-.1);
 box(root,maxX-win.x1,height,.2,wall,(win.x1+maxX)/2,height/2,minZ-.1);
 box(root,win.x1-win.x0,win.y0,.2,wall,(win.x0+win.x1)/2,win.y0/2,minZ-.1);
 box(root,win.x1-win.x0,height-win.y1,.2,wall,(win.x0+win.x1)/2,(win.y1+height)/2,minZ-.1);
 box(root,w,height,.2,wall,cx,height/2,maxZ+.1);
 box(root,.2,height,d,wall,minX-.1,height/2,cz);
 box(root,.2,height,d,wall,maxX+.1,height/2,cz);
 // Skirting boards trace where walls meet the floor.
 box(root,w,.16,.06,trim,cx,.08,minZ+.03);box(root,.06,.16,d,trim,minX+.03,.08,cz);box(root,.06,.16,d,trim,maxX-.03,.08,cz);
 // Window frame, cross bars and sill; the rain falls on a plane outside.
 const wx=(win.x0+win.x1)/2,wy=(win.y0+win.y1)/2;
 for(const [x,y,bw,bh] of [[wx,win.y0,win.x1-win.x0+.2,.1],[wx,win.y1,win.x1-win.x0+.2,.1],[win.x0,wy,.1,win.y1-win.y0],[win.x1,wy,.1,win.y1-win.y0],[wx,wy,.06,win.y1-win.y0],[wx,wy,win.x1-win.x0,.06]])box(root,bw,bh,.14,trim,x,y,minZ-.04);
 box(root,win.x1-win.x0+.5,.08,.34,trim,wx,win.y0-.06,minZ+.1);
 const sky=skyTexture(),rain=new T.Mesh(new T.PlaneGeometry(9,6),M({color:'#000',emissive:'#ffffff',emissiveMap:sky,rain:true,boost:1.3}));rain.position.set(wx,wy,minZ-1.4);rain.name='room-rain';root.add(rain);

 // Bed in the back left corner, head against the wall.
 const bed={x0:minX,x1:minX+2.25,z0:minZ,z1:minZ+3};
 const bx=(bed.x0+bed.x1)/2,bz=(bed.z0+bed.z1)/2;
 box(root,bed.x1-bed.x0,.36,bed.z1-bed.z0,wood,bx,.26,bz);
 box(root,bed.x1-bed.x0-.08,.24,bed.z1-bed.z0-.12,sheet,bx,.56,bz+.04);
 box(root,bed.x1-bed.x0+.04,.2,1.75,cloth,bx,.66,bed.z1-.88);
 box(root,bed.x1-bed.x0-.4,.16,.5,sheet,bx,.74,bed.z0+.45);
 box(root,bed.x1-bed.x0,1.15,.1,wood,bx,.58,bed.z0+.05);
 for(const x of [bed.x0+.06,bed.x1-.06])box(root,.1,.18,.1,dark,x,.06,bed.z1-.05);
 // A clock above the bed on the left wall.
 const clock=cylinder(root,.32,.06,trim,minX+.04,2.75,bz+.4);clock.rotation.z=Math.PI/2;
 box(root,.03,.22,.03,dark,minX+.1,2.82,bz+.4);box(root,.03,.03,.16,dark,minX+.1,2.75,bz+.47);

 // Desk against the back wall, right of the robot: an old beige computer and,
 // as its only peripheral, a box with two giant buttons, red and blue.
 const desk={x0:1.75,x1:4.65,z0:minZ,z1:minZ+1.4,top:.92};
 const dx=(desk.x0+desk.x1)/2,dz=(desk.z0+desk.z1)/2,top=desk.top+.035;
 box(root,desk.x1-desk.x0,.07,desk.z1-desk.z0,wood,dx,desk.top,dz);
 for(const x of [desk.x0+.06,desk.x1-.06])for(const z of [desk.z0+.06,desk.z1-.06])box(root,.07,desk.top,.07,dark,x,desk.top/2,z);
 box(root,.7,.45,desk.z1-desk.z0-.1,wood,desk.x1-.4,desk.top-.27,dz);box(root,.24,.03,.03,trim,desk.x1-.4,desk.top-.22,desk.z1-.02);
 const beige=M({color:'#d9cfb4',print:'#9a9484'}),plastic=M({color:'#2b2d31',print:'#55585c'});
 box(root,.5,.05,.45,beige,CRT.x,top+.025,-3.05);
 box(root,.92,.8,.62,beige,CRT.x,top+.45,-3.05);box(root,.6,.56,.42,beige,CRT.x,top+.42,-3.55);
 box(root,.76,.59,.012,plastic,CRT.x,CRT.y,CRT.z-.008);
 box(root,.05,.03,.01,M({color:'#3dff7a',emissive:'#1fbf4f',flat:true}),CRT.x+.36,top+.14,CRT.z);
 // The screen keeps its own plain material: it glows the same with or
 // without the ASCII art, and the story game draws on it.
 const crt=new T.Mesh(new T.PlaneGeometry(CRT.width,CRT.height),new T.MeshBasicMaterial({map:idleScreen(),toneMapped:false,fog:false}));
 crt.position.set(CRT.x,CRT.y,CRT.z);crt.name='room-crt-screen';crt.userData.dynamic=true;root.add(crt);
 box(root,.76,.09,.3,plastic,CRT.x,top+.045,PADS.z);art.rod(root,[CRT.x,top+.03,PADS.z-.15],[CRT.x,top+.02,-2.76],.012,plastic);
 const pads={};
 for(const [side,color,glow] of [['red','#e0283a','#6a0812'],['blue','#2a62e8','#0c2470']]){
  cylinder(root,PADS.radius+.025,.02,plastic,PADS[side],top+.1,PADS.z);
  const pad=cylinder(root,PADS.radius,.07,M({color,emissive:glow,print:color}),PADS[side],PADS.y,PADS.z);
  pad.name=`room-button-${side}`;pad.userData.dynamic=true;pad.userData.rest=PADS.y;pads[side]=pad;
 }
 // Chair pushed aside, out of the way of the screen.
 const chair=new T.Group();chair.position.set(4.35,0,-1.55);chair.rotation.y=-.55;root.add(chair);
 box(chair,.62,.07,.6,wood,0,.5,0);box(chair,.62,.72,.07,wood,0,.88,.29);
 for(const x of [-.27,.27])for(const z of [-.26,.26])box(chair,.06,.5,.06,dark,x,.25,z);

 // Shelf with books, a wardrobe and a door on the right wall; a rug.
 box(root,.32,.05,2.6,wood,maxX-.16,1.6,1.3);box(root,.32,.05,2.6,wood,maxX-.16,2.3,1.3);
 const spines=[M({color:'#a8473b',print:'#6a5040'}),M({color:'#3f6f8f',print:'#405a6a'}),M({color:'#c9a74a',print:'#7a7a5a'}),M({color:'#5e8a4f',print:'#5a405a'})];
 for(let i=0;i<14;i++){const h=.38+((i*37)%11)/40;box(root,.24,h,.1,spines[i%4],maxX-.18,1.62+h/2,.15+i*.17);}
 box(root,1.1,3.1,2.1,wood,maxX-.55,1.55,4.6);box(root,.02,2.9,.02,dark,maxX-1.11,1.55,4.6);
 box(root,.06,2.3,1.1,trim,maxX-.02,1.15,6.9);box(root,.04,.04,.14,metal,maxX-.08,1.1,6.5);
 box(root,4.2,.03,3.2,rug,0,.015,.9);
 // Ceiling light.
 cylinder(root,.28,.05,lampGlow,0,height-.03,2.6);

 let near=false;
 return {
  navigation:{minX:minX+.15,maxX:maxX-.15,minZ:minZ+.15,maxZ:maxZ-.15,ceiling:height-.35,obstacles:[
   {minX:bed.x0,maxX:bed.x1+.05,minZ:bed.z0,maxZ:bed.z1+.05},
   {minX:desk.x0,maxX:desk.x1,minZ:desk.z0,maxZ:desk.z1},
   {x:4.35,z:-1.55,radius:.42},
   {minX:maxX-1.1,maxX,minZ:3.55,maxZ:5.65},
   {minX:maxX-.34,maxX,minZ:0,maxZ:2.6},
  ]},
  groundHeight:()=>0,
  interactions:[{id:'story',position:COMPUTER,radius:2.05,marker:{y:2.25,size:.75}}],game:'story',
  setPixelScale:kit.setPixelScale,
  // The arrow over the computer prints with the room, so it switches with it.
  markerMaterial:M({color:'#ffc928',emissive:'#7a5200',boost:1.35,flat:true}),
  setAscii:kit.setAscii,get ascii(){return kit.ascii;},get asciiLevel(){return kit.level;},
  // While the robot is close the buttons breathe and the cursor blinks faster.
  highlight(id){near=id==='story';},
  tick(time){kit.tick(time);sky.userData.refresh();crt.material.map.userData.paint?.(Math.floor(time*(near?4:2))%2===0,near);for(const pad of Object.values(pads))pad.material.emissiveIntensity=near?1.6+Math.sin(time*3)*.6:1;},
 };
}
