import re, struct, io
from fonte import F_, X
from PIL import Image
from loc import LOC
def g4tx(p):
    """{name: PIL RGBA} of a .g4tx (upper-case names too)"""
    d = LOC.ler(p); n = struct.unpack_from('<H', d, 0x20)[0]; deb = len(d) - struct.unpack_from('<I', d, 0x2C)[0]
    noms = [m.group()[:-1].decode() for m in re.finditer(rb'[A-Za-z][A-Za-z0-9_]{3,40}\x00', d[:deb])][-n:]
    out = {}
    for k in range(n):
        off, t = struct.unpack_from('<II', d, 0x60 + k * 0x30 + 4)
        r = X.textura_png(d[deb + off:deb + off + t])
        out[noms[k]] = Image.open(io.BytesIO(r[0])).convert('RGBA') if r else None
    return out
