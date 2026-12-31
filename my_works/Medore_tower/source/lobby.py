# ME DO RE lobby + lift lobby (reference: "4 Main Lobby").   blender -b --factory-startup -P lobby.py -- <out folder> [size=2048] [samples=96]
# Writes lobby.glb and three light maps (lamps, sky, morning sun).  Coordinates are three.js space in metres, tower thickness already at .9.
import bpy, sys, math, random, json, os
import numpy as np
from mathutils import Vector, Matrix
A=sys.argv[sys.argv.index('--')+1:]; OUT=A[0]; SIZE=int(A[1]) if len(A)>1 else 2048; SPP=int(A[2]) if len(A)>2 else 96
random.seed(11); bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
def lin(h):
    h=h.lstrip('#'); return tuple((x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4) for x in (int(h[i:i+2],16)/255 for i in (0,2,4)))
XW,XE,ZN,ZS,HC,F=-20.75,1.,-18.75,10.,17.8,.12
yl=lambda z:19*(15.2-z)/34.2            # sloping top edge of the west glass
yb=lambda x:19*(21-x)/42                # and of the boulevard glass
WALL,CREAM='#f4efe8','#efe6d9'
G={}                                    # material -> faces
def face(m,pts,col=WALL,uv=None): G.setdefault(m,[]).append(([tuple(p) for p in pts],lin(col) if isinstance(col,str) else col,uv))   # uv: unrolled surface in metres, else made automatically
def faceN(m,pts,n,col=WALL,uv=None):               # polygon turned so that its lit side looks along n
    v=Vector((0,0,0)); p=[Vector(q) for q in pts]
    for i in range(1,len(p)-1): v+=(p[i]-p[0]).cross(p[i+1]-p[0])
    g=v.dot(Vector(n))>=0; face(m,pts if g else pts[::-1],col,uv if g or not uv else uv[::-1])
def box(m,x0,y0,z0,x1,y1,z1,col=WALL,skip=''):
    a=[(x0,y0,z0),(x1,y0,z0),(x1,y0,z1),(x0,y0,z1),(x0,y1,z0),(x1,y1,z0),(x1,y1,z1),(x0,y1,z1)]
    for k,i in (('f',(3,2,6,7)),('b',(1,0,4,5)),('r',(2,1,5,6)),('l',(0,3,7,4)),('t',(7,6,5,4)),('d',(0,1,2,3))):
        if k not in skip: face(m,[a[j] for j in i],col)
def lathe(m,cx,cz,prof,n,col,sx=1,sz=1):
    c=col if callable(col) else (lambda i:col)
    for i in range(len(prof)-1):
        (r0,y0),(r1,y1)=prof[i],prof[i+1]
        for k in range(n):
            a,b=2*math.pi*k/n,2*math.pi*(k+1)/n; P=lambda r,y,t:(cx+math.cos(t)*r*sx,y,cz+math.sin(t)*r*sz)
            q=[P(r0,y0,a),P(r1,y1,a),P(r1,y1,b),P(r0,y0,b)]
            if r0<1e-4:q=[q[0],q[1],q[2]]
            elif r1<1e-4:q=[q[0],q[1],q[3]]
            face(m,q,c(i))
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(max(0,min(1,(x-a)/(b-a))))
# ── shell with light slots.  path(s,w): point on the wall/ceiling line, out(s): direction away from the room, half(s): half width of the slot
def shell(rows,place,out,half,c0,c1,slots,hole=None,cols=7,dmax=.5,lampw=.09):
    ed=[c0]+list(slots)+[c1]; sl_=[0]; md=(c0+c1)/2
    for a,b in zip(rows,rows[1:]): sl_.append(sl_[-1]+math.dist(place(a,md),place(b,md)))
    def P(i,w,d=0): p=Vector(place(rows[i],w)); o=out(rows[i]); return p+Vector(o)*d
    for i in range(len(rows)-1):
        h=[half(rows[i]),half(rows[i+1])]
        for j in range(len(ed)-1):
            a=[ed[j]+(h[k] if j else 0) for k in (0,1)]; b=[ed[j+1]-(h[k] if j<len(ed)-2 else 0) for k in (0,1)]
            cut=hole and hole[0]==j and rows[i+1]<=hole[3]+1e-6
            seg=[((a[0],hole[1]),(a[1],hole[1])),((hole[2],b[0]),(hole[2],b[1]))] if cut else [((a[0],b[0]),(a[1],b[1]))]
            for s in seg:
                n=2 if cut else cols
                for q in range(n):
                    w=lambda k,t:s[k][0]+(s[k][1]-s[k][0])*t/n
                    faceN('wall',[P(i,w(0,q)),P(i,w(0,q+1)),P(i+1,w(1,q+1)),P(i+1,w(1,q))],-Vector(out(rows[i])),uv=[(w(0,q),sl_[i]),(w(0,q+1),sl_[i]),(w(1,q+1),sl_[i+1]),(w(1,q),sl_[i+1])])
        for z in slots:
            d=[.05+dmax*min(1,h[k]/1.1) for k in (0,1)]; thin=max(h)<lampw
            for sg in (-1,1): face('lamp',[P(i,z+sg*h[0]),P(i+1,z+sg*h[1]),P(i+1,z+sg*h[1],d[1]),P(i,z+sg*h[0],d[0])])
            for q in (-1,0): faceN('lamp' if thin else 'slot',[P(i,z+q*h[0],d[0]),P(i,z+(q+1)*h[0],d[0]),P(i+1,z+(q+1)*h[1],d[1]),P(i+1,z+q*h[1],d[1])],-Vector(out(rows[i])),uv=[(z+q*h[0],sl_[i]+100),(z+(q+1)*h[0],sl_[i]+100),(z+(q+1)*h[1],sl_[i+1]+100),(z+q*h[1],sl_[i+1]+100)])
