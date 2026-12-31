# ME DO RE office + lift cabin (reference: "5 Office").   blender -b --factory-startup -P office.py -- <out folder> [size=2048] [samples=72]
# Writes lobby.glb (name kept so that pack_lobby.py / .mjs can be shared) and three light maps (lamps, sky, morning sun).
# Coordinates: three.js metres, x and z as in the tower, y = 0 on the office floor.  The window looks to -x, the desk wall is at +z.  The lift cabin stands 40 m aside and is moved to the lift lobby in office.js.
import bpy, bmesh, sys, math, random, json, os
import numpy as np
from mathutils import Vector
A=sys.argv[sys.argv.index('--')+1:]; OUT=A[0]; SIZE=int(A[1]) if len(A)>1 else 2048; SPP=int(A[2]) if len(A)>2 else 72
random.seed(5); bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
def lin(h): h=h.lstrip('#'); return tuple((x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4) for x in (int(h[i:i+2],16)/255 for i in (0,2,4)))
XW,XI,Z0,Z1,H=-20.72,-11.4,-6.6,9.6,3.5
G={}
def face(m,pts,col='#ffffff',uv=None): G.setdefault(m,[]).append(([tuple(p) for p in pts],lin(col),uv))
def faceN(m,pts,n,col='#ffffff',uv=None):
    v=Vector((0,0,0)); p=[Vector(q) for q in pts]
    for i in range(1,len(p)-1): v+=(p[i]-p[0]).cross(p[i+1]-p[0])
    g=v.dot(Vector(n))>=0; face(m,pts if g else pts[::-1],col,uv if g or not uv else uv[::-1])
ID=lambda x,y,z:(x,y,z)
def at(x,z,a=0,y=0):                                    # local frame: +z is the front of a piece of furniture, turned by a around y
    c,s=math.cos(a),math.sin(a); return lambda u,v,w:(x+u*c+w*s,y+v,z-u*s+w*c)
def box(m,x0,y0,z0,x1,y1,z1,col,T=ID,skip=''):
    a=[T(*p) for p in ((x0,y0,z0),(x1,y0,z0),(x1,y0,z1),(x0,y0,z1),(x0,y1,z0),(x1,y1,z0),(x1,y1,z1),(x0,y1,z1))]; c=sum((Vector(p) for p in a),Vector())/8
    for k,i in (('f',(3,2,6,7)),('b',(1,0,4,5)),('r',(2,1,5,6)),('l',(0,3,7,4)),('t',(7,6,5,4)),('d',(0,1,2,3))):
        if k in skip: continue
        q=[a[j] for j in i]; faceN(m,q,sum((Vector(p) for p in q),Vector())/4-c,col)
def lathe(m,prof,n,col,T=ID,sx=1,sz=1,x=0,z=0):
    o_=Vector(T(0,0,0)); flip=(Vector(T(1,0,0))-o_).cross(Vector(T(0,1,0))-o_).dot(Vector(T(0,0,1))-o_)<0   # mirrored frames keep their lit side outside
    for i in range(len(prof)-1):
        (r0,y0),(r1,y1)=prof[i],prof[i+1]
        for k in range(n):
            a,b=2*math.pi*k/n,2*math.pi*(k+1)/n; P=lambda r,y,t:T(x+math.cos(t)*r*sx,y,z+math.sin(t)*r*sz)
            q=[P(r0,y0,a),P(r1,y1,a),P(r1,y1,b),P(r0,y0,b)]
            if r0<1e-4: q=[q[0],q[1],q[2]]
            elif r1<1e-4: q=[q[0],q[1],q[3]]
            face(m,q[::-1] if flip else q,col)
def bar(m,a,b,w,col,T=ID,h=None):
    a,b=Vector(T(*a)),Vector(T(*b)); d=(b-a).normalized(); u=d.cross(Vector((0,1,0))); u=(u if u.length>.05 else Vector((1,0,0))).normalized()*w/2; v=d.cross(u).normalized()*(h or w)/2
    q=[a+u+v,a-u+v,a-u-v,a+u-v]; r=[p+(b-a) for p in q]
    for k in range(4): face(m,[q[k],q[(k+1)%4],r[(k+1)%4],r[k]],col)
    face(m,q[::-1],col); face(m,r,col)
def soft(m,c,sz,col,r=.1,T=ID,seg=4,puff=0):
    bpy.ops.mesh.primitive_cube_add(size=1); o=bpy.context.object; o.scale=(sz[0],sz[2],sz[1]); bpy.ops.object.transform_apply(scale=True)
    if puff:
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.subdivide(number_cuts=5); bpy.ops.object.mode_set(mode='OBJECT')
        for v in o.data.vertices:
            a,b=v.co.x/sz[0]*2,v.co.y/sz[2]*2
            if v.co.z>sz[1]*.49: v.co.z+=puff*(1-a*a)*(1-b*b)
            e=abs(a)**6*abs(b)**6; v.co.x*=1-.12*e; v.co.y*=1-.12*e
    b=o.modifiers.new('b','BEVEL'); b.width=min(r,min(sz)*.49); b.segments=seg; b.limit_method='ANGLE'; b.angle_limit=math.radians(40)
    me=bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    for p in me.polygons: face(m,[T(c[0]+me.vertices[v].co.x,c[1]+me.vertices[v].co.z,c[2]-me.vertices[v].co.y) for v in p.vertices],col)
    bpy.data.objects.remove(o)
