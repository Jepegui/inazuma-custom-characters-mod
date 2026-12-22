# Render the built head + hairs to an RGBA image (front view, toon shading, outline): the card icon without a print.
import numpy as np, tex, extrair
from PIL import Image, ImageFilter

class _Disk:
    def ler(self, p): return open(p, 'rb').read()
def _meshes(p): return extrair.ler_modelo(_Disk(), p)['malhas']

def _tex(p): return {k: np.asarray(v).astype(np.float32) / 255 for k, v in tex.g4tx(p).items() if v is not None}

def _sample(T, uv):   # bilinear
    h, w = T.shape[:2]; x = np.clip((uv[:, 0] % 1) * w - 0.5, 0, w - 1); y = np.clip((uv[:, 1] % 1) * h - 0.5, 0, h - 1)
    a, b = x.astype(int), y.astype(int); c, d = np.minimum(a + 1, w - 1), np.minimum(b + 1, h - 1); x, y = (x - a)[:, None], (y - b)[:, None]
    return (T[b, a] * (1 - x) + T[b, c] * x) * (1 - y) + (T[d, a] * (1 - x) + T[d, c] * x) * y

OC = {}; SP = {}
def raster(W, H, items, S, cx, cy, yaw=0.0, pitch=0.0, dist=0.7, far=-1e9):
    """items: [(pos, nor, uv, idx, texture RGBA float, tint rgb, id)] -> colour, alpha, depth, id buffers"""
    col = np.zeros((H, W, 3), np.float32); al = np.zeros((H, W), np.float32); zb = np.full((H, W), -1e9, np.float32); ib = np.zeros((H, W), np.int32)
    cyw, syw, cp, sp = np.cos(yaw), np.sin(yaw), np.cos(pitch), np.sin(pitch)
    Ry = np.array([[cyw, 0, -syw], [0, 1, 0], [syw, 0, cyw]]); Rx = np.array([[1, 0, 0], [0, cp, sp], [0, -sp, cp]]); R = Ry @ Rx
    L = np.array([0, 0.866, 0.5])   # from 60 degrees above, as on the Fantasy's cards
    for pos, nor, uv, idx, T, tint, mid in items:
        P = (pos - [cx, cy, 0]) @ R; N = nor @ R
        f = dist / (dist - P[:, 2]); X = W / 2 + P[:, 0] * S * f; Y = H / 2 - P[:, 1] * S * f; Z = P[:, 2]  # camera dist m in front
        for t in idx.reshape(-1, 3):
            xs_, ys_ = X[t], Y[t]
            x0, x1 = max(0, int(np.floor(xs_.min()))), min(W - 1, int(np.ceil(xs_.max()))); y0, y1 = max(0, int(np.floor(ys_.min()))), min(H - 1, int(np.ceil(ys_.max())))
            if x0 > x1 or y0 > y1: continue
            d = (ys_[1] - ys_[2]) * (xs_[0] - xs_[2]) + (xs_[2] - xs_[1]) * (ys_[0] - ys_[2])
            if abs(d) < 1e-12: continue
            gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
            l0 = ((ys_[1] - ys_[2]) * (gx - xs_[2]) + (xs_[2] - xs_[1]) * (gy - ys_[2])) / d
            l1 = ((ys_[2] - ys_[0]) * (gx - xs_[2]) + (xs_[0] - xs_[2]) * (gy - ys_[2])) / d
            l2 = 1 - l0 - l1; m = (l0 >= 0) & (l1 >= 0) & (l2 >= 0)
            if not m.any(): continue
            z = l0 * Z[t[0]] + l1 * Z[t[1]] + l2 * Z[t[2]]
            yy, xx = gy[m].astype(int), gx[m].astype(int); z = z[m]
            u = l0[m, None] * uv[t[0]] + l1[m, None] * uv[t[1]] + l2[m, None] * uv[t[2]]
            c = _sample(T, u); a = c[:, 3]
            ok = (z > far) & (z > zb[yy, xx] - (0.02 if mid in (1, 2) else 0)) & (a > 0.5 if mid >= 10 else a > 0.02)  # face parts sit a bit inside the face
            if not ok.any(): continue
            n = l0[m, None] * N[t[0]] + l1[m, None] * N[t[1]] + l2[m, None] * N[t[2]]; n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-6)
            shade = np.ones(len(n))   # only hair is shaded on the cards
            if OC.get(mid) is not None:   # hairs: painted shadows of their own texture (oc: R,G 255 lit .. 0 deep)
                o = _sample(OC[mid], u); t = n @ L + 1.2 * ((o[:, 0] + o[:, 1]) / 2 - 0.5)  # oc biases the toon light
                shade = np.where(t > 0.9, 1.0, 0.68)
            rgb = c[:, :3] * tint * shade[:, None]
            # hair shine as in the game's own cards: the highlight by angle (sp) where the hair allows it (spm)
            if SP.get(mid): sp, spm = SP[mid]; rgb = rgb + shade[:, None] * _sample(spm, u)[:, :3] * _sample(sp, np.c_[n[:, 0], -n[:, 1]] * 0.499 + 0.5)[:, :3]
            yy, xx, rgb, a, z = yy[ok], xx[ok], rgb[ok], a[ok], z[ok]
            if mid in (1, 2):  # face parts drawn over the face with their alpha
                col[yy, xx] = col[yy, xx] * (1 - a[:, None]) + rgb * a[:, None]
            else:
                col[yy, xx] = rgb; al[yy, xx] = 1; zb[yy, xx] = z; ib[yy, xx] = mid
    return col, al, zb, ib

