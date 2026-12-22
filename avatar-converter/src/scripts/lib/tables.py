import zlib
from loc import LOC
from moteur import cfgbin
_e=cfgbin.lire(LOC.ler('common/chr/_face/20_EDIT/texPartsDefaultPose.cfg.bin'))
PS={};PO={};CS={};CO={}
for c,v in _e:
    if not v or not isinstance(v[0],int): continue
    k=v[0]&0xffffffff
    if c==2346208707: PS[k]=v[1:3]
    if c==2427449383: PO[k]=v[2:4]
    if c==3529938473: CS[k]=v[1:3]
    if c==3373345741: CO[k]=v[1:]
def ps(n): return PS.get(zlib.crc32(n.encode()),(1,1))
def po(n): return PO.get(zlib.crc32(n.encode()),(0,0))
def cs(c): return CS[zlib.crc32(c.encode())]
def co(c): return CO[zlib.crc32(c.encode())]
