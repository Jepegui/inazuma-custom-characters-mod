# The editor's face rig, read from the game: every editor mesh (head, ears, hair, accessory) is skinned to the body's editor
# skeleton, whose face bones the avatar code moves by chara_edit's parameter table. Same as the Fantasy's 45 bakes to 0.001 mm.
import re, struct, zlib, functools, numpy as np
import hair  # noqa: puts moteur on the path
from moteur import anim, cfgbin, modele
from fonte import F_
C = lambda n: zlib.crc32(n.encode())
PAIR = lambda n: (C('l_' + n), C('r_' + n))
CHK, JWL, EAR, EYE = PAIR('chk1_1_0'), PAIR('jwl_1_0'), PAIR('ear1_1_0'), PAIR('eyeSP_1_0')
HEAD = C('c_head_1_0')
SKELETON = {1: 'c000201', 2: 'c000101', 3: 'c000401', 4: 'c000201', 5: 'c000301', 6: 'c000301', 7: 'c000401'}
APPLY = {1: 'Small', 2: 'Male', 3: 'Big', 4: 'Smallfat', 5: 'Tall', 6: 'Tallmuscle', 7: 'Muscle'}   # chara_edit's isApply* columns (female = male's values)
# (bone, parameter: 0-2 move x y z, 3 scale, 4-6 scale x y z, 7-9 turn x y z) -> (field of the avatar code, its number of steps)
SLIDER = {**{(b, 0): (5, 15) for b in CHK}, **{(b, 0): (6, 15) for b in JWL}, (C('c_jwl_1_0'), 1): (7, 15), (C('c_nose1_1_0'), 1): (50, 7),
          **{(b, 1): (17, 15) for b in EYE}, **{(b, 8): (18, 15) for b in EYE}, (C('c_mthSP_1_0'), 7): (52, 15), **{(b, 1): (66, 7) for b in EAR}, **{(b, 3): (67, 7) for b in EAR}}

def facebase(r):
    """the game's chara_edit_parts_type_config: face shape 6 changes the head of the tall and big bodies only"""
    b = {1: '53', 2: '51', 3: '56', 4: '53', 5: '55', 6: '55', 7: '56'}[int(r[1])]
    return '6' + b[1] if r[4] == 6 and b in ('55', '56') else b

def rdbn(d, table):
    """rows of one table of an RDBN .cfg.bin, as dicts (strings left as offsets)"""
    u = lambda f, o: struct.unpack_from('<' + f, d, o); H = 0x50
    assert d[:4] == b'RDBN'
    to, _, fo, _, ro, rn, hs, _, _, vo = u('10H', 0x24)
    for i in range(rn):
        ti, _, off, size, count, crc = u('HHIIII', H + ro * 4 + 0x20 * i)
        if crc != C(table): continue
        f0, fn = u('HH', H + to * 4 + 0x20 * ti + 8)
        F = [u('IHHIII', H + fo * 4 + 0x20 * k) for k in range(f0, f0 + fn)]
        return [{c: u('f' if t == 0x0d else 'I' if s == 4 else 'B', H + vo * 4 + off + n * size + o)[0] for c, t, _, s, o, _ in F} for n in range(count)]
    raise KeyError(table)

@functools.lru_cache(None)
def _edit(table):
    k = max(k for k in F_.todos() if re.fullmatch(r'common/gamedata/character/chara_edit_[\d.]+cfg\.bin', k))
    return rdbn(F_.ler(k), table)

@functools.lru_cache(None)
def _table():
    T = _edit('m_CharaEditPartsParamDataList'); names = ['partsID', 'paramType', 'paramDefault', 'paramMax', 'paramMin', 'resourceName'] + ['isApply' + a for a in APPLY.values()]
    return [{n: t[C(n)] for n in names} for t in T]

def params(r):
    """{bone crc (0 = the face's textures): {parameter: value}} of the avatar record r, the body's own defaults included"""
    T = _table(); shape = C('face_mdl_type_0%d' % r[4]); body = 'isApply' + APPLY[int(r[1])]; out = {}
    plain = T[0]['partsID']   # face shape 1; shape 6 is a head of its own on some bodies and has no rows: it uses these
    if not any(t['partsID'] == shape for t in T): shape = plain
    jaw = {*CHK, *JWL, C('c_jwl_1_0')}; any_body = {}
    for t in T:
        b, p = t['resourceName'], t['paramType']
        if not b or (b in jaw and t['partsID'] != shape): continue
        own = any(t['isApply' + a] for a in APPLY.values())
        if own and not t[body]: continue
        f = SLIDER.get((b, p)); v = t['paramDefault']
        if f: v = t['paramMin'] + (t['paramMax'] - t['paramMin']) * r[f[0]] / (f[1] - 1)
        (out if own or b in jaw else any_body).setdefault(b, {})[p] = v
    return {**any_body, **out}   # the ears have rows for every body and, for big ones, rows of their own

EYES, MOUTH = 6, 10   # kinds of face part
def texture(r, kind):
    """{parameter: its middle value} of a painted face part on the body of r (the parts differ in size and place between bodies)"""
    v = next(t[C('partsParamData')] for t in _edit('m_CharaEditPartsParamInfoList') if t[C('partsType')] == kind)   # count << 16 | first row
    return {t['paramType']: t['paramDefault'] for t in _table()[v & 0xffff:][:v >> 16] if t['isApply' + APPLY[int(r[1])]] and not t['resourceName']}

def _turn(a, axis):
    c, s = np.cos(a), np.sin(a); i, j = ((1, 2), (2, 0), (0, 1))[axis]; R = np.eye(3); R[i, i] = R[j, j] = c; R[i, j] = -s; R[j, i] = s
    return R

