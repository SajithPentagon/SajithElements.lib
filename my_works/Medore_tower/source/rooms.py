# ME DO RE leisure rooms (references: "6 Health & Games", "7 Bathroom").   blender -b --factory-startup -P rooms.py -- <out folder> [size=2048] [samples=64] [health | bath]
# health: golf simulator (floor at 0), gym (8), billiards (16).  bath: stone bath (0), sauna with plunge pool (6).  Heights in metres; rooms.js lifts each set into the tower.
# Writes lobby.glb and the light maps in the same form as office.py, whose drawing tools are used here; pack with pack_lobby.py / .mjs.
import os, sys
SRC=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'office.py'),encoding='utf8').read()
def part(a,b): i=SRC.index(a) if a else 0; return SRC[i:SRC.index(b,i)]
exec(part(None,'# ───────── room'))
SET=A[3] if len(A)>3 else 'health'; YO=0; ROOM='x'
def face(m,pts,col='#ffffff',uv=None): G.setdefault(ROOM+'_'+m,[]).append(([(p[0],p[1]+YO,p[2]) for p in pts],lin(col),uv))
exec(part('FN=bpy','def text(')); exec(part('# ───────── chairs','execu(at('));
def begin(n,y): global YO,ROOM; YO,ROOM=y,n
def text(m,body,size,o,right,up,col,depth=.01,align='CENTER',font=None):
    cu=bpy.data.curves.new('t','FONT'); cu.body=body; cu.font=font or FN; cu.size=size; cu.align_x=align; cu.extrude=depth; cu.resolution_u=2; ob=bpy.data.objects.new('t',cu); sc.collection.objects.link(ob); me=bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get())); r,u,o=Vector(right),Vector(up),Vector(o); w=r.cross(u)
    for p in me.polygons: face(m,[o+r*me.vertices[v].co.x+u*me.vertices[v].co.y+w*me.vertices[v].co.z for v in p.vertices],col)
    bpy.data.objects.remove(ob)
def quad(m,a,b,c,d,n,col='#ffffff'): faceN(m,[a,b,c,d],n,col)
def disc(m,prof,n,col,T,c):                             # lathe with a level axis along the local u
    lathe(m,prof,n,col,lambda u,v,w:T(c[0]+v,c[1]+u,c[2]+w))
def ring(m,R,r,col,T,n=40,k=6):                         # ring standing in the local u, v plane
    P=lambda i,j:T((R+r*math.cos(j*2*math.pi/k))*math.cos(i*2*math.pi/n),(R+r*math.cos(j*2*math.pi/k))*math.sin(i*2*math.pi/n),r*math.sin(j*2*math.pi/k))
    for i in range(n):
        for j in range(k): face(m,[P(i,j),P(i+1,j),P(i+1,j+1),P(i,j+1)],col)
def pipe(m,pts,w,col,T=ID,n=7):                         # round tube through points
    q=[Vector(T(*p)) for p in pts]; R=[]
    for i,p in enumerate(q):
        d=(q[min(i+1,len(q)-1)]-q[max(i-1,0)]).normalized(); u=d.cross(Vector((0,1,0))); u=(u if u.length>.05 else d.cross(Vector((1,0,0)))).normalized(); v=d.cross(u); R.append([p+u*math.cos(k*2*math.pi/n)*w/2+v*math.sin(k*2*math.pi/n)*w/2 for k in range(n)])
    for a,b in zip(R,R[1:]):
        for k in range(n): face(m,[a[k],b[k],b[(k+1)%n],a[(k+1)%n]],col)
    face(m,R[0],col); face(m,R[-1][::-1],col)
def plant(x,z,h=1.7,pot='#3a3a3b',n=70,y=0,L0=.42):
    lathe('vc',[(0,y),(.17,y),(.22,y+.38),(.19,y+.38),(0,y+.34)],20,pot,x=x,z=z)
    for k in range(5): a=k*1.26; bar('vc',(x+math.cos(a)*.05,y+.33,z+math.sin(a)*.05),(x+math.cos(a)*.16,y+h*.62,z+math.sin(a)*.16),.018,'#4c4030')
    for k in range(n):
        a=random.uniform(0,6.28); e=random.uniform(-.2,1.25); L=random.uniform(.6,1)*L0; r=.2*random.random(); c=(x+math.cos(a)*r,y+h*random.uniform(.38,.82),z+math.sin(a)*r); d=Vector((math.cos(a)*math.cos(e),math.sin(e),math.sin(a)*math.cos(e))); s=Vector((-math.sin(a),0,math.cos(a)))*L*.17; c=Vector(c); m=c+d*L*.5+Vector((0,.02,0)); t=c+d*L-Vector((0,L*.18,0)); g=random.choice(['#33502d','#3f6135','#4d7040','#2a4427']); face('vc',[c,m-s,t],g); face('vc',[c,t,m+s],g)
LTS=[]                                                   # spotlights: position, size, power, spread, direction
def spot(x,y,z,p,spread=110,size=.1,body=True,rot=(0,0,0)):
    if body: lathe('gloss',[(.07,y-.004),(.05,y-.008)],14,'#e8e6e2',x=x,z=z); lathe('lamp',[(.05,y-.006),(0,y-.006)],14,'#ffffff',x=x,z=z)
    LTS.append(((x,y+YO-.03,z),(size,size),p,rot,math.radians(spread)))
HULL=[]
def hull(x0,x1,z0,z1,h,win=False,col='#777777'):
    e=.06; y0,y1=YO-e,YO+h+e; q=[[(x0,y1,z0),(x0,y1,z1),(x1,y1,z1),(x1,y1,z0)],[(x0,y0,z0),(x0,y0,z1),(x1,y0,z1),(x1,y0,z0)],[(x1+e,y0,z0),(x1+e,y0,z1),(x1+e,y1,z1),(x1+e,y1,z0)],[(x0,y0,z0-e),(x1,y0,z0-e),(x1,y1,z0-e),(x0,y1,z0-e)],[(x0,y0,z1+e),(x1,y0,z1+e),(x1,y1,z1+e),(x0,y1,z1+e)]]
    if not win: q.append([(x0-e,y0,z0),(x0-e,y0,z1),(x0-e,y1,z1),(x0-e,y1,z0)])
    HULL.extend((f,col) for f in q)
XW=-20.72
def window(z0,z1,h,ys,step,fr):
    n=max(1,round((z1-z0)/step)); d=(z1-z0)/n
    for i in range(n+1): z=min(max(z0+i*d,z0+.04),z1-.04); box('gloss',XW-.2,.08,z-.04,XW+.02,h-.08,z+.04,fr)
    for y in ys: box('gloss',XW-.16,y-.03,z0,XW,y+.03,z1,fr)
    box('gloss',XW-.22,0,z0,XW+.05,.08,z1,fr); box('gloss',XW-.22,h-.08,z0,XW+.05,h,z1,fr); face('glassy',[(XW-.1,.08,z0),(XW-.1,.08,z1),(XW-.1,h-.08,z1),(XW-.1,h-.08,z0)],'#dfe9ec')
