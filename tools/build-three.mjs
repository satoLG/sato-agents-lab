import {build} from 'esbuild';

await build({entryPoints:['node_modules/three/build/three.module.js'],bundle:true,minify:true,format:'esm',outfile:'static/vendor/three.module.min.js'});

// The glTF loader (with the meshopt decoder) for models made in Blender. It
// shares the vendored three.js instead of bundling a second copy.
const sharedThree={name:'shared-three',setup(b){b.onResolve({filter:/^three$/},()=>({path:'./three.module.min.js',external:true}));}};
await build({stdin:{contents:"export {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';export {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';",resolveDir:process.cwd(),loader:'js'},
 bundle:true,minify:true,format:'esm',plugins:[sharedThree],outfile:'static/vendor/gltf-loader.module.js'});