# hall: up the back wall, over the ceiling and down the west wall to the glass
rx,ry,qx,qy=6.,6.5,4.,5.
pts=[(XE,y) for y in (F,3.3,4.2,5.2,6.4,7.6,8.8,10,HC-ry)]+[(XE-rx+rx*math.cos(a),HC-ry+ry*math.sin(a)) for a in np.linspace(0,math.pi/2,17)[1:]]
nb=len(pts); pts+=[(x,HC) for x in np.linspace(XE-rx,XW+qx,8)[1:]]; nc=len(pts)
pts+=[(XW+qx-qx*math.sin(a),HC-qy+qy*math.cos(a)) for a in np.linspace(0,math.pi/2,14)[1:]]; nw=len(pts); pts+=[None]*12
def place(i,z):
    top=min(yl(z),HC)
    if pts[i]: x,y=pts[i]; return (x,y if i<nc else max(y,top),z)
    t=(i-nw+1)/12; y0=max(HC-qy,top); return (XW,y0+(min(top,y0)-y0)*t,z)
def out(i):
    if i<9: return (1,0,0)
    if i<nb: a=(i-8)/16*math.pi/2; return (math.cos(a),math.sin(a),0)
    if i<nc: return (0,1,0)
    if i<nw: a=(i-nc+1)/13*math.pi/2; return (-math.sin(a),math.cos(a),0)
    return (-1,0,0)
def half(i):
    if i<nc: y=pts[i][1]; return .035+.95*ss(5,HC-1,y)**1.35+(.2*ss(XE-rx,XE-rx-4,pts[i][0]))
    if i<nw: return .035+1.15*(1-ss(0,1,(i-nc+1)/16))
    return .035+max(0,1.15*(1-ss(0,1,(nw-nc+1+(i-nw)*.6)/16)))
pit=(ZS-ZN)/7; slots=[ZN+pit*(k+1) for k in range(6)]; OZ=(-1.75,1.15)
class R(list): pass
shell(list(range(len(pts))),place,out,half,ZN,ZS,slots,hole=(4,OZ[0],OZ[1],1))   # hole: rows 0-1 (up to 3.3 m) of the panel with the way to the lifts
# boulevard wall above the glass and the triangle wall
for i in range(8,nw-1):
    (xa,ya),(xb,y2)=pts[i],pts[i+1]
    if abs(xa-xb)<1e-4: continue
    ta,tb=max(ya,yb(xa)),max(y2,yb(xb)); faceN('wall',[(xa,yb(xa),ZN),(xb,yb(xb),ZN),(xb,tb,ZN),(xa,ta,ZN)],(0,0,1))
    faceN('wall',[(xb,F,ZS),(xa,F,ZS),(xa,ya,ZS),(xb,y2,ZS)],(0,0,-1))
def bar(m,a,b,w,col='#ffffff'):
    a,b=Vector(a),Vector(b); d=(b-a).normalized(); u=d.cross(Vector((0,1,0))); u=(u if u.length>.05 else Vector((1,0,0))).normalized()*w/2; v=d.cross(u).normalized()*w/2
    q=[a+u+v,a-u+v,a-u-v,a+u-v]; r=[p+(b-a) for p in q]
    for k in range(4): face(m,[q[k],q[(k+1)%4],r[(k+1)%4],r[k]],col)
    face(m,q[::-1],col); face(m,r,col)
