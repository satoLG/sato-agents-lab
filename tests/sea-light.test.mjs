import test from 'node:test';
import assert from 'node:assert/strict';
import {SUN} from '../static/js/seaside-layout.js';
import {CHOP,LENS,NEAR,REACH,UPWARDS,bent,chopSlope,inward,outward} from '../static/js/sea-light.js';

test('light bends into the water by Snell\'s law and leans away from the sun',()=>{
 const flat=Math.hypot(SUN[0],SUN[2])/Math.hypot(...SUN),[x,z]=bent(0,0),run=Math.hypot(x,z),below=run/Math.hypot(1,run);
 assert.ok(Math.abs(flat/below-1.333)<1e-3,`${flat/below}`);
 assert.ok(x*SUN[0]+z*SUN[2]<0,'it goes on the way it came');assert.ok(UPWARDS[0]*SUN[0]+UPWARDS[1]*SUN[2]>0,'and back up is towards the sun');
});

test('a tilted patch of water moves its light as the lens says',()=>{
 for(const [a,b] of [[.05,0],[0,-.05],[.04,.03]]){const exact=bent(a,b),flat=bent(0,0);
  for(const i of [0,1])assert.ok(Math.abs(exact[i]-flat[i]-(LENS[i][0]*a+LENS[i][1]*b))<.004,`${a} ${b}`);}
});

// How unevenly the light lies on a flat bed: what share of it falls on the
// brightest tenth. Followed ray by ray, without the shader's own sums.
function bunched(depth,t=0){
 const side=12,cells=60,bins=new Float64Array(cells*cells);let all=0;
 for(let x=-side;x<side;x+=.05)for(let z=-side;z<side;z+=.05){const [sx,sz]=chopSlope(x,z,t),i=Math.floor(x/side*cells/2+(LENS[0][0]*sx+LENS[0][1]*sz)*depth/side*cells/2+cells/2),j=Math.floor(z/side*cells/2+(LENS[1][0]*sx+LENS[1][1]*sz)*depth/side*cells/2+cells/2);if(i<3||j<3||i>=cells-3||j>=cells-3)continue;bins[j*cells+i]++;all++;}
 const order=[...bins].sort((a,b)=>b-a);return order.slice(0,cells*cells/10).reduce((a,b)=>a+b)/all;
}
test('the light gathers in lines with the depth: even in the shallows, sharp a few metres down',()=>{
 const wade=bunched(.15),swim=bunched(3);assert.ok(wade<.2,`${wade} at the edge`);assert.ok(swim>wade*1.5,`${swim} at three metres`);
});

test('the waves never repeat in step and steepen without breaking',()=>{
 assert.equal(new Set(CHOP.map(wave=>wave[2].toFixed(3))).size,CHOP.length,'each has its own pace');
 for(const [kx,kz,pace,,steep,long] of CHOP){assert.ok(Math.abs(Math.hypot(kx,kz)-2*Math.PI/long)<1e-9);assert.ok(pace<0&&steep>.02&&steep<.1);}
 let most=0;for(let i=0;i<4000;i++)most=Math.max(most,Math.hypot(...chopSlope(i*.37,i*.91,i*.13)));assert.ok(most>.12&&most<.7,`${most}`);
});

test('the map of the light holds all it reaches and is finest in the middle',()=>{
 for(const x of [-REACH,-20,-.4,0,3,REACH])assert.ok(Math.abs(outward(inward(x))-x)<1e-6);
 assert.ok(Math.abs(inward(REACH)-1)<1e-9);assert.ok(inward(1)>4*(inward(REACH)-inward(REACH-1)),`${NEAR}`);
});
