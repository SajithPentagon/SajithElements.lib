// Factory master layout (metres, Three.js Y-up; +Z faces the open front of the building).
// Every station reads its position from here, so stations can be moved independently.
import { Path } from "./conveyor.js";

export const BELT_Y = 0.9;     // bottle conveyor top
export const CARTON_Y = 0.62;  // carton roller conveyor top
export const PALLET_Y = 0.36;  // pallet conveyor top
export const YARD_Y = -1.2;    // truck yard (the plant sits on a dock-height slab)
export const BOTTLE_H = 0.3;

export const CARTON = { x: 0.385, z: 0.26, h: 0.34, cell: 0.125 };
export const PALLET = { x: 1.2, z: 0.8, h: 0.144, cartons: 12 };

export const BUILDING = { x0: -26, x1: 26, z0: -15, z1: 13, wallH: 20 };

export const FURNACE = { x: -19, z: -10 };
export const FORMING = { x: -9.1, z: -10, n: 6, x0: -2.5, pitch: 1.0, mouldY: 1.15 };
export const LEHR = { x: 2.5, z: -8.8 };
export const INSPECT = { x: 12.2, z: -8.8 };
export const REJECT = { x: 14.2, z: -8.8, binZ: -11.8 };
export const LABELLER = { x: 7.7, z: -2.8 };
export const PACK_ROBOT = { x: -5.0, z: -1.7 };
export const ERECTOR = { x: 2.2, z: -0.6 };
export const SEALER = { x: -9.2, z: -0.6 };
export const PAL_ROBOT = { x: -11.3, z: 6.9 };
export const DISPENSER = { x: -13.6, z: 8.4 };
export const WRAPPER = { x: -6.5, z: 8.4 };
export const DOCK = { wallX: 26, z: 8.4, truckX: 26.6, doorW: 3.6, doorH: 3.4 };
export const SILOS = [{ x: -24.0, z: -4.4 }, { x: -21.4, z: -4.4 }];

// Production rhythm: 6 IS sections, one bottle each per 7 s cycle -> 0.86 bottles/s,
// evenly spaced 0.7 m on a 0.6 m/s line. Each section deposits when its slot passes.
export const PRODUCTION = {
  cycle: 7.0,
  lineSpeed: 0.6,
  queuePitch: 0.125,   // bottles accumulate at 125 mm pitch at the packer infeed
  cartonSpeed: 0.4,
  cartonPitch: 0.5,
  palletSpeed: 0.35,
  palletPitch: 1.4,
  truckPallets: 4,
};
PRODUCTION.spacing = (PRODUCTION.lineSpeed * PRODUCTION.cycle) / FORMING.n;
PRODUCTION.sectionDelay = (FORMING.pitch + PRODUCTION.spacing) / PRODUCTION.lineSpeed;

export function makePaths() {
  const main = new Path(BELT_Y)
    .line(-12.6, -8.8, 16, -8.8)
    .arc(16, -5.8, 3, -Math.PI / 2, Math.PI / 2)
    .line(16, -2.8, -3.6, -2.8);
  const back = (x) => x + 12.6;                       // s on the back row (heading +X)
  const mid = (x) => main.segs[2].s0 + (16 - x);      // s on the middle row (heading -X)

  const carton = new Path(CARTON_Y)
    .line(2.4, -0.6, -11, -0.6)
    .arc(-11, 0.9, 1.5, -Math.PI / 2, -Math.PI)
    .line(-12.5, 0.9, -12.5, 5.6);

  const pallet = new Path(PALLET_Y).line(-13.6, 8.4, 19, 8.4);
  const reject = new Path(BELT_Y).line(REJECT.x, -9.05, REJECT.x, -11.3);
  const scrap = new Path(BELT_Y).line(REJECT.x, -8.8, REJECT.x, -9.05);

  const S = {
    deposit: (j) => back(FORMING.x + FORMING.x0 + j * FORMING.pitch),
    lehr0: back(LEHR.x - 7), lehr1: back(LEHR.x + 7),
    insp0: back(INSPECT.x - 1), insp1: back(INSPECT.x + 1), inspMid: back(INSPECT.x),
    reject: back(REJECT.x),
    lab0: mid(LABELLER.x + 0.3), lab1: mid(LABELLER.x - 0.75),   // label wrap zone (peel plate -> end of wrap belt)
    labIn: mid(LABELLER.x + 1.4), labOut: mid(LABELLER.x - 1.4),
    end: main.length,
    cartonFill: 2.4 - -6.4,
    seal0: 2.4 - (SEALER.x + 1.0), seal1: 2.4 - (SEALER.x - 1.0),
    cartonEnd: carton.length,
    palletize: -11.0 + 13.6, wrap: WRAPPER.x + 13.6, palletEnd: pallet.length,
  };
  return { main, carton, pallet, reject, scrap, S };
}