bar('lamp',(XE,yb(XE)+.03,ZN+.05),(XW+.6,yb(XW+.6)-.4,ZN+.05),.07)
bar('lamp',(XW+.05,yl(ZS)+.03,ZS),(XW+.05,HC-.1,15.2-(HC-.1)*34.2/19),.07)
bar('lamp',(XE-.04,F,ZN+.05),(XE-.04,yb(XE),ZN+.05),.06); bar('lamp',(XE-.04,F,ZS-.04),(XE-.04,HC-ry,ZS-.04),.06); bar('lamp',(XW+.1,F,ZS-.04),(XW+.1,yl(ZS),ZS-.04),.05)
for a,b in ((ZN,OZ[0]),(OZ[1],ZS)): bar('lamp',(XE-.03,F+.05,a),(XE-.03,F+.05,b),.05)
bar('lamp',(XW+.4,F+.05,ZS-.03),(XE,F+.05,ZS-.03),.05)
# floor of hall, doorway and lift lobby (one level, one mirror)
CX0,CX1,CZ0,CZ1,CH=1.5,19.6,-2.5,1.9,4.4
faceN('floor',[(XW-.2,F,ZN-.2),(XW-.2,F,ZS),(XE,F,ZS),(XE,F,ZN-.2)],(0,1,0)); faceN('floor',[(XE,F,OZ[0]),(XE,F,OZ[1]),(CX0,F,OZ[1]),(CX0,F,OZ[0])],(0,1,0)); faceN('floor',[(CX0,F,CZ0),(CX0,F,CZ1),(CX1,F,CZ1),(CX1,F,CZ0)],(0,1,0))
faceN('wall',[(XE,F,OZ[0]),(CX0,F,OZ[0]),(CX0,3.3,OZ[0]),(XE,3.3,OZ[0])],(0,0,1)); faceN('wall',[(CX0,F,OZ[1]),(XE,F,OZ[1]),(XE,3.3,OZ[1]),(CX0,3.3,OZ[1])],(0,0,-1)); faceN('wall',[(XE,3.3,OZ[0]),(CX0,3.3,OZ[0]),(CX0,3.3,OZ[1]),(XE,3.3,OZ[1])],(0,-1,0))
for z in OZ: bar('lamp',(XE-.02,F,z),(XE-.02,3.3,z),.05)
bar('lamp',(XE-.02,3.3,OZ[0]),(XE-.02,3.3,OZ[1]),.05)
# room behind the rest of the boulevard glass (x 1 to 21) and behind the low end of the west glass
faceN('wall',[(XE+.5,F,-16.6),(20.9,F,-16.6),(20.9,9,-16.6),(XE+.5,9,-16.6)],(0,0,-1),CREAM); faceN('wall',[(XE+.5,F-.02,ZN-.2),(XE+.5,F-.02,-16.6),(20.9,F-.02,-16.6),(20.9,F-.02,ZN-.2)],(0,1,0),CREAM); faceN('wall',[(XE+.5,F,ZN),(XE+.5,F,-16.6),(XE+.5,9,-16.6),(XE+.5,9,ZN)],(1,0,0),CREAM)
for k in range(5): bar('lamp',(4+k*3.2,F,-16.63),(4+k*3.2,min(8.5,yb(4+k*3.2)+.6),-16.63),.06)
faceN('wall',[(-18.6,F,ZS+.02),(-18.6,F,15.1),(-18.6,3.2,15.1),(-18.6,3.2,ZS+.02)],(-1,0,0),CREAM); faceN('wall',[(XW-.2,F-.02,ZS),(XW-.2,F-.02,15.1),(-18.6,F-.02,15.1),(-18.6,F-.02,ZS)],(0,1,0),CREAM); faceN('wall',[(XW-.1,F,ZS+.03),(XW-.1,3,ZS+.03),(-18.6,3,ZS+.03),(-18.6,F,ZS+.03)],(0,0,1),CREAM)
# ── tulip columns: 8 flutes that open into lit drops under the cap ──
def column(cx,cz):
    r0,r1,y0,y1=1.28,4.15,7.6,15.3; prof=[(1.42,F),(1.34,.3),(r0,.7)]+[(r0,y) for y in (2,3.4,4.8,6.2)]+[(r0+(r1-r0)*(1-math.cos(a)),y0+(y1-y0)*math.sin(a)) for a in np.linspace(0,math.pi/2,40)]
    nr=len(prof); NF=8; S=2*math.pi/NF; i0,i1=2,nr-9; uc=.70
    def hw(i):
        if i<=i0 or i>=i1: return 0
        u=(i-i0)/(i1-i0); w=.035/prof[i][0]+.235*ss(.30,uc,u)
        return w*math.sqrt(max(0,1-((u-uc)/(1-uc))**2)) if u>uc else w
    def P(i,t,d=0): r,y=prof[i]; j,k=max(i-1,0),min(i+1,nr-1); dr,dy=prof[k][0]-prof[j][0],prof[k][1]-prof[j][1]; l=math.hypot(dr,dy); return (cx+math.cos(t)*(r-d*dy/l),y+d*dr/l,cz+math.sin(t)*(r-d*dy/l))
    cl=[0]
    for i in range(1,nr): cl.append(cl[-1]+math.dist(prof[i-1],prof[i]))
    U=lambda i,t,o=0:(t*2.3+cx*9+o,cl[i]+cz*30)
    for i in range(nr-1):
        a,b=hw(i),hw(i+1)
        for f in range(NF):
            c=f*S+S/2; n=6
            for q in range(n):
                t=lambda h,k:c+h+(S-2*h)*k/n; face('wall',[P(i,t(a,q)),P(i+1,t(b,q)),P(i+1,t(b,q+1)),P(i,t(a,q+1))],uv=[U(i,t(a,q)),U(i+1,t(b,q)),U(i+1,t(b,q+1)),U(i,t(a,q+1))])
            if a==0 and b==0: continue
            wa,wb=a*prof[i][0],b*prof[i+1][0]; da,db=(.05+.24*min(1,wa/.4)) if a else 0,(.05+.24*min(1,wb/.4)) if b else 0
            for sg in (-1,1):
                q=[P(i,c+sg*a),P(i+1,c+sg*b),P(i+1,c+sg*b,db),P(i,c+sg*a,da)]
                face('lamp',q if a and b else (q[1:] if b else [q[0],q[1],q[3]]))
            for q in (-1,0):
                w=[P(i,c+q*a,da),P(i+1,c+q*b,db),P(i+1,c+(q+1)*b,db),P(i,c+(q+1)*a,da)]; u=[U(i,c+q*a,40),U(i+1,c+q*b,40),U(i+1,c+(q+1)*b,40),U(i,c+(q+1)*a,40)]; k=(0,1,2,3) if a and b else ((0,1,2) if b else (0,1,3)); face('lamp' if max(wa,wb)<.07 else 'slot',[w[j] for j in k],uv=[u[j] for j in k])
    lathe('wall',cx,cz,[(r1,y1),(r1,y1+.16),(r1-.5,y1+.2),(0,y1+.2)],48,WALL); lathe('lamp',cx,cz,[(r1-.35,y1+.24),(r1-.75,y1+.24)],48,'#ffffff'); lathe('lamp',cx,cz,[(1.46,F+.03),(1.56,F+.03)],40,'#ffffff')
for z in (4.9,-4.6,-13.9): column(-14.3,z)
# ── bronze triangles, dense at the top and at both edges, open around the sign ──
BR=['#8d6a53','#9f7d64','#7c5a45','#b59c86','#a88870','#6e4d3a','#bfa993']; LX,LY=-9.2,4.3; placed=[]
def topy(x):
    if x>XE-rx: return HC-ry+ry*math.sqrt(max(0,1-((x-XE+rx)/rx)**2))
    if x<XW+qx: return HC-qy+qy*math.sqrt(max(0,1-((XW+qx-x)/qx)**2))
    return HC
