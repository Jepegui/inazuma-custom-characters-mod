import struct, numpy as np
from loc import LOC
def load(p):
    md = bytearray(LOC.ler(p)); mg = bytearray(LOC.ler(p[:-1] + 'g'))
    n = struct.unpack_from('<H', md, 0x20)[0]; ib0 = struct.unpack_from('<I', md, 0x5C)[0]
    M = []
    for i in range(n):
        e = 0xA0 + 0x50 * i
        vb, ib, nv, ni = struct.unpack_from('<4I', md, e); st = md[e + 0x3E]
        M.append(dict(e=e, vb=vb, ib=ib, nv=nv, ni=ni, st=st, pal=(struct.unpack_from('<H', md, e + 0x3A)[0], md[e + 0x3C]),
                      v=np.frombuffer(bytes(mg[vb:vb + nv * st]), np.uint8).reshape(nv, st),
                      idx=np.frombuffer(bytes(mg[ib0 + ib:ib0 + ib + ni * 2]), '<u2')))
    return md, mg, M
