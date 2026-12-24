// Makes the light in-app aircraft from the downloaded models in assets/models (untouched in model-originals; vite.config.js
// keeps them out of the build). Output: metres, nose along +X, wheels on y = 0, one mesh per moving part (body, gear,
// rotor, tail). Rotors are centred on their own axes; the scene's extras say where those sit on the body.
//   node scripts/build-aircraft.mjs            -> all;   node scripts/build-aircraft.mjs heli_civil  -> one
import { Document, Logger, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTTextureWebP } from "@gltf-transform/extensions";
import { dedup, joinPrimitives, meshopt, prune, quantize, simplify, textureCompress, unpartition, weld } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";
import { statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "assets", "models");
const quiet = new Logger(Logger.Verbosity.ERROR);
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });

const DC8 = 75, PIT = /_(alt\.tape|asi\.tape|attitude|canvas|mfd|numbers|pfd|pitchscale|stb|yoke)|_NONE$/;
const SPECS = [
  {
    src: "md_500", out: "heli_md500", ratio: 0.07, error: 0.022, colour: 1536, mast: [0, 2.49, 0], tail: [-4.73, 1.53, -0.33],
    map: ([x, y, z]) => [z, y + 1.38, -x], dir: ([x, y, z]) => [z, y, -x],
    // the tail rotor is part of a bigger mesh: it is what stands clear of the fin on the left
    part: (node, lo) => (node === "Object_13" || node === "Object_31" ? "rotor" : node === "Object_34" && lo[0] > 0.15 ? "tail" : "body"),
  },
  {
    src: "animated_civilian_helicopter", out: "heli_civil", ratio: 0.55, error: 0.004, colour: 1024, mast: [0, 3.43, 0], tail: [-7.25, 2.11, 0.52], skinned: true,
    map: ([x, y, z]) => [-(x + 0.499) * 3, y * 3, -z * 3], dir: ([x, y, z]) => [-x, y, -z],
    part: (node) => (["Object_28", "Object_42", "Object_44", "Object_46", "Object_48"].includes(node) ? "rotor" : ["Object_36", "Object_38"].includes(node) ? "tail" : "body"),
  },
  {
    src: "afrc_douglas_aircraft_dc-8", out: "jet_dc8", ratio: 0.45, error: 0.004, colour: 1024,
    map: ([x, y, z]) => [z * DC8, y * DC8, -x * DC8], dir: ([x, y, z]) => [z, y, -x],
    part: (node, lo, hi) => (hi[1] < 0.032 && lo[1] < 0.02 && node !== "Object_4" && Math.max(-lo[0], hi[0]) < 0.06 ? "gear" : "body"),
  },
  {
    src: "pilatus_pc-24_super_versatile_jet", out: "jet_pc24", ratio: 0.4, error: 0.004, colour: 1024, skip: PIT,
    map: ([x, y, z]) => [-x, y + 2.7, -z], dir: ([x, y, z]) => [-x, y, -z],
    part: (node, lo, hi) => (hi[1] < -1.45 && lo[1] < -1.7 ? "gear" : "body"),
  },
  {
    src: "rafale_c_air-to-air_2__french_af_warno_mod", out: "jet_rafale", ratio: 0.7, error: 0.003, colour: 1024,
    map: ([x, y, z]) => [x + 0.58, y - 0.35, z], dir: (v) => v, part: () => "body",
  },
];
const mul = (m, v, w) => [0, 1, 2].map((r) => m[r] * v[0] + m[4 + r] * v[1] + m[8 + r] * v[2] + m[12 + r] * w);