n=0
while len(placed)<470 and n<60000:
    n+=1; x,y=random.uniform(XW+.7,XE-.6),random.uniform(.6,HC-.5)
    if y>topy(x)-.6 or (abs(x-LX)<3.1 and abs(y-LY)<2.7): continue
    e=min(x-XW,XE-x); dn=.05+.95*ss(5,15,y)+.38*ss(4.5,.5,e)
    if random.random()>dn: continue
    s=random.uniform(.62,1.12); md=(.95-.55*ss(6,14,y))*s
    if any((x-a)**2+(y-b)**2<(md*.5+c*.42*(1.1-.5*ss(6,14,y)))**2 for a,b,c in placed): continue
    placed.append((x,y,s)); t=random.uniform(0,6.283); lift=[.03+random.random()*.05,.05+random.random()*.2,.14+random.random()*.34]; random.shuffle(lift); col=random.choice(BR); P=[]
    for k,(a,r) in enumerate(((0,.62),(2.25,.60),(4.1,.55))): P.append((x+math.cos(t+a)*r*s,y+math.sin(t+a)*r*s,ZS-lift[k]))
    c=Vector(P[1])-Vector(P[0]); nn=c.cross(Vector(P[2])-Vector(P[0]))
    if nn.z>0: P=P[::-1]                 # lit side towards the hall
    face('bronze',P,col); Q=[(p[0],p[1],p[2]+.03) for p in P]
    for k in range(3): face('bronze',[P[k],P[k-1],Q[k-1],Q[k]],col)
print('triangles',len(placed))
# ── signs ──
FN=bpy.data.fonts.load('C:/Windows/Fonts/GOTHICB.TTF'); FS=bpy.data.fonts.load('C:/Windows/Fonts/segoescb.ttf'); FL=bpy.data.fonts.load('C:/Windows/Fonts/segoeui.ttf')
def text(m,body,font,size,o,right,col,depth,off=0,sp=1.):
    cu=bpy.data.curves.new('t','FONT'); cu.body=body; cu.font=font; cu.size=size; cu.align_x='CENTER'; cu.extrude=depth; cu.offset=off; cu.resolution_u=3; cu.space_character=sp
    ob=bpy.data.objects.new('t',cu); sc.collection.objects.link(ob); me=bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    r=Vector(right); u=Vector((0,1,0)); w=r.cross(u); o=Vector(o)
    for p in me.polygons: face(m,[o+r*me.vertices[v].co.x+u*me.vertices[v].co.y+w*me.vertices[v].co.z for v in p.vertices],col)
    bpy.data.objects.remove(ob)
def mark(m,o,r,s,t,col,g=0):
    o,r=Vector(o),Vector(r); u=Vector((0,1,0)); w=r.cross(u)
    for sg in (-1,1):
        P=[o+r*a*s+u*b*s+w*t for a,b in ((0,1+g),(0,.62-g),(sg*(.27-g),-g),(sg*(.52+g),-g),(sg*(.1+g),1+g))]; P=P if sg<0 else P[::-1]; Q=[p-w*t*.8 for p in P]
        face(m,P[::-1],col)
        for i in range(5): j=(i+1)%5; face(m,[P[i],P[j],Q[j],Q[i]],col)
rt=(-1,0,0)
mark('gloss',(LX,5.0,ZS),rt,1.05,.14,'#e08a1e'); text('gloss','ME DO RE',FN,1.0,(LX,3.85,ZS-.12),rt,'#1c1518',.05); text('gloss','Business',FS,.72,(LX,2.9,ZS-.12),rt,'#1c1518',.04)
mark('lamp',(LX,5.0,ZS),rt,1.05,.03,'#ffffff',.035); text('lamp','ME DO RE',FN,1.0,(LX,3.85,ZS-.02),rt,'#ffffff',.005,.03); text('lamp','Business',FS,.72,(LX,2.9,ZS-.02),rt,'#ffffff',.004,.022)
# ── reception desk: a striped boat with a flat, closed top ──
dx,dz=-.75,-11.8; N=22
def hull(k): u=k/N; return (.18+.82*math.sin(u*math.pi/2)**.8, F+.02+1.08*u**1.15)
for k in range(N):
    (a,y0),(b,y1)=hull(k),hull(k+1); c='#f6f3ee' if k%2 else '#5b5653'
    for j in range(56):
        t0,t1=2*math.pi*j/56,2*math.pi*(j+1)/56; P=lambda s,y,t:(dx+math.copysign(abs(math.cos(t))**.8,math.cos(t))*s*.72,y,dz+math.sin(t)*s**.8*2.75)
        face('gloss',[P(a,y0,t0),P(b,y1,t0),P(b,y1,t1),P(a,y0,t1)],c)
        if k==N-1: face('gloss',[P(b,y1,t0),P(b*.8,y1,t0),P(b*.8,y1,t1),P(b,y1,t1)],'#fbf8f3'); face('gloss',[P(b*.8,y1,t0),(dx,y1,dz),P(b*.8,y1,t1)],'#fbf8f3')
for z in (-12.6,-11): box('gloss',dx+.12,1.08,z-.28,dx+.16,1.5,z+.28,'#17181a')
# kiosk, gates
kz=-4.75; box('gloss',.05,F,kz-.27,.33,2.35,kz+.27,'#121315'); mark('lamp',(.045,1.55,kz),(0,0,1),.17,.012,'#ffffff'); text('lamp','ME\nDO\nRE',FN,.16,(.035,1.36,kz),(0,0,1),'#ffffff',.004)
for z in (-2.45,-.98,.49,1.96):
    box('gloss',-2.3,F,z-.11,-.75,1.02,z+.11,'#4d5054'); box('gloss',-2.34,1.02,z-.13,-.71,1.07,z+.13,'#1b1c1e'); box('lamp',-2.312,.55,z-.02,-2.305,.8,z+.02); box('glassy',-1.62,.35,z-.15,-1.12,1.0,z-.135,'#dfe9ec'); box('glassy',-1.62,.35,z+.135,-1.12,1.0,z+.15,'#dfe9ec')
