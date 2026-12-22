"""An editor hair -> a Fantasy-style baked hair: own texture <id>_hair_10* (shading tile cut from the editor's hair atlas),
UVs moved from the atlas tile to 0..1, material pointing at the own texture. Self-check against the Fantasy's White (hairB032)."""
import struct, re, zlib
import numpy as np, etcpak
from PIL import Image
from fonte import F_
from paths import CACHE, FANTASY
from tex import g4tx
from avatar_head import rename_tex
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
