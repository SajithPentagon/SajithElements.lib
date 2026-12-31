# MEDORE Tower - Blender asset builder.  blender -b --factory-startup -P build_assets.py -- <out_dir>
# All coordinates are written in three.js space (Y up, metres): +Z = lake side, -Z = boulevard, -X = main entrance.
import bpy, sys, math, random
from mathutils import Vector, Matrix
OUT = sys.argv[sys.argv.index('--')+1]
random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
def lin(h):
    h=h.lstrip('#'); c=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    return tuple((x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4) for x in c)
MATS={}
def mat(name,col='#ffffff',rough=.6,metal=0,emit=0):
    if name in MATS: return MATS[name]
    m=bpy.data.materials.new(name); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=(*lin(col),1); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    if name.startswith('vc'):
        a=m.node_tree.nodes.new('ShaderNodeVertexColor'); a.layer_name='Col'; m.node_tree.links.new(a.outputs[0],b.inputs['Base Color'])
    if emit: b.inputs['Emission Color'].default_value=(*lin(col),1); b.inputs['Emission Strength'].default_value=emit
    m.use_backface_culling=False; MATS[name]=m; return m
for a in [('glass_tower','#1d8c94',.08,1),('glass_panel','#0b5f66',.08,1),('glass_green','#0f6b5e',.08,1),('chrome','#e4e8f0',.12,1),('vc','#ffffff',.7,0),
          ('vc_gloss','#ffffff',.3,0),('vc_lobby','#ffffff',.5,0),('lobby_glass','#cfe3ea',.03,0),('dots','#fff6dd',.5,0,6),('facade_grid','#c3c8cc',.5,0),('facade_blue','#477490',.2,.6),('facade_teal','#3d8583',.2,.6),
          ('facade_balc','#d8d8d4',.6,0),('facade_brick','#a8644a',.7,0),('water_pool','#1a86b8',.05,0),('water_fountain','#2a9ede',.05,0),('fall','#cfe6f2',.2,0),
          ('leaf','#5e7d2c',.8,0),('frond','#6f8a34',.7,0),('logo_orange','#f59a1c',.35,0,1.2),('logo_white','#ffffff',.35,0,.8),('logo_black','#1d2020',.4,0)]: mat(*a)
class MB:
    def __init__(s): s.v=[];s.f=[];s.c=[];s.uv=[];s.n=[]
    def face(s,pts,col='#ffffff',uv=None,n=None):
        i=len(s.v); s.v+= [tuple(p) for p in pts]; s.f.append(tuple(range(i,i+len(pts)))); s.c.append(lin(col) if isinstance(col,str) else col)
        s.uv.append(uv or [(0,0)]*len(pts)); s.n.append(n or [None]*len(pts))
    def wall(s,pts,col='#ffffff',o=None):      # planar polygon, uv in metres (u horizontal, v height)
        p=[Vector(q) for q in pts]; nn=Vector((0,0,0))
        for i in range(len(p)): nn+=p[i].cross(p[(i+1)%len(p)])
        r=Vector((0,1,0)).cross(nn); r=r.normalized() if r.length>1e-4 else Vector((1,0,0)); up=Vector((0,1,0)) if abs(nn.normalized().y)<.9 else Vector((0,0,1))
        o=Vector(o or p[0]); s.face(pts,col,[((q-o).dot(r),q.dot(up)) for q in p])
    def box(s,x0,y0,z0,x1,y1,z1,col='#ffffff',top=None,skip=''):
        a=[(x0,y0,z0),(x1,y0,z0),(x1,y0,z1),(x0,y0,z1),(x0,y1,z0),(x1,y1,z0),(x1,y1,z1),(x0,y1,z1)]
        for k,i in (('f',(3,2,6,7)),('b',(1,0,4,5)),('r',(2,1,5,6)),('l',(0,3,7,4)),('t',(7,6,5,4)),('d',(0,1,2,3))):
            if k in skip: continue
            s.wall([a[j] for j in i], top if (k=='t' and top) else col)
    def bar(s,a,b,w,col='#ffffff',h=None):     # rectangular bar between two points
        a=Vector(a);b=Vector(b);d=(b-a).normalized();h=h or w
        r=d.cross(Vector((0,1,0))); r=(r if r.length>.01 else Vector((1,0,0))).normalized()*w/2; u=r.cross(d).normalized()*h/2
        A=[a+r+u,a-r+u,a-r-u,a+r-u];B=[p+(b-a) for p in A]
        for i in range(4): j=(i+1)%4; s.face([A[i],A[j],B[j],B[i]],col)
        s.face(A[::-1],col); s.face(B,col)
    def lathe(s,cx,cz,prof,n=10,col='#ffffff',cap=True,lean=(0,0)):
        cols=col if isinstance(col,list) else [col]*len(prof)
        R=[]
        for r,y in prof:
            t=y/max(p[1] for p in prof) if prof[-1][1] else 0
            R.append([(cx+lean[0]*t*t+r*math.cos(2*math.pi*k/n),y,cz+lean[1]*t*t+r*math.sin(2*math.pi*k/n)) for k in range(n)])
        for i in range(len(R)-1):
            for k in range(n): j=(k+1)%n; s.face([R[i][k],R[i+1][k],R[i+1][j],R[i][j]],cols[i])
        if cap: s.face(R[-1][::-1],cols[-1])
    def cone(s,x,y,z,r0,r1,h,col,n=8):
        A=[(x+r0*math.cos(2*math.pi*k/n),y,z+r0*math.sin(2*math.pi*k/n)) for k in range(n)];B=[(x+r1*math.cos(2*math.pi*k/n),y+h,z+r1*math.sin(2*math.pi*k/n)) for k in range(n)]
        for k in range(n): j=(k+1)%n; s.face([A[k],B[k],B[j],A[j]],col)
        s.face(B[::-1],col)
    def obj(s,name,material,smooth=False,merge=False):
        me=bpy.data.meshes.new(name); me.from_pydata([(x,-z,y) for x,y,z in s.v],[],s.f)
        me.uv_layers.new(name='UVMap'); me.color_attributes.new('Col','FLOAT_COLOR','CORNER'); uv=me.uv_layers['UVMap']; ca=me.color_attributes['Col']; L=0; N=[]
        for f,c,u,n in zip(s.f,s.c,s.uv,s.n):
            for k in range(len(f)):
                uv.data[L].uv=u[k]; ca.data[L].color=(*c[:3],1); N.append(n[k]); L+=1
        me.materials.append(mat(material)); o=bpy.data.objects.new(name,me); sc.collection.objects.link(o)
        if any(n is not None for n in N):
            me.normals_split_custom_set([(n[0],-n[2],n[1]) if n is not None else (0,0,1) for n in N])
        elif smooth:
            for p in me.polygons: p.use_smooth=True
        if merge:
            bpy.context.view_layer.objects.active=o; m=o.modifiers.new('w','WELD'); m.merge_threshold=.001
        return o
def apply_mods(o):
    dg=bpy.context.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(o.evaluated_get(dg),preserve_all_data_layers=True,depsgraph=dg); o.modifiers.clear(); o.data=me
def rot(p): return (-p[0],p[1],-p[2])