def shell(m,fn,nu,nv,t,col,T=ID,col2=None):             # curved panel fn(u,v) with thickness t
    P=[[Vector(fn(i/nu,j/nv)) for j in range(nv+1)] for i in range(nu+1)]
    def nor(i,j): a=P[min(i+1,nu)][j]-P[max(i-1,0)][j]; b=P[i][min(j+1,nv)]-P[i][max(j-1,0)]; return a.cross(b).normalized()
    Q=[[P[i][j]+nor(i,j)*t for j in range(nv+1)] for i in range(nu+1)]; w=lambda p:T(*p)
    for i in range(nu):
        for j in range(nv): face(m,[w(P[i][j]),w(P[i][j+1]),w(P[i+1][j+1]),w(P[i+1][j])],col); face(m,[w(Q[i][j]),w(Q[i+1][j]),w(Q[i+1][j+1]),w(Q[i][j+1])],col2 or col)
        for j in (0,nv): face(m,[w(P[i][j]),w(P[i+1][j]),w(Q[i+1][j]),w(Q[i][j])],col)
    for j in range(nv):
        for i in (0,nu): face(m,[w(P[i][j]),w(P[i][j+1]),w(Q[i][j+1]),w(Q[i][j])],col)
# ───────── room ─────────
SL,DK,WD,TP='#3a4148','#222529','#a8754c','#95867a'
faceN('floor',[(XW-.2,0,Z0),(XW-.2,0,Z1),(XI,0,Z1),(XI,0,Z0)],(0,1,0))
faceN('wall',[(XW-.25,H,Z0),(XW-.25,H,Z1),(XI,H,Z1),(XI,H,Z0)],(0,-1,0),'#dcdad6')
N=7; dz=(Z1-Z0)/N; FR='#7d868e'
for i in range(N+1): z=min(max(Z0+i*dz,Z0+.05),Z1-.05); box('gloss',XW-.24,.1,z-.05,XW+.02,H-.1,z+.05,FR)
box('gloss',XW-.26,0,Z0,XW+.05,.1,Z1,'#4a5056'); box('gloss',XW-.26,H-.1,Z0,XW+.05,H,Z1,'#4a5056')
face('glassy',[(XW-.12,.1,Z0),(XW-.12,.1,Z1),(XW-.12,H-.1,Z1),(XW-.12,H-.1,Z0)],'#dfe9ec')
# downlights
spots=[(x,z) for z in (-5.2,-2.6,0,2.6,5.0) for x in (-18.9,-16.2,-13.5)]
for x,z in spots: lathe('gloss',[(.075,H-.004),(.055,H-.008)],16,'#f2f0ec',x=x,z=z); lathe('lamp',[(.055,H-.006),(0,H-.006)],16,'#ffffff',x=x,z=z)
# decoration for the shelves; T gives (along the wall, height, towards the room)
def books(T,u,y,w,d=.2,h=.24):
    e=u
    while e<u+w: t=random.uniform(.018,.04); hh=h*random.uniform(.75,1); box('vc',e,y,.05,e+t*.92,y+hh,.05+d*random.uniform(.8,1),random.choice(['#d8d2c8','#3a3a3d','#8f8478','#1d1f22','#a9764a','#5e6670','#e9e5dd']),T); e+=t
def vase(T,u,y,s=1,col='#22201f'): lathe('gloss',[(0,y),(.05*s,y),(.085*s,y+.07*s),(.08*s,y+.13*s),(.03*s,y+.2*s),(.036*s,y+.23*s)],16,col,T,x=u,z=.18)
def leafy(T,u,y,s=1):
    lathe('vc',[(0,y),(.05*s,y),(.065*s,y+.08*s),(0,y+.075*s)],12,'#2b2c2e',T,x=u,z=.18)
    for k in range(16):
        a=random.uniform(0,6.28); e=random.uniform(.3,1.4); L=random.uniform(.1,.17)*s; d=(math.cos(a)*math.cos(e),math.sin(e),math.sin(a)*math.cos(e)); q=(-math.sin(a)*.014*s,0,math.cos(a)*.014*s); o=(u,y+.07*s,.18); f=lambda k,g:T(*[o[i]+d[i]*L*k+q[i]*g for i in range(3)]); face('vc',[f(0,0),f(.5,-1),f(1,0),f(.5,1)],random.choice(['#3f5a37','#54713f','#2f4a2e']))
