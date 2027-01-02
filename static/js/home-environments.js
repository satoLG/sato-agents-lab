import * as T from '../vendor/three.module.min.js';
import {createExteriorFade} from './lab-chamber-materials.js';
import {batchStatic} from './lab-batch.js';
import {pixelateTextures} from './retro-textures.js';
import {addSeeThrough} from './see-through.js';
import {addNight} from './scene-night.js';
import {SCENE_SCALE,inWorld,navigationInWorld} from './scene-scale.js';

// Small cube faces form a real skybox, with a continuous horizon on every side.
function createSkybox(kind){
 const size=128,faces=[];
 const tones={lab:['#e1e6e9','#f4f5f5','#cbd2d7'],forest:['#7fc0e6','#b3d6cf','#b3d6cf']}[kind];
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
// Beams, flames and halos add light and nothing else. By default three also
// raises the alpha of what lies behind them, which is where the anime look
// keeps the robot's pieces (anime-look.js): under a sunbeam it lost its ink.
// Behind a scenario there is always its sky, so that alpha is never needed.
function lightOnly(root){
 root.traverse(o=>{for(const m of [o.material||[]].flat())if(m.blending===T.AdditiveBlending&&!m.premultipliedAlpha)Object.assign(m,{blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor});});
}
// Trunks, posts and boulders, found by the square they stand in.
function roundThings(obstacles,margin=.3,size=4){
 const cells=new Map(),key=(i,j)=>i*4099+j,{floor}=Math;
 for(const o of obstacles){if(!o.radius)continue;const r=o.radius+margin;for(let i=floor((o.x-r)/size);i<=floor((o.x+r)/size);i++)for(let j=floor((o.z-r)/size);j<=floor((o.z+r)/size);j++){const k=key(i,j);if(!cells.has(k))cells.set(k,[]);cells.get(k).push(o);}}
 return (x,y,z)=>!!cells.get(key(floor(x/size),floor(z/size)))?.some(o=>Math.hypot(x-o.x,z-o.z)<o.radius+margin&&(o.top===undefined||y<o.top+margin));
}
// Each scenario's own module loads only when it is first chosen. Reuse the lab's finishes, garden assets and existing forest-floor photograph.
export async function createMiniEnvironment(kind,art){
 const root=new T.Group();root.name=`companion-${kind}`;
 let nature=null;
 if(kind==='lab'){
  const {createHomeLaboratory}=await import('./home-laboratory.js');nature=createHomeLaboratory(root,art);
 }else if(kind==='forest'){
  const {createHomeForest}=await import('./home-forest.js');nature=await createHomeForest(root,art);
 }else if(kind==='room'){
  const {createHomeSeaside}=await import('./home-seaside.js');nature=await createHomeSeaside(root,art);
 }else if(kind==='overlook'){
  const {createHomeOverlook}=await import('./mirante.js');nature=await createHomeOverlook(root,art);
 }
 batchStatic(root);
 // Hard, chunky texels on every surface before the first upload.
 pixelateTextures(root,64);
 const fade=createExteriorFade(root);fade(1);
 // The fade's copies belong to this scenario, so the see-through window
 // around the companion can be added to them in place.
 addNight(root);addSeeThrough(root);lightOnly(root);
 // A scenario may bring a sky of its own, which looks after its level and night.
 const own=nature?.sky,skybox=own?.mesh||createSkybox(kind);
 // Built in the scenario's own metres, shown around a robot half that size.
 root.scale.setScalar(SCENE_SCALE);skybox.scale.setScalar(SCENE_SCALE);
 // What a scenario says of a spot, in its own metres, asked and answered in the world's.
 const spot=fn=>fn&&((x,z)=>fn(x/SCENE_SCALE,z/SCENE_SCALE)*SCENE_SCALE);
 const groundAt=spot(nature?.groundHeight)||(()=>0);
 // The sky darkens toward its night tint as the theme turns dark; the
 // crossing's own level multiplies it.
 const skyNight=new T.Color(nature?.night?.sky||'#ffffff'),skyTint=new T.Color(1,1,1);let level=0;
 const paintSky=()=>own?own.setLevel(level):skybox.material.forEach(material=>material.color.copy(skyTint).multiplyScalar(level));
 // Where the robot stands on arriving there, which way the view looks and how it
 // is framed; without one, the middle of the scenario and the usual framing.
 const front=nature?.front?{...nature.front,x:inWorld(nature.front.x),z:inWorld(nature.front.z)}:null;
 const navigation=navigationInWorld(nature?.navigation),solid=nature?.solid,trunks=roundThings(navigation?.obstacles||[]),depth=spot(nature?.waterDepth);
 return {root,skybox,front,navigation,groundHeight:spot(nature?.groundHeight),
  // For the camera (camera-guard.js): what it may not go under or into.
  // Over the sea that is its surface, and its bed while the robot is `under`.
  view:nature&&{under:false,ground(x,z){return nature.waterLevel&&depth(x,z)>0?(this.under?nature.bed:nature.waterLevel)(x/SCENE_SCALE,z/SCENE_SCALE)*SCENE_SCALE:groundAt(x,z)+(depth?.(x,z)||0);},solid:(x,y,z)=>!!solid?.solid(x/SCENE_SCALE,y/SCENE_SCALE,z/SCENE_SCALE)||trunks(x,y,z)},
  // How high what is under a foot really is, near the height `y` it is walked at; null where the ground is bare.
  // On top of a boulder, which is a dome, it is looked for farther up and down.
  surface(x,z,y,reach=.3){
   const near=(ask,r)=>ask?.(x/SCENE_SCALE,z/SCENE_SCALE,(y-r)/SCENE_SCALE,(y+r)/SCENE_SCALE)??null,made=near(solid?.surface,reach),stone=near(nature?.stones,y>groundAt(x,z)+.05?.9:reach);
   return made===null&&stone===null?null:Math.max(made??-Infinity,stone??-Infinity)*SCENE_SCALE;
  },
  waterDepth:depth,
  // Open water (the sea): its surface with the waves, its real bottom and how
  // deep the robot sits in it.
  waterLevel:spot(nature?.waterLevel),bed:spot(nature?.bed),draught:inWorld(nature?.draught||0),
  // What the robot does to the water (seaside-foam.js).
  splash(e){nature?.splash?.({...e,x:e.x/SCENE_SCALE,y:e.y/SCENE_SCALE,z:e.z/SCENE_SCALE});},
  // How far the leaves before the robot have thinned out (leaf-veil.js).
  veiled:()=>nature?.veiled?.()||0,
  rustle(){const e=nature?.rustle?.();return e&&{...e,speed:inWorld(e.speed)};},
  swimmer(e,dt){nature?.swimmer?.({...e,x:e.x/SCENE_SCALE,y:e.y/SCENE_SCALE,z:e.z/SCENE_SCALE,speed:e.speed/SCENE_SCALE},dt);},
  // What is seen from under the water, where the camera is below its surface.
  submerged:nature?.submerged,
  headroom:spot(nature?.headroom),
  // How much of a spot is under a roof, 0 to 1.
  shelter:(x,z)=>nature?.shelter?.(x/SCENE_SCALE,z/SCENE_SCALE)||0,
  // How little of the day gets to a spot, 0 to 1, for the lights on the robot.
  gloom:(x,z)=>nature?.gloom?.(x/SCENE_SCALE,z/SCENE_SCALE)||0,
  // The black passage of this side (home-passage.js), and being come to by it.
  passage:nature?.passage||null,arrived(){nature?.arrived?.();},
  // The colour of what a step kicks up there.
  dust:nature?.dust?(x,z)=>nature.dust(x/SCENE_SCALE,z/SCENE_SCALE):null,
  interactions:(nature?.interactions||[]).map(({position,radius,...item})=>({...item,position:position.clone().multiplyScalar(SCENE_SCALE),radius:inWorld(radius)})),game:nature?.game||null,
  // A mesh to print sharp, over the film of the look (anime-look.js).
  crisp:nature?.crisp||null,
  setPixelScale(scale,width,height){nature?.setPixelScale?.(scale,width,height);},
  // Something that can be touched (`touch` in its interaction): opens it, shuts it.
  interact:id=>!!nature?.interact?.(id),
  // What moves and can be used from where the robot is (a thing to pick up): its id, or null.
  reach:(nearer=Infinity)=>nature?.reach?.(nearer/SCENE_SCALE)||null,meet(stage){nature?.meet?.(stage);},line(who,text){nature?.line?.(who,text);},choice(id){nature?.choice?.(id);},mouth:(who,target)=>nature?.mouth?.(who,target)||0,quit(){nature?.quit?.();},get volley(){return nature?.volley||null;},get things(){return nature?.things||null;},
  play(dt,robot){nature?.play?.(dt,{...robot,...inWorld({x:robot.x,y:robot.y,z:robot.z,vx:robot.vx,vy:robot.vy,vz:robot.vz},1/SCENE_SCALE)});},punch(e){nature?.punch?.({...e,x:e.x/SCENE_SCALE,y:e.y/SCENE_SCALE,z:e.z/SCENE_SCALE});},
 isOpen:id=>!!nature?.isOpen?.(id),
  highlight(id){nature?.highlight?.(id);},draw(camera){nature?.view?.(camera);},tick(t){nature?.tick?.(t);},visit(position){nature?.visit?.(position);},hearing(camera){return nature?.hearing?.(camera)||null;},setLevel(value){level=value;fade(1-level);skybox.visible=level>.002;paintSky();},
  night:nature?.night||null,
  setNight(amount,t){skyTint.setRGB(1,1,1).lerp(skyNight,amount);paintSky();nature?.setNight?.(amount,t);},
  // Hands the scenario's large textures to the GPU a piece a frame.
  prepare(renderer){return nature?.prepare?.(renderer);},dispose(){nature?.dispose?.();}};
}
