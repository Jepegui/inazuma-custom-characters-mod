import struct
from recipe import DATA as b
base = b.find(b'face_00\0') - 0xe84
def s(o):
    if o == 0xffffffff: return '-'
    if not 0 <= base + o < len(b): return None
    return b[base + o:b.index(b'\0', base + o)].decode('latin1')
def ok(o):
    r = struct.unpack_from('<7I', b, o)
    x = s(r[5]); return r[1] < 3 and x not in (None, '') and x.isprintable() and len(x) < 40
def rows():
    st = 0x2834
    while ok(st - 0x20): st -= 0x20
    o = st
    while ok(o):
        r = struct.unpack_from('<7I', b, o)
        yield o, r[1], b[o + 0x1c], b[o + 0x1d], s(r[5]), s(r[6])
        o += 0x20
if __name__ == '__main__':
    for o, g, v, i, a, c in rows(): print(hex(o), g, v, i, a, c)
