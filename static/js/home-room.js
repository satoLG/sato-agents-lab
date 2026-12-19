import * as T from '../vendor/three.module.min.js';

// The default scenario: a small, lived-in bedroom. A window with curtains
// right behind the robot, a desk with an old computer, wood-panelled walls with
// posters and prints, plants, books left around and a bean bag on the rug, and
// the visitor's own sky outside. The robot stands on the rug at the origin; the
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

// A pixel-art poster for the wall above the desk: the lab's robot under its name.
function posterTexture(){
 const canvas=document.createElement('canvas');canvas.width=96;canvas.height=128;const ctx=canvas.getContext('2d');
 const sky=ctx.createLinearGradient(0,0,0,128);sky.addColorStop(0,'#1d2b5a');sky.addColorStop(1,'#e2694a');ctx.fillStyle=sky;ctx.fillRect(0,0,96,128);
 ctx.fillStyle='#ffd45a';ctx.beginPath();ctx.arc(48,78,22,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='#2a1d3a';ctx.fillRect(0,96,96,32);
 // 12x12 robot sprite, 4 px per cell.
 const robot=['....aaaa....','...a....a...','..aaaaaaaa..','..abbaabba..','..abbaabba..','..aaaaaaaa..','...accca....','..aaaaaaaa..','.aa.aaaa.aa.','.a..aaaa..a.','....a..a....','...aa..aa...'];
 robot.forEach((row,y)=>[...row].forEach((c,x)=>{if(c==='.')return;ctx.fillStyle=c==='a'?'#d8e4f0':c==='b'?'#3fb6ff':'#ff6b5a';ctx.fillRect(24+x*4,52+y*4,4,4);}));
 ctx.fillStyle='#fff6d8';ctx.font='bold 13px monospace';ctx.textAlign='center';ctx.textBaseline='top';ctx.fillText('SATO',48,8);ctx.font='bold 9px monospace';ctx.fillText('AGENTS LAB',48,24);
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.magFilter=T.NearestFilter;return map;
}
// More wall art, drawn small and blown up with crisp pixels.
function wallArt(kind){
 const canvas=document.createElement('canvas');canvas.width=58;canvas.height=80;const ctx=canvas.getContext('2d');
 if(kind==='rocket'){
  ctx.fillStyle='#24305e';ctx.fillRect(0,0,58,80);ctx.fillStyle='#fff6d8';for(let i=0;i<18;i++)ctx.fillRect((i*37)%58,(i*53)%80,1,1);
  ctx.fillStyle='#e04a3a';ctx.fillRect(25,22,8,30);ctx.fillStyle='#e9e3d6';ctx.fillRect(25,18,8,6);ctx.fillRect(27,14,4,4);ctx.fillStyle='#3fb6ff';ctx.fillRect(27,28,4,4);
  ctx.fillStyle='#ffd45a';ctx.fillRect(20,46,5,8);ctx.fillRect(33,46,5,8);ctx.fillStyle='#ff9a3c';ctx.fillRect(26,52,6,8);ctx.fillStyle='#ffd45a';ctx.fillRect(27,58,4,6);
 }else if(kind==='wave'){
  ctx.fillStyle='#f3e6c8';ctx.fillRect(0,0,58,80);ctx.fillStyle='#e04a3a';ctx.beginPath();ctx.arc(40,22,8,0,Math.PI*2);ctx.fill();
  for(const [y,c] of [[50,'#2f7fa6'],[58,'#3f9bc0'],[66,'#1f5f86']]){ctx.fillStyle=c;ctx.beginPath();ctx.moveTo(0,80);for(let x=0;x<=58;x+=2)ctx.lineTo(x,y-4*Math.sin(x*.2+y));ctx.lineTo(58,80);ctx.fill();}
 }else{
  ctx.fillStyle='#14161c';ctx.fillRect(0,0,58,80);const rows=[['#c678dd',6,16],['#61afef',10,22],['#98c379',10,18],['#e5c07b',14,20],['#61afef',10,12],['#c678dd',6,10],['#98c379',6,24],['#e06c75',10,16]];
  rows.forEach(([c,x,w],i)=>{ctx.fillStyle=c;ctx.fillRect(x,8+i*8,w,3);});ctx.fillStyle='#fff6d8';ctx.fillRect(6,74,8,2);
 }
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.magFilter=T.NearestFilter;return map;
}
// Two small framed prints above the bed: hills at dusk and a sea at noon.
function printTexture(){
 const canvas=document.createElement('canvas');canvas.width=128;canvas.height=64;const ctx=canvas.getContext('2d');
 const paint=(x,top,bottom,hills)=>{const g=ctx.createLinearGradient(0,0,0,64);g.addColorStop(0,top);g.addColorStop(1,bottom);ctx.fillStyle=g;ctx.fillRect(x,0,64,64);
  hills.forEach(([color,base,amp,freq])=>{ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(x,64);for(let i=0;i<=64;i+=4)ctx.lineTo(x+i,base-amp*Math.sin(i*freq+base));ctx.lineTo(x+64,64);ctx.fill();});};
 paint(0,'#f2b26b','#f6e1b0',[['#6c8f5b',40,6,.09],['#3f6249',50,5,.13]]);
 paint(64,'#8fcbe8','#d9f0f5',[['#2f7fa6',44,1.5,.3],['#e8d9a8',56,2,.08]]);
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;return map;
}

// The sky behind the window follows the page's theme: sun and clouds by day;
// stars, moon and lit windows at night; a warm horizon while it turns.
const mix=(a,b,t)=>{const p=s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16));const x=p(a),y=p(b);return `#${x.map((v,i)=>Math.round(v+(y[i]-v)*t).toString(16).padStart(2,'0')).join('')}`;};
const clamp=v=>Math.min(1,Math.max(0,v));
export function skyLight(date=new Date()){
 const hour=date.getHours()+date.getMinutes()/60,sun=Math.sin(Math.PI*(hour-6)/12);
 return {hour,sun,day:clamp((sun+.08)/.33),glow:clamp(1-Math.abs(sun+.02)/.28)};
}
// `night` 0 is late morning, 1 is late evening; in between the sun sets and
// the moon rises over a warm horizon.
export function themeSky(night){const sun=Math.cos(Math.PI*night)*.97;return {hour:night<.5?11:23,sun,day:clamp((sun+.08)/.33),glow:Math.sin(Math.PI*night)*.9};}
function paintSky(ctx,light){
 const {hour,sun,day,glow}=light;let seed=11;
 const random=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
 // Only the middle of this plane shows through the window: the horizon sits
 // a little below its centre.
 const horizon=30,sky=ctx.createLinearGradient(0,0,0,horizon);
 sky.addColorStop(0,mix('#050a1d','#2f7fd0',day));sky.addColorStop(.75,mix('#16244a','#73b3ea',day));sky.addColorStop(1,mix(mix('#33406e','#bfe0f5',day),'#f2995a',glow*.85));
 ctx.fillStyle=sky;ctx.fillRect(0,0,64,horizon);
 ctx.fillStyle=mix('#070a14','#3b4656',day);ctx.fillRect(0,horizon,64,48-horizon);
 for(let i=0;i<40;i++){const v=120+Math.floor(random()*135),x=Math.floor(random()*64),y=Math.floor(random()*(horizon-4)),a=(.5+random()*.5)*(1-day);if(a>.05){ctx.fillStyle=`rgba(${v},${v},${Math.min(255,v+30)},${a})`;ctx.fillRect(x,y,1,1);}}
 // Sun or moon crossing the window from left to right.
 const arc=((hour+18)%12)/12,body={x:6+arc*52,y:horizon-6-Math.abs(sun)*9};
 if(sun>-.1){ctx.fillStyle=`rgba(255,${Math.round(190+60*day)},${Math.round(120+100*day)},.35)`;ctx.beginPath();ctx.arc(body.x,body.y,5,0,Math.PI*2);ctx.fill();ctx.fillStyle=mix('#ffb15c','#fff6d0',day);ctx.beginPath();ctx.arc(body.x,body.y,3,0,Math.PI*2);ctx.fill();}
 else{ctx.fillStyle='#f4ecc8';ctx.beginPath();ctx.arc(body.x,body.y,3,0,Math.PI*2);ctx.fill();ctx.fillStyle='#0f1a3a';ctx.beginPath();ctx.arc(body.x+1.4,body.y-.8,2.6,0,Math.PI*2);ctx.fill();}
 if(day>.3){ctx.fillStyle=`rgba(255,255,255,${(day-.3)*.9})`;for(const [x,y,w] of [[8,8,9],[12,6,6],[40,12,11],[45,10,6],[24,18,7]])ctx.fillRect(x,y,w,2);}
 let x=0;while(x<64){const w=3+Math.floor(random()*5),h=2+Math.floor(random()*7);ctx.fillStyle=mix('#0a0e1c','#56657a',day);ctx.fillRect(x,horizon-h,w,h+2);
  for(let wy=horizon-h+1;wy<horizon+1;wy+=2)for(let wx=x+1;wx<x+w-1;wx+=2){const lit=random()<.35,warm=random()<.7;if(lit&&day<.6){ctx.fillStyle=warm?'#ffd27a':'#9fd8ff';ctx.fillRect(wx,wy,1,1);}else if(day>.5){ctx.fillStyle='#9fb6cc';ctx.fillRect(wx,wy,1,1);}}
  x+=w+Math.floor(random()*2);}
}
function skyTexture(){
 const canvas=document.createElement('canvas');canvas.width=64;canvas.height=48;const ctx=canvas.getContext('2d');paintSky(ctx,themeSky(0));
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.magFilter=T.NearestFilter;
 // Repainted in 24 steps while the theme turns: a tiny canvas, a cheap upload.
 let step=0;map.userData.setNight=night=>{const next=Math.round(night*24);if(next===step)return;step=next;paintSky(ctx,themeSky(step/24));map.needsUpdate=true;};
 return map;
}
// The sun through the window by day: a soft shaft from the opening to the
// floor and the window's bright print on it, crossed by the frame's bars.
// Light as a soft patch, never a hard-edged volume: the window's print on
// the floor and its glow on the wall are blurred gradients.
function softPatch({bars=false,size=128,inset=.22,blur=10,hole=null}={}){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=size;const ctx=canvas.getContext('2d');
 const draw=document.createElement('canvas');draw.width=draw.height=size;const d=draw.getContext('2d');
 const edge=size*inset;d.fillStyle='#fff';d.fillRect(edge,edge,size-2*edge,size-2*edge);
 if(bars){d.globalCompositeOperation='destination-out';d.fillRect(size/2-size*.025,0,size*.05,size);d.fillRect(0,size/2-size*.025,size,size*.05);}
 ctx.filter=`blur(${blur}px)`;ctx.drawImage(draw,0,0);
 // A sharp hole keeps whatever lies under the middle untouched (a screen).
 if(hole){ctx.filter='none';ctx.globalCompositeOperation='destination-out';ctx.fillRect(size*(1-hole[0])/2,size*(1-hole[1])/2,size*hole[0],size*hole[1]);}
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;return map;
}
function sunPrintGeometry(win,minZ,direction){
 const t0=win.y0/-direction.y,t1=win.y1/-direction.y,grow=.45;
 // Just above the rug (its top is at .03), so the patch lies on it too.
 const floor=(x,t)=>[x+direction.x*t,.034,minZ+direction.z*t];
 const far=[floor(win.x0,t1),floor(win.x1,t1)],near=[floor(win.x0,t0),floor(win.x1,t0)];
 // Widened so the texture's blurred margin lands around the bright patch.
 const cx=(near[0][0]+far[1][0])/2,cz=(near[0][2]+far[0][2])/2,wide=p=>[cx+(p[0]-cx)*(1+grow),p[1],cz+(p[2]-cz)*(1+grow)];
 const [a,b,c,d]=[near[0],near[1],far[1],far[0]].map(wide);
 const print=new T.BufferGeometry();
 print.setAttribute('position',new T.Float32BufferAttribute([...a,...b,...c,...a,...c,...d],3));
 print.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,1,1,0,0,1,1,0,1],2));
 return print;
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
// Models made in Blender (docs/quarto-blender.md). One binary glTF holds the
// room: each top-level object named after a part (`bed`, `desk`, `rug`…)
// replaces the pieces built here for that part; objects with other names are
// added as they are. What the games and the day/night drive stays built here
// (the screen, its buttons, the lamp shade, the sky, the sunlight and the
// steam over the coffee), so a model only has to leave room for them. Without the
// file, or if it fails to load, the room is the one built here.
export const ROOM_MODEL=new URL('../models/room/room.glb',import.meta.url).href;
const KEEP=new Set(['room-crt-screen','room-crt-backlight','room-button-red','room-button-blue','room-lamp-shade','room-rain','room-sun-print','room-sun-glow']);
async function fetchModel(url){
 try{
  const response=await fetch(url,{method:'HEAD'});if(!response.ok)return null;
  const {GLTFLoader,MeshoptDecoder}=await import('../vendor/gltf-loader.module.js');
  return await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url);
 }catch(error){console.warn('room model',error);return null;}
}
export function placeModels(base,scene){
 const placed=[];
 for(const node of [...scene.children]){
  const group=base.getObjectByName(`room-part-${node.name}`);
  if(group){const old=[];group.traverse(o=>{if(o.isMesh&&!KEEP.has(o.name)&&!o.userData.dynamic)old.push(o);});for(const mesh of old)mesh.removeFromParent();}
  node.traverse(o=>{
   if(!o.isMesh)return;o.castShadow=o.receiveShadow=true;
   // Blender's textures keep their detail: the retro shrink skips them.
   for(const material of [o.material].flat())for(const value of Object.values(material))if(value?.isTexture)value.userData.keepDetail=true;
  });
  (group||base).add(node);placed.push(node.name);
 }
 return placed;
}
async function loadModels(base,url=ROOM_MODEL){const gltf=await fetchModel(url);if(!gltf)return [];const placed=placeModels(base,gltf.scene);base.userData.models=placed;return placed;}
// The mug of coffee on the desk (tools/blender/build_room_furniture.py puts it
// there) and the steam rising from it: two crossed ribbons whose wisps are
// value noise drifting up and swaying, thinning out as they rise. With
// reduced motion the scene ticks at time 0, so the wisps hold still.
export const COFFEE={x:2.2,y:1.05,z:-2.5};
const steamVertex=`varying vec2 vUv;uniform float uTime;
void main(){vUv=uv;vec3 p=position;p.x+=sin(uv.y*5.-uTime*1.3)*.018*uv.y+sin(uv.y*11.-uTime*2.1)*.006*uv.y;
gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`;
const steamFragment=`varying vec2 vUv;uniform float uTime;uniform float uStrength;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
void main(){vec2 q=vec2(vUv.x*2.2,vUv.y*2.6-uTime*.45);
float n=noise(q*2.)*.6+noise(q*4.3+3.1)*.3+noise(q*9.+7.)*.1;
float centre=vUv.x-.5-sin(vUv.y*4.-uTime*.9)*.12*vUv.y;
float column=exp(-centre*centre*(26.-14.*vUv.y));
float fade=smoothstep(0.,.12,vUv.y)*(1.-smoothstep(.45,1.,vUv.y));
float a=smoothstep(.38,.78,n)*column*fade*uStrength;
if(a<.004)discard;gl_FragColor=vec4(vec3(1.,.97,.92),a);}`;
function coffeeSteam(){
 const material=new T.ShaderMaterial({vertexShader:steamVertex,fragmentShader:steamFragment,uniforms:{uTime:{value:0},uStrength:{value:.8}},transparent:true,depthWrite:false,side:T.DoubleSide});
 material.userData.keepsLight=true;
 const geometry=new T.PlaneGeometry(.12,.32,1,12);geometry.translate(0,.15,0);
 const steam=new T.Group();steam.name='room-coffee-steam';steam.position.set(COFFEE.x,COFFEE.y,COFFEE.z);
 for(const angle of [0,Math.PI/2]){const ribbon=new T.Mesh(geometry,material);ribbon.rotation.y=angle;ribbon.renderOrder=2;ribbon.userData.dynamic=true;steam.add(ribbon);}
 return steam;
}
// The fade gives every mesh its own copy of the material, so the steam is
// driven through its meshes, never through a material kept aside.
function setSteam(steam,time,strength){steam.traverse(o=>{const u=o.material?.uniforms;if(!u)return;u.uTime.value=time;if(strength!==undefined)u.uStrength.value=strength;});}
export const ROOM={minX:-6,maxX:6,minZ:-3.6,maxZ:8.6,height:4.6};
// The old computer on the desk: its screen (4:3) and the two big buttons.
export const CRT={x:3.2,y:1.44,z:-2.728,width:.66,height:.495};
export const PADS={y:1.08,z:-2.42,red:3.01,blue:3.39,radius:.12};
export const COMPUTER=new T.Vector3(CRT.x,1.4,-2.75);