# ───────────────────────── 1  TOWER ─────────────────────────
X,Z,B,H=21,19,7,150; YR=19; A1y,A2y=112,45
gt,gp,gg,ch,dt,vc=MB(),MB(),MB(),MB(),MB(),MB()
def inset(tri,d):
    P=[Vector(p) for p in tri];out=[]
    for i in range(3):
        a,b,c=P[i-1],P[i],P[(i+1)%3];u=(a-b).normalized();w=(c-b).normalized();h=math.acos(max(-1,min(1,u.dot(w))))/2
        out.append(b+(u+w).normalized()*d/math.sin(h))
    return out
def frame(tri,d,t):
    P=[Vector(p) for p in tri];n=(P[1]-P[0]).cross(P[2]-P[0]).normalized();I=inset(tri,d);O=[p+n*t for p in P];J=[p+n*t for p in I]
    for i in range(3):
        j=(i+1)%3
        ch.face([O[i],O[j],J[j],J[i]]); ch.face([P[i],P[j],O[j],O[i]]); ch.face([J[i],J[j],I[j],I[i]])
    gp.wall([tuple(p) for p in I],o=(0,0,0))
    # star lights
    x0,x1=min(p.x for p in I),max(p.x for p in I); ys=[p.y for p in I]; y=min(ys)+1.5; row=0
    while y<max(ys):
        x=x0+(2.2 if row%2 else 0)
        while x<x1:
            # point on plane at (x,y)
            z=P[0].z-(n.x*(x-P[0].x)+n.y*(y-P[0].y))/n.z; q=Vector((x,y,z))
            ok=all(((I[(i+1)%3]-I[i]).cross(q-I[i])).dot(n)>0 and ((I[(i+1)%3]-I[i]).normalized().cross(q-I[i])).length>1.0 for i in range(3))
            if ok:
                r=(I[1]-I[0]).normalized(); u=n.cross(r); dt.face([q+n*.15+(r*math.cos(a)+u*math.sin(a))*.27 for a in [k*math.pi/3 for k in range(6)]])
            x+=4.4
        y+=4.6; row+=1
for f in (lambda p:p,rot):
    TL,TR,A1,A2,L,R=f((-X,H,Z)),f((X,H,Z)),f((0,A1y,Z+B)),f((0,A2y,Z+B)),f((-X,0,Z)),f((X,YR,Z))
    gt.wall([L,A2,A1,TL],o=L); gt.wall([A2,R,TR,A1],o=f((0,0,Z+B)))
    frame([TL,A1,TR],2.6,.45); frame([L,R,A2],2.6,.45)
gg.wall([(-X,0,Z),(X,0,Z),(X,YR,Z)])                                             # pool-side base wall
gt.wall([(-X,0,Z),(-X,H,Z),(-X,H,-Z),(-X,YR,-Z)],o=(-X,0,-Z)); gt.wall([(X,0,Z),(X,0,-Z),(X,H,-Z),(X,H,Z)])
# roof + parapet + plant
vc.box(-X,H-.4,-Z,X,H,Z,'#dfe3e8')
for a,b in (((-X,-Z),(X,-Z)),((X,-Z),(X,Z)),((X,Z),(-X,Z)),((-X,Z),(-X,-Z))): vc.bar((a[0],H+.35,a[1]),(b[0],H+.35,b[1]),.7,'#eef1f5')
gt.obj('TWR_glass','glass_tower');gp.obj('TWR_panel','glass_panel');gg.obj('TWR_base','glass_green');dt.obj('TWR_dots','dots');vc.obj('TWR_roof','vc')
# canopy blades (entrance corner -X,-Z), folded chrome plates that shoot past the corner
C=Vector((-X,YR,-Z));T=Vector((-X-6,YR+2.2,-Z-6))
def slab(a,b,c,d,t):
    P=[Vector(p) for p in (a,b,c,d)];Q=[p-Vector((0,t,0)) for p in P]
    ch.face(P);ch.face(Q[::-1])
    for i in range(4): j=(i+1)%4; ch.face([P[i],Q[i],Q[j],P[j]])
slab(C,T,(-X-1.6,.1,Z-1),(-X,.1,Z-.6),.55); slab(C,(X-2,.4,-Z),(X-2,.2,-Z-1.4),T,.55)
ch.obj('TWR_chrome','chrome')
# logos
F=bpy.data.fonts.load('C:/Windows/Fonts/GOTHICB.TTF');FS=bpy.data.fonts.load('C:/Windows/Fonts/segoescb.ttf')
def text(name,body,font,size,origin,right,material,depth,space=1.0):
    cu=bpy.data.curves.new(name,'FONT');cu.body=body;cu.font=font;cu.size=size;cu.align_x='CENTER';cu.extrude=depth;cu.space_character=space;cu.resolution_u=3
    o=bpy.data.objects.new(name,cu);sc.collection.objects.link(o)
    r=Vector((right[0],-right[2],right[1]));u=Vector((0,0,1));n=r.cross(u);M=Matrix((r,u,n)).transposed().to_4x4();M.translation=Vector((origin[0],-origin[2],origin[1]))
    dg=bpy.context.evaluated_depsgraph_get();me=bpy.data.meshes.new_from_object(o.evaluated_get(dg));me.transform(M);bpy.data.objects.remove(o)
    me.materials.clear();me.materials.append(mat(material));q=bpy.data.objects.new(name,me);sc.collection.objects.link(q);return q
def mark(mb,o,r,s,t):
    o=Vector(o);r=Vector(r);n=r.cross(Vector((0,1,0)));u=Vector((0,1,0))
    for sg in (-1,1):
        pr=[(0,1),(0,.62),(sg*.27,0),(sg*.52,0),(sg*.1,1)]
        P=[o+r*a*s+u*b*s+n*t for a,b in pr];Q=[p-n*t*1.8 for p in P]
        if sg<0:P=P[::-1];Q=Q[::-1]
        P=P[::-1];Q=Q[::-1]
        mb.face(P);
        for i in range(5):j=(i+1)%5;mb.face([P[j],P[i],Q[i],Q[j]])
mo,mk=MB(),MB()
for nm,x,r in (('E',X,(0,0,-1)),('W',-X,(0,0,1))):
    sx=1 if x>0 else -1
    text('LOGO_'+nm,'ME DO RE',F,5.0,(x+sx*.3,130,0),r,'logo_white',.16,1.06); mark(mo,(x+sx*.05,135.4,0),r,5.6,.5)
text('LOGO_ent','ME DO RE',F,1.5,(-X-.45,8.6,-12.2),(0,0,1),'logo_black',.08,1.06);text('LOGO_ent2','Business',FS,.95,(-X-.45,7.2,-12.2),(0,0,1),'logo_black',.06)
mark(mo,(-X-.35,10.4,-12.2),(0,0,1),2.0,.2);mo.obj('LOGO_mark','logo_orange')

# ───────────────────────── 2  ENTRANCE + LOBBY ─────────────────────────
lg,fr=MB(),MB(); dk='#2b2f30'
lg.face([(-X,0,-Z),(-X,0,Z),(-X,YR,-Z)]); lg.face([(X,0,-Z),(-X,0,-Z),(-X,YR,-Z)]); lg.obj('ENT_glass','lobby_glass')
yl=lambda z:YR*(Z-z)/(2*Z); yb=lambda x:YR*(X-x)/(2*X)
k=0
for i in range(19):
    z=-Z+i*2.05; h=yl(z)
    if h>.3: fr.box(-X-.08,0,z-.05,-X+.08,h,z+.05,dk)
    x=-X+i*2.05; h=yb(x)
    if h>.3: fr.box(x-.05,0,-Z-.08,x+.05,h,-Z+.08,dk)
