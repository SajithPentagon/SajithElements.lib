# Bakes photoscanned plants (Poly Haven, CC0) into foliage clusters and multi-angle impostors.  args: raw_dir out_dir part
import bpy,sys,os,math,random,numpy as np
from mathutils import Vector
R,O,PART=sys.argv[sys.argv.index('--')+1:][:3]; R=os.path.abspath(R); O=os.path.abspath(O); random.seed(3); np.random.seed(3)
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=20; sc.cycles.max_bounces=3; sc.cycles.transparent_max_bounces=24; sc.cycles.use_denoising=False; sc.render.film_transparent=True; sc.render.threads_mode='FIXED'; sc.render.threads=5; sc.render.use_persistent_data=True
sc.view_settings.view_transform='Standard'; w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1)
cd=bpy.data.cameras.new('c'); cam=bpy.data.objects.new('c',cd); sc.collection.objects.link(cam); sc.camera=cam; cd.type='ORTHO'; cd.clip_end=500
def shot(path,px,centre,az,el,size,py=None):
    sc.render.resolution_x=px; sc.render.resolution_y=py or px; cd.ortho_scale=size; d=Vector((math.cos(el)*math.sin(az),-math.cos(el)*math.cos(az),math.sin(el))); cam.location=Vector(centre)+d*100; cam.rotation_euler=(math.pi/2-el,0,az); sc.render.filepath=path; bpy.ops.render.render(write_still=True)
def imp(m):
    before=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{R}/{m}/{m}.gltf'); return [o for o in set(bpy.data.objects)-before if o.type=='MESH']
def sub(o,centre,rad,name):       # copy of the faces that lie inside a noisy sphere
    me=o.data; n=len(me.polygons); c=np.empty(n*3,'f4'); me.polygons.foreach_get('center',c); c=c.reshape(n,3)-np.array(centre,'f4'); r=np.linalg.norm(c,axis=1); d=c/np.maximum(r,1e-4)[:,None]
    lim=rad*(.80+.2*np.sin(d[:,0]*5+centre[0]*3)*np.cos(d[:,2]*4+centre[1]*5)); keep=r<lim; ls=np.empty(n,'i4'); me.polygons.foreach_get('loop_start',ls); vi=np.empty(len(me.loops),'i4'); me.loops.foreach_get('vertex_index',vi); mi=np.empty(n,'i4'); me.polygons.foreach_get('material_index',mi)
    L=(ls[keep][:,None]+np.arange(3)).ravel(); V=vi[L]; u,inv=np.unique(V,return_inverse=True); co=np.empty(len(me.vertices)*3,'f4'); me.vertices.foreach_get('co',co); uv=np.empty(len(me.loops)*2,'f4'); me.uv_layers[0].data.foreach_get('uv',uv)
    q=bpy.data.meshes.new(name); q.from_pydata(co.reshape(-1,3)[u].tolist(),[],inv.reshape(-1,3).tolist()); q.uv_layers.new(name='UVMap').data.foreach_set('uv',uv.reshape(-1,2)[L].ravel()); 
    for m in me.materials: q.materials.append(m)
    q.polygons.foreach_set('material_index',mi[keep]); q.update(); b=bpy.data.objects.new(name,q); sc.collection.objects.link(b); return b
if PART=='tree':
    o=imp('jacaranda_tree')[0]; bpy.context.view_layer.update(); bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o; bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    co=np.empty(len(o.data.vertices)*3,'f4'); o.data.vertices.foreach_get('co',co); co=co.reshape(-1,3); lo,hi=co.min(0),co.max(0); ce=(lo+hi)/2; print('BOX',lo,hi)
    for e,el in enumerate((8,38,68)):
        for a in range(4): shot(f'{O}/t_{e}{a}.png',320,ce,a*math.pi/2+.3,math.radians(el),27)
    o.hide_render=True; r0=np.array(((hi[0]-lo[0])/2,(hi[1]-lo[1])/2,(hi[2]-lo[2])*.42)); cc=np.array((ce[0],ce[1],lo[2]+(hi[2]-lo[2])*.58))
    for i,(az,el) in enumerate(((.4,.5),(2.1,.7),(3.6,.35),(5.1,.9))):
        d=np.array((math.cos(el)*math.sin(az),-math.cos(el)*math.cos(az),math.sin(el))); b=sub(o,cc+d*r0*.78,2.5,'s%d'%i); c=cc+d*r0*.78; shot(f'{O}/c_{i}.png',512,c,az,el,4.7); b.hide_render=True