// One Lambert material per finish, shared by every surface that uses it.
function finishes(){
 const cache=new Map();
 return ({color='#777',emissive='#000',map=null,emissiveMap=null,flat=false}={})=>{
  const key=`${color}:${emissive}:${map?.uuid||''}:${emissiveMap?.uuid||''}:${flat}`;
  if(!cache.has(key)){const material=new T.MeshLambertMaterial({color,emissive,map,emissiveMap,flatShading:flat});material.userData.plain=!map&&!emissiveMap&&!flat&&new T.Color(emissive).getHex()===0;cache.set(key,material);}
  return cache.get(key);
 };
}

// Plain-colour finishes become one material with the colour baked into the
// vertices, so the furniture, books and plants batch into a few draws (a
// phone draws the cosy room as cheaply as the bare one). Named meshes keep
// their own finish: the scene and the games change those.
function bakeFinishes(root){
 const painted=new T.MeshLambertMaterial({vertexColors:true});
 root.traverse(mesh=>{
  if(!mesh.isMesh||mesh.isInstancedMesh||mesh.name||mesh.userData.dynamic||Array.isArray(mesh.material)||!mesh.material.userData.plain||mesh.material.transparent)return;
  const geometry=mesh.geometry.clone(),count=geometry.attributes.position.count,colors=new Float32Array(count*3),{r,g,b}=mesh.material.color;
  for(let i=0;i<count;i++){colors[i*3]=r;colors[i*3+1]=g;colors[i*3+2]=b;}
  geometry.setAttribute('color',new T.BufferAttribute(colors,3));mesh.geometry=geometry;mesh.material=painted;
 });
}

