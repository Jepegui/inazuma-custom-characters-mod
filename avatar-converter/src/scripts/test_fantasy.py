# Regression test of build_avatar.py: rebuild the Fantasy's community characters from their avatar codes and
# compare with the Fantasy's bake (head, hairs, accessory geometry and colour; face skin/mark; expression atlas).
import sys, re, glob, struct, os
ARGS = sys.argv[1:]
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib'))
from paths import CACHE, FANTASY, extract; extract('')
import numpy as np, avcode, meshes, tex, build_avatar
P = lambda m: m['v'][:, :12].copy().view('<f4').reshape(-1, 3)
worst = 0
for f in sorted(glob.glob(FANTASY + '*/character.toml')):
    f = f.replace('\\', '/'); who = f.split('/')[-2]
    if ARGS and not any(a in who for a in ARGS): continue
    s = open(f, encoding='utf-8').read(); m = re.search(r'avatar_code\s*=\s*"([^"]+)"', s)
    if not m: continue
    _, r = avcode.unpack(m.group(1).replace(' ', ''))
    if r[1] not in (1, 2, 5, 6): continue
    d = f.rsplit('/', 1)[0]; cid = re.search(r'(c\d{8})_', d).group(1); out = f'{CACHE}/test/{who}'
    try: res = build_avatar.build(m.group(1), 'c97500009', out)
    except Exception as e: print(who[10:24].ljust(14), 'ERRO', e); continue
    A = meshes.load(f'{out}/Head/c97500009/c97500009.g4md')[2]; B = meshes.load(f'{d}/Model/{cid}.g4md')[2]
    eh = max(np.abs(P(a) - P(b)).max() for a, b in zip(A, B)) * 1000 if [a['nv'] for a in A[:len(B)]] == [b['nv'] for b in B] else -1   # the Fantasy drops the ears that the hair covers
    ex = []
    fan = sorted(glob.glob(f'{d}/Models/*/*.g4md'))
    for (hid, nm, _), fm in zip(res['hairs'], fan):
        A = meshes.load(f'{out}/Hair/{hid}/{hid}.g4md')[2]; B = meshes.load(fm)[2]
        e = max(np.abs(P(a) - P(b)).max() for a, b in zip(A, B)) * 1000 if [a['nv'] for a in A] == [b['nv'] for b in B] else -1
        c = np.abs(np.subtract(struct.unpack_from('<3f', open(f'{out}/Hair/{hid}/{hid}.g4md', 'rb').read(), 0x1d0), struct.unpack_from('<3f', open(fm, 'rb').read(), 0x1d0))).max()
        ex.append('%s %.2fmm c%.3f' % (nm, e, c))
    T = tex.g4tx(f'{out}/Head/c97500009/c97500009.g4tx'); F = tex.g4tx(f'{d}/Model/{cid}.g4tx')
    fd_ = np.abs(np.asarray(T['c97500009_face_10']).astype(int)[..., :3] - np.asarray(F[f'{cid}_face_10']).astype(int)[..., :3]).mean()
    pd = (np.abs(np.asarray(T['c97500009_parts_10']).astype(int) - np.asarray(F[f'{cid}_parts_10']).astype(int)).max(-1) > 40).mean() * 100
    print(who[10:24].ljust(14), 'head %.2fmm' % eh, '| face Δ%.2f | parts %.1f%%' % (fd_, pd), '|', ' ; '.join(ex), flush=True)