// Camera focus points for each manufacturing section.
export const SECTIONS = [
  { id: "A", key: "furnace", name: "Glass melting furnace", hot: true,
    target: [-16.5, 2.4, -10], pos: [-7.0, 5.6, 3.0],
    text: "Sand, soda ash, limestone and recycled cullet are charged into a regenerative furnace and melted at around 1,550 °C. The refined glass flows down the forehearth to the gob feeder.",
    specs: [["Melt temperature", "1,550 °C"], ["Pull rate", "120 t / day"], ["Charging", "Screw batch charger"]] },
  { id: "B", key: "forming", name: "IS bottle forming", hot: true,
    target: [-9.3, 1.5, -9.6], pos: [-5.0, 4.4, -3.2],
    text: "A shear cuts glowing gobs that slide down the delivery chutes into six independent sections. Each mould closes, the bottle is blown, the mould opens and a takeout arm sets the red-hot bottle onto the conveyor.",
    specs: [["Sections", "6 × single gob"], ["Cycle", "7.0 s / section"], ["Output", "51 bottles / min"]] },
  { id: "C", key: "lehr", name: "Annealing lehr", hot: true,
    target: [2.5, 1.2, -8.8], pos: [7.0, 6.2, 1.8],
    text: "Bottles enter the 14 m lehr at around 560 °C. Heating and cooling zones relieve internal stress, and they leave clear, cool and strong.",
    specs: [["Length", "14 m"], ["Zones", "4 + fan cooling"], ["Dwell", "23 s at line speed"]] },
  { id: "D", key: "inspection", name: "Quality inspection", hot: false,
    target: [13.0, 1.2, -8.8], pos: [16.2, 3.4, -4.4],
    text: "Vision cameras and a backlight check every bottle as it turns a full rotation. Defects are pushed off to the cullet bin and recycled into the furnace.",
    specs: [["Cameras", "3 side + 1 base"], ["Rotation", "360° per bottle"], ["Rejects", "→ cullet recycling"]] },
  { id: "E", key: "labeller", name: "Automatic labelling", hot: false,
    target: [7.7, 1.2, -2.8], pos: [9.6, 3.0, 1.6],
    text: "A wrap belt spins each bottle against the peel plate while the label web unwinds from the roll, so a premium paper label wraps cleanly around the body.",
    specs: [["Label", "Paper, 360° wrap"], ["Accuracy", "± 0.5 mm"], ["Web drive", "Servo"]] },
  { id: "F", key: "packing", name: "Robotic carton packing", hot: false,
    target: [-6.4, 1.0, -1.4], pos: [-1.6, 4.4, 3.6],
    text: "A 6-axis robot picks three bottles at a time and places them into divided cartons from the erector. Full cartons are flap-folded and taped in the case sealer.",
    specs: [["Pick", "3 bottles / cycle"], ["Carton", "6 bottles, divided"], ["Sealer", "Top tape"]] },
  { id: "G", key: "palletising", name: "Palletising & wrapping", hot: false,
    target: [-9.4, 0.8, 7.2], pos: [-8.6, 6.4, 14.6],
    text: "A palletising robot stacks twelve cartons on each wooden pallet in two layers. The rotary stretch wrapper then secures the load.",
    specs: [["Pattern", "3 × 2 × 2 layers"], ["Per pallet", "72 bottles"], ["Wrap", "3 turns, rotary"]] },
  { id: "H", key: "shipping", name: "Loading bay & shipping", hot: false,
    target: [23.6, 1.2, 8.6], pos: [21.5, 3.0, 22.0],
    text: "An automated forklift loads wrapped pallets through the roller-shutter dock door. When the truck is full it leaves and the next one reverses onto the dock.",
    specs: [["Truck", "4 pallets"], ["Loading", "Autonomous forklift"], ["Dock", "Roller shutter + leveller"]] },
];

export const OVERVIEW = { pos: [41, 25, 50], target: [6, -1, 1.5] };

