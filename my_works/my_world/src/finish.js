// Real finishes for whatever carries no picture of its own: painted steel, anodised aluminium, concrete, stone, cloth. The parts modelled
// in Blender name their materials; FINISH says what each of them is made of. Fine wear, grime and grain come from surface.js.
import * as THREE from "three";

// name: [colour, roughness, metalness, surface detail (surface.js) or null]
const FINISH = {
  // glass and screens
  cab_glass: [0x141c22, 0.12, 0.35, null], lamp_lobby: [0x2a2c2c, 0.18, 0.2, null], porch_glass: [0x9fb2b8, 0.08, 0, null], hmi_dark: [0x1f2126, 0.4, 0.3, null], hall_screen: [0x101a24, 0.25, 0, null], solar_blue: [0x10182a, 0.16, 0.3, null],
  // bare metal
  stainless: [0xb3b8bd, 0.42, 0.75, "metal"], cylinder_steel: [0xa8abad, 0.35, 0.8, "metal"], burner_steel: [0x8c8b86, 0.45, 0.75, "iron"], gripper_alu: [0xb8babf, 0.4, 0.75, "metal"], bolt_steel: [0x8d9296, 0.4, 0.8, null], rib_steel: [0xa9aeb2, 0.42, 0.7, "metal"],
  mould_steel: [0xa3a6a8, 0.38, 0.8, "iron"], mould_iron: [0x474a4f, 0.5, 0.65, "iron"], office_alu: [0x9aa1a6, 0.42, 0.65, "metal"], chimney_lead: [0x5a6065, 0.6, 0.4, "iron"], boat_iron: [0x3a3d40, 0.6, 0.6, "iron"],
  // painted steel
  machine_blue: [0x1c3157, 0.45, 0.25, "paint"], painted_blue: [0x1c3157, 0.45, 0.25, "paint"], pedestal_blue: [0x1c3157, 0.45, 0.25, "paint"], frame_blue: [0x1c3157, 0.45, 0.25, "paint"], frame_blue_dark: [0x18263f, 0.45, 0.25, "paint"], valve_blue: [0x1d4a9c, 0.45, 0.2, "paint"],
  panel_inset: [0x33496a, 0.5, 0.2, "paint"], panel_soft: [0xc9cdd0, 0.5, 0.15, "paint"], section_grey: [0x4d5259, 0.5, 0.35, "paint"], cart_grey: [0x6b7278, 0.5, 0.35, "paint"], canopy_steel: [0x8b9298, 0.45, 0.5, "paint"],
  robot_white: [0xe6e8ea, 0.42, 0.1, "plastic"], robot_dark: [0x212429, 0.5, 0.25, "plastic"], robot_accent: [0xe0a816, 0.5, 0, "plastic"], cabinet_white: [0xdcdfe1, 0.48, 0.1, "paint"], panel_white: [0xdcdfe1, 0.48, 0.1, "paint"],
  bin_yellow: [0xdba81c, 0.5, 0.15, "paint"], gse_yellow: [0xd99a12, 0.5, 0.15, "paint"], plate_yellow: [0xe9bf26, 0.5, 0, null], luggage_red: [0x8f211b, 0.5, 0, null],
  frame_dark: [0x24272b, 0.5, 0.4, "paintDark"], handle_dark: [0x1d2023, 0.5, 0.3, "paintDark"], mullion_dark: [0x2b2f33, 0.42, 0.55, "paintDark"], door_panel: [0x73797e, 0.5, 0.35, "paint"], sign_blue: [0x14294f, 0.4, 0.1, null], sign_white: [0xeeeeea, 0.45, 0, null],
  // cladding and roofs
  hangar_cladding: [0x9aa2a8, 0.5, 0.4, "paint"], roof_white: [0xb9bcbc, 0.6, 0.15, "paint"], bridge_white: [0xc9cac6, 0.5, 0.2, "paint"], cabin_white: [0xdededa, 0.55, 0, "paint"], office_panel: [0xb7bab9, 0.48, 0.3, "paint"], office_plant: [0x9ea4a7, 0.5, 0.45, "paint"], office_sign: [0x1c2a3f, 0.4, 0.2, null],
  // mineral
  terminal_concrete: [0xb5b0a5, 0.85, 0, "concrete"], tower_concrete: [0xbab5aa, 0.85, 0, "concrete"], concrete_plinth: [0x8f8e88, 0.9, 0, "concrete"], hangar_floor: [0x46484b, 0.55, 0, "floor"], office_deck: [0x7f8180, 0.95, 0, "concrete"], office_walk: [0x8d8c87, 0.9, 0, "concrete"], refractory: [0xa88a6c, 0.92, 0, "refractory"],
  coast_pave: [0x8f887b, 0.88, 0, "concrete"], coast_border: [0xa39d90, 0.85, 0, "concrete"], coast_wall: [0x787267, 0.93, 0, "concrete"], coast_step: [0x99917f, 0.88, 0, "concrete"], coast_mortar: [0x625c52, 0.97, 0, "concrete"],
  chimney_stone: [0x7d766c, 0.93, 0, "concrete"], chimney_mortar: [0x6d675f, 0.97, 0, "concrete"], chimney_pot: [0x96583c, 0.8, 0, "concrete"],
  // rooms
  hall_floor: [0x45474a, 0.62, 0, "floor"], hall_joint: [0x2b2c2e, 0.7, 0, null], hall_mat: [0x232528, 1, 0, "rubber"], office_matt: [0x232528, 1, 0, "rubber"], hall_wall: [0xd8d3c8, 0.85, 0, null], hall_wood: [0x8b6440, 0.5, 0, "wood"], hall_seat: [0x2b3744, 0.8, 0, null],
  hall_leaf: [0x3c5c2c, 0.65, 0, null], hall_rug: [0x6d7072, 1, 0, null], hall_cushion: [0xb3a386, 0.95, 0, null], hall_picture: [0x6f8388, 0.7, 0, null],
  // rubber, card, wood
  tyre: [0x141416, 0.88, 0, "rubber"], rubber_dark: [0x18181a, 0.85, 0, "rubber"], belt_rubber: [0x1c1d1f, 0.75, 0, "rubber"], kraft: [0xa88054, 0.88, 0, "paper"], carton_print: [0x22335a, 0.75, 0, null],
  boat_hull: [0xcfcabb, 0.5, 0, "wood"], boat_trim: [0x6d4526, 0.5, 0, "wood"], boat_floor: [0x8a6846, 0.75, 0, "wood"], boat_rope: [0xa8946c, 0.98, 0, null],
};
/** Give a material the finish its name asks for. Returns the surface detail it should get: a preset, null for none, undefined if the name is not known here. */
export function finish(m) {
  const f = FINISH[m.name];
  if (!f) return undefined;
  m.color.setHex(f[0]); m.roughness = f[1]; m.metalness = f[2];
  return f[3];
}
/** The colour and roughness of a named finish, for parts whose material is made in the code. */
export const finishOf = (name) => FINISH[name];

/** A plain dull material. */
export const matte = (color, roughness = 0.7, more = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, envMapIntensity: 0.8, ...more });

/** Snow settles on whatever faces up, as much of it as lies on the ground (snow: the uniform of the ground). Before the material is compiled, once. */
export function snowy(mat, snow) {
  if (mat.userData.snowy) return mat;
  mat.userData.snowy = true;
  const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (sh, rn) => {
    prev(sh, rn);
    sh.uniforms.uSnow = snow;
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uSnow;")
      .replace("#include <lights_physical_fragment>", "float snowLies = uSnow * smoothstep(0.35, 0.75, inverseTransformDirection(normal, viewMatrix).y) * 0.92;\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.93, 0.97), snowLies); metalnessFactor *= 1.0 - snowLies; roughnessFactor = mix(roughnessFactor, 0.9, snowLies);\n#include <lights_physical_fragment>");
  };
  mat.customProgramCacheKey = () => key() + "|snow";
  return mat;
}
/** The same for a whole building; not for what lies under its roof, shines or is glass. */
export function snowOn(root, snow) {
  root.traverse((o) => { if (o.isMesh && !o.material.transparent && !/floor|lamp_|beacon_|glass|sign|tyre/.test(o.material.name)) snowy(o.material, snow); });
}
