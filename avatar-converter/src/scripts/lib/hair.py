import struct, zlib, numpy as np
from fonte import F_, X
from moteur import modele
HEAD = zlib.crc32(b'c_head_1_0')
from moteur import anim
HAIRSK = {o['crc'] for o in anim.lire_g4sk(F_.ler('common/chr/_face/20_EDIT/_hairSK/_hairSK.g4sk'))}
FACE = {zlib.crc32(n.encode()) for n in ('c_nose1_1_0', 'c_jwl_1_0', 'l_jwl_1_0', 'l_chk1_1_0', 'l_ear1_1_0', 'r_jwl_1_0',
                                         'r_chk1_1_0', 'r_ear1_1_0', 'c_orb_1_0')}

def to_model_space(md, mg, s=0.9, off=(0.0, 1.3543, 0.0066), colour=(0.8588235378265381,) * 3):
    """an editor hair (_hairF/_hairB/_hairU) -> an exmesh in model space, rigid on the head, as the Fantasy's baked hairs"""
    md, mg = bytearray(md), bytearray(mg)
    o3 = np.array(off, np.float32)
    n = struct.unpack_from('<H', md, 0x20)[0]
    grupos = modele._dispositions(bytes(md), n)
    def box(at):
        c = np.array(struct.unpack_from('<3f', md, at), np.float32) * s + o3
        e = np.array(struct.unpack_from('<3f', md, at + 0x10), np.float32) * s
        struct.pack_into('<3f', md, at, *c); struct.pack_into('<3f', md, at + 0x10, *e)
    box(0x30)
    for i in range(n):
        e = 0xA0 + 0x50 * i
        box(e + 0x10)
        vb, ib, nv, ni = struct.unpack_from('<4I', md, e)
        st = md[e + 0x3E]
        lay = {t: (o, f) for t, o, f in (grupos[md[e + 0x42] + 1] if md[e + 0x42] + 1 < len(grupos) else [])}
        po = lay.get(X.T_POS, (0, 0))[0]
        for v in range(nv):
            a = vb + v * st + po
            p = np.array(struct.unpack_from('<3f', mg, a), np.float32) * s + o3
            struct.pack_into('<3f', mg, a, *p)
    # the part's colour (RGB 0-1) is its material colour: the Fantasy bakes the recipe's hair / accessory colour here
    struct.pack_into('<3f', md, 0x1d0, *colour)
    # every bone of the hair skeleton -> the head bone (the body has no hair bones)
    # the hair's own root and the face bones (not in the body's rig) -> the head bone, as the Fantasy's baked hairs
    a, b = modele._table(bytes(md), 0x74), modele._table(bytes(md), 0x76)
    for i in range(a, b, 4):
        c = struct.unpack_from('<I', md, i)[0]
        if c in FACE or c not in HAIRSK:
            struct.pack_into('<I', md, i, HEAD)
    return bytes(md), bytes(mg)

if __name__ == '__main__':
    from paths import FANTASY
    # self-check: hairB032 -> the Fantasy's h908000302 (White's back hair)
    W = FANTASY + 'c90800030_White/Models/h908000302/h908000302.'
    md, mg = to_model_space(F_.ler('common/chr/_face/20_EDIT/_hairB/hairB032.g4md'), F_.ler('common/chr/_face/20_EDIT/_hairB/hairB032.g4mg'))
    wd, wg = open(W + 'g4md', 'rb').read(), open(W + 'g4mg', 'rb').read()
    ta = modele._table(wd, 0x76)
    dd = [i for i in range(0x100, ta) if md[i] != wd[i]]
    assert not dd, [hex(i) for i in dd]   # same bones and material as the Fantasy's (names after 0x76 are its renames)
    print('self-check ok: bones and material match the Fantasy\'s h908000302')
    A = np.frombuffer(mg, np.uint8); B = np.frombuffer(wg, np.uint8)
    print('mg byte diffs', int((A != B).sum()))
