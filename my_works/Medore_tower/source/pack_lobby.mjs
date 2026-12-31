// node pack_lobby.mjs <folder with lobby.glb and lobby_*.png> [lobby | office]  → <name>.min.glb, tex/<name>.webp (lamps, sky and morning sun above each other), <name>.range.json
import path from 'path'; import fs from 'fs'; import { fileURLToPath, pathToFileURL } from 'url'; import { createRequire } from 'module';
const d = path.dirname(fileURLToPath(import.meta.url)), S = process.argv[2], N = process.argv[3] || 'lobby', mod = process.env.MODULES || path.join(d, 'node_modules'), rq = createRequire(path.join(mod, 'x.js')), im = n => import(pathToFileURL(rq.resolve(n)));
const [{ NodeIO }, { ALL_EXTENSIONS, EXTMeshoptCompression }, F, { MeshoptEncoder }] = await Promise.all(['@gltf-transform/core', '@gltf-transform/extensions', '@gltf-transform/functions', 'meshoptimizer'].map(im)), sharp = rq('sharp');
await MeshoptEncoder.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }), doc = await io.read(path.join(S, 'lobby.glb'));
await doc.transform(F.weld(), F.reorder({ encoder: MeshoptEncoder }), F.quantize({ quantizePosition: 16, quantizeNormal: 10, quantizeColor: 8, quantizeTexcoord: 16 }));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER }); await io.write(path.join(d, N + '.min.glb'), doc);
const L = await Promise.all(['lamp', 'sky', 'sun'].map(n => sharp(path.join(S, `lobby_${n}.png`)).greyscale().raw().toBuffer({ resolveWithObject: true }))), s = L[0].info.width;
await sharp(Buffer.concat(L.map(l => l.data)), { raw: { width: s, height: s * 3, channels: 1 } }).webp({ quality: +process.env.QUALITY || 86, effort: 5 }).toFile(path.join(d, `tex/${N}.webp`)); fs.copyFileSync(path.join(S, 'range.json'), path.join(d, N + '.range.json'));
console.log(N + '.min.glb', fs.statSync(path.join(d, N + '.min.glb')).size, N + '.webp', fs.statSync(path.join(d, `tex/${N}.webp`)).size);