# ── lounge: rounded shapes ──
def soft(m,c,sz,col,r=.18,rot=0):
    bpy.ops.mesh.primitive_cube_add(size=1); o=bpy.context.object; o.scale=(sz[0],sz[2],sz[1]); bpy.ops.object.transform_apply(scale=True); b=o.modifiers.new('b','BEVEL'); b.width=min(r,min(sz)*.49); b.segments=5
    me=bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); ca,sa=math.cos(rot),math.sin(rot)
    for p in me.polygons: face(m,[(c[0]+me.vertices[v].co.x*ca+me.vertices[v].co.y*sa,c[1]+me.vertices[v].co.z,c[2]-(me.vertices[v].co.y*ca-me.vertices[v].co.x*sa)) for v in p.vertices],col)
    bpy.data.objects.remove(o)
b1,b2='#6a4a3c','#775443'
soft('vc',(-.9,F+.30,5.0),(1.05,.46,3.1),b1,.2); soft('vc',(-.42,F+.62,5.0),(.42,.72,3.1),b2,.2); soft('vc',(-.95,F+.46,3.55),(1.0,.66,.46),b2,.2); soft('vc',(-.95,F+.46,6.45),(1.0,.66,.46),b2,.2); soft('vc',(-.72,F+.7,4.1),(.2,.42,.46),'#c9ad93',.09); soft('vc',(-.72,F+.7,5.9),(.2,.42,.46),'#e8dccb',.09)
soft('vc',(-3.4,F+.30,7.7),(1.25,.46,1.2),'#f1ebe1',.22); soft('vc',(-3.4,F+.56,8.25),(1.45,.66,.42),'#efe8dd',.2); soft('vc',(-4.02,F+.48,7.75),(.36,.56,1.1),'#efe8dd',.17); soft('vc',(-2.78,F+.48,7.75),(.36,.56,1.1),'#efe8dd',.17)
lathe('gloss',-2.75,4.9,[(.42,F),(.42,.38),(.95,.40),(.97,.44),(.95,.48),(0,.48)],36,'#7b5a43'); lathe('gloss',-2.2,5.9,[(.3,F),(.3,.3),(.6,.32),(.61,.35),(.6,.38),(0,.38)],30,'#f3eee6')
# potted plants by the glass
def plant(x,z,s=1.):
    lathe('vc',x,z,[(.2,F),(.29,F+.25),(.3,F+.5),(.26,F+.55),(.22,F+.5),(0,F+.5)],20,'#d8d0c4')
    for t in range(3):
        a=t*2.1; hx,hz,H=x+math.cos(a)*.1,z+math.sin(a)*.1,(1.0+.45*t)*s; bar('vc',(x,F+.45,z),(hx,H,hz),.035,'#6b5a45')
        for k in range(26):
            b=random.uniform(0,6.283); el=random.uniform(-.35,1.35); L=random.uniform(.38,.62)*s; d=Vector((math.cos(b)*math.cos(el),math.sin(el),math.sin(b)*math.cos(el))); sd=d.cross(Vector((0,1,0))).normalized()*.025; o=Vector((hx,H+.05*random.random(),hz)); m1=o+d*L*.5; e=o+d*L-Vector((0,.12*L,0)); c=random.choice(['#4c6b35','#5d7d3e','#3f5c2e']); face('vc',[o-sd*.5,m1-sd,e,m1+sd,o+sd*.5],c)
plant(-19.6,1.2,1.15); plant(-19.6,-10.6,1.1); plant(.2,-17.9,1.2); plant(.2,8.9,1.2)
# ── lift lobby ──
doors=[4.1,7.3,10.5,13.7]; sl=[2.5,5.7,8.9,12.1,15.3,18.2]; br=1.0; band=(-1.35,.75)
cp=[(0,y) for y in (F,1.2,2.2,CH-br)]+[(br*(1-math.cos(a)),CH-br+br*math.sin(a)) for a in np.linspace(0,math.pi/2,11)[1:]]+[(br+.15,CH)]
def cout(i): return (0,0) if i<0 else (( -1,0) if i<4 else ((-math.cos((i-3)/10*math.pi/2),math.sin((i-3)/10*math.pi/2)) if i<14 else (0,1)))
ch=lambda i:.03+.30*ss(3,14,i)**1.3
for z0,sg in ((CZ0,1),(CZ1,-1)): shell(list(range(len(cp))),lambda i,w,z0=z0,sg=sg:(w,cp[i][1],z0+sg*cp[i][0]),lambda i,sg=sg:(0,cout(i)[1],sg*cout(i)[0]),ch,CX0,CX1,sl,cols=3,dmax=.6,lampw=.05)
for z0,sg in ((CZ0,1),(CZ1,-1)): bar('lamp',(CX0,F+.04,z0+sg*.02),(CX1,F+.04,z0+sg*.02),.05); bar('lamp',(CX0,CH+.02,z0+sg*(br+.12)),(CX1,CH+.02,z0+sg*(br+.12)),.07)
faceN('wall',[(CX0,CH+.12,CZ0),(CX1,CH+.12,CZ0),(CX1,CH+.12,CZ1),(CX0,CH+.12,CZ1)],(0,-1,0)); 
for a,b in ((CZ0,OZ[0]),(OZ[1],CZ1)): faceN('wall',[(CX0,F,a),(CX0,F,b),(CX0,CH+.12,b),(CX0,CH+.12,a)],(1,0,0))
faceN('wall',[(CX0,3.3,OZ[0]),(CX0,3.3,OZ[1]),(CX0,CH+.12,OZ[1]),(CX0,CH+.12,OZ[0])],(1,0,0)); faceN('wall',[(CX1,F,CZ1),(CX1,F,CZ0),(CX1,CH+.12,CZ0),(CX1,CH+.12,CZ1)],(-1,0,0))
# bronze band: along the ceiling, round the corner and down the end wall, with star lights
bb,rb='#806456',1.0; bp=[(x,4.24) for x in np.linspace(CX0,CX1-.1-rb,16)]+[(CX1-.1-rb+rb*math.sin(a),4.24-rb+rb*math.cos(a)) for a in np.linspace(0,math.pi/2,10)[1:]]+[(CX1-.1,y) for y in (2.4,1.6,.8,F+.05)]
bl=[0]
for k in range(1,len(bp)): bl.append(bl[-1]+math.dist(bp[k-1],bp[k]))
for k in range(len(bp)-1):
    (xa,ya),(xb,y2)=bp[k],bp[k+1]; faceN('metal',[(xa,ya,band[0]),(xb,y2,band[0]),(xb,y2,band[1]),(xa,ya,band[1])],(-1,-1,0),bb)
    for z in band: face('metal',[(xa,ya,z),(xb,y2,z),(xb+(.06 if k>14 else 0),y2+(.08 if k<20 else 0),z),(xa+(.06 if k>15 else 0),ya+(.08 if k<20 else 0),z)],bb)
