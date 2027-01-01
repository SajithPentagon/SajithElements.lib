// Office on the west side of the tower, 96 m up, and the lift cabin that leads to it (office.py → office.min.glb + tex/office.webp).
// Light works as in the lobby: three ray-traced grey maps, mixed with the time of day.  Behind the window is the real city.
import * as THREE from 'three'; import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'; import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import RANGE from './office.range.json'; import { CONFIG } from './config.js'; import * as S from './shaders.js'; import { breath } from './later.js'; import { VS, END, light, maps, mirror, glow, plain, film, LEAVES, SEAM, CLIP } from './lobby.js';
const C = CONFIG.office, Y = C.height, LIFT = [13.545, .12, -2.5]; // floor height, door line of the last lift on the left
// the office can be shown on any floor: setFloor(height) moves the room, its walls, its camera and its door there (no value = back to its own floor)
export let dy = 0; let moveRoom = null; export function setFloor(y) { dy = y == null ? 0 : y - Y; DOOR[1] = Y + dy + 1.75; moveRoom?.(); }
const LIGHT = light(RANGE, C, 'uniform float uDy;vec3 lampC(float l){return mix(vec3(1.05,.90,.74),vec3(1.15,.76,.42),smoothstep(.35,1.5,l));}', `
// what polished surfaces see of this room: the bright window to the west, a pale ceiling, dark walls
vec3 seen(vec3 R,float blur){float up=R.y*.5+.5,w=smoothstep(.25-.35*blur,.55+.4*blur,-R.x)*(1.-smoothstep(.35,.75,abs(R.y)));float b=smoothstep(.04,.07+.2*blur,abs(fract(R.z/max(.2,-R.x)*1.9)-.5));vec3 c=mix(vec3(.13,.115,.10),vec3(.62,.60,.57)*mix(1.,.45,uNight),smoothstep(.55,.95,up));return mix(c,uSky*.85+vec3(.02),w*b);}
float fb(vec2 p){return vn(p)*.55+vn(p*2.1+7.)*.28+vn(p*4.3+3.)*.17;}
`);
const N_ = 'vec3 V=normalize(cameraPosition-vW),N=normalize(vN);if(dot(N,V)<0.)N=-N;vec3 r=room(vL);float F=.045+.955*pow(1.-max(dot(N,V),0.),5.);';
const FS = { matte: 'gl_FragColor=vec4(vC*room(vL),1.);', gloss: N_ + 'gl_FragColor=vec4(vC*r+seen(reflect(-V,N),.3)*F*.7,1.);',
  marble: N_ + 'vec2 p=vW.xz+vW.y*.7;float a=abs(fb(p*1.6+vec2(fb(p*2.),fb(p*2.+9.))*1.6)-.5);vec3 c=vC*(1.-.30*smoothstep(.035,0.,a)*fb(p*3.));gl_FragColor=vec4(c*r+seen(reflect(-V,N),.15)*F*.9,1.);',
  leather: N_ + 'float g=vn(vec2(vW.x-vW.z*.6,vW.y-90.)*230.)*.5+vn(vec2(vW.z+vW.x*.4,vW.y-90.)*310.)*.5;g=mix(g,.5,smoothstep(1.5,5.,distance(cameraPosition,vW)));gl_FragColor=vec4(vC*r*(.93+.14*g)+seen(reflect(-V,normalize(N+(g-.5)*.25)),.9)*(.035+F*.35),1.);',
  fabric: 'float g=vn(vec2(vW.x+vW.z,vW.y)*260.);g=mix(g,.5,smoothstep(1.,4.,distance(cameraPosition,vW)));gl_FragColor=vec4(vC*room(vL)*(.86+.28*g),1.);',
  wood: N_ + 'float g=vn(vec2((vW.x+vW.z)*38.,vW.y*1.6))*.6+vn(vec2((vW.x+vW.z)*110.,vW.y*4.))*.4;gl_FragColor=vec4(vC*r*(.78+.44*g)+seen(reflect(-V,N),.8)*F*.25,1.);',
  metal: N_ + 'float b=vn(vec2((vW.x+vW.z)*170.,vW.y*1.7));b=mix(b,.5,smoothstep(3.,12.,distance(cameraPosition,vW)));gl_FragColor=vec4(vC*(.95+.1*b)*(r*.65+seen(reflect(-V,normalize(N+vec3(b-.5,0.,b-.5)*.06)),.5)*.8),1.);',
  // brushed bronze over dark stone, brightest under the light slot, with faint gilded arcs
  stone: N_ + `vec2 p=vec2(vW.x,vW.y-uDy);float D=distance(cameraPosition,vW),h=p.y-${Y.toFixed(1)};float w=fb(p*1.1),f=vn(vec2(p.x*46.+w*14.,p.y*15.+w*9.))*.6+vn(p*vec2(95.,60.))*.4;f=mix(f,.5,smoothstep(7.,16.,D));
float m=smoothstep(.40,.72,fb(p*.9+3.)*.55+f*.35+smoothstep(1.2,3.4,h)*.22);float arc=0.;for(int i=0;i<4;i++){vec2 c=vec2(-18.2+float(i)*1.55,${(Y + 2.55).toFixed(2)}+.35*sin(float(i)*2.3));float rr=.62+.2*sin(float(i)*4.1),d=length(p-c)-rr-.10*(fb(p*3.)-.5);arc+=smoothstep(.022,0.,abs(d))*smoothstep(.2,-.5,p.y-c.y)+.35*smoothstep(0.,-.25,d)*smoothstep(-.6,.0,d)*.4;}
vec3 c=mix(vec3(.035,.030,.027),vec3(.40,.25,.105),m*(.45+.9*f))+vec3(.75,.50,.22)*arc*.35;gl_FragColor=vec4(c*r+seen(reflect(-V,N),.5)*F*.35,1.);`,
  rug: `vec3 N=normalize(vN);vec2 p=abs(N.z)>.5?vW.xy*2.4+40.:vW.xz;float D=distance(cameraPosition,vW);vec2 q=vec2(p.x*.94+p.y*.34,p.y*.94-p.x*.34);vec2 w=vec2(fb(q*.7),fb(q*.7+17.))*1.7;float s=fb(vec2(q.x*.24,q.y*1.35)+w*.62),t=fb(vec2(q.x*.8,q.y*4.6)+w*1.1);
float k=smoothstep(.50,.565,s*.74+t*.28)*smoothstep(.26,.46,fb(q*.42+5.));vec3 c=mix(vec3(.60,.585,.555),vec3(.42,.415,.41),smoothstep(.35,.7,fb(q*1.3+w)));c=mix(c,vec3(.075,.088,.108),k*.92);float g=vn(p*190.)*.6+vn(p*90.)*.4;g=mix(g,.5,smoothstep(1.5,6.,D));gl_FragColor=vec4(c*room(vL)*(.80+.40*g),1.);` };
const FLOOR = `uniform sampler2D tDiffuse;uniform float uRef;uniform vec3 color;varying vec4 vP;
void main(){vec2 p=vW.xz;float D=distance(cameraPosition,vW),fw=max(fwidth(p.x),fwidth(p.y));vec2 s=vec2(2.4,2.4),id=floor(p/s),q=p+vec2(h21(id)*19.,h21(id+9.)*23.);vec2 w=vec2(fb(q*.8),fb(q*.8+31.))*2.2;
vec3 m=mix(vec3(.300,.292,.282),vec3(.170,.167,.165),smoothstep(.32,.72,fb(q*.55+w*.8)));m=mix(m,vec3(.36,.345,.325),smoothstep(.55,.8,fb(q*vec2(2.4,.7)+w))*.5);float a=abs(fb(vec2(q.x*.30+q.y*.24,q.y*1.05-q.x*.75)+w*.32)-.5),b=abs(fb(q*vec2(1.7,.8)+w*.5+5.)-.5);m=mix(m,vec3(.74,.72,.69),smoothstep(.0085+fw*.4,.0,a)*smoothstep(.45,.62,fb(q*.9+2.))*.9+smoothstep(.006+fw*.3,.0,b)*.22*fb(q*2.));
vec2 e=abs(fract(p/s)-.5)*s;float j=min(s.x*.5-e.x,s.y*.5-e.y);m*=1.-.4*smoothstep(.003+fw,.001,j)*smoothstep(.03,.004,fw);
vec3 V=normalize(cameraPosition-vW);float F=.09+.85*pow(1.-max(V.y,0.),4.);vec3 r=room(vL),o=uSky*.9+vec3(.03);vec3 R=vec3(.3)*mix(1.,.5,uNight);
if(uRef>.01){vec2 u=vP.xy/vP.w;vec4 k=vec4(0.);for(int i=0;i<9;i++){vec4 t=texture2D(tDiffuse,u+vec2(float(i-4)*.0007,(float(i-4)+h21(gl_FragCoord.xy)-.5)*.0013));t.rgb=min(t.rgb,vec3(4.));k+=vec4(mix(o,t.rgb,t.a),1.);}R=mix(R,k.rgb/k.a,uRef);}
gl_FragColor=vec4(m*r*(1.-F*.6)+R*F*.62,1.);`;
export const inside = p => p.x > -20.75 && p.x < -11.3 && p.z > -6.7 && p.z < 9.7 && p.y > Y + dy && p.y < Y + dy + 3.6;
export function keepIn(p) { const c = THREE.MathUtils.clamp; p.set(c(p.x, -20.2, -12.5), c(p.y, Y + dy + .7, Y + dy + 3), c(p.z, -6, 8.5)); }
const mix_ = (a, b, t) => a + (b - a) * t;
export async function loadOffice(U, glb, lm) { const [g, tL] = await Promise.all([new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength), ''), maps(lm)]), room = new THREE.Group(), cab = new THREE.Group(), u = { ...U, tL: { value: tL }, uDy: { value: 0 } }, leaves = []; let floor;
  const mk = f => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: S.NOISE + LIGHT + 'void main(){' + f + END, side: THREE.DoubleSide }), M = Object.fromEntries(Object.entries(FS).map(([k, f]) => [k, mk(f)])); Object.assign(M, { wall: M.matte, vc: M.matte, lamp: glow(U, 'vec3(1.,.80,.52)', '2.6,1.)'), fire: glow(U, 'vec3(1.,.45,.14)', '3.4,1.)'), glassy: new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: S.NOISE + LIGHT + 'void main(){vec3 V=normalize(cameraPosition-vW),N=normalize(vN);if(dot(N,V)<0.)N=-N;float F=.05+.95*pow(1.-max(dot(N,V),0.),5.);vec3 R=reflect(-V,N);gl_FragColor=vec4(abs(N.x)>.98?vec3(.36,.33,.30)*mix(1.,.6,uNight)*(.6+.8*smoothstep(-.2,.9,R.y)):seen(R,.2)+vec3(.03),clamp(F*.8+.015,0.,.8));' + END, side: THREE.DoubleSide, transparent: true, depthWrite: false }) });
  // bodies of the lift doors, behind the panels that lobby.js slides; ray traced standing free, with sun on them, so they take the even lamp light of the lift lobby instead
  M.leaf = mk(CLIP + FS.metal.replace('room(vL)', 'lampC(.8)*(.60+.09*clamp(vW.y/2.4,0.,1.))*mix(1.,.78,uNight)'));
  g.scene.updateMatrixWorld(true); const l = []; g.scene.traverse(o => o.isMesh && l.push(o)); const b = breath(); for (const o of l) { await b(); const n = o.material.name, ge = plain(o), k = o.name.replace(/^OFF_/, ''), lift = /^(cab|leaf)/.test(k);
    if (lift) ge.translate(LIFT[0] - 40, LIFT[1], LIFT[2]); else ge.translate(0, Y, 0);
    if (k.startsWith('leaf')) { const p = ge.attributes.position, s = k.startsWith('leafl') ? -1 : 1, end = s < 0 ? 12.95 : 14.14; for (let i = 0; i < p.count; i++) p.setX(i, mix_(SEAM, end, Math.min(1, Math.max(0, (p.getX(i) - LIFT[0]) * s / .583)))); ge.translate(0, 0, .063); }
    if (n === 'floor') { floor = mirror(ge, u, S.NOISE + LIGHT + FLOOR + END, 'OFF_floor', 4); room.add(floor); continue; }
    const m = new THREE.Mesh(ge, k.startsWith('leaf') ? M.leaf : M[n] || M.matte); m.name = 'OFF_' + k; m.layers.set(1); if (n === 'glassy') m.renderOrder = 6; else m.layers.enable(4); (lift ? cab : room).add(m); if (k.startsWith('leaf')) leaves.push([m, k.startsWith('leafl') ? LEAVES[0] : LEAVES[1]]); }
  moveRoom = () => { room.position.y = dy; u.uDy.value = dy; room.updateMatrixWorld(true); }; moveRoom();
  let open = 0; floor.setUp(() => room.visible && root.mirror); const root = { room, cab, mirror: true, get open() { return open; }, size: (w, h) => floor.getRenderTarget().setSize(w, h),
    // cams: the camera now and in the next second; the lift opens for it
    update(dt, cams, near) { room.visible = inside(cams[0]); cab.visible = near; const on = cams.some(p => p.y < 5 && Math.abs(p.x - LIFT[0]) < 1.6 && p.z < -.2 && p.z > -4); open = Math.min(1, Math.max(0, open + (on ? dt / 1.1 : -dt / 1.4))); const e = root.slide = open * open * (3 - 2 * open); for (const [m, [s, way]] of leaves) m.position.x = s * way * e; } }; return root; }
