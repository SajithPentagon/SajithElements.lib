// node pack_welcome.mjs <welcome.glb>  → welcome.min.glb
import path from 'path'; import fs from 'fs'; import { fileURLToPath, pathToFileURL } from 'url'; import { createRequire } from 'module';
const d = path.dirname(fileURLToPath(import.meta.url)), mod = process.env.MODULES || path.join(d, 'node_modules'), rq = createRequire(path.join(mod, 'x.js')), im = n => import(pathToFileURL(rq.resolve(n)));
const [{ NodeIO }, { ALL_EXTENSIONS, EXTMeshoptCompression }, F, { MeshoptEncoder }] = await Promise.all(['@gltf-transform/core', '@gltf-transform/extensions', '@gltf-transform/functions', 'meshoptimizer'].map(im));
await MeshoptEncoder.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }), doc = await io.read(process.argv[2]);
await doc.transform(F.dedup(), F.weld(), F.reorder({ encoder: MeshoptEncoder }), F.quantize({ quantizePosition: 14, quantizeNormal: 10 }));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER }); const o = path.join(d, 'welcome.min.glb'); await io.write(o, doc); console.log('welcome.min.glb', fs.statSync(o).size);
