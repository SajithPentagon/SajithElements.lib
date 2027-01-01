import { ShaderChunk } from 'three';
import { CONFIG } from './config.js'; import { POOL_LIGHT } from './lights.js';
const lin = h => { const n = parseInt(h.slice(1), 16); return `vec3(${[16, 8, 0].map(s => { const v = (n >> s & 255) / 255; return (v < .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).toFixed(4); }).join()})`; }, NT = CONFIG.nature;
const FS = (CONFIG.shadows.farSoft / (CONFIG.shadows.farExtent * 2)).toFixed(7), GX = (CONFIG.gi.extent * 2).toFixed(1);
const RG = CONFIG.reflections.glass.toFixed(2), RB = CONFIG.reflections.glassBlur.toFixed(2), RW = CONFIG.reflections.windows.toFixed(2);
const PH = CONFIG.reflections.probeHeight.toFixed(1), PR = CONFIG.reflections.probeRadius.toFixed(1);
export const NOISE = /* glsl */`
// leaf texture brightness l (1 = average) to a leaf tone: shade turns cool, never black
vec3 LEAF_(float l){return (.52+.48*clamp(l,0.,1.9))*mix(vec3(.62,.72,.74),vec3(1.05,1.03,.97),smoothstep(.25,1.1,l));}
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
`;
// ── aerial perspective, shared by every material: exponential haze + forward sun scattering ──
export const HAZE = /* glsl */`
#ifndef HAZE_
#define HAZE_
vec3 haze(vec3 c,float d,float cs,vec3 fc,float k){float f=1.-exp(-d*k-d*d*k*k*.35);float s=pow(max(cs,0.),5.);return mix(c,fc*(1.+s*vec3(.55,.42,.26)),f);}
#endif
`;
ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vFogV;\n#endif';
ShaderChunk.fog_vertex = '#ifdef USE_FOG\nvFogV=mvPosition.xyz;\n#endif';
ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\nuniform vec3 fogColor;varying vec3 vFogV;uniform float fogDensity;\n' + HAZE + '#endif';
ShaderChunk.fog_fragment = ''; ShaderChunk.lights_pars_begin += '\n#define HAS_SUN\n';
ShaderChunk.opaque_fragment += `
#ifdef USE_FOG
{float fd=length(vFogV);float fs=0.;
#ifdef HAS_SUN
fs=dot(vFogV/fd,directionalLights[0].direction);
#endif
gl_FragColor.rgb=haze(gl_FragColor.rgb,fd,fs,fogColor,fogDensity);}
#endif`;
export const COMMON = HAZE + /* glsl */`
uniform samplerCube cA,cB;uniform highp sampler2DShadow tFS;uniform mat4 uFSM;uniform sampler2D tWN;
uniform float uMix,uTime,uNight,uLed,uFogD,uCap,uWat;uniform vec3 uFogC,uSunD,uSunC,uSky;
vec3 envS(vec3 r,float l){if(uCap>.5)return mix(uFogC,uFogC*vec3(.45,.62,.92),clamp(r.y*1.6,0.,1.));return mix(textureLod(cA,r,l).rgb,textureLod(cB,r,l).rgb,uMix);}
vec3 envP(vec3 r,vec3 w,float l){vec3 o=w-vec3(0.,${PH},0.);o*=min(1.,${PR}*.84/max(length(o),1.));float b=dot(o,r);return envS(o+r*(sqrt(max(b*b-dot(o,o)+${PR}*${PR},0.))-b),l);}
vec3 fogit(vec3 c,vec3 w){vec3 v=w-cameraPosition;float d=length(v);return haze(c,d,dot(v/d,uSunD),uFogC,uFogD);}
float farS(vec3 w){vec3 q=(uFSM*vec4(w,1.)).xyz;if(max(abs(q.x-.5),abs(q.y-.5))>.495||q.z>1.)return 1.;float e=${FS};q.z-=.0011;
return (texture(tFS,q)*4.+2.*(texture(tFS,q+vec3(e,0.,0.))+texture(tFS,q-vec3(e,0.,0.))+texture(tFS,q+vec3(0.,e,0.))+texture(tFS,q-vec3(0.,e,0.)))+texture(tFS,q+vec3(e,e,0.))+texture(tFS,q+vec3(-e,e,0.))+texture(tFS,q+vec3(e,-e,0.))+texture(tFS,q+vec3(-e,-e,0.)))/16.;}
// global illumination: rgb = blurred light leaving the ground, a = blurred building height; three times of day side by side
uniform sampler2D tGI;uniform vec2 uGI;
vec4 giS(vec2 p){vec2 u=clamp(vec2(p.x/${GX}+.5,.5-(p.y-100.)/${GX}),.003,.997);return mix(textureLod(tGI,vec2((u.x+uGI.x)/3.,u.y),0.),textureLod(tGI,vec2((u.x+uGI.x+1.)/3.,u.y),0.),uMix);}
vec3 giL(vec3 ind,vec3 alb,vec3 w,vec3 n){if(uGI.y<.5)return ind;vec2 q=abs(w.xz-vec2(0.,100.))/${GX};float k=smoothstep(.5,.42,max(q.x,q.y));vec4 g=giS(w.xz+n.xz*16.);float dn=.5-.5*n.y;
float hi=max(g.a-w.y,0.);float vis=1./(1.+hi*.030*${CONFIG.gi.occlusion.toFixed(2)});vec3 b=g.rgb*alb*(dn*.95+.05)*exp(-max(w.y,0.)*.012)*${CONFIG.gi.bounce.toFixed(2)};return mix(ind,ind*vis*(1.-.45*dn)+b,k);}
${POOL_LIGHT}float I_(float t,float a){return floor(t)*a+min(fract(t),a);}
float puls(float t,float a){float w=max(fwidth(t),1e-4);return mix((I_(t+w*.5,a)-I_(t-w*.5,a))/w,a,smoothstep(.6,1.7,w));}
`;
// ── water: tiled wave normals at three scales, depth-tinted body colour, Fresnel reflection ──
export const WATER = /* glsl */`
vec3 wNrm(vec2 p,float D,float amp){float t=uTime;vec2 a=texture2D(tWN,p*.021+t*vec2(.0052,.0031)).xy-.5,b=texture2D(tWN,p.yx*.057+t*vec2(-.009,.0068)).xy-.5,c=texture2D(tWN,p*.19+t*vec2(.021,-.017)).xy-.5;
vec2 g=(a*.9+b*.8+c*.7*exp(-D*.012))*amp/(1.+D*.0016);return normalize(vec3(g.x,1.,g.y));}
vec3 wBody(float shore,vec2 p){float v=vn(p*.018)*.5+vn(p*.05)*.5;vec3 c=mix(vec3(.20,.47,.52),vec3(.075,.285,.365),smoothstep(0.,.75,shore));c=mix(c,vec3(.052,.225,.310),smoothstep(.6,1.,shore));
// pale drifting ripple lines, faded out before they get smaller than a pixel
vec2 q=p*.24+vec2(uTime*.05,-uTime*.035);q+=(vec2(vn(p*.07+uTime*.06),vn(p*.07+31.-uTime*.05))-.5)*2.2;float r=max(1.-abs(vn(q)*2.-1.)*5.5,1.-abs(vn(q*1.7+13.)*2.-1.)*6.5);float fd=smoothstep(.55,.12,max(fwidth(p.x),fwidth(p.y))*.35);
c+=vec3(.17,.24,.24)*smoothstep(0.,1.,r)*fd*.26;return c*(.88+.24*v)*uWat;}
`;
export const VS = /* glsl */`varying vec3 vW,vN;varying vec2 vU;void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}`;
export const END = `\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`;
export const DOME_VS = `varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}`;
// scanned skies: upper hemisphere, sun centred, warped so the photographed sun sits exactly on the scene's sun
// painted sky: soft gradient, glow round the sun and a drifting ring of cumulus (clouds.webp: r cover, g / b light from either side); the night keeps its photographed sky
export const DOME = NOISE + `varying vec3 vD;uniform sampler2D sB,sC;uniform vec4 pB;uniform float uZH,uScan,uTime;uniform vec3 uFogC,uZen,uTop,uMid,uHor,uLit,uShd,uGlo,uSunD;
vec3 sk(sampler2D s,vec3 d,vec4 p){float a=atan(d.x,d.z)-p.x;float e=asin(clamp(d.y,0.,1.))/1.5707963;e=pow(max(e,1e-4),p.y);vec2 u=vec2(fract(a/6.2831853+.5),clamp(e,.004,.996));vec3 v=pow(textureLod(s,u,0.).rgb,vec3(2.2));v=min(v/max(1.-v,vec3(.004)),vec3(30.))*p.z;v=max(mix(vec3(dot(v,vec3(.25,.6,.15))),v,p.w),0.);return v*mix(vec3(1.),uZen,smoothstep(-.06*(.42-uZH)/.28,uZH,d.y));}
vec3 paint(vec3 d){float h=max(d.y,0.);vec3 c=h>.14?mix(uMid,uTop,min(1.,(h-.14)/.56)):mix(uHor,uMid,smoothstep(0.,.14,h));float s=max(dot(d,uSunD),0.),halo=pow(s,5.)*.22+pow(s,40.)*.35;c+=uGlo*halo;
float el=asin(clamp(d.y,-1.,1.))*1.145916;if(el>0.&&el<1.){vec3 q=textureLod(sC,vec2(atan(d.z,d.x)*.15915494+uTime*.00009,el),0.).rgb;float side=dot(normalize(vec2(-d.z,d.x)),normalize(uSunD.xz+1e-4))*.5+.5;float lit=smoothstep(.30,.86,mix(q.b,q.g,side));
vec3 cl=mix(uShd,uLit,lit)+uGlo*halo*(1.-q.r)*1.6;c=mix(c,mix(cl,uHor,.45*(1.-smoothstep(.05,.35,el))),q.r*smoothstep(0.,.10,el));}return c;}
void main(){vec3 d=normalize(vD),e=normalize(vec3(d.x,max(d.y,0.),d.z));vec3 c=vec3(0.);if(uScan<1.)c+=paint(e)*(1.-uScan);if(uScan>0.)c+=sk(sB,e,pB)*uScan;c=mix(uFogC,c,smoothstep(-.004,.03,d.y));c+=(h21(gl_FragCoord.xy)-.5)*.006;gl_FragColor=vec4(max(c,0.),1.);` + END;
// ── tower curtain wall / polished metal. uK: x vertical module, y horizontal module, z reflection blur, w panel wobble ──
export const GLASS = NOISE + COMMON + 'uniform float uIn;uniform vec3 uFl;' + /* glsl */`
varying vec3 vW,vN;varying vec2 vU;uniform vec3 tint,deep;uniform vec4 uK;uniform float uSoft;
void main(){if(uIn>.5)discard;vec3 V=cameraPosition-vW;float D=length(V);V/=D;vec3 N=normalize(vN);if(dot(N,V)<0.)N=-N;vec3 N0=N;
vec2 q=vU/uK.xy;vec2 id=floor(q);float nr=smoothstep(520.,40.,D);
N=normalize(N+(vec3(h21(id),h21(id+3.7),h21(id+9.1))-.5)*uK.w*(.30+.70*nr));
N=normalize(N+(vec3(vn(vW.zy*.09),vn(vW.xy*.06),vn(vW.yx*.08))-.5)*uK.w*1.6);
vec3 R=reflect(-V,N);float nv=max(dot(N,V),0.);float F=pow(1.-nv,5.);
float rgh=uK.z+(h21(id+5.3)-.5)*.35*nr;float glz=step(uK.x,50.);vec3 e=envP(R,vW,max(rgh+glz*${RB},0.));e=mix(e,min(e,vec3(1.6)),glz);float sh=farS(vW+N0*3.);
vec3 T=mix(tint,vec3(.94,1.,1.),F*.8);vec3 c=e*T*mix(1.,.92+.16*h21(id+1.9),glz*nr);
float nl=max(dot(N0,uSunD),0.);
if(glz>.5){c*=mix(${RG},1.,F);c+=deep*(uSky*.60+uSunC*nl*sh*.26)*(1.-${RG})*(1.-F)*(.93+.14*h21(id+6.1)*nr);   // body colour of the glass
                                                       // coated double glazing in aluminium framing
 vec2 f=fract(q);float vis=smoothstep(330.,90.,D);
 vec3 rd=-V;vec3 Tn=normalize(cross(vec3(0.,1.,0.),N0));vec2 off=vec2(dot(rd,Tn),rd.y)/max(-dot(rd,N0),.18);
 vec2 in_=vU+off*.9;float flr=in_.y/4.2;float ceil_=smoothstep(.80,.86,fract(flr))*vis;float bl=step(.70,h21(vec2(floor(in_.x/uK.x),floor(flr))+2.7))*step(1.-.55*h21(vec2(floor(in_.x/uK.x),floor(flr))),fract(flr));
 vec3 room=mix(vec3(.030,.052,.055),vec3(.11,.12,.115),ceil_)+bl*vec3(.17,.17,.155)*vis*(1.-.7*uNight);room*=(uSky*.35+uSunC*nl*sh*.22)*(1.-F);
 c+=room*deep*3.;c+=tint*(uSunC*nl*sh*.028+uSky*.05)*uSoft*3.;
 float a=puls(q.x+.012,.034),b=puls(q.y+.004,.010),sp=puls(fract(q.y)*2.,.0);
 vec3 al=vec3(.20,.235,.24)*(uSky*.45+uSunC*nl*sh*.32);c=mix(c,al,a*.86);c=mix(c,al*.8,b*.7);
 float gr=smoothstep(.05,.0,abs(f.x-.02)-.012)*(1.-a);c*=1.-.25*gr*nr;                     // gasket shadow beside each mullion
 float fl=h21(vec2(floor(vU.y/4.2),floor(vU.x/uK.x)));c+=vec3(1.,.66,.34)*uNight*(.020*step(.70,fl)+.045*step(.94,fl))*(1.-a)*smoothstep(.1,.5,fract(vU.y/4.2));
}else{c=c*.86+tint*(uSunC*nl*sh*.10+uSky*.05);}
float s=pow(max(dot(R,uSunD),0.),700.);c+=uSunC*mix(s*2.,pow(s,4.)*.45,glz)*sh;
if(uNight>.01&&uCap<.5&&max(abs(vW.x),abs(vW.z))<32.){float y=max(vW.y-.5,0.),u=(abs(N0.x)>abs(N0.z)?vW.z:vW.x)/7.5,x=(fract(u)-.5)*7.5/(.9+.10*y); // uplights at the foot of the tower: one beam every 7.5 m
 c+=vec3(1.,.70,.36)*uNight*${(CONFIG.tower.glow).toFixed(2)}*(.34*exp(-x*x)*exp(-y/15.)+.10*exp(-y/9.));}
if(uFl.x>0.||uFl.z>0.){float n=floor(vW.y/4.2+.5),y=n*4.2,w=max(.08,fwidth(vW.y));  // uFl: height of the rising section, how far the pointed-at floor has opened (0-1), that floor (in between while it glides)
 float fl=1.-smoothstep(2.02-w,2.02+w,abs(vW.y-y)),a=0.,m=9.;                              // a = how lit, m = metres from the middle of the lit section
 if(uFl.x>0.){float passed=uFl.x-y;m=abs(vW.y-uFl.x);a=1.-smoothstep(2.1-w,2.1+w,m);
  if(passed>0.)a=max(a,fl*.55*clamp(1.-passed/13.,0.,1.));}                            // the floors it has just passed fade out
 if(uFl.z>0.){float q=1.-uFl.y,h=abs(vW.y-uFl.z*4.2)+2.*q+8.*q*q*q*q;m=min(m,h);a=max(a,1.-smoothstep(2.02-w,2.02+w,h));}
 vec3 c0=c,tone=vec3(1.,.42,.05),edge=vec3(1.,.66,.26);
 c=mix(c,tone,a*(.58+.14*smoothstep(.6,2.,m)));                                        // solid glassy fill, a little deeper towards its edges
 c=mix(c,edge,.6*step(m,2.6)*(1.-smoothstep(w*.4,w*1.2,abs(m-1.98))));                 // a soft rim above and below
 float s=fract((vW.x+vW.z)/70.-uTime*.28)-.5;c+=edge*.3*a*exp(-s*s*120.);             // a slow shine travelling round the floor
 c+=tone*.4*exp(-max(m-2.1,0.)*.9)*smoothstep(1.9,2.4,m);if(uFl.x<=0.)c=mix(c0,c,uFl.y);}
gl_FragColor=vec4(fogit(c,vW),1.);` + END;
export const LOBBYGLASS = COMMON + `varying vec3 vW,vN;varying vec2 vU;void main(){vec3 V=normalize(cameraPosition-vW);vec3 N=normalize(vN);if(dot(N,V)<0.)N=-N;float F=.06+.94*pow(1.-max(dot(N,V),0.),5.);vec3 e=envP(reflect(-V,N),vW,.6);float a=clamp(F+.08,0.,.85)*(1.-.35*uNight);gl_FragColor=vec4(fogit(e*.95,vW),a);` + END;
export const LAKE = NOISE + COMMON + WATER + /* glsl */`
uniform sampler2D tDiffuse,k1;uniform vec3 color;uniform float uRef;varying vec4 vP;varying vec3 vW;
void main(){vec3 V=cameraPosition-vW;float D=length(V);V/=D;vec2 p=vW.xz;vec2 a1=(p-vec2(20.,60.))/900.;vec2 ku=vec2(a1.x+.5,.5-a1.y);
vec3 K=textureLod(k1,ku,5.).rgb*.5+textureLod(k1,ku,6.).rgb*.5;float shore=clamp((min(K.r,K.b)-.42)*1.9,0.,1.);
vec3 N=wNrm(p,D,.34);float nv=max(dot(N,V),0.);float F=.022+.978*pow(1.-nv,5.);vec3 R=reflect(-V,N);R.y=abs(R.y);
vec3 r=envP(R,vW,1.2);if(uRef>.01){vec2 u=vP.xy/vP.w+N.xz*vec2(.10,.26);vec3 q=texture2D(tDiffuse,u).rgb;q=mix(q,texture2D(tDiffuse,u+vec2(0.,.012)).rgb,.5);r=mix(r,q,uRef);}
float sh=farS(vW+vec3(0.,1.,0.));vec3 body=wBody(shore,p)*(.55+.45*sh);
vec3 c=mix(body,r,clamp(F,0.,.96));c+=uSunC*pow(max(dot(R,uSunD),0.),70.)*.045*sh*smoothstep(900.,60.,D);
gl_FragColor=vec4(fogit(c,vW),1.);` + END;
export const LAKE_VS = `uniform mat4 textureMatrix;varying vec4 vP;varying vec3 vW;void main(){vP=textureMatrix*vec4(position,1.);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
export const POOL = NOISE + COMMON + WATER + /* glsl */`
varying vec3 vW,vN;varying vec2 vU;uniform float uF;
float ln(float d,float w){float f=fwidth(d);return smoothstep(w+f,w-f*.5,abs(d))*min(1.,w*2./f);}
float cau(vec2 p){float t=uTime*.7;vec2 q=p+vec2(vn(p*1.3+t*.4),vn(p*1.3-t*.37))*1.1;float v=abs(vn(q*1.7+t*.3)-.5)+abs(vn(q*2.6-t*.25)-.5)*.6;return pow(clamp(1.-v*2.1,0.,1.),4.);}
void main(){vec3 V=cameraPosition-vW;float D=length(V);V/=D;vec2 p=vW.xz;
vec2 g=(texture2D(tWN,p*.11+uTime*vec2(.012,.009)).xy-.5)+(texture2D(tWN,p.yx*.31+uTime*vec2(-.02,.016)).xy-.5)*.7;g*=1./(1.+D*.012);vec3 N=normalize(vec3(g.x*.17,1.,g.y*.17));vec2 r=p+g*.40;float sh=farS(vW+vec3(0.,.6,0.));
vec3 lit=uSky*.42+uSunC*.34*sh;vec3 deep=vec3(.020,.150,.215),mid=vec3(.060,.290,.345),shl=vec3(.170,.440,.460);vec3 c;
if(uF>.5){c=vec3(.045,.15,.19)*lit+cau(p*1.5)*vec3(.05,.10,.11)*lit+vec3(.10,.40,.62)*uNight*.5;
// where the jets fall back: rings running outwards and broken foam
vec2 j=p.y>0.?vec2(-22.8,4.6+1.7*clamp(floor((p.y-4.6)/1.7+.5),0.,4.)):vec2(-25.2,-14.2);vec2 e=p-j;float dj=length(e)+1e-3;if(vW.y>1.3||p.y<0.){float rg=sin(dj*24.-uTime*10.+2.*vn(p*5.))*exp(-dj*1.7)*smoothstep(.1,.35,dj);N=normalize(N+vec3(e.x,0.,e.y)/dj*rg*.30/(1.+D*.03));float fo=1.25*smoothstep(.95,.15,dj+.35*(vn(p*7.+uTime*vec2(.5,-.4))-.5))*smoothstep(.30,.72,vn(p*15.-uTime*vec2(.9,.6))+.35*smoothstep(.5,.1,dj));c=mix(c,vec3(.80,.89,.92)*(uSky*.5+uSunC*.18*sh+vec3(.12,.3,.45)*uNight),min(fo,1.)*.85);}}
else{c=mix(shl,mid,smoothstep(29.,32.4,r.y));c=mix(c,deep,smoothstep(33.,37.,r.y)*.65*(1.-smoothstep(38.,43.,r.y)));c=mix(c,shl,smoothstep(26.,33.,r.x)*.45);
vec2 tl=abs(fract(r*2.)-.5);c*=.94+.12*h21(floor(r*2.));c*=1.-.18*smoothstep(.45,.5,max(tl.x,tl.y))*smoothstep(50.,12.,D);
c*=lit*1.02;c+=cau(r)*vec3(.10,.20,.20)*uSunC*.16*sh*smoothstep(110.,30.,D);
float L=ln(r.y-32.6,.06)*step(-3.5,r.x)*step(r.x,33.)+ln(r.x+3.6,.06)*step(32.6,r.y)+ln(r.y-42.6,.05)*step(r.x,33.);
for(int i=0;i<4;i++){float s=float(i)*1.35;L+=ln(r.x-(27.6+s),.045)*step(32.6+s*.8,r.y)*step(r.y,42.6);L+=.8*ln(r.y-(32.6+s*.8),.045)*step(27.6+s,r.x)*step(r.x,34.5);}
c+=vec3(.20,.70,.85)*L*(.10+1.*uNight);c+=vec3(.03,.22,.30)*uNight*.55;}
float F=.022+.978*pow(1.-max(dot(N,V),0.),5.);vec3 R=reflect(-V,N);R.y=abs(R.y);c=mix(c,envP(R,vW,.8),F*.92);c+=uSunC*pow(max(dot(R,uSunD),0.),260.)*.5*sh;
gl_FragColor=vec4(fogit(c,vW),1.);` + END;
// surface of the pool: mirror picture (tDiffuse) bent by waves that are carried along by the flow map (tFlow).  uFlow: speed, height of the waves, strength of the mirror
export const POOLTOP = NOISE + COMMON + `uniform sampler2D tDiffuse,tFlow;uniform float uRef;uniform vec3 color,uFlow;varying vec4 vP;varying vec3 vW;
float ln(float d,float w){float f=fwidth(d);return smoothstep(w+f,w-f*.5,abs(d))*min(1.,w*2./f);}
vec2 wv(vec2 q){return (texture2D(tWN,q*.13).xy-.5)*.75+(texture2D(tWN,q.yx*.37+.31).xy-.5)*.5;}
float hh(vec2 q){return texture2D(tWN,q).b;}
void main(){vec3 V=cameraPosition-vW;float D=length(V);V/=D;vec2 p=vW.xz;
// flow: two copies of the waves are carried along and take turns, so nothing ever stretches or jumps
vec2 f=texture2D(tFlow,(p-vec2(-5.,29.))/vec2(41.,15.5)).rg*2.-1.;f*=length(f)*uFlow.x;float ph=uTime*.30+vn(p*.45)*.8,a=fract(ph),b=fract(ph+.5),w=abs(2.*a-1.);vec2 A=p-f*(a-.5)*3.33,B=p-f*(b-.5)*3.33+vec2(3.7,1.9);
float foot=max(p.x+3.95,0.),band=smoothstep(30.4,31.4,p.y)*smoothstep(42.6,41.6,p.y),near=exp(-foot*.42)*band;
vec2 g=mix(wv(A),wv(B),w)+(texture2D(tWN,p*.09+uTime*vec2(.006,-.004)).xy-.5)*.55;
g+=vec2(cos(foot*5.2-uTime*5.+vn(p*1.1)*3.),.25*sin(p.y*3.+uTime*3.))*exp(-foot*.55)*band*.34; // short waves running away from the waterfall
g*=uFlow.y*(1.+1.9*near)/(1.+D*.016);vec3 N=normalize(vec3(g.x,1.,g.y));vec2 r=p+g*2.2;float sh=farS(vW+vec3(0.,.6,0.));
// under water: tiles, depth, moving light
vec3 lit=uSky*.42+uSunC*.34*sh,deep=vec3(.014,.120,.180),mid=vec3(.040,.235,.295),shl=vec3(.125,.370,.400),c=mix(shl,mid,smoothstep(29.,32.4,r.y));c=mix(c,deep,smoothstep(33.,37.,r.y)*.7*(1.-smoothstep(38.,43.5,r.y)*.7));c=mix(c,shl,smoothstep(26.,33.,r.x)*.45);
vec2 tl=abs(fract(r*2.)-.5);c*=.95+.10*mix(h21(floor(r*2.)),.5,smoothstep(20.,60.,D));c*=1.-.16*smoothstep(.45,.5,max(tl.x,tl.y))*smoothstep(45.,10.,D);c*=lit*1.02;
float k1=hh(A*.21+uTime*.013),k2=hh(B.yx*.25-uTime*.011),ca=pow(clamp(1.-abs(k1-k2)*7.,0.,1.),3.);c+=ca*vec3(.10,.20,.19)*uSunC*.15*sh*smoothstep(95.,20.,D);
float L=ln(r.y-32.6,.06)*step(-3.5,r.x)*step(r.x,33.)+ln(r.x+3.6,.06)*step(32.6,r.y)+ln(r.y-42.6,.05)*step(r.x,33.);
for(int i=0;i<4;i++){float s=float(i)*1.35;L+=ln(r.x-(27.6+s),.045)*step(32.6+s*.8,r.y)*step(r.y,42.6);L+=.8*ln(r.y-(32.6+s*.8),.045)*step(27.6+s,r.x)*step(r.x,34.5);}
c+=vec3(.20,.70,.85)*L*(.06+.10*uNight);c+=vec3(.03,.22,.30)*uNight*.30;
// lamps under water, set in both long walls: a bright lens and a fan of light on the floor
if(uNight>.01){vec2 s=p+g*1.1;float x=mod(s.x+2.,4.)-2.,z1=43.75-s.y,z0=s.y-29.1;float fan=exp(-x*x/(.25+.30*max(z1,0.)*max(z1,0.)))*exp(-max(z1,0.)*.42)+.8*exp(-x*x/(.25+.30*max(z0,0.)*max(z0,0.)))*exp(-max(z0,0.)*.42),le=smoothstep(.20,.10,length(vec2(x,z1-.22)))+smoothstep(.20,.10,length(vec2(x,z0-.22)));
c+=(vec3(.16,.62,.74)*fan*(.75+.5*ca)+vec3(.75,.98,1.)*le*1.5)*uNight*${CONFIG.lights.pool.toFixed(2)};}
// mirror
vec3 R=reflect(-V,N);R.y=abs(R.y);vec3 m=envP(R,vW,2.);if(uRef>.01){vec2 u=vP.xy/vP.w+g*vec2(.30,.55),t=vec2(0.,.004+.010*near);vec3 q=(texture2D(tDiffuse,u).rgb*2.+texture2D(tDiffuse,u+t).rgb+texture2D(tDiffuse,u-t).rgb)*.25;m=mix(m,q,uRef);}
float F=.02+.98*pow(1.-max(dot(N,V),0.),5.);c=mix(c,m,min(F*uFlow.z,.96));c+=uSunC*pow(max(dot(R,uSunD),0.),420.)*.55*sh;
// foam: thick at the foot of the waterfall, then torn into threads by the flow
float n1=mix(vn(A*5.5)*.6+vn(A*13.)*.4,vn(B*5.5)*.6+vn(B*13.)*.4,w),fo=smoothstep(.62,1.,n1*.75+exp(-foot*1.5)*.85)*band*smoothstep(4.6,.2,foot);c=mix(c,vec3(.84,.91,.93)*(uSky*.48+uSunC*.20*sh+vec3(.10,.25,.35)*uNight),fo*.80);
gl_FragColor=vec4(fogit(c,vW),1.);` + END;
// falling water: a clear sheet at the lip that tears into strands and turns white on the way down.  vU: metres along the edge, metres fallen
export const FALL = NOISE + COMMON + `varying vec3 vW,vN;varying vec2 vU;
float st(vec2 q){return vn(q)*.55+vn(q*vec2(2.3,1.6)+7.)*.45;}
void main(){float y=max(vU.y,0.),big=step(vU.x,11.5)*step(vW.x,-3.8),T=sqrt(y+.05)*2.2,t=uTime*2.1,x=vU.x+(vn(vec2(vU.x*2.2,T*.9-t*.6))-.5)*.05*T; // T: falling time, so the strands grow longer as the water gets faster
float s1=st(vec2(x*6.5,T*.75-t*.8)),s2=st(vec2(x*19.+3.,T*1.3-t*1.3)),s3=vn(vec2(x*58.,T*2.1-t*1.9)),H=mix(1.2,3.4,big),k=clamp(y/H,0.,1.);
float px=fwidth(vU.x),s=mix(s1,.5,smoothstep(.08,.3,px))*.44+mix(s2,.5,smoothstep(.025,.10,px))*.34+mix(s3,.5,smoothstep(.008,.035,px))*.22,w=smoothstep(.44-.20*k,.80-.10*k,s+.10*k);
vec3 V=normalize(cameraPosition-vW),N=normalize(vN);if(dot(N,V)<0.)N=-N;N=normalize(N+vec3(0.,0.,(s1-.5)*.35)+(s2-.5)*.15);float F=.03+.97*pow(1.-max(dot(N,V),0.),5.),sh=farS(vW+vec3(0.,1.,0.));
vec3 l=uSky*.48+uSunC*.21*sh*(.75+.5*s),cl=mix(vec3(.10,.24,.28)*l*1.2,envP(reflect(-V,N),vW,2.),clamp(F+.10,0.,.8)),c=mix(cl,vec3(.86,.92,.94)*l,w);c+=vec3(1.,.8,.5)*smoothstep(.35,.0,abs(vU.y-2.2))*.30*uNight*big;
float foot=smoothstep(.72,1.,k),al=mix(.38+.12*s,.90,w)*(1.-.35*smoothstep(.7,.2,s)*k);al=mix(al,.75,foot*.6);c=mix(c,vec3(.88,.93,.95)*l,foot*.45);gl_FragColor=vec4(fogit(c,vW),al);` + END;
// fountain: every drop is thrown up, slows down and falls back in an arc. aB nozzle and height, aR random, aK 0 drop, 1 white core, 2 splash, 3 mist
export const JET_VS = `attribute vec4 aB,aR;attribute float aK;uniform float uTime,uPx;varying vec2 vU;varying vec4 vA;varying vec3 vW;
void main(){float G=9.8,h=aB.w*(.95+.05*sin(uTime*.9+aB.z*2.)+.03*sin(uTime*3.7+aB.z)),v0=sqrt(2.*G*h),n,t,T,a,s,w,l,al;vec3 p=aB.xyz,v;
if(aK<.5){float u=v0*(.74+.27*sqrt(aR.z));T=2.*u/G;t=uTime/T+aR.x;n=floor(t);t=(t-n)*T;a=6.2832*fract(aR.y+n*.618);s=.04+.52*pow(fract(aR.w+n*.377),2.);v=vec3(cos(a)*s+.05,u-G*t,sin(a)*s);p+=vec3((cos(a)*s+.05)*t,u*t-.5*G*t*t,sin(a)*s*t);w=(.0030+.0050*pow(fract(aR.w*7.+n*.3),2.))*(1.+.6*t);l=length(v)*.034+.012;al=.62;}
else if(aK<1.5){float u=v0*.96;T=u/G*1.55;t=uTime/T+aR.x;n=floor(t);t=(t-n)*T;a=6.2832*fract(aR.y+n*.618);s=.03+.13*aR.z;v=vec3(cos(a)*s,u-G*t,sin(a)*s);p+=vec3(cos(a)*s*t,u*t-.5*G*t*t,sin(a)*s*t);w=.014+.050*t/T;l=.07+.03*length(v);al=.42*(1.-.8*t/T);}
else if(aK<2.5){float u=.7+1.1*aR.z;T=2.*u/G;t=uTime/T+aR.x;n=floor(t);t=(t-n)*T;a=6.2832*fract(aR.y+n*.618);float r=.10+.50*fract(aR.w+n*.377);s=.35*aR.z;v=vec3(cos(a)*s,u-G*t,sin(a)*s);p+=vec3(cos(a)*(r+s*t),u*t-.5*G*t*t+.01,sin(a)*(r+s*t));w=.0055+.004*aR.y;l=w*1.3+length(v)*.008;al=.7;}
else{T=2.6;t=uTime/T+aR.x;n=floor(t);t=t-n;a=6.2832*fract(aR.y+n*.618);v=vec3(0.,1.,0.);p+=vec3(cos(a)*.18+.25*t,h*(.25+.7*aR.z)-.35*t,sin(a)*.18);w=.22+.20*t;l=w;al=.085*sin(t*3.1416);}
vec3 V=normalize(cameraPosition-p),d=normalize(v);if(aK>2.5)d=normalize(cross(vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),V)*-1.);vec3 S=cross(d,V);S/=max(length(S),.05);float mw=distance(cameraPosition,p)*uPx*3.4;al*=min(1.,w/mw);w=max(w,mw);
vec3 q=p+S*position.x*w+d*position.y*l;if(aK<2.5)q.y=max(q.y,aB.y);vU=position.xy;vA=vec4(al,aK,fract(aR.w*13.+n*.71),(p.y-aB.y)/h);vW=q;gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);}`;
export const JET = NOISE + COMMON + `varying vec2 vU;varying vec4 vA;varying vec3 vW;void main(){float r=dot(vU,vU);float a=vA.x;if(vA.y>2.5)a*=pow(max(1.-r,0.),1.5);else if(vA.y>.5&&vA.y<1.5)a*=max(1.-vU.x*vU.x,0.)*max(1.-vU.y*vU.y,0.)*(.45+1.1*vn(vec2(vW.x*34.+vW.z*41.,vW.y*21.-uTime*30.)));else a*=smoothstep(1.,.35,abs(vU.x))*(1.-vU.y*vU.y);if(a<.012)discard;
vec3 V=normalize(cameraPosition-vW);float sh=farS(vW+vec3(0.,1.,0.)),k=pow(max(dot(-V,uSunD),0.),5.);vec3 l=uSky*.56+uSunC*(.17+.55*k)*sh;float g=vA.y<.5||vA.y>1.5&&vA.y<2.5?mix(.62,1.25,vA.z):1.;                 // drops differ: some catch the light, some show the dark behind them
vec3 c=vec3(.84,.92,.96)*l*g+vec3(.30,.62,.90)*uNight*(.55*exp(-vA.w*1.6)+.10);gl_FragColor=vec4(fogit(c,vW),min(a,1.));` + END;
// LED ribbons – camera-facing quads: thin bright line, restrained halo, slow colour travel
export const LED_VS = `attribute vec3 a,b;attribute vec3 q;varying float vS,vL;varying vec3 vW;uniform float uPx;void main(){vec3 p=mix(a,b,q.x);vec3 v=normalize(cameraPosition-p);vec3 s=normalize(cross(b-a,v));float d=distance(cameraPosition,p);float w=max(.6,d*uPx*13.);p+=s*q.y*w+v*.5;vS=q.y;vL=q.z;vW=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`;
export const LED = COMMON + `varying float vS,vL;varying vec3 vW;void main(){float x=abs(vS);float g=exp(-x*x*110.)*1.7+exp(-x*4.4)*.30*(1.-x);float h=vL*.0075-uTime*.07;vec3 rb=.5+.5*cos(6.2832*(h+vec3(0.,.33,.67)));float m=smoothstep(.45,.85,sin(vL*.021-uTime*.42)*.5+.5);vec3 c=mix(vec3(1.,.74,.36),rb*1.15,m*.8);c=mix(c,vec3(1.),exp(-x*x*420.)*.35);gl_FragColor=vec4(c*g*uLed,1.);` + END;
// after dark the plaza is lit by the glass front of the lobby: way from a place on the ground to that light (w: how much of it arrives)
export const FRONT = `vec4 frontL(vec3 p){vec3 l=vec3(-17.,4.6,clamp(p.z,-16.,4.))-p;return vec4(l,smoothstep(-20.6,-22.6,p.x)*smoothstep(-54.,-32.,p.x)*smoothstep(-44.,-30.,p.z)*smoothstep(30.,16.,p.z));}\n`;
export const GLOW_VS = `varying vec2 vU;varying vec3 vC;varying vec3 vW;void main(){vU=uv;vC=instanceColor;vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
export const GLOW = COMMON + `varying vec2 vU;varying vec3 vC;varying vec3 vW;void main(){float r=length(vU-.5)*2.;float a=pow(max(1.-r,0.),2.);gl_FragColor=vec4(vC*a*uNight*.55*exp(-distance(cameraPosition,vW)*.0012),1.);` + END;

// ── building façades: recessed windows by parallax, frames, blinds, per-pane reflection, weathering, roofs ──
// styles: 0 punched · 1 balconies · 2 curtain wall · 3 small brick windows · 4 vertical ribs · 5 ribbon windows
export const FACADE_VS = inst => (inst ? 'attribute vec4 iS;varying vec2 vRf;' : 'varying vec2 vRf;') + 'varying vec2 vF;varying vec4 vI;varying float vRoof;varying vec3 vT,vNw;\n';
export const FACADE_VB = (inst, style) => '#include <begin_vertex>\n' + (inst
  ? `vRoof=step(.5,abs(normal.y));vI=iS;vRf=position.xz*iS.xz;vF=vec2(abs(normal.x)>.5?position.z*iS.z:position.x*iS.x,position.y*iS.y);mat3 iM=mat3(instanceMatrix);vT=normalize(iM*(abs(normal.x)>.5?vec3(0.,0.,1.):vec3(1.,0.,0.)));vNw=normalize(iM*(normal/iS.xyz));`
  : `vRoof=step(.6,abs(normal.y));vRf=vec2(0.);vI=vec4(20.,60.,20.,${style.toFixed(1)}+.37);vF=uv;vNw=normalize(mat3(modelMatrix)
#ifdef USE_INSTANCING
*mat3(instanceMatrix)
#endif
*normal);vT=normalize(cross(vec3(0.,1.,0.),vNw+vec3(1e-4,0.,0.)));`);
export const FACADE_PARS = NOISE + COMMON + `varying vec2 vF,vRf;varying vec4 vI;varying float vRoof;varying vec3 vT,vNw,vWp;float gW,gL,gH,gSh,gSp,gTe=0.;vec3 gT;
float hole(vec2 q,vec2 du){return puls(q.x,du.x)*puls(q.y,du.y);}\n`;
export const FACADE_COL = /* glsl */`#include <color_fragment>
{float st=floor(vI.w+1e-3),sd=fract(vI.w);vec2 cs,du;float dp,sy,frm;vec3 gt;
if(st<.5){cs=vec2(3.0,3.6);du=vec2(.70,.60);dp=.38;frm=.05;gt=vec3(.62,.70,.76);}
else if(st<1.5){cs=vec2(4.6,3.5);du=vec2(.88,.80);dp=1.35;frm=.05;gt=vec3(.60,.68,.72);}
else if(st<2.5){cs=vec2(1.55,3.9);du=vec2(.945,.76);dp=.10;frm=.02;gt=mix(vec3(.46,.66,.78),vec3(.62,.72,.74),sd);}
else if(st<3.5){cs=vec2(2.7,3.5);du=vec2(.50,.52);dp=.30;frm=.05;gt=vec3(.60,.66,.70);}
else if(st<4.5){cs=vec2(1.9,3.7);du=vec2(.66,.86);dp=.55;frm=.03;gt=vec3(.52,.64,.72);}
else if(st>5.5){gTe=1.;cs=vec2(1.5,3.9);du=vec2(.975,.70);dp=.08;frm=.015;gt=pow(diffuseColor.rgb,vec3(.7))*1.35;diffuseColor.rgb=mix(vec3(.40,.44,.45),diffuseColor.rgb,.45);}
else{cs=vec2(6.2,3.7);du=vec2(.975,.52);dp=.42;frm=.04;gt=vec3(.55,.68,.74);}
vec3 Vw=normalize(vWp-cameraPosition);float vz=max(-dot(Vw,vNw),.12);vec2 ro=vec2(dot(Vw,vT),Vw.y)/vz*dp/cs;
vec2 lo=vec2((1.-du.x)*.5,st>.5&&st<1.5?.10:(1.-du.y)*.55);vec2 q=vF/cs+vec2(.5*step(st,.5),0.)-lo;
float px=max(fwidth(q.x),fwidth(q.y));float det=smoothstep(.42,.10,px);float wall_=1.-vRoof;
float w=hole(q,du);vec2 q2=q+ro*det;vec2 id=floor(q);float same=step(.5,1.-min(1.,abs(floor(q2.x)-id.x)+abs(floor(q2.y)-id.y)));float wb=mix(w,w*hole(q2,du)*same,det);
float h=h21(id+sd*57.),h2=h21(id*1.7+sd*91.);float fz=clamp(1.-px*.9,0.,1.);h=mix(.5,h,fz);
float sz=dot(uSunD,vNw);vec2 so=vec2(dot(uSunD,vT),uSunD.y)/max(sz,.12)*dp/cs;float ls=sz>0.?mix(.7,hole(q2+so,du),det):0.;
// wall: panel joints, storey lines, streaks and dirt
vec3 wc=diffuseColor.rgb;float n1=vn(vF*vec2(.35,.09)+sd*70.),n2=vn(vF*vec2(1.9,.16)+sd*31.);wc*=.80+.20*n1+.10*n2;
float jt=puls(vF.y/cs.y+.004,.012)*.30+puls(vF.x/cs.x+.004+.5,.010)*.16;wc*=1.-jt;wc*=mix(.62,1.,clamp(vF.y/9.,0.,1.));wc*=mix(1.,.90+.2*h21(floor(vF/cs*vec2(1.,1.))+sd),det*.5);
vec3 rev=wc*vec3(.50,.50,.53);
// inside the opening
vec2 hq=mix(vec2(.5),vec2(fract(q2.x)/du.x,fract(q2.y)/du.y),det);float bl=step(.42,h2)*(.25+.65*h21(id+4.4));float cur=step(1.-bl,hq.y)*step(.30,h);
vec3 inn=mix(vec3(.030,.036,.042),vec3(.070,.072,.072),hq.y);inn=mix(inn,mix(vec3(.42,.40,.36),vec3(.30,.31,.32),h),cur*.62*det+.12*(1.-det));
if(st>.5&&st<1.5){float door=mix(.58,step(.22,hq.x)*step(hq.x,.80),det);inn=mix(wc*.80,inn,door);gH=door;}else gH=1.;
float mw=frm*2.2;vec2 e=min(hq,1.-hq)*du*cs;float fr=1.-smoothstep(mw-.02,mw+.02,min(e.x,e.y));float nm=st<.5?2.:st>4.5?4.:st>.5&&st<1.5?3.:1.;float mx=abs(fract(hq.x*nm)-.5);if(nm>1.)fr=max(fr,smoothstep(.5-.045*nm/(du.x*cs.x),.5-.02*nm/(du.x*cs.x),mx));
fr*=det;vec3 fc=st>2.5&&st<3.5?vec3(.30,.29,.27):vec3(.085,.09,.095);inn=mix(inn*mix(.75,1.15,ls),fc,fr);
float rail=0.;if(st>.5&&st<1.5){rail=step(fract(q.y)/du.y,.36)*w*det;}
vec3 c=mix(mix(wc,rev,w),inn,wb);c=mix(c,sd>.5?wc*1.02:vec3(.40,.47,.49),rail*(sd>.5?.94:.42));
if(gTe>.5)c=mix(c,gt*.22,wb*.95);
// roof: gravel / membrane, stains, parapet line
vec2 ed=vI.xz*.5-abs(vRf);float edm=min(ed.x,ed.y);float g1=vn(vRf*.22+sd*40.),g2=vn(vRf*1.7);vec3 rf=mix(vec3(.34,.325,.30),diffuseColor.rgb*.72,.45)*(.70+.40*g1+.14*g2);rf*=1.-.10*puls(vRf.x/5.+.01,.02)-.10*puls(vRf.y/5.+.01,.02);if(vI.x>0.)rf*=mix(.58,1.,smoothstep(.3,2.2,edm));
diffuseColor.rgb=mix(c,rf,vRoof);
gW=wb*(1.-fr)*gH*wall_*(1.-rail*(sd>.5?1.:.3));gT=gt;gSh=mix(.45,1.,1.-w+wb*ls)*wall_+vRoof;gSp=(h-.5);
gL=wb*wall_*step(.60,h21(id*1.7+sd*91.))*mix(.30,1.,fz)*(1.-fr);if(fz<.5)gL=mix(w*.045,gL,fz*2.);}`;
export const FACADE_OUT = /* glsl */`
{float D=length(cameraPosition-vWp);vec3 V=(cameraPosition-vWp)/D;vec3 N=vNw;float j=smoothstep(900.,60.,D);N=normalize(N+(vec3(h21(floor(vF*.3)),h21(floor(vF*.3)+7.),h21(floor(vF*.3)+3.))-.5)*.018*j+vT*gSp*.022*j);float nv=max(dot(N,V),0.);float F=mix(.13,.42,gTe);F+=(1.-F)*pow(1.-nv,5.);
vec3 R=reflect(-V,N);vec3 ev=envP(R,vWp,2.0);ev=mix(ev,mix(vec3(dot(ev,vec3(.3,.5,.2))),ev,.3)*1.15,gTe);outgoingLight=mix(outgoingLight,ev*mix(gT,vec3(1.),F*mix(.7,.12,gTe)),(F*gW*.96+gW*.10)*${RW});outgoingLight+=uSunC*pow(max(dot(R,uSunD),0.),260.)*gW*.45*farS(vWp+vNw*2.);
outgoingLight+=mix(vec3(1.,.70,.38),vec3(.86,.92,1.),step(.86,fract(gSp*7.+.5)))*gL*uNight*.62;}
#include <opaque_fragment>`;

// ── ground: painted plan + class map + scanned surface detail ──
// class map: R asphalt · G planting · B paving · R+B water · none = sand
export const GROUND_PARS = NOISE + COMMON + WATER + /* glsl */`varying vec3 vWp;uniform sampler2D t0,t1,t2,k0,k1,k2;uniform mediump sampler2DArray dD,dN;float gw,gSh;vec3 gN;
vec4 dt(mediump sampler2DArray s,vec2 p,float l,vec2 gx,vec2 gy){return textureGrad(s,vec3(p,l),gx,gy);}
`;
export const GROUND_COL = /* glsl */`{vec2 P=vWp.xz;vec2 a0=(P-vec2(-40.,5.))/200.,a1=(P-vec2(20.,60.))/900.,a2=(P-vec2(0.,-300.))/7000.;vec2 u0=vec2(a0.x+.5,.5-a0.y),u1=vec2(a1.x+.5,.5-a1.y),u2=vec2(a2.x+.5,.5-a2.y);
float e0=smoothstep(.5,.485,max(abs(a0.x),abs(a0.y))),e1=smoothstep(.5,.48,max(abs(a1.x),abs(a1.y))),e2=smoothstep(.5,.47,max(abs(a2.x),abs(a2.y)));
float D=distance(cameraPosition,vWp);bool sea=P.y>1500.;vec3 oc=sea?vec3(.02,.09,.12):vec3(.44,.36,.255);
vec3 c=mix(mix(mix(oc,texture2D(t2,u2).rgb,e2),texture2D(t1,u1).rgb,e1),texture2D(t0,u0).rgb,e0);
vec3 K0=c;vec3 K=mix(mix(mix(sea?vec3(1.,0.,1.):vec3(0.),texture2D(k2,u2).rgb,e2),texture2D(k1,u1).rgb,e1),texture2D(k0,u0).rgb,e0);
gw=smoothstep(.35,.65,clamp(K.r+K.b-1.,0.,1.));vec3 Ks=mix(sea?vec3(1.,0.,1.):vec3(0.),textureLod(k2,u2,4.).rgb*.6+textureLod(k2,u2,5.5).rgb*.4,e2);gSh=clamp((min(Ks.r,Ks.b)-.30)*1.5,0.,1.);
float sand=1.-clamp(K.r+K.g+K.b,0.,1.);float ly=3.,tl=11.;if(K.r>.5&&gw<.5){ly=0.;tl=5.;}else if(K.g>.5){ly=1.;tl=4.5;}else if(K.b>.5){ly=2.;tl=3.6;}
vec2 gx=dFdx(P),gy=dFdy(P);vec3 d1=dt(dD,P/tl,ly,gx/tl,gy/tl).rgb;vec2 P2=mat2(.8,.6,-.6,.8)*P/(tl*5.3);vec3 d2=dt(dD,P2,ly,mat2(.8,.6,-.6,.8)*gx/(tl*5.3),mat2(.8,.6,-.6,.8)*gy/(tl*5.3)).rgb;vec4 nn=dt(dN,P/tl,ly,gx/tl,gy/tl);
vec3 det=mix(vec3(1.),d1/.35,(ly==1.?.8:.65)*smoothstep(520.,40.,D))*mix(vec3(1.),d2/.35,.45*smoothstep(2200.,200.,D));det=mix(vec3(dot(det,vec3(.333))),det,ly==1.?.55:.35);float two=smoothstep(.40,.62,vn(P/15.)*.55+vn(P/1.9)*.20+vn(P/5.)*.25),tuft=vn(P*3.1)*.6+vn(P*7.3)*.4-.5;
float lawn=ly==1.?1.:0.;if(ly==3.&&!sea){float far_=vn(P*.0043+3.)*.6+vn(P*.017)*.4,brt=dot(K0,vec3(.3,.6,.1));lawn=smoothstep(.0,.16,far_+(vn(P*.12)-.5)*.16-(1.-${NT.cover.toFixed(2)}))*smoothstep(.62,.46,brt);lawn=max(lawn,smoothstep(.31,.22,brt));}
det=mix(det,vec3(dot(det,vec3(.333))),.6);det=mix(vec3(1.),det,ly==1.||ly==3.?.34:.8);float wet_=mix(1.,nn.b*1.15,ly==1.||ly==3.?.2:.6);
if(ly==1.||ly==3.){vec3 g_=mix(${lin(NT.grass[0])},${lin(NT.grass[1])},two)*(1.+tuft*.22*smoothstep(150.,30.,D)),s_=mix(${lin(NT.sand[0])},${lin(NT.sand[1])},two);float sg=clamp(dot(K0,vec3(.3,.6,.1))/.175,.74,1.08),ss=clamp(dot(K0,vec3(.3,.6,.1))/.375,.66,1.10);c=mix(ly==1.?c:s_*ss,g_*(ly==1.?sg:min(ss,1.)),lawn);}
if(ly==2.&&P.x>-47.&&P.x<44.&&P.y>-32.&&P.y<52.){vec2 sz=vec2(1.2,.6),q=P/sz;q.x+=.5*mod(floor(q.y),2.);vec2 id=floor(q),e=(.5-abs(fract(q)-.5))*sz,fw=max(fwidth(P),vec2(1e-4)),jo=clamp((.007-e)/fw+.5,0.,1.)*min(vec2(1.),.014/fw),be=smoothstep(.035,.007,e)*smoothstep(.03,.008,fw); // forecourt: stone slabs drawn here, sharp at any distance
float fine=smoothstep(.5,.08,max(fw.x,fw.y)),h_=h21(id),st_=dot(dt(dD,P/1.7+h_*7.,0.,gx/1.7,gy/1.7).rgb,vec3(.333))/.35;vec4 n0=dt(dN,P/1.7+h_*7.,0.,gx/1.7,gy/1.7);c=mix(vec3(.420,.350,.250),vec3(.455,.392,.295),h21(id+31.))*(1.+(h_-.5)*.24*fine);c*=1.-.62*max(jo.x,jo.y)-.10*max(be.x,be.y)*(1.-max(jo.x,jo.y));
det=vec3(mix(1.,st_,.30));wet_=1.;nn.xy=.5+(n0.xy-.5)*.22;}
c*=det*wet_;
float m1=vn(P*.013),m2=vn(P*.047+9.),m3=vn(P*.21);
c*=ly==1.||ly==3.?.93+.10*m1+.04*m2:.86+.18*m1+.10*m2;                                                        // broad tone drift
if(ly==9.){float dry=smoothstep(.45,.75,vn(P*.031+4.)*.6+m3*.4);c=mix(c,c*vec3(.80,.80,.70),dry*.55);float sc=smoothstep(.70,.78,vn(P*.16)*.55+vn(P*.55)*.5);c=mix(c,vec3(.115,.120,.062),sc*.60*smoothstep(1800.,200.,D));} // hardpan, scrub
if(ly==1.){c*=.97+.05*puls(dot(P,vec2(.8,.6))/3.4,.5);}   // dry patches, mowing
if(ly==0.){float oil=smoothstep(.62,.80,vn(P*.33)*.6+vn(P*1.1)*.4);c*=1.-.22*oil;c*=1.-.35*puls(vn(P*.05)*3.+P.x*.045,.012);} // stains, repair seams
gN=normalize(vec3(nn.x-.5,.5,.5-nn.y)*vec3(1.,1.35,1.));gN=normalize(mix(vec3(0.,1.,0.),gN,smoothstep(420.,30.,D)*.9));diffuseColor.rgb=mix(c,vec3(0.),gw);}`;
export const GROUND_OUT = /* glsl */`if(gw>.01){vec3 V=cameraPosition-vWp;float D=length(V);V/=D;vec3 N=wNrm(vWp.xz,D,.40);float F=.022+.978*pow(1.-max(dot(N,V),0.),5.);vec3 R=reflect(-V,N);R.y=abs(R.y);float sh=farS(vWp+vec3(0.,1.,0.));
vec3 sr=mix(uFogC,envS(normalize(vec3(R.x,max(R.y,.42),R.z)),2.5),smoothstep(.02,.45,R.y));vec3 w=mix(wBody(gSh,vWp.xz)*(.55+.45*sh),mix(envP(R,vWp,1.6),sr,smoothstep(500.,900.,length(vWp.xz))),clamp(F,0.,mix(.52,.92,step(.5,uNight))));w+=uSunC*pow(max(dot(R,uSunD),0.),90.)*.10*sh*smoothstep(3000.,200.,D);outgoingLight=mix(outgoingLight,w,gw);}
#include <opaque_fragment>`;
// ── carriageways: ribbon meshes with crisp lane paint, wheel tracks, joints and kerb dirt ──
export const ROAD_PARS = NOISE + COMMON + `varying vec3 vWp;varying vec4 vR;uniform mediump sampler2DArray dD,dN;
float bar_(float x,float c,float h){float f=max(fwidth(x),1e-4);float a=clamp((h-abs(x-c))/f+.5,0.,1.);return a*min(1.,2.*h/f);}
`;
export const ROAD_COL = /* glsl */`{float s=vR.x,t=vR.y,w=vR.z,n=vR.w;float lw=(w-1.1)/n;vec2 P=vWp.xz;float D=distance(cameraPosition,vWp);
vec3 d1=texture(dD,vec3(P/4.6,0.)).rgb,d2=texture(dD,vec3(vec2(s,t)/23.,0.)).rgb;float sg=h21(vec2(floor(s/46.),n));
vec3 c=mix(vec3(.120,.128,.138),vec3(.142,.149,.158),sg*.7);c*=mix(vec3(1.),d1/.35,.35)*mix(vec3(1.),d2/.35,.25);
float l=(t+w*.5-.55)/lw,fl=fract(l);float tr=exp(-pow((abs(fl-.5)-.22)*9.,2.));c*=1.-.17*tr*(.6+.6*vn(vec2(s*.02,floor(l)*3.)));c*=1.+.10*exp(-pow((fl-.5)*9.,2.))*0.-.12*exp(-pow((fl-.5)*10.,2.))*vn(vec2(s*.15,l));
float jn=puls(s/46.,.0025)*.35;c*=1.-jn;float pa=step(.86,h21(vec2(floor(s/19.),floor(l))));c*=1.-.20*pa*step(.08,fl)*step(fl,.92);
float ed=w*.5-abs(t);c*=mix(.72,1.,smoothstep(.0,.9,ed));c=mix(c,vec3(.30,.255,.185),smoothstep(.7,.0,ed)*.45*vn(vec2(s*.12,1.)));
float mk=0.;for(float i=1.;i<8.;i++){if(i>n-.5)break;float x=-w*.5+.55+i*lw;mk+=bar_(t,x,.075)*puls(s/12.,.34);}
mk+=bar_(abs(t),w*.5-.55,.075);float wear=.62+.38*vn(vec2(s*1.7,t*6.));c=mix(c,vec3(.70,.69,.65),clamp(mk,0.,1.)*wear*.9);diffuseColor.rgb=c;}`;
// ── imposters: baked multi-angle trees and palms on one camera-facing quad ──
export const IMP_VS = (size, h, col) => `
vec3 ic=(modelMatrix*instanceMatrix*vec4(0.,${h.toFixed(2)},0.,1.)).xyz;vec3 iv=cameraPosition-ic;float el=degrees(atan(iv.y,length(iv.xz)));vec3 ir=normalize(vec3(iv.z,0.,-iv.x)),jf=normalize(iv);
if(el<8.){jf=normalize(vec3(jf.x,.139*length(jf.xz),jf.z));}vec3 iu=cross(jf,ir);vec2 isc=vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz));float hs=fract(sin(dot(ic.xz,vec2(12.9898,78.233)))*43758.5453);
float sway=sin(uTime*1.1+ic.x*.3+ic.z*.2)*.012*(position.y+.5);vec3 iw=ic+(ir*(position.x*(hs>.5?1.:-1.)+sway)*isc.x+iu*position.y*isc.y)*${size.toFixed(2)};
float ie=clamp((el-8.)/30.,0.,1.999);float i0=min(floor(ie),1.);vMx=smoothstep(.35,.65,ie-i0);float ia=floor(hs*3.999)+${col.toFixed(1)};vec2 iq=position.xy+.5;vA=vec2((ia+iq.x)/8.,1.-(i0+1.-iq.y)/3.);vB=vA-vec2(0.,1./3.);vWp=ic+vec3(0.,2.,0.);
vec4 mvPosition=viewMatrix*vec4(iw,1.);gl_Position=projectionMatrix*mvPosition;vNormal=normalize((viewMatrix*vec4(ir*position.x*2.*(hs>.5?1.:-1.)+iu*position.y*1.7+jf*.55+vec3(0.,.55,0.),0.)).xyz);`;
