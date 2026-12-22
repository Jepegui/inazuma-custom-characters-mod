# Card icon from an in-game headshot of the avatar (the game's own toon render), framed like the game's face icons.
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage
from tex import g4tx

def icon(path, skin_rgb, crop=None):
    """path: screenshot with the avatar's head on the menu's blue background; skin_rgb: 0-255 face colour. -> 256x256 RGBA"""
    im = Image.open(path).convert('RGB')
    if crop: im = im.crop(crop)
    a = np.asarray(im).astype(int); r, g, b = a[..., 0], a[..., 1], a[..., 2]; H, W = r.shape
    bg = (b > r + 35) & (b > g + 5)                                       # menu background (blue)
    sk = (np.abs(a - np.asarray(skin_rgb)).max(-1) < 14)
    lab, n = ndimage.label(sk); face = lab == np.argmax(np.bincount(lab.ravel())[1:]) + 1
    chin = np.nonzero(face)[0].max()
    shirt = (np.arange(H)[:, None] > chin) & ((a.min(-1) > 200) | (b > r))   # white / light-blue kit under the chin
    fg = ~(bg | shirt)
    lab, n = ndimage.label(fg); keep = ndimage.binary_fill_holes(lab == np.argmax(np.bincount(lab.ravel())[1:]) + 1)
    alpha = Image.fromarray((keep * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.7))
    src = Image.fromarray(a.astype(np.uint8)).convert('RGBA'); src.putalpha(alpha)
    return frame(src, keep)

def frame(src, keep):
    """RGBA cut-out + its mask -> 256x256 icon with the Fantasy's framing"""
    H, W = keep.shape
    # framing of the Fantasy's 45 community icons (median of their head+hair box): 145 px wide, top at y 52, centre x 132;
    # a tall cut-out (long hair) is held to 200 px high so the face does not end up tiny or huge
    ys, xs = np.nonzero(keep)
    k = min(145 / (xs.max() - xs.min() + 1), 200 / (ys.max() - ys.min() + 1))
    sm = src.resize((round(W * k), round(H * k)), Image.LANCZOS)
    out = Image.new('RGBA', (256, 256), (0, 0, 0, 0))
    out.alpha_composite(sm, (round(132 - (xs.min() + xs.max()) / 2 * k), round(52 - ys.min() * k)))
    return out