def outline(col, al, zb, ib, k=2):
    e = np.zeros(al.shape, bool)
    for dy, dx in ((0, 1), (1, 0), (1, 1), (1, -1)):
        a2 = np.roll(np.roll(al, dy, 0), dx, 1); z2 = np.roll(np.roll(zb, dy, 0), dx, 1); i2 = np.roll(np.roll(ib, dy, 0), dx, 1)
        e |= (al != a2) | ((i2 != ib) & (al > 0) & (a2 > 0) & (np.abs(zb - z2) > 0.004)) | ((al > 0) & (a2 > 0) & (np.abs(zb - z2) > 0.012))
    e[0] = e[:, 0] = e[:, -1] = False   # np.roll wraps round the edges
    e = np.asarray(Image.fromarray((e * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(2 * k - 1))) > 0
    col = col.copy(); col[e] = col[e] * 0.35; al = np.maximum(al, e)
    return col, al

FAR = 0.08   # metres, fitted to the Fantasy's 45 front images (94 % overlap)
def render(head, hairs, skin, Q=3):
    """head: path of our .g4md; hairs: [(path .g4md, game texture path, tint rgb)] -> the two 256x256 images of a card icon (RGBA PIL):
    the whole head, drawn behind the card's body, and what is in front of the body: nothing further back than FAR from the chin.
    One fixed camera on the face, fitted to the Fantasy's 45 icons (median error 0-3 px): no perspective, 384 px a metre,
    0.1625 rad from above, the chin at (129, 191); long hair runs off the card.
    The big and muscular bodies' heads (the Fantasy has none) are drawn smaller, to the widest face of the others, 0.2344 m"""
    W = H = 256 * Q; pitch = 0.1625
    hm = _meshes(head); T = _tex(head[:-2] + 'tx'); row = head.rsplit('/', 1)[1][:-5]
    face, parts = T[f'{row}_face_10'], T[f'{row}_parts_10']
    skinT = np.ones((1, 1, 4), np.float32); skinT[..., :3] = skin
    items = []
    for i, m in enumerate(sorted(hm, key=lambda x: x['i'])):
        tx = face if i == 0 else parts if i in (1, 2) else skinT
        items.append((m['pos'], m['nor'], m['uv'], m['idx'], tx, np.ones(3), i))
    OC.clear(); SP.clear()
    for j, (p, tp, tint) in enumerate(hairs):
        oc = [v for k, v in _tex(tp).items() if k.endswith('hair_10oc')]
        X = _tex(tp); T = next(v for k, v in X.items() if k.endswith('_10')).copy(); M = next((v for k, v in X.items() if k.endswith('_10msk') and v.shape == T.shape), None)
        T[..., :3] *= np.asarray(tint) if M is None else 1 - M[..., 1:2] + M[..., 1:2] * np.asarray(tint)   # bows and the like in a hair keep their colour
        OC[10 + j] = oc[0] if oc and tp.endswith(p.rsplit('/', 1)[1][:-5] + '.g4tx') else None   # only baked hairs (UVs 0..1)
        sp, spm = (next((v for k, v in X.items() if k.endswith(e)), None) for e in ('_10sp', '_10spm')); SP[10 + j] = OC[10 + j] is not None and sp is not None and spm is not None and (sp, spm)
        for m in _meshes(p): items.append((m['pos'], m['nor'], m['uv'], m['idx'], T, np.ones(3), 10 + j))
    big = max(1, np.ptp(items[0][0][:, 0]) / 0.2344); S = 384 * Q / big
    chin = items[0][0][items[0][0][:, 1].argmin()]   # the face's lowest point
    cy = chin[1] - (chin[2] * np.sin(pitch) + (H / 2 - 191 * Q) / S) / np.cos(pitch)
    chin_z = (chin[1] - cy) * np.sin(pitch) + chin[2] * np.cos(pitch); out = []
    for far in (-1e9, chin_z - FAR * big):
        col, al = outline(*raster(W, H, items, S, -Q / S, cy, pitch=pitch, dist=1e6, far=far))
        out.append(Image.fromarray(np.dstack([np.clip(col, 0, 1) * 255, al * 255]).astype(np.uint8), 'RGBA').resize((256, 256), Image.LANCZOS))
    return out
