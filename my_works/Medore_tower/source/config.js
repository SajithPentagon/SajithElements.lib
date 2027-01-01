// ── Central look + quality settings ──────────────────────────────────────────
// Everything that controls light, shadow, reflections, exposure and cost lives here.
export const CONFIG = {
  startTime: 0,                        // light on load: 0 morning, 1 golden hour, 2 night. It changes only with the slider or the Light On button (night)
  masterPlanSpeed: 3,                  // camera speed in the Master plan chapter (1 = same as the other chapters)
  dragSpeed: -.55,                     // turning the view with the mouse: below 0 a drag to the right turns the view to the left, above 0 to the right; the size is the speed
  look: { back: 4, wheel: 1, gym: 4, pan: 22 },          // inside, while the camera walks: seconds after a drag until the view turns back to the way ahead; wheel = how far one step of the mouse wheel moves the camera along its way; gym = a click in the gym stops the walk gently for so many seconds, or until the view has been left alone for that long (0 = off); pan = degrees the camera turns aside meanwhile
  detail: { fade: 22 },                 // plants: metres over which the full model melts into the simple one; where that starts is `near` in quality below, for cars and people `near`, `mid`, `far` in cars and people
  doubleClick: { step:.36, nearest:14, seconds:1.6 },   // each double-click moves to 36 % of the distance, never closer than 14 m
  autoplay: 'drive', // what plays on load: 'entrance' the last steps to the entrance while the supercar drives in, 'drive' the drive-in, which ends at the entrance, 'lobby' flies from outside into the lobby, false shows a still view of the tower
  // lobby: gold = colour of its light, 0 white, 1 golden white as in the reference pictures; speed of the camera walk (2 = twice as fast), brightness of its lamps, contrast between the glowing slots and the walls (0 even), of the daylight through the glass and of the morning sun on the floor
  lobby: { gold: 1, speed: 1, lamps: .36, contrast: .45, sky: .9, sun: .8 },
  // dots: brightness of the dotted lights in the two triangles, day and night (0 off).  twinkle: how fast each lamp switches on and off by itself (0 = always on).  depth: thickness of the side with the sign and the entrance, 1 = 38 m, .9 = 10 % thinner, cut at the pool edge. tint: reflection colour of the glass, deep: colour seen through it
  // scenes: wait = every scene ends in a slow turn and shows the button to the next one (false: the outdoor tour runs on by itself); turn, mouse = strength of that turn and of the answer to the mouse (0 none), mouseInside = the same in the lobby and the rooms;
  // again = seconds without input until the slow turn starts again; places = more buttons in the lobby and the office after the interior sections, e.g. 'Pool'
  // outside = menu entries while the camera is outside the building (inside the lobby and the office all are shown)
  // greet = seconds the views of the menu stay open by themselves when a scene has ended
  // skip = text of the button during the drive-in that goes straight to the entrance ('' for none)
  // interiors = buttons at the tower entrance; enter = text of the button beside the one to the next scene, which leads into the lobby ('' for none)
  // next = inside the tower a button with the name of the next section above the exit and on the lift; names = other names on the buttons for a scene
  scenes: { interiors: ['Lobby', 'Office', 'Health', 'Bathroom'], enter: '', next: true, names: { Health: 'Gym & Play Area' }, skip: 'Skip Intro', outside: ['Location', 'Drive in', 'Lakefront', 'Entrance', 'Pool', 'Night'], wait: true, turn: 1, mouse: 1, mouseInside: .3, greet: 5, again: 8, places: [] },
  // chrome word in the lobby: at = its middle (x, height, z in metres), height of the letters in metres
  welcome: { at: [-6, 5.1, -3.5], height: 1.18 },
  // office: height of its floor in metres (0 to 100 floors up the west side), speed of the camera and the same four light settings
  office: { height: 96, speed: 2, lamps: .34, contrast: .25, sky: 1.75, sun: 1.0 },
  // rooms: gym, golf simulator and billiards (health), stone bath and sauna (bath).  height of the lowest room above the ground (health needs 21 m, bath 10 m below the office), speed of the camera and the same four light settings
  rooms: { health: { height: 70, speed: 2, lamps: .50, contrast: .14, sky: 1.6, sun: .9 }, bath: { height: 58, speed: 2, lamps: .62, contrast: .22, sky: 0, sun: 0 } },
  // studio: the supercar beside the entrance; a click on it opens the car studio.  at = place (x, height, z), heading = direction of its front in degrees (0 = towards the lake, -90 = away from the tower), from = where it waits on the road (x, z), arrive = seconds of its drive to the entrance, ahead = seconds before the camera stops there that it sets off, room = first background (White, Black, Blue, Warm), way = metres it drives to the middle, bend = how far it turns on the way, seconds = length of that drive,
  // door = how a door opens (up, outwards, tilt in degrees), turn = degrees per second of the slow rotation, far = metres up to which the parked car is drawn, tag = its label ('' for none), inside = the car studio opens on the driver's seat (false: outside view), paint = first colour
  studio: { at: [-29.2, .03, -15.6], heading: -10, from: [-8, -36], arrive: 5.6, ahead: 3.6, room: 'Blue', way: 10, bend: 24, seconds: 4.6, door: [48, 27, 4], turn: 7, exposure: 1.05, far: 320, tag: 'Drive', inside: false, paint: 'Orange' },
  // drive: the visitor drives the supercar with the arrow keys or the arrows on the screen.  button = its name in the car, view = first view ('inside' or 'outside'), top = highest speed in km/h, pull = acceleration in metres per second squared, start = where the car is put when the drive begins [x, z, heading in degrees; 180 faces the main road]
  drive: { button: 'Start Driving', start: [-44.5, 2, 180], view: 'outside', top: 180, pull: 8 },
  // sound: on = false: every load starts muted, the button at the top right turns it on; engines and tyres on the road and the racing car; browsers allow it only after the first click or key. volume 0 to 1, traffic and race weigh the two
  sound: { on: false, volume: .7, traffic: 1, race: 1 },
  tower: { depth: .9, dots: 1, twinkle: 1, glow: 1, /* light round the foot of the tower after dark: on the ground, up the glass, on people and plants (0 off) */ floors: .045,   /* floors = seconds the rising bar of light takes per floor in the Lakefront view (0 none) */ tint: '#93c9de', deep: '#1a4f62', panelTint: '#5f9fb8', panelDeep: '#143b4b', baseTint: '#7ab2c6', baseDeep: '#164252' },
  driveIn: { road:19, orbit:9, repeat:false, toEntrance:true, leave:2.9, flight:6.6, glide:1.8, speed:[120, 200], shade:.40, contrast:1.35, shake:1, blur:1 },      // speed = km/h at the start and the end of the road; contrast = contrast of the Porsche; seconds: through the traffic behind the Porsche, then around and over the tower; shade = brightness of the Porsche's own paint (1 = as in the model); shake = camera movement while it follows the Porsche (0 none), blur = motion blur of the surroundings (0 none, 1 = as set in grade.motion); toEntrance = fly on to the entrance and wait there (false: wait over the tower); leave = seconds before the end of the round flight at which it turns off to the entrance, flight = seconds of that way, glide = how long the old speed lasts; repeat = start the drive again at its end, false = go on with the tour
  // cars: mix = how often each model appears (0 = never), traffic = metres between cars in a boulevard lane, highway = cars per lane, parked = share of the parking bays kept, court = cars that drive in the court and in and out of the bays (0 to 6), buses = share of buses, near/mid/far = metres where the detail level changes
  cars: { mix: { v50:32, x7:30, m4:20, m3:12, r8:3, lambo:1, p1:1, porsche:1 }, traffic: 96, highway: 6, parked: .5, court: 3, buses: .05, near: 24, mid: 60, far: 230, max: 1500 },
  // walking people: count per place, near = metres up to which the detailed body is drawn, max = drawn at all, shadows = metres with a shadow
  people: { count: { promenade: 20, plaza: 4, waterfront: 8, pool: 2, lobby: 2 }, near: 26, max: 320, shadows: 140 },
  // pool water: flow = speed of the current (1 = metres per second at the waterfall), waves = height of the ripples, mirror = strength of the reflection (1 = like real water), far = metres up to which the mirror is drawn
  pool: { flow: 1.1, waves: .13, mirror: 1.15, far: 130 },
  // motor boats on the lake: count = running boats (0 none), speed in metres per second, moored = boats at the jetty [x, z, direction]
  boats: { count: 5, speed: 8, moored: [[-172, 284, 1.87], [-160, 281, 1.67], [-154, 266, 2.77]] },
  // nature colours (from my_world_cartoon).  trees / palms = colours the plants are picked from, autumn = share of golden trees,
  // grass, sand = [darker, lighter] patches, cover = how much of the open sand carries grass (0 desert, 1 all green)
  nature: {
    leaf:'#66875a', trees:['#567a4e','#66875a','#77965d','#4b6d50','#8ba268','#5a7f5a'], gold:['#a88d50','#a97f50','#949060'], autumn:.07,
    palm:'#6f8c5a', palms:['#6f8c5a','#638356','#819a64'],
    grass:['#7b8b61','#86966c'], sand:['#b5a084','#c9b494'], cover:.72 },
  exposure: 1.0,                       // global multiplier on the per-time-of-day exposure below
  // zen tints the upper sky, zh is the height where the tint is full (smaller = blue closer to the horizon); sat restores the blue that ACES takes out of the photographed skies
  // (dir = sun irradiance, env = sky/bounce light from the captured probe, hemi = sky level used by glass and water)
  // nearby places, opened with a button in every outdoor view.  places: group, colour, [name, kilometres, metres on the map: x to the south-west, z to the sea]; without the two metres a place is only in the list
  // road distances measured on OpenStreetMap from the tower (walking distance for JLT Park and Armada)
  nearby: { button: 'Nearby Places', title: 'Nearby Places', fov: 40, places: [
    ['Hotels', '#8a5cf0', [["Armada BlueBay Hotel", 1.2, -497, 292], ["Mövenpick Jumeirah Lakes Towers", 1.9, 746, 213], ["Pullman Jumeirah Lakes Towers", 2.6, -1204, 296], ["Millennium Place Marina", 4.4, 412, 708], ["Sofitel Dubai Jumeirah Beach", 4.5, 330, 1340], ["JW Marriott Hotel Marina", 4.6, -367, 879]]],
    ['Schools & Day Care', '#2f86e8', [["Chubby Cheeks Nursery", 3.7, 2892, -470], ["Emirates International School, Meadows", 3.8, -338, -1247], ["Dubai International Academy", 4.8, -2869, -2072], ["Dubai British School Emirates Hills", 6.0, -425, -3027], ["Regent International School", 6.3, -3463, -952], ["Dubai College", 7.0, -5013, 929], ["American School of Dubai", 8.6, -5053, -776]]],
    ['Hospitals', '#e24a4a', [["Emirates Hospital", 5.5, -1144, 1315], ["Mediclinic Springs", 5.7, -390, -3102], ["Saudi German Hospital", 7.5, -4872, -1088], ["Al Zahra Hospital", 8.9, -5364, -237]]],
    ['Leisure', '#35a35a', [["JLT Park", 0.9, -515, 264], ["Emirates Golf Club", 4.4, -2555, -424], ["Bluewaters Island", 4.8, 605, 2464], ["The Beach, JBR", 5.0, 451, 1488]]],
    ['Sea Ports', '#1f9aa8', [["Jebel Ali Port", 13.8], ["Mina Rashid", 32.3]]],
    ['Shopping Malls', '#e0559e', [["Ibn Battuta Mall", 4.3, 3691, 71], ["Dubai Marina Mall", 5.1, -303, 819], ["The Springs Souk", 7.8, -2771, -4019], ["Palm Jumeirah Mall", 8.2, -3367, 3611], ["Mall of the Emirates", 11.1]]],
    ['Attractions', '#e88a1a', [["Ain Dubai", 5.1, 472, 2330], ["Skydive Dubai", 6.2, -1077, 2245], ["Burj Al Arab", 12.6], ["Burj Khalifa", 21.1]]] ] },
  // lights after dark, 1 = as designed, 0 = off: street lamps, traffic signals, lamps of the cars, lamps round the pool
  lights: { street: 1, signals: 1, cars: 1, pool: 1 },
  // time of day: 0 soft morning sun · 1 golden hour · 2 night.  sun = direction, elev = sun height in the source HDRI (degrees)
  // fd = distance fog density: 0 is no fog, .0001 a light haze.  fill = soft light on shaded walls
  // top, mid, hor = painted sky from the zenith to the horizon, lit / shade = the two sides of the clouds, scan = 1 uses the photographed night sky instead
  times: [
    { sun:[-.62,.62,.44], elev:42.93, sky:.86, dir:3.7, dirC:'#ffdcae', hemi:1.15, fill:1.75, up:'#d9e5ef', gnd:'#b3ab84', env:1.15, fog:'#dfe6e6', fogK:.95, fd:0, sat:1, zen:[1,1,1], zh:.42, night:0,   led:0,    exp:.70, water:1.0, top:'#4c86ba', mid:'#94bbd6', hor:'#e3e8e4', lit:'#fff3e4', shade:'#a9b9c8', scan:0 },
    { sun:[.68,.56,.40],   elev:19.12, sky:.90, dir:3.9, dirC:'#ffc48c', hemi:1.10, fill:1.35, up:'#d6d3dc', gnd:'#b39c78', env:.95, fog:'#ecd2b4', fogK:.95, fd:0, sat:1, zen:[1,1,1], zh:.42, night:.05, led:.08,  exp:.70, water:.70, top:'#5b80b0', mid:'#b9b4bd', hor:'#eed3ae', lit:'#ffe2c2', shade:'#a49fb0', scan:0 },
    { sun:[.55,.24,.80],   elev:2.07,  sky:.30,  dir:.26, dirC:'#a9b8e6', hemi:.42, fill:.10, up:'#5b74b8', gnd:'#3a3a48', env:.75, fog:'#4a5c8c', fogK:.30, fd:0, sat:.55, zen:[.50,.72,1.25], zh:.42, night:1,   led:3.0, exp:1.12, water:.05, top:'#18212e', mid:'#263341', hor:'#3d4c5b', lit:'#46505f', shade:'#1c2532', scan:1 } ],
  shadows: { nearExtent:300, farExtent:1750, bias:-.0005, normalBias:.35, soft:3.2, farSoft:1.7 },   // soft = edge blur near the tower (texels), farSoft = blur of long building shadows (metres)
  // global illumination: sunlit ground seen from above, blurred, bounced onto walls and trees; sky light is reduced between tall buildings
  gi: { extent:900, size:512, bounce:1.35, occlusion:1.0 },
  // cinematic finish (needs post): contrast, warm highlights / cool shadows, highlight glow, darker corners
  grade: { contrast:.04, split:.15, bloom:.05, vignette:.08, motion:.044, motionMax:.22, streaks:.5 },
  reflections: { glass:.42, glassBlur:1.9, windows:.65, probeHeight:46, probeRadius:620 },   // glass = tower mirror strength (0 matt colour, 1 full mirror), windows = other buildings;   // one captured probe per time of day, sphere-projected
  ao: { radius:5.5, strength:1.05, power:1.35 },
  // auto picks: phones → low, integrated GPUs → medium, everything else → high.  Force with ?q=low|medium|high.  dpr = sharpness: picture dots per screen dot, at most; pixels = most dots of a picture; dprMin = never less sharp than this when the device is slow
  quality: {
    low:    { post:true,  msaa:4, ao:0,  dpr:2, pixels:1.9e6, dprMin:1.3,    shadow:2048, far:1024, probe:128, ground:2048, plants:.5, near:50,  trim:600,  lake:384 },
    medium: { post:true,  msaa:4, ao:6,  dpr:1.25, shadow:4096, far:2048, probe:256, ground:4096, plants:1,  near:70,  trim:1000, lake:512 },
    high:   { post:true,  msaa:4, ao:12, dpr:2,    shadow:4096, far:4096, probe:512, ground:4096, plants:1,  near:120, trim:1800, lake:1024 } } };