def boxes(T,u,y): box('gloss',u-.13,y,.06,u+.13,y+.2,.3,'#1b1c1f',T); box('gloss',u-.1,y+.2,.09,u+.1,y+.29,.27,'#2b2b2d',T)
def bowl(T,u,y): lathe('metal',[(.03,y),(.05,y+.01),(.12,y+.08),(.115,y+.085),(.04,y+.02),(0,y+.02)],20,'#b58f5c',T,x=u,z=.18)
def frame_(T,u,y): box('gloss',u-.11,y,.09,u+.11,y+.28,.11,'#121315',T); box('vc',u-.09,y+.02,.111,u+.09,y+.26,.113,'#e3ddd2',T)
DEC=[lambda T,u,y,w:books(T,u-w*.35,y,w*.45),lambda T,u,y,w:vase(T,u,y,1.1),lambda T,u,y,w:leafy(T,u,y,1.15),lambda T,u,y,w:boxes(T,u,y),lambda T,u,y,w:bowl(T,u,y),lambda T,u,y,w:(frame_(T,u-.1,y),vase(T,u+.15,y,.7,'#c8b9a2')),lambda T,u,y,w:(books(T,u-w*.3,y,w*.25),vase(T,u+w*.25,y,.8,'#8a6a45'))]
dn=[0]
def niche(T,u0,u1,lv,D=.42):                            # open shelves with a light line under every board; T: d = 0 at the back
    faceN('wood',[T(u0,lv[0],0),T(u1,lv[0],0),T(u1,lv[-1],0),T(u0,lv[-1],0)],Vector(T(0,0,1))-Vector(T(0,0,0)),WD)
    for u in (u0,u1): box('vc',u-.022,0,0,u+.022,H,D,DK,T)
    for i,y in enumerate(lv):
        if i: box('lamp',u0+.05,y-.036,.03,u1-.05,y-.027,.045,'#ffffff',T); box('lamp',u0+.04,y-.036,D-.075,u1-.04,y-.027,D-.06,'#ffffff',T)
        box('vc',u0+.022,y-.026,0,u1-.022,y+.014,D-.01,DK,T)
        if i<len(lv)-1: DEC[dn[0]%len(DEC)](T,(u0+u1)/2,y+.014,u1-u0); dn[0]+=3 if i%2 else 1
    box('gloss',u0+.022,.06,.02,u1-.022,lv[0]-.03,D-.02,SL,T); box('vc',u0,0,0,u1,.06,D-.06,DK,T); box('vc',u0,lv[-1]+.01,0,u1,H,D,DK,T)
# desk wall: niches at both ends, lit bronze stone between them
TD=lambda u,y,d:(u,y,Z1-d); LV=[.86,1.38,1.9,2.42,2.94,3.42]
niche(TD,-12.95,-11.86,[.86,1.45,2.0,2.5,3.42]); niche(TD,-20.6,-19.86,LV); niche(TD,-19.82,-19.08,[.86,1.3,1.75,2.3,2.8,3.42])
faceN('stone',[(-19.05,.8,Z1-.1),(-12.98,.8,Z1-.1),(-12.98,H,Z1-.1),(-19.05,H,Z1-.1)],(0,0,-1))
box('wall',-19.05,H-.1,Z1-.42,-12.98,H,Z1-.36,'#dcdad6'); box('lamp',-19.03,H-.045,Z1-.2,-13,H-.03,Z1-.16,'#ffffff')
for k in range(8):
    a,b=-19.05+k*.76,-19.05+(k+1)*.76-.008; box('gloss',a,.08,Z1-.55,min(b,-12.98),.80,Z1-.1,TP)
box('vc',-19.05,0,Z1-.5,-12.98,.08,Z1-.1,DK); box('gloss',-19.07,.80,Z1-.57,-12.96,.83,Z1-.1,'#5f544b')
for u0,u1,y in ((-14.6,-13.0,1.98),(-14.6,-13.0,1.42),(-15.9,-14.6,1.70),(-15.9,-14.6,1.24),(-18.0,-17.2,1.62),(-18.0,-17.2,1.16),(-19.05,-18.0,1.86),(-19.05,-18.0,1.38)): box('gloss',u0,y,Z1-.40,u1,y+.035,Z1-.1,'#26282b')
for u in (-14.6,-15.9,-17.2,-18.0): bar('gloss',(u,.83,Z1-.38),(u,H-.1,Z1-.38),.018,'#1a1b1d')
TS=lambda u,y,d:(u,y,Z1-.1-d); books(TS,-13.6,2.015,.34); vase(TS,-14.2,1.455,1.1); books(TS,-15.6,1.275,.3); bowl(TS,-15.2,1.735); books(TS,-17.9,1.195,.26); leafy(TS,-18.5,1.895,1); boxes(TS,-18.6,1.415); frame_(TS,-17.5,1.655)
# side wall: dark panels with a marble hearth, then lit niches
TI=lambda u,y,d:(XI-d,y,u)
for k in range(5):
    a=Z0+.02+k*1.16; box('gloss',a,.0,0,a+1.15,H,.5,SL,TI)
box('marble',Z0+.4,0,.5,-1.0,.30,1.05,'#a3a19e',TI); box('vc',-5.0,.3001,.62,-2.0,.304,.92,'#070708',TI); box('vc',-5.2,.62,.5,-1.8,1.12,.502,'#08090a',TI); box('fire',-4.8,.68,.503,-2.2,.70,.506,'#ffffff',TI)
face('glassy',[TI(-.76,0,.5),TI(-.76,0,1.0),TI(-.76,H,1.0),TI(-.76,H,.5)],'#dfe9ec'); box('gloss',-.775,0,1.0,-.745,H,1.015,'#aeb8bc',TI)
for k in range(5): niche(TI,-.72+k*1.93,-.72+(k+1)*1.93-.03,[[.5,1.1,1.75,2.3,2.85,3.42],[.5,1.4,1.95,2.6,3.42],[.5,1.0,1.6,2.3,2.8,3.42],[.5,1.25,1.9,2.45,3.42],[.5,1.1,1.75,2.3,2.85,3.42]][k])
# entrance wall behind the camera: wood panels, double door, picture
for k in range(12):
    a=XW+.1+k*.777
    if 5.9<k*.777+.4<8.2: continue
    box('wood',a,0,Z0,a+.77,H,Z0+.05,'#6b4c36')