def onband(s,w,d=.012):
    s=max(0,min(bl[-1]-1e-4,s)); k=max(i for i in range(len(bl)-1) if bl[i]<=s); t=(s-bl[k])/(bl[k+1]-bl[k]); a,b=bp[k],bp[k+1]; dx_,dy=(b[0]-a[0]),(b[1]-a[1]); l=math.hypot(dx_,dy); return (a[0]+dx_*t+dy/l*d,a[1]+dy*t-dx_/l*d,w)
def star(s,w,r,a):
    P=[]
    for k in range(3):
        t=a+k*2.0944; P+= [(s+math.cos(t)*r,w+math.sin(t)*r),(s+math.cos(t+.36)*r*.38,w+math.sin(t+.36)*r*.38),(s+math.cos(t+1.047)*r*.2,w+math.sin(t+1.047)*r*.2),(s+math.cos(t+1.734)*r*.38,w+math.sin(t+1.734)*r*.38)]
    c=(s,w)
    for k in range(12): face('stars',[onband(*c),onband(*P[k]),onband(*P[(k+1)%12])])
st=[]; n=0; wc=(band[0]+band[1])/2; hwB=(band[1]-band[0])/2
while len(st)<330 and n<40000:
    n+=1; s=random.uniform(.4,bl[-1]-.08); low=ss(bl[-1]-1.6,bl[-1]-.5,s); c=wc+math.sin(s*.62+.8)*hwB*.55; w=random.uniform(band[0]+.09,band[1]-.09)
    if random.random()>max(math.exp(-((w-c)/.27)**2),low): continue
    r=random.uniform(.045,.105)
    if any((s-a)**2+(w-b)**2<((r+q)*1.0)**2 for a,b,q in st): continue
    st.append((s,w,r)); star(s,w,r,random.uniform(0,6.283))
for z in band: bar('lamp',(CX1-.03,F,z+(.05 if z>0 else -.05)),(CX1-.03,CH-.3,z+(.05 if z>0 else -.05)),.05)
bar('lamp',(CX1-.03,F+.04,CZ0),(CX1-.03,F+.04,CZ1),.05)
# lifts
m1,m2,m3='#92776a','#a08474','#6f594d'
for q,x in enumerate(doors):
    z=CZ0; box('metal',x-.86,F,z,x-.76,3.42,z+.16,m3); box('metal',x+.76,F,z,x+.86,3.42,z+.16,m3); box('metal',x-.76,F,z,x+.45,2.5,z+.03,m1)
    lathe('metal',x+.61,z+.02,[(.15,F),(.15,2.5)],20,m2); box('metal',x-.03,F,z+.03,x-.022,2.5,z+.034,'#c9a184')
    K=[(x-.76,z+.2),(x+.52,z+.2)]+[(x+.52+.2*math.sin(a),z+.2*math.cos(a)) for a in np.linspace(0,math.pi/2,7)[1:]]
    for a,b in zip(K,K[1:]): faceN('metal',[(a[0],2.5,a[1]),(b[0],2.5,b[1]),(b[0],3.36,b[1]),(a[0],3.36,a[1])],(.5,0,1),m2)
    face('metal',[(p[0],2.5,p[1]) for p in K[::-1]]+[(x-.76,2.5,z)],m3); box('lamp',x-.74,3.37,z+.02,x+.72,3.42,z+.17); text('lamp','ABCD'[q],FL,.42,(x-.05,2.77,z+.206),(1,0,0),'#ffffff',.003)
    for k in range(34):                                                                  # small inlaid triangles
        up=k%2; tx=x-.74+random.random()**1.6*.5 if up else x+.42-random.random()**1.5*.6; ty=2.42-random.random()**1.7*1.0 if up else F+.08+random.random()**1.7*.9; e=random.uniform(.025,.05); s=random.choice((-1,1)); face('metal',[(tx-e*s,ty-e,z+.036),(tx+e*s,ty-e,z+.036),(tx+e*s,ty+e,z+.036)][::s],'#d8c2ac')
for x in (5.7,12.1):
    box('gloss',x-.09,1.05,CZ0+.03,x+.09,1.62,CZ0+.09,'#0e0f11'); box('lamp',x-.004,1.5,CZ0+.091,x+.004,1.57,CZ0+.093); box('lamp',x-.035,1.531,CZ0+.091,x+.035,1.539,CZ0+.093)
    for a in range(4):
        for b in range(7): box('lamp',x-.066+a*.037,1.1+b*.048,CZ0+.091,x-.050+a*.037,1.118+b*.048,CZ0+.092)
