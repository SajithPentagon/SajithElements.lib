# Light maps of lobby.py (lm_lamp/sky/sun.npy) -> denoised, grey, 8 bit with dither.   blender -b --factory-startup -P pack_lobby.py -- <folder with the maps>
# Writes lobby_lamp.png, lobby_sky.png, lobby_sun.png and prints the range of each one; pack_lobby.mjs turns them into tex/lobby.webp.
import bpy, sys, os, json, numpy as np
D=sys.argv[sys.argv.index('--')+1]; sc=bpy.context.scene; R={}
for n in ('lamp','sky','sun'):
    a=np.load(os.path.join(D,'lm_'+n+'.npy')); S=a.shape[0]; im=bpy.data.images.new(n,S,S,float_buffer=True); p=np.ones((S,S,4),'f'); p[:,:,:3]=a; im.pixels.foreach_set(p.ravel()); im.filepath_raw=os.path.join(D,n+'.exr'); im.file_format='OPEN_EXR'; im.save()
    im=bpy.data.images.load(os.path.join(D,n+'.exr'),check_existing=False); sc.use_nodes=True; t=sc.node_tree; t.nodes.clear(); i=t.nodes.new('CompositorNodeImage'); i.image=im; d=t.nodes.new('CompositorNodeDenoise'); d.use_hdr=True; d.prefilter='NONE'; o=t.nodes.new('CompositorNodeComposite'); t.links.new(i.outputs[0],d.inputs[0]); t.links.new(d.outputs[0],o.inputs[0])
    sc.render.resolution_x=sc.render.resolution_y=S; sc.render.resolution_percentage=100; sc.render.image_settings.file_format='OPEN_EXR'; sc.render.image_settings.color_depth='32'; sc.render.filepath=os.path.join(D,n+'_dn.exr'); bpy.ops.render.render(write_still=True)
    im=bpy.data.images.load(sc.render.filepath,check_existing=False); b=np.empty(S*S*4,'f'); im.pixels.foreach_get(b); b=b.reshape(S,S,4)[:,:,:3]; g=np.maximum(b@np.array([.2126,.7152,.0722]),0)
    top=float(np.percentile(g[g>1e-5],99.7)) if (g>1e-5).any() else 1.; R[n]=round(top,4); v=np.clip(g/top,0,1)**(1/2.2)*255; v=np.clip(v+np.random.default_rng(1).random(v.shape)-.5,0,255).round()
    q=np.ones((S,S,4),'f'); q[:,:,:3]=(v/255)[:,:,None]; w=bpy.data.images.new(n+'8',S,S); w.colorspace_settings.name='Non-Color'; w.pixels.foreach_set(q.ravel()); w.filepath_raw=os.path.join(D,'lobby_'+n+'.png'); w.file_format='PNG'; w.save()
print('RANGE',json.dumps(R)); open(os.path.join(D,'range.json'),'w').write(json.dumps(R))