export async function createHomeRoom(base,art){
 const M=finishes(),{box,cylinder}=art;
 // Every piece of furniture is built into its own group, `room-part-<name>`,
 // so a model made in Blender can take its place (see loadModels below).
 let root=base;const part=name=>{if(!name){root=base;return;}let group=base.getObjectByName(`room-part-${name}`);if(!group){group=new T.Group();group.name=`room-part-${name}`;base.add(group);}root=group;};
 const wall=M({color:'#d6bf9b'}),trim=M({color:'#e9e3d6'}),floor=M({color:'#b98a5c',map:plankTexture()});
 const ceiling=M({color:'#d9d2c4',emissive:'#5e584c'});
 const wood=M({color:'#a06a42'}),dark=M({color:'#3d2b21'}),cloth=M({color:'#3f6ea6'}),sheet=M({color:'#f1ede4'}),rug=M({color:'#b4553f'});
 const metal=M({color:'#33383d'}),lampGlow=M({color:'#fff1c4',emissive:'#b8913f'});
 const {minX,maxX,minZ,maxZ,height}=ROOM,w=maxX-minX,d=maxZ-minZ,cx=(minX+maxX)/2,cz=(minZ+maxZ)/2;

 // Shell, with a window opening in the back wall behind the robot, so the
// opening view frames it.
 part('shell');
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
 part('window');
 // Window frame, cross bars and sill; the sky is a plane outside.
 const wx=(win.x0+win.x1)/2,wy=(win.y0+win.y1)/2;
 for(const [x,y,bw,bh] of [[wx,win.y0,win.x1-win.x0+.2,.1],[wx,win.y1,win.x1-win.x0+.2,.1],[win.x0,wy,.1,win.y1-win.y0],[win.x1,wy,.1,win.y1-win.y0],[wx,wy,.06,win.y1-win.y0],[wx,wy,win.x1-win.x0,.06]])box(root,bw,bh,.14,trim,x,y,minZ-.04);
 box(root,win.x1-win.x0+.5,.08,.34,trim,wx,win.y0-.06,minZ+.1);
 const sky=skyTexture(),skyFinish=new T.MeshLambertMaterial({color:'#000',emissive:'#ffffff',emissiveMap:sky});skyFinish.userData.keepsLight=true;
 const rain=new T.Mesh(new T.PlaneGeometry(9,6),skyFinish);rain.position.set(wx,wy,minZ-1.4);rain.name='room-rain';root.add(rain);

 part('bed');
 // Bed in the back left corner, head against the wall.
 const bed={x0:minX,x1:minX+2.25,z0:minZ,z1:minZ+3};
 const bx=(bed.x0+bed.x1)/2,bz=(bed.z0+bed.z1)/2;
 box(root,bed.x1-bed.x0,.36,bed.z1-bed.z0,wood,bx,.26,bz);
 box(root,bed.x1-bed.x0-.08,.24,bed.z1-bed.z0-.12,sheet,bx,.56,bz+.04);
 box(root,bed.x1-bed.x0+.04,.2,1.75,cloth,bx,.66,bed.z1-.88);
 // Two pale bands across the quilt, a folded throw and a second pillow.
 for(const z of [bed.z1-.5,bed.z1-.72])box(root,bed.x1-bed.x0+.06,.205,.1,M({color:'#e7d3a6'}),bx,.66,z);
 box(root,bed.x1-bed.x0+.06,.1,.4,M({color:'#e9b44c'}),bx,.81,bed.z1-.3);
 box(root,.6,.14,.36,M({color:'#e9b44c'}),bx+.45,.86,bed.z0+.55).rotation.y=-.15;
 box(root,bed.x1-bed.x0-.4,.16,.5,sheet,bx,.74,bed.z0+.45);
 box(root,bed.x1-bed.x0,1.15,.1,wood,bx,.58,bed.z0+.05);
 for(const x of [bed.x0+.06,bed.x1-.06])box(root,.1,.18,.1,dark,x,.06,bed.z1-.05);
 part('nightstand');
 // A night stand by the bed with a small lamp: by night, with the monitor,
 // the room's only light.
 const stand={x:bed.x1+.4,z:minZ+.34};
 box(root,.56,.56,.5,wood,stand.x,.28,stand.z);box(root,.4,.03,.02,trim,stand.x,.4,stand.z+.26);
 cylinder(root,.1,.04,metal,stand.x,.58,stand.z);art.rod(root,[stand.x,.6,stand.z],[stand.x,.92,stand.z],.016,metal);
 const shadeFinish=new T.MeshLambertMaterial({color:'#f3dfb4',emissive:'#ffc46b',emissiveIntensity:.08,side:T.DoubleSide});shadeFinish.userData.keepsLight=true;
 const shade=new T.Mesh(new T.CylinderGeometry(.11,.18,.22,16,1,true),shadeFinish);shade.position.set(stand.x,.98,stand.z);shade.name='room-lamp-shade';shade.userData.dynamic=true;root.add(shade);
 const LAMP=new T.Vector3(stand.x,1.02,stand.z+.12);
 part('clock');
 // A clock above the bed on the left wall.
 const clock=cylinder(root,.32,.06,trim,minX+.04,2.75,bz+.4);clock.rotation.z=Math.PI/2;
 box(root,.03,.22,.03,dark,minX+.1,2.82,bz+.4);box(root,.03,.03,.16,dark,minX+.1,2.75,bz+.47);

 part('desk');
 // Desk against the back wall, right of the robot: an old beige computer and,
 // as its only peripheral, a box with two giant buttons, red and blue.
 const desk={x0:1.75,x1:4.65,z0:minZ,z1:minZ+1.4,top:.92};
 const dx=(desk.x0+desk.x1)/2,dz=(desk.z0+desk.z1)/2,top=desk.top+.035;
 // A warm top on a light panel leg and a pedestal with two drawers.
 const deskTop=M({color:'#c08a5a'}),drawer=M({color:'#6b4430'}),under=desk.top-.035;
 box(root,desk.x1-desk.x0,.07,desk.z1-desk.z0,deskTop,dx,desk.top,dz);
 box(root,desk.x1-desk.x0,.025,.02,dark,dx,desk.top-.02,desk.z1+.005);
 box(root,.06,under,desk.z1-desk.z0-.12,trim,desk.x0+.08,under/2,dz);
 const ped={x:desk.x1-.43,w:.8};
 box(root,ped.w,under,desk.z1-desk.z0-.08,trim,ped.x,under/2,dz-.02);
 for(const [y,h] of [[.27,.4],[.68,.34]]){box(root,ped.w-.1,h,.02,drawer,ped.x,y,desk.z1-.09);box(root,.24,.025,.03,metal,ped.x,y+h/2-.08,desk.z1-.065);}
 const beige=M({color:'#d9cfb4'}),plastic=M({color:'#2b2d31'}),plasticDark=plastic;
 box(root,.5,.05,.45,beige,CRT.x,top+.025,-3.05);
 box(root,.92,.8,.62,beige,CRT.x,top+.45,-3.05);box(root,.6,.56,.42,beige,CRT.x,top+.42,-3.55);
 box(root,.76,.59,.012,plastic,CRT.x,CRT.y,CRT.z-.008);
 box(root,.05,.03,.01,M({color:'#3dff7a',emissive:'#1fbf4f',flat:true}),CRT.x+.36,top+.14,CRT.z);
 part('computer');
 // The screen keeps its own plain material: it glows the same with or
 // and the story game draws on it.
 // It shines by itself by night too (no night tint), with a soft blue halo
 // spilling onto the case and the wall behind.
 const crt=new T.Mesh(new T.PlaneGeometry(CRT.width,CRT.height),new T.MeshBasicMaterial({map:idleScreen(),toneMapped:false,fog:false}));crt.material.userData.keepsLight=true;
 const halo=new T.Mesh(new T.PlaneGeometry(CRT.width*2.4,CRT.height*2.6),new T.MeshBasicMaterial({map:softPatch({inset:.27,blur:14,hole:[1/2.4,1/2.6]}),color:'#5d7bff',transparent:true,opacity:0,blending:T.AdditiveBlending,depthWrite:false,fog:false,toneMapped:false}));
 halo.material.userData.keepsLight=true;halo.position.set(CRT.x,CRT.y,CRT.z+.004);halo.name='room-crt-backlight';halo.userData.dynamic=true;halo.renderOrder=3;halo.visible=false;root.add(halo);
 crt.position.set(CRT.x,CRT.y,CRT.z);crt.name='room-crt-screen';crt.userData.dynamic=true;root.add(crt);
 box(root,.76,.09,.3,plastic,CRT.x,top+.045,PADS.z);art.rod(root,[CRT.x,top+.03,PADS.z-.15],[CRT.x,top+.02,-2.76],.012,plastic);
 const pads={};
 for(const [side,color,glow] of [['red','#e0283a','#6a0812'],['blue','#2a62e8','#0c2470']]){
  cylinder(root,PADS.radius+.025,.02,plastic,PADS[side],top+.1,PADS.z);
  const pad=cylinder(root,PADS.radius,.07,M({color,emissive:glow}),PADS[side],PADS.y,PADS.z);
  pad.name=`room-button-${side}`;pad.userData.dynamic=true;pad.userData.rest=PADS.y;pads[side]=pad;
 }
 part('chair');
 // Chair pushed aside, out of the way of the screen.
 const chair=new T.Group();chair.position.set(4.35,0,-1.55);chair.rotation.y=-.55;root.add(chair);
 // A swivel chair: cushioned seat and back on a column and a five-arm base.
 const shell=M({color:'#eeeae2'}),cushion=M({color:'#c9d65a'});
 cylinder(chair,.3,.07,shell,0,.47,0);cylinder(chair,.27,.06,cushion,0,.53,0);
 box(chair,.54,.46,.06,shell,0,.86,.27).rotation.x=-.12;box(chair,.46,.36,.03,cushion,0,.86,.235).rotation.x=-.12;
 art.rod(chair,[0,.5,.24],[0,.64,.27],.025,metal);
 art.rod(chair,[0,.1,0],[0,.45,0],.03,metal);
 for(let i=0;i<5;i++){const a=i*Math.PI*2/5,x=Math.sin(a)*.3,z=Math.cos(a)*.3;art.rod(chair,[0,.1,0],[x,.06,z],.018,metal);art.sphere(chair,.035,plasticDark,x,.035,z);}

 // Shelf with books, a wardrobe and a door on the right wall; a rug.
 part('shelf-right');
 box(root,.32,.05,2.6,wood,maxX-.16,1.6,1.3);box(root,.32,.05,2.6,wood,maxX-.16,2.3,1.3);
 const spines=[M({color:'#a8473b'}),M({color:'#3f6f8f'}),M({color:'#c9a74a'}),M({color:'#5e8a4f'})];
 for(let i=0;i<14;i++){const h=.38+((i*37)%11)/40;box(root,.24,h,.1,spines[i%4],maxX-.18,1.62+h/2,.15+i*.17);}
 part('wardrobe');
 box(root,1.1,3.1,2.1,wood,maxX-.55,1.55,4.6);box(root,.02,2.9,.02,dark,maxX-1.11,1.55,4.6);
 box(root,1.18,.08,2.2,dark,maxX-.57,3.14,4.6);box(root,1.12,.12,2.12,dark,maxX-.55,.06,4.6);
 for(const z of [4.45,4.75])box(root,.03,.34,.03,metal,maxX-1.13,1.6,z);
 part('door');
 box(root,.06,2.3,1.1,M({color:'#b98a5c'}),maxX-.02,1.15,6.9);art.sphere(root,.045,metal,maxX-.09,1.1,6.5);
 for(const z of [6.32,7.48])box(root,.06,2.42,.08,trim,maxX-.04,1.21,z);box(root,.06,.08,1.24,trim,maxX-.04,2.38,6.9);
 part('rug');
 box(root,4.2,.03,3.2,rug,0,.015,.9);
 part('pendant');
 // Ceiling light.
 // A dome pendant over the rug.
 art.rod(root,[0,height,2.6],[0,height-.7,2.6],.008,metal);cylinder(root,.07,.05,metal,0,height-.02,2.6);
 const dome=new T.Mesh(new T.CylinderGeometry(.06,.38,.3,24,1,true),M({color:'#2f4a3a'}));dome.position.set(0,height-.84,2.6);root.add(dome);
 const domeIn=new T.Mesh(new T.CylinderGeometry(.059,.375,.29,24,1,true),new T.MeshLambertMaterial({color:'#f3e6c8',emissive:'#7a6a48',side:T.BackSide}));domeIn.position.copy(dome.position);root.add(domeIn);
 art.sphere(root,.08,lampGlow,0,height-.95,2.6);
 part(null);
 // Sunlight through the window (day only).
 // No light volume in the air (it cut through the robot): a soft warm patch
 // on the floor and a glow on the wall around the window.
 const printFinish=new T.MeshBasicMaterial({map:softPatch({bars:true}),color:'#ffd49a',transparent:true,opacity:.7,side:T.DoubleSide,blending:T.AdditiveBlending,depthWrite:false,fog:false,polygonOffset:true,polygonOffsetFactor:-2});printFinish.userData.keepsLight=true;
 const printMesh=new T.Mesh(sunPrintGeometry(win,minZ,new T.Vector3(.2,-.6,1)),printFinish);printMesh.name='room-sun-print';printMesh.renderOrder=1;root.add(printMesh);
 const glowFinish=new T.MeshBasicMaterial({map:softPatch({inset:.3,blur:14}),color:'#fff0d0',transparent:true,opacity:.45,blending:T.AdditiveBlending,depthWrite:false,fog:false});glowFinish.userData.keepsLight=true;
 const glowMesh=new T.Mesh(new T.PlaneGeometry((win.x1-win.x0)*1.9,(win.y1-win.y0)*1.9),glowFinish);glowMesh.position.set((win.x0+win.x1)/2,(win.y0+win.y1)/2,minZ+.02);glowMesh.name='room-sun-glow';glowMesh.renderOrder=1;root.add(glowMesh);

 part('wall-panels');
 // ---- Details that make it someone's room ----
 // Two-tone walls: dark wood wainscot with a rail below, warm boards with
 // battens above.
 const panel=M({color:'#5e4130'}),batten=M({color:'#c4a67d'}),upper=1.05;
 box(root,w,1,.03,panel,cx,.5,minZ+.015);box(root,w,.05,.06,trim,cx,1.02,minZ+.03);
 box(root,.03,1,d,panel,minX+.015,.5,cz);box(root,.06,.05,d,trim,minX+.03,1.02,cz);
 box(root,.03,1,d,panel,maxX-.015,.5,cz);box(root,.06,.05,d,trim,maxX-.03,1.02,cz);
 for(let x=minX+.45;x<maxX-.2;x+=.6)if(x<win.x0-.85||x>win.x1+.85)box(root,.05,height-upper,.025,batten,x,(upper+height)/2,minZ+.0125);
 for(let z=minZ+.45;z<maxZ-.2;z+=.6){box(root,.025,height-upper,.05,batten,minX+.0125,(upper+height)/2,z);if(z<6.2||z>7.6)box(root,.025,height-upper,.05,batten,maxX-.0125,(upper+height)/2,z);}
 part('curtains');
 // Curtains on a rod, gathered at each side of the window.
 const curtain=M({color:'#d79b52'}),curtainShade=M({color:'#b97a3a'});
 art.rod(root,[win.x0-.75,win.y1+.32,minZ+.16],[win.x1+.75,win.y1+.32,minZ+.16],.02,metal);
 for(const sign of [-1,1]){
  const edge=sign<0?win.x0:win.x1;
  for(let i=0;i<4;i++){const x=edge+sign*(.06+i*.13),drop=win.y1+.3-(win.y0-.2);box(root,.13,drop,.05,i%2?curtainShade:curtain,x,win.y0-.2+drop/2,minZ+.14+(i%2)*.04);}
  cylinder(root,.035,.06,metal,edge+sign*.72,win.y1+.32,minZ+.16);
 }
 part('plant-sill');
 // A pot of herbs on the sill and a tall plant in the corner.
 const pot=M({color:'#b9653f'}),leaf=M({color:'#4f8a4a',flat:true}),leafDark=M({color:'#3a6b3b',flat:true});
 cylinder(root,.08,.14,pot,win.x1-.32,win.y0+.05,minZ+.16,.1);
 for(const [x,z,r] of [[0,0,.09],[.06,.03,.07],[-.05,.02,.07]])art.sphere(root,r,leaf,win.x1-.32+x,win.y0+.2,minZ+.16+z,[1,1.3,1]);
 part('plant-corner');
 const corner={x:-2.15,z:minZ+.45};
 cylinder(root,.2,.46,pot,corner.x,.23,corner.z,.26);
 art.rod(root,[corner.x,.4,corner.z],[corner.x+.05,1.25,corner.z+.04],.025,dark);
 for(const [x,y,z,r,f] of [[0,1.35,0,.32,leaf],[.22,1.05,.1,.26,leafDark],[-.2,1.15,-.05,.25,leafDark],[.05,1.6,.05,.22,leaf],[-.1,.85,.12,.2,leaf]])art.sphere(root,r,f,corner.x+x,y,corner.z+z,[1,.8,1]);
 part('wall-art');
 // A poster above the desk and two framed prints above the bed.
 const frame=M({color:'#2c2420'});
 box(root,.98,1.28,.04,frame,CRT.x,2.85,minZ+.02);
 const poster=new T.Mesh(new T.PlaneGeometry(.9,1.2),M({map:posterTexture()}));poster.position.set(CRT.x,2.85,minZ+.045);poster.name='room-poster';root.add(poster);
 const prints=printTexture();
 for(const [i,x] of [[0,bx-.5],[1,bx+.5]]){
  box(root,.7,.42,.04,frame,x,2.05,minZ+.02);
  const geometry=new T.PlaneGeometry(.6,.32),uv=geometry.attributes.uv;for(let k=0;k<uv.count;k++)uv.setX(k,(uv.getX(k)+i)/2);
  const picture=new T.Mesh(geometry,M({map:prints}));picture.position.set(x,2.05,minZ+.045);root.add(picture);
 }
 part('desk-items');
 // On the desk: a stack of books and a mug; on the high shelf, a plant and a globe.
 for(const [h,i,color] of [[.07,0,'#3f6f8f'],[.06,1,'#c9a74a'],[.08,2,'#a8473b']])box(root,.36-i*.03,h,.26-i*.02,M({color}),desk.x0+.32,top+.03+[0,.07,.13][i]+h/2-.03,minZ+.35).rotation.y=i*.18;
 const mug=M({color:'#e9e3d6'});cylinder(root,.05,.11,mug,desk.x0+.4,top+.055,desk.z1-.3);box(root,.02,.06,.04,mug,desk.x0+.46,top+.06,desk.z1-.3);
 part('shelf-right');
 cylinder(root,.07,.12,pot,maxX-.18,2.385,.45,.08);art.sphere(root,.12,leaf,maxX-.18,2.53,.45,[1,1.2,1]);
 cylinder(root,.05,.04,dark,maxX-.18,2.345,1.6);art.rod(root,[maxX-.18,2.36,1.6],[maxX-.18,2.48,1.6],.008,metal);art.sphere(root,.13,M({color:'#4f8fc0'}),maxX-.18,2.6,1.6);
 part('rug');
 // A rug with a light border and two stripes.
 box(root,4.6,.02,3.6,M({color:'#e7d3a6'}),0,.01,.9);
 for(const z of [-.2,2])box(root,4.2,.006,.12,M({color:'#e9b44c'}),0,.033,z);
 part('chest');
  // A low chest of drawers on the left wall, with a shelf and two posters above.
 const chest={x:minX+.29,z:1.7,len:2.2,h:.72};
 box(root,.56,chest.h,chest.len,drawer,chest.x,chest.h/2,chest.z);box(root,.62,.045,chest.len+.06,deskTop,chest.x+.02,chest.h+.02,chest.z);
 for(const z of [-.73,0,.73]){box(root,.02,.5,.66,M({color:'#87593c'}),chest.x+.29,.38,chest.z+z);box(root,.03,.025,.2,metal,chest.x+.31,.52,chest.z+z);}
 const chestTop=chest.h+.045;
 cylinder(root,.1,.18,pot,chest.x,chestTop+.09,chest.z+.85,.12);for(const [y,z,r] of [[.3,0,.13],[.26,.08,.1],[.34,-.06,.09]])art.sphere(root,r,leafDark,chest.x,chestTop+y,chest.z+.85+z,[1,1.2,1]);
 part('chest-items');
 // A record player and a few records leaning.
 box(root,.42,.1,.36,M({color:'#2c2420'}),chest.x,chestTop+.05,chest.z+.15);cylinder(root,.15,.012,dark,chest.x,chestTop+.106,chest.z+.15);cylinder(root,.04,.014,M({color:'#e04a3a'}),chest.x,chestTop+.11,chest.z+.15);
 box(root,.34,.03,.3,M({color:'#3f6f8f'}),chest.x,chestTop+.015,chest.z-.55).rotation.y=.2;box(root,.3,.03,.26,M({color:'#e9b44c'}),chest.x,chestTop+.045,chest.z-.55).rotation.y=-.1;
 part('shelf-left');
 box(root,.28,.04,1.7,wood,minX+.14,1.78,chest.z);
 const spineColors=['#a8473b','#3f6f8f','#c9a74a','#5e8a4f','#7a5a9a','#d07a4a'];
 for(let i=0;i<9;i++){const h=.22+((i*29)%7)/40;box(root,.2,h,.07,M({color:spineColors[i%6]}),minX+.13,1.8+h/2,chest.z-.75+i*.085);}
 box(root,.2,.2,.03,frame,minX+.13,1.9,chest.z+.35).rotation.x=-.15;
 part('wall-art');
 // Posters: a rocket over the chest, the code poster by the door.
 for(const [kind,x,z,rot] of [['rocket',minX+.03,chest.z-.5,Math.PI/2],['wave',minX+.03,chest.z+.55,Math.PI/2],['code',maxX-.03,3.08,-Math.PI/2]]){
  const art2=new T.Group();art2.position.set(x,2.65,z);art2.rotation.y=rot;root.add(art2);
  box(art2,.66,.88,.03,frame,0,0,0);const face=new T.Mesh(new T.PlaneGeometry(.58,.8),M({map:wallArt(kind)}));face.position.z=.02;art2.add(face);
 }
 part('beanbag');
 // A bean bag at the edge of the rug, with books dropped beside it.
 const bean={x:-2.45,z:1.75};
 art.sphere(root,.55,M({color:'#e57a5a'}),bean.x,.32,bean.z,[1,.6,1]);art.sphere(root,.4,M({color:'#ec8c6c'}),bean.x+.05,.52,bean.z-.05,[1,.45,1]);
 box(root,.3,.05,.22,M({color:'#3f6f8f'}),bean.x+.75,.025,bean.z+.4).rotation.y=.5;box(root,.26,.04,.2,M({color:'#a8473b'}),bean.x+.78,.07,bean.z+.42).rotation.y=.2;
 part('floor-books');
 // An open book on the floor.
 for(const sign of [-1,1]){const page=box(root,.17,.02,.24,sheet,bean.x+.55+sign*.085,.02,bean.z-.6);page.rotation.z=sign*.1;}
 box(root,.36,.012,.26,M({color:'#5e8a4f'}),bean.x+.55,.006,bean.z-.6);
 // A pile of books by the foot of the bed.
 for(let i=0;i<4;i++)box(root,.34-i*.03,.07,.25,M({color:spineColors[(i+2)%6]}),bed.x1+.3,.035+i*.07,bed.z1+.25).rotation.y=i*.25-.3;
 part('desk-lamp');
 // A desk lamp and a bin by the desk.
 const lampBase=new T.Vector3(desk.x0+.28,top,minZ+.8);
 cylinder(root,.08,.03,metal,lampBase.x,top+.015,lampBase.z);
 art.rod(root,[lampBase.x,top+.03,lampBase.z],[lampBase.x+.02,top+.42,lampBase.z-.14],.012,metal);
 art.rod(root,[lampBase.x+.02,top+.42,lampBase.z-.14],[lampBase.x+.24,top+.5,lampBase.z+.1],.012,metal);
 const head=new T.Mesh(new T.CylinderGeometry(.03,.075,.12,16),M({color:'#e9e3d6'}));head.position.set(lampBase.x+.28,top+.46,lampBase.z+.14);head.rotation.x=.5;root.add(head);
 part('bin');
 cylinder(root,.14,.34,M({color:'#4f9a4a'}),desk.x0-.2,.17,minZ+.35,.16);
 part('plant-wardrobe');
 // A plant trailing over the top of the wardrobe.
 cylinder(root,.12,.16,pot,maxX-.55,3.26,4.2,.14);
 for(const [i,[x,y,z]] of [[.55,3.36,0],[.75,3.3,.12],[.95,3.24,-.08],[1.16,3.08,.05],[1.18,2.88,-.04],[1.18,2.68,.08],[1.18,2.5,-.02]].entries())art.sphere(root,.08,i%2?leaf:leafDark,maxX-x,y,4.2+z);
 part('plant-snake');
 // A snake plant by the door.
 cylinder(root,.15,.3,pot,maxX-.35,.15,7.95,.17);
 for(let i=0;i<5;i++){const a=i*1.26,blade=new T.Mesh(new T.ConeGeometry(.05,.75-(i%2)*.15,4),leafDark);blade.position.set(maxX-.35+Math.sin(a)*.05,.62,7.95+Math.cos(a)*.05);blade.rotation.set(Math.cos(a)*.12,a,Math.sin(a)*.12);root.add(blade);}

 root=base;
 await loadModels(base);
 const steam=coffeeSteam();base.add(steam);
 bakeFinishes(root);
 let near=false,steamTime=0;
 return {
  navigation:{minX:minX+.15,maxX:maxX-.15,minZ:minZ+.15,maxZ:maxZ-.15,ceiling:height-.35,obstacles:[
   {minX:bed.x0,maxX:bed.x1+.05,minZ:bed.z0,maxZ:bed.z1+.05},
   {minX:stand.x-.32,maxX:stand.x+.32,minZ,maxZ:stand.z+.3},
   {minX:desk.x0,maxX:desk.x1,minZ:desk.z0,maxZ:desk.z1},
   {x:4.35,z:-1.55,radius:.42},
   {minX:maxX-1.1,maxX,minZ:3.55,maxZ:5.65},
   {minX:maxX-.34,maxX,minZ:0,maxZ:2.6},
   {x:corner.x,z:corner.z,radius:.42},
   {minX,maxX:minX+.62,minZ:chest.z-chest.len/2,maxZ:chest.z+chest.len/2},
   {x:bean.x,z:bean.z,radius:.6,low:true},
   {x:bed.x1+.3,z:bed.z1+.25,radius:.25,low:true},
   {x:desk.x0-.2,z:minZ+.35,radius:.2,low:true},
   {x:maxX-.35,z:7.95,radius:.25,low:true},
  ]},
  groundHeight:()=>0,
  interactions:[{id:'story',position:COMPUTER,radius:2.05,marker:{y:2.25,size:.75}}],game:'story',
  // The arrow over the computer prints with the room, so it switches with it.
  markerMaterial:M({color:'#ffc928',emissive:'#7a5200',flat:true}),
  // While the robot is close the buttons breathe and the cursor blinks faster.
  highlight(id){near=id==='story';},
  // Night: only the bedside lamp and the monitor light the room; the window
  // shows the night sky. Day: the sun pours in through the window.
  night:{
   look:{sky:.1,skyColor:'#51608f',ground:'#07080d',sun:'#7f97ff',key:.28,fill:.1,rim:.55,exposure:1.25},
   tint:'#141a2c',emissive:.03,
   lights:[
    {position:LAMP,color:'#ffae5c',distance:9,intensity:n=>n*7},
    {position:new T.Vector3(CRT.x,CRT.y,CRT.z+.4),color:'#6c76ff',distance:6,intensity:(n,t)=>n*(2.6+.25*Math.sin(t*9)+.15*Math.sin(t*23))},
   ],
  },
  setNight(n){
   sky.userData.setNight(n);
   const shade=root.getObjectByName('room-lamp-shade'),glow=root.getObjectByName('room-sun-glow'),print=root.getObjectByName('room-sun-print'),backlight=root.getObjectByName('room-crt-backlight');
   if(shade)shade.material.emissiveIntensity=.08+n*2.2;
   for(const [mesh,peak] of [[glow,.45],[print,.7]])if(mesh){mesh.material.opacity=peak*(1-n);mesh.visible=n<.995;}
   if(backlight){backlight.material.opacity=.55*n;backlight.visible=n>.005;}
   setSteam(steam,steamTime,.8-.3*n);
  },
  tick(time){crt.material.map.userData.paint?.(Math.floor(time*(near?4:2))%2===0,near);for(const pad of Object.values(pads))pad.material.emissiveIntensity=near?1.6+Math.sin(time*3)*.6:1;steamTime=time;setSteam(steam,time);},
 };
}
