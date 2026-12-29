import * as T from '../vendor/three.module.min.js';
import {glassPicture} from './crt-glass.js';
import {drawText} from './pixel-font.js';

// What moves on the desk of the old computer: the screen between games and
// the steam over the cafezinho.

// The old computer's screen between games: a blue BASIC prompt with a
// blinking cursor. The story game swaps this texture for its own while it runs.
export function idleScreen(){
 const canvas=document.createElement('canvas');canvas.width=288;canvas.height=216;const ctx=canvas.getContext('2d');
 const map=glassPicture(canvas);
 let shown=null;
 map.userData.paint=(cursor,bright)=>{const key=`${cursor}${bright}`;if(key===shown)return;shown=key;
  ctx.fillStyle=bright?'#3c3cff':'#2a2ad0';ctx.fillRect(0,0,288,216);ctx.fillStyle='#0d0d7a';ctx.fillRect(16,12,256,192);
  // Twice the size of the story's letters: it is read from across the room.
  ctx.fillStyle='#b4b4ff';drawText(ctx,'SATO-80 BASIC V2',30,26,2);drawText(ctx,'64K RAM SYSTEM',30,46,2);
  drawText(ctx,'READY.',30,80,2);drawText(ctx,'LOAD "CODIGO-FONTE"',30,100,2);if(cursor)ctx.fillRect(30,120,10,14);
  map.needsUpdate=true;};
 map.userData.paint(true,false);return map;
}

// Steam over the cafezinho: two crossed planes with soft wisps that drift up
// through a fade at both ends. The wisps scroll, the fade stays; without
// motion they hold still.
export function coffeeSteam(){
 const canvas=document.createElement('canvas');canvas.width=32;canvas.height=128;const ctx=canvas.getContext('2d');
 for(const [x0,phase,width] of [[11,0,5],[20,2.1,4],[15,4.2,3.5]])for(let y=0;y<128;y+=2){
  const x=x0+3.2*Math.sin(y/128*Math.PI*4+phase),dot=ctx.createRadialGradient(x,y,0,x,y,width);
  dot.addColorStop(0,'rgba(255,255,255,.16)');dot.addColorStop(1,'rgba(255,255,255,0)');ctx.fillStyle=dot;ctx.fillRect(x-width,y-width,width*2,width*2);
 }
 const wisps=new T.CanvasTexture(canvas);wisps.wrapS=wisps.wrapT=T.RepeatWrapping;wisps.userData.keepDetail=true;
 const fadeCanvas=document.createElement('canvas');fadeCanvas.width=1;fadeCanvas.height=64;const f=fadeCanvas.getContext('2d'),g=f.createLinearGradient(0,64,0,0);
 g.addColorStop(0,'#000');g.addColorStop(.2,'#fff');g.addColorStop(.55,'#aaa');g.addColorStop(1,'#000');f.fillStyle=g;f.fillRect(0,0,1,64);
 const fade=new T.CanvasTexture(fadeCanvas);fade.userData.keepDetail=true;
 const finish=new T.MeshBasicMaterial({map:wisps,alphaMap:fade,transparent:true,opacity:.6,depthWrite:false,side:T.DoubleSide});finish.userData.keepsLight=true;
 const meshes=[0,Math.PI/2].map((turn,i)=>{const mesh=new T.Mesh(new T.PlaneGeometry(.1,.22),finish);mesh.rotation.y=turn+.4;mesh.name=i?'room-coffee-steam-2':'room-coffee-steam';mesh.userData.dynamic=true;mesh.renderOrder=2;return mesh;});
 const still=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;
 return {meshes,tick(time){if(still?.matches)return;wisps.offset.set(.08*Math.sin(time*.7),-time*.09);}};
}