if SET=='health':
    # ───────── golf simulator ─────────  screen at -x, lounge at +x
    begin('golf',0); x0,xm,x1,z0,z1,h=-20.2,-13.6,-9.2,-7.2,4.2,3.6; DK='#3a3b34'
    quad('turf',(x0,0,z0),(x0,0,z1),(xm,0,z1),(xm,0,z0),(0,1,0),'#7c8c38'); quad('plank',(xm,0,z0),(xm,0,z1),(x1,0,z1),(x1,0,z0),(0,1,0),'#a38d76'); box('gloss',xm-.02,0,z0,xm+.02,.012,z1,'#8a7a62')
    quad('felt',(x0,h-.25,z0),(x0,h-.25,z1),(xm,h-.25,z1),(xm,h-.25,z0),(0,-1,0),DK); quad('vc',(xm,h-.25,z0),(xm,h-.25,z1),(xm,h,z1),(xm,h,z0),(1,0,0),DK); quad('wall',(xm,h,z0),(xm,h,z1),(x1,h,z1),(x1,h,z0),(0,-1,0),'#e6dccd')
    for k in range(1,4): x=x0+(xm-x0)*k/4; box('vc',x-.02,h-.262,z0,x+.02,h-.249,z1,'#090a09'); box('vc',x-.02,0,z1-.012,x+.02,h-.25,z1+.01,'#090a09')
    quad('felt',(x0,0,z1),(xm,0,z1),(xm,h-.25,z1),(x0,h-.25,z1),(0,0,-1),'#45463d'); quad('felt',(x0,0,z0),(xm,0,z0),(xm,h-.25,z0),(x0,h-.25,z0),(0,0,1),'#45463d')
    quad('oak',(xm,0,z1),(x1,0,z1),(x1,h,z1),(xm,h,z1),(0,0,-1),'#c7a880'); quad('wall',(xm,0,z0),(x1,0,z0),(x1,h,z0),(xm,h,z0),(0,0,1),'#cfc2b0'); quad('wall',(x1,0,z0),(x1,0,z1),(x1,h,z1),(x1,h,z0),(-1,0,0),'#d8ccba')
    box('lamp',xm+.03,h-.1,z0+.05,xm+.06,h-.07,z1-.05,'#ffffff')
    for x in (-12.7,-11.5,-10.3): spot(x,h,z1-.45,20,70); spot(x,h,-2.5,16)
    for x in (-18.9,-17.3,-15.7,-14.3): spot(x,h-.25,z1-.5,60,64,body=False)
    for x in (-18.4,-16.9,-15.4):
        for z in (-5.2,-1.6,1.6): spot(x,h-.26,z,46,130,.5,body=False)
    # screen: picture drawn in rooms.js, numbers as raised letters
    quad('screen',(x0+.05,.12,z0+.4),(x0+.05,.12,z1-.12),(x0+.05,h-.4,z1-.12),(x0+.05,h-.4,z0+.4),(1,0,0)); box('vc',x0,0,z0,x0+.04,h-.25,z1,'#0d0e0d')
    X=x0+.062; up=(0,1,0); rt=(0,0,-1); tz=z1-.12-.55; W_='#ffffff'
    text('neon','278',.36,(X,2.52,tz),rt,up,W_,.001); text('neon','YARDS',.09,(X,2.36,tz),rt,up,W_,.001)
    for y in (2.28,1.66): box('neon',X,y,tz-.4,X+.002,y+.008,tz+.4,W_)
    for a,b,q in (('256','CARRY',.22),('275','TOTAL',-.22)): text('neon',a,.2,(X,1.96,tz+q),rt,up,W_,.001); text('neon',b,.06,(X,1.84,tz+q),rt,up,W_,.001)
    for a,b,y,q in (('2550','SPIN',1.32,.21),('13.5','LAUNCH',1.32,-.21),('15.3','CLUB',.78,.21),('182','BALL',.78,-.21)): text('neon',a,.095,(X,y-.03,tz+q),rt,up,W_,.001); text('neon',b,.045,(X,y+.2,tz+q),rt,up,W_,.001); ring('neon',.16,.006,W_,lambda u,v,w,y=y,q=q:(X+w,y+v,tz+q-u),28,4)
    # golf bag on its legs, balls, tee, clubs
    def bag(x,z,a,c='#1e2023',c2='#8d9093'):
        B=at(x,z,a); s,k=math.sin(.30),math.cos(.30); T=lambda u,v,w:B(u,.05+v*k-w*s*.0+w*.12,-v*s+w)
        lathe('leather',[(0,0),(.145,.0),(.155,.05),(.15,.25),(.135,.42),(.14,.62),(.15,.84),(.158,.88),(.14,.9),(0,.86)],20,c,T,sx=1,sz=.85)
        soft('leather',(0,.24,.13),(.22,.32,.1),c2,.04,T,3); soft('leather',(0,.62,.12),(.18,.26,.07),'#3a3d41',.03,T,3); soft('leather',(.13,.45,.03),(.07,.5,.14),c2,.03,T,3)
        for q in (-1,1): bar('gloss',T(q*.09,.80,-.02),B(q*.33,.0,-.62),.016,'#101113')
        for i in range(9):
            u,w,l=-.09+.09*(i%3),-.06+.06*(i//3),random.uniform(1.02,1.24); e=T(u*1.25,l,w*1.3); bar('metal',T(u,.8,w),e,.012,'#c9cbcd'); f=T(u*1.25+.075,l+.035,w*1.3+.02)
            if i<3: g=Vector(e); soft('gloss',tuple(g+Vector((0,.03,0))),(.11,.07,.09),['#17181a','#5b5e62','#2a2c30'][i],.03,ID,3)
            else: bar('metal',e,f,.034,'#d5d7d9',h=.012)
        pipe('leather',[T(.15,.75,.02),T(.25,.6,.05),T(.24,.35,.07),T(.16,.2,.05)],.03,'#2a2c30')
    bag(-15.9,2.0,2.5)
    for x,z in ((-16.6,1.7),(-16.52,1.62),(-16.68,1.58),(-16.55,1.52),(-17.6,-1.4)): lathe('gloss',[(0,.0),(.015,.003),(.0215,.0215),(.015,.04),(0,.043)],12,'#f5f5f2',x=x,z=z)
    box('vc',-18.0,0,-2.4,-16.4,.014,-.9,'#39431c'); box('vc',-17.85,.014,-2.2,-17.75,.02,-1.1,'#dfe3d2'); lathe('gloss',[(0,.014),(.02,.014),(.012,.05),(0,.05)],8,'#d9822b',x=-15.0,z=1.6)
    tub(at(-11.9,2.7,2.6),'#d9cdb9','#e6dcca'); tub(at(-10.4,2.0,-2.3),'#d9cdb9','#e6dcca'); lathe('marble',[(0,.44),(.3,.44),(.3,.47),(0,.47)],36,'#eae5dc',x=-11.2,z=1.55); lathe('metal',[(.2,0),(.2,.015),(.03,.03),(.03,.44)],24,'#9c8a70',x=-11.2,z=1.55); plant(-9.75,3.55,1.9,'#cbbfad')
    box('oak',-13.0,0,-6.9,-9.6,.5,-6.4,'#8f6f4d');
    for k in range(6): bar('metal',(-12.6+k*.2,.5,-6.6),(-12.55+k*.2,1.45,-7.12),.014,'#c9cbcd')
    hull(x0,x1,z0,z1,h)
    # ───────── gym ─────────  windows at -x, mirror at +x
    begin('gym',8); XI,Z0,Z1,H,XM=-10.0,-14.0,12.0,5.2,-16.4; BK,B2K='#2a2f36','#434a54'
    quad('gfloor',(XM,0,Z0),(XM,0,Z1),(XI,0,Z1),(XI,0,Z0),(0,1,0),'#c98f69'); quad('gfloor',(XW-.1,0,Z0),(XW-.1,0,Z1),(XM,0,Z1),(XM,0,Z0),(0,1,0),'#83776a'); box('lamp',XM-.03,0,Z0+.02,XM,.022,Z1-.02,'#ffffff',skip='d')
    quad('wall',(XM,H,Z0),(XM,H,Z1),(XI,H,Z1),(XI,H,Z0),(0,-1,0),'#e9e4de'); hs=H-.35; quad('slat',(XW-.1,hs,Z0),(XW-.1,hs,Z1),(XM,hs,Z1),(XM,hs,Z0),(0,-1,0),'#8c8177'); quad('wall',(XM,hs,Z0),(XM,hs,Z1),(XM,H,Z1),(XM,H,Z0),(1,0,0),'#d9d2c8')
    window(Z0,-3.4,hs,(2.45,),1.33,'#8b8680'); window(-1.8,Z1,hs,(2.45,),1.38,'#8b8680')
    for z,a,b in ((-12.4,-20,-17.2),(-10.1,-19,-16.6),(-7.2,-20.4,-17.6),(-5.0,-19.2,-16.6),(.4,-20.3,-17.4),(2.9,-19.1,-16.6),(5.6,-20.4,-17.8),(8.2,-19.5,-16.7),(10.4,-20.2,-17.5)): box('lamp',a,hs-.012,z-.018,b,hs-.002,z+.018,'#ffffff')
    # pier between the windows: yellow front, slats on the sides
    Y1='#c8951c'; quad('yell',(XM-.1,0,-3.4),(XM-.1,0,-1.8),(XM-.1,H,-1.8),(XM-.1,H,-3.4),(1,0,0),Y1)
    for z,n in ((-3.4,-1),(-1.8,1)): quad('yell',(-17.0,0,z),(XM-.1,0,z),(XM-.1,H,z),(-17.0,H,z),(0,0,n),Y1); quad('slat',(XW-.1,0,z),(-17.0,0,z),(-17.0,hs,z),(XW-.1,hs,z),(0,0,n),'#8c8177')
    for z,n in ((-3.41,-1),(-1.79,1)):
        for x,a,b in ((-19.9,2.4,4.8),(-18.8,1.2,3.6),(-17.7,2.9,4.8)): box('lamp',x-.014,a,z-.004,x+.014,b,z+.004,'#ffffff')
    text('gloss','#NOEXCUSES',.50,(XM-.06,2.35,-2.78),(0,1,0),(0,0,1),'#17181a',.035)
    # end wall: broken stone plates with light behind them
    quad('glowp',(XM,0,Z1),(XI,0,Z1),(XI,H,Z1),(XM,H,Z1),(0,0,-1)); P=[(XM+(i+.5+random.uniform(-.38,.38))*(XI-XM)/6,(j+.5+random.uniform(-.38,.38))*H/5) for i in range(6) for j in range(5)]
    for i,(px,py) in enumerate(P):
        c=[(XM,0),(XI,0),(XI,H),(XM,H)]
        for j,(qx,qy) in enumerate(P):
            if i==j: continue
            nx,ny=qx-px,qy-py; L=math.hypot(nx,ny); nx/=L; ny/=L; d=nx*(px+qx)/2+ny*(py+qy)/2-.022; o=[]
            for a,b in zip(c,c[1:]+c[:1]):
                da,db=nx*a[0]+ny*a[1]-d,nx*b[0]+ny*b[1]-d
                if da<=0: o.append(a)
                if da*db<0: t=da/(da-db); o.append((a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t))
            c=o
            if len(c)<3: break
        if len(c)<3: continue
        t=random.uniform(.05,.12); g=random.choice(['#c4b6a8','#b8aa9d','#cbbdae','#bfb0a2']); faceN('plate',[(x,y,Z1-t) for x,y in c],(0,0,-1),g)
        for a,b in zip(c,c[1:]+c[:1]): faceN('plate',[(a[0],a[1],Z1-t),(b[0],b[1],Z1-t),(b[0],b[1],Z1-.03),(a[0],a[1],Z1-.03)],(b[1]-a[1],a[0]-b[0],0),g)
    FL=bpy.data.fonts.load('C:/Windows/Fonts/GOTHIC.TTF'); text('neon',"DON'T",.62,(-13.2,2.75,Z1-.16),(-1,0,0),(0,1,0),'#ffe9c4',.012,font=FL); text('neon','QUIT',.62,(-13.2,2.12,Z1-.16),(-1,0,0),(0,1,0),'#ffe9c4',.012,font=FL)
    quad('slat',(XW-.1,0,Z1),(XM,0,Z1),(XM,hs,Z1),(XW-.1,hs,Z1),(0,0,-1),'#8c8177')
    for x in (-19.8,-18.7,-17.5): box('lamp',x-.014,1.6,Z1-.006,x+.014,4.6,Z1,'#ffffff')
    quad('slat',(XW-.1,0,Z0),(XI,0,Z0),(XI,H,Z0),(XW-.1,H,Z0),(0,0,1),'#8c8177')
    # mirror wall: the mirror is an opening (0.1 to 2.5 m); rooms.js draws the mirrored room behind it.  Above it a tilted white panel with light at both edges and dark struts
    box('gloss',XI-.03,0,Z0,XI,.1,Z1,'#26282b'); quad('wall',(XI,2.5,Z0),(XI,2.5,Z1),(XI,H,Z1),(XI,H,Z0),(-1,0,0),'#e6dfd6')
    quad('wall',(XI-.32,2.55,Z0),(XI-.32,2.55,Z1),(XI-.62,4.9,Z1),(XI-.62,4.9,Z0),(-1,-.13,0),'#ebe6df'); quad('wall',(XI-.32,2.55,Z0),(XI-.32,2.55,Z1),(XI,2.5,Z1),(XI,2.5,Z0),(0,-1,0),'#d8d0c6')
    box('lamp',XI-.42,4.92,Z0+.02,XI-.38,4.95,Z1-.02,'#ffffff'); box('lamp',XI-.12,2.47,Z0+.02,XI-.09,2.495,Z1-.02,'#ffffff'); box('lamp',XI-.06,.1,Z0+.02,XI-.035,.115,Z1-.02,'#ffffff')
    pz=[(-13.6,-11.9),(-10.6,-12.4),(-10.4,-8.6),(-7.4,-9.4),(-7.0,-5.6),(-4.0,-6.2),(-3.6,-2.0),(-.6,-2.6),(.2,1.9),(3.0,1.1),(3.2,5.2),(6.4,4.6),(6.9,8.3),(9.6,7.7),(9.9,11.4)]
    for i,(a,b) in enumerate(pz):
        bar('gloss',(XI-.35,2.5,a+(b-a)*.3),(XI-.65,4.93,b),.055,'#8d8781',h=.03)
        if i%4==1: bar('gloss',(XI-.05,.1,a),(XI-.05,2.5,a+(b-a)*.3),.055,'#8d8781',h=.03)
    # hexagon lamps and light lines
    def hexa(x,z,r,c):
        p=[(x+math.cos(k*math.pi/3)*r,z+math.sin(k*math.pi/3)*r) for k in range(6)]; q=[(x+(a-x)*.86,z+(b-z)*.86) for a,b in p]
        for k in range(6): a,b,e,f=p[k],p[(k+1)%6],q[(k+1)%6],q[k]; faceN('gloss',[(a[0],H-.06,a[1]),(b[0],H-.06,b[1]),(e[0],H-.06,e[1]),(f[0],H-.06,f[1])],(0,-1,0),c); faceN('gloss',[(a[0],H,a[1]),(b[0],H,b[1]),(b[0],H-.06,b[1]),(a[0],H-.06,a[1])],((a[0]+b[0])/2-x,0,(a[1]+b[1])/2-z),c)
        faceN('lampw',[(a,H-.045,b) for a,b in q],(0,-1,0))
    for x,z,c in ((-14.9,-11.6,'#2f6f8f'),(-13.9,-9.6,'#3a3d40'),(-15.0,-8.2,'#b5603a'),(-14.2,-7.6,'#2f8f78'),(-14.7,-5.0,'#2f6f8f'),(-13.8,-3.2,'#3a3d40'),(-15.1,-1.6,'#b5603a'),(-14.3,-1.0,'#2f8f78'),(-14.8,1.6,'#2f6f8f'),(-13.9,3.4,'#3a3d40'),(-15.0,5.2,'#b5603a'),(-14.2,5.8,'#2f6f8f'),(-14.6,8.4,'#3a3d40'),(-14.0,10.2,'#2f8f78')): hexa(x,z,.36,c)
    for a,b in ((-12.9,-11.5),(-12.2,-11.9),(-11.6,-12.4)): bar('lamp',(a,H-.004,Z0+.1),(b,H-.004,Z1-.1),.028,'#ffffff',h=.008)
    # equipment
    def elliptical(T):
        disc('gloss',[(0,-.13),(.30,-.13),(.355,-.10),(.365,0),(.355,.10),(.30,.13),(0,.13)],30,BK,T,(0,.40,-.70)); disc('gloss',[(0,.131),(.24,.131),(.26,.134)],24,'#3a3f45',T,(0,.40,-.70)); disc('gloss',[(.26,-.134),(.24,-.131),(0,-.131)],24,'#3a3f45',T,(0,.40,-.70))
        for s in (-1,1): disc('metal',[(.262,s*.133),(.285,s*.133)][::s],24,'#b89a4a',T,(0,.40,-.70))
        soft('gloss',(0,.09,.05),(.14,.09,1.75),BK,.03,T,2)
        for w,l in ((-.72,.62),(.82,.56)): soft('gloss',(0,.045,w),(l,.07,.1),B2K,.03,T,2)
        for s in (-1,1):
            pipe('gloss',[(s*.2,.52-s*.12,-.66),(s*.2,.36-s*.05,-.1),(s*.2,.30,.62)],.05,B2K,T); soft('vc',(s*.2,.40-s*.06,-.10),(.15,.05,.38),'#121315',.02,T,2)
            pipe('metal',[(s*.2,.28,.64),(s*.23,.75,.70),(s*.25,1.12,.62),(s*.27,1.40,.40),(s*.25,1.58,.18),(s*.22,1.66,.08)],.042,'#5a626c',T); pipe('gloss',[(s*.268,1.43,.375),(s*.25,1.58,.18),(s*.22,1.66,.08)],.052,'#15171a',T); bar('gloss',(s*.02,.95,.78),(s*.22,.78,.70),.05,B2K,T)
        pipe('gloss',[(0,.1,.82),(0,.8,.80),(0,1.32,.60)],.085,BK,T); TC=lambda u,v,w:T(u,1.42+v*.86-w*.5,.52+v*.5+w*.86); soft('gloss',(0,.02,.03),(.44,.32,.05),B2K,.03,TC,2); box('neon',-.17,-.08,-.001,.17,.13,.004,'#1c3a4a',lambda u,v,w:TC(u,v,-w)); pipe('gloss',[(-.2,1.22,.42),(-.12,1.18,.58),(.12,1.18,.58),(.2,1.22,.42)],.035,'#15171a',T)
    def treadmill(T,k):
        soft('gloss',(0,.13,-.05),(.86,.17,1.95),BK,.05,T,2); box('belt',-.27,.216,-.98,.27,.222,.72,'#101113',T);
        for s in (-1,1): box('metal',s*.35-.055,.215,-.98,s*.35+.055,.228,.72,'#686e75',T); pipe('gloss',[(s*.42,.18,.62),(s*.41,.75,.74),(s*.37,1.18,.62)],.07,B2K,T); pipe('gloss',[(s*.41,.98,.66),(s*.40,1.02,.35),(s*.40,1.0,.05)],.045,'#565d66',T)
        soft('gloss',(0,.22,.80),(.80,.22,.34),B2K,.08,T,3); TC=lambda u,v,w:T(u,1.30+v*.9-w*.42,.60+v*.42+w*.9); soft('gloss',(0,0,.04),(.82,.36,.07),BK,.04,TC,2)
        for i in range(4): c=['#9b3b30','#2c7f8c','#c9c4b8','#3f8a50'][(i+k)%4]; box('neon',-.33+i*.168,-.12,0,-.33+i*.168+.15,.13,.004,c,lambda u,v,w:TC(u,v,-w))
        pipe('gloss',[(-.36,1.08,.46),(0,1.05,.52),(.36,1.08,.46)],.04,'#15171a',T)
    for i in range(7): elliptical(at(-18.75,-12.9+i*1.36,-math.pi/2+.0)); treadmill(at(-18.75,-.75+i*1.42,-math.pi/2),i)
    def bell(T,u,v,w,r):
        for a in (-1,1): disc('gloss',[(0,a*.05-.0),(r,a*.05),(r,a*.135),(r*.72,a*.145),(0,a*.145)][::a],12,'#17191c',lambda p,q,s,T=T,u=u,v=v,w=w:T(u+s,v+q,w+p),(0,0,0)); disc('metal',[(r*.62,a*.147),(0,a*.147)][::1],12,'#c9ccd0',lambda p,q,s,T=T,u=u,v=v,w=w:T(u+s,v+q,w+p),(0,0,0))
        bar('metal',T(u,v,w-.06),T(u,v,w+.06),.03,'#9ea3a8')
    for i in range(3):
        T=at(-10.62,-12.7+i*2.35,-math.pi/2)
        for s in (-1,1): bar('gloss',(s*1.05,0,.24),(s*1.05,.98,-.14),.07,BK,T); bar('gloss',(s*1.05,.03,-.2),(s*1.05,.03,.34),.07,BK,T)
        for j,(v,w) in enumerate(((.30,.16),(.60,.03),(.90,-.10))):
            for d in (-.09,.09): bar('gloss',(-1.05,v-d*.3,w+d),(1.05,v-d*.3,w+d),.05,B2K,T)
            for q in range(8-j*0): bell(T,-.92+q*.263,v+.115,w,.075+.012*(2-j))
    def pad(T,c,sz,col='#23262a'): soft('leather',c,sz,col,.035,T,3)
    def bench(T,ang=.85):
        bar('gloss',(0,.16,-.62),(0,.16,.62),.07,B2K,T)
        for w,l in ((-.62,.5),(.62,.5)): bar('gloss',(-l/2,.04,w),(l/2,.04,w),.07,B2K,T); bar('gloss',(0,.04,w),(0,.18,w),.07,B2K,T)
        bar('gloss',(0,.16,-.1),(0,.42,-.05),.07,B2K,T); pad(T,(0,.45,-.38),(.28,.07,.42)); c,s=math.cos(ang),math.sin(ang); TB=lambda u,v,w:T(u,.45+w*s+v*c,-.12+w*c-v*s); pad(TB,(0,0,.44),(.28,.07,.84)); bar('gloss',TB(0,-.04,.5),T(0,.18,.42),.05,B2K)
    for x,z,a in ((-12.6,-12.0,.5),(-12.7,-9.9,.35),(-12.5,-7.7,.6)): bench(at(x,z,a+math.pi/2))
    def machine(T,k):
        for s in (-1,1): bar('gloss',(s*.32,0,-.42),(s*.32,2.05,-.42),.07,BK,T); bar('gloss',(s*.32,.04,-.5),(s*.32,.04,.75),.07,BK,T)
        for v in (2.05,.04): bar('gloss',(-.36,v,-.42),(.36,v,-.42),.08,BK,T)
        for i in range(14): box('gloss',-.17,.12+i*.062,-.52,.17,.12+i*.062+.056,-.32,'#30353b' if i%2 else '#24282d',T)
        for s in (-1,1): bar('metal',(s*.1,.1,-.42),(s*.1,2.0,-.42),.018,'#b5babf',T)
        soft('gloss',(0,1.2,-.56),(.66,1.75,.05),B2K,.02,T,2); bar('gloss',(0,.05,.0),(0,.46,.15),.08,B2K,T); pad(T,(0,.5,.22),(.40,.09,.42),['#2a2d32','#7a3b28','#2a2d32'][k%3])
        TB=lambda u,v,w:T(u,.60+v,-.04+w-v*.18); pad(TB,(0,.36,0),(.36,.72,.09),['#2a2d32','#7a3b28','#2a2d32'][k%3])
        disc('gloss',[(0,-.02),(.11,-.02),(.11,.02),(0,.02)],16,'#44484d',T,(0,1.92,-.30))
        if k%3==0:
            for s in (-1,1): pipe('gloss',[(s*.32,1.75,-.38),(s*.50,1.55,.05),(s*.52,1.05,.35),(s*.36,1.02,.52)],.055,'#596069',T); pipe('vc',[(s*.42,1.03,.45),(s*.30,1.02,.56)],.07,'#101113',T)
        elif k%3==1:
            bar('gloss',(0,2.02,-.4),(0,2.10,.35),.08,BK,T); pipe('metal',[(-.6,1.72,.30),(-.45,1.84,.32),(.45,1.84,.32),(.6,1.72,.30)],.04,'#aab0b6',T); bar('metal',(0,1.84,.32),(0,2.08,.33),.012,'#aab0b6',T)
        else:
            for s in (-1,1): bar('gloss',(s*.26,.52,.3),(s*.26,.30,.72),.06,'#596069',T); pipe('vc',[(s*.05,.22,.72),(s*.36,.22,.72)],.12,'#101113',T); pipe('gloss',[(s*.3,.62,.12),(s*.36,.70,.28)],.045,'#101113',T)
    for i in range(6): machine(at(-11.15,-4.6+i*2.15,-math.pi/2+(.12 if i%2 else -.1)),i)
    for i in range(3): bar('gloss',(-15.7+i*.0,.0,8.9+i*.8),(-15.7,1.5,8.9+i*.8),.05,BK); lathe('leather',[(0,.0),(.16,.02),(.17,.1),(.17,.9),(.12,1.0),(0,1.02)],18,['#22252a','#c8951c','#22252a'][i],x=-15.7,z=8.9+i*.8)
    lathe('gloss',[(0,.0),(.2,.05),(.325,.32),(.2,.59),(0,.65)],22,'#2f8f78',x=-14.6,z=11.1); plant(-10.7,11.2,2.1); plant(-20.2,-3.9,1.6); plant(-20.1,11.4,2.2)
    hull(XW-.1,XI,Z0,Z1,H,True,'#8a857f')
    # ───────── billiards ─────────  windows at -x, "GAME ON" at -z, ball wall at +z
    begin('pool',16); XI,Z0,Z1,H=-9.2,-5.4,5.4,4.1; WL='#c4b6a2'; DW='#5a5148'
    quad('plank',(XW-.1,0,Z0),(XW-.1,0,Z1),(XI,0,Z1),(XI,0,Z0),(0,1,0),'#b09a83'); quad('wall',(XW-.1,H,Z0),(XW-.1,H,Z1),(XI,H,Z1),(XI,H,Z0),(0,-1,0),'#e4ded5')
    window(Z0,Z1,H-.55,(2.55,),1.8,'#2c2f33'); quad('wall',(XW+.03,H-.55,Z0),(XW+.03,H-.55,Z1),(XW+.03,H,Z1),(XW+.03,H,Z0),(1,0,0),'#dfd8ce')
    box('wall',XW+.02,0,-2.0,XW+1.15,H,-.75,DW,skip='td'); quad('wall',(XI,0,Z0),(XI,0,Z1),(XI,H,Z1),(XI,H,Z0),(-1,0,0),WL); quad('wall',(XW-.1,0,Z0),(XI,0,Z0),(XI,H,Z0),(XW-.1,H,Z0),(0,0,1),WL); quad('wall',(XW-.1,0,Z1),(XI,0,Z1),(XI,H,Z1),(XW-.1,H,Z1),(0,0,-1),DW)
    for z in (Z0+.012,Z1-.012): box('gloss',XW,0,z-.012,XI,.1,z+.012,'#e9e3da')
    # dark panel with a slanted, lit edge
    q=[(-13.9,0),(-9.25,0),(-9.25,H),(-16.6,H)]; faceN('wall',[(x,y,Z0+.09) for x,y in q],(0,0,1),'#4f463e')
    for a,b in ((q[0],q[3]),): faceN('wall',[(a[0],a[1],Z0+.09),(b[0],b[1],Z0+.09),(b[0],b[1],Z0+.045),(a[0],a[1],Z0+.045)],(-1,-.5,0),'#4f463e'); bar('lamp',(a[0]-.03,a[1]+.1,Z0+.03),(b[0]-.03,b[1],Z0+.03),.03,'#ffffff')
    for b,y in (('GAME',1.95),('ON',1.42)): text('neon',b,.50,(-12.3,y,Z0+.13),(1,0,0),(0,1,0),'#9a9284',.03)
    def fan(x,y,z,n,c,w=.05):                            # little wall light shining up and down
        box('gloss',x-.045,y-.025,min(z,z+n*.07),x+.045,y+.025,max(z,z+n*.07),'#d9cfc0'); box('dot',x-.03,y+.026,min(z+n*.015,z+n*.055),x+.03,y+.030,max(z+n*.015,z+n*.055),'#ffffff'); box('dot',x-.03,y-.030,min(z+n*.015,z+n*.055),x+.03,y-.026,max(z+n*.015,z+n*.055),'#ffffff')
    for i,(x,y) in enumerate(((-18.9,1.7),(-18.4,1.95),(-17.9,1.7),(-17.4,1.95),(-18.4,1.45),(-17.9,2.2),(-17.4,1.45),(-16.9,1.7))): fan(x,y,Z0,1,0)
    BALL=['#e0b52a','#23479b','#c03027','#5b2f77','#d9702a','#2f7a45','#7a2430','#17181a','#e0b52a','#23479b','#c03027','#5b2f77','#d9702a','#2f7a45','#7a2430']
    def ball(x,y,z,r,c,m='gloss'): lathe(m,[(0,-r),(r*.5,-r*.866),(r*.866,-r*.5),(r,0),(r*.866,r*.5),(r*.5,r*.866),(0,r)],14,c,lambda u,v,w:(x+u,y+v,z+w))
    for i,(x,y) in enumerate(((-18.8,3.2),(-18.0,2.55),(-17.2,3.0),(-16.5,2.1),(-15.7,3.3),(-15.2,1.5),(-14.6,2.5),(-13.9,1.9),(-13.2,3.1),(-12.6,1.35),(-12.0,2.5),(-11.2,3.2),(-10.8,1.8),(-16.9,1.2),(-10.1,2.6))): ball(x,y,Z1-.10,.085,BALL[i]); box('dot',x-.05,y-.135,Z1-.05,x+.05,y-.128,Z1-.02,'#ffffff'); bar('metal',(x,y-.12,Z1-.06),(x,y-.12,Z1),.03,'#b59a6a')
    def cue(a,b):
        a,b=Vector(a),Vector(b); m=a.lerp(b,.30); n=a.lerp(b,.985); pipe('gloss',[a,m],.030,'#2a1a12'); pipe('gloss',[m,n],.021,'#d9b27a'); pipe('vc',[n,b],.015,'#e9f0f2')
    cue((-17.4,.6,Z1-.08),(-16.6,1.95,Z1-.08)); cue((-14.9,3.4,Z1-.08),(-13.4,3.55,Z1-.08)); cue((-12.2,.55,Z1-.08),(-11.6,2.0,Z1-.08))
    # neon sign on the column
    X=XW+1.165; zc=-1.375; text('neon','BILLIARD',.20,(X,2.32,zc),(0,0,-1),(0,1,0),'#6fb4ff',.006)
    for a,b in (((.42,2.24),(0,1.45)),((-.42,2.24),(0,1.45)),((-.42,2.24),(.42,2.24))): bar('neon',(X,a[1],zc+a[0]),(X,b[1],zc+b[0]),.016,'#ff6a5a')
    for u,v,c in ((-.2,2.12,'#ffd24a'),(0,2.12,'#6fe08a'),(.2,2.12,'#ff6a5a'),(-.1,1.94,'#6fb4ff'),(.1,1.94,'#ffd24a'),(0,1.76,'#ffffff')): ring('neon',.075,.007,c,lambda a,b,w,u=u,v=v:(X+w,v+b,zc-u-a),20,4)
    # ceiling triangle of dark slats with light lines
    tri=[(-18.6,-4.6),(-10.0,-4.6),(-12.2,4.8)]; faceN('vc',[(x,H-.02,z) for x,z in tri],(0,-1,0),'#17140f'); z=-4.5
    def span(z):
        r=[]
        for a,b in zip(tri,tri[1:]+tri[:1]):
            if (a[1]-z)*(b[1]-z)<0: t=(z-a[1])/(b[1]-a[1]); r.append(a[0]+(b[0]-a[0])*t)
        return sorted(r)
    while z<4.7:
        s=span(z)
        if len(s)>1: box('oak',s[0],H-.16,z-.028,s[1],H-.03,z+.028,'#4a3b2e')
        z+=.13
    for a,b in zip(tri,tri[1:]+tri[:1]): bar('lamp',(a[0],H-.165,a[1]),(b[0],H-.165,b[1]),.035,'#ffffff')
    bar('lamp',(-14.4,H-.17,-4.6),(-12.2,H-.17,4.8),.035,'#ffffff')
    # tables: cream frame, brown cloth, twisted stack of slabs
    CR='#dcc79c'
    def table(cx,cz,a):
        T=at(cx,cz,a); L,W2=1.42,.80
        for i,(l,w,r) in enumerate(((1.15,.92,0),(1.02,.80,-.10),(.92,.72,.06),(.84,.62,-.14),(.78,.58,.05),(.90,.60,-.08),(1.15,.72,.0))): TT=at(cx,cz,a+r); box('gloss',-l*.72,.02+i*.085,-w*.5,l*.72,.02+i*.085+.075,w*.5,['#5b4630',CR][i%2],TT)
        box('gloss',-L,.62,-W2,L,.86,W2,CR,T,skip='t'); box('gloss',-L-.004,.735,-W2-.004,L+.004,.75,W2+.004,'#7a6240',T,skip='td')
        cl=[(-L+.16,-W2+.16),(L-.16,W2-.16)]; box('cloth',cl[0][0],.80,cl[0][1],cl[1][0],.832,cl[1][1],'#7d5a48',T)
        for s in (-1,1):
            box('gloss',-L,.86,s*W2-(.13 if s>0 else 0),L,.885,s*W2+(.13 if s<0 else 0),CR,T); u0,u1=sorted((s*L,s*(L-.13))); box('gloss',u0,.86,-W2+.13,u1,.885,W2-.13,CR,T)
            for q in (-1,1): u0,u1=sorted((q*.07,q*(L-.22))); w0,w1=sorted((s*(W2-.13),s*(W2-.18))); box('cloth',u0,.832,w0,u1,.873,w1,'#6d4b3b',T)
            u0,u1=sorted((s*(L-.13),s*(L-.18))); box('cloth',u0,.832,-W2+.22,u1,.873,W2-.22,'#6d4b3b',T)
        for u in (-1,0,1):
            for s in (-1,1): lathe('vc',[(.062,.833),(.058,.876),(.066,.8865),(.074,.8866)] if u else [(.05,.833),(.05,.876),(.058,.8865),(.066,.8866)],14,'#0c0a09',T,x=u*(L-.14),z=s*(W2-.14 if u else W2-.125))
        k=0; r=.0286
        for i in range(5):
            for j in range(i+1): ball(*T(-.55-i*r*1.75,.832+r,(j-i/2)*2*r*1.01),r,BALL[(k*7)%15]); k+=1
        for s in (-1,1): bar('gloss',T(-.51,.842,0),T(-.55-5.2*r*1.75,.842,s*.175),.014,'#1a120c');
        bar('gloss',T(-.55-5.2*r*1.75,.842,-.175),T(-.55-5.2*r*1.75,.842,.175),.014,'#1a120c'); ball(*T(.75,.832+r,.12),r,'#f3f0e8'); cue(T(-.2,.90,.86),T(.65,.868,-.35)); cue(T(1.35,.90,-.2),T(-.05,.852,.22))
    table(-13.2,.5,math.pi/2+.05); table(-16.7,-.4,math.pi/2-.03)
    def pend(cx,cz):
        for dz,dy,l in ((-.25,2.35,1.25),(.35,2.18,1.35)): bar('lamp',(cx+dz*.4,dy,cz-l*.5+dz),(cx+dz*.4,dy,cz+l*.5+dz),.03,'#ffffff',h=.03); bar('gloss',(cx+dz*.4,dy+.026,cz-l*.5+dz),(cx+dz*.4,dy+.026,cz+l*.5+dz),.034,'#d9c9a5',h=.02); [bar('gloss',(cx+dz*.4,dy,cz+q*l*.35+dz),(cx+dz*.4,H,cz+q*l*.35+dz),.007,'#1a1815') for q in (-1,1)]
        for r,dz,dy in ((.27,.12,2.42),(.17,.48,2.62)): ring('lamp',r,.018,'#ffffff',lambda u,v,w,dz=dz,dy=dy:(cx+w-.02,dy+v,cz+dz+u),36,5); bar('gloss',(cx-.02,dy+r,cz+dz),(cx-.02,H,cz+dz),.007,'#1a1815')
        for q,y in ((-.6,2.55),(-.45,2.75)): lathe('gloss',[(0,y),(.022,y),(.022,y+.28),(0,y+.28)],10,'#17140f',x=cx+.1,z=cz+q); bar('gloss',(cx+.1,y+.28,cz+q),(cx+.1,H,cz+q),.007,'#1a1815'); lathe('lamp',[(0,y-.004),(.018,y-.004)],10,'#ffffff',x=cx+.1,z=cz+q)
    pend(-13.2,.5); pend(-16.7,-.4)
    BR,BR2='#5b3a30','#6d463a'; tub(at(-19.3,2.6,1.9),BR,BR2); tub(at(-19.4,4.4,1.3),BR,BR2); tub(at(-19.2,-3.6,1.2),BR,BR2); tub(at(-18.2,-4.6,.5),BR,BR2)
    x,z=-18.6,3.55; ring('metal',.27,.008,'#b9b2a6',lambda u,v,w:(x+u,.46+w,z+v),32,4); ring('metal',.2,.008,'#b9b2a6',lambda u,v,w:(x+u,.01+w,z+v),28,4); lathe('glassy',[(0,.462),(.27,.462)],30,'#dfe9ec',x=x,z=z)
    for k in range(10): a=k*.628; bar('metal',(x+math.cos(a)*.2,.01,z+math.sin(a)*.2),(x+math.cos(a+.5)*.26,.46,z+math.sin(a+.5)*.26),.008,'#b9b2a6')
    plant(x,z,.42,'#8a6a45',22,.42,.14); plant(-19.9,-.1,2.0,'#7a5a40',90); plant(-20.2,-2.6,1.5,'#7a5a40')
    for x in (-19.2,-10.2):
        for z in (-3.4,3.4): lathe('gloss',[(.05,H-.12),(.05,H)],12,'#e8e4dc',x=x,z=z); spot(x,H-.12,z,18,120)
    for z in (-1.6,2.6): spot(-13.2,H-.18,z,20,120,body=False); spot(-16.7,H-.18,z-1,20,120,body=False)
    hull(XW-.1,XI,Z0,Z1,H,True)
else:
    # ───────── stone bath ─────────  seen towards +z
    begin('bath',0); CX,HW,Z0,Z1,H=-16,2.15,-2.6,2.7,3.3; a,b=CX-HW,CX+HW; TV='#b9ae9e'; MW='#ece6dc'; BL='#2f6288'
    quad('marble',(a,0,Z0),(a,0,Z1),(b,0,Z1),(b,0,Z0),(0,1,0),MW)
    for x0,x1,z0,z1 in ((CX-.95,CX+.95,.95,1.2),(CX-.95,CX+.95,-1.7,-1.45),(CX-.95,CX-.7,-1.45,.95),(CX+.7,CX+.95,-1.45,.95)): quad('azul',(x0,.003,z0),(x0,.003,z1),(x1,.003,z1),(x1,.003,z0),(0,1,0),BL)
    quad('trav',(a,0,Z0),(a,0,Z1),(a,H,Z1),(a,H,Z0),(1,0,0),TV); quad('trav',(b,0,Z0),(b,0,Z1),(b,H,Z1),(b,H,Z0),(-1,0,0),TV)
    for x0,x1 in ((a,CX-.42),(CX+.42,b)): quad('trav',(x0,0,Z1),(x1,0,Z1),(x1,H,Z1),(x0,H,Z1),(0,0,-1),TV)
    quad('azul',(CX-.42,0,Z1+.16),(CX+.42,0,Z1+.16),(CX+.42,H,Z1+.16),(CX-.42,H,Z1+.16),(0,0,-1),BL)
    for s in (-1,1): quad('trav',(CX+s*.42,0,Z1),(CX+s*.42,0,Z1+.16),(CX+s*.42,H,Z1+.16),(CX+s*.42,H,Z1),(-s,0,0),'#8d775a'); x0,x1=sorted((CX+s*.42,CX+s*.53)); box('trav',x0,0,Z1-.05,x1,H,Z1,'#9c8462'); bar('metal',(CX+s*.535,.5,Z1-.03),(CX+s*.535,H,Z1-.03),.02,'#a08a62')
    # entrance side behind the camera
    quad('trav',(a,0,Z0),(b,0,Z0),(b,H,Z0),(a,H,Z0),(0,0,1),TV); box('glassy',CX-.5,0,Z0+.03,CX+.5,2.3,Z0+.05,'#dfe9ec'); box('vc',CX-.55,0,Z0+.001,CX+.55,2.36,Z0+.02,'#3a322a')
    # lowered ceiling with a light well over the marble
    quad('trav',(a,H,Z0),(a,H,Z1+.2),(b,H,Z1+.2),(b,H,Z0),(0,-1,0),'#9a8a74')
    for x0,x1 in ((a,CX-.75),(CX+.75,b)): box('trav',x0,H-.32,Z0,x1,H,Z1-.0,'#a89880',skip='t')
    for s in (-1,1): box('lamp',CX+s*.78-.012,H-.05,Z0+.1,CX+s*.78+.012,H-.03,Z1-.1,'#ffffff')
    for s in (-1,1): spot(CX+s*.62,H,Z1-.16,26,58,.05); spot(CX+s*1.4,H-.32,Z1-.35,13,80,.05); spot(CX+s*1.4,H-.32,0,11,110,.05); spot(CX+s*1.4,H-.32,-1.6,9,110,.05)
    spot(CX,H,Z1-.02,30,46,.05); spot(CX,H,-.6,18,100,.06)
    # benches: marble on a light joint
    def slab(x0,z0,x1,z1,y=.52,s=.14): box('marble',x0,y-s,z0,x1,y,z1,MW)
    for s in (-1,1):
        x0,x1=sorted((CX+s*HW,CX+s*1.32)); slab(x0,Z0+.9,x1,Z1-.72,.46); x2,x3=sorted((CX+s*HW,CX+s*1.42)); box('marble',x2,0,Z0+.98,x3,.32,Z1-.72,'#e4dccf'); box('lamp',CX+s*1.395-.012,.295,Z0+1.0,CX+s*1.395+.012,.312,Z1-.74,'#ffffff')
        x0,x1=sorted((CX+s*HW,CX+s*.53)); slab(x0,Z1-.70,x1,Z1,.62,.18); x2,x3=sorted((CX+s*HW,CX+s*.6)); box('marble',x2,0,Z1-.60,x3,.44,Z1,'#e4dccf'); x4,x5=sorted((CX+s*1.3,CX+s*.62)); box('lamp',x4,.415,Z1-.625,x5,.435,Z1-.605,'#ffffff'); x6,x7=sorted((CX+s*.42,CX+s*.6)); box('trav',x6,0,Z1-.72,x7,.62,Z1,'#a08562')
    box('azul',CX-.42,0,Z1-.86,CX+.42,.70,Z1+.15,BL)
    # bowl with a softly folded rim, spout, falling water
    n=40; yb=.70; bz=Z1-.42; pr=[(.05,0),(.13,.004),(.24,.07),(.305,.17),(.325,.235),(.312,.236),(.285,.17),(.22,.085),(.1,.045),(0,.04)]
    for i in range(len(pr)-1):
        for k in range(n):
            f=lambda j,t:(CX+math.cos(t)*pr[j][0]*(1+.018*math.cos(t*10)*(pr[j][1]/.236)),yb+pr[j][1]+.006*math.cos(t*10)*(pr[j][1]/.236)**3,bz+math.sin(t)*pr[j][0]*(1+.018*math.cos(t*10)*(pr[j][1]/.236)))
            t0,t1=k*2*math.pi/n,(k+1)*2*math.pi/n; q=[f(i,t0),f(i+1,t0),f(i+1,t1),f(i,t1)]; face('gloss',q if pr[i+1][0]>1e-4 else q[:2]+q[3:],'#f6f3ee')
    lathe('pool',[(0,yb+.155),(.272,yb+.155)],36,'#9fc4cf',x=CX,z=bz); box('metal',CX-.032,1.18,bz-.012,CX+.032,H,bz+.012,'#d8cdbb'); lathe('water',[(.017,yb+.155),(.014,yb+.32),(.02,1.18)],12,'#ffffff',x=CX,z=bz)
    box('gloss',CX+.2,1.16,Z1+.12,CX+.28,1.24,Z1+.155,'#efece6'); lathe('metal',[(0,0),(.026,0),(.026,.04),(0,.045)],14,'#cfc6b6',lambda u,v,w:(CX+.24+u,1.2+w,Z1+.12-v))
    for s in (-1,1):
        for k,(l,w,c) in enumerate(((.44,.32,'#8f8478'),(.43,.31,'#d8cbbb'),(.42,.30,'#e9dfd2'))): soft('fabric',(CX+s*1.35+.006*k,.655+k*.062,Z1-.33+.004*k),(l,.058,w),c,.027,at(0,0,0),4,.006)
    lathe('gloss',[(0,.46),(.045,.46),(.05,.5),(.045,.62),(.02,.65),(.02,.69),(0,.69)],18,'#5d7f93',x=CX-1.72,z=.6); lathe('gloss',[(0,.46),(.05,.46),(.055,.54),(.05,.55),(0,.545)],18,'#d9cbb6',x=CX-1.72,z=.42)
    hull(a,b,Z0,Z1+.2,H)
    # ───────── sauna ─────────
    begin('sauna',6); CX,HW,Z0,Z1,H=-16,2.75,-3.2,3.0,3.05; a,b=CX-HW,CX+HW; WD,WD2,DB='#d6b487','#bf9566','#7a4c2b'; DR=(-2.98,-2.02)
    for q,n in ((((a,Z0),(a,Z1)),(1,0,0)),(((b,Z0),(b,Z1)),(-1,0,0)),(((a,Z1),(b,Z1)),(0,0,-1)),(((a,Z0),(b,Z0)),(0,0,1))):
        (xa,za),(xb,zb)=q; quad('reed',(xa,1.50,za),(xb,1.50,zb),(xb,H,zb),(xa,H,za),n,WD); quad('cedar',(xa,0,za),(xb,0,zb),(xb,1.36,zb),(xa,1.36,za),n,WD)
        for (xa,za),(xb,zb) in ([((a,Z0),(a,DR[0]-.08)),((a,DR[1]+.08),(a,Z1))] if n[0]==1 else [q]):
          o=Vector(n)*.09; box('cedar',min(xa,xb,xa+o.x,xb+o.x),1.28,min(za,zb,za+o.z,zb+o.z),max(xa,xb,xa+o.x,xb+o.x),1.58,max(za,zb,za+o.z,zb+o.z),DB)
          for y0,y1 in ((1.585,1.60),(1.258,1.273)): o1=Vector(n)*.02; o2=Vector(n)*.05; box('lamph',min(xa+o1.x,xb+o2.x,xb+o1.x),y0,min(za+o1.z,zb+o2.z,zb+o1.z),max(xa+o1.x,xb+o2.x,xb+o1.x),y1,max(za+o1.z,zb+o2.z,zb+o1.z),'#ffffff')
    # door in the left wall, on the free floor in front of the bench: dark frame, boarded leaf with a smoked glass pane, wooden bar handle, a line of light above
    d0,d1,dh=DR[0],DR[1],2.12; zc=(d0+d1)/2; D2='#b57f4c'
    for z0,z1 in ((d0-.08,d0),(d1,d1+.08)): box('cedar',a,0,z0,a+.12,dh+.08,z1,DB)
    box('cedar',a,dh,d0,a+.12,dh+.08,d1,DB); box('lamph',a+.02,dh+.085,d0-.06,a+.05,dh+.10,d1+.06,'#ffffff'); box('vc',a,0,d0,a+.03,.012,d1,'#2a1a10')
    for z0,z1 in ((d0+.006,zc-.13),(zc+.13,d1-.006)): box('cedar',a,.012,z0,a+.055,dh-.006,z1,D2); quad('staves',(a+.056,.012,z0+.006),(a+.056,.012,z1-.006),(a+.056,dh-.01,z1-.006),(a+.056,dh-.01,z0+.006),(1,0,0),D2)
    box('cedar',a,.012,zc-.13,a+.055,.42,zc+.13,D2); box('cedar',a,1.92,zc-.13,a+.055,dh-.006,zc+.13,D2); box('gloss',a+.01,.42,zc-.13,a+.03,1.92,zc+.13,'#1b1410')
    for z in (zc-.13,zc+.118): box('cedar',a+.03,.42,z,a+.062,1.92,z+.012,DB)
    for y in (.42,1.908): box('cedar',a+.03,y,zc-.13,a+.062,y+.012,zc+.13,DB)
    pipe('cedar',[(a+.125,.78,d1-.10),(a+.125,1.52,d1-.10)],.036,'#6b4426',n=12)
    for y in (.90,1.40): pipe('metal',[(a+.05,y,d1-.10),(a+.125,y,d1-.10)],.016,'#6e5a3e')
    for y in (.28,1.06,1.84): box('metal',a+.05,y,d0-.012,a+.068,y+.10,d0+.018,'#6e5a3e')
    g=.22; quad('boards',(a+g,H-.12,Z0+g),(a+g,H-.12,Z1-g),(b-g,H-.12,Z1-g),(b-g,H-.12,Z0+g),(0,-1,0),WD2); quad('cedar',(a,H,Z0),(a,H,Z1),(b,H,Z1),(b,H,Z0),(0,-1,0),WD)
    for p,q in (((a+g,Z0+g),(a+g,Z1-g)),((b-g,Z0+g),(b-g,Z1-g)),((a+g,Z1-g),(b-g,Z1-g)),((a+g,Z0+g),(b-g,Z0+g))): faceN('cedar',[(p[0],H-.12,p[1]),(q[0],H-.12,q[1]),(q[0],H-.05,q[1]),(p[0],H-.05,p[1])],((p[0]+q[0])/2-CX,0,(p[1]+q[1])/2-(Z0+Z1)/2),WD2); bar('lamph',(p[0]+(.05 if p[0]<CX else -.05)*(p[0]==q[0]),H-.03,p[1]+(-.0)),(q[0]+(.05 if p[0]<CX else -.05)*(p[0]==q[0]),H-.03,q[1]),.02,'#ffffff')
    for k in range(120):
        x,z=random.uniform(a+.4,b-.4),random.uniform(Z0+.4,Z1-.4); r=random.choice([.008,.010,.012,.018]); lathe('stars',[(r,H-.122),(0,H-.123)],8,'#ffffff',x=x,z=z)
    # curved bench along three walls: inner edge as a path, top of long slats, boarded front
    def path(d,R=.62):                                  # d: distance of the edge from the walls (left deeper, as in the picture)
        L,Rr,B=d; p=[(a+L,Z0+1.9)]
        for c,s0 in (((a+L+R,Z1-B-R),math.pi),((b-Rr-R,Z1-B-R),math.pi/2)): p+=[(c[0]+math.cos(s0-t*math.pi/2/10)*R,c[1]+math.sin(s0-t*math.pi/2/10)*R) for t in range(11)]
        return p+[(b-Rr,Z0+.6)]
    def dense(p):                                       # same number of points on every path
        q=[]
        for (x0,z0),(x1,z1) in zip(p,p[1:]): m=8 if math.hypot(x1-x0,z1-z0)>.4 else 1; q+=[(x0+(x1-x0)*t/m,z0+(z1-z0)*t/m) for t in range(m)]
        return q+[p[-1]]
    yt=.50; rows=9; full=(1.15,.82,.80); E=[]
    for r in range(rows+1): t=r/rows; E.append(dense(path([max(v*(1-t),.012) for v in full],max(.62*(1-t),.03)+.0)))
    for r in range(rows):
        A_,B_=E[r],E[r+1]
        for i in range(len(A_)-1):
            q=[A_[i],A_[i+1],B_[i+1],B_[i]]; m=lambda p,o,f:(p[0]+(o[0]-p[0])*f,p[1]+(o[1]-p[1])*f); f=.94
            faceN('cedar',[(q[0][0],yt,q[0][1]),(q[1][0],yt,q[1][1]),(*[m(q[1],q[2],f)[0]],yt,m(q[1],q[2],f)[1]),(m(q[0],q[3],f)[0],yt,m(q[0],q[3],f)[1])],(0,1,0),['#c08d58','#b88350','#c69460'][r%3]); faceN('vc',[(q[0][0],yt-.012,q[0][1]),(q[1][0],yt-.012,q[1][1]),(q[2][0],yt-.012,q[2][1]),(q[3][0],yt-.012,q[3][1])],(0,1,0),'#4a2c17')
    ed=E[0]; inn=dense(path((full[0]-.06,full[1]-.06,full[2]-.06),.56))
    for i in range(len(ed)-1):
        (x0,z0),(x1,z1)=ed[i],ed[i+1]; n=(z1-z0,0,-(x1-x0)); n=n if Vector(n).dot(Vector((CX-x0,0,-.4-z0)))>0 else (-n[0],0,-n[2]); faceN('cedar',[(x0,yt-.06,z0),(x1,yt-.06,z1),(x1,yt,z1),(x0,yt,z0)],n,'#c9975f'); (u0,w0),(u1,w1)=inn[i],inn[i+1]; faceN('staves',[(u0,0,w0),(u1,0,w1),(u1,yt-.06,w1),(u0,yt-.06,w0)],n,'#b57f4c'); faceN('cedar',[(x0,yt-.06,z0),(x1,yt-.06,z1),(u1,yt-.06,w1),(u0,yt-.06,w0)],(0,-1,0),'#8a5c34')
    for (xa,xb,z) in ((a,a+full[0]-.06,Z0+1.9),(b-full[1]+.06,b,Z0+.6)): faceN('staves',[(xa,0,z),(xb,0,z),(xb,yt,z),(xa,yt,z)],(0,0,-1),'#b57f4c')
    # floor with the plunge pool: rounded opening, wooden rim, dark water
    px,pz,pw,pd,R=CX-.1,-.75,1.15,.85,.30; N_=10; C_=[(px+sx*(pw-R)+math.cos(s0+t*math.pi/2/N_)*R,pz+sz*(pd-R)+math.sin(s0+t*math.pi/2/N_)*R) for sx,sz,s0 in ((1,1,0),(-1,1,math.pi/2),(-1,-1,math.pi),(1,-1,1.5*math.pi)) for t in range(N_+1)]
    def grow(d): return [(px+(x-px)*(1+d/pw),pz+(z-pz)*(1+d/pd)) for x,z in C_]
    n=len(C_); g0,g1=grow(.0),grow(.20); X0,X1,Y0,Y1=min(p[0] for p in g1),max(p[0] for p in g1),min(p[1] for p in g1),max(p[1] for p in g1); FC='#a87444'
    for x0,x1,z0,z1 in ((a,X0,Z0,Z1),(X1,b,Z0,Z1),(X0,X1,Z0,Y0),(X0,X1,Y1,Z1)): quad('boards',(x0,0,z0),(x0,0,z1),(x1,0,z1),(x1,0,z0),(0,1,0),FC)
    for q,(x,z) in enumerate(((X1,Y1),(X0,Y1),(X0,Y0),(X1,Y0))):
        for t in range(N_): u,w=g1[q*(N_+1)+t],g1[q*(N_+1)+t+1]; faceN('boards',[(x,0,z),(u[0],0,u[1]),(w[0],0,w[1])],(0,1,0),FC)
    for i in range(n):
        j=(i+1)%n
        out=(g1[i][0]-px,0,g1[i][1]-pz); faceN('cedar',[(g1[i][0],0,g1[i][1]),(g1[j][0],0,g1[j][1]),(g1[j][0],.09,g1[j][1]),(g1[i][0],.09,g1[i][1])],out,'#c08d58'); faceN('cedar',[(g1[i][0],.09,g1[i][1]),(g1[j][0],.09,g1[j][1]),(g0[j][0],.09,g0[j][1]),(g0[i][0],.09,g0[i][1])],(0,1,0),'#c9975f'); faceN('cedar',[(g0[i][0],.09,g0[i][1]),(g0[j][0],.09,g0[j][1]),(g0[j][0],-.5,g0[j][1]),(g0[i][0],-.5,g0[i][1])],(-out[0],0,-out[2]),'#6b4426')
    faceN('pool',[(x,-.06,z) for x,z in g0],(0,1,0),'#1c2222')
    # bucket with stones, ladle
    bx,bz=a+1.75,1.35
    for k in range(18):
        t0,t1=k*2*math.pi/18,(k+.94)*2*math.pi/18; hh=.36+(.12 if k in (2,11) else 0); q=lambda r,y,t:(bx+math.cos(t)*r,y,bz+math.sin(t)*r); m=(t0+t1)/2; c=random.choice(['#c08a55','#b57f4c','#a8733f'])
        for f,n in (([q(.21,0,t0),q(.21,0,t1),q(.25,hh,t1),q(.25,hh,t0)],(math.cos(m),0,math.sin(m))),([q(.185,.02,t0),q(.185,.02,t1),q(.225,hh,t1),q(.225,hh,t0)],(-math.cos(m),0,-math.sin(m))),([q(.25,hh,t0),q(.25,hh,t1),q(.225,hh,t1),q(.225,hh,t0)],(0,1,0))): faceN('cedar',f,n,c)
    for y,r in ((.07,.222),(.27,.245)): lathe('metal',[(r,y),(r+.004,y),(r+.007,y+.028),(r+.003,y+.028)],24,'#6e5a3e',x=bx,z=bz)
    pipe('cedar',[(bx+.23*math.cos(.87),.44,bz+.23*math.sin(.87)),(bx+.23*math.cos(4.01),.44,bz+.23*math.sin(4.01))],.028,'#8a5c34')
    for k in range(22): t=random.uniform(0,6.28); r=random.uniform(0,.16); s=random.uniform(.035,.06); o=Vector((bx+math.cos(t)*r,.27+random.uniform(0,.07),bz+math.sin(t)*r)); e=random.uniform(.6,1); lathe('vc',[(0,-s*e),(s*.8,-s*.6*e),(s,0),(s*.7,s*.65*e),(0,s*e)],9,random.choice(['#4a4643','#5c5753','#3a3735']),lambda u,v,w:(o.x+u*1.2,o.y+v,o.z+w))
    for k,c in enumerate(('#e6d8c4','#d2bfa4')): soft('fabric',(b-.42,yt+.035+k*.062,.6),(.40,.058,.30),c,.027,ID,4,.006)
    hull(a,b,Z0,Z1,H)
# ───────── meshes, atlas ─────────
exec(part("B2=lambda p","IMG=")); IMG=bpy.data.images.new('lm',SIZE,SIZE,float_buffer=True,alpha=False)
EM={'lamp':34,'lamph':34,'dot':800,'lampw':7,'stars':60,'glowp':3.2,'neon':1.5,'screen':1.1}
def mat(n):
    m=bpy.data.materials.new(n); m.use_nodes=True; t=m.node_tree; t.nodes.clear(); o=t.nodes.new('ShaderNodeOutputMaterial')
    if n in EM: e=t.nodes.new('ShaderNodeEmission'); e.inputs[1].default_value=EM[n]; t.links.new(e.outputs[0],o.inputs[0]); return m
    d=t.nodes.new('ShaderNodeBsdfDiffuse'); a=t.nodes.new('ShaderNodeVertexColor'); a.layer_name='Col'; t.links.new(a.outputs[0],d.inputs[0]); t.links.new(d.outputs[0],o.inputs[0]); i=t.nodes.new('ShaderNodeTexImage'); i.image=IMG; t.nodes.active=i; return m
MT={}; lit=[]; em=[]; gl=[]
for k in G:
    n=k.split('_')[-1]; ob=mesh('OFF_'+k,G[k])
    if n not in MT: MT[n]=bpy.data.materials.new(n) if n in ('glassy','water') else mat(n)
    if n in ('glassy','water'): ob.hide_render=True; gl.append(ob)
    else: (em if n in EM else lit).append(ob)
    ob.data.materials.append(MT[n])
exec(part('def sel(l)','for ob in em:'))
for ob in em:
    if ob.name.endswith('neon'): continue
    while ob.data.color_attributes: ob.data.color_attributes.remove(ob.data.color_attributes[0])
sel(lit+[o for o in em if not o.name.endswith('lamph')]+gl); bpy.ops.export_scene.gltf(filepath=os.path.join(OUT,'lobby.glb'),use_selection=True,export_format='GLB',export_yup=True,export_normals=True,export_texcoords=True,export_vertex_color='ACTIVE',export_all_vertex_colors=False,export_materials='EXPORT',export_image_format='NONE')
if SPP==0: sys.exit()
# ───────── light ─────────
sc.render.engine='CYCLES'; cy=sc.cycles; cy.device='CPU'; cy.samples=SPP; cy.max_bounces=8; cy.diffuse_bounces=7; cy.sample_clamp_indirect=6; cy.use_adaptive_sampling=False
sc.render.threads_mode='FIXED'; sc.render.threads=max(4,(os.cpu_count() or 8)-3); W=bpy.data.worlds.new('w'); sc.world=W; W.use_nodes=True; bg=W.node_tree.nodes['Background']
G.clear(); YO=0; ROOM='h'
if SET=='health': face('h',[(-420,-60,-400),(-420,-60,400),(XW-.3,-60,400),(XW-.3,-60,-400)],'#8f927c')
for f,c in HULL: face('h',f,c)
hp=mesh('H',G['h_h']); hp.data.materials.append(mat('h')); hp.data.materials[0].node_tree.nodes.active=None
exec(part('def area(loc','fill=[')); fill=[area(l,s,p,r,sp) for l,s,p,r,sp in LTS]
sun=bpy.data.lights.new('s','SUN'); sun.energy=1; sun.angle=math.radians(1.); so=bpy.data.objects.new('s',sun); sc.collection.objects.link(so); so.rotation_euler=Vector(B2((-.62,.62,.44))).to_track_quat('Z','Y').to_euler()
def bake(name,lamp,sky,sn):
    for m in EM:
        if m in MT: next(x for x in MT[m].node_tree.nodes if x.type=='EMISSION').inputs[1].default_value=EM[m]*lamp
    bg.inputs[0].default_value=(1,1,1,1); bg.inputs[1].default_value=sky; so.hide_render=not sn
    for l in fill: l.hide_render=not lamp
    sel(lit); sc.render.bake.use_pass_direct=sc.render.bake.use_pass_indirect=True; sc.render.bake.use_pass_color=False
    if lamp or SET=='health': bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'},margin=5,use_clear=True)
    b=np.empty(SIZE*SIZE*4,'f'); IMG.pixels.foreach_get(b); np.save(os.path.join(OUT,'lm_'+name+'.npy'),b.reshape(SIZE,SIZE,4)[:,:,:3]*(1 if lamp or SET=='health' else 0)); print('BAKED',name,flush=True)
bake('lamp',1,0,0); bake('sky',0,1,0); bake('sun',0,0,1)
