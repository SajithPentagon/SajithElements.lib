// The miniature look: natural material colours (wood, stone, steel, painted metal), soft matte surfaces and a gentle light round the edges of everything.
//  - paint(material) gives any material its place in the palette. Models are matched by the names of their materials,
//    everything else by its own colour: greys turn slightly cool, strong colours calm down, metal becomes matte paint.
//  - installToon() adds the soft edge light to every lit material; call it before any material is compiled.
import * as THREE from "three";

export const P = {
  blue: 0x4a6a86, sky: 0xa9b9c3, indigo: 0x475d72, navy: 0x2f4560, orange: 0xd08a45, amber: 0xd2a650, yellow: 0xe6bd55,
  white: 0xf1f1ee, cream: 0xe6e0d4, slate: 0x9aa6ae, silver: 0xc0ccd4, dark: 0x46525b, tyre: 0x2c343a, red: 0xb5483a, coral: 0xc27a5c,
  green: 0x6d9a63, lime: 0x9ab565, teal: 0x4f8f95, wood: 0xb98a57, woodDark: 0x8a6340, card: 0xc79d6c, floor: 0xf0f2f3, glass: 0xc9d8df,
};

// first match wins: [name, colour, roughness]
const NAMES = [
  [/^(car_paint)$/, 0xffffff, 0.32],
  [/^(cab_glass|car_glass|cabin_window_dark|hmi_dark|lens)$/, 0x3a4c5a, 0.12],
  [/glass|film_roll/, P.glass, 0.12],
  [/^hall_floor$/, 0x71787d, 0.42], [/^hall_joint$/, 0x565d62, 0.6], [/^hall_mat$/, 0x33393e, 1], [/^hall_wall$/, 0xe6e2d9, 0.7], [/^hall_wood$/, 0xa67c50, 0.55], [/^hall_seat$/, 0x40576c, 0.7],
  [/^hall_screen$/, 0x22384a, 0.3], [/^hall_leaf$/, 0x4f7a48, 0.75], [/^hall_rug$/, 0x8c949c, 1], [/^hall_cushion$/, 0xcdbc9f, 0.9], [/^hall_picture$/, 0x86a0a6, 0.8],
  [/^(tyre|rubber.*|gripper_rubber|car_trim_black|seat_black|car_grille_dark|grille_dark)$/, P.tyre, 0.7],
  [/^(structural_blue|frame_blue|frame_blue_dark|rack_blue|drive_blue|vacuum_plate)$/, P.indigo, 0.42],
  [/^(machine_blue|painted_blue|pedestal_blue|brand_blue|valve_blue|cab_blue|sign_blue|luggage_blue|carton_print)$/, P.blue, 0.38],
  [/^(refractory)$/, P.amber, 0.55],
  [/^(chimney_brick)$/, P.white, 0.5],
  [/^(hangar_cladding|door_panel)$/, P.sky, 0.42],
  [/^(office_alu)$/, 0xaab5bc, 0.36], [/^(office_panel)$/, 0xe4e5e1, 0.5], [/^(office_sign)$/, 0x2f4560, 0.4], [/^(office_plant)$/, 0xb3bcc1, 0.45], [/^(office_deck)$/, 0x969c9e, 0.85], [/^(office_walk)$/, 0x7d8488, 0.8], [/^(office_matt)$/, 0x2c3034, 1], [/^(solar_blue)$/, 0x1d304a, 0.2],
  [/^(roof_white)$/, 0xcbd3d8, 0.5], [/^(canopy_steel)$/, P.blue, 0.45],
  [/^(terminal_concrete|tower_concrete|cabin_white|bridge_white)$/, P.cream, 0.55],
  [/^(hangar_floor|concrete_plinth)$/, 0xc9cfd2, 0.7],
  [/^(silo_white|section_grey|lehr_panel)$/, P.sky, 0.38],
  [/^(cabinet_grey|motor_grey|plate_grey|cart_grey|turntable_grey|bin_yellow|frame_yellow|agv_yellow|gse_yellow|robot_accent|light_stand|livery_gold|label_gold|sign_yellow|plate_yellow)$/, P.amber, 0.38],
  [/^(robot_white|cabinet_white|hood_white|panel_white|wrapper_white|box_white|cab_white|truss_white|radar_white|bus_white|boom_white|sock_white|sign_white|lamp_white|plate_white)$/, P.white, 0.36],
  [/^(rack_orange|sock_orange)$/, P.orange, 0.42],
  [/^(boom_red|boom_housing|fuel_red|mast_red_white|luggage_red|heli_paint)$/, P.red, 0.4],
  [/^(robot_dark|agv_dark|dark_panel|camera_body|lidar|frame_dark|chassis_black|bumper_dark|cabinet_dark|sign_black|mullion_dark|lamp_housing_dark|seam_dark|luggage_dark|rotor_dark|fan_hub)$/, P.dark, 0.5],
  [/^(pallet_wood)$/, P.wood, 0.65], [/^(pallet_block|cargo_floor)$/, P.woodDark, 0.65],
  [/^(kraft|core_card)$/, P.card, 0.7], [/^tape$/, P.cream, 0.5], [/^label_paper$/, P.cream, 0.6],
  [/stainless|steel|alu|alloy|iron|chute|belt/, P.silver, 0.34],
  [/concrete/, 0xd6dadc, 0.7],
];
const KEEP = /^(glow_|screen|beacon_|lamp_|runway_lens|headlight|taillight|reflex_|cullet_glass)/;
const hsl = {};

