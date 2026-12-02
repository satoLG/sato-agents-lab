import {build} from 'esbuild';
import {copyFileSync} from 'node:fs';

// JointJS (MPL-2.0) para o mapa vivo de /fluxos (ADR 0018). Sem CDN (ADR 0006).
await build({entryPoints:['node_modules/@joint/core/joint.mjs'],bundle:true,minify:true,format:'esm',outfile:'static/vendor/joint.module.js'});
copyFileSync('node_modules/@joint/core/LICENSE', 'static/vendor/JOINTJS-LICENSE.txt');
