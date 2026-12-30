// Every surface, by the material name it was given in Blender. All light on them was worked out there and comes from a light map; what they
// mirror comes from a picture taken in the middle of the same room, bent to the shape of the room, and polished floors get a true mirror.
import * as THREE from "three"; import { litByFloor } from "./floors.js";

// size: metres one picture covers (0: once over the whole piece); n: strength of the relief
export const SURFACES = {
  marble: { map: "marble", size: 3.2, rough: 0.1, slab: 1.3 }, marble_dark: { map: "marble_dark", size: 2.6, rough: 0.09 }, travertine: { map: "travertine", nor: "travertine_n", size: 2.4, rough: 0.5, n: 0.7 },
  plaster: { color: 0xe9e2d8, rough: 0.92 }, plaster_warm: { color: 0xcbbba6, rough: 0.92 }, walnut: { map: "walnut", nor: "walnut_n", size: 1.9, rough: 0.42, n: 0.35 }, oak: { map: "oak", nor: "oak_n", size: 1.44, rough: 0.34, n: 0.5 },
  bronze: { color: 0x937659, rough: 0.34, metal: 1 }, brass: { color: 0xd9b27c, rough: 0.22, metal: 1 }, steel: { color: 0xc8c8c8, rough: 0.25, metal: 1 }, black: { color: 0x24211f, rough: 0.5 },
  cream: { map: "fabric", nor: "fabric_n", size: 0.7, color: 0xf0e4d2, n: 0.5, cloth: 1 }, boucle: { map: "boucle", nor: "boucle_n", size: 0.6, color: 0xf6ecde, n: 0.9, cloth: 1 }, taupe: { map: "fabric", nor: "fabric_n", size: 0.7, color: 0xa8957f, n: 0.5, cloth: 1 },
  rust: { map: "fabric", nor: "fabric_n", size: 0.7, color: 0xb0683f, n: 0.5, cloth: 1 }, navy: { map: "fabric", nor: "fabric_n", size: 0.7, color: 0x3d4656, n: 0.5, cloth: 1 }, linen: { map: "fabric", nor: "fabric_n", size: 0.9, color: 0xffffff, n: 0.35, cloth: 1 },
  curtain: { map: "fabric", nor: "fabric_n", size: 0.8, color: 0xc2ac94, n: 0.4, cloth: 1 }, sheer: { color: 0xf4ede2, rough: 1, sheer: 0.62 }, leather: { color: 0x8a5636, nor: "boucle_n", size: 0.25, n: 0.12, rough: 0.42 },
  rug_lobby: { map: "rug_lobby", nor: "boucle_n", size: 0, n: 0.6, cloth: 1 }, rug_suite: { map: "rug_suite", nor: "boucle_n", size: 0, n: 0.6, cloth: 1 }, art1: { map: "art1", size: 0, rough: 0.6 }, art2: { map: "art2", size: 0, rough: 0.8 },
  leaf: { color: 0x82985a, rough: 0.5, leaf: 1 }, soil: { color: 0x33281f, rough: 1 }, bark: { color: 0x7d6550, rough: 0.95, nor: "boucle_n", size: 0.4, n: 0.8 }, ceramic: { color: 0xf0ece4, rough: 0.14 }, clay: { color: 0x9a7457, rough: 0.8, nor: "boucle_n", size: 0.8, n: 0.25 },
  flower: { color: 0xf3e7da, rough: 0.8, leaf: 1 }, book: { color: 0xb8a68f, rough: 0.8 }, screen: { color: 0x0b0c0f, rough: 0.08 }, panel: { color: 0x8d8073, rough: 0.35, metal: 0.4 }, roomback: { color: 0xb79a78, rough: 0.9 },
  asphalt: { map: "asphalt", nor: "asphalt_n", size: 3, rough: 1, n: 0.9, color: 0xfff0dc, tone: 2.3, dull: 0.25 }, paving: { map: "travertine", size: 5, rough: 0.42, color: 0xcfc4b4, slab: 1.0 }, grass: { map: "grass", size: 5, rough: 1, tone: 2.6 }, hedge: { map: "hedge", nor: "hedge_n", size: 1.4, rough: 0.9, n: 1.2, tone: 2 }, white: { color: 0xdedcd8, rough: 0.55 }, stone_dark: { color: 0x55504a, rough: 0.35 },
};
// what glows: colour and strength on the screen
export const GLOWS = { led: [0xffc488, 5], lamp: [0xffd2a2, 2.2], onyx: [0xffb070, 1.5], downlight: [0xffd9a8, 9], candle: [0xffa850, 7], sign: [0xffcf94, 4], window_lit: [0xffffff, 1.5], window_dim: [0xffe0c0, 0.34] };
const CLEARS = { glass: [0.05, 0x0a0f12, 1], glass_dark: [0.62, 0x0a1018, 1], glass_object: [0.07, 0x101010, 1.3], crystal: [0.22, 0x2a1c10, 2.2], mirror: [1, 0x000000, 1], wine: [0.85, 0x1a0306, 1], bottle: [0.62, 0x3a2410, 1.6], water: [0.72, 0x0c3038, 0.5, 0x0a4a52] };