for j in range(1,8):
    y=j*2.4; ze=Z-2*Z*y/YR; xe=X-2*X*y/YR
    if ze>-Z: fr.box(-X-.07,y-.045,-Z,-X+.07,y+.045,ze,dk); fr.box(-X,y-.045,-Z-.07,xe,y+.045,-Z+.07,dk)
    for i in range(19):
        z=-Z+i*2.05
        if yl(z)>y+.3: fr.box(-X-.2,y-.13,z-.13,-X-.05,y+.13,z+.13,'#3b4042',skip='r')
        x=-X+i*2.05
        if yb(x)>y+.3: fr.box(x-.13,y-.13,-Z-.2,x+.13,y+.13,-Z-.05,'#3b4042',skip='f')
for z0 in (-6.6,-2.6):                                                              # double doors
    for a,b in ((z0,z0+.18),(z0+1.5,z0+1.66),(z0+3,z0+3.18)): fr.box(-X-.5,0,a,-X+.1,3.7,b,'#26292a')
    fr.box(-X-.5,3.5,z0,-X+.1,3.8,z0+3.18,'#26292a')
fr.obj('ENT_frame','vc_gloss')
lb=MB(); cr='#f1e7d6'
lb.face([(-X,.12,-Z),(-X,.12,Z),(-9,.12,Z),(-9,.12,-Z)],'#e9e0d0'); lb.face([(-9,.12,-Z),(-9,.12,-7),(X,.12,-7),(X,.12,-Z)],'#e9e0d0')
lb.wall([(-9,0,Z),(-9,0,-7),(-9,20,-7),(-9,20,Z)],cr); lb.wall([(-9,0,-7),(X,0,-7),(X,20,-7),(-9,20,-7)],cr)
for i in range(24):                                                                 # tall marble / gold blades
    c='#c08a45' if i%4==1 else '#fbf4e8'; w=.5 if i%4==1 else .85
    lb.cone(-9.6,.1,-6.2+i*1.05,w,.12 if i%4==1 else .5,8+8*max(0,1-i/20),c,6); lb.cone(-8+i*1.2,.1,-7.7,w,.12 if i%4==1 else .5,16-i*.5,c,6)
lb.box(-13.5,.1,-15,-12.3,1.25,-9,'#4b372b','#cdbda4'); lb.box(-13.7,1.2,-15.2,-12.1,1.32,-8.8,'#f3ead9')
for z in (4,7.5): lb.box(-15.5,.1,z,-13.8,.75,z+2.6,'#6a4634'); lb.box(-14.1,.7,z,-13.8,1.3,z+2.6,'#6a4634')
for i in range(9): lb.lathe(-15.5+math.sin(i*2.4)*1.4,-13+math.cos(i*2.4)*1.4,[(.02,8+i*.45),(.22,8.2+i*.45),(.22,8.6+i*.45),(.02,8.8+i*.45)],6,'#ffd48a')
for x_ in (-19.6,-16.4,-13.2,-10): lb.box(x_,.1,-18.1,x_+1.7,19*(21-x_-1.7)/42-.4,-17.7,'#fbf4e8')
lb.obj('ENT_lobby','vc_lobby')
# threshold, fountain tiers, planter
fo=MB(); st='#8a8986'
fo.box(-27.5,0,-9,-X,.14,1.2,'#ecebe7')
fo.box(-27.4,0,2.0,-21.2,.32,18.6,'#f0efec'); fo.box(-26.9,.3,2.5,-21.4,.4,18.1,'#26303a')
fo.box(-25.0,.3,3.2,-21.6,.95,14.4,st); fo.box(-23.8,.9,3.6,-21.7,1.55,12.4,st)
fo.box(-25.6,.3,13.0,-22.2,1.25,17.0,st,'#4a3d2c')
fo.box(-27.4,0,-17.5,-23,.32,-11,'#f0efec'); fo.box(-26.4,.3,-16.6,-24,.8,-12,st)
fo.obj('ENT_fountain','vc')
fw=MB()
for a in ((-26.8,.5,2.6,-21.5,18.0),(-24.8,1.0,3.4,-21.7,14.2),(-23.6,1.6,3.8,-21.8,12.2),(-27.1,.42,-17.2,-23.3,-11.3)):
    x0,y,z0,x1,z1=a; fw.face([(x0,y,z0),(x0,y,z1),(x1,y,z1),(x1,y,z0)],uv=[(x0,z0),(x0,z1),(x1,z1),(x1,z0)])
fw.obj('ENT_water','water_fountain')

# ───────────────────────── 3  POOL TERRACE ─────────────────────────
D=5.0; px0,px1,pz0,pz1=-7,36,19.15,44; p=MB(); wh='#f1efe9'; dc='#e6dcc4'
p.box(px0,0,pz0,px1,D-.9,pz1,wh,skip='td'); p.box(px0,D-.9,pz0,px1,D-.02,29,wh,dc,skip='d'); p.box(px0-.3,D-1.1,pz1-.1,px1+.3,D-.75,pz1+2.6,'#dfe2e2')
for i in range(int((px1-px0)/1.2)): p.box(px0+i*1.2,D,19.6,px0+i*1.2+.02,D+.004,29,'#cfc4ab',skip='d')
p.box(X,D-1,19.15,px1,D+3.2,19.6,wh); p.box(px1-.5,D-1,19.15,px1,D+3.2,44.4,wh)          # back + side walls
p.box(px1-.75,D-1,28,px1-.5,D+2.7,44.2,'#222a36')
for i in range(17): p.box(px1-.86,D+i*.155,28,px1-.72,D+i*.155+.09,44.2,'#2d3746')
p.box(px0,D-1,19.6,px0+.5,D+1.2,44.4,wh); p.box(px0,D-1,30.5,px0+2.1,D+3.1,42.5,'#ece8dd'); p.box(px0+2.0,D+3.02,30.7,px0+2.5,D+3.14,42.3,'#39424c')
p.box(px0,D-.9,29,px0+.5,D-.02,44,wh); p.box(px0,D-.35,pz1,px1,D-.12,pz1+.7,'#263748')     # infinity lip
p.box(px0,0,29,px0+.3,D-.9,44,wh)
def planter(x0,z0,x1,z1,h=.95): p.box(x0,D-.6,z0,x1,D+h,z1,'#d8d4ca','#3e3322')
for a in ((-1.2,27.6,3,31.4),(10.2,27.9,14.4,31.7),(22.6,27.9,26.8,31.7)): planter(*a)
planter(px0+.5,24.2,px0+4.4,30.2); planter(8.6,19.7,20.6,20.7,.6); planter(28,19.7,35,20.7,.6)
p.box(5.0,D,19.9,7.8,D+3.1,20.35,'#f7f6f2')                                                # shower wall
for a,b in ((-2.0,-1.4),(2.2,2.8)): p.box(a,D,19.1,b,D+4.3,19.55,'#5b5552')
p.box(-2.0,D+3.8,19.1,2.8,D+4.35,19.55,'#5b5552')
def lounger(x,z,y=D,wet=False,flip=0):
    if flip: b=lambda x0,y0,z0,x1,y1,z1,c:p.box(min(-z0,-z1)+x,y+y0,x0+z,max(-z0,-z1)+x,y+y1,x1+z,c)
    else: b=lambda x0,y0,z0,x1,y1,z1,c:p.box(x+x0,y+y0,z+z0,x+x1,y+y1,z+z1,c)
    if not wet:
        for a in (-.38,.32):
            for c in (-.9,.9): b(a,0,c,a+.06,.3,c+.06,'#b9b9b6')
    b(-.42,.28,-.35,.42,.44,1.05,'#f4f3ee')
    for i in range(5): b(-.42,.32+i*.11,-.45-i*.13,.42,.46+i*.11,-.3-i*.13,'#f4f3ee')
    b(-.25,.74,-.92,.25,.9,-.68,'#ffffff')