box('wood',-14.75,2.62,Z0,-12.35,H,Z0+.05,'#6b4c36'); box('vc',-14.8,0,Z0,-12.3,2.62,Z0+.02,DK)
for a in (-14.7,-13.53): box('gloss',a,.01,Z0+.02,a+1.15,2.58,Z0+.075,'#3a2e27')
for x in (-13.64,-13.46): bar('metal',(x,.8,Z0+.13),(x,1.7,Z0+.13),.025,'#b99a6a')
box('gloss',-18.9,1.15,Z0+.05,-16.1,2.75,Z0+.09,'#141517'); faceN('rug',[(-18.85,1.2,Z0+.092),(-16.15,1.2,Z0+.092),(-16.15,2.7,Z0+.092),(-18.85,2.7,Z0+.092)],(0,0,1)); box('lamp',-20.6,H-.03,Z0+.12,-11.95,H-.02,Z0+.15,'#ffffff')
# ───────── desk ─────────
MB='#efece7'
soft('marble',(-16.45,.755,6.75),(3.9,.045,.86),MB,.02,seg=2); lathe('marble',[(0,.675),(.97,.675),(1,.685),(1,.705),(.97,.715),(0,.715)],48,MB,sx=1.02,sz=.62,x=-14.05,z=6.35)
box('metal',-14.95,0,6.05,-14.2,.675,6.75,'#7d7066'); box('metal',-14.97,.675,6.2,-14.6,.733,6.9,'#4a4440')
for s in (-1,1):                                        # folded blade leg
    z=6.75+s*.3; Q=[(-16.6,.733),(-17.55,.70),(-18.35,0),(-18.17,0),(-17.45,.60),(-16.6,.68)]; w=.035
    for zz,n in ((z-w,-1),(z+w,1)): faceN('metal',[(x,y,zz) for x,y in Q[:3]+Q[3:5]],(0,0,n),'#6d645d'); faceN('metal',[(Q[0][0],Q[0][1],zz),(Q[4][0],Q[4][1],zz),(Q[5][0],Q[5][1],zz)],(0,0,n),'#6d645d')
    for a,b in zip(Q,Q[1:]+Q[:1]): faceN('metal',[(a[0],a[1],z-w),(b[0],b[1],z-w),(b[0],b[1],z+w),(a[0],a[1],z+w)],((b[1]-a[1]),(a[0]-b[0]),0),'#6d645d')
bar('metal',(-16.6,.71,6.45),(-16.6,.71,7.05),.05,'#6d645d'); box('gloss',-18.55,.53,6.48,-17.9,.70,7.08,'#6f655d'); box('marble',-18.6,.70,6.42,-17.86,.72,7.1,MB); bar('gloss',(-18.5,.53,6.5),(-18.15,0,6.9),.02,'#1a1b1d')
# computer, files, pens, name plate
TM=at(-17.35,6.78,.18); box('gloss',-.32,.95,-.012,.32,1.33,.012,'#eceae7',TM); box('vc',-.305,1.0,.0125,.305,1.315,.014,'#0c0d10',TM); box('gloss',-.09,.778,-.09,.09,.784,.09,'#d9d8d6',TM); bar('gloss',(0,.78,-.05),(0,1.0,-.02),.09,'#d9d8d6',TM,.012); box('gloss',-.22,.778,.2,.2,.788,.32,'#e8e6e3',TM)
for k in range(5): box('vc',-15.62+k*.055,.778,6.55,-15.62+k*.055+.05,1.04,6.80,['#c9d3dc','#8ba3bb','#e6e2da','#b9a98f','#6f87a1'][k])
box('gloss',-15.16,.778,6.5,-14.9,.86,6.68,'#c6c0b8')
for k in range(6): bar('vc',(-15.13+k*.04,.80,6.55+.02*(k%3)),(-15.14+k*.045,.98,6.56+.02*(k%3)),.009,['#1d1e20','#e8e4dc','#77706a'][k%3])
FN=bpy.data.fonts.load('C:/Windows/Fonts/GOTHICB.TTF')
def text(m,body,size,o,right,col,depth):
    cu=bpy.data.curves.new('t','FONT'); cu.body=body; cu.font=FN; cu.size=size; cu.align_x='CENTER'; cu.extrude=depth; cu.resolution_u=2; ob=bpy.data.objects.new('t',cu); sc.collection.objects.link(ob); me=bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get())); r=Vector(right); u=Vector((0,1,0)); w=r.cross(u); o=Vector(o)
    for p in me.polygons: face(m,[o+r*me.vertices[v].co.x+u*me.vertices[v].co.y+w*me.vertices[v].co.z for v in p.vertices],col)
    bpy.data.objects.remove(ob)
