import * as T from '../vendor/three.module.min.js';
import {LEVEL} from './coast-map.js';
import {SUN} from './seaside-layout.js';
import {HAZE} from './seaside-sky.js';

// The hand that paints the land by the sea from afar, shared by the mountains
// (coast-range.js) and by the ground near the house once it is some way off
// (`distance` in home-seaside.js): as both use the same tones and the same
// haze, no line shows where one ends and the other begins.
const colourOf=hex=>{const c=new T.Color(hex);return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`;};
export {colourOf as linear};
const srgb=hex=>`vec3(${[1,3,5].map(i=>(parseInt(hex.slice(i,i+2),16)/255).toFixed(4)).join(',')})`;
const sun=new T.Vector3(...SUN).normalize().toArray().map(v=>v.toFixed(4)).join(',');
export const PAINT=`
const vec3 sunwards=vec3(${sun});
float dab(vec3 p){return .5+.5*sin(p.x*1.3+2.*sin(p.z*.9+p.y*.7))*sin(p.z*1.1-p.y*.8+1.3*sin(p.x*.6));}
// By night everything goes blue and keeps only its shape.
vec3 nightTone(vec3 tone,vec3 face,float day){return mix(tone*vec3(.075,.12,.24)*(.75+.5*max(0.,face.y)),tone,day);}
// Beds of stone that lean: how near a spot is to an upper edge, and how worn it is.
vec2 beds(vec3 p){
float bed=p.y*.3+.05*p.x-.04*p.z+.5*dab(p*.13)+.45*dab(p*.61+2.),in01=fract(bed),ledge=smoothstep(0.,.35,in01)*smoothstep(1.,.35,in01);
 float worn=.55*dab(p*vec3(.7,.35,.7)+bed*.8)+.45*dab(p*1.6+5.);
 // A bed shows here and there only, so that no line runs right round the hill.
 return vec2(mix(.45,ledge,smoothstep(.3,.7,dab(p*vec3(.31,.2,.31)+7.))*.75),worn);
}
vec3 stoneTone(vec2 at){float ledge=at.x,worn=at.y;return mix(${colourOf('#8f8369')},${colourOf('#dccca4')},clamp(.2+.4*ledge+.5*(worn-.3),0.,1.));}
// Meadow in broad patches; stone in beds that lean, each lit on its upper edge;
// pale sand. rock, sand: how much of each lies here.
vec3 landTone(vec3 p,vec3 face,float rock,float sand,float away,float day){
 float lit=dot(face,sunwards),n=dab(p*.23),fine=exp(-away*.008);
 vec3 green=mix(${colourOf('#4f8c36')},${colourOf('#86ae48')},n)*(.88+.24*mix(.5,dab(p*1.7),fine));
 vec2 ledged=beds(p);float ledge=ledged.x,worn=ledged.y;vec3 stone=stoneTone(ledged);
 // Grass keeps to the ledges, so its edge is torn along the beds.
 float bare=smoothstep(.34,.6,rock+.34*(worn-.5)-.2*smoothstep(.3,.9,face.y)*ledge);
 vec3 tone=mix(mix(green,stone,bare),${colourOf('#e2d0a4')}*(.94+.12*n),smoothstep(.35,.65,sand+.3*(worn-.5)));
 return nightTone(tone*mix(vec3(.56,.66,.8),vec3(1.14,1.08,.95),smoothstep(-.2,.75,lit)),face,day);
}
// Air between the eye and the land: first it turns blue, then pale, and it lies
// thicker low over the water. On colours as they reach the screen; bright is
// the scenario's own light (createExteriorFade), 0 while it is hidden.
vec3 hazed(vec3 rgb,float away,float y,float day,float bright){
 float far=max(0.,away-24.),low=exp(-max(0.,y-(${LEVEL.toFixed(2)}))*.2)*smoothstep(30.,150.,away);
 float blue=1.-exp(-far*mix(.007,.006,day)),pale=1.-exp(-far*mix(.0055,.0036,day));pale=clamp(pale+(1.-pale)*low*.36,0.,1.);
 vec3 air=mix(${srgb('#2a3f6c')},${srgb('#9cc9d3')},day),light=mix(${srgb(HAZE.night)},${srgb(HAZE.day)},day);
 return mix(mix(rgb,air*bright,blue*.55),light*bright,pale);
}
`;
