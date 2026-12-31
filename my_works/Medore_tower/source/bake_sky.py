# HDRI -> compact sky: upper hemisphere, sun centred at u=.5, Reinhard-encoded (decode: c=v^2.2; c/(1-c)).  args: raw_dir out_dir
import bpy,sys,json,os,numpy as np
R,O=sys.argv[sys.argv.index('--')+1:][:2]; meta={}
for i,n in enumerate(('kloofendal_43d_clear_puresky','qwantani_late_afternoon_puresky','belfast_sunset_puresky')):
    im=bpy.data.images.load(os.path.abspath(f'{R}/{n}.hdr')); w,h=im.size; a=np.empty(w*h*4,'f4'); im.pixels.foreach_get(a); a=a.reshape(h,w,4)[h//2:,:,:3]   # rows bottom->top, horizon first
    L=a.mean(2); s=L[::4,::4]; k=np.unravel_index(np.argmax(L),L.shape); el=(k[0]+.5)/(h/2)*90; a=np.roll(a,w//2-k[1],axis=1)
    med=float(np.median(a[:, :].mean(2))); meta[i]=dict(name=n,el=round(float(el),2),median=round(med,4),max=float(L.max()),zenith=[round(float(x),4) for x in a[-200:].mean((0,1))],horizon=[round(float(x),4) for x in a[4:30].mean((0,1))],sunside=[round(float(x),4) for x in a[4:40,w//2-200:w//2+200].mean((0,1))])
    a=a/med*.35; e=(a/(1+a))**(1/2.2); o=np.ones((h//2,w,4),'f4'); o[...,:3]=e
    q=bpy.data.images.new(n+'o',w,h//2,alpha=False); q.colorspace_settings.name='Non-Color'; q.pixels.foreach_set(o.ravel()); q.filepath_raw=os.path.abspath(f'{O}/sky{i}.png'); q.file_format='PNG'; q.save()
json.dump(meta,open(f'{O}/sky.json','w'),indent=1); print('SKY',json.dumps(meta))
