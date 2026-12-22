# Editor head (facebase + ears) -> a head model in model space, in the format of the Fantasy's heads.
import struct, glob
import numpy as np, meshes
from paths import FANTASY
TEMPLATE = glob.glob(FANTASY + 'c90800210_*/Model/*.g4md')[0]  # face51_nose02 + ear001

def _lin(s):
    s = np.asarray(s, np.float64); return np.diag(s) if s.ndim == 1 else s

def _place(m, s, t):
    v = m['v'].copy()
    p = (v[:, :12].copy().view('<f4').reshape(-1, 3) @ _lin(s) + np.asarray(t)).astype(np.float32)
    v[:, :12] = p.astype('<f4').view(np.uint8).reshape(-1, 12)
    return v, p

def _al(x, a): return (x + a - 1) // a * a

D = np.diag([-1.0, 1.0, 1.0])
# ear rotation on the head (from the Fantasy's heads: every ear = 0.9 x size x R + t, the right one mirrored)
EAR_R = np.array([[0.99456, 0.09267, 0.04667], [-0.09078, 0.99500, -0.04089], [-0.05022, 0.03644, 0.99811]])

def build(face, nose, ear, head_xf, ear_xf, template=TEMPLATE):
    """face/nose/ear: part numbers; *_xf: (scale xyz, translation xyz). Returns (md, mg)."""
    md, _, T = meshes.load(template)
    F = meshes.load(f'common/chr/_face/20_EDIT/_facebase/face{face}_nose{nose:02d}.g4md')[2]
    E = meshes.load(f'common/chr/_face/20_EDIT/_ear/ear{ear:03d}.g4md')[2]
    src = [(F[0], head_xf), (F[1], head_xf), (F[2], head_xf), (E[0], ear_xf), (E[1], (D @ _lin(ear_xf[0]) @ D, np.asarray(ear_xf[1]) * D.diagonal()))]  # right ear: mirrored in x
    assert len(T) == 5 and all(t['st'] == m['st'] for t, (m, _) in zip(T, src))
    vbs, ibs, allp, vo, io = [], [], [], 0, 0
    for i, (m, (s, t)) in enumerate(src):
        v, p = _place(m, s, t); allp.append(p)
        e = T[i]['e']
        struct.pack_into('<4I', md, e, vo, io, m['nv'], len(m['idx']))
        lo, hi = p.min(0), p.max(0)
        struct.pack_into('<3f', md, e + 0x10, *((lo + hi) / 2)); struct.pack_into('<3f', md, e + 0x20, *((hi - lo) / 2))
        struct.pack_into('<I', md, e + 0x30, len(m['idx']) // 3)
        vbs.append(v.tobytes()); vo += len(vbs[-1])
        ix = m['idx']; ix = np.r_[ix, np.full(_al(len(ix), 4) - len(ix), ix[-1])]  # padded with the last index, as the game's files
        ib = ix.astype('<u2').tobytes()
        ibs.append(ib); io += len(ib)
    P = np.vstack(allp); lo, hi = P.min(0), P.max(0)
    struct.pack_into('<3f', md, 0x30, *((lo + hi) / 2)); struct.pack_into('<3f', md, 0x40, *((hi - lo) / 2))
    ib0 = _al(vo, 64)
    struct.pack_into('<2I', md, 0x50, vo, io); struct.pack_into('<I', md, 0x5C, ib0)
    mg = b''.join(vbs); mg += b'\0' * (ib0 - len(mg)); mg += b''.join(ibs); mg += b'\0' * (_al(len(mg), 64) - len(mg))
    return bytes(md), mg

if __name__ == '__main__':
    # self-check: rebuilding Ceres (face51 nose02 ear001, transforms fitted) gives back its own file, byte for byte outside positions
    md0 = open(TEMPLATE, 'rb').read(); mg0 = open(TEMPLATE[:-1] + 'g', 'rb').read()
    _, _, T = meshes.load(TEMPLATE)
    F = meshes.load('common/chr/_face/20_EDIT/_facebase/face51_nose02.g4md')[2]; E = meshes.load('common/chr/_face/20_EDIT/_ear/ear001.g4md')[2]
    def fit(a, b):
        pa = a['v'][:, :12].copy().view('<f4').reshape(-1, 3); pb = b['v'][:, :12].copy().view('<f4').reshape(-1, 3)
        X, *_ = np.linalg.lstsq(np.c_[pa, np.ones(len(pa))], pb, rcond=None)
        return X[:3], X[3]
    md, mg = build('51', 2, 1, fit(F[0], T[0]), fit(E[0], T[3]))
    assert len(md) == len(md0) and len(mg) == len(mg0), (len(md), len(md0), len(mg), len(mg0))
    dm = [hex(i) for i in range(len(md)) if md[i] != md0[i] and not (0x30 <= i < 0x50) and not ((i - 0xA0) % 0x50 in range(0x10, 0x30) and i < 0xA0 + 0x50 * 5)]
    assert not dm, dm[:20]
    A, B = np.frombuffer(mg, np.uint8), np.frombuffer(mg0, np.uint8)
    nonpos = sum(int((A[t['vb']:t['vb'] + t['nv'] * 68].reshape(-1, 68)[:, 12:] != B[t['vb']:t['vb'] + t['nv'] * 68].reshape(-1, 68)[:, 12:]).sum()) for t in T)
    assert nonpos == 0 and (A[0x27a40:] == B[0x27a40:]).all(), nonpos
    import struct as S
    for o in [0xA0 + 0x50 * i + k for i in range(5) for k in (0x10, 0x20)]:
        a, b = np.array(S.unpack_from('<3f', md, o)), np.array(S.unpack_from('<3f', md0, o)); assert np.abs(a - b).max() < 5e-3 if o < 0xA0 + 0x50 * 3 else 1e-5, (hex(o), a, b)
    print('self-check ok: rebuild of Ceres matches outside positions/bboxes')