const only = process.argv.slice(2);
for (const S of SPECS.filter((q) => !only.length || only.includes(q.out))) {
  const src = await io.read(join(dir, "..", "..", "model-originals", `${S.src}.glb`)), doc = new Document().setLogger(quiet), buf = doc.createBuffer();
  doc.createExtension(EXTTextureWebP).setRequired(true);
  doc.getRoot().getAsset().extras = src.getRoot().getAsset().extras;            // author, licence and source travel with the file
  const texs = new Map(), mats = new Map();
  const tex = (t) => { if (!t) return null; if (!texs.has(t)) texs.set(t, doc.createTexture(`t${texs.size}`).setImage(t.getImage()).setMimeType(t.getMimeType())); return texs.get(t); };
  const mat = (m) => {
    if (!mats.has(m)) mats.set(m, doc.createMaterial(`${S.out}_${mats.size}`).setBaseColorFactor(m.getBaseColorFactor()).setAlphaMode(m.getAlphaMode()).setRoughnessFactor(m.getRoughnessFactor()).setMetallicFactor(m.getMetallicFactor()).setDoubleSided(m.getDoubleSided())
      .setBaseColorTexture(tex(m.getBaseColorTexture())).setNormalTexture(tex(m.getNormalTexture())).setMetallicRoughnessTexture(tex(m.getMetallicRoughnessTexture())));
    return mats.get(m);
  };
  const parts = { body: new Map(), gear: new Map(), rotor: new Map(), tail: new Map() }, box = {};
  for (const node of src.getRoot().listNodes()) for (const p of node.getMesh()?.listPrimitives() ?? []) {
    if (S.skip?.test(p.getMaterial().getName())) continue;
    const M = S.skinned ? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] : node.getWorldMatrix(), P = p.getAttribute("POSITION"), N = p.getAttribute("NORMAL"), T = p.getAttribute("TEXCOORD_0"), I = p.getIndices(), n = P.getCount(), w = [], par = [], at = new Map(), id = [];
    // connected pieces, so a rotor can be told from what it is mounted on
    const find = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
    for (let i = 0; i < n; i++) { const v = mul(M, P.getElement(i, []), 1), k = v.map((x) => x.toFixed(4)).join(); w.push(v); if (!at.has(k)) { at.set(k, par.length); par.push(par.length); } id.push(at.get(k)); }
    const ix = I ? [...I.getArray()] : w.map((_, i) => i), lo = {}, hi = {};
    for (let i = 0; i < ix.length; i += 3) { const a = find(id[ix[i]]); par[find(id[ix[i + 1]])] = a; par[find(id[ix[i + 2]])] = find(a); }
    w.forEach((v, i) => { const r = find(id[i]), l = (lo[r] ||= [99, 99, 99]), h = (hi[r] ||= [-99, -99, -99]); v.forEach((x, k) => { l[k] = Math.min(l[k], x); h[k] = Math.max(h[k], x); }); });
    const split = {};
    for (let i = 0; i < ix.length; i += 3) (split[S.part(node.getName(), lo[find(id[ix[i]])], hi[find(id[ix[i]])])] ||= []).push(ix[i], ix[i + 1], ix[i + 2]);
    for (const [part, list] of Object.entries(split)) {
      const o = part === "rotor" ? S.mast : part === "tail" ? S.tail : [0, 0, 0], re = new Map(), pos = [], nor = [], uv = [], out = [];
      for (const i of list) {
        if (!re.has(i)) {
          re.set(i, re.size);
          const q = S.map(w[i]).map((x, k) => x - o[k]), d = S.dir(mul(M, N.getElement(i, []), 0)), l = Math.hypot(...d) || 1, b = (box[part] ||= { lo: [99, 99, 99], hi: [-99, -99, -99] });
          q.forEach((x, k) => { b.lo[k] = Math.min(b.lo[k], x); b.hi[k] = Math.max(b.hi[k], x); });
          pos.push(...q); nor.push(...d.map((x) => x / l)); uv.push(...(T ? T.getElement(i, []) : [0, 0]));
        }
        out.push(re.get(i));
      }
      const acc = (type, a) => doc.createAccessor().setType(type).setArray(a).setBuffer(buf);
      const prim = doc.createPrimitive().setMaterial(mat(p.getMaterial())).setIndices(acc("SCALAR", new Uint32Array(out)))
        .setAttribute("POSITION", acc("VEC3", new Float32Array(pos))).setAttribute("NORMAL", acc("VEC3", new Float32Array(nor))).setAttribute("TEXCOORD_0", acc("VEC2", new Float32Array(uv)));
      const m = prim.getMaterial();
      if (!parts[part].has(m)) parts[part].set(m, []);
      parts[part].get(m).push(prim);
    }
  }
  const scene = doc.createScene(S.out).setExtras(S.mast ? { mast: S.mast, tail: S.tail } : {});
  for (const [name, byMat] of Object.entries(parts)) {
    if (!byMat.size) continue;
    const mesh = doc.createMesh(name);
    for (const list of byMat.values()) mesh.addPrimitive(list.length > 1 ? joinPrimitives(list) : list[0]);
    scene.addChild(doc.createNode(name).setMesh(mesh));
  }
  await doc.transform(
    prune(), dedup(), weld(), simplify({ simplifier: MeshoptSimplifier, ratio: S.ratio, error: S.error }),
    textureCompress({ encoder: sharp, targetFormat: "webp", resize: [S.colour, S.colour], quality: 82, slots: /^baseColor/ }),
    textureCompress({ encoder: sharp, targetFormat: "webp", resize: [1024, 1024], quality: 80, slots: /^(normal|metallic)/ }),
    unpartition(), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 14 }), meshopt({ encoder: MeshoptEncoder, level: "high" }), prune(),
  );
  const path = join(dir, `${S.out}.glb`);
  await io.write(path, doc);
  const tris = doc.getRoot().listMeshes().map((m) => `${m.getName()} ${m.listPrimitives().reduce((t, p) => t + p.getIndices().getCount() / 3, 0) | 0}`).join(", ");
  console.log(`${S.out}: ${(statSync(path).size / 1024) | 0} KB (from ${(statSync(join(dir, "..", "..", "model-originals", `${S.src}.glb`)).size / 1024) | 0} KB); triangles: ${tris}`);
  for (const [k, b] of Object.entries(box)) console.log("  ", k, b.lo.map((v) => v.toFixed(2)).join(" "), "..", b.hi.map((v) => v.toFixed(2)).join(" "));
}
