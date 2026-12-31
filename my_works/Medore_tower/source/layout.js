// Site layout: everything in metres. +Z = lake / marina / sea, -Z = boulevard / villas / canals, -X = entrance side.
export let seed = 11; export const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
export const rr = (a, b) => a + (b - a) * rnd(); export const pick = a => a[Math.floor(rnd() * a.length)];
export const C = { sand:'#b7a383', sand2:'#c6b392', lawn:'#66803f', lawn2:'#6f8947', asphalt:'#55565a', asphalt2:'#626364', paver:'#a8a59d', terra:'#9a6a50', curb:'#a5a298', water:'#1c4a52', sea:'#1f5560', beach:'#cfbf9f', plaza:'#817e76' };
// Lake outline measured from the reference flyover (camera solved from the tower's known size): arm beside the tower, peninsula, long bay to the skyscraper
// the bank beside the tower is one straight line at z = 78, parallel to the tower's face
export const LAKE = [[-130,78.2],[-128,78],[-125,78],[-118,78],[-100,78],[-60,78],[-18,78],[0,78],[8,78],[11,78],[13,78.6],[14.5,80.2],[15,84],[17,100],[22,126],[24,132],[33,145],[37,160],[42,180],[52,199],[68,214],[86,226],[106,235],[124,237],[138,231],[150,227],[163,229],[168,236],[162,250],[160,268],[162,296],[158,302],[146,308],[120,306],[98,308],[78,318],[62,330],[52,346],[46,362],[42,367],[10,368],[-6,367],[-14,360],[-30,353],[-48,350],[-70,354],[-92,357],[-110,355],[-128,347],[-142,334],[-158,322],[-166,308],[-176,298],[-186,290],[-187,278],[-182,276],[-168,276],[-165,272],[-164,258],[-160,255],[-138,254],[-118,248],[-100,239],[-86,225],[-78,206],[-74,184],[-74,164],[-80,146],[-91,126],[-104,113],[-118,104],[-130,99.5],[-132.4,97.5],[-133,94],[-132.6,83],[-131.6,79.6]];
const MZ = 150; // the highway, marina and coast sit this much further back so the full lake fits
export const setSeed = v => { seed = v; };
export const BLVD = [[-3600,-900],[-1900,-560],[-900,-250],[-480,-120],[-220,-82],[0,-80],[500,-80],[1200,-60],[2200,60],[3600,200]];
export const HWY = [[-3600,900],[-1800,560],[-700,440],[0,425],[800,430],[1800,520],[3600,860]].map(p => [p[0], p[1] + MZ]);
export const STREETS = [
  { p:[[-45,-80],[-45,-40],[-46,10],[-48,44],[-60,56]], w:13 }, { p:[[-45,-56],[-90,-58],[-138,-52],[-140,20],[-120,52],[-60,56]], w:9 },
  { p:[[44,-80],[44,-20],[60,16],[104,22],[134,12],[210,8],[290,30],[350,110],[352,340],[340,575]], w:11 },
  { p:[[-230,-84],[-262,-20],[-268,70],[-250,200],[-262,330],[-250,575]], w:16 }, { p:[[-262,-10],[-330,-40],[-470,10],[-640,60],[-900,40]], w:10 },
  { p:[[60,-96],[120,-260],[60,-430],[-60,-470],[-240,-500]], w:9, soft:1 }, { p:[[120,-260],[300,-300],[520,-250],[800,-320]], w:9, soft:1 },
  { p:[[330,110],[600,130],[1000,120],[1500,190]], w:14 }, { p:[[-268,180],[-600,220],[-1100,260]], w:14 }];
