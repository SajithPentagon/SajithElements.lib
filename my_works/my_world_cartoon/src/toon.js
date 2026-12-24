// The cartoon look: one palette, soft plastic surfaces and a gentle light round the edges of everything.
//  - paint(material) gives any material its place in the palette. Models are matched by the names of their materials,
//    everything else by its own colour: greys turn blue-grey, colours get brighter, metal becomes painted plastic.
//  - installToon() adds the soft edge light to every lit material; call it before any material is compiled.
import * as THREE from "three";

export const P = {
  blue: 0x3f9bea, sky: 0x7cc6f5, indigo: 0x5566d6, navy: 0x3a4a86, orange: 0xff8a2b, amber: 0xffb52e, yellow: 0xffd23c,
  white: 0xfbf8f4, cream: 0xfff0d2, slate: 0x8b97c4, silver: 0xcdd6ee, dark: 0x3d4568, tyre: 0x3a3f5a, red: 0xf2553d, coral: 0xff7a5c,
  green: 0x52c46a, lime: 0x93d94e, teal: 0x35c0bd, wood: 0xe2a25a, woodDark: 0xb9743a, card: 0xe8b46f, floor: 0xe3e8f6, glass: 0x9fe4ff,
};

// first match wins: [name, colour, roughness]
const NAMES = [
  [/^(car_paint)$/, 0xffffff, 0.32],
  [/^(cab_glass|car_glass|cabin_window_dark|hmi_dark|lens)$/, 0x2d5f9e, 0.12],
  [/glass|film_roll/, P.glass, 0.12],
  [/^(tyre|rubber.*|gripper_rubber|car_trim_black|seat_black|car_grille_dark|grille_dark)$/, P.tyre, 0.7],
  [/^(structural_blue|frame_blue|frame_blue_dark|rack_blue|drive_blue|vacuum_plate)$/, P.indigo, 0.42],
  [/^(machine_blue|painted_blue|pedestal_blue|brand_blue|valve_blue|cab_blue|sign_blue|luggage_blue|carton_print)$/, P.blue, 0.38],
  [/^(refractory)$/, P.amber, 0.55],
  [/^(chimney_brick)$/, P.orange, 0.5],
  [/^(hangar_cladding|door_panel)$/, P.sky, 0.42],
  [/^(roof_white|canopy_steel)$/, P.orange, 0.45],
  [/^(terminal_concrete|tower_concrete|cabin_white|bridge_white)$/, P.cream, 0.55],
  [/^(hangar_floor|concrete_plinth)$/, 0xc3cbe2, 0.7],
  [/^(silo_white|section_grey|lehr_panel)$/, P.sky, 0.38],
  [/^(cabinet_grey|motor_grey|plate_grey|cart_grey|turntable_grey|bin_yellow|frame_yellow|agv_yellow|gse_yellow|robot_accent|light_stand|livery_gold|label_gold|sign_yellow|plate_yellow)$/, P.amber, 0.38],
  [/^(robot_white|cabinet_white|hood_white|panel_white|wrapper_white|box_white|cab_white|truss_white|radar_white|bus_white|boom_white|sock_white|sign_white|lamp_white|plate_white)$/, P.white, 0.36],
  [/^(rack_orange|sock_orange)$/, P.orange, 0.42],
  [/^(boom_red|boom_housing|fuel_red|mast_red_white|luggage_red|heli_paint)$/, P.red, 0.4],
  [/^(robot_dark|agv_dark|dark_panel|camera_body|lidar|frame_dark|chassis_black|bumper_dark|cabinet_dark|sign_black|mullion_dark|lamp_housing_dark|seam_dark|luggage_dark|rotor_dark|fan_hub)$/, P.dark, 0.5],
  [/^(pallet_wood)$/, P.wood, 0.65], [/^(pallet_block|cargo_floor)$/, P.woodDark, 0.65],
  [/^(kraft|core_card)$/, P.card, 0.7], [/^tape$/, P.cream, 0.5], [/^label_paper$/, P.cream, 0.6],
  [/stainless|steel|alu|alloy|iron|chute|belt/, P.silver, 0.34],
  [/concrete/, 0xd5daea, 0.7],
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
    if (s < 0.16 || l < 0.1) { if (l < 0.93) m.color.setHSL(0.635, l < 0.35 ? 0.27 : 0.32, l < 0.35 ? 0.24 + l * 0.6 : 0.42 + l * 0.5, THREE.SRGBColorSpace); }      // greys: the blue-grey of the toy machines
    else m.color.setHSL(h, Math.min(0.95, s * 1.35 + 0.1), Math.min(0.78, Math.max(0.42, l * 1.08)), THREE.SRGBColorSpace);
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
  reflectedLight.indirectDiffuse += irradiance * RECIPROCAL_PI * material.diffuseColor * ( 0.22 + toonEdge * 1.15 );
  #endif
}
#endif`;
}