box('vc',15.75,F,CZ1-.05,17.75,3.0,CZ1,'#8b7461',skip='bf')
for k in range(80): faceN('vc',[(15.75+k*.025,F,CZ1-.05),(15.775+k*.025,F,CZ1-.05),(15.775+k*.025,3.,CZ1-.05),(15.75+k*.025,3.,CZ1-.05)],(0,0,-1),'#a8907c' if k%2 else '#6a5749',uv=[(k*.025,300),(k*.025+.025,300),(k*.025+.025,303),(k*.025,303)])
# ───────── meshes ─────────
COL={'wall':1,'floor':1,'vc':1,'gloss':1,'bronze':1,'metal':1}
B2=lambda p:(p[0],-p[2],p[1])
def mesh(name,fs):
    v,f,c,u,own=[],[],[],[],[]
    for P,col,uv in fs: i=len(v); v+=[B2(p) for p in P]; f.append(range(i,i+len(P))); c+=[(*col,1)]*len(P); u+=uv or [(0,0)]*len(P); own.append(bool(uv))
    me=bpy.data.meshes.new(name); me.from_pydata(v,[],[list(q) for q in f]); a=me.color_attributes.new('Col','FLOAT_COLOR','CORNER'); a.data.foreach_set('color',np.array(c,'f').ravel()); l=me.uv_layers.new(name='LM'); l.data.foreach_set('uv',np.array(u,'f').ravel()); w=me.attributes.new('own','BOOLEAN','FACE'); w.data.foreach_set('value',own); o=bpy.data.objects.new(name,me); sc.collection.objects.link(o)
    import bmesh; bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.0004); bmesh.ops.dissolve_degenerate(bm,edges=bm.edges,dist=.0002); bm.to_mesh(me); bm.free()
    me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(28)); return o
IMG=bpy.data.images.new('lm',SIZE,SIZE,float_buffer=True,alpha=False)
def mat(n,emit=False):
    m=bpy.data.materials.new(n); m.use_nodes=True; t=m.node_tree; t.nodes.clear(); o=t.nodes.new('ShaderNodeOutputMaterial')
    if emit: e=t.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value=(1,.86,.66,1); e.inputs[1].default_value=9; t.links.new(e.outputs[0],o.inputs[0]); return m
    d=t.nodes.new('ShaderNodeBsdfDiffuse'); a=t.nodes.new('ShaderNodeVertexColor'); a.layer_name='Col'; t.links.new(a.outputs[0],d.inputs[0]); t.links.new(d.outputs[0],o.inputs[0]); i=t.nodes.new('ShaderNodeTexImage'); i.image=IMG; t.nodes.active=i; return m
lit=[]
for k in ('wall','slot','floor','vc','gloss','bronze','metal'): o=mesh('LOB_'+k,G[k]); o.data.materials.append(mat(k)); lit.append(o)
em=[]
for k in ('lamp','stars'): o=mesh('LOB_'+k,G[k]); o.data.materials.append(mat(k,True)); em.append(o)
gl=mesh('LOB_glassy',G['glassy']); gl.data.materials.append(bpy.data.materials.new('glassy')); gl.hide_render=True
def sel(l):
    bpy.ops.object.select_all(action='DESELECT')
    for o in l:o.select_set(True)
    bpy.context.view_layer.objects.active=l[0]
sel(lit)
import bmesh
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_mode(type='FACE'); bpy.ops.mesh.select_all(action='DESELECT')
for o in lit:
    bm=bmesh.from_edit_mesh(o.data); w=bm.faces.layers.bool['own']
    for f in bm.faces: f.select_set(not f[w])
    bmesh.update_edit_mesh(o.data)
bpy.ops.uv.smart_project(angle_limit=math.radians(50),island_margin=0,area_weight=0,correct_aspect=False,scale_to_bounds=False); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(rotate=True,scale=True,margin_method='FRACTION',margin=2.6/SIZE,shape_method=os.environ.get('PACK','CONCAVE')); bpy.ops.object.mode_set(mode='OBJECT')
used=0; area=0
for o in lit:
    o.data.calc_loop_triangles(); uv=np.empty(len(o.data.loops)*2,'f'); o.data.uv_layers[0].data.foreach_get('uv',uv); uv=uv.reshape(-1,2); T=np.array([t.loops[:] for t in o.data.loop_triangles]); a,b,c=uv[T[:,0]],uv[T[:,1]],uv[T[:,2]]; used+=np.abs((b[:,0]-a[:,0])*(c[:,1]-a[:,1])-(b[:,1]-a[:,1])*(c[:,0]-a[:,0])).sum()/2; area+=sum(t.area for t in o.data.loop_triangles)
print('area',round(area),'atlas used',round(float(used),2),'texels per metre',round(SIZE*math.sqrt(used/area),1),'tris',{o.name:len(o.data.loop_triangles) for o in lit+em})
# entrance glass and its frame with two real openings (the sliding leaves are made in lobby.js)
G.clear(); DO=[(-7.84,-4.98),(-4.24,-1.38)]; DH=3.5; dk='#2b2f30'; nd='#3b4042'; zi=[-19+i*1.845 for i in range(19)]; ind=lambda z:any(a<=z<=b for a,b in DO)
br_=sorted([-19,15.2]+[z for d in DO for z in d])
for a,b in zip(br_,br_[1:]): y=DH if ind((a+b)/2) else 0; face('eglass',[(-21,y,a),(-21,y,b),(-21,yl(b),b),(-21,yl(a),a)])
face('eglass',[(21,0,-19),(-21,0,-19),(-21,19,-19)])
for i,z in enumerate(zi):
    if yl(z)>.3: box('eframe',-21.08,DH if ind(z) else 0,z-.045,-20.92,yl(z),z+.045,dk)
    x=-21+i*2.05
    if yb(x)>.3: box('eframe',x-.05,0,-19.08,x+.05,yb(x),-18.92,dk)