for i in range(5): lounger(10+i*2.35,22.6)
for x in (30.3,32.9): lounger(x,22.6)
for i in range(3): lounger(33.6,33+i*3.4,D-.45,True,1)
for x in (4.6,7.2): lounger(x,30.4,D-.45,True)
for x in (13.5,18.2): p.lathe(x,22.8,[(.06,D),(.06,D+.42),(.42,D+.42),(.42,D+.47)],10,'#b67a3c')
for i in range(2):
    for s in (0,1): p.bar((28+i*.8,D-.3,30.1),(28+i*.8,D+.95,29.2),.06,'#dfe5ea'); p.bar((28+i*.8,D+.95,29.2),(28+i*.8,D-.02,28.6),.06,'#dfe5ea')
p.obj('POOL_solid','vc')
g=MB()
for i in range(10):
    a=px0+1.4+i*4.2; g.wall([(a,.5,pz1+.04),(a+3.6,.5,pz1+.04),(a+3.6,3.5,pz1+.04),(a,3.5,pz1+.04)])
for i in range(5):
    a=pz0+1+i*4.8; g.wall([(px1+.04,.5,a+4),(px1+.04,.5,a),(px1+.04,3.5,a),(px1+.04,3.5,a+4)]); g.wall([(px0-.04,.5,a),(px0-.04,.5,a+4),(px0-.04,3.5,a+4),(px0-.04,3.5,a)])
g.obj('POOL_glass','glass_green')
w=MB(); w.face([(px0+.5,D-.15,29),(px0+.5,D-.15,pz1+.05),(px1-.75,D-.15,pz1+.05),(px1-.75,D-.15,29)],uv=[(px0,29),(px0,44),(px1,44),(px1,29)])
w.face([(px0-.2,D-.72,pz1+.7),(px0-.2,D-.72,pz1+2.5),(px1+.2,D-.72,pz1+2.5),(px1+.2,D-.72,pz1+.7)],uv=[(px0,60),(px0,62),(px1,62),(px1,60)]); w.obj('POOL_water','water_pool')
f=MB()
def sheet(a,b,out,h,ln):
    a=Vector(a);b=Vector(b);o=Vector(out)
    pr=[(0,0),(.35,-.03),(.6,-.18),(.75,-.5),(.82,-1)]; pr=[(q[0],q[1]*h) for q in pr]; v=0
    for i in range(4):
        P,Q=pr[i],pr[i+1]; l=math.hypot(Q[0]-P[0],Q[1]-P[1]); f.face([a+o*P[0]+Vector((0,P[1],0)),a+o*Q[0]+Vector((0,Q[1],0)),b+o*Q[0]+Vector((0,Q[1],0)),b+o*P[0]+Vector((0,P[1],0))],uv=[(0,v),(0,v+l),(ln,v+l),(ln,v)]); v+=l
sheet((px0+2.0,D+3.15,30.8),(px0+2.0,D+3.15,42.2),(1.3,0,0),3.25,11.4); sheet((px0+.1,D-.1,pz1+.45),(px1-.1,D-.1,pz1+.45),(0,0,.6),.65,42); f.obj('POOL_fall','fall',True)

# ───────────────────────── KIT: vegetation ─────────────────────────
KIT=[]
def clusters(mb,centres,rad,n,size,cols,flat=.8,cy=None):
    for (cx,cyy,cz) in centres:
        for i in range(n):
            t=random.random()*2*math.pi; v=random.uniform(-.55,1); s=math.sqrt(max(0,1-v*v)); d=Vector((s*math.cos(t),v*flat,s*math.sin(t))); r=rad*random.uniform(.72,1.02)
            c=Vector((cx,cyy,cz))+d*r; nn=(d+Vector((random.uniform(-.5,.5),random.uniform(-.2,.6),random.uniform(-.5,.5)))).normalized()
            a=nn.cross(Vector((random.random()-.5,random.random(),random.random()-.5))).normalized(); b=nn.cross(a); z=size*random.uniform(.75,1.25)
            nd=(d+Vector((0,.35,0))).normalized(); col=lin(random.choice(cols)); k=.5+.5*max(0,(v+.55)/1.55); col=tuple(q*k for q in col)
            mb.face([c-a*z-b*z,c+a*z-b*z,c+a*z+b*z,c-a*z+b*z],col,[(0,0),(1,0),(1,1),(0,1)],[tuple(nd)]*4)
G=['#6f8f34','#5f8030','#7d9a3c','#567529','#688a36']
def tree(name,h,cr,centres,n,size,cols=G):
    m=MB(); t=MB(); t.lathe(0,0,[(.32,0),(.22,h*.35),(.14,h*.62)],5,'#6b5a45',False)
    for c in centres: t.bar((0,h*.3,0),(c[0]*.8,c[1],c[2]*.8),.16,'#6b5a45')
    clusters(m,centres,cr,n,size,cols); KIT.append((t.obj('KIT_'+name+'_wood','vc'),m.obj('KIT_'+name+'_leaf','leaf')))
tree('treeA',9,2.5,[(0,7.2,0),(1.9,5.6,.8),(-1.7,5.8,1),(-.3,5.4,-1.9)],26,1.05)
tree('treeB',7,2.2,[(.9,5.2,0),(-1.1,4.9,.5),(0,5.9,-.7)],26,1.0,['#7c9440','#6a8a33','#869c48','#5c7a2c'])
m=MB(); clusters(m,[(0,.55,0),(.6,.45,.3),(-.55,.5,-.2)],.55,16,.34,['#8fae35','#a8bd3c','#6f9630','#c3c53f']); m.obj('KIT_shrub_leaf','leaf')
m=MB(); # far tree: noisy blob
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,radius=1); ico=bpy.context.object
for q in ico.data.polygons:
    pts=[]
    for i in q.vertices:
        c=ico.data.vertices[i].co; rr=1+.28*math.sin(c.x*5.1+1)*math.cos(c.y*4.3)+.16*math.sin(c.z*9+c.x*7); pts.append((c.x*3.6*rr,5+c.z*3.0*rr,-c.y*3.6*rr))
    k=.55+.45*max(0,min(1,(sum(a[1] for a in pts)/3-2.5)/5)); col=tuple(q_*k*random.uniform(.8,1.15) for q_ in lin(random.choice(G)))
    m.face(pts,col,n=[tuple(Vector((a[0],a[1]-4,a[2])).normalized()) for a in pts])