// ── camera: along the shelves past the lounge to the desk, then round to the window and the city, and at last to the door
const P = (t, a, b, f) => [t / C.speed, [a[0], Y + a[1], a[2]], [b[0], Y + b[1], b[2]], f];
export const OFFICE = [P(0, [-13.15, 1.72, -5.5], [-17.2, 1.15, 6], 50), P(4, [-13.1, 1.68, -3.1], [-17.0, 1.12, 6.4], 50), P(8, [-13.2, 1.62, .4], [-17.0, 1.1, 8], 49), P(11.5, [-14.2, 1.6, 2.6], [-18.6, 1.1, 8.6], 48), P(15, [-16.0, 1.62, 3.3], [-24, .7, 4.6], 48), P(18.5, [-17.0, 1.66, 3.0], [-24, .5, -1.5], 49), P(21, [-17.2, 1.68, 3.0], [-22.6, .6, -3.4], 50), P(23.6, [-16.2, 1.67, 2.8], [-18.0, 1.1, -6.6], 50), P(26.2, [-14.5, 1.66, 1.9], [-14.6, 1.35, -6.7], 50), P(29, [-13.6, 1.65, .2], [-13.55, 1.45, -6.7], 50)];
export const DOOR = [-13.55, Y + 1.75, -6.62]; // the double door, where the camera stops
const walkFilm = film(OFFICE);
export const OFFICE_T = OFFICE.at(-1)[0], officePose = t => { const k = walkFilm(t); k.p.y += dy; k.q.y += dy; return k; };
