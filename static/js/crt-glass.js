import * as T from '../vendor/three.module.min.js';
import {sceneNight} from './scene-night.js';

// The old computer's screen as a glass tube (ADR 0050): a bulging face, the
// picture pulled in at its rounded corners, scanlines, a little light that
// spreads from what is bright, and the room reflected on the glass.
// The same code draws it twice: on the scene's own material, and again over
// the finished frame by anime-look.js, so the brush strokes and the film of
// the look never touch the letters.
export const GLASS_VERTEX=`
varying vec2 vGlassUv;varying vec3 vGlassNormal,vGlassEye;varying float vGlassDepth;
void glassVertex(){
 vGlassUv=uv;vGlassNormal=normal;vGlassEye=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz-position;
 vGlassDepth=-(modelViewMatrix*vec4(position,1.)).z;
}`;
// glassScreen(picture, night): the light that leaves the tube, linear.
export const GLASS_FRAGMENT=`
varying vec2 vGlassUv;varying vec3 vGlassNormal,vGlassEye;varying float vGlassDepth;
// Pixel art at any size: each pixel keeps its shape, with edges one screen
// pixel wide; seen from afar it fades into the smaller copies of the picture.
vec3 glassPixels(sampler2D picture,vec2 at,vec2 size,vec2 dx,vec2 dy){
 vec2 p=at*size,w=max((abs(dx)+abs(dy))*size,vec2(1e-4)),seam=floor(p+.5);
 vec2 sharp=seam+clamp((p-seam)/w,-.5,.5);
 return textureGrad(picture,mix(sharp,p,smoothstep(.75,1.25,w))/size,dx,dy).rgb;
}
vec3 glassScreen(sampler2D picture,float night){
 vec2 c=vGlassUv*2.-1.,bent=c*(1.+.018*c.yx*c.yx+.006*dot(c,c)),at=bent*.5+.5,size=vec2(textureSize(picture,0));
 vec2 dx=dFdx(at),dy=dFdy(at);
 vec3 light=glassPixels(picture,at,size,dx,dy);
 // The phosphor round a bright letter glows a little too.
 vec3 near=textureLod(picture,at,2.5).rgb;light+=near*mix(.07,.12,night);
 // One dark line for every two rows, gone before they would shimmer.
 float rows=size.y*.5,step_=(abs(dx.y)+abs(dy.y))*rows;
 light*=1.-.15*(1.-smoothstep(.22,.42,step_))*(.5-.5*cos(at.y*rows*6.28318));
 light*=1.-.20*dot(c,c)*dot(c,c)*.5;
 // The picture ends in rounded corners; past it the tube is dark.
 vec2 q=abs(bent)*vec2(1.3333,1.)-vec2(1.3333,1.)*.985+.11;
 float rim=length(max(q,0.))+min(max(q.x,q.y),0.)-.11;
 light*=1.-smoothstep(-.022,.004,rim);
 // What the glass gives back: a tall window behind the visitor by day, the
 // lamp by night, bent by the bulge.
 vec3 n=normalize(vGlassNormal),eye=normalize(vGlassEye),r=reflect(-eye,n);
 vec2 way=r.xy/max(r.z,.15);
 vec2 w=abs(way-vec2(-.60,.46))-vec2(.25,.27),bars=abs(way-vec2(-.60,.50));
 float window=(1.-smoothstep(-.03,.03,max(w.x,w.y)))*smoothstep(.012,.035,min(bars.x,bars.y))*smoothstep(-.1,.85,way.y+.25);
 float lamp=exp(-dot(way-vec2(.62,.50),way-vec2(.62,.50))*16.);
 vec3 room=mix(vec3(.80,.93,1.)*(window*.075+.010*smoothstep(-.4,1.,way.y)),vec3(1.,.70,.40)*lamp*.05+vec3(.45,.55,1.)*window*.012,night);
 float slope=1.-max(dot(n,eye),0.);
 return light+room+mix(vec3(.62,.66,.70),vec3(.24,.17,.13),night)*(.02+.5*slope*slope*slope*slope);
}`;

// The face of the tube: it stands out by `bulge` in the middle, and its
// corners stay on the flat screen, where the game's buttons are laid.
export function glassGeometry(width,height,bulge){
 const geometry=new T.PlaneGeometry(width,height,20,16),{position,normal}=geometry.attributes;
 for(let i=0;i<position.count;i++){
  const x=position.getX(i)/width*2,y=position.getY(i)/height*2;position.setZ(i,bulge*(1-x*x)*(1-y*y*.6)*(1-.4*y*y));
  // Rounder to the light than it is: a real tube would not fit in the frame.
  const n=new T.Vector3(x*.30,y*.24,1).normalize();normal.setXYZ(i,n.x,n.y,n.z);
 }
 return geometry;
}
// A canvas as the picture of the tube.
export function glassPicture(canvas){
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;map.generateMipmaps=true;map.anisotropy=8;map.userData.keepDetail=true;return map;
}
export function glassMaterial(map){
 const material=new T.MeshBasicMaterial({map,fog:false,toneMapped:false});material.userData.keepsLight=true;
 material.onBeforeCompile=shader=>{
  shader.uniforms.uTubeNight=sceneNight.uNight;
  shader.vertexShader=`${GLASS_VERTEX}\n`+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nglassVertex();');
  shader.fragmentShader='uniform float uTubeNight;\n'+shader.fragmentShader.replace('void main() {',`${GLASS_FRAGMENT}\nvoid main() {`).replace('#include <map_fragment>','diffuseColor.rgb=glassScreen(map,uTubeNight);');
 };
 material.customProgramCacheKey=()=>'crt-glass-v1';return material;
}
