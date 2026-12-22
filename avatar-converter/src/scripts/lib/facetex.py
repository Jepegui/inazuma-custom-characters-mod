# Avatar code -> the face's parts placements for comp.render (any code). Placements = the game's texPartsDefaultPose
# table (category and part scale/offset) + slider rules fitted on the Fantasy's 45 baked editor faces (cells.npy).
import colorsys
import numpy as np
import tables as TB
from catalogue import name
import facedeform as fd
MX = 511.3   # mirror axis of the cell (the eyes' fitted centres sit 0.35 px left of 256)

def hsv(h, s, v):   # the game's 64-step HSV (Fantasy's skin #FBC8B4 = 3/18/63 only fits /64)
    return np.array(colorsys.hsv_to_rgb(h / 64, s / 64, v / 64))

def part_num(f, r): return name(f, r[f], r[0]).split('_')[1]

def body_size(r, kind, v, w):
    """how much bigger the body of r draws a part than the normal body, at slider value v (7 = middle, w = its half range)"""
    # shortcut: eyebrows keep the normal body's rule (the game's small/tall values made 7 of 10 Fantasy faces worse), until that rule is exact
    a, b = (fd.texture(x, kind)[3] + w * (v - 7) / 7 for x in (r, [0, 2]))
    return a / b

def placements(r):
    eye, pup, hl, brow, mouth = (name(f, r[f], r[0]) for f in (16, 27, 44, 57, 51))
    # eye: x/y from the table (rms 0.4 px), scale x slider 19 (rms 0.8 %)
    pox, poy = TB.po(eye)
    se = 0.33 * TB.ps(eye)[0] * (0.8498 + 0.0014 * r[17] + 0.001 * r[18] + 0.0152 * r[19] + 0.0046 * r[20])
    se *= body_size(r, fd.EYES, r[19], 0.12)
    E = [se, 0, 255.65 - 256 * (0.395 + pox), 255.6 + 256 * (0.06 - poy)]
    # pupil: absolute place in the cell (rms 2 px); size from sliders 29/30 (rms ~8 %)
    sp = 0.33 * 0.67 * TB.ps(pup)[0] * (0.4378 + 0.0034 * r[28] + 0.0163 * r[29] + 0.0448 * r[30] + 0.0041 * r[31])
    Pp = [sp, 0, 256 - 256 * (0.3419 - 0.0007 * r[28] + 0.0043 * r[29] + 0.0002 * r[30] - 0.0002 * r[31]),
          256 - 256 * (-0.1016 + 0.0075 * r[28] + 0.0012 * r[29] + 0.0011 * r[30] - 0.005 * r[31])]
    # brow (15 Fantasy brows): rotation rms 0.4 deg, scale 3 %, place 4-7 px
    bx, by = TB.po(brow); s = r[58:62]
    B = [0.35 * TB.ps(brow)[0] * (0.876 - 0.531 * bx - 0.977 * by - 0.001 * s[0] - 0.008 * s[1] + 0.03 * s[2] + 0.007 * s[3]),
         25.62 + 1.087 * bx + 26.02 * by - 0.017 * s[0] - 0.068 * s[1] - 0.051 * s[2] - 3.799 * s[3],
         160.19 - 255.5 * bx + 20.95 * by + 1.265 * s[0] - 3.318 * s[1] + 0.029 * s[2] + 0.309 * s[3],
         226.06 + 411.2 * bx + 131.7 * by - 1.931 * s[0] - 2.13 * s[1] - 0.9 * s[2] + 0.867 * s[3]]
    # mouth: table place; its height slider 52 moves the mouth mesh, slider 53 its width (Avatar 1, checked in game)
    M = [0.5 * TB.ps(mouth)[0] * (1 + 0.035 * (r[53] - 7)), 0, 256, 256 + 0.6 * 256]
    M[0] *= body_size(r, fd.MOUTH, r[53], 0.25)
    mir = lambda p: [p[0], -p[1], MX - p[2], p[3]]
    R = dict(eye=eye.split('_')[1], pupil=pup.split('_')[1], hl=hl.split('_')[1], brow=brow.split('_')[1], mouth=mouth.split('_')[1],
             eyeswap=True, pupilswap=True, browswap=True,
             # L = the left of the picture. The Fantasy's baked faces have the two eyes' colours the other way round: the game's editor wins (seen 20/12/2026)
             eyecol=dict(L=hsv(*r[21:24]), R=hsv(*r[24:27])), iris=dict(L=hsv(*r[32:35]), R=hsv(*r[35:38])),
             centre=dict(L=hsv(*r[38:41]), R=hsv(*r[41:44])), browcol=hsv(*r[62:65]), lipcol=hsv(*r[54:57]),
             L=dict(eye=E, pupil=Pp, brow=B), R=dict(eye=mir(E), pupil=mir(Pp), brow=mir(B)), mouthP=M)
    _highlight(R, r)
    return R

def _bb(m):
    ys, xs = np.nonzero(m > 0.5); return xs.min(), xs.max(), ys.min(), ys.max()

def _highlight(R, r):
    """highlight centre from the pupil (Fantasy, 18 faces): (-0.228 + 0.071 (s46 - 6), -0.335 - 0.071 (s45 - 9)) pupil units,
    same image direction on both eyes; size 0.14 pupil units for highlight_01 at s47 = 3, +11.5 % a step"""
    from comp import part, warp
    sp = R['L']['pupil'][0]; u = 256 * sp
    k = 1 + 0.115 * (r[47] - 3)
    h1, m1 = part('highlight', '01', 'L'); a1 = np.clip(m1[..., 1] - m1[..., 0], 0, 1)[:512, :512]
    base = np.sqrt((a1 > 0.5).sum()) / 256          # highlight_01 blob size at scale 1, in cell units
    for side in 'LR':
        ox, oy = R[side]['pupil'][2:]
        hi, hm = part('highlight', R['hl'], side)
        p = [0.14 * sp / base * k, 0, 256, 256]
        m = np.clip(warp(hm, p)[..., 1] - warp(hm, p)[..., 0], 0, 1); ys, xs = np.nonzero(m > 0.5)
        if not len(xs): ys, xs = np.nonzero(warp(hi, p)[..., 3] > 0.5)   # parts drawn in the image alpha, not the mask
        if not len(xs): ys, xs = np.array([256.]), np.array([256.])
        tx = ox + u * (-0.228 + 0.071 * (r[46] - 6)); ty = oy + u * (-0.335 - 0.071 * (r[45] - 9))
        p[2] += tx - xs.mean(); p[3] += ty - ys.mean()
        R[side]['hl'] = p
