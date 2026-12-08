// Renders mimic plans with the real robot for the recognizability judge.
//   node tools/mimic-snapshots.mjs plans.json out-dir
// plans.json = [{"key": "...", "plan": {...}}, ...]; writes out-dir/<key>-<n>.png
// (two poses per plan: halfway into the first cycle and at its peak, or the
// elapsed seconds an item lists in "times").
import {createServer} from 'node:http';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {extname,join,normalize,resolve} from 'node:path';
import {chromium} from 'playwright';

const root=resolve(new URL('..',import.meta.url).pathname);
const [input,out]=process.argv.slice(2);
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.png':'image/png'};
const server=createServer(async(req,res)=>{
 const path=normalize(decodeURIComponent(new URL(req.url,'http://x').pathname)).replace(/^\/+/,'');
 if(!path.startsWith('static/')&&path!=='tools/mimic-stage.html'){res.writeHead(404);res.end();return;}
 try{const body=await readFile(join(root,path));res.writeHead(200,{'content-type':types[extname(path)]||'application/octet-stream'});res.end(body);}
 catch{res.writeHead(404);res.end();}
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:512,height:512}});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.goto(`http://127.0.0.1:${server.address().port}/tools/mimic-stage.html`);
 await page.waitForFunction(()=>window.stageReady,null,{timeout:30000}).catch(()=>{throw new Error('stage failed: '+errors.join('; '));});
 await mkdir(out,{recursive:true});
 for(const {key,plan,times:given,small} of JSON.parse(await readFile(input,'utf8'))){
  const half=plan.duration/(2*plan.cycles),times=given||[Math.max(.6,half*.5),Math.max(.9,half)];
  const shots=await page.evaluate(([p,t,s])=>window.capture(p,t,{small:s}),[plan,times,!!small]);
  for(const [i,shot] of shots.entries())await writeFile(join(out,`${key}-${i}.${small?'jpg':'png'}`),Buffer.from(shot.split(',')[1],'base64'));
 }
 if(errors.length)console.error(errors.join('\n'));
}finally{await browser.close();server.close();}
