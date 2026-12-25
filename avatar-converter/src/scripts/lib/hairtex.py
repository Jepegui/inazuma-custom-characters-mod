"""An editor hair -> a Fantasy-style baked hair: own texture <id>_hair_10* (shading tile cut from the editor's hair atlas),
UVs moved from the atlas tile to 0..1, material pointing at the own texture. Self-check against the Fantasy's White (hairB032)."""
import struct, re, shutil, zlib
import numpy as np, etcpak
from PIL import Image
from fonte import F_
from paths import CACHE, FANTASY
from tex import g4tx
from avatar_head import rename_tex
from avatar_build import _boxes
from moteur.modele import _table as T
def _check_tex(tx):
    n=struct.unpack_from('<H',tx,0x20)[0]; deb,noms=images(tx); t0=tx.find(struct.pack('<I',zlib.crc32(noms[0].encode())))
    crcs=struct.unpack_from('<%dI'%n,tx,t0); assert list(tx[t0+4*n:t0+5*n])==sorted(range(n),key=lambda i:crcs[i])
SFX=['hair_10','hair_10line','hair_10msk','hair_10oc','hair_10sp','hair_10spm']
# atlas tiles: 16 across; front/back hairs use 32 rows, whole hairs (hairU) 16 rows, twice as tall -> a container of each size
TEMPLATE={32:FANTASY + 'c90800030_White/Models/h908000302/h908000302.g4tx',
          16:FANTASY + 'c90800130_K/Models/h908001301/h908001301.g4tx'}
def images(d):
    n=struct.unpack_from('<H',d,0x20)[0]; deb=len(d)-struct.unpack_from('<I',d,0x2C)[0]
    noms=[m.group()[:-1].decode() for m in re.finditer(rb'[A-Za-z][A-Za-z0-9_]{3,40}\x00',bytes(d[:deb]))][-n:]
    return deb,noms
def put_image(d, name, im):
    d=bytearray(d); deb,noms=images(d); k=noms.index(name); off,t=struct.unpack_from('<II',d,0x60+k*0x30+4); a=deb+off
    assert d[a+84:a+88]==b'DX10' and struct.unpack_from('<I',d,a+128)[0]==98, 'not BC7'
    h,w=struct.unpack_from('<II',d,a+12); mips=struct.unpack_from('<I',d,a+28)[0]; assert im.size==(w,h)
    pay=b''
    for i in range(mips):
        ww,hh=max(w>>i,4),max(h>>i,4); m=im if i==0 else im.resize((ww,hh),Image.BOX); pay+=etcpak.compress_bc7(m.tobytes(),ww,hh)
    assert len(pay)==t-148; d[a+148:a+t]=pay; return bytes(d)
_atlas={}
def atlas():
    if not _atlas: _atlas.update(g4tx('dx11/chr/_face/20_EDIT/_hairtex/hair_10.g4tx'))
    return _atlas
def uv_tile(md,mg,rows):
    us=[]
    for i in range(struct.unpack_from('<H',md,0x20)[0]):
        e=0xA0+0x50*i; vb,ib,nv,ni=struct.unpack_from('<4I',md,e); st=md[e+0x3E]
        us.append(np.frombuffer(mg[vb:vb+nv*st],np.uint8).reshape(nv,st)[:,64:68].copy().view('<u2').astype(float)/65535)
    u=np.concatenate(us)*[16,rows]; tx,ty=(int(x) for x in np.median(u,0))
    # a few hairs have strands just past the tile's edge: remap_uv holds them at the edge, as the Fantasy's do
    assert (np.abs(u-[tx+.5,ty+.5])<.55).all(), 'UVs span more than one atlas tile'
    return tx,ty
def remap_uv(md,mg,tx,ty,rows):
    mg=bytearray(mg)
    for i in range(struct.unpack_from('<H',md,0x20)[0]):
        e=0xA0+0x50*i; vb,ib,nv,ni=struct.unpack_from('<4I',md,e); st=md[e+0x3E]
        V=np.frombuffer(bytes(mg[vb:vb+nv*st]),np.uint8).reshape(nv,st).copy()
        u=V[:,64:68].copy().view('<u2').astype(np.int64)
        u[:,0]=u[:,0]*16-tx*65535; u[:,1]=u[:,1]*rows-ty*65535   # u' = 16u - tile, in unorm16
        V[:,64:68]=np.clip(u,0,65535).astype('<u2').view(np.uint8).reshape(nv,4); mg[vb:vb+nv*st]=V.tobytes()
    return bytes(mg)