@functools.lru_cache(None)
def _skeleton(name):
    """the bones, and where the meshes hang from the head bone: offset and scale"""
    p = f'common/chr/_face/20_EDIT/_bodySK/{name}_edit/{name}_edit'; L = [v for _, v in cfgbin.lire(F_.ler(p + '.objbin')) if v]
    pos, sc = (next(v[1:] for v in L if v[0] == 'meshAttachOffset_' + k) for k in ('pos', 'scale'))
    return anim.lire_g4sk(F_.ler(p + '.g4sk')), np.array(pos, float), np.array(sc * 3 if len(sc) == 1 else sc, float)

def _rig(r):
    """(bones, pose of every bone, rest pose, offset, scale); poses are 4x4, column vectors"""
    S, pos, sc = _skeleton(SKELETON[int(r[1])]); par = params(r); W, W0 = [], []
    for o in S:
        x, y, z, w = np.array(o['r']) / np.linalg.norm(o['r'])
        R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                      [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * np.array(o['e'])
        m0 = np.eye(4); m0[:3, :3] = R; m0[:3, 3] = o['t']; m = m0.copy(); p = par.get(o['crc'], {})
        if o['crc'] in EAR: m[:3, :3] = m[:3, :3] @ _turn(np.pi / 16 * (1 if o['crc'] == EAR[0] else -1), 2)   # every ear of the Fantasy is turned so
        m[:3, 3] += [p.get(k, 0) for k in (0, 1, 2)]
        for k in (7, 8, 9): m[:3, :3] = m[:3, :3] @ _turn(p.get(k, 0), k - 7)
        m[:3, :3] = m[:3, :3] * (p.get(3, 1) * np.array([p.get(k, 1) for k in (4, 5, 6)]))
        up = o['parent']; W.append(W[up] @ m if up >= 0 else m); W0.append(W0[up] @ m0 if up >= 0 else m0)
    return S, W, W0, pos, sc

_rows = lambda T: np.vstack([T[:3, :3].T, T[:3, 3]])   # 4x4 -> the 4x3 that multiplies (x y z 1) rows

def bone_xf(r):
    """crc32(bone) -> (4x3) affine, editor mesh -> model space, for the avatar record r; bones not here ride the head"""
    S, W, W0, pos, sc = _rig(r); A = np.diag([*sc, 1.]); A[:3, 3] = next(w[:3, 3] for o, w in zip(S, W0) if o['crc'] == HEAD) + pos
    return {o['crc']: _rows(w @ np.linalg.inv(w0) @ A) for o, w, w0 in zip(S, W, W0)}

def ear_xf(r):
    """the ear meshes' (left, right) 4x3 affines: they are drawn around the ear bone, not around the head"""
    S, W, W0, pos, sc = _rig(r)
    # shortcut: on big bodies the ear parameter (1.8) already holds the body's size, so the mesh scale (1.6) is left out: with
    # both, ears would be 3.2 times a normal one's, out of the hair. No Fantasy character has that body: check with one in game
    if sc[0] != sc[1]: sc = np.ones(3)
    out = {}
    for o, w, w0 in zip(S, W, W0):
        if o['crc'] in EAR: A = np.diag([*sc, 1.]); A[:3, 3] = w0[:3, :3].T @ pos; out[o['crc']] = _rows(w @ A)
    return [out[c] for c in EAR]

def palette(md):
    md = bytes(md); n = struct.unpack_from('<H', md, 0x24)[0]
    a = modele._table(md, 0x74); crcs = struct.unpack_from('<%dI' % ((modele._table(md, 0x76) - a) // 4), md, a)
    nm = struct.unpack_from('<H', md, 0x20)[0]
    L = max(struct.unpack_from('<H', md, 0xA0 + 0x50 * i + 0x3A)[0] + md[0xA0 + 0x50 * i + 0x3C] for i in range(nm))
    return [crcs[v] for v in struct.unpack_from('<%dH' % L, md, modele._table(md, 0x82))]

def deform(md, mg, xf, meshes=None, pal=None):
    """positions of the meshes (default all) -> skinned with the bone affines xf (missing bones -> c_head); returns new mg"""
    md, mg = bytes(md), bytearray(mg); pal = pal or palette(md); H = xf[zlib.crc32(b'c_head_1_0')]
    for i in (meshes if meshes is not None else range(struct.unpack_from('<H', md, 0x20)[0])):
        e = 0xA0 + 0x50 * i; vb, _, nv, _ = struct.unpack_from('<4I', md, e); st = md[e + 0x3E]; p0 = struct.unpack_from('<H', md, e + 0x3A)[0]
        v = np.frombuffer(bytes(mg[vb:vb + nv * st]), np.uint8).reshape(nv, st)
        p = np.c_[v[:, :12].copy().view('<f4').reshape(-1, 3).astype(float), np.ones(nv)]
        w = v[:, 36:52].copy().view('<u2').astype(float) / 65535; bi = v[:, 52:60].astype(int)
        q = np.zeros((nv, 3))
        for k in range(8):
            Xs = np.array([xf.get(pal[p0 + b], H) for b in bi[:, k]])
            q += w[:, k:k + 1] * np.einsum('ni,nij->nj', p, Xs)
        q /= w.sum(1, keepdims=True)
        out = v.copy(); out[:, :12] = q.astype('<f4').view(np.uint8).reshape(nv, 12)
        mg[vb:vb + nv * st] = out.tobytes()
    return bytes(mg)