/** Give a material its cartoon colour and finish (once). Its textures, glow and transparency stay. */
export function paint(m) {
  if (!m?.isMeshStandardMaterial || m.userData.toon) return m;
  m.userData.toon = true;
  const n = m.name || "", hit = KEEP.test(n) ? null : NAMES.find(([re]) => re.test(n));
  if (hit) { m.color.setHex(hit[1]); m.roughness = hit[2]; }
  else if (!KEEP.test(n) && !m.map) {
    m.color.getHSL(hsl, THREE.SRGBColorSpace);
    const { h, s, l } = hsl;
    if (s < 0.16 || l < 0.1) { if (l < 0.93) m.color.setHSL(0.57, 0.09, l < 0.35 ? 0.24 + l * 0.6 : 0.42 + l * 0.5, THREE.SRGBColorSpace); }      // greys: a little cool
    else m.color.setHSL(h, Math.min(0.46, s * 0.62), Math.min(0.8, Math.max(0.38, l * 1.08)), THREE.SRGBColorSpace);
    m.roughness = Math.min(0.75, Math.max(0.36, m.roughness));
  }
  m.metalness = 0;
  m.envMapIntensity = m.transparent ? 1.2 : 0.8;
  return m;
}
/** Paint every material under a root. */
export function paintAll(root) {
  root.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) paint(m); });
}
/** A ready painted material. */
export const plastic = (color, roughness = 0.45, more = {}) => {
  const m = new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, envMapIntensity: 0.8, ...more });
  m.userData.toon = true;
  return m;
};

/** Snow settles on whatever faces up, as much of it as lies on the ground (snow: the uniform of the ground). Before the material is compiled, once. */
export function snowy(mat, snow) {
  if (mat.userData.snowy) return mat;
  mat.userData.snowy = true;
  const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (sh, rn) => {
    prev(sh, rn);
    sh.uniforms.uSnow = snow;
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uSnow;")
      .replace("#include <lights_physical_fragment>", "diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.93, 0.97), uSnow * smoothstep(0.35, 0.75, inverseTransformDirection(normal, viewMatrix).y) * 0.92);\n#include <lights_physical_fragment>");
  };
  mat.customProgramCacheKey = () => key() + "|snow";
  return mat;
}
/** The same for a whole building; not for what lies under its roof, shines or is glass. */
export function snowOn(root, snow) {
  root.traverse((o) => { if (o.isMesh && !o.material.transparent && !/floor|lamp_|beacon_|glass|sign|tyre/.test(o.material.name)) snowy(o.material, snow); });
}

let done = false;
export function installToon() {
  if (done) return;
  done = true;
  // light creeps round the edges, as on a figure lit by a big soft lamp behind it
  THREE.ShaderChunk.lights_fragment_end += `
#if defined( RE_IndirectDiffuse ) && ( defined( STANDARD ) || defined( LAMBERT ) )
{
  float toonEdge = 1.0 - saturate( dot( geometryNormal, geometryViewDir ) );
  toonEdge *= toonEdge * toonEdge;
  #ifdef STUDIO
    reflectedLight.indirectDiffuse += irradiance * RECIPROCAL_PI * material.diffuseColor * ( 0.02 + toonEdge * 0.30 );
  #else
  reflectedLight.indirectDiffuse += irradiance * RECIPROCAL_PI * material.diffuseColor * ( 0.10 + toonEdge * 0.45 );
  #endif
}
#endif`;
}