def retex(md,new_id):
    for s in SFX: md=md.replace(struct.pack('<I',zlib.crc32(s.encode())),struct.pack('<I',zlib.crc32(f'{new_id}_{s}'.encode())))
    return md
def bake(md,mg,new_id,mtex=None,rows=32):
    """md,mg already in model space (hair.to_model_space); mtex: the hair's editor M texture (game path) for the small
    images; returns md,mg,g4tx like the Fantasy's baked hairs (shading tiles cut from the editor atlas, UVs to 0..1)"""
    tx,ty=uv_tile(md,mg,rows); A=atlas()
    tex=open(TEMPLATE[rows],'rb').read(); old=TEMPLATE[rows].rsplit('/',2)[1]
    tex=put_image(tex,old+'_hair_10sp',A['hair_10sp'])
    if mtex:
        M=g4tx(mtex)
        for s in ('hair_10','hair_10line','hair_10msk'): tex=put_image(tex,old+'_'+s,M[s])
    # 4 hairs have no M texture: their colours (hairB053's bow) are in the atlas too
    for s in ('hair_10oc','hair_10spm')+(() if mtex else ('hair_10','hair_10msk')):
        im=A[s]; W,H=im.size; tw,th=W//16,H//rows
        tex=put_image(tex,old+'_'+s,im.crop((tx*tw,ty*th,(tx+1)*tw,(ty+1)*th)))
    tex=rename_tex(tex,old,new_id); _check_tex(tex)
    return retex(md,new_id), remap_uv(md,mg,tx,ty,rows), tex
def _stack(a,b):
    """two hair textures of the same sizes -> one, a's images above b's; the BC7 blocks are copied, nothing is recompressed.
    None if the sizes differ"""
    da,na=images(a); db,_=images(b); d=bytearray(a[:da])
    for k,nm in enumerate(na):
        e=0x60+k*0x30; off,t=struct.unpack_from('<II',a,e+4); ob,tb=struct.unpack_from('<II',b,e+4)
        A,B=bytearray(a[da+off:da+off+t]),b[db+ob:db+ob+tb]
        if A[:148]!=B[:148]: return None
        if nm.endswith('_hair_10sp'):   # looked up by angle, not by UV: one is enough
            if A!=B: return None
        else:
            h,w=struct.unpack_from('<II',A,12); pay=b''; q=148
            for i in range(struct.unpack_from('<I',A,28)[0]):
                s=max((w>>i)+3>>2,1)*max((h>>i)+3>>2,1)*16; pay+=A[q:q+s]+B[q:q+s]; q+=s
            assert q==t; top=w*h*2
            A=A[:148]+pay; struct.pack_into('<I',A,12,2*h); struct.pack_into('<I',A,20,2*struct.unpack_from('<I',A,20)[0])
            struct.pack_into('<I',d,e+0xC,top); struct.pack_into('<H',d,e+0x1A,2*h)
        struct.pack_into('<II',d,e+4,len(d)-da,len(A)); d+=A; d+=b'\0'*(-len(A)%16)
    struct.pack_into('<I',d,0x2C,len(d)-da)
    return bytes(d)