// ---- the shader, changed in one place for all of them
const chunk = THREE.ShaderChunk;
chunk.lights_fragment_maps = chunk.lights_fragment_maps
  .replace("iblIrradiance += getIBLIrradiance( geometryNormal );", `
      #ifndef USE_LIGHTMAP
        iblIrradiance += getIBLIrradiance( geometryNormal );
      #endif`)
  .replace("radiance += iblRadiance;", `
  #ifdef USE_LIGHTMAP      // a dark corner mirrors less of the bright room than its middle does
    float occ = dot( lightMapIrradiance, vec3( 0.3, 0.5, 0.2 ) ); iblRadiance *= mix( 1.0, clamp( occ * 1.4 / uMean, 0.0, 1.0 ), 0.35 + 0.6 * smoothstep( 0.1, 0.6, material.roughness ) );
  #endif
  #ifdef MIRROR
  {
    vec3 mp = worldAt(); float flat_ = smoothstep( 0.92, 0.98, transformNormalByInverseViewMatrix( normalize( vNormal ), viewMatrix ).y ) * ( 1.0 - smoothstep( NEAR, NEAR * 1.5, abs( mp.y - uMirrorY ) ) );
    if ( flat_ > 0.0 ) { vec4 mq = uMirrorM * vec4( mp, 1.0 ); vec3 wn = transformNormalByInverseViewMatrix( geometryNormal, viewMatrix ); vec2 mu = mq.xy / mq.w + wn.xz * uMirrorBend; iblRadiance = mix( iblRadiance, ( textureLod( uMirror, mu, uMirrorBlur ).rgb * 0.6 + textureLod( uMirror, mu, uMirrorBlur + 1.6 ).rgb * 0.4 ), flat_ ); }
  }
  #endif
  radiance += iblRadiance;`);
chunk.envmap_physical_pars_fragment = `
#ifdef ROOM
  uniform vec3 uBoxMin, uBoxMax, uProbe;
#endif
uniform float uMean;
#ifdef MIRROR
  uniform sampler2D uMirror; uniform mat4 uMirrorM; uniform float uMirrorY, uMirrorBend, uMirrorBlur;
#endif
vec3 worldAt() { return cameraPosition - ( vec4( vViewPosition, 0.0 ) * viewMatrix ).xyz; }
` + chunk.envmap_physical_pars_fragment.replace("reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );", `reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );
  #ifdef ROOM      // the picture was taken in the middle: aim at the spot on the wall the ray really meets
    vec3 wp = worldAt(); if ( all( greaterThan( wp, uBoxMin - 0.4 ) ) && all( lessThan( wp, uBoxMax + 0.4 ) ) ) { vec3 inv = 1.0 / reflectVec, a = ( uBoxMax - wp ) * inv, b = ( uBoxMin - wp ) * inv, far = max( a, b ); float t = max( 0.0, min( min( far.x, far.y ), far.z ) ); reflectVec = normalize( wp + reflectVec * t - uProbe ); }
  #endif`);