text('gloss','ME DO RE',.10,(-16.25,.78,6.45),(-1,0,0),'#2a2826',.012)
TB=at(-16.35,7.0); box('vc',-.21,.778,-.02,.21,.79,.28,'#26282b',TB); box('vc',-.15,.79,.02,.13,.797,.24,'#f3f0ea',TB)
# pendant light
box('gloss',-17.75,2.14,6.72,-14.6,2.19,6.78,'#1b1c1e'); box('lamp',-17.3,2.128,6.725,-14.62,2.139,6.775,'#ffffff'); box('lamp',-14.98,2.19,6.725,-14.62,2.2,6.775,'#ffffff')
for x in (-17.2,-15.3): bar('gloss',(x,2.19,6.75),(x,H,6.75),.012,'#1b1c1e')
# ───────── chairs ─────────
def star(T,col='#202124',r=.31,y=.40):
    bar('gloss',(0,.09,0),(0,y,0),.05,col,T)
    for k in range(5):
        a=k*2*math.pi/5+.3; p=(math.cos(a)*r,.075,math.sin(a)*r); bar('gloss',(0,.115,0),p,.045,col,T,.03); q=(p[0],.032,p[2]); lathe('gloss',[(0,.0),(.022,.004),(.031,.03),(.022,.058),(0,.062)],10,'#121315',T,x=q[0],z=q[2])
def tub(T,c1='#7a5138',c2='#87593d'):
    def f(u,v): a=(u-.5)*2*2.35; k=math.cos(a*.5)**2; top=.66+.17*k; y=.36+(top-.36)*v; r=.235+.105*math.sin(v*math.pi/2); return (math.sin(a)*r*1.02,y,-math.cos(a)*r)
    shell('leather',f,30,7,.035,c1,T,c2); lathe('leather',[(.03,.345),(.18,.35),(.265,.40),(.268,.45),(.23,.475),(0,.482)],30,c2,T); star(T)
tub(at(-14.25,5.0,.15)); tub(at(-12.95,5.55,-.75))
def execu(T,c='#c3bcb5'):
    def f(u,v): a=(u-.5)*2; w=.25+.02*math.sin(v*math.pi)-.05*max(0,v-.75)*4*.6; y=.50+.80*v; return (a*w,y,-.20-.10*v+.03*math.sin(v*6)+.065*a*a)
    shell('leather',f,14,16,.05,c,T); soft('leather',(0,.475,.02),(.52,.09,.5),c,.04,T,puff=.02)
    for s in (-1,1): bar('gloss',(s*.29,.46,-.06),(s*.31,.68,-.08),.035,'#6b6661',T); soft('leather',(s*.31,.695,.0),(.06,.03,.28),'#8d857d',.014,T,2)
    star(T,'#55524e',.33)
execu(at(-16.2,7.85,math.pi-.12))
def arm(T,c='#b9afa7',k='#6e4830',b='#b5975a'):         # lounge chair: cushions in a leather shell on a brass frame
    def f(u,v):
        s=(u-.5)*2; q=abs(s); hw,dp,r=.40,.36,.2; L=[dp*1.55,math.pi*r/2,hw-r]; tot=sum(L); d=(1-q)*tot
        if d<L[0]: x,z=hw,dp-d
        elif d<L[0]+L[1]: t=(d-L[0])/r; x,z=hw-r+math.cos(t)*r,dp-L[0]-math.sin(t)*r
        else: x,z=hw-r-(d-L[0]-L[1]),dp-L[0]-r
        top=.60+.17*(1-q**1.6 if q<1 else 0); return (math.copysign(x,s) if q>1e-6 else 0,.17+(top-.17)*v,z)
    shell('leather',f,44,5,.032,k,T); soft('leather',(0,.315,.05),(.74,.25,.76),c,.1,T,5,.035)
    Tb=lambda u,v,w:T(u,.43+(v)*math.cos(.2)-w*math.sin(.2)*0+0,w-.26-v*.22); soft('leather',(0,.17,.02),(.62,.36,.17),c,.075,Tb,5)
    for s in (-1,1): bar('metal',(s*.36,.165,-.30),(s*.36,.165,.40),.028,b,T); bar('metal',(s*.36,0,.38),(s*.36,.17,.38),.024,b,T); bar('metal',(s*.33,0,-.3),(s*.33,.17,-.3),.024,b,T)
    for z in (-.3,.4): bar('metal',(-.37,.165,z),(.37,.165,z),.028,b,T)
arm(at(-18.05,1.35,2.75)); arm(at(-19.05,-1.75,1.45))
# sofa with its back to the entrance
TF=at(-17.35,-4.35); S1='#cfc3b3'
soft('fabric',(0,.23,0),(2.5,.26,.98),S1,.07,TF); soft('fabric',(0,.52,-.40),(2.5,.56,.24),S1,.1,TF,5)
for s in (-1,1): soft('fabric',(s*1.16,.42,.02),(.22,.42,.98),S1,.09,TF,5); soft('fabric',(s*.53,.42,.09),(1.04,.18,.8),'#d6cbbb',.06,TF,4,.03); soft('fabric',(s*.53,.66,-.24),(.98,.4,.2),'#d6cbbb',.09,TF,5)
soft('fabric',(-.85,.66,-.06),(.42,.4,.14),'#8b5a36',.06,TF,4); soft('fabric',(.88,.66,-.07),(.42,.4,.14),'#4b5259',.06,TF,4)
for x in (-1.1,1.1):
    for z in (-.38,.38): bar('metal',(x,0,z),(x,.1,z),.03,'#4a4440',TF)
