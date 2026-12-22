import numpy as np
from scipy import ndimage, optimize
from tex import g4tx
_c={}
def part(cat,num,side):
    k=(cat,num,side)
    if k not in _c:
        d={'eye':'01_eye','pupil':'02_pupil','eyebrow':'04_eyebrow','mouth':'05_mouth','highlight':'03_highlight'}[cat]
        t=g4tx(f'dx11/chr/_face/20_EDIT/_facetex/{d}/{cat}_{num}.g4tx')
        nm=f'{cat}_{side}_{num}' if side else f'{cat}_{num}'
        _c[k]=(np.asarray(t[nm]),np.asarray(t[nm+'msk']))
    return _c[k]
def sil(img,msk):
    a=img[:512,:512,3]>40; m=msk[:512,:512]
    return a | ((m[...,1]>128)&(m[...,0]<128)) | ((m[...,2]>128)&(m[...,0]<128))
def warp_pts(P,prm,c):
    sx,sy,th,tx,ty=prm; R=np.array([[np.cos(th),-np.sin(th)],[np.sin(th),np.cos(th)]])
    return ((P-c)*[sx,sy])@R.T+[tx,ty]
def register(S,T,win):
    """S source silhouette (bool), T target silhouette (bool, already windowed). returns prm(sx,sy,th,tx,ty), src centre"""
    ys,xs=np.nonzero(S); P=np.c_[xs,ys].astype(float); c=P.mean(0)
    idx=np.random.default_rng(0).choice(len(P),min(3000,len(P)),replace=False); Ps=P[idx]
    DT=ndimage.distance_transform_edt(~T)
    ty_,tx_=np.nonzero(T); Q=np.c_[tx_,ty_].astype(float)
    w=(xs.max()-xs.min()); h=(ys.max()-ys.min())
    x0=[(tx_.max()-tx_.min())/w,(ty_.max()-ty_.min())/h,0,Q[:,0].mean(),Q[:,1].mean()]
    def f(p):
        W=warp_pts(Ps,p,c); xi=np.clip(W[:,0].round().astype(int),0,T.shape[1]-1); yi=np.clip(W[:,1].round().astype(int),0,T.shape[0]-1)
        a=DT[yi,xi].mean()
        # target->source via inverse warp into source DT
        sx,sy,th,tx,ty=p; R=np.array([[np.cos(th),np.sin(th)],[-np.sin(th),np.cos(th)]])
        Qs=((Q-[tx,ty])@R.T)/[sx,sy]+c
        xi=np.clip(Qs[:,0].round().astype(int),0,511); yi=np.clip(Qs[:,1].round().astype(int),0,511)
        b=DS[yi,xi].mean()*np.sqrt(sx*sy)
        return a+b
    DS=ndimage.distance_transform_edt(~S)
    best=None
    for th0 in (-0.15,0,0.15):
        x0[2]=th0; r=optimize.minimize(f,x0,method='Nelder-Mead',options=dict(maxiter=3000,xatol=1e-4,fatol=1e-4))
        if best is None or r.fun<best.fun: best=r
    return best.x,c,best.fun
