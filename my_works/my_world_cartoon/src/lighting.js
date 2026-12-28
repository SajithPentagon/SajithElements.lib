// Light you can see: contact-hardening soft shadows and volumetric sunlight (or moonlight).
//  - Soft shadows: the sun is a disc, so a shadow is sharp where it touches the object and blurs with distance.
//    The filter first estimates how high the blocker is, then widens the blur to match. It replaces three's
//    fixed-width PCF filter.
//  - Volumetric light: a low-resolution pass marches each view ray through the haze and asks the shadow map which
//    stretches are lit, so trees, the tower and the trusses cut real shafts out of the air.
import * as THREE from "three";
import { LOOK } from "./studio.js";
import { Pass, FullScreenQuad } from "three/addons/postprocessing/Pass.js";

// ---------------------------------------------------------------- soft shadows
const SOFT = /* glsl */ `
				float softTexel = 1.0 / shadowMapSize.x;
				float softPhi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
				// 1. how far above is what blocks the sun? The map can only be compared, not read, so ask at three heights
				//    (as fractions of the shadow depth: about 1.5, 6 and 20 m)
				vec4 softHit = vec4( 0.0 );
				for ( int i = 0; i < 4; i ++ ) softHit.x += 1.0 - textureLod( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, 4, softPhi ) * shadowRadius * 0.8 * softTexel, shadowCoord.z ), 0.0 );
				shadow = 1.0 - softHit.x * 0.25;
			#ifndef SOFT_LEAF
				// (most of the land is in plain sunlight: nothing more to ask there; and on leaves the four are enough)
				if ( softHit.x > 0.0 ) {
				for ( int i = 0; i < 4; i ++ ) {
					vec3 q = vec3( shadowCoord.xy + vogelDiskSample( i, 4, softPhi ) * shadowRadius * 0.8 * softTexel, shadowCoord.z );
					softHit.y += 1.0 - textureLod( shadowMap, q - vec3( 0.0, 0.0, 0.008 ), 0.0 );
					softHit.z += 1.0 - textureLod( shadowMap, q - vec3( 0.0, 0.0, 0.03 ), 0.0 );
					softHit.w += 1.0 - textureLod( shadowMap, q - vec3( 0.0, 0.0, 0.1 ), 0.0 );
				}
				// 2. blur by that height: crisp at the foot of an object, wide under a roof or a treetop
					float softHigh = dot( softHit.yzw / softHit.x, vec3( 0.1, 0.25, 0.65 ) );
					float softR = max( 1.0, shadowRadius * softHigh ) * softTexel;
					int softTaps = shadowMapSize.x > 2000.0 ? 12 : 5;
					shadow = 0.0;
					for ( int i = 0; i < softTaps; i ++ ) shadow += textureLod( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, softTaps, softPhi ) * softR, shadowCoord.z ), 0.0 );
					shadow /= float( softTaps );
				}
			#endif
`;
/** The lamps (furnace, lehr, wildfire…) as one short loop that skips those out of reach, instead of the same code
 *  written out once per lamp in every material: far quicker to compile, and cheaper wherever no lamp shines. */
function shortLampLoop() {
  const C = THREE.ShaderChunk, src = C.lights_fragment_begin;
  const from = src.indexOf("#pragma unroll_loop_start", src.indexOf("NUM_POINT_LIGHTS > 0")), end = "#pragma unroll_loop_end", to = src.indexOf(end, from);
  if (from < 0 || to < 0 || !src.slice(from, to).includes("pointLights[ i ]")) return console.warn("lighting: three's lamp loop has changed, left as it is");
  C.lights_fragment_begin = src.slice(0, from) + `for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
		pointLight = pointLights[ i ];
		vec3 toLamp = pointLight.position - geometryPosition;
		if ( pointLight.distance > 0.0 && dot( toLamp, toLamp ) > pointLight.distance * pointLight.distance ) continue;
		getPointLightInfo( pointLight, geometryPosition, directLight );
		if ( directLight.visible ) RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}` + src.slice(to + end.length);
}

/** Two short cuts that do not show: no shadow is looked up on a face turned away from the light (it is dark anyway; leaves
 *  let light through, so they ask), and matt surfaces (soil, bark, stone, leaves) get a plain sheen instead of the full highlight. */
