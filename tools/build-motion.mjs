import {build} from 'esbuild';
import {copyFile} from 'node:fs/promises';
// Only the value animator (springs included): the page draws the balloon itself.
await build({stdin:{contents:"export {animateValue} from 'motion';",resolveDir:process.cwd()},bundle:true,minify:true,format:'esm',legalComments:'none',define:{'process.env.NODE_ENV':'"production"'},outfile:'static/vendor/motion.module.js'});
await copyFile('node_modules/motion/LICENSE.md','static/vendor/MOTION-LICENSE.txt');
