import * as T from '../vendor/three.module.min.js';
import {createAsciiKit} from './ascii-material.js';

// The default scenario: a small bedroom. A window right behind the robot, a
// desk with a book on it, and the visitor's own sky outside. With the ASCII art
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
}// The monitor shows an editor: coloured lines of code on a dark page.
function codeTexture(){
 const canvas=document.createElement('canvas');canvas.width=64;canvas.height=40;const ctx=canvas.getContext('2d');let seed=5;
 const random=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
 ctx.fillStyle='#0c1620';ctx.fillRect(0,0,64,40);ctx.fillStyle='#162634';ctx.fillRect(0,0,6,40);
 const inks=['#7fd3ff','#c6a0ff','#8ef0b0','#ffd27a','#d7e1ea'];
 for(let y=3;y<38;y+=3){let x=8+Math.floor(random()*3)*3;while(x<60&&random()<.85){const w=2+Math.floor(random()*9);ctx.fillStyle=inks[Math.floor(random()*inks.length)];ctx.fillRect(x,y,Math.min(w,61-x),1);x+=w+2;}}
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.magFilter=T.NearestFilter;return map;
}

export const ROOM={minX:-6,maxX:6,minZ:-3.6,maxZ:8.6,height:4.6};
export const BOOK=new T.Vector3(2.55,.99,-2.75);

export function createHomeRoom(root,art,{ascii=false}={}){
 const kit=createAsciiKit({ascii}),M=kit.material,{box,cylinder}=art;
 // Each finish has its plain colour, which its ASCII text keeps too; `print`
 // keeps the darker tones the room was drawn with, so the text stays as sparse.
 const wall=M({color:'#b9ab95',print:'#5d6661'}),trim=M({color:'#e9e3d6',print:'#8d958f'}),floor=M({color:'#b98a5c',print:'#9c9c94',map:plankTexture()});
 const ceiling=M({color:'#d9d2c4',emissive:'#5e584c',tone:.05});
 const wood=M({color:'#8d5b3b',print:'#8a7058'}),dark=M({color:'#3d2b21',print:'#3a3230'}),cloth=M({color:'#3f6ea6',print:'#5f7488'}),sheet=M({color:'#f1ede4',print:'#d6d8cf'}),rug=M({color:'#b4553f',print:'#4f6b5c'});
 const metal=M({color:'#33383d',print:'#5c6266'}),screen=M({color:'#000',emissive:'#ffffff',emissiveMap:codeTexture(),tone:4}),lampGlow=M({color:'#fff1c4',emissive:'#b8913f',print:'#dcd2a8',tone:.75});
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

 // Desk against the back wall, right of the robot, with the book.
 const desk={x0:1.75,x1:4.65,z0:minZ,z1:minZ+1.1,top:.92};
 const dx=(desk.x0+desk.x1)/2,dz=(desk.z0+desk.z1)/2;
 box(root,desk.x1-desk.x0,.07,desk.z1-desk.z0,wood,dx,desk.top,dz);
 for(const x of [desk.x0+.06,desk.x1-.06])for(const z of [desk.z0+.06,desk.z1-.06])box(root,.07,desk.top,.07,dark,x,desk.top/2,z);
 box(root,.7,.45,desk.z1-desk.z0-.1,wood,desk.x1-.4,desk.top-.27,dz);box(root,.24,.03,.03,trim,desk.x1-.4,desk.top-.22,desk.z1-.02);
 // Monitor, keyboard and lamp.
 box(root,.3,.04,.22,metal,3.85,desk.top+.06,minZ+.35);box(root,.06,.32,.06,metal,3.85,desk.top+.2,minZ+.35);
 box(root,.95,.6,.06,metal,3.85,desk.top+.62,minZ+.38);box(root,.85,.5,.02,screen,3.85,desk.top+.62,minZ+.42);
 box(root,.6,.03,.2,metal,3.7,desk.top+.05,minZ+.85);
 cylinder(root,.12,.04,metal,4.45,desk.top+.06,minZ+.75);art.rod(root,[4.45,desk.top+.06,minZ+.75],[4.35,desk.top+.6,minZ+.6],.02,metal);
 const shade=cylinder(root,.1,.22,lampGlow,4.3,desk.top+.62,minZ+.58,.04);shade.rotation.x=.5;
 // The book: its own material so it can glow and stay out of batching.
 const bookMaterial=M({color:'#8a2f2f',emissive:'#4fb4c8',boost:1.25});
 const book=box(root,.5,.09,.36,bookMaterial,BOOK.x,desk.top+.08,BOOK.z);book.rotation.y=-.25;book.name='room-book';book.userData.dynamic=true;
 const pages=box(root,.46,.06,.33,sheet,BOOK.x+.015,desk.top+.08,BOOK.z);pages.rotation.y=-.25;
 // Chair pulled out from the desk.
 const chair=new T.Group();chair.position.set(3.15,0,-1.75);chair.rotation.y=.35;root.add(chair);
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

 const bookGlow=()=>book.material;let near=false;
 return {
  navigation:{minX:minX+.15,maxX:maxX-.15,minZ:minZ+.15,maxZ:maxZ-.15,ceiling:height-.35,obstacles:[
   {minX:bed.x0,maxX:bed.x1+.05,minZ:bed.z0,maxZ:bed.z1+.05},
   {minX:desk.x0,maxX:desk.x1,minZ:desk.z0,maxZ:desk.z1},
   {x:3.15,z:-1.75,radius:.42},
   {minX:maxX-1.1,maxX,minZ:3.55,maxZ:5.65},
   {minX:maxX-.34,maxX,minZ:0,maxZ:2.6},
  ]},
  groundHeight:()=>0,
  interactions:[{id:'story',position:BOOK,radius:2.05,marker:{y:BOOK.y+.5,size:.75}}],game:'story',
  setPixelScale:kit.setPixelScale,
  // The arrow over the book prints with the room, so it switches with it.
  markerMaterial:M({color:'#ffc928',emissive:'#7a5200',boost:1.35,flat:true}),
  setAscii:kit.setAscii,get ascii(){return kit.ascii;},get asciiLevel(){return kit.level;},
  // The book breathes; brighter while the robot is close enough to read it.
  highlight(id){near=id==='story';},
  tick(time){kit.tick(time);sky.userData.refresh();const m=bookGlow();m.emissiveIntensity=(near?2.2:1)+(time?Math.sin(time*2.4)*.45:0);},
 };
}
