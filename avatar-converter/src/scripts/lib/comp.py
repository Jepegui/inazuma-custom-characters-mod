import colorsys
import numpy as np
from scipy import ndimage
from reg import part as _part
_f={}
def part(*k):
    if k not in _f: _f[k]=tuple(x/255. for x in _part(*k))
    return _f[k]
def hsv(h,s,v): return np.array(colorsys.hsv_to_rgb(h/64,s/63,v/63))
def warp(a, prm, cell=(0,0)):
    """a: HxW(xC) float source atlas; prm (s, th_deg, ox, oy): source cell point (256,256)->(ox,oy) in a 512 target cell"""
    s,th,ox,oy=prm; th=np.radians(th); cy,cx=cell
    sub=a[cy*512:(cy+1)*512, cx*512:(cx+1)*512]
    R=np.array([[np.cos(th),-np.sin(th)],[np.sin(th),np.cos(th)]])*s   # (x,y) src->dst
    Ri=np.linalg.inv(R)
    # ndimage uses (row,col): src = M @ dst + off
    M=np.array([[Ri[1,1],Ri[1,0]],[Ri[0,1],Ri[0,0]]])
    off=np.array([256,256])-M@np.array([oy,ox])
    if sub.ndim==2: return ndimage.affine_transform(sub,M,off,order=1,output_shape=(512,512))
    return np.stack([ndimage.affine_transform(sub[...,k],M,off,order=1,output_shape=(512,512)) for k in range(sub.shape[2])],-1)
def over(dst, rgb, a):
    a=a[...,None]; dst[...,:3]=rgb*a+dst[...,:3]*(1-a); dst[...,3:]=a+dst[...,3:]*(1-a)
def tint(img, msk, green, blue=(1,1,1)):
    """a part's image in the code's colours where its mask is green / blue, in its own where the mask is black (red = outside)"""
    own=np.clip(1-msk[...,:3].sum(-1,keepdims=True),0,1); g,b=msk[...,1:2],msk[...,2:3]
    return img[...,:3]*(own+g*np.asarray(green)+b*np.asarray(blue))/np.clip(own+g+b,1e-6,None)
def big_only(m):
    lab,n=ndimage.label(m>0.5); 
    if n<2: return m
    sz=ndimage.sum(m>0.5,lab,range(1,n+1)); keep=ndimage.binary_dilation(lab==(np.argmax(sz)+1),iterations=3)
    return m*keep
def render(R, cell=(0,0)):
    """R: dict with eye,pupil,hl,brow,mouth part numbers, colours, and placements per side"""
    out=np.zeros((512,512,4))
    for side in 'LR':
        P=R[side]
        img,msk=list(part('eye',R['eye'],{'L':'R','R':'L'}[side] if R.get('eyeswap') else side))  # avatar eyes: L uses the R source (nose-side corner)
        ei=warp(img,P['eye'],cell); em=warp(msk,P['eye'],cell)
        sclera=ei[...,3]; shown=warp(1-msk[...,0],P['eye'],cell)
        if R.get('lashfilter') and (cell[0]==0 or cell[1]==0): shown=np.maximum(sclera,big_only(shown))  # Avatar 1 only (Finn's eye_44 look)
        over(out, tint(ei,em,R['eyecol'][side]), np.maximum(sclera,shown))
        pi,pm=list(part('pupil',R['pupil'],{'L':'R','R':'L'}[side] if R.get('pupilswap') else side))  # like brows, the avatar's L eye uses the R source
        pw=warp(pi,P['pupil']); pmw=warp(pm,P['pupil'])
        over(out, tint(pw,pmw,R['centre'][side],R['iris'][side]), pw[...,3]*sclera)
        hi,hm=list(part('highlight',R['hl'],side))
        hw=warp(hi,P['hl']); hmw=warp(hm,P['hl']); over(out, hw[...,:3], np.clip(hmw[...,1]-hmw[...,0],0,1)*sclera)
        bi,bm=list(part('eyebrow',R['brow'],{'L':'R','R':'L'}[side] if R.get('browswap') else side))
        bw=warp(bi,P['brow'],cell); bmw=warp(bm,P['brow'],cell); over(out, tint(bw,bmw,R['browcol']), warp(1-bm[...,0],P['brow'],cell))
    mi,mm=list(part('mouth',R['mouth'],None))
    mw=warp(mi,R['mouthP'],cell); mmw=warp(mm,R['mouthP'],cell); lip=mmw[...,1:2]; over(out, mw[...,:3]*(1-lip+lip*R['lipcol']), np.clip(1-mmw[...,0],0,1)*mw[...,3])
    return out