def merge(a,b):
    """two baked hairs (md,mg,g4tx), fringe and back -> one with a's names, so they take one of the model's three extra
    pieces: one mesh, the textures one above the other. None if they do not fit together (they stay two)"""
    (ma,ga,ta),(mb,gb,tb)=a,b; tex=_stack(ta,tb)
    # same single mesh, vertex layout, material and colour; only names, texture and bones used may differ
    if tex is None or any(m[0x20:0x24]!=b'\1\0\1\0' or m[0xDE]!=68 for m in (ma,mb)) or ma[0xF0:0x34C]!=mb[0xF0:0x34C]: return None
    pals,V,I=[],[],[]
    for m,g in ((ma,ga),(mb,gb)):
        vb,ib,nv,ni=struct.unpack_from('<4I',m,0xA0); s,c=struct.unpack_from('<HB',m,0xDA); ib+=struct.unpack_from('<I',m,0x5C)[0]
        bones=struct.unpack_from('<%dI'%((T(m,0x76)-T(m,0x74))//4),m,T(m,0x74))
        pals.append([bones[i] for i in struct.unpack_from('<%dH'%c,m,T(m,0x82)+2*s)])
        V.append(np.frombuffer(g,np.uint8,nv*68,vb).reshape(nv,68).copy()); I.append(np.frombuffer(g,'<u2',ni,ib).astype(np.int64))
    bones=list(struct.unpack_from('<%dI'%((T(ma,0x76)-T(ma,0x74))//4),ma,T(ma,0x74))); pal=list(dict.fromkeys(pals[0]+pals[1]))
    if not set(pal)<=set(bones) or len(V[0])+len(V[1])>65535: return None
    h=max(struct.unpack_from('<H',ta,0x7A+0x30*k)[0] for k in range(6))
    for k in (0,1):
        j=V[k][:,52:60]; w=V[k][:,36:52].copy().view('<u2')>0; assert j[w].max()<len(pals[k])
        V[k][:,52:60]=np.where(w,np.array([pal.index(c) for c in pals[k]]+[0]*(256-len(pals[k])))[j],0)
        v=V[k][:,66:68].copy().view('<u2')/65535   # held half a pixel inside its own half, so the other's does not show at the edge
        V[k][:,66:68]=np.round((np.clip(v,.5/h,1-.5/h)+k)/2*65535).astype('<u2').view(np.uint8)
    vb=np.vstack(V).tobytes(); ib=np.concatenate([I[0],I[1]+len(V[0])]).astype('<u2').tobytes()
    start=len(vb)+(-len(vb)%64); mg=vb.ljust(start,b'\0')+ib; mg+=b'\0'*(-len(mg)%64)
    p,q=T(ma,0x82),T(ma,0x84); new=struct.pack('<%dH'%len(pal),*(bones.index(c) for c in pal)); new+=b'\0'*(-len(new)%4)
    md=bytearray(ma[:p]+new+ma[q:])
    for o in (0x84,0x86): struct.pack_into('<H',md,o,struct.unpack_from('<H',md,o)[0]+(len(new)-(q-p))//4)   # the tables after the palette
    struct.pack_into('<I',md,0xC,len(md)-0xA0); struct.pack_into('<II',md,0x50,len(vb),len(ib)); struct.pack_into('<I',md,0x5C,start)
    struct.pack_into('<4I',md,0xA0,0,0,len(V[0])+len(V[1]),len(ib)//2); struct.pack_into('<I',md,0xD0,len(ib)//6); struct.pack_into('<HB',md,0xDA,0,len(pal))
    return _boxes(md,mg),mg,tex
def merge_files(top,hairs):
    """the fringe and back hair of build_avatar.build, in top/<id>/<id>.*, made one -> the new list of pieces"""
    two=[h for h in hairs if h[1].startswith('hair')]
    if len(two)!=2: return hairs
    f=[[f'{top}/{h[0]}/{h[0]}.{e}' for e in ('g4md','g4mg','g4tx')] for h in two]
    one=merge(*([open(p,'rb').read() for p in ps] for ps in f))
    if one is None: return hairs
    for p,b in zip(f[0],one): open(p,'wb').write(b)
    shutil.rmtree(f'{top}/{two[1][0]}')
    return [(two[0][0],f'{two[0][1]}+{two[1][1]}',two[0][2])]+[h for h in hairs if h not in two]
if __name__=='__main__':
    from hair import to_model_space
    W=FANTASY + 'c90800030_White/Models/h908000302/h908000302.'
    md,mg=to_model_space(F_.ler('common/chr/_face/20_EDIT/_hairB/hairB032.g4md'),F_.ler('common/chr/_face/20_EDIT/_hairB/hairB032.g4mg'))
    md,mg,tex=bake(md,mg,'h908000302')
    wd,wg=open(W+'g4md','rb').read(),open(W+'g4mg','rb').read()
    tb=struct.unpack_from('<I',wd,0x5C)[0]
    vb,_,nv,_=struct.unpack_from('<4I',md,0xA0)
    A=np.frombuffer(mg[vb:vb+nv*68],np.uint8).reshape(nv,68); B=np.frombuffer(wg[vb:vb+nv*68],np.uint8).reshape(nv,68)
    du=np.abs(A[:,64:68].copy().view('<u2').astype(int)-B[:,64:68].copy().view('<u2').astype(int)).max()
    print('UV max diff vs Fantasy (unorm16 steps):',du)
    crc_ours={zlib.crc32(f'h908000302_{s}'.encode()) for s in SFX}
    wcr=set(struct.unpack_from('<%dI'%((len(wd)-0x34c)//4),wd,0x34c)); ocr=set(struct.unpack_from('<%dI'%((len(md)-0x34c)//4),md,0x34c))
    print('texture names referenced like the Fantasy:', crc_ours<=wcr and crc_ours<=ocr)
    open(CACHE + '/selfcheck.g4tx','wb').write(tex)
    a=g4tx(CACHE + '/selfcheck.g4tx'); b=g4tx(W+'g4tx')
    for k in b: print(k,'mean abs diff vs Fantasy %.2f'%np.abs(np.asarray(a[k]).astype(int)-np.asarray(b[k]).astype(int)).mean())