else:
    S=[o for m in ('shrub_04','shrub_03') for o in imp(m)]
    for o in S: o.hide_render=True
    for i,(o,k) in enumerate(((S[0],6),(S[1],7),(S[0],8),(S[2],7))):   # build dense bushes out of the scans
        T=[]
        for j in range(k*3):
            q=o.copy(); q.hide_render=False; sc.collection.objects.link(q); s=random.uniform(1.6,2.6); q.scale=(s,s,s); q.rotation_mode='XYZ'; q.rotation_euler=(o.rotation_euler.x if o.rotation_mode=='XYZ' else 0,random.uniform(-.7,.7),random.uniform(0,6.28)); q.location=(random.uniform(-.38,.38),random.uniform(-.38,.38),random.uniform(-.3,.1)); T.append(q)
        shot(f'{O}/s_{i}.png',512,(0,0,.22),i,.75,1.75)
        for q in T: bpy.data.objects.remove(q)
    # date-palm frond with real leaflets, then a full palm for the impostors
    def mt(n,c):
        m=bpy.data.materials.new(n); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Roughness'].default_value=.8; b.inputs['Base Color'].default_value=(*c,1); return m
    G=[mt('g%d'%i,c) for i,c in enumerate(((.105,.135,.050),(.135,.160,.065),(.085,.115,.045),(.185,.185,.085)))]; RA=mt('ra',(.27,.24,.12)); BK=mt('bk',(.2,.15,.1))
    n=BK.node_tree.nodes.new('ShaderNodeTexImage'); n.image=bpy.data.images.load(os.path.abspath(f'{R}/palm_tree_bark_d.jpg')); BK.node_tree.links.new(n.outputs[0],BK.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    def frond(L=3.8,droop=0.,elev=0.,leaf=.62):
        V,F,M=[],[],[]; p=Vector((0,0,0)); e=elev; N=74; pts=[]
        for i in range(N+1): pts.append((p.copy(),e)); p=p+Vector((math.cos(e),0,math.sin(e)))*L/N; e-=droop/N*(1+1.4*i/N)
        def quad(a,b,c,d,m): k=len(V); V.extend([tuple(a),tuple(b),tuple(c),tuple(d)]); F.append((k,k+1,k+2,k+3)); M.append(m)
        for i in range(N):
            a,b=pts[i][0],pts[i+1][0]; wd=.028*(1-i/N)+.006; quad(a+Vector((0,-wd,0)),b+Vector((0,-wd,0)),b+Vector((0,wd,0)),a+Vector((0,wd,0)),4)
            t=i/N
            if t<.10: continue
            for s in (-1,1):
                ll=leaf*(math.sin(math.pi*min(1,.18+.80*t))**.7)*random.uniform(.85,1.1); f=Vector((math.cos(pts[i][1]),0,math.sin(pts[i][1]))); u=Vector((-math.sin(pts[i][1]),0,math.cos(pts[i][1]))); an=.95-.35*t+random.uniform(-.12,.12); v=(f*math.cos(an)+Vector((0,s,0))*math.sin(an)+u*random.uniform(.05,.45)).normalized(); wv=f*.017; tip=a+v*ll-Vector((0,0,.10*ll)); mid=a+v*ll*.5; quad(a-wv*.6,mid-wv,tip,mid+wv,random.randrange(4))
        me=bpy.data.meshes.new('f'); me.from_pydata(V,[],F); [me.materials.append(x) for x in G+[RA]]; me.polygons.foreach_set('material_index',M); return me
    o=bpy.data.objects.new('f',frond()); sc.collection.objects.link(o); shot(f'{O}/frond.png',256,(1.95,0,0),math.pi/2,math.pi/2,4.0,1024); o.hide_render=True
    H=8.0; FS=[frond(random.uniform(3.4,4.1),1.5+random.random()*.5,.0) for _ in range(4)]
    for i in range(62):
        r=i/62; q=bpy.data.objects.new('p',frond(random.uniform(3.2,4.0),1.15+.9*r*random.uniform(.8,1.1),1.35-1.75*r)); q.location=(0,0,H); q.rotation_euler=(0,0,i*2.39996); sc.collection.objects.link(q)
    bpy.ops.mesh.primitive_cylinder_add(vertices=20,radius=.24,depth=H,location=(0,0,H/2)); t=bpy.context.object; t.data.materials.append(BK)
    for e,el in enumerate((8,38,68)):
        for a in range(4): shot(f'{O}/p_{e}{a}.png',320,(0,0,5.4),a*.7,math.radians(el),12.6)
print('DONE',PART)
