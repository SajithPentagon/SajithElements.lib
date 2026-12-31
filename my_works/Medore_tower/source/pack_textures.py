# Packs baked plants, skies and scanned surfaces (all Poly Haven, CC0) into small web atlases.  python pack_textures.py <raw> <bakes> <out>
import sys,numpy as np
from PIL import Image,ImageFilter
R,B,O=sys.argv[1:4]
def bleed(im):                       # push leaf colour into transparent pixels so mip-maps do not get dark fringes
    a=np.asarray(im.convert('RGBA')).astype('f4')/255; A=a[...,3:]; acc=a[...,:3]*A; w=A.copy(); out=a[...,:3]*(A>.02); done=(A>.02).astype('f4')
    for r in (2,4,8,16,32,64):
        f=lambda x:np.asarray(Image.fromarray((x*255).clip(0,255).astype('u1')).filter(ImageFilter.GaussianBlur(r))).astype('f4')/255
        cw=f(w[...,0])[...,None]; cc=np.stack([f(acc[...,i]) for i in range(3)],-1); q=cc/np.maximum(cw,1e-3); m=(done<.5)&(cw>.01); out=np.where(m,q,out); done=np.where(m,1,done)
    mean=(acc.sum((0,1))/max(w.sum(),1)); out=np.where(done<.5,mean,out); return Image.fromarray((np.concatenate([out,A],-1)*255).clip(0,255).astype('u1'))
def gain(im,g,sat=1.):
    a=np.asarray(im.convert('RGBA')).astype('f4')/255; c=a[...,:3]**2.2*np.array(g); l=c.mean(-1,keepdims=True); c=l+(c-l)*sat; return Image.fromarray((np.concatenate([c.clip(0,1)**(1/2.2),a[...,3:]],-1)*255).astype('u1'))
def disc(im):
    a=np.asarray(im.convert('RGBA')).copy(); n=a.shape[0]; y,x=np.mgrid[:n,:n]; r=np.hypot(x-n/2,y-n/2)/n; a[...,3]=(a[...,3]*np.clip((.485-r)/.03,0,1)).astype('u1'); return Image.fromarray(a)
L=Image.new('RGBA',(1024,1024))
for i,(n,g,s) in enumerate((('s_0',(1.25,1.3,1.0),1.1),('s_2',(1.25,1.3,1.0),1.1),('s_1',(.95,.92,.9),.72),('s_3',(1.,.95,.95),.72))): L.paste(bleed(gain(disc(Image.open(f'{B}/{n}.png')),g,s)),((i%2)*512,(i//2)*512))
L.save(f'{O}/leaf.webp',quality=84,alpha_quality=80,method=6,exact=True)
bleed(gain(Image.open(f'{B}/frond.png'),(1.35,1.3,1.1),.9)).save(f'{O}/frond.webp',quality=86,method=6,exact=True)
I=Image.new('RGBA',(2560,960))
for e in range(3):
    for a in range(4):
        I.paste(bleed(gain(Image.open(f'{B}/t_{e}{a}.png'),(2.3,2.35,1.75),1.05)),(a*320,e*320)); I.paste(bleed(gain(Image.open(f'{B}/p_{e}{a}.png'),(1.35,1.3,1.1),.9)),(1280+a*320,e*320))
I.save(f'{O}/imp.webp',quality=80,alpha_quality=80,method=6,exact=True)
D=[];N=[]
for n in ('clean_asphalt','leafy_grass','rectangular_paving','aerial_sand','clay_roof_tiles','white_stucco'):
    o=lambda k:Image.open(f'{R}/{n}_{k}.jpg').convert('RGB').resize((512,512),Image.LANCZOS)
    d=(np.asarray(o('d'))/255.)**2.2; d=(d/d.mean((0,1))*.35).clip(0,1)**(1/2.2); D.append((d*255).astype('u1')); m=np.asarray(o('n')).copy(); m[...,2]=np.asarray(o('a'))[...,0]; N.append(m)
Image.fromarray(np.concatenate(D)).save(f'{O}/det_d.webp',quality=78,method=6); Image.fromarray(np.concatenate(N)).save(f'{O}/det_n.webp',quality=80,method=6)
for i in range(3): Image.open(f'{B}/sky{i}.png').convert('RGB').save(f'{O}/sky{i}.webp',quality=97 if i==2 else 94,method=6)