function shortCuts() {
  const C = THREE.ShaderChunk, ask = "( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap";
  if (C.lights_fragment_begin.includes(ask)) C.lights_fragment_begin = `#ifdef SOFT_LEAF
	#define SHADOW_ASK true
#else
	#define SHADOW_ASK ( dot( geometryNormal, directLight.direction ) > 0.0 )
#endif
` + C.lights_fragment_begin.replace(ask, "( directLight.visible && receiveShadow && SHADOW_ASK ) ? getShadow( directionalShadowMap");
  else console.warn("lighting: three's shadow lookup has changed, left as it is");
  const src = C.lights_physical_pars_fragment, from = src.indexOf("void RE_Direct_Physical"), head = /vec3 irradiance = dotNL \* directLight\.color;/.exec(src.slice(from));
  const at = from < 0 || !head ? -1 : from + head.index + head[0].length;
  if (at < 0) return console.warn("lighting: three's direct light has changed, left as it is");
  C.lights_physical_pars_fragment = src.slice(0, at) + `
	#if ! defined( USE_CLEARCOAT ) && ! defined( USE_SHEEN ) && ! defined( USE_ANISOTROPY ) && ! defined( USE_IRIDESCENCE )
	if ( dotNL <= 0.0 ) return;
	if ( material.roughness > 0.84 && material.metalness < 0.01 ) {
		reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution ) * 0.95;
		reflectedLight.directSpecular += irradiance * material.specularColor * 0.16;
		return;
	}
	#endif
` + src.slice(at);
}

/** Mist: besides the haze of distance, a thin layer that lies in the low land and thins out upwards, so the hills stand one behind the other. */
function valleyMist() {
  const C = THREE.ShaderChunk, u = MIST.toFixed(2);
  if (!C.fog_vertex.includes("vFogDepth = - mvPosition.z;") || !C.fog_fragment.includes("float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );")) return console.warn("lighting: three's fog has changed, no mist");
  C.fog_pars_vertex += "\n#ifdef USE_FOG\n\tvarying float vFogHigh;\n#endif";
  C.fog_pars_fragment += "\n#ifdef USE_FOG\n\tvarying float vFogHigh;\n#endif";
  C.fog_vertex += "\n#ifdef USE_FOG\n\tvFogHigh = cameraPosition.y + dot( viewMatrix[ 1 ].xyz, mvPosition.xyz );\n#endif";
  C.fog_fragment = C.fog_fragment.replace("float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );", `float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
		fogFactor = 1.0 - ( 1.0 - fogFactor ) * ( 1.0 - ${u} * exp( - max( vFogHigh, 0.0 ) / 13.0 ) * smoothstep( 90.0, 330.0, vFogDepth ) );`);
}
const MIST = 0.26;

/** Patch the shadow filter; call before any material is compiled. */
export function installSoftShadows() {
  shortLampLoop();
  shortCuts();
  valleyMist();
  const src = THREE.ShaderChunk.shadowmap_pars_fragment;
  // the first 5-tap Vogel block is the directional / spot filter
  const a = src.indexOf("vec2 texelSize = vec2( 1.0 ) / shadowMapSize;"), b = src.indexOf(") * 0.2;", a);
  if (a < 0 || b < 0) { console.info("soft shadows: three's filter has changed, keeping the default"); return; }
  THREE.ShaderChunk.shadowmap_pars_fragment = src.slice(0, a) + SOFT + src.slice(b + ") * 0.2;".length);
}

// ---------------------------------------------------------------- the last step: scene to screen
/** One invalid pixel would be spread by the glow into a block that flashes; phone chips are quicker to make one. */
export function safeBloom(pass) {
  const m = pass.materialHighPassFilter, line = "vec4 texel = texture2D( tDiffuse, vUv );";
  if (!m.fragmentShader.includes(line)) return console.warn("lighting: three's bloom has changed, not guarded");
  m.fragmentShader = m.fragmentShader.replace(line, `${line}
			if ( any( isnan( texel ) ) || any( isinf( texel ) ) ) texel = vec4( 0.0 );
			texel = min( texel, vec4( 60.0 ) );`);
  m.needsUpdate = true;
}

/** Fast quality works the scene out at a steady share of the screen's resolution; the enlargement is sharpened here. The result
 *  never leaves the range of the pixels around it, so edges get crisper without bright or dark rims. */
