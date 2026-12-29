// How many pairs of cloth triangles go through each other. positions holds
// every particle (x, y, z); triangles, three particles each. Two triangles
// that share a particle do not count. A grid keeps it to near neighbours.
const CELL=.08;
export function crossings(positions,triangles){
 const p=positions,count=triangles.length/3,grid=new Map(),low=[],high=[];
 for(let t=0;t<count;t++){
  const at=[0,1,2].map(k=>triangles[t*3+k]*3),lo=[0,1,2].map(c=>Math.min(...at.map(i=>p[i+c]))),hi=[0,1,2].map(c=>Math.max(...at.map(i=>p[i+c])));low.push(lo);high.push(hi);
  const [x0,y0,z0]=lo.map(v=>Math.floor(v/CELL)),[x1,y1,z1]=hi.map(v=>Math.floor(v/CELL));
  for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++)for(let z=z0;z<=z1;z++){const key=`${x},${y},${z}`;if(!grid.has(key))grid.set(key,[]);grid.get(key).push(t);}
 }
 const sub=(a,b)=>[p[a]-p[b],p[a+1]-p[b+1],p[a+2]-p[b+2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 // Whether the edge from-to goes through the triangle a, b, c.
 const pierces=(from,to,a,b,c)=>{
  const e1=sub(b,a),e2=sub(c,a),way=sub(to,from),h=cross(way,e2),det=dot(e1,h);if(Math.abs(det)<1e-12)return false;
  const s=sub(from,a),u=dot(s,h)/det;if(u<0||u>1)return false;
  const q=cross(s,e1),v=dot(way,q)/det;if(v<0||u+v>1)return false;
  const t=dot(e2,q)/det;return t>=0&&t<=1;
 };
 const seen=new Set();let pairs=0;
 for(const near of grid.values())for(let i=0;i<near.length;i++)for(let j=i+1;j<near.length;j++){
  const s=near[i],t=near[j],key=s*count+t;if(seen.has(key))continue;seen.add(key);
  if([0,1,2].some(c=>low[s][c]>high[t][c]||low[t][c]>high[s][c]))continue;
  const a=[0,1,2].map(k=>triangles[s*3+k]*3),b=[0,1,2].map(k=>triangles[t*3+k]*3);if(a.some(v=>b.includes(v)))continue;
  if([0,1,2].some(k=>pierces(a[k],a[(k+1)%3],...b)||pierces(b[k],b[(k+1)%3],...a)))pairs++;
 }
 return pairs;
}
