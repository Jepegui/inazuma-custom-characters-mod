# Makes the catalogue code field -> editor part (Markdown).
from recipe import FIELDS, USER
from avcode import unpack
from parts import rows

R = list(rows())
def sec(start_name=None, start_off=None, n=None):
    i = next(k for k, r in enumerate(R) if (r[4] == start_name if start_name else r[0] == start_off))
    return R[i:i + n]
S = {  # field -> (description, table rows)
    1: ('Body', [r for r in R if r[4].startswith('edit_body_')]),
    4: ('Forma da cara', sec(start_off=0x2774, n=6)),
    11: ('Hairstyle (back / whole)', sec('hairF001', n=99)),
    12: ('Franja (frente)', sec(start_off=0x34b4, n=62)),
    16: ('Olhos', [r for r in R if r[4].startswith('eye_')]),
    27: ('Pupilas', [r for r in R if r[4].startswith('pupil')]),
    44: ('Brilho dos olhos', [r for r in R if r[4].startswith('highlight')]),
    49: ('Nariz', sec(start_off=0x4d94, n=7)),
    51: ('Boca', [r for r in R if r[4].startswith('mouth')]),
    57: ('Sobrancelhas', [r for r in R if r[4].startswith('eyebrow')]),
    65: ('Orelhas', [r for r in R if r[4].startswith('ear')]),
    68: ('Face mark (line)', [r for r in R if r[4].startswith('face_') and r[0] > 0x5000]),
    72: ('Accessory', [r for r in R if r[4].startswith('accessory')]),
}
L = {0: 'sex', 1: 'body', 2: 'option (variant)', 3: 'chest', 4: 'face shape', 5: 'face slider', 6: 'face slider', 7: 'face slider',
     8: 'pele H', 9: 'pele S', 10: 'pele V', 11: 'penteado', 12: 'franja', 13: 'cabelo H', 14: 'cabelo S', 15: 'cabelo V',
     16: 'eyes', 17: 'eyes slider', 18: 'eyes slider', 19: 'eyes position', 20: 'eyes position',
     27: 'pupils', 44: 'highlight', 49: 'nose', 50: 'nose slider', 51: 'mouth', 52: 'mouth slider', 53: 'mouth position',
     57: 'eyebrows', 65: 'ears', 66: 'ears slider', 67: 'ears slider', 68: 'face mark', 72: 'accessory', 76: 'voice'}
for a, b, t in ((21, 27, 'colour eyes'), (28, 32, 'pupils position'), (32, 44, 'colour pupils'), (45, 49, 'highlight position'), (54, 57, 'colour mouth'),
                (58, 62, 'eyebrows position'), (62, 65, 'colour eyebrows'), (69, 72, 'colour mark'), (73, 76, 'colour accessory'), (77, 86, 'option (?)')):
    for i in range(a, b): L[i] = t + (' ' + 'HSV'[(i - a) % 3] if t.startswith('colour') else '')
def name(f, v, g=0):
    if f not in S: return ''
    m = sorted((r for r in S[f][1] if r[3] == v), key=lambda r: r[1] != g)
    if not m: return 'none' if v == 0 else '?'
    r = m[0]
    if f == 11: return r[5] if r[4] == '-' else f'{r[5]} (back)'
    return r[4] if r[4] != '-' else f'{S[f][0].lower()} no. {v}'

def md(code=USER):
    _, rec = unpack(code)
    out = ['# Avatar Code catalogue', '',
           'Made by `catalogue.py` from `chara_edit_1.03.75.00.cfg.bin` (RECIPE_INFO + CHARA_EDIT_PARTS_DATA).',
           'Field value = the part\'s itemNo. Colours are HSV in 64 steps (0–63).', '',
           f'Code: `{code}`', '',
           '| # | bits | max | meaning | value | part |', '|---|---|---|---|---|---|']
    for n, (idx, mx, bits, cat, cp, cs) in enumerate(FIELDS):
        out.append(f'| {n} | {bits} | {mx} | {L.get(n, '?')} | {rec[n]} | {name(n, rec[n], rec[0])} |')
    for f, (d, rs) in S.items():
        out += ['', f'## Field {f}: {d} ({len(rs)} parts)', '', '| value | file(s) |', '|---|---|']
        out += [f'| {r[3]} | {r[4]}{" / " + r[5] if r[5] != "-" else ""} |' for r in sorted(rs, key=lambda r: r[3])]
    return '\n'.join(out) + '\n'

if __name__ == '__main__':
    assert name(11, 16) == 'hairB044 (back)' and name(12, 45) == 'hairF039' and name(72, 2) == 'accessory013'
    print(md())