bpy.data.objects.remove(ico); m.obj('KIT_treeFar','vc')
def frond(mb,o,ang,elev,length,droop,w,seg=6,col='#7d9440'):
    o=Vector(o); d=Vector((math.cos(ang),0,math.sin(ang))); side=Vector((-d.z,0,d.x)); p0=o; e=elev; pts=[o]
    for i in range(seg): p0=p0+(d*math.cos(e)+Vector((0,math.sin(e),0)))*length/seg; e-=droop/seg*(1+i*.25); pts.append(p0)
    c0=lin(col)
    for i in range(seg):
        a,b=pts[i],pts[i+1]; t0,t1=i/seg,(i+1)/seg; up=side.cross((b-a).normalized()); up=up if up.y>0 else -up
        for sg in (-1,1):
            wa=w*(side*sg-Vector((0,.55,0))).normalized(); f_=.65+.35*t1; cc=tuple(q*f_ for q in c0); nn=(up+side*sg*.35).normalized()
            q=[a,b,b+wa,a+wa]; uv=[(.5,t0),(.5,t1),(.5+sg*.5,t1),(.5+sg*.5,t0)]
            mb.face(q,cc,uv,[tuple(nn)]*4)
def palm(name,h,nf,ln,w,trunk,lean=(0,0),stems=None,col=('#7d9440','#6b8638','#8c9c48'),low=True):
    t,l=MB(),MB()
    for sx,sz,sh,lx,lz in (stems or [(0,0,h,*lean)]):
        if trunk=='bottle': prof=[(.34,0),(.5,.35),(.42,.9),(.2,1.35),(.16,sh)]; cs=['#b9b2a4']*3+['#8fa05a']*2
        elif trunk=='areca': prof=[(.13,0)]+[(.09,sh*(i+1)/7) for i in range(7)]; cs=['#cbb98a','#a38a58']*4
        else: prof=[(.42,0),(.3,.6)]+[(.27+.05*(i%2),sh*(i+1)/9) for i in range(9)]; cs=['#8b7355','#6e5a42']*6
        t.lathe(sx,sz,prof,8,cs[:len(prof)],True,(lx,lz))
        o=(sx+lx,sh-.05,sz+lz)
        for i in range(nf):
            r=i/nf; frond(l,o,i*2.399+random.uniform(-.2,.2),1.25-1.45*r+random.uniform(-.1,.1),ln*random.uniform(.85,1.1),1.0+.8*r,w,6,random.choice(col))
        if trunk=='date': t.lathe(sx+lx,sz+lz,[(.3,sh-1.1),(.62,sh-.5),(.35,sh)],8,'#8a6a3a')
    t.obj('KIT_'+name+'_wood','vc'); l.obj('KIT_'+name+'_leaf','frond')
palm('palm',7.5,24,3.6,.85,'date'); palm('palmTall',10.5,20,3.4,.8,'date',(.6,.3)); palm('bottle',1.9,11,1.9,.5,'bottle',col=('#7fa03a','#8fae3f'))
palm('areca',5,11,2.7,.62,'areca',stems=[(0,0,4.6,.4,.2),(.5,.4,3.4,1.2,.5),(-.4,.3,3.9,-.9,.6),(.1,-.5,3.0,.2,-1.2),(-.3,-.3,5.4,-.4,-.3)],col=('#9db13e','#87a23a','#aebc4c'))

# ───────────────────────── KIT: cars, people, lamp ─────────────────────────
def lerpP(P,x):
    for (a,u),(b,v) in zip(P,P[1:]):
        if x<=b: t=max(0,(x-a)/(b-a)); return u+(v-u)*t
    return P[-1][1]
def car(name,L,W,deck,roof,ws,rw,cp,ride,wb,rw_=.335):
    # deck/roof = height profiles along the body, ws/rw = windscreen and rear-window ranges, cp = solid C-pillar range
    m=MB(); hw=W/2; X_=sorted(set([-L/2,-L/2+.03,-L/2+.10,-L/2+.22,L/2-.24,L/2-.11,L/2-.03,L/2]+[-L/2+.40+i*(L-.85)/24 for i in range(25)]+list(ws)+list(rw)+list(cp)))
    wid=[(-L/2,.80),(-L/2+.10,.90),(-L/2+.4,.965),(-L*.25,1),(L*.2,1),(L/2-.55,.965),(L/2-.16,.88),(L/2,.74)]; R=[]
    for x in X_:
        d=lerpP(deck,x); r=lerpP(roof,x) if roof[0][0]<=x<=roof[-1][0] else 0; c=max(0,r-d); q=min(1,c/.30); w=hw*lerpP(wid,x); lo=ride+(.16 if abs(x)>L/2-.12 else .04 if abs(x)>L/2-.3 else 0); top=max(d,r); ez=w*(.86-.13*q); H=[(lo,w*.90),(lo+.16,w*.985),(d*.62,w),(d-.10,w*.975),(d-.015,w*.90),(top-(.055 if c>.02 else .012),ez if c>.02 else w*.80),(top-.012+(.0 if c>.02 else .012),ez*.80 if c>.02 else w*.55),(top+.012,0)]
        R.append((x,c,[(x,y,-z) for y,z in H]+[(x,y,z) for y,z in H[-2::-1]]))
    n=len(R[0][2])
    for (x0,c0,a),(x1,c1,b) in zip(R,R[1:]):
        xm=(x0+x1)/2
        for k in range(n-1):
            s_=min(k,n-2-k); col='#ffffff'
            if s_==0: col='#1b1d1f'
            if s_==4 and max(c0,c1)>.10 and not cp[0]<=xm<=cp[1]: col='#0b0e11'
            if s_ in(5,6) and (ws[0]<=xm<=ws[1] or rw[0]<=xm<=rw[1]): col='#0c1013'
            m.face([a[k],a[k+1],b[k+1],b[k]],col)
    m.face(R[0][2][::-1],'#d8d8d8'); m.face(R[-1][2],'#22262a')
    b=m.obj('t1','vc_gloss',True,True); d=MB(); cyl=lambda x,y,r,s,z0,z1,col,cap,nn=18:[d.face([(x+r*math.cos(a0),y+r*math.sin(a0),s*z0),(x+r*math.cos(a1),y+r*math.sin(a1),s*z0),(x+r*math.cos(a1),y+r*math.sin(a1),s*z1),(x+r*math.cos(a0),y+r*math.sin(a0),s*z1)],col) for a0,a1 in [(2*math.pi*q/nn,2*math.pi*(q+1)/nn) for q in range(nn)]]+([d.face([(x+r*math.cos(2*math.pi*q/nn),y+r*math.sin(2*math.pi*q/nn),s*z1) for q in range(nn)][::1 if s>0 else -1],cap)] if cap else [])
    for x in wb:
        for s in (-1,1):
            P=[(x+(rw_+.075)*math.cos(a),max(ride+.0,rw_+(rw_+.075)*math.sin(a)),s*(hw*1.004)) for a in [2*math.pi*q/20 for q in range(20)]]; d.face(P if s>0 else P[::-1],'#0a0b0c')
            cyl(x,rw_,rw_,s,hw*.80,hw*1.012,'#101112','#131415'); cyl(x,rw_,rw_*.70,s,hw*1.0,hw*1.018,'#8d9296','#3a3d40')
            for q in range(5):
                a=2*math.pi*q/5+.3; u=Vector((math.cos(a),math.sin(a),0)); v=Vector((-u.y,u.x,0))*.035; c=Vector((x,rw_,s*hw*1.026)); d.face([tuple(c+v),tuple(c-v),tuple(c-v*1.3+u*rw_*.68),tuple(c+v*1.3+u*rw_*.68)][::s],'#b4b9bd')
    hf,hb=lerpP(deck,L/2-.2),lerpP(deck,-L/2+.12)
    for s in (-1,1):
        d.box(L/2-.40,hf-.17,s*hw*.68-.20,L/2-.075,hf-.07,s*hw*.68+.13,'#cfd6da'); d.box(-L/2+.0,hb-.22,s*hw*.66-.24,-L/2+.22,hb-.09,s*hw*.66+.21,'#8e1512')
        d.box(ws[1]-.42,lerpP(deck,ws[1])+.0,s*(hw+.02)-.0,ws[1]-.22,lerpP(deck,ws[1])+.13,s*(hw+.19),'#ffffff')
    d.box(L/2-.05,ride+.17,-hw*.50,L/2+.012,hf-.12,hw*.50,'#0d0f10'); d.box(-L/2-.012,hb-.36,-.27,-L/2+.02,hb-.24,.27,'#d9d9d2'); d.box(-L/2+.0,ride+.02,-hw*.62,-L/2+.2,ride+.17,hw*.62,'#141617')
    e=d.obj('t3','vc_gloss'); join(name,[b,e])
