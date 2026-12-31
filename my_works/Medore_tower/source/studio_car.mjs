// Cars/ac_-_mclaren_p1_free.glb → studio.min.glb: the car parked at the entrance that opens the car studio (studio.js).
// Doors, wheels, steering wheel and rear wing stay parts of their own so they can move; everything else is joined by material, simplified a little and compressed.   node studio_car.mjs
import path from 'path'; import fs from 'fs'; import { fileURLToPath, pathToFileURL } from 'url'; import { createRequire } from 'module';
const d = path.dirname(fileURLToPath(import.meta.url)), mod = process.env.MODULES || path.join(d, 'node_modules'), rq = createRequire(path.join(mod, 'x.js')), im = n => import(pathToFileURL(rq.resolve(n)));
const [{ NodeIO }, { ALL_EXTENSIONS, EXTMeshoptCompression }, F, { MeshoptSimplifier, MeshoptEncoder }, sharp] = await Promise.all(['@gltf-transform/core', '@gltf-transform/extensions', '@gltf-transform/functions', 'meshoptimizer', 'sharp'].map(im)); await MeshoptSimplifier.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }), doc = await io.read(path.join(d, 'Cars/ac_-_mclaren_p1_free.glb')), R = doc.getRoot(), sc = R.getDefaultScene() || R.listScenes()[0];
const LEN = 4.588, tris = () => R.listMeshes().reduce((s, m) => s + m.listPrimitives().reduce((a, p) => a + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0), 0), before = tris();
const part = n => /^(GEO_DOOR_L_|polymsh5_|polymsh_extracted_SUB|polymsh_detached93|Cylinder[57]_|polymsh6_)/.test(n) ? 'doorL' : /^(GEO_DOOR_R|polymsh_extracted11_|polymsh_detached94|Cylinder[46]_|polymsh54_)/.test(n) ? 'doorR' : /^(Rim|Tyre)_(LF|RF|LR|RR)/.test(n) ? 'wheel' + n.match(/^(?:Rim|Tyre)_(..)/)[1] : /^GEO_(STEER1|PAD_)/.test(n) ? 'steer' : /^g_Wing_(SUB|Turn)/.test(n) ? 'wing' : 'body';
for (const a of R.listAnimations()) a.dispose();
const label = new Map(); for (const n of R.listNodes()) if (n.getMesh()) { label.set(n, part(n.getName())); if (/^(CINTURE_ON|LED_|DRS_|IPAS_)/.test(n.getName())) { n.setMesh(null); label.delete(n); } } // straps in use and warning lamps are not needed
await doc.transform(F.dedup({ propertyTypes: ['Material', 'Texture'] }), F.flatten());
const P = {}; for (const [n, k] of label) { (P[k] ||= (() => { const g = doc.createNode(k); sc.addChild(g); return g; })()).addChild(n); n.setName(''); n.getMesh().setName(''); }
await doc.transform(F.join({ keepNamed: false }), F.weld());
const keep = k => /^Carpaint|^Windows|^Tail|^Head|^Brake_C|Taillights/.test(k) ? 1 : /^material|Tyre/.test(k) ? .72 : /INT_carbon|PLASTIC_Black/.test(k) ? .42 : /Velvet|Mechanicals|Aluminium|Rubber|Decals/.test(k) ? .5 : .75;
for (const m of R.listMeshes()) for (const p of m.listPrimitives()) { const r = keep(p.getMaterial()?.getName() || ''); if (r < 1) F.simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: r, error: .0025 }); }
for (const m of R.listMaterials()) if (m.getNormalTexture() && Math.max(...m.getNormalTexture().getSize()) <= 32) m.setNormalTexture(null); // flat placeholders
await doc.transform(F.prune({ keepLeaves: true }), F.textureCompress({ encoder: sharp.default, targetFormat: 'webp', quality: 84, resize: [512, 512] }));
// metres, front towards +Z, standing on y = 0
const b = F.getBounds(sc), s = LEN / (b.max[2] - b.min[2]), g = doc.createNode('car').setScale([s, s, s]).setTranslation([-(b.min[0] + b.max[0]) / 2 * s, -b.min[1] * s, -(b.min[2] + b.max[2]) / 2 * s]); for (const c of sc.listChildren()) g.addChild(c); sc.addChild(g);
await doc.transform(F.reorder({ encoder: MeshoptEncoder }), F.quantize({ quantizePosition: 14, quantizeNormal: 9, quantizeTexcoord: 12 })); doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
const to = path.join(d, 'studio.min.glb'); await io.write(to, doc); console.log('studio.min.glb', (fs.statSync(to).size / 1e6).toFixed(2), 'MB', before | 0, '→', tris() | 0, 'triangles, scale', s.toFixed(4), b.min.map(x => +x.toFixed(2)), b.max.map(x => +x.toFixed(2)), Object.entries(P).map(([k, n]) => k + ':' + n.listChildren().length).join(' '));