for j in range(1,8):
    y=j*2.4; ze=15.2-y*34.2/19; xe=21-42*y/19
    cuts=[-19]+([v for d in DO for v in d] if y<DH else [])+[ze]
    for a,b in zip(cuts[::2],cuts[1::2]):
        if b>a: box('eframe',-21.07,y-.045,a,-20.93,y+.045,b,dk)
    box('eframe',-21,y-.045,-19.07,xe,y+.045,-18.93,dk)
    for i,z in enumerate(zi):
        if yl(z)>y+.3 and not(y<DH and ind(z)): box('eframe',-21.2,y-.13,z-.117,-21.05,y+.13,z+.117,nd,skip='r')
        x=-21+i*2.05
        if yb(x)>y+.3: box('eframe',x-.13,y-.13,-19.2,x+.13,y+.13,-19.05,nd,skip='f')
for a,b in DO:
    box('eframe',-21.5,0,a-.08,-20.6,DH,a+.02,'#26292a'); box('eframe',-21.5,0,b-.02,-20.6,DH,b+.08,'#26292a'); box('eframe',-21.5,DH-.02,a-.08,-20.6,DH+.28,b+.08,'#26292a')
ent=[]
for k in ('eglass','eframe'): o=mesh('LOB_'+k,G[k]); o.data.materials.append(bpy.data.materials.new(k)); o.hide_render=True; ent.append(o)
for o in lit+em+[gl]+ent:
    if 'own' in o.data.attributes: o.data.attributes.remove(o.data.attributes['own'])
# export before the bake helpers are added
for o in em: 
    while o.data.color_attributes: o.data.color_attributes.remove(o.data.color_attributes[0])
sel(lit+em+[gl]+ent); bpy.ops.export_scene.gltf(filepath=os.path.join(OUT,'lobby.glb'),use_selection=True,export_format='GLB',export_yup=True,export_normals=True,export_texcoords=True,export_vertex_color='ACTIVE',export_all_vertex_colors=False,export_materials='EXPORT',export_image_format='NONE')
if SPP==0: sys.exit()
# ───────── light ─────────
sc.render.engine='CYCLES'; cy=sc.cycles; cy.device='CPU'; cy.samples=SPP; cy.max_bounces=8; cy.diffuse_bounces=7; cy.sample_clamp_indirect=6; cy.use_adaptive_sampling=False
sc.render.threads_mode='FIXED'; sc.render.threads=max(4,(os.cpu_count() or 8)-3)
W=bpy.data.worlds.new('w'); sc.world=W; W.use_nodes=True; bg=W.node_tree.nodes['Background']
H=[]                                                                                      # helpers: ground outside, mullions, closed tower above
G.clear(); face('h',[(-160,0,-150),(-160,0,120),(-21.1,0,120),(-21.1,0,-150)],'#a59a88'); face('h',[(-21.1,0,-150),(-21.1,0,-19.1),(80,0,-19.1),(80,0,-150)],'#a59a88')
for i in range(19):
    z=-19+i*1.845; h=yl(z)
    if h>.3: box('h',-21.08,0,z-.05,-20.95,h,z+.05,'#3a3d3f')
    x=-21+i*2.05; h=yb(x)
    if h>.3: box('h',x-.05,0,-19.08,x+.05,h,-18.95,'#3a3d3f')
for j in range(1,8):
    y=j*2.4; box('h',-21.07,y-.045,-19,-20.95,y+.045,15.2-y*34.2/19,'#3a3d3f'); box('h',-21,y-.045,-19.07,21-y*42/19,y+.045,-18.95,'#3a3d3f')
face('h',[(-21,19,-19),(21,0,-19),(21,60,-19),(-21,60,-19)],'#5a7a88'); face('h',[(-21,19,-19),(-21,60,-19),(-21,60,15.2),(-21,0,15.2)],'#5a7a88'); face('h',[(-21,0,15.2),(-21,60,15.2),(21,60,15.2),(21,0,15.2)],'#5a7a88'); face('h',[(21,0,15.2),(21,60,15.2),(21,60,-19),(21,0,-19)],'#5a7a88')
hp=mesh('H',G['h']); hp.data.materials.append(mat('h')); hp.data.materials[0].node_tree.nodes.active=None
def area(loc,size,w,rot=(0,0,0)):
    l=bpy.data.lights.new('a','AREA'); l.shape='RECTANGLE'; l.size,l.size_y=size; l.energy=w; o=bpy.data.objects.new('a',l); o.location=B2(loc); o.rotation_euler=rot; sc.collection.objects.link(o); return o
fill=[area((-6.5,17.2,-4.4),(7,24),330),area((9.5,4.1,-.3),(14,1.2),75),area((-17.6,12.5,-2),(2,10),60,(0,math.radians(35),0))]
sun=bpy.data.lights.new('s','SUN'); sun.energy=1; sun.angle=math.radians(1.2); so=bpy.data.objects.new('s',sun); sc.collection.objects.link(so); d=Vector(B2((-.62,.62,.44))); so.rotation_euler=d.to_track_quat('Z','Y').to_euler()
def lampon(v):
    for o in em: o.data.materials[0].node_tree.nodes['Emission'].inputs[1].default_value=v
def bake(name,lamp,sky,sn):
    lampon(9 if lamp else 0); bg.inputs[0].default_value=(1,1,1,1); bg.inputs[1].default_value=sky; so.hide_render=not sn
    for l in fill: l.hide_render=not lamp
    sel(lit); sc.render.bake.use_pass_direct=sc.render.bake.use_pass_indirect=True; sc.render.bake.use_pass_color=False
    a=np.zeros((SIZE,SIZE,3),'f')
    bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'},margin=6,use_clear=True)
    b=np.empty(SIZE*SIZE*4,'f'); IMG.pixels.foreach_get(b); np.save(os.path.join(OUT,'lm_'+name+'.npy'),b.reshape(SIZE,SIZE,4)[:,:,:3]); print('BAKED',name,flush=True)
only=A[3].split(',') if len(A)>3 else ['lamp','sky','sun']
if 'lamp' in only: bake('lamp',1,0,0)
if 'sky' in only: bake('sky',0,1,0)
if 'sun' in only: bake('sun',0,0,1)
