import * as T from '../vendor/three.module.min.js';

// What moves on the desk of the old computer: the screen between games, the
// halo it throws by night and the steam over the cafezinho.

// A blurred patch of light, with a sharp hole in it where asked.
export function softPatch({size=128,inset=.22,blur=10,hole=null}={}){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=size;const ctx=canvas.getContext('2d');
 const draw=document.createElement('canvas');draw.width=draw.height=size;const d=draw.getContext('2d');
 const edge=size*inset;d.fillStyle='#fff';d.fillRect(edge,edge,size-2*edge,size-2*edge);
 ctx.filter=`blur(${blur}px)`;ctx.drawImage(draw,0,0);
 // A sharp hole keeps whatever lies under the middle untouched (a screen).
 if(hole){ctx.filter='none';ctx.globalCompositeOperation='destination-out';ctx.fillRect(size*(1-hole[0])/2,size*(1-hole[1])/2,size*hole[0],size*hole[1]);}
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;return map;
}

// The old computer's screen between games: a blue BASIC prompt with a
// blinking cursor. The story game swaps this texture for its own while it runs.
export function idleScreen(){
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
