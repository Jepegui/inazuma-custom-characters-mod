# Head of Avatar 1 (the user's code): face51 + nose + ears of the code, a provisional texture (Finn's eyes, the same eye_44).
import re, struct
import numpy as np, head

def bc7_flat(rgb):
    """a one-colour BC7 mode 6 block (alpha 255); error <= 1 per channel because of the shared parity"""
    p = int(sum(c & 1 for c in rgb) >= 2)
    ch = [(c - p) >> 1 if (c - p) >= 0 else 0 for c in rgb] + [(255 - p) >> 1]
    bits, n = 1 << 6, 7                          # modo 6
    for c in ch:
        for _ in range(2): bits |= (c & 0x7F) << n; n += 7   # extremo 0 e 1 iguais
    bits |= p << n; n += 1; bits |= p << n; n += 1          # p-bits; indices = 0
    return bits.to_bytes(16, 'little')

def flat_face(g4tx_bytes, name_suffix, rgb):
    """replaces the image *_<suffix> (BC7, DX10) with a flat colour, keeping headers and mipmaps"""
    d = bytearray(g4tx_bytes); n = struct.unpack_from('<H', d, 0x20)[0]; deb = len(d) - struct.unpack_from('<I', d, 0x2C)[0]
    noms = [m.group()[:-1].decode() for m in re.finditer(rb'[A-Za-z][A-Za-z0-9_]{3,40}\x00', bytes(d[:deb]))][-n:]
    k = next(i for i, x in enumerate(noms) if x.endswith('_' + name_suffix))
    off, t = struct.unpack_from('<II', d, 0x60 + k * 0x30 + 4); a = deb + off
    assert d[a:a + 4] == b'DDS ' and d[a + 84:a + 88] == b'DX10' and struct.unpack_from('<I', d, a + 128)[0] == 98
    pay = t - 148; assert pay % 16 == 0
    d[a + 148:a + t] = bc7_flat(rgb) * (pay // 16)
    return bytes(d)

def retex(md, old_id, new_id, suffixes):
    """the head finds its texture images by crc32 of their names (<id>_face_10, ...): point them at our texture's names"""
    import zlib
    md = bytes(md)
    for sfx in suffixes:
        o, n = (struct.pack('<I', zlib.crc32(f'{i}_{sfx}'.encode())) for i in (old_id, new_id))
        md = md.replace(o, n)
    return md

def rename_tex(tx, old_id, new_id):
    """rename a Fantasy face texture: its image names AND the crc32 table of those names (the head looks images up by crc)"""
    import zlib
    d = bytearray(tx); n = struct.unpack_from('<H', d, 0x20)[0]; deb = len(d) - struct.unpack_from('<I', d, 0x2C)[0]
    noms = [m.group()[:-1].decode() for m in re.finditer(rb'[A-Za-z][A-Za-z0-9_]{3,40}\x00', bytes(d[:deb]))][-n:]
    for nm in noms:
        o = struct.pack('<I', zlib.crc32(nm.encode())); i = bytes(d[:deb]).find(o); assert i > 0, nm
        d[i:i + 4] = struct.pack('<I', zlib.crc32(nm.replace(old_id, new_id).encode()))
    # after the crc table (names' order) comes its sort order: image indices by ascending crc, which the game searches
    t0 = bytes(d[:deb]).find(struct.pack('<I', zlib.crc32(noms[0].replace(old_id, new_id).encode())))
    crcs = struct.unpack_from('<%dI' % n, d, t0)
    d[t0 + 4 * n:t0 + 5 * n] = bytes(sorted(range(n), key=lambda i: crcs[i]))
    return bytes(d[:deb]).replace(old_id.encode(), new_id.encode()) + bytes(d[deb:])

def _check_tex(tx):
    """the crc table and its sort order agree, as in the game's files"""
    n = struct.unpack_from('<H', tx, 0x20)[0]; crcs = struct.unpack_from('<%dI' % n, tx, 0x1e0)
    assert list(tx[0x1e0 + 4 * n:0x1e0 + 5 * n]) == sorted(range(n), key=lambda i: crcs[i])

def rigid(md):
    """every bone of the head -> c_head_1_0: the face rides the head like the hairs (the extra's face rig moved it)"""
    import zlib
    from moteur import modele
    md = bytearray(md); HEAD = zlib.crc32(b'c_head_1_0')
    a, b = modele._table(bytes(md), 0x74), modele._table(bytes(md), 0x76)
    for i in range(a, b, 4): struct.pack_into('<I', md, i, HEAD)
    return bytes(md)