# rug, tables
box('rug',-19.75,0,-5.35,-13.55,.014,3.2,'#ffffff',skip='d')
tx,tz=-16.75,-1.35; lathe('marble',[(0,.415),(.83,.415),(.83,.425),(0,.425)],56,MB,x=tx,z=tz); lathe('gloss',[(.83,.385),(.855,.39),(.855,.424),(.835,.4265),(.83,.4255)],56,'#2b2a29',x=tx,z=tz)
for k in range(3):
    a=k*2.0944+.5; p=(tx+math.cos(a)*.68,tz+math.sin(a)*.68); q=(tx+math.cos(a+2.0944)*.68,tz+math.sin(a+2.0944)*.68); bar('gloss',(p[0],.015,p[1]),(p[0],.39,p[1]),.024,'#2b2a29'); bar('gloss',(p[0],.027,p[1]),(q[0],.027,q[1]),.024,'#2b2a29')
ox,oz=-15.35,-.15; lathe('gloss',[(0,.53),(.56,.53),(.6,.545),(.605,.56),(.59,.575),(0,.578)],52,'#23282e',sx=1,sz=.72,x=ox,z=oz); lathe('gloss',[(.31,.014),(.31,.03),(.27,.042),(.13,.05),(.125,.53)],36,'#1d2125',x=ox+.05,z=oz)
lathe('metal',[(.235,.0),(.235,.02),(.19,.2),(.12,.40),(.125,.44),(.15,.45),(.15,.47),(.12,.485),(.26,.51),(.262,.53),(.25,.535),(0,.537)],40,'#8d857f',x=-19.45,z=-.05)
# lemons on a plate, glass with ice, tray with carafe, open magazine
lathe('gloss',[(0,.58),(.12,.582),(.17,.597),(.165,.60),(.11,.588),(0,.587)],32,'#30363d',x=ox+.12,z=oz-.1)
def lemon(x,y,z,a,s=.04):
    T=at(x,z,a,y); lathe('gloss',[(0,-1.35*s),(.25*s,-1.15*s),(.75*s,-.7*s),(s,0),(.75*s,.7*s),(.25*s,1.15*s),(0,1.35*s)],14,random.choice(['#e3b521','#eac22f','#d9a71a']),lambda u,v,w:T(v,u,w))
for a in range(6): lemon(ox+.12+math.cos(a*1.047)*.085,.628,oz-.1+math.sin(a*1.047)*.085,a*1.3)
for a in range(3): lemon(ox+.12+math.cos(a*2.09+.5)*.045,.69,oz-.1+math.sin(a*2.09+.5)*.045,a*2.)
lemon(ox+.12,.75,oz-.1,.4); lathe('glassy',[(.035,.58),(.042,.75),(.04,.75),(.033,.59),(0,.59)],20,'#dfe9ec',x=ox-.22,z=oz+.05); bar('vc',(ox-.22,.6,oz+.05),(ox-.19,.84,oz+.08),.006,'#d8d2c8')
for k in range(5): face('vc',[(ox-.22+.01*k,.72,oz+.03),(ox-.25+.025*k,.80,oz+.02*k),(ox-.2+.01*k,.76,oz+.07)],'#5b8a3c')
TT=at(tx-.18,tz+.40,.35); box('gloss',-.27,.426,-.17,.27,.436,.17,'#2f3944',TT)
for s in (-1,1): box('gloss',-.27,.436,s*.17-.008,.27,.452,s*.17+.008,'#2f3944',TT); box('gloss',s*.27-.008,.436,-.17,s*.27+.008,.452,.17,'#2f3944',TT)
lathe('glassy',[(0,.44),(.06,.44),(.068,.50),(.05,.57),(.022,.60),(.03,.64),(.026,.64),(.0,.60)],24,'#dfe9ec',TT); lathe('glassy',[(.028,.635),(.03,.66),(0,.675)],16,'#dfe9ec',TT)
for x,z in ((.14,.06),(.17,-.05)): lathe('glassy',[(0,.44),(.03,.44),(.034,.53),(.031,.53),(.028,.45)],18,'#dfe9ec',TT,x=x,z=z)
TG=at(tx+.18,tz-.22,2.8)
for s in (-1,1):
    P=[(s*.21*t,.4275+.018*math.sin(min(1,t*1.15)*math.pi)**.7*(1-.4*t)+.003) for t in [k/8 for k in range(9)]]
    for (x0,y0),(x1,y1) in zip(P,P[1:]): faceN('vc',[TG(x0,y0,-.14),TG(x1,y1,-.14),TG(x1,y1,.14),TG(x0,y0,.14)],(0,1,0),'#f1eee8')
    lx=.03; 
    for a in range(5):
        for b in range(4): t0,t1=[(.035+(k)*.032)/.21 for k in (a,a+1)]; h=lambda t:.4275+.018*math.sin(min(1,t*1.15)*math.pi)**.7*(1-.4*t)+.0042; c=random.choice(['#7d4f35','#a5714b','#4a3328','#c49a72'] if s<0 else ['#3a3a3a','#8a8a88','#55565a','#c9c8c5']); faceN('vc',[TG(s*.21*t0,h(t0),-.03+b*.036),TG(s*.21*t1,h(t1),-.03+b*.036),TG(s*.21*t1,h(t1),.006+b*.036),TG(s*.21*t0,h(t0),.006+b*.036)],(0,1,0),c)