export function createLibrary({ textures, anisotropy }) {
  const tex = new Map();
  const get = (name, colour, size) => { const k = `${name}|${size}`; if (!tex.has(k)) { const t = textures[name].clone(); t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = anisotropy; if (size) t.repeat.setScalar(1 / size); t.needsUpdate = true; tex.set(k, t); } return tex.get(k); };

  /** The material `name` for one place. place: { light, lightScale, uniforms, mirrors: [names], room } */
  return function material(name, place) {
    if (GLOWS[name]) { const [c, k] = GLOWS[name], m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k * (place.glow ?? 1)), side: THREE.DoubleSide }); if (name === "onyx") m.map = get("onyx", true, 0); if (name.startsWith("window")) m.map = get("rooms", true, 0); m.name = name; if (place.uniforms.uHi) { m.onBeforeCompile = (sh) => litByFloor(sh, place.uniforms, name); m.customProgramCacheKey = () => "glow-floor"; } return m; }
    if (CLEARS[name]) {
      const [o, c, e, own] = CLEARS[name], m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.02, metalness: 0, opacity: o, transparent: o < 1, depthWrite: o >= 1, envMapIntensity: e, side: name === "glass_object" ? THREE.FrontSide : THREE.DoubleSide });
      if (own) m.emissive.set(own);
      if (name === "mirror") { m.metalness = 1; m.color.set(0xdedad4); }
      if (o < 1) Object.assign(m, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
      return patch(m, name, place, o < 1);
    }
    const s = SURFACES[name]; if (!s) console.warn("no surface", name);
    const m = new THREE.MeshStandardMaterial({ color: s.color ?? 0xffffff, roughness: s.rough ?? 0.95, metalness: s.metal ?? 0, side: s.leaf || s.sheer || s.cloth ? THREE.DoubleSide : THREE.FrontSide });
    if (s.dull) m.envMapIntensity = s.dull;
    if (s.tone) m.color.multiplyScalar(s.tone);
    if (s.map) m.map = get(s.map, true, s.size); if (s.nor) { m.normalMap = get(s.nor, false, s.size || 0.12); m.normalScale.setScalar(s.n); }
    if (s.sheer) { m.transparent = true; m.opacity = s.sheer; m.depthWrite = false; }
    if (place.light) { m.lightMap = place.light; m.lightMapIntensity = place.lightScale * Math.PI; }
    return patch(m, name, place, false, s);
  };
  function patch(m, name, place, clear, s = {}) {
    m.name = name; m.envMap = place.probe ?? null; m.defines = { ...m.defines }; if (place.room) m.defines.ROOM = 1; const mirror = place.mirrors?.includes(name); if (mirror) { m.defines.MIRROR = 1; m.defines.NEAR = name === "water" ? "0.7" : "0.03"; } if (s.slab) m.defines.SLAB = s.slab.toFixed(2); if (s.cloth) m.defines.CLOTH = 1;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, place.uniforms); if (place.uniforms.uHi) litByFloor(sh, place.uniforms, name);
      if (clear) sh.fragmentShader = sh.fragmentShader.replace("#include <opaque_fragment>", "float fr = clamp( dot( reflectedLight.indirectSpecular, vec3( 0.3 ) ) * 0.15, 0.0, 0.5 ); gl_FragColor = vec4( outgoingLight, max( diffuseColor.a, fr ) );").replace("#include <premultiplied_alpha_fragment>", "");
      if (s.slab) sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>", `
  float joint = 0.0;
  { // floors are laid in slabs, each cut from another part of the block
    vec3 sp = worldAt(); bool lies = abs( normalize( cross( dFdx( sp ), dFdy( sp ) ) ).y ) > 0.9 && sp.y < 0.05;
    vec2 g = lies ? sp.xz / SLAB : vec2( 0.0 ), id = floor( g ), f = fract( g ), h = fract( sin( vec2( dot( id, vec2( 12.9898, 78.233 ) ), dot( id, vec2( 39.346, 11.135 ) ) ) ) * 43758.5453 ), gx = dFdx( vMapUv ), gy = dFdy( vMapUv );
    diffuseColor *= textureGrad( map, lies ? ( h.x > 0.5 ? vMapUv : vMapUv.yx ) + h * 7.0 : vMapUv, gx, gy );
    if ( lies ) { float w = fwidth( g.x ) + fwidth( g.y ); vec2 e = min( f, 1.0 - f ); joint = ( 1.0 - smoothstep( 0.0012, 0.0012 + w, min( e.x, e.y ) ) ) * clamp( 0.004 / w, 0.0, 1.0 ); diffuseColor.rgb *= ( 0.96 + 0.08 * h.y ) * ( 1.0 - 0.5 * joint ); }
  }`);
      if (s.cloth) sh.fragmentShader = sh.fragmentShader.replace("#include <opaque_fragment>", "float rim = pow( 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ), 3.0 ); outgoingLight += reflectedLight.indirectDiffuse * rim * 0.55;\n#include <opaque_fragment>");      // the nap catches light at the edge
    };
    m.customProgramCacheKey = () => `h${name}${clear}${mirror}${!!place.room}${!!place.uniforms.uHi}`;
    return m;
  }
}