def join(name,obs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active=obs[0]; bpy.ops.object.join(); obs[0].name=name; obs[0].data.name=name; return obs[0]
car('KIT_carSedan',4.78,1.86,[(-2.39,.70),(-2.33,.90),(-2.2,1.02),(-1.7,1.06),(0,.99),(1.05,.97),(1.7,.89),(2.12,.79),(2.32,.68),(2.39,.56)],[(-1.92,1.04),(-1.15,1.36),(-.35,1.455),(.20,1.435),(1.12,.97)],(.24,1.10),(-1.88,-1.12),(-1.62,-1.10),.20,(-1.42,1.42))
car('KIT_carSuv',4.86,1.97,[(-2.43,.78),(-2.38,1.02),(-2.2,1.12),(-1.7,1.13),(0,1.08),(1.05,1.07),(1.75,1.02),(2.18,.94),(2.36,.80),(2.43,.62)],[(-2.36,1.08),(-2.02,1.62),(-1.2,1.76),(.05,1.76),(.30,1.72),(1.18,1.07)],(.34,1.16),(-2.34,-2.04),(-1.95,-1.72),.27,(-1.43,1.46),.375)
b=MB(); b.box(-6,.4,-1.25,6,3.2,1.25,'#ffffff','#f2f2f2'); b.box(-5.7,1.5,-1.28,6.03,2.7,1.28,'#12181e')
for x in (-3.8,3.6): b.box(x-.5,0,-1.27,x+.5,1,1.27,'#0c0d0e')
b.obj('KIT_bus','vc_gloss')
def person(name,top,bot,skin,hair,dress=False,h=1.0):
    m=MB()
    if dress: m.lathe(0,0,[(.09,0),(.09,.55)],6,skin); m.lathe(0,0,[(.2,.5),(.17,.95),(.13,1.08),(.18,1.36),(.07,1.48)],8,[bot,bot,top,top,top])
    else:
        for s in (-1,1): m.lathe(s*.09,.04*s,[(.07,0),(.065,.45),(.09,.88)],6,bot)
        m.lathe(0,0,[(.17,.84),(.16,1.05),(.21,1.34),(.08,1.48)],8,top)
    for s in (-1,1): m.bar((s*.21,1.38,0),(s*.27,.86,.06),.085,top)
    m.lathe(0,0,[(.05,1.46),(.1,1.56),(.105,1.66),(.07,1.75),(.01,1.78)],8,[skin,skin,hair,hair,hair]); m.obj(name,'vc',True)
person('KIT_manA','#5f6f8a','#39414f','#c79a78','#3a2c22'); person('KIT_manB','#8d8578','#5a5148','#b98a66','#1a1512'); person('KIT_womanA','#eef0f2','#3c4048','#d9b090','#5a3a22',True); person('KIT_womanB','#b3302c','#b3302c','#c99b78','#231915',True); person('KIT_manC','#f3f3f0','#f3f3f0','#a97c58','#b8322c')
m=MB(); m.lathe(0,0,[(.12,0),(.07,1),(.05,8.2)],6,'#767c80'); m.box(-1.3,8.15,-.12,1.3,8.25,.12,'#767c80'); m.box(-1.5,8.08,-.18,-.8,8.16,.18,'#fff3d2');m.box(.8,8.08,-.18,1.5,8.16,.18,'#fff3d2'); m.obj('KIT_lamp','vc')

# ───────────────────────── KIT: villas and city buildings ─────────────────────────
def hip(m,x0,z0,x1,z1,y,h,col,o=.35):
    x0-=o;z0-=o;x1+=o;z1+=o; w=min(x1-x0,z1-z0)/2; cx,cz=(x0+x1)/2,(z0+z1)/2
    a,b=((x0+w,y+h,cz),(x1-w,y+h,cz)) if x1-x0>z1-z0 else ((cx,y+h,z0+w),(cx,y+h,z1-w)); P=[(x0,y,z0),(x1,y,z0),(x1,y,z1),(x0,y,z1)]
    if x1-x0>z1-z0: Fs=[[P[3],P[2],b,a],[P[1],P[0],a,b],[P[2],P[1],b],[P[0],P[3],a]]
    else: Fs=[[P[2],P[1],a,b],[P[0],P[3],b,a],[P[1],P[0],a],[P[3],P[2],b]]
    for q in Fs: m.face(q,col)
def villa(name,wall,roof,flat):
    m=MB(); 
    def win(x0,y0,x1,y1,z,s): m.face([(x0,y0,z),(x1,y0,z),(x1,y1,z),(x0,y1,z)][::s],'#2e3c48')
    for bx in ((-5,-4,3,4,6.4),(2,-2.5,6.5,5,3.6),(-6.5,0,-4,5.5,3.4)):
        x0,z0,x1,z1,h=bx; m.box(x0,0,z0,x1,h,z1,wall,'#d8cfbd' if flat else wall,skip='d')
        if flat: m.box(x0+.4,h-.2,z0+.4,x1-.4,h+.02,z1-.4,'#b9ae9c',skip='dfblr'); 
        else: hip(m,x0,z0,x1,z1,h,1.7,roof)
    for x in (-4,-1.2,1): win(x,3.8,x+1.4,5.5,4.03,1); win(x,.7,x+1.4,2.6,4.03,1); win(x,3.8,x+1.4,5.5,-4.03,-1)
    win(2.8,.6,5.6,2.6,5.03,1)
    if flat: m.box(-3,6.3,-2,0,7.6,1,wall,'#cfc5b4')
    m.obj(name,'vc')
villa('KIT_villaA','#cdbda4','#94705c',False); villa('KIT_villaB','#e6ddcd','#a58974',True)
def rooftop(m,w,d,y,green=None,n=8):
    m.box(-w/2,y,-d/2,w/2,y+.25,d/2,'#c9ced1'); 
    for a in ((-w/2,-d/2,w/2,-d/2+.35),(-w/2,d/2-.35,w/2,d/2),(-w/2,-d/2,-w/2+.35,d/2),(w/2-.35,-d/2,w/2,d/2)): m.box(a[0],y,a[1],a[2],y+1.3,a[3],'#d9dcdd')
    if green: m.box(-w*.42,y+.2,-d*.38,w*.1,y+.45,d*.38,green); m.box(w*.2,y+.2,-d*.3,w*.4,y+.45,d*.2,green)
    m.box(-w*.1,y,-d*.18,w*.16,y+3.2,d*.16,'#bfc4c6')
    for i in range(n): x=random.uniform(-w*.4,w*.32);z=random.uniform(-d*.4,d*.3); m.box(x,y+.2,z,x+random.uniform(1.2,2.8),y+random.uniform(1,1.9),z+random.uniform(1.2,2.8),random.choice(['#a9afb2','#dfe2e3','#8f979b']))
def midrise(name,w,d,fl,body,fmat,acc,green=None,bays=5,fins=True):
    c,m=MB(),MB(); fh=3.6; h=fl*fh+5
    c.box(-w/2,5,-d/2,w/2,h,d/2,body,skip='td'); m.box(-w/2+1.5,0,-d/2+1.5,w/2-1.5,5,d/2-1.5,'#3b4449'); m.box(-w/2-1.2,4.6,-d/2-1.2,w/2+1.2,5.3,d/2+1.2,'#e3e5e4')
    for sx in (-1,1):
        for sz in (-1,1): m.box(sx*(w/2-.4)-.8,0,sz*(d/2-.4)-.8,sx*(w/2-.4)+.8,h+1.2,sz*(d/2-.4)+.8,acc)
    for side in range(4):
        L=w if side<2 else d; off=(d if side<2 else w)/2; bw=L/bays
        def bx(u0,y0,o0,u1,y1,o1,col):
            if side==0: m.box(u0,y0,off+o0,u1,y1,off+o1,col)
            elif side==1: m.box(u0,y0,-off-o1,u1,y1,-off-o0,col)
            elif side==2: m.box(off+o0,y0,u0,off+o1,y1,u1,col)
            else: m.box(-off-o1,y0,u0,-off-o0,y1,u1,col)
        for b_ in range(bays):
            u=-L/2+b_*bw
            if b_%2==1:
                for f_ in range(fl):
                    y=5+f_*fh; s=.25*bw if (f_+side)%3==0 else 0; bx(u+.3,y,0,u+bw-.3-s,y+.28,1.5,'#e8e9e7'); bx(u+.3,y+.28,1.38,u+bw-.3-s,y+1.25,1.5,'#9fb0b6' if f_%2 else '#dfe3e2')
            elif fins:
                for k in range(3): q=u+bw*(k+.5)/3; bx(q-.18,6,0,q+.18,h+(1.5 if k==1 else .4),.55,acc)
    rooftop(m,w,d,h,green); m.obj('BLD_'+name+'_solid','vc'); c.obj('BLD_'+name+'_wall',fmat)
midrise('midA',30,26,13,'#d9dcda','facade_balc','#e9eae7','#6c7844'); midrise('midB',40,28,11,'#cdd2d2','facade_balc','#e6e8e6'); midrise('midC',30,24,8,'#9c7a66','facade_brick','#94705e',None,5,False); midrise('midD',34,26,15,'#8d989c','facade_grid','#a9b3b6',None,7)
c,m=MB(),MB()   # twisted-core blue glass tower on the lake
c.box(-15,0,-13,9,128,13,'#56707f',skip='td'); c.box(-9,0,-17,17,118,9,'#647f8d',skip='td'); c.box(-12,128,-10,6,136,10,'#7c929c',skip='d')
for f_ in range(33): y=3.8*f_; m.box(-9.4,y,-17.5,17.5,y+.5,-16.8,'#dfeaf0'); m.box(16.8,y,-17.4,17.6,y+.5,9.2,'#dfeaf0') if y<118 else None
for f_ in range(35): y=3.7*f_; m.box(-15.5,y,-13.2,-14.8,y+.45,13.4,'#dfeaf0'); m.box(-15.3,y,12.8,9.2,y+.45,13.5,'#dfeaf0')
m.box(-16,128,-14,10,129,14,'#e6eef2'); m.box(-10,118,-18,18,119,10,'#e6eef2'); m.box(-28,0,-26,28,6,24,'#dfe3e4','#c9cfd2'); m.box(-13,136,-11,7,137,11,'#eaf1f4')
m.obj('BLD_blue_solid','vc'); c.obj('BLD_blue_wall','facade_blue')
c,m=MB(),MB()   # lakeside skyscraper: two offset lens-shaped shafts, each with a glazed slot in one end; mast in the taller slot
def lens(cx,s,a,w,cut,n=30):               # open outline from slot edge round the tip to the other slot edge; s=+1 slot at +z
    t0=math.acos(cut/a); P=[]
    for k in range(n+1):
        t=t0+(2*math.pi-2*t0)*k/n; P.append((cx+w*math.sin(t)*s,a*math.cos(t)*s))
    return P
def shaft(cx,s,a,w,cut,y1,wall,slot,top,slope=0):
    P=lens(cx,s,a,w,cut); Y=lambda x: y1-slope*max(0,(x-cx)/w)
    run=0
    for p,q in zip(P,P[1:]):
        l=math.hypot(q[0]-p[0],q[1]-p[1]); yp,yq=Y(p[0]),Y(q[0])
        c.face([(p[0],0,p[1]),(p[0],yp-7,p[1]),(q[0],yq-7,q[1]),(q[0],0,q[1])],wall,[(run,0),(run,yp-7),(run+l,yq-7),(run+l,0)]); run+=l
        m.face([(p[0],yp-7,p[1]),(p[0],yp,p[1]),(q[0],yq,q[1]),(q[0],yq-7,q[1])],'#c3ccd1')
    m.face([(p[0],Y(p[0]),p[1]) for p in P][::-1],top)
    e0,e1=P[0],P[-1]; z0=e0[1]; sg=1 if e0[0]>cx else -1; hw=abs(e0[0]-cx); zi=z0-s*17
    for x_,sx in ((cx+hw,1),(cx-hw,-1)):   # end fins and the two converging green slot walls
        m.box(x_-1.5,0,min(z0,z0+s*3),x_+1.5,y1-(slope*.5 if slope else 0),max(z0,z0+s*3),'#8d9aa3')
        A=(x_-sx*1.5,z0+s*2); B=(cx+sx*3,zi); l=math.hypot(A[0]-B[0],A[1]-B[1])
        c.face([(A[0],0,A[1]),(A[0],y1-1,A[1]),(B[0],y1-1,B[1]),(B[0],0,B[1])],slot,[(0,0),(0,y1-1),(l,y1-1),(l,0)])
    c.face([(cx-3,0,zi),(cx-3,y1-1,zi),(cx+3,y1-1,zi),(cx+3,0,zi)],slot,[(0,0),(0,y1-1),(6,y1-1),(6,0)])
shaft(-10,1,36,18,31,318,'#2f4a50','#2c9a80','#c9d3d8'); shaft(11,-1,33,21,28,236,'#2f9490','#2c9a80','#a9c0c9',16)
m.cone(-10,0,27,3.4,3.1,372,'#aab6be',14); m.cone(-10,372,27,2.1,1.8,49,'#b9c4cb',12)
m.obj('BLD_diamond_solid','vc'); c.obj('BLD_diamond_wall','facade_teal')
c,m=MB(),MB()   # star podium: folded white wings with raised tips and green glass below
CX,CZ=264,312; W=lambda p,y:(p[0]-CX,y,p[1]-CZ)
hub=[(CX+42*math.cos(k*math.pi/8),CZ+44*math.sin(k*math.pi/8)) for k in range(16)]
m.face([W(p,5) for p in hub][::-1],'#d9dcdc')
for p,q in zip(hub,hub[1:]+hub[:1]): m.face([W(p,0),W(p,5),W(q,5),W(q,0)],'#b9bfc0')
for i_,(tip,sl,sr,inn) in enumerate([((136,269),(194,307),(216,263),(238,288)),((210,214),(214,258),(250,250),(244,280)),((291,212),(262,247),(300,252),(282,276)),((336,262),(303,268),(318,302),(292,298)),((338,352),(318,312),(300,346),(294,324)),((296,402),(298,358),(262,366),(274,346)),((208,392),(254,368),(222,350),(246,342)),((152,346),(222,342),(200,316),(236,322))]):
    v=lambda p,k:tuple(a+(b-a)*k for a,b in zip(p,((sl[0]+sr[0])/2,(sl[1]+sr[1])/2)))
    T,L_,R_,I=W(tip,17),W(sl,10),W(sr,10),W(inn,7); ed=1.5; dn=lambda p:(p[0],p[1]-ed,p[2])
    rg=tuple((a+b)/2 for a,b in zip(L_,R_)); rg=(rg[0],12.6,rg[2])       # raised ridge along the wing
    for tri,col in (((T,L_,rg),'#eef0f0'),((rg,L_,I),'#e6e9ea'),((T,rg,R_),'#e2e6e8'),((rg,I,R_),'#eceeee')):
        n=(Vector(tri[1])-Vector(tri[0])).cross(Vector(tri[2])-Vector(tri[0])); m.face(tri if n.y>0 else tri[::-1],col); m.face([dn(p) for p in (tri[::-1] if n.y>0 else tri)],'#8fa39d')
    E=[T,L_,I,R_]; g=[W(v(tip,.42),0)]+[(p[0]+(rg[0]-p[0])*.16,0,p[2]+(rg[2]-p[2])*.16) for p in (L_,I,R_)]; run=0
    for k in range(4):
        a,b=E[k],E[(k+1)%4]; m.face([dn(a),a,b,dn(b)],'#f4f5f5'); l=(Vector(b)-Vector(a)).length
        ga,gb=g[k],g[(k+1)%4]; c.face([ga,dn(a),dn(b),gb],'#2f8f72',[(run,0),(run,a[1]),(run+l,b[1]),(run+l,0)]); run+=l
    up=Vector((0,.25,0)); mix=lambda a,b,t:Vector(a).lerp(Vector(b),t)
    if i_==0:                              # roof light in the lake wing
        o_=mix(rg,I,.35); m.face([tuple(o_+up*2+Vector((5*math.cos(-k*math.pi/4),0,5*math.sin(-k*math.pi/4)))) for k in range(8)],'#16302f')
    else:                                  # long skylight slit and roof joints
        a,b=mix(rg,T,.42),mix(rg,I,.75); s_=(Vector(R_)-Vector(rg)).normalized()*2.2; q=[a+up,b+up,b+s_+up,a+s_+up]; n=(q[1]-q[0]).cross(q[2]-q[0]); m.face([tuple(p) for p in (q if n.y>0 else q[::-1])],'#6f97ab')
        for t in (.15,.5): m.bar(tuple(mix(rg,L_,.15)+(mix(T,I,t)-mix(T,I,.5))*.35+up*.4),tuple(mix(rg,L_,.85)+(mix(T,I,t)-mix(T,I,.5))*.2+up*.4),.25,'#b4bcc0',.12)
m.obj('BLD_star_solid','vc'); c.obj('BLD_star_wall','facade_teal')
m=MB()   # observation wheel
R_=62; cy=70; pr=None
for i in range(49):
    a=2*math.pi*i/48; q=Vector((R_*math.cos(a),cy+R_*math.sin(a),0))
    if pr is not None: m.bar(pr,q,2.4,'#f3f6f8'); m.bar(pr*1,q*1,.8,'#f3f6f8')
    if i%2==0: m.bar((0,cy,0),q,.35,'#dbe3e8'); m.box(q.x-1.6,q.y-1.6,-3.4,q.x+1.6,q.y+1.6,-1.4,'#cfe0ea')
    pr=q
for s in (-1,1):
    for t_ in (-1,1): m.bar((0,cy,s*3),(t_*32,0,s*24),3.2,'#eef2f4')
m.bar((0,cy,-7),(0,cy,7),6,'#e6ecef'); m.obj('BLD_wheel_solid','vc')

# ───────────────────────── AO bake into vertex colours (Cycles) ─────────────────────────
sc.render.engine='CYCLES'; sc.cycles.samples=48; sc.cycles.device='CPU'
sc.world=bpy.data.worlds.new('w'); sc.world.light_settings.distance=6
allo=[o for o in sc.objects if o.type=='MESH']
def bake(names,dist,amt):
    sc.world.light_settings.distance=dist
    for nm in names:
        o=bpy.data.objects[nm]; grp=nm.rsplit('_',1)[0]
        for q in allo: q.hide_render=not (q is o or (q.name.rsplit('_',1)[0]==grp and not nm.startswith('KIT_car')) or (nm.startswith(('POOL','ENT','TWR')) and q.name.startswith(('POOL_solid','ENT_fountain','TWR_glass','TWR_base'))))
        ca=o.data.color_attributes; ao=ca.new('AO','FLOAT_COLOR','CORNER'); ca.active_color=ao
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
        bpy.ops.object.bake(type='AO',target='VERTEX_COLORS')
        ca=o.data.color_attributes; A=ca['AO'].data; Cc=ca['Col'].data
        for a,c_ in zip(A,Cc):
            k=1-amt*(1-min(1,a.color[0])); c_.color=(c_.color[0]*k,c_.color[1]*k,c_.color[2]*k,1)
        ca.remove(ca['AO']); ca.active_color=ca['Col']
for o in allo:
    if 'Col' in o.data.color_attributes: o.data.color_attributes.active_color=o.data.color_attributes['Col']
bake([o.name for o in allo if o.name.startswith('BLD_') and o.name.endswith('solid') and 'wheel' not in o.name],5,.75)
bake(['POOL_solid'],2,.22); bake(['ENT_fountain','ENT_lobby'],3,.6)
bake(['KIT_villaA','KIT_villaB'],1.5,.3); bake(['KIT_palm_wood','KIT_palmTall_wood','KIT_treeA_wood','KIT_treeB_wood'],2,.6)
for q in allo: q.hide_render=False
bpy.ops.object.select_all(action='DESELECT')
for o in allo: o.select_set(not o.name.startswith(('KIT_palm','KIT_bottle','KIT_areca','KIT_shrub','KIT_tree')))
bpy.ops.export_scene.gltf(filepath=OUT+'/assets.glb',use_selection=True,export_format='GLB',export_vertex_color='ACTIVE',export_all_vertex_colors=False,export_yup=True,export_apply=True,export_animations=False)
# lay the kit out beside the tower so the .blend is browsable
i=0; seen={}
for o in allo:
    if o.name.startswith(('KIT_','BLD_')):
        g_=o.name.rsplit('_',1)[0] if o.name.count('_')>1 else o.name; big=o.name.startswith('BLD_')
        if g_ not in seen: seen[g_]=len([s for s in seen if s.startswith('BLD_')==big])
        o.location=(120+seen[g_]*140,0,0) if big else (-60+seen[g_]*14,80,0)
bpy.ops.object.light_add(type='SUN',rotation=(.7,.2,.6)); bpy.context.object.data.energy=3
bpy.ops.wm.save_as_mainfile(filepath=OUT+'/medore_assets.blend',compress=True)
print('TRIS',sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in allo))
for o in allo: print(o.name,sum(len(p.vertices)-2 for p in o.data.polygons))