# ───────── lift cabin, centred on x = 40, door line at z = 0 ─────────
CX=40; BR,B2_='#8f7567','#6f594d'; o=.585; hh=2.38
faceN('cab_gloss',[(CX-1,0,0),(CX+1,0,0),(CX+1,0,-1.95),(CX-1,0,-1.95)],(0,1,0),'#4d4741'); faceN('cab_wall',[(CX-1,2.55,-.12),(CX+1,2.55,-.12),(CX+1,2.55,-1.95),(CX-1,2.55,-1.95)],(0,-1,0),'#e6dfd6')
for k in range(3): a=CX-1+k*2/3; box('cab_metal',a+.004,.1,-1.97,a+2/3-.004,2.45,-1.93,BR)
for s in (-1,1):
    for k in range(3): z=-.13-k*.6; box('cab_metal',CX+s*1.0-.02,.1,z-.6,CX+s*1.0+.02,2.45,z-.006,BR)
    x0,x1=sorted((CX+s*o,CX+s*1.02)); box('cab_metal',x0,0,-.16,x1,2.55,-.12,B2_); bar('cab_lamp',(CX+s*.955,.1,-1.915),(CX+s*.955,2.5,-1.915),.03,'#ffffff'); bar('cab_lamp',(CX+s*.6,2.54,-.35),(CX+s*.6,2.54,-1.75),.05,'#ffffff')
box('cab_metal',CX-o,hh,-.16,CX+o,2.55,-.12,B2_); bar('cab_gloss',(CX-.85,.95,-1.87),(CX+.85,.95,-1.87),.04,'#c7b39b'); box('cab_gloss',CX+.955,.95,-.62,CX+.982,1.5,-.42,'#111215')
for a in range(2):
    for b in range(7): box('cab_lamp',CX+.950,1.02+b*.06,-.56+a*.06,CX+.955,1.045+b*.06,-.535+a*.06,'#ffffff')
for n_,s in (('leafl',-1),('leafr',1)): x0,x1=sorted((CX,CX+s*o)); box(n_+'_metal',x0+.002,.0,-.085,x1-.002,hh,-.045,'#92776a')
# ───────── meshes, atlas ─────────
B2=lambda p:(p[0],-p[2],p[1])
def mesh(name,fs):
    v,f,c,u,own=[],[],[],[],[]
    for P,col,uv in fs: i=len(v); v+=[B2(p) for p in P]; f.append(range(i,i+len(P))); c+=[(*col,1)]*len(P); u+=uv or [(0,0)]*len(P)
    me=bpy.data.meshes.new(name); me.from_pydata(v,[],[list(q) for q in f]); a=me.color_attributes.new('Col','FLOAT_COLOR','CORNER'); a.data.foreach_set('color',np.array(c,'f').ravel()); l=me.uv_layers.new(name='LM'); l.data.foreach_set('uv',np.array(u,'f').ravel()); ob=bpy.data.objects.new(name,me); sc.collection.objects.link(ob)
    bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.0004); bmesh.ops.dissolve_degenerate(bm,edges=bm.edges,dist=.0002); bm.to_mesh(me); bm.free(); me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(33)); return ob
IMG=bpy.data.images.new('lm',SIZE,SIZE,float_buffer=True,alpha=False); ALB={'stone':'#6b4f30','rug':'#b9b4ac','floor':'#85817d'}
def mat(n,emit=False):
    m=bpy.data.materials.new(n); m.use_nodes=True; t=m.node_tree; t.nodes.clear(); o=t.nodes.new('ShaderNodeOutputMaterial')
    if emit: e=t.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value=(1,.8,.55,1); e.inputs[1].default_value=9; t.links.new(e.outputs[0],o.inputs[0]); return m
    d=t.nodes.new('ShaderNodeBsdfDiffuse')
    if n in ALB: d.inputs[0].default_value=(*lin(ALB[n]),1)
    else: a=t.nodes.new('ShaderNodeVertexColor'); a.layer_name='Col'; t.links.new(a.outputs[0],d.inputs[0])
    t.links.new(d.outputs[0],o.inputs[0]); i=t.nodes.new('ShaderNodeTexImage'); i.image=IMG; t.nodes.active=i; return m
MT={}; lit=[]; em=[]; gl=[]
for k in G:
    n=k.split('_')[-1]; ob=mesh('OFF_'+k,G[k]); e=n in ('lamp','fire'); 
    if n=='glassy': MT.setdefault(n,bpy.data.materials.new(n)); ob.hide_render=True; gl.append(ob)
    else: MT.setdefault(n,mat(n,e)); (em if e else lit).append(ob)
    ob.data.materials.append(MT[n])
def sel(l):
    bpy.ops.object.select_all(action='DESELECT')
    for o in l:o.select_set(True)
    bpy.context.view_layer.objects.active=l[0]
sel(lit); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_mode(type='FACE'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(60),island_margin=0,area_weight=0,correct_aspect=False,scale_to_bounds=False); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(rotate=True,scale=True,margin_method='FRACTION',margin=2.2/SIZE,shape_method=os.environ.get('PACK','CONCAVE')); bpy.ops.object.mode_set(mode='OBJECT')
used=area_=0
for ob in lit:
    ob.data.calc_loop_triangles(); uv=np.empty(len(ob.data.loops)*2,'f'); ob.data.uv_layers[0].data.foreach_get('uv',uv); uv=uv.reshape(-1,2); T=np.array([t.loops[:] for t in ob.data.loop_triangles]); a,b,c=uv[T[:,0]],uv[T[:,1]],uv[T[:,2]]; used+=np.abs((b[:,0]-a[:,0])*(c[:,1]-a[:,1])-(b[:,1]-a[:,1])*(c[:,0]-a[:,0])).sum()/2; area_+=sum(t.area for t in ob.data.loop_triangles)
