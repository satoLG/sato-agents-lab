// The land behind the house by the sea, as plain numbers: where the hill's
// neck ends, mountains stand by the sea on both sides of the bay, and the road
// goes on along them, high over the water, until the haze takes it. The map of
// the near part is seaside-layout.js; the page draws this one from
// coast-range.js. No three.js here.
//
// It is told by the direction seen from the house, `turn` in degrees: 0 is
// inland (+z), negative turns to the west (-x), where the beach is.
import {clamp,lerp,smoothstep} from './forest-layout.js';
const {sin,cos,max,min,abs,hypot,PI}=Math;

export const LEVEL=-6.6;
const spline=points=>v=>{
 if(v<=points[0][0])return points[0][1];const last=points.length-1;if(v>=points[last][0])return points[last][1];
 let i=1;while(points[i][0]<v)i++;const at=k=>points[clamp(k,0,last)],[x0,a]=at(i-1),[x1,b]=at(i),h=x1-x0,t=(v-x0)/h;
 const m0=i>1?(b-at(i-2)[1])/(x1-at(i-2)[0])*h:b-a,m1=i<last?(at(i+1)[1]-a)/(at(i+1)[0]-x0)*h:b-a,t2=t*t,t3=t2*t;
 return (2*t3-3*t2+1)*a+(t3-2*t2+t)*m0+(3*t2-2*t3)*b+(t3-t2)*m1;
};
// How far from the house the mountains' foot is, and how high they stand.
const footAt=spline([[-128,300],[-118,262],[-100,205],[-80,165],[-62,135],[-48,108],[-38,80],[-30,69.6],[-20,64.2],[-10,61.2],[0,60.3],[10,61.2],[20,64.2],[30,69.6],[38,80],[50,112],[66,150],[82,200],[95,250]]);
const heightAt=spline([[-128,0],[-122,9],[-112,24],[-100,33],[-80,42],[-62,44],[-48,37],[-30,33],[0,31],[30,33],[50,45],[66,37],[82,20],[95,0]]);
export const RANGE={from:-127,to:94};
export const turnOf=(x,z)=>Math.atan2(x,z)*180/PI;
export function footOf(turn){const a=turn*PI/180,w=smoothstep(abs(turn),34,50);return footAt(turn)+w*(7*sin(a*11+.6)+3*sin(a*23+2));}
// How far up the mountains a spot is; negative before them.
export const coastDistance=(x,z)=>{const turn=turnOf(x,z);return turn<RANGE.from-8||turn>RANGE.to+8?-hypot(x,z):hypot(x,z)-footOf(turn);};
// Their shoulders, before the spurs: a shore that is here a cliff and there a
// gentle bank, and the long slope over it.
const swing=turn=>smoothstep(abs(turn),34,44)*(.5+.5*sin(turn*.33+1.3*sin(turn*.12+.8)));
const shoulder=(turn,d)=>{const high=heightAt(turn),steep=swing(turn);return LEVEL+(d<0?d*.42:lerp(3.5,1.3+4.4*steep,smoothstep(abs(turn),34,44))*smoothstep(d,0,9+4*(steep-.5))*min(1,high/8))+high*smoothstep(d,-3,84);};
// The road on their flank: out of the tunnel, along the west of the bay. It
// lies on the slope where the slope is as high as the road, so it needs no wall.
export const FAR_ROAD={from:-108,to:-23,half:2.2};
export const farRoadDistance=turn=>27+2.5*sin(turn*.21)+1.5*sin(turn*.47+1);
// It climbs and falls gently: the slope's own height, evened out along the way
// and kept as a table, half a degree apart.
const LEVELS=(()=>{const list=[];for(let turn=FAR_ROAD.from-1;turn<=FAR_ROAD.to+1;turn+=.5){let sum=0;for(let k=-6;k<=6;k++){const t=turn+k*1.5;sum+=shoulder(t,farRoadDistance(t));}list.push(sum/13-1.5*smoothstep(turn,-30,FAR_ROAD.to)-5*smoothstep(turn,FAR_ROAD.from+5,FAR_ROAD.from));}return list;})();
export const farRoadHeight=turn=>{const at=clamp((turn-FAR_ROAD.from+1)*2,0,LEVELS.length-1.001),i=Math.floor(at);return lerp(LEVELS[i],LEVELS[i+1],at-i);};
// At this end it goes into the mountain, at the other round the last headland.
const onRoad=turn=>smoothstep(turn,FAR_ROAD.from,FAR_ROAD.from+5)*smoothstep(turn,FAR_ROAD.to-1.5,FAR_ROAD.to-5.5);
export const farRoadAt=turn=>{const a=turn*PI/180,r=footOf(turn)+farRoadDistance(turn);return [sin(a)*r,farRoadHeight(turn),cos(a)*r];};
// The height of the mountains, rising out of the sea; far below it elsewhere.
export function coastHeight(x,z){
 const turn=turnOf(x,z),d=coastDistance(x,z);if(d<-14)return LEVEL-6;
 const road=onRoad(turn),off=road>0?abs(d-farRoadDistance(turn)):99;
 // The spurs flatten where the road passes.
 const spurs=smoothstep(d,8,46)*min(1,heightAt(turn)/20)*(1-.8*road*smoothstep(off,24,5));
 let y=shoulder(turn,d);
 // Inland they begin with a bank of rock, too steep to walk up.
 y+=6.4*smoothstep(d,-1.6,3.4)*(1-smoothstep(abs(turn),30,37));
 y+=spurs*(4.6*sin(x*.071+z*.033+1.4)*cos(z*.063-x*.021)+2.6*sin(x*.137-z*.092)+1.3*sin(x*.27+z*.21));
 if(road>0)y=lerp(y,farRoadHeight(turn)-.15,road*smoothstep(off,8,3));
 // Behind the crest it falls away: nothing there is ever seen.
 return y-max(0,d-118)*.5;
}