export function sharpenOutput(pass) {
  const m = pass.material, line = "gl_FragColor = texture2D( tDiffuse, vUv );", u = (m.uniforms.uSharpen = { value: new THREE.Vector3() });        // texel size, amount
  if (!m.fragmentShader.includes(line)) { console.warn("lighting: three's output pass has changed, not sharpened"); return () => {}; }
  m.fragmentShader = m.fragmentShader.replace("uniform sampler2D tDiffuse;", "uniform sampler2D tDiffuse; uniform vec3 uSharpen;").replace(line, `${line}
			if ( uSharpen.z > 0.0 ) {
				vec3 a = texture2D( tDiffuse, vUv + vec2( uSharpen.x, 0.0 ) ).rgb, b = texture2D( tDiffuse, vUv - vec2( uSharpen.x, 0.0 ) ).rgb;
				vec3 c = texture2D( tDiffuse, vUv + vec2( 0.0, uSharpen.y ) ).rgb, d = texture2D( tDiffuse, vUv - vec2( 0.0, uSharpen.y ) ).rgb, e = gl_FragColor.rgb;
				vec3 lo = min( e, min( min( a, b ), min( c, d ) ) ), hi = max( e, max( max( a, b ), max( c, d ) ) );
				gl_FragColor.rgb = clamp( e + ( e - ( a + b + c + d ) * 0.25 ) * uSharpen.z, lo, hi );
			}`);
  // filmic tones, as strong as the look asks for (studio.js)
  const film = "gl_FragColor.rgb = ACESFilmicToneMapping( gl_FragColor.rgb );";
  if (m.fragmentShader.includes(film)) {
    m.uniforms.uLook = LOOK.uLook;
    m.fragmentShader = m.fragmentShader.replace("uniform sampler2D tDiffuse;", "uniform sampler2D tDiffuse; uniform float uLook;").replace(film, "gl_FragColor.rgb = mix( NeutralToneMapping( gl_FragColor.rgb ), ACESFilmicToneMapping( gl_FragColor.rgb ), uLook );");
  } else console.warn("lighting: three's output pass has changed, filmic tones only");
  m.needsUpdate = true;
  return (width, height, amount) => u.value.set(1 / width, 1 / height, amount);
}

// ---------------------------------------------------------------- volumetric light
const VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const MARCH = /* glsl */ `
#include <common>
uniform sampler2D tDepth;
uniform highp sampler2DShadow tShadow;
uniform mat4 uInvViewProj, uShadowMat;
uniform vec3 uCam, uSunDir, uColor;
uniform float uAmount, uGround, uTime;
varying vec2 vUv;
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main() {
  float z = texture2D(tDepth, vUv).x;
  vec4 h = uInvViewProj * vec4(vec3(vUv, z) * 2.0 - 1.0, 1.0);
  vec3 ray = h.xyz / h.w - uCam;
  float dist = length(ray);
  ray /= dist;
  float len = min(dist, 170.0), stp = len / float(STEPS), t = stp * ign(gl_FragCoord.xy);
  float sum = 0.0;
  for (int i = 0; i < STEPS; i++, t += stp) {
    vec3 p = uCam + ray * t;
    float y = max(p.y - uGround, 0.0);
    float haze = exp(-y / 16.0) * (0.75 + 0.25 * sin(p.x * 0.11 + uTime * 0.15 + sin(p.z * 0.09)) * cos(p.y * 0.2 - p.z * 0.07));
    vec4 s = uShadowMat * vec4(p, 1.0);
    vec2 e = min(s.xy, 1.0 - s.xy);
    float inside = smoothstep(0.0, 0.08, min(e.x, e.y)) * step(s.z, 1.0);
    // beyond the shadow map the light is unknown: an even part
    float lit = inside > 0.0 ? mix(0.3, textureLod(tShadow, vec3(s.xy, s.z - 0.001), 0.0), inside) : 0.3;
    sum += lit * haze;
  }
  // forward scattering: the haze glows when you look towards the sun
  float c = dot(ray, uSunDir), g = 0.74;
  float phase = 0.012 + 0.46 * (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5) * 0.25;
  float v = 1.0 - exp(-sum * stp * 0.02);
  gl_FragColor = vec4(uColor * v * phase * uAmount, 1.0);
}`;
const BLUR_ADD = /* glsl */ `
uniform sampler2D tLight;
uniform vec2 uTexel;
varying vec2 vUv;
void main() {
#ifdef STRETCH
  gl_FragColor = vec4(texture2D(tLight, vUv).rgb, 1.0);
#else
  // 4 x 4 tent: exactly averages out the per-pixel jitter of the march
  vec3 c = vec3(0.0);
  for (int x = 0; x < 4; x++) for (int y = 0; y < 4; y++) c += texture2D(tLight, vUv + (vec2(x, y) - 1.5) * uTexel).rgb;
  gl_FragColor = vec4(c / 16.0, 1.0);
#endif
}`;

