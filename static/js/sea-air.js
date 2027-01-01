// What the water does to what is seen through it, from below its surface: far
// things melt into it, turquoise towards the light, deep blue downwards. Every
// material near the sea mixes this in last, on colours as they reach the screen,
// in place of the haze of the air (coast-paint.js, seaside-deep.js, seaside-reef.js).
//
// uSunk is how high the camera is, in the scenario's metres, while it is below
// the surface, which lies under zero; 0 while it is above it.
export const SEA_AIR={colour:'#2f9fbd',night:'#15386b',haze:.05};
const srgb=hex=>`vec3(${[1,3,5].map(i=>(parseInt(hex.slice(i,i+2),16)/255).toFixed(4)).join(',')})`;
export const SUNK=`
#ifndef SUNK
#define SUNK
uniform float uSunk;
vec3 seaAir(float up,float day){
 vec3 low=mix(${srgb('#0a1f45')},${srgb('#1c7fa8')},day),mid=mix(${srgb('#15386b')},${srgb('#35a6c2')},day),high=mix(${srgb('#2f5b92')},${srgb('#86dbdf')},day);
 return mix(mix(low,mid,smoothstep(-.55,.05,up)),high,smoothstep(.05,.8,up));
}
vec3 drowned(vec3 rgb,vec3 at,vec3 eye,float day,float bright){
 vec3 d=at-eye;float away=length(d);
 return mix(rgb*mix(vec3(1.),vec3(.86,1.,1.02),smoothstep(0.,12.,away)),seaAir(d.y/max(away,.01),day)*bright,1.-exp(-pow(away*.048,1.25)));
}
#endif
`;