// the boulevard ends in a turning loop at both sides; ROAD = its middle line between them, bend(e, side) = way of the lane e metres from the middle round the end (1: +x, -1: -x)
export const ROAD = sample(BLVD, 14).filter(q => Math.abs(q[0]) < 1950), GAPS = [-45, 44, -230]; // GAPS: openings of the middle strip at the side streets
export const roadZ = x => { let b = ROAD[0]; for (const q of ROAD) if (Math.abs(q[0] - x) < Math.abs(b[0] - x)) b = q; return b[1]; };
const tip = side => { const P = side > 0 ? ROAD : ROAD.slice().reverse(), b = P.at(-1), a = P.at(-2), l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [b, [(b[0] - a[0]) / l, (b[1] - a[1]) / l]]; };
export const TURNS = [1, -1].map(s => { const [b, t] = tip(s); return [b[0] + t[0] * 36, b[1] + t[1] * 36]; });
export function bend(e, side) { const [b, t] = tip(side), at = (u, v) => [b[0] + t[0] * u - t[1] * v, b[1] + t[1] * u + t[0] * v], r = 14 + e, C = [at(-14, e), at(0, e)]; for (let a = 52; a <= 308.1; a += 25.6) C.push(at(36 - r * Math.cos(a * Math.PI / 180), r * Math.sin(a * Math.PI / 180))); C.push(at(0, -e), at(-14, -e)); const s = sample(C, 3), n = s.findIndex(p => Math.hypot(p[0] - C[1][0], p[1] - C[1][1]) < .01), m = s.findIndex(p => Math.hypot(p[0] - C.at(-2)[0], p[1] - C.at(-2)[1]) < .01); return s.slice(n, m + 1); }
// side streets the supercar may use; each open end is a turning circle.  The service road of the highway joins the two streets beside the lake
const HW52 = (() => { const s = sample(HWY, 8); return s.map((q, i) => { const a = s[Math.max(0, i - 1)], b = s[Math.min(s.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [q[0] + (b[1] - a[1]) / l * 52, q[1] - (b[0] - a[0]) / l * 52]; }); })();
const SERV = HW52.filter(q => Math.abs(q[0]) < 1400), servZ = x => SERV.reduce((b, q) => Math.abs(q[0] - x) < Math.abs(b[0] - x) ? q : b)[1];
export const SIDE = [...[2, 3, 4, 7, 8].map(i => ({ p: sample(STREETS[i].p, 6).filter(q => q[1] < servZ(q[0])), w: STREETS[i].w })), { p: SERV, w: 10 }], CIRCLES = [SIDE[2].p.at(-1), SIDE[3].p.at(-1), SIDE[4].p.at(-1), SERV[0], SERV.at(-1)];
export const onTurn = (x, z, g = 0) => TURNS.some(c => Math.hypot(x - c[0], z - c[1]) < 34 + g) || CIRCLES.some(c => Math.hypot(x - c[0], z - c[1]) < 17 + g);
export const CANALS = [ { p:[[430,-430],[400,-620],[520,-900],[470,-1300],[640,-1800],[600,-2600]], w:95 }, { p:[[520,-900],[800,-820],[1100,-940],[1500,-860],[2100,-1000]], w:70 },
  { p:[[470,-1300],[180,-1400],[-60,-1700],[-200,-2300]], w:65 }, { p:[[640,-1500],[1000,-1450],[1500,-1600]], w:55 }, { p:[[180,-470],[300,-520],[420,-560]], w:40 },
  { p:[[-1500,720],[-800,660],[-200,640],[300,700],[900,680],[1500,840]].map(p => [p[0], p[1] + MZ]), w:80 } ];
export const PONDS = [[-470,-450,42,26],[-900,-760,60,34],[-300,-900,50,34],[-1350,-1150,90,40],[-760,-1300,60,36]];
export const PARKS = [ // x,z origin, bays, direction(1 = along x)
  ...[-56,-44].map(z => ({ x:-132, z, n:22, d:1, nose:1 })), ...[-30,-18].map(z => ({ x:-124, z, n:16, d:1, nose:1 })), // nothing parks in front of the entrance
  { x:-146, z:206, n:18, d:1 }, { x:-146, z:218, n:14, d:1 }, { x:10, z:-36, n:10, d:1 }, { x:10, z:-48, n:10, d:1 }, { x:-222, z:62, n:12, d:1 }, { x:-222, z:74, n:12, d:1 }, { x:-160, z:180, n:12, d:1 }, { x:-160, z:192, n:12, d:1 }];
// ── forecourt (references: 2 Tower Entrance, tower base from above): curved kerbs, islands, the one-way lane of the moving cars and their bays ──
export const ANNEX = [7, 35, -27, -18.9, 5.9]; // low side building: x0, x1, z0, z1, height
export const APRON = [[-34,50],[-37.4,44],[-38,30],[-38,14],[-40.3,2],[-42,-8],[-41,-18],[-37,-25.5],[-30,-29.4],[-20,-30.2],[-4,-30.2],[20,-30.2],[42,-30.2]];
export const ISLES = [ // closed outlines; f: terra or stone
  { f:'terra', p:[[-71.5,-27],[-65,-30.4],[-58,-30.4],[-54.2,-27],[-55,-22.6],[-59.5,-21.4],[-65.5,-23.8]] },
  { f:'stone', p:[[-98,44],[-90,37.5],[-76,38.5],[-68,36.4],[-60.5,38],[-57,42.6],[-60,48],[-69,49.6],[-84,49.6],[-95,49]] },
  { f:'terra', p:[[-113,-9.6],[-97,-10],[-90.5,-6],[-90.5,1],[-95,4.2],[-102,-2.6]] },
  { f:'stone', p:[[-132,6],[-120,3.6],[-111,6],[-103,14],[-97.5,21.6],[-103,21],[-116,20],[-130,19.5]] }];
export const TERRA = [[-37.6,31],[-37.6,14],[-39.8,3],[-37,.5],[-34.6,8],[-34,20],[-34.6,30]];
export const AISLE = -34.6, LOOP = [[-131,-14],[-126,-5],[-108,0],[-96,14],[-84,22.6],[-68,26],[-54,20.6],[-48.6,6],[-48.4,-8],[-48.4,-20],[-51,-30.4],[-58,-34.5],[-64,AISLE],[-74,AISLE],[-86,AISLE],[-98,AISLE],[-110,AISLE],[-121,AISLE],[-128,-31.4],[-131,-24]];
const bay = (x0, i) => x0 + (i + .5) * 2.7; export const BAYS = [[bay(-132, 21), -41.4], [bay(-124, 12), -27.4], [bay(-132, 13), -41.4], [bay(-124, 5), -27.4], [bay(-132, 7), -41.4], [bay(-132, 17), -41.4]];
// the wood on the east side of the tower, from the boulevard down to the square; the footpath along the pool building stays open
export const WOODS = [[[50,-60],[84,-61],[120,-60],[124,-42],[122,-24],[106,-21],[84,-21.5],[60,-21],[50,-30]], [[50,31],[62,29],[80,32],[100,34],[105,48],[105,70],[98,84],[76,87],[60,84],[56,72],[50,58]]];
export const within = (x, z, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
// surface class of a plan colour: R asphalt · G planting · B paving · R+B water · black sand
const PAINT = new Set(['#dfe2e0', '#e8e8e4', '#f3f3f0', '#eeeeea', '#f0efeb']), SANDY = new Set([C.sand, C.sand2, C.beach, '#a99a6c', '#b3a27a', '#9a8a5c', '#a99a62', '#b9b3a4']), WATERY = new Set([C.water, C.sea, '#7fc9d8']);
const klass = c => { if (typeof c !== 'string' || c[0] !== '#') return '#00f'; if (WATERY.has(c)) return '#f0f'; if (PAINT.has(c) || c === C.asphalt || c === C.asphalt2 || c === '#8b887e' || c === '#85827a' || c === '#8a8880') return '#f00'; if (SANDY.has(c)) return '#000'; const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); return g >= r && g > b * 1.15 || (g > b * 1.35 && g > r * .88) ? '#0f0' : '#00f'; };
export function villaRows() { const L = [];
  for (let k = 0; k < 27; k++) for (let x = -2150; x < -150; x += 18.5) {
    const f = q => -225 - k * 62 + 46 * Math.sin(q * .0052 + k * .42) - Math.max(0, -q - 520) * .42, z = f(x), a = Math.atan2(f(x + 5) - z, 5);
    if (z < -1750 || Math.sin(x * .011 + k) > .93 || (x > -260 && z > -300)) continue;
    if (PONDS.some(p => Math.hypot(x - p[0], z - p[1]) < p[2] + 34)) continue;
    L.push({ x, z, a, k }); }
  return L; }
const spl = (g, p, close) => { g.beginPath(); const n = p.length, P = i => close ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))]; g.moveTo(...p[0]);
  for (let i = 0; i < (close ? n : n - 1); i++) { const a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2); g.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]); } };
