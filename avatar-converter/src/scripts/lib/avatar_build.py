# Avatar code -> game files, for any code (the parts of the game's editor, posed by the game's own face rig: facedeform.py).
import os, struct, zlib, colorsys
import numpy as np
import head, hair, facedeform as fd
from fonte import F_
from paths import CACHE, FANTASY, extract

def hsv64(h, s, v): return colorsys.hsv_to_rgb(h / 64, s / 64, v / 64)
def hexcol(c): return '#%02X%02X%02X' % tuple(round(x * 255) for x in c)

def _pos(mg, md, i):
    e = 0xA0 + 0x50 * i; vb, _, nv, _ = struct.unpack_from('<4I', md, e); st = md[e + 0x3E]
    return np.frombuffer(bytes(mg[vb:vb + nv * st]), np.uint8).reshape(nv, st), vb, nv, st

def _boxes(md, mg):
    md = bytearray(md); allp = []
    for i in range(struct.unpack_from('<H', md, 0x20)[0]):
        v, *_ = _pos(mg, md, i); p = v[:, :12].copy().view('<f4').reshape(-1, 3); allp.append(p)
        lo, hi = p.min(0), p.max(0); e = 0xA0 + 0x50 * i
        struct.pack_into('<3f', md, e + 0x10, *((lo + hi) / 2)); struct.pack_into('<3f', md, e + 0x20, *((hi - lo) / 2))
    P = np.vstack(allp); lo, hi = P.min(0), P.max(0)
    struct.pack_into('<3f', md, 0x30, *((lo + hi) / 2)); struct.pack_into('<3f', md, 0x40, *((hi - lo) / 2))
    return bytes(md)

def ears_hidden(r):
    """the game's own list of hairs that cover the ears (editCharaMdlParts.cfg.bin, HIDE_EAR_HAIR_INFO)"""
    from moteur import cfgbin
    from catalogue import name
    L = {v[0] & 0xffffffff for c, v in cfgbin.lire(F_.ler('common/chr/_face/20_EDIT/editCharaMdlParts.cfg.bin')) if c & 0xffffffff == 0x91813130}
    return zlib.crc32(name(11, r[11], r[0]).split()[0].encode()) in L

def build_head(r):
    """the body's editor head with the nose and ears of the code, posed by the face rig"""
    fb = fd.facebase(r)
    I = (np.ones(3), np.zeros(3))
    md, mg = head.build(fb, r[49], r[65], I, I)
    xf = fd.bone_xf(r)
    # the head template's own palette is the Fantasy's: the vertices keep the facebase's bone numbers, so use its palette
    pal = fd.palette(F_.ler(f'common/chr/_face/20_EDIT/_facebase/face{fb}_nose{r[49]:02d}.g4md'))
    mg = bytearray(fd.deform(md, mg, xf, meshes=(0, 1, 2), pal=pal))
    hidden, ears = ears_hidden(r), fd.ear_xf(r)
    for side in (0, 1):
        X = np.array([[0, 0, 0]] * 3 + [list(xf[hair.HEAD][3])], float) if hidden else ears[side]   # hidden: shrunk to a point inside the head
        v, vb, nv, st = _pos(mg, md, 3 + side)
        p = np.c_[v[:, :12].copy().view('<f4').reshape(-1, 3).astype(float), np.ones(nv)] @ X
        v = v.copy(); v[:, :12] = p.astype('<f4').view(np.uint8).reshape(nv, 12); mg[vb:vb + nv * st] = v.tobytes()
    return _boxes(md, mg), bytes(mg)

def build_hair(src, r, colour):
    """an editor hair or accessory -> model space with the head's bone transforms, colour in its material"""
    md0, mg0 = F_.ler(src + '.g4md'), F_.ler(src + '.g4mg')
    md, _ = hair.to_model_space(md0, mg0, colour=colour)     # bones -> head, material colour (positions replaced below)
    mg = fd.deform(md0, mg0, fd.bone_xf(r))
    return _boxes(md, mg), mg

if __name__ == '__main__':
    # self-check on the Fantasy's bake of the same kind of code (Syanna Storm): head and hairs within 0.3 mm
    import avcode, meshes, glob
    extract('c90800120_'); S = FANTASY + 'c90800120_Syanna_Storm/'; T = CACHE + '/selfcheck'
    code = open(S + 'character.toml', encoding='utf-8').read().split('avatar_code = "')[1].split('"')[0].replace(' ', '')
    _, r = avcode.unpack(code)
    P = lambda m: m['v'][:, :12].copy().view('<f4').reshape(-1, 3)
    md, mg = build_head(r); open(T + '.g4md', 'wb').write(md); open(T + '.g4mg', 'wb').write(mg)
    e = [np.abs(P(a) - P(b)).max() * 1000 for a, b in zip(meshes.load(T + '.g4md')[2], meshes.load(S + 'Model/c90800120.g4md')[2])]
    print('head mm', np.round(e, 3)); assert max(e) < 0.3
    for src, ref in (('hairF055', 'h908001201'), ('hairB037', 'h908001202')):
        d = 'F' if src[4] == 'F' else 'B'
        md, mg = build_hair(f'common/chr/_face/20_EDIT/_hair{d}/{src}', r, hsv64(*r[13:16]))
        open(T + '.g4md', 'wb').write(md); open(T + '.g4mg', 'wb').write(mg)
        A, B = meshes.load(T + '.g4md')[2], meshes.load(S + f'Models/{ref}/{ref}.g4md')[2]
        e = max(np.abs(P(a) - P(b)).max() * 1000 for a, b in zip(A, B))
        col = struct.unpack_from('<3f', md, 0x1d0); colf = struct.unpack_from('<3f', open(S + f'Models/{ref}/{ref}.g4md', 'rb').read(), 0x1d0)
        print(src, 'mm %.3f' % e, 'colour', np.round(col, 3), 'fantasy', np.round(colf, 3)); assert e < 0.3 and np.abs(np.subtract(col, colf)).max() < 0.02
    print('self-check ok')