export class VolumetricLightPass extends Pass {
  /** @param renderPass the scene pass: its depth buffer is what the rays stop at. */
  constructor({ composer, renderPass, camera, sun, ground }) {
    super();
    this.needsSwap = false;
    Object.assign(this, { camera, sun, amount: 1, depth: null });
    for (const rt of [composer.renderTarget1, composer.renderTarget2]) rt.depthTexture = new THREE.DepthTexture(rt.width, rt.height);
    const render = renderPass.render.bind(renderPass);
    renderPass.render = (r, w, read, ...rest) => { this.depth = read.depthTexture; render(r, w, read, ...rest); };
    this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    this.soft = this.target.clone();
    this.u = {
      tDepth: { value: null }, tShadow: { value: null }, uInvViewProj: { value: new THREE.Matrix4() }, uShadowMat: { value: new THREE.Matrix4() },
      uCam: { value: new THREE.Vector3() }, uSunDir: { value: new THREE.Vector3() }, uColor: { value: new THREE.Color() },
      uAmount: { value: 1 }, uGround: { value: ground }, uTime: { value: 0 },
    };
    this.march = new THREE.ShaderMaterial({ defines: { STEPS: 12 }, uniforms: this.u, vertexShader: VERT, fragmentShader: MARCH, depthTest: false, depthWrite: false });
    // the blur runs at the low resolution of the march, only the sum with the scene at the full one
    this.blur = new THREE.ShaderMaterial({ uniforms: { tLight: { value: this.target.texture }, uTexel: { value: new THREE.Vector2() } }, vertexShader: VERT, fragmentShader: BLUR_ADD, depthTest: false, depthWrite: false });
    this.add = new THREE.ShaderMaterial({ defines: { STRETCH: 1 }, uniforms: { tLight: { value: this.soft.texture } }, vertexShader: VERT, fragmentShader: BLUR_ADD,
      depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation });
    this.quad = new FullScreenQuad(this.march);
    this.div = 4;
  }
  setQuality(hq) {
    this.div = hq ? 2 : 4;
    this.march.defines.STEPS = hq ? 20 : 12;
    this.march.needsUpdate = true;
  }
  setSize(w, h) {
    this.target.setSize(Math.max(1, Math.ceil(w / this.div)), Math.max(1, Math.ceil(h / this.div)));
    this.soft.setSize(this.target.width, this.target.height);
    this.blur.uniforms.uTexel.value.set(1 / this.target.width, 1 / this.target.height);
  }
  render(renderer, writeBuffer, readBuffer, dt) {
    const { sun, camera, u } = this, map = sun.shadow.map?.depthTexture;
    u.uColor.value.copy(sun.color).multiplyScalar(sun.intensity);
    if (!map || !this.depth || sun.intensity * this.amount < 0.01) return;
    u.tDepth.value = this.depth; u.tShadow.value = map;
    u.uInvViewProj.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    u.uShadowMat.value.copy(sun.shadow.matrix);
    u.uCam.value.setFromMatrixPosition(camera.matrixWorld);
    u.uSunDir.value.copy(sun.position).sub(sun.target.position).normalize();
    // a low sun travels through more haze
    u.uAmount.value = this.amount * (1 + 1.6 * (1 - Math.min(1, Math.max(0, u.uSunDir.value.y) / 0.6)));
    u.uTime.value += dt || 0;
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    this.quad.material = this.march;
    renderer.setRenderTarget(this.target); this.quad.render(renderer);
    this.quad.material = this.blur;
    renderer.setRenderTarget(this.soft); this.quad.render(renderer);
    this.quad.material = this.add;
    renderer.setRenderTarget(this.renderToScreen ? null : readBuffer); this.quad.render(renderer);
    renderer.autoClear = auto;
  }
  dispose() { this.target.dispose(); this.soft.dispose(); this.blur.dispose(); this.march.dispose(); this.add.dispose(); this.quad.dispose(); }
}