export function sample(p, step = 6, close = false) { const n = p.length, out = [], P = i => close ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))];
  for (let i = 0; i < (close ? n : n - 1); i++) { const a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2), m = Math.max(2, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let k = 0; k < m; k++) { const t = k / m, u = t * t, v = u * t, q = j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * u + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * v); out.push([q(0), q(1)]); } }
  if (!close) out.push(p[n - 1]); return out; }
// points d metres outside the water line, with the outward direction (radians) as third value
const inLake = (x, z, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
export function shore(step, d) { const P = sample(LAKE, 4, true), out = []; let run = step; const A = P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) > 0 ? 1 : -1;
  P.forEach((p, i) => { const a = P[(i + P.length - 2) % P.length], b = P[(i + 2) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; run += Math.hypot(p[0] - P[(i + P.length - 1) % P.length][0], p[1] - P[(i + P.length - 1) % P.length][1]); if (run < step) return; const nx = A * (b[1] - a[1]) / l, nz = -A * (b[0] - a[0]) / l, x = p[0] + nx * d, z = p[1] + nz * d; if (inLake(x, z, P) || P.some(q => Math.hypot(q[0] - x, q[1] - z) < d * .8)) return; run = 0; out.push([x, z, Math.atan2(nz, nx)]); }); return out; }
// draws the ground plan; mask=true paints plantable ground green and everything else black
export function drawGround(cv, cx, cz, S, { mask = false, cls = false, blobs = [], fp = [], pads = [] } = {}) {
  const g = cv.getContext('2d', { willReadFrequently: true }), N = cv.width, k = N / S, px = S / N, D = px < .4, DD = px < .08;
  g.fillStyle = mask ? '#0f0' : cls ? '#000' : C.sand; g.fillRect(0, 0, N, N); g.setTransform(k, 0, 0, k, (S / 2 - cx) * k, (S / 2 - cz) * k); g.lineCap = 'round'; g.lineJoin = 'round';
  const col = (c, m = '#000') => mask ? m : cls ? klass(c) : c, G = '#0f0';
  const R = (x, z, w, h, c, m) => { g.fillStyle = col(c, m); g.fillRect(x, z, w, h); };
  const poly = (p, c, m, cl = true) => { spl(g, p, cl); g.fillStyle = col(c, m); g.fill(); };
  const line = (p, w, c, m, dash) => { spl(g, p, false); g.lineWidth = w; g.strokeStyle = col(c, m); g.setLineDash(dash || []); if (dash) g.lineCap = 'butt'; g.stroke(); g.setLineDash([]); g.lineCap = 'round'; };
  const circ = (x, z, r, c, m) => { g.beginPath(); g.arc(x, z, r, 0, 7); g.fillStyle = col(c, m); g.fill(); };
  const pat = (w, h, draw, c) => { if (mask) return '#000'; if (cls) return '#00f'; const t = document.createElement('canvas'); t.width = 256; t.height = Math.round(256 * h / w); const q = t.getContext('2d'); q.scale(256 / w, 256 / w); draw(q); const p = g.createPattern(t, 'repeat'); p.setTransform(new DOMMatrix().scale(w / 256)); return p; };
  if (!mask && !cls) { seed = 5; for (let i = 0; i < 260; i++) { const x = cx + (rnd() - .5) * S, z = cz + (rnd() - .5) * S, r = S * rr(.01, .05); const gr = g.createRadialGradient(x, z, 0, x, z, r); const c = pick(['216,196,154', '150,128,86', '226,208,170', '120,116,70']); gr.addColorStop(0, `rgba(${c},.35)`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.fillRect(x - r, z - r, 2 * r, 2 * r); } }
  // sea, beach, islands
  const coast = [[-9000,1500],[-3600,1560],[-2200,1180],[-1000,1120],[0,1060],[900,1090],[1700,1260],[2600,1500],[3600,1750],[9000,1900]].map(p => [p[0], p[1] + MZ]), sh = p => p.map(q => [q[0], q[1] + MZ]);
  g.beginPath(); g.moveTo(-9000, 9000); coast.forEach(p => g.lineTo(p[0], p[1] - 46)); g.lineTo(9000, 9000); g.fillStyle = col(C.beach); g.fill();
  spl(g, coast); g.lineTo(9000, 9000); g.lineTo(-9000, 9000); g.fillStyle = col(C.sea); g.fill(); line(coast, 26, '#7fc9d8');
  poly(sh([[430,1290],[640,1230],[860,1300],[900,1480],[760,1600],[520,1570],[400,1430]]), C.beach); poly(sh([[470,1310],[640,1260],[830,1320],[860,1470],[740,1560],[540,1530],[440,1420]]), '#b9b3a4', G); line(sh([[640,1240],[600,1150],[560,1050]]), 14, C.asphalt2);
  poly(sh([[-2300,1900],[-1500,1700],[-700,1760],[-900,1880],[-1700,2000]]), C.beach); poly(sh([[-1500,1500],[-1050,1330],[-820,1430],[-1200,1600]]), '#74774a', G);
  // green belts
  poly([[-900,-40],[-560,-70],[-300,-62],[-150,-62],[-148,10],[-200,50],[-300,60],[-560,190],[-900,180]], C.lawn, G); poly([[-3400,-300],[-2300,-250],[-1500,-60],[-1300,240],[-2200,420],[-3400,300]], '#74774a', G);
  poly([[330,-60],[600,-58],[900,-40],[1000,90],[700,100],[360,80]], '#84825a', G);
  // water
  CANALS.forEach(c => { line(c.p, c.w + 14, '#9a8a5c', '#000'); line(c.p, c.w, C.water); }); if (!mask && !cls) CANALS.slice(0, 2).forEach((c, i) => c.p.slice(1, -1).forEach(q => { g.beginPath(); g.ellipse(q[0] + 12, q[1] + 60, 13, 26, .4 + i, 0, 7); g.fillStyle = '#a99a62'; g.fill(); }));
  PONDS.forEach(p => { for (const [e, c] of [[7, '#6c7044'], [0, C.water]]) { g.beginPath(); g.ellipse(p[0], p[1], p[2] + e, p[3] + e, .5, 0, 7); g.fillStyle = col(c); g.fill(); } });
  // villa streets
  { const rows = {}; villaRows().forEach(v => (rows[v.k] ||= []).push([v.x, v.z])); Object.values(rows).forEach(r => { line(r.filter((_, i) => i % 6 === 0 || i === r.length - 1), 44, '#a99a6c', '#0a0'); line(r.filter((_, i) => i % 6 === 0 || i === r.length - 1), 7, '#85827a'); }); }
  // plazas around the lake
  const pav = pat(4, 4, q => { for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const v = 132 + ((i * 7 + j * 13) % 5) * 4; q.fillStyle = `rgb(${v + 4},${v},${v - 8})`; q.fillRect(i * .5, j * .5, .5, .5); q.strokeStyle = 'rgba(80,76,70,.35)'; q.lineWidth = .02; q.strokeRect(i * .5, j * .5, .5, .5); } });
  const fillPat = p => { g.fillStyle = p; g.fill(); };
  spl(g, [[-250,-66],[-150,-64],[60,-66],[300,-66],[338,40],[342,240],[340,420],[250,486],[60,490],[-120,486],[-246,470],[-250,300],[-246,100]], true); g.fillStyle = col(C.plaza); g.fill(); if (D) fillPat(pav);
  spl(g, [[-250,-64],[-160,-64],[-142,-52],[-146,16],[-170,40],[-240,50]], true); g.fillStyle = col(C.lawn, G); g.fill(); line([[-240,30],[-205,-10],[-160,-30],[-142,-56]], 10, '#b5b0a4');
  // paved plots with planting strips and a service lane under the outlying towers
  if (!mask) for (const [x, z, w, d, r] of pads) { if (Math.abs(x - cx) > S / 2 + 60 || Math.abs(z - cz) > S / 2 + 60) continue; g.save(); g.translate(x, z); g.rotate(-r); const Q = (e, c) => { g.fillStyle = col(c); g.fillRect(-w / 2 - e, -d / 2 - e, w + 2 * e, d + 2 * e); }; Q(21, C.curb); Q(20.3, C.asphalt); Q(15, C.curb); Q(14.6, C.lawn2); Q(10.5, C.plaza); g.fillStyle = col(C.plaza); g.fillRect(-4, -d / 2 - 15, 8, d + 30); g.fillRect(-w / 2 - 15, -3, w + 30, 6); g.restore(); }
  // roads
  const road = (p, w, o = {}) => { line(p, w + 2.4, o.soft ? '#b3a27a' : C.curb); line(p, w, o.soft ? '#8b887e' : C.asphalt); if (!o.soft && px < 1.2) { line(p, .22, '#dfe2e0', '#000', [4, 5]); } };
  STREETS.forEach(s => road(s.p, s.w, s));
  const BL_ = mask ? BLVD : ROAD.filter((_, i) => i % 4 === 0 || i === ROAD.length - 1); line(BL_, 46, '#b5b1a6'); line(BL_, 34, C.lawn2, G); if (!mask) for (const c of TURNS) { circ(...c, 35, '#b5b1a6'); circ(...c, 30, C.asphalt); circ(...c, 17, C.lawn2); } if (!mask) for (const c of CIRCLES) { circ(...c, 16.2, C.curb); circ(...c, 15, C.asphalt); }

  const off = (p, d) => { const s = sample(p, 60); return s.map((q, i) => { const a = s[Math.max(0, i - 1)], b = s[Math.min(s.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [q[0] - (b[1] - a[1]) / l * d, q[1] + (b[0] - a[0]) / l * d]; }); };
  for (const s of [-1, 1]) { line(off(BL_, s * 9), 12, C.curb); line(off(BL_, s * 9), 10.6, C.asphalt); if (px < 1.2) for (const e of [-1.75, 1.75]) line(off(BL_, s * 9 + e), .2, '#e8e8e4', '#000', [3, 6]); }
  line(HWY, 150, '#66703f', G); line(HWY, 74, '#a59f92'); for (const s of [-1, 1]) { line(off(HWY, s * 17), 27, C.asphalt); if (px < 1.8) for (const e of [-7, 0, 7]) line(off(HWY, s * 17 + e), .35, '#dfe2e0', '#000', [6, 10]); line(off(HWY, s * 52), 10, C.asphalt2); }
  if (px > .3) for (const [x, z] of [[-1350,670],[1350,630]]) for (const r of [70, 130, 190]) { g.beginPath(); g.ellipse(x, z, r, r * .7, .2, 0, 7); g.lineWidth = 11; g.strokeStyle = col('#8a8880'); g.stroke(); }
  // lake + promenade
  spl(g, LAKE, true); g.lineWidth = 16; g.strokeStyle = col('#b9b4a9'); g.stroke(); g.lineWidth = 3; g.strokeStyle = col('#c9c5bb'); g.stroke(); g.fillStyle = col(C.water); g.fill();
  // tower forecourt
  const warm = pat(2.4, 2.4, q => { const c = ['#b3a58c', '#a99b83', '#bbad94', '#a4967f', '#b7a990']; for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { q.fillStyle = c[(i * 3 + j * 7 + i * j) % 5]; q.fillRect((i - (j % 2) * .5) * .4, j * .6, .4, .6); q.fillRect((i - (j % 2) * .5 + 6) * .4, j * .6, .4, .6); q.strokeStyle = 'rgba(50,45,38,.45)'; q.lineWidth = .014; q.strokeRect((i - (j % 2) * .5) * .4, j * .6, .4, .6); } });
  R(-140, -64, 184, 118, C.asphalt); R(-226, 56, 40, 26, C.asphalt); R(-166, 174, 72, 52, C.asphalt); if (!mask) { line([[-120,110],[-104,124],[-92,146],[-87,168],[-88,188],[-94,208],[-104,224],[-122,236]], 4.4, C.lawn2); circ(-128, 140, 17, C.curb); circ(-128, 140, 16.4, C.asphalt); circ(-128, 140, 8, C.curb); circ(-128, 140, 7.4, C.lawn2); line([[-128,157],[-130,176]], 8, C.asphalt); line([[-145,140],[-166,140],[-200,150],[-246,150]], 8, C.asphalt); for (const [x, z, w, h] of [[70,150,5,46],[190,196,46,5],[-20,392,60,5],[-150,382,52,5],[96,392,5,40]]) { R(x - .4, z - .4, w + .8, h + .8, C.curb); R(x, z, w, h, C.lawn2); } }
  const cob = pat(1.6, 1.6, q => { for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const v = 122 + ((i * 5 + j * 11 + i * j) % 7) * 5; q.fillStyle = `rgb(${v + 3},${v},${v - 5})`; q.fillRect((i + (j % 2) * .5) * .2, j * .2, .2, .2); q.fillRect((i + (j % 2) * .5 - 8) * .2, j * .2, .2, .2); q.strokeStyle = 'rgba(60,57,52,.4)'; q.lineWidth = .016; q.strokeRect((i + (j % 2) * .5) * .2, j * .2, .2, .2); } });
  const area = (p, f) => { spl(g, p, true); g.lineWidth = .9; g.strokeStyle = col(C.curb); g.stroke(); g.fillStyle = mask ? '#000' : f === 'stone' ? (cls ? '#00f' : D ? cob : '#8b8882') : col(C.terra); g.fill(); };
  spl(g, APRON, false); g.lineTo(42, 50); g.closePath(); g.lineWidth = .9; g.strokeStyle = col(C.curb); g.stroke(); g.fillStyle = mask ? '#000' : cls ? '#00f' : (D ? warm : '#aea08a'); g.fill(); poly(TERRA, C.terra);
  WOODS.forEach(p => { if (!mask) { spl(g, p, true); g.lineWidth = 1; g.strokeStyle = col(C.curb); g.stroke(); poly(p, '#5d6b39', G); } });
  // drop-off circle
  circ(-68, 6, 25, C.asphalt); circ(-68, 6, 14.4, C.curb); g.beginPath(); g.arc(-68, 6, 14, 0, 7); g.fillStyle = mask ? '#000' : cls ? '#00f' : (D ? cob : '#8b8882'); g.fill(); circ(-68, 6, 8, C.lawn2, '#000');
  ISLES.forEach(o => area(o.p, o.f));
  if (px < .5) { for (let i = 0; i < 9; i++) { R(-52 + i * 1.2, -43, .6, 4, '#f3f3f0'); R(-54 + i * 1.2, 44, .6, 3.6, '#f3f3f0'); } for (const [x, z, a] of [[-48.4,-14,0],[-47.6,12,0],[-50,-52,1.57],[-90,-37,1.57]]) { g.save(); g.translate(x, z); g.rotate(a); g.fillStyle = col('#eeeeea'); g.beginPath(); g.moveTo(-.2, 3); g.lineTo(-.2, 0); g.lineTo(-.8, 0); g.lineTo(0, -2.2); g.lineTo(.8, 0); g.lineTo(.2, 0); g.lineTo(.2, 3); g.fill(); g.restore(); } }
  PARKS.forEach(p => { const L = p.n * 2.7; if (p.nose) for (const x of [p.x - 2.2, p.x + L + 2.2]) { circ(x, p.z + 2.6, 3, C.curb); circ(x, p.z + 2.6, 2.6, C.lawn2, '#000'); } R(p.x - 2.4, p.z - .4, L + 4.8, 6, C.curb); R(p.x - 2, p.z, L + 4, 5.2, C.terra); if (px < .4) for (let i = 0; i <= p.n; i++) R(p.x + i * 2.7 - .06, p.z, .12, 5.2, '#f0efeb'); R(p.x - 2, p.z, 1.8, 5.2, C.lawn, '#000'); R(p.x + L + .2, p.z, 1.8, 5.2, C.lawn, '#000'); });
  for (const [x, z] of [[140,96],[170,150],[150,200],[60,60],[230,130],[260,200]]) { circ(x, z, 5.6, C.curb); circ(x, z, 5, C.lawn2, '#000'); }
  for (const [x, z, w, h] of [[118,70,40,5],[210,100,46,6],[122,-2,5,18],[64,30,30,5]]) { R(x - .4, z - .4, w + .8, h + .8, C.curb); R(x, z, w, h, C.lawn2, '#000'); }
  if (mask) { g.fillStyle = '#000'; fp.forEach(f => g.fillRect(f[0] - f[2] / 2 - 3, f[1] - f[3] / 2 - 3, f[2] + 6, f[3] + 6)); g.fillRect(-40, -34, 86, 100); }
  else if (!cls) { g.fillStyle = 'rgba(24,24,18,.38)'; g.beginPath(); for (const b of blobs) { if (Math.abs(b[0]) < 290 && Math.abs(b[1]) < 290) continue; const r = b[2]; if (Math.abs(b[0] - cx) > S / 2 + 60 || Math.abs(b[1] - cz) > S / 2 + 60) continue; g.moveTo(b[0] + r, b[1]); const h = b[3] || 0; if (h) { continue; const dx = h * .55, dz = h * .42, w = b[2] / 2, d = b[4] / 2; g.moveTo(b[0] - w, b[1] + d); g.lineTo(b[0] - w + dx, b[1] + d + dz); g.lineTo(b[0] + w + dx, b[1] + d + dz); g.lineTo(b[0] + w + dx, b[1] - d + dz); g.lineTo(b[0] + w, b[1] - d); g.lineTo(b[0] - w, b[1] - d); g.closePath(); } else g.ellipse(b[0] + r * .4, b[1] + r * .3, r, r * .85, 0, 0, 7); } g.fill(); }
  g.setTransform(1, 0, 0, 1, 0, 0); return cv; }