print('area',round(area_),'atlas used',round(float(used),2),'texels per metre',round(SIZE*math.sqrt(used/area_),1),'tris',sum(len(o.data.loop_triangles) for o in lit))
for ob in em:
    while ob.data.color_attributes: ob.data.color_attributes.remove(ob.data.color_attributes[0])
sel(lit+em+gl); bpy.ops.export_scene.gltf(filepath=os.path.join(OUT,'lobby.glb'),use_selection=True,export_format='GLB',export_yup=True,export_normals=True,export_texcoords=True,export_vertex_color='ACTIVE',export_all_vertex_colors=False,export_materials='EXPORT',export_image_format='NONE')
if SPP==0: sys.exit()
# ───────── light ─────────
sc.render.engine='CYCLES'; cy=sc.cycles; cy.device='CPU'; cy.samples=SPP; cy.max_bounces=8; cy.diffuse_bounces=7; cy.sample_clamp_indirect=6; cy.use_adaptive_sampling=False
sc.render.threads_mode='FIXED'; sc.render.threads=max(4,(os.cpu_count() or 8)-3)
W=bpy.data.worlds.new('w'); sc.world=W; W.use_nodes=True; bg=W.node_tree.nodes['Background']
G.clear(); g='#8f927c'; face('h',[(-420,-60,-400),(-420,-60,400),(XW-.3,-60,400),(XW-.3,-60,-400)],g)
for q in ([(XW-.3,H+.05,Z0-9),(XW-.3,H+.05,Z1+9),(XI+3,H+.05,Z1+9),(XI+3,H+.05,Z0-9)],[(XW-.3,-.05,Z0-9),(XW-.3,-.05,Z1+9),(XI+3,-.05,Z1+9),(XI+3,-.05,Z0-9)],[(XI+.05,-1,Z0-2),(XI+.05,-1,Z1+2),(XI+.05,H+1,Z1+2),(XI+.05,H+1,Z0-2)],[(XW-.3,-1,Z0-.03),(XI+1,-1,Z0-.03),(XI+1,H+1,Z0-.03),(XW-.3,H+1,Z0-.03)],[(XW-.3,-1,Z1+.03),(XI+1,-1,Z1+.03),(XI+1,H+1,Z1+.03),(XW-.3,H+1,Z1+.03)],
  [(CX-1.1,2.6,1),(CX+1.1,2.6,1),(CX+1.1,2.6,-2.1),(CX-1.1,2.6,-2.1)],[(CX-1.1,-.03,1),(CX+1.1,-.03,1),(CX+1.1,-.03,-2.1),(CX-1.1,-.03,-2.1)],[(CX-1.05,-.1,0),(CX-1.05,3,0),(CX-1.05,3,-2.1),(CX-1.05,-.1,-2.1)],[(CX+1.05,-.1,0),(CX+1.05,3,0),(CX+1.05,3,-2.1),(CX+1.05,-.1,-2.1)],[(CX-1.1,-.1,-2.0),(CX+1.1,-.1,-2.0),(CX+1.1,3,-2.0),(CX-1.1,3,-2.0)]): face('h',q,'#555555')
hp=mesh('H',G['h']); hp.data.materials.append(mat('h')); hp.data.materials[0].node_tree.nodes.active=None
def area(loc,size,w,rot=(0,0,0),spread=math.pi):
    l=bpy.data.lights.new('a','AREA'); l.shape='RECTANGLE'; l.size,l.size_y=size; l.energy=w; l.spread=spread; ob=bpy.data.objects.new('a',l); ob.location=B2(loc); ob.rotation_euler=rot; sc.collection.objects.link(ob); return ob
fill=[area((x,H-.03,z),(.1,.1),16,spread=math.radians(110)) for x,z in spots]+[area((-16,2.12,6.75),(2.7,.05),22),area((-16,H-.05,Z1-.2),(6,.05),34,(math.radians(-14),0,0),math.radians(120)),area((CX,1.8,1.6),(2,2.2),170,(math.radians(-90),0,0))]
sun=bpy.data.lights.new('s','SUN'); sun.energy=1; sun.angle=math.radians(1.); so=bpy.data.objects.new('s',sun); sc.collection.objects.link(so); so.rotation_euler=Vector(B2((-.62,.62,.44))).to_track_quat('Z','Y').to_euler()
def bake(name,lamp,sky,sn):
    for m in ('lamp','fire'): MT[m].node_tree.nodes['Emission'].inputs[1].default_value=(34 if m=='lamp' else 40)*lamp
    bg.inputs[0].default_value=(1,1,1,1); bg.inputs[1].default_value=sky; so.hide_render=not sn
    for l in fill: l.hide_render=not lamp
    sel(lit); sc.render.bake.use_pass_direct=sc.render.bake.use_pass_indirect=True; sc.render.bake.use_pass_color=False
    bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'},margin=5,use_clear=True)
    b=np.empty(SIZE*SIZE*4,'f'); IMG.pixels.foreach_get(b); np.save(os.path.join(OUT,'lm_'+name+'.npy'),b.reshape(SIZE,SIZE,4)[:,:,:3]); print('BAKED',name,flush=True)
bake('lamp',1,0,0); bake('sky',0,1,0); bake('sun',0,0,1)