// ---------------------------------------------------------------- airport (east of the plant, beyond a strip of forest)
// Metres, same frame as the plant. Runway 27 (aircraft take off and land heading west, -x); the apron
// and terminal face the runway from the road side. Used by site.js (cleared land) and airport.js.
export const AIRPORT = {
  bounds: [96, -203, 482, 31],           // cleared airport land (the forest edge is ~8 m outside the fence)
  approach: [482, -180, 790, -130],      // cleared approach zone east of the runway
  fence: [104, -195, 474, 24],           // security fence (x0, z0, x1, z1), entrance gate on the road side
  gate: [219, 231],
  wide: { pos: [196, 330, 215], target: [196, 0, -62] },    // establishing shot: the plant and the airport
  // camera stops for the locations bar
  places: {
    airport: { pos: [318, 150, 105], target: [292, 0, -88] },
    terminal: { pos: [262, 34, 26], target: [236, 0, -42] },
    hall: { pos: [223.5, 2.6, -6.2], target: [240, 1.2, -18] },           // the check-in hall, just inside the doors
    runway: { pos: [318, 46, -78], target: [276, 0, -152] },
    hangars: { pos: [372, 40, -112], target: [400, 2, -28] },
    helipads: { pos: [196, 42, -18], target: [146, 0, -66] },
  },
};

// ---------------------------------------------------------------- the island as a whole
export const ISLAND = {
  opening: { pos: [183.5, 255, 124], target: [185, 0, -118] },      // on load: from here the camera draws back to the whole island
  places: {
    island: { pos: [180, 850, 690], target: [185, 0, -118] },
    shore: { pos: [58, 27, 288], target: [-6, -2, 212] },          // the stone landing at the end of the forest road
    cape: { pos: [-190, 34, -330], target: [-84, 0, -262] },       // where the river runs into the sea
  },
};

// ---------------------------------------------------------------- my office: a multi-storey office tower across the road
// The office floor is built from the office seating plan (plan px: x → +x, y → +z, 0.022 m per px).
export const OFFICE = {
  origin: [450, 63],                     // world x, z of plan px (0, 0)
  scale: 0.022,                          // metres per plan px (the plan is 1920 × 1439.5 px → 42.2 × 31.7 m)
  storeys: 8, storeyH: 3.8, floor: 5,    // the office is on the 6th floor (index 5)
  plot: [424, 49, 522, 128],             // cleared land around the tower
  views: {
    tower: { pos: [532, 46, 2], target: [471, 17, 78] },       // the tower from across the road
    lobby: { pos: [474.6, 1.0, 64.6], target: [469.4, 0.3, 72.4] },   // inside, by the entrance
    office: { pos: [471, 51, 118], target: [471, 17.8, 80] },  // the opened office floor from above
  },
};

// ---------------------------------------------------------------- the pond the fire helicopter fills its bucket from
// (a meadow in the forest north-west of the runway, ~100 m upwind of the summer wildfire)
export const POND = { x: 70, z: -292, rx: 21, rz: 13, clearing: [44, -303, 96, -272] };   // the falls pour into it, the river leaves it

// ---------------------------------------------------------------- the waterfall forest (north of the runway)
// A wooded hill with a river that drops over two cliffs into a plunge pool and runs on west through the forest.
export const FOREST = {
  bounds: [-150, -610, 290, -235],       // x0, z0, x1, z1 of the reshaped land, metres
  terrainHeight: 1,                      // strength of the hills behind the falls (the cliffs follow the falls)
  falls: { upper: { drop: 7, width: 6 }, main: { drop: 16, width: 11 } },
  source: { x: 66, z: -391, rx: 15, rz: 11 },     // the pond on the hilltop that overflows into the river
  river: { width: 7, depth: 1.1, flowSpeed: 1 },
  treeDensity: 1,
  rockDensity: 1,
  foam: 1,
  mist: 1,
  quality: "auto",                       // "auto" follows the page's Fast / High switch; or "low" / "high"
  places: {
    source: { pos: [80, 36.5, -355], target: [65, 25.5, -386] },
    forest: { pos: [92, 40, -234], target: [68, 6.5, -304] },
    falls: { pos: [62, 3.4, -263], target: [70, 7.6, -306] },
    aerial: { pos: [58, 104, -262], target: [68, 2, -306] },
    river: { pos: [26, 6.5, -250], target: [58, 1.5, -284] },
  },
};
