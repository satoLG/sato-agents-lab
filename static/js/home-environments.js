import * as T from '../vendor/three.module.min.js';
import {createExteriorFade} from './lab-chamber-materials.js';
import {batchStatic} from './lab-batch.js';
import {pixelateTextures} from './retro-textures.js';
import {asciify,createAsciiKit} from './ascii-material.js';
import {addSeeThrough} from './see-through.js';

// How the lab and the forest print with the ASCII art setting on: how
// strongly light turns into dense glyphs and how bright the text is (it keeps
// each surface's own colour). Their skies become code rain, like the room's window.
const ASCII_LOOKS={lab:{tone:.8,boost:1.4},forest:{tone:1.3,boost:2.4}};

// Small cube faces form a real skybox, with a continuous horizon on every side.
function createSkybox(kind){
 const size=kind==='room'?4:128,faces=[];
 const tones={lab:['#e1e6e9','#f4f5f5','#cbd2d7'],forest:['#428ecb','#a8c8cf','#a8c8cf'],room:['#010302','#010302','#010302']}[kind];
 const zenith=new T.Color(tones[0]),horizon=new T.Color(tones[1]),ground=new T.Color(tones[2]);
 const cloud=new T.Color('#ffffff'),color=new T.Color(),direction=new T.Vector3();
 for(let face=0;face<6;face++){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=size;const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(size,size);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const u=2*(x+.5)/size-1,v=1-2*(y+.5)/size;
   if(face===0)direction.set(1,v,-u);else if(face===1)direction.set(-1,v,u);else if(face===2)direction.set(u,1,-v);else if(face===3)direction.set(u,-1,v);else if(face===4)direction.set(u,v,1);else direction.set(-u,v,-1);
   direction.normalize();const h=direction.y;color.copy(horizon).lerp(h>0?zenith:ground,Math.min(1,Math.abs(h)*(kind==='lab'?1.35:2.35)));
   if(kind==='forest'&&h>0){
    const cloudBand=Math.exp(-Math.pow((h-.32)/.15,2)),wisps=Math.sin(direction.x*15+direction.z*5)+Math.sin(direction.z*19-direction.x*9)+Math.sin(direction.x*35+direction.z*27)*.35;
    color.lerp(cloud,cloudBand*T.MathUtils.smoothstep(wisps,-.1,1.5)*.72);
   }
   color.convertLinearToSRGB();const i=(y*size+x)*4;pixels.data[i]=color.r*255;pixels.data[i+1]=color.g*255;pixels.data[i+2]=color.b*255;pixels.data[i+3]=255;
  }
  ctx.putImageData(pixels,0,0);faces.push(canvas);
 }
 // An enclosing cube fills an orthographic view as well as a perspective one.
 const materials=faces.map(canvas=>{const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.magFilter=T.NearestFilter;return new T.MeshBasicMaterial({map,side:T.BackSide,depthWrite:false,toneMapped:false,fog:false});});
 const sky=new T.Mesh(new T.BoxGeometry(140,140,140),materials);sky.name=`${kind}-skybox`;sky.renderOrder=-10;sky.visible=false;return sky;
}
// A big arrow hovers over whatever starts the scenario's game, bobbing and
// turning, so the game is found inside the scene (no menu button). A scenario
// with its own look (the room's ASCII art) hands over the arrow's finish.
function createMarker({x,y,z},size,finish){
 const material=finish||new T.MeshStandardMaterial({color:'#ffc928',emissive:'#7a5200',roughness:.45,flatShading:true}),group=new T.Group();
 const head=new T.Mesh(new T.ConeGeometry(.34,.5,4),material);head.rotation.x=Math.PI;head.position.y=.25;
 const shaft=new T.Mesh(new T.BoxGeometry(.2,.55,.2),material);shaft.position.y=.76;
 for(const m of [head,shaft]){m.userData.dynamic=true;group.add(m);}
 group.name='game-marker';group.scale.setScalar(size);group.userData.base=new T.Vector3(x,y,z);group.position.copy(group.userData.base);return group;
}
// Each scenario's own module loads only when it is first chosen; the default
// room is built at start. Reuse the lab's finishes, garden assets and existing forest-floor photograph.
export async function createMiniEnvironment(kind,art,{ascii=false}={}){
 const root=new T.Group();root.name=`companion-${kind}`;
 let nature=null;
 if(kind==='lab'){
  const {createHomeLaboratory}=await import('./home-laboratory.js');nature=createHomeLaboratory(root,art);
 }else if(kind==='forest'){
  const {createHomeForest}=await import('./home-forest.js');nature=await createHomeForest(root,art);
 }else if(kind==='room'){
  const {createHomeRoom}=await import('./home-room.js');nature=createHomeRoom(root,art,{ascii});
 }
 const markers=(nature?.interactions||[]).filter(item=>item.marker).map(item=>{const m=createMarker({x:item.position.x,y:item.marker.y,z:item.position.z},item.marker.size||1,nature.markerMaterial);root.add(m);return m;});
 batchStatic(root);
 // Hard, chunky texels on every surface before the first upload.
 pixelateTextures(root,64);
 // The room draws its own ASCII finishes; the others are printed afterwards,
 // before the exterior fade copies them, so the fade wraps the art too.
 const look=ASCII_LOOKS[kind],kit=look?createAsciiKit({ascii}):null;
 if(kit)asciify(root,kit,look);
 const fade=createExteriorFade(root);fade(1);
 // The fade's copies belong to this scenario, so the see-through window
 // around the companion can be added to them in place.
 addSeeThrough(root);
 const skybox=createSkybox(kind);
 if(kit)asciify(skybox,kit,{rain:true,boost:1.3});
 const printer=kit||nature;
 return {root,skybox,navigation:nature?.navigation,groundHeight:nature?.groundHeight,interactions:nature?.interactions||[],game:nature?.game||null,
  setPixelScale(scale,width,height){nature?.setPixelScale?.(scale,width,height);kit?.setPixelScale(scale,width,height);},
  setAscii(on,options){printer?.setAscii?.(on,options);},get asciiLevel(){return kit?kit.level:(nature?.asciiLevel||0);},
  highlight(id){nature?.highlight?.(id);},tick(t){nature?.tick?.(t);kit?.tick(t);for(const m of markers){m.position.y=m.userData.base.y+Math.sin(t*2.6)*.16*m.scale.y;m.rotation.y=t*1.4;}},showMarkers(show){for(const m of markers)m.visible=show;},setLevel(level){fade(1-level);skybox.visible=level>.002;skybox.material.forEach(material=>material.color.setScalar(level));}};
}
