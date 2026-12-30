import {test} from 'node:test';
import assert from 'node:assert/strict';
import {balloonPath,legTip,placeBalloon,shortTip} from '../static/js/speech-balloon.js';

const body={x:200,y:200,w:104,h:56};
// The outline as a polygon, curves cut in short lines.
function outline(d){
 const points=[];let at;
 for(const [,command,rest] of d.matchAll(/([MLCQZ])([^MLCQZ]*)/g)){
  const n=(rest.match(/-?[\d.]+/g)||[]).map(Number),p=[];for(let i=0;i<n.length;i+=2)p.push([n[i],n[i+1]]);
  if(command==='M'||command==='L')points.push(at=p[0]);
  else if(command!=='Z'){const all=[at,...p];for(let i=1;i<=12;i++){let level=all;while(level.length>1)level=level.slice(1).map((q,j)=>[level[j][0]+(q[0]-level[j][0])*i/12,level[j][1]+(q[1]-level[j][1])*i/12]);points.push(level[0]);}at=p.at(-1);}
 }
 return points.filter((p,i)=>Math.hypot(p[0]-points.at(i-1)[0],p[1]-points.at(i-1)[1])>.02);
}
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function crossings(points){
 let found=0;const n=points.length,s=i=>[points[i],points[(i+1)%n]];
 for(let i=0;i<n;i++)for(let j=i+2;j<n;j++){if(i===0&&j===n-1)continue;const [a,b]=s(i),[c,d]=s(j);if(cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0)found++;}
 return found;
}

test('body and leg are one closed outline that reaches the speaker from every side and corner',()=>{
 for(const size of [body,{...body,w:260,h:120},{...body,w:30,h:16}])for(let degrees=0;degrees<360;degrees+=5){
  const t=degrees*Math.PI/180,tip={x:200+Math.cos(t)*(size.w/2+34),y:200+Math.sin(t)*(size.h/2+34)},d=balloonPath(size,tip),points=outline(d),label=`${size.w} ${degrees}`;
  assert.equal(d.match(/M/g).length,1,label);assert.equal(d.match(/Z/g).length,1,label);assert.ok(!/NaN|Infinity/.test(d),label);
  assert.equal(crossings(points),0,`${label} crosses itself`);
  assert.ok(Math.min(...points.map(p=>Math.hypot(p[0]-tip.x,p[1]-tip.y)))<3,`${label} misses the speaker`);
  // No kink where the leg meets the body: the outline turns little by little,
  // except at the point of the leg.
  points.forEach((p,i)=>{const a=points.at(i-1),b=points[(i+1)%points.length];if(Math.hypot(p[0]-tip.x,p[1]-tip.y)<7||size.w<50)return;const turn=Math.atan2(cross(a,p,b),(p[0]-a[0])*(b[0]-p[0])+(p[1]-a[1])*(b[1]-p[1]));assert.ok(Math.abs(turn)<.7,`${label} breaks by ${turn}`);});
 }
});
test('with nobody to point at, or already over them, it has no leg',()=>{
 assert.ok(!balloonPath(body,null).includes('C'));assert.ok(!balloonPath(body,{x:210,y:205}).includes('C'));
});
test('the balloon stays on screen and off the head wherever the speaker goes',()=>{
 for(const [width,height] of [[390,844],[844,390],[1440,900]])for(const size of [{w:104,h:56},{w:260,h:110}]){
  const area={left:14,top:18,right:width-14,bottom:height-28},sides=new Set();
  for(let x=0;x<=width;x+=width/12)for(let y=0;y<=height;y+=height/12){
   const speaker={x,y,r:36},spot=placeBalloon(size,speaker,area),at={...size,x:spot.x,y:spot.y},label=`${width} ${size.w} ${x} ${y}`;sides.add(spot.side);
   assert.ok(at.x-size.w/2>=area.left-.01&&at.x+size.w/2<=area.right+.01&&at.y-size.h/2>=area.top-.01&&at.y+size.h/2<=area.bottom+.01,label);
   assert.ok(Math.hypot(Math.max(0,Math.abs(x-at.x)-size.w/2),Math.max(0,Math.abs(y-at.y)-size.h/2))>speaker.r,`${label} covers the head`);
   assert.ok(balloonPath(at,legTip(at,speaker)).includes('C'),`${label} has no leg`);
  }
  assert.ok(sides.size>=4,`${[...sides]}`);
 }
});
test('a speaker may ask for a longer leg, as the visitor below the screen does',()=>{
 for(const [width,height] of [[390,844],[844,390],[1440,900]]){
  const spot=placeBalloon({w:104,h:56},{x:width/2,y:height+16,r:0,gap:78},{left:14,top:18,right:width-14,bottom:height-28});
  assert.equal(spot.side,'up');assert.equal(spot.y+28,height+16-78);assert.ok(Math.abs(spot.x-width/2)<104);
 }
});
test('a leg stops on its way to somebody far, still pointing at them, and is whole when near',()=>{
 const wide={x:200,y:100,w:340,h:120};
 for(const x of [40,200,390]){const far={x,y:460},tip=shortTip(wide,far,58);assert.ok(tip.y>160&&tip.y<=218.01);assert.ok(Math.abs(tip.x-200)<=Math.abs(x-200)+.01);assert.ok(balloonPath(wide,tip).includes('C'));}
 assert.deepEqual(shortTip(wide,{x:200,y:190},58),{x:200,y:190});
});
