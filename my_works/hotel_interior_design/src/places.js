// The places of the hotel: their box, where you may walk, the views, how high above the street they lie and which way the sunset is.
// Blender (x, y, z) is (x, z, -y) here.
const ALL = {
  hotel: { name: "Hotel", sun: 0.17, skyLight: 1.1, high: 0, fov: 42, orbit: { target: [18, 17, -2], min: 50, max: 130 }, exposure: 1.0, mirrors: ["asphalt", "paving", "water"], blur: 2.2, bend: 0.03, stack: { model: "floor", count: 13, base: 6.9, rise: 3.5 }, cars: true,
    palms: [[-10.5, 15], [-3, 15.6], [5, 15.4], [12, 15.4], [51.5, 10], [52, -4], [-17, 4], [-18, -9], [-30, 30], [-46, 29.6, 1.1], [64, 29.6, 1.1], [80, 30], [48, 30], [-46, 48.5, 1.15], [42, 48, 1.1], [60, 47.5, 1.1], [82, 13], [79, -3], [-34, 12], [-52, 16], [92, 14]],
    views: { Front: { p: [-22, 5.6, 78], t: [23, 23.5, 0] }, Arrival: { p: [14, 2.6, 31], t: [36, 4.2, 3] }, Skyline: { p: [-52, 46, 62], t: [18, 24, -4] }, Pool: { p: [-15, 4.2, 23], t: [-42, 1.2, -9] }, Garden: { p: [50.5, 2.4, 20], t: [76, 2.2, -2] } } },
  lobby: { name: "Lobby", sun: -0.4, high: 0, box: [[-13, 0, -9], [13, 7.6, 9]], walk: [-11.6, 11.2, -4.8, 7.6], probe: [0, 2.6, 2.6], exposure: 1.0, mirrors: ["marble", "marble_dark"], blur: 0.6, bend: 0.02,
    views: { Entrance: { p: [0, 1.75, 8.2], t: [0, 2.7, -4] }, Lounge: { p: [6.2, 1.55, 5.6], t: [11.5, 1.2, -1.4] }, Reception: { p: [-3.6, 1.6, -1.6], t: [1.4, 1.9, -8] }, Lifts: { p: [-4.4, 1.6, 3.0], t: [-13, 1.9, -1.2] } } },
  suite: { name: "Suite", sun: -0.4, high: 44, box: [[-10, 0, -4.5], [6.4, 3.2, 4.5]], walk: [-5.4, 5.6, -1.2, 3.8], probe: [0.4, 1.6, 0.8], exposure: 1.0, mirrors: ["oak", "marble"], blur: 2.4, bend: 0.04,
    views: { Bedroom: { p: [1.5, 1.55, 2.6], t: [-3.0, 0.95, -2.4] }, Living: { p: [-0.6, 1.5, -0.9], t: [4.6, 0.95, 2.0] }, Bathroom: { p: [-5.0, 1.6, -0.4], t: [-8.6, 1.0, 1.9] }, City: { p: [0.6, 1.6, 1.2], t: [0.2, 1.5, 5.5] } } },
  restaurant: { name: "Restaurant", sun: -0.4, high: 6, box: [[-10, 0, -7], [10, 4.3, 7]], walk: [-7.6, 8.4, -2.8, 6.2], probe: [1.6, 1.9, 0.6], exposure: 1.4, mirrors: ["oak", "marble_dark"], blur: 2.4, bend: 0.04,
    views: { Dining: { p: [-7.2, 1.7, 5.8], t: [2.2, 1.35, -2.6] }, Bar: { p: [2.6, 1.6, 0.6], t: [-1.0, 1.6, -7.0] }, Table: { p: [1.7, 1.35, 1.0], t: [-0.4, 0.85, 3.2] }, Wine: { p: [3.0, 1.55, 3.0], t: [10, 1.6, 1.4] } } },
};
export const PLACES = location.search.includes("only") ? { [new URLSearchParams(location.search).get("place")]: ALL[new URLSearchParams(location.search).get("place")] } : ALL;
