# Avatar code -> test-mod files, for ANY code: built from the game's editor parts with rules learnt from the Fantasy's
# baked editor characters (lib: avatar_build = head/hair bones, facetex = face parts placement, avatar_icon = card icon).
#   python3 build_avatar.py <code> <row cNNNNNNNN> <out dir> [headshot.png [x0,y0,x1,y1]]
import sys, os, re, struct, zlib, json
import numpy as np, etcpak
from PIL import Image
import avcode, avatar_build as ab, facetex, tex, hairtex
from catalogue import name
from avatar_head import retex, rename_tex, rigid, _check_tex
import comp
from comp import render
from fonte import F_
from paths import FANTASY

FINN = FANTASY + 'c90800070_Finn/Model/c90800070.g4tx'   # container: same image layout as the editor faces
ICON0 = FANTASY + 'c90800070_Finn/Face/c90800070_l.g4tx'
TEMPLATE_ID = 'c90800210'   # head.TEMPLATE's texture names

def put_image(tx, nm, rgba):
    """replace image nm of a g4tx (BC7, DX10) with rgba (uint8 HxWx4), mipmaps rebuilt"""
    d = bytearray(tx); n = struct.unpack_from('<H', d, 0x20)[0]; deb = len(d) - struct.unpack_from('<I', d, 0x2C)[0]
    noms = [m.group()[:-1].decode() for m in re.finditer(rb'[A-Za-z][A-Za-z0-9_]{3,40}\x00', bytes(d[:deb]))][-n:]
    off, t = struct.unpack_from('<II', d, 0x60 + noms.index(nm) * 0x30 + 4); a = deb + off
    assert d[a + 84:a + 88] == b'DX10' and struct.unpack_from('<I', d, a + 128)[0] == 98
    h, w = struct.unpack_from('<II', d, a + 12); mips = struct.unpack_from('<I', d, a + 28)[0]
    im = Image.fromarray(rgba); assert im.size == (w, h), (im.size, w, h); pay = b''
    for i in range(mips):
        ww, hh = max(w >> i, 4), max(h >> i, 4)
        pay += etcpak.compress_bc7((im if i == 0 else im.resize((ww, hh), Image.BOX)).tobytes(), ww, hh)
    assert len(pay) == t - 148; d[a + 148:a + t] = pay
    return bytes(d)

def face_tex(r, row):
    comp._f.clear()   # decoded parts, 800 MB an avatar: keep one avatar's only
    skin = np.array(ab.hsv64(*r[8:11]))
    mark = name(68, r[68], r[0])
    face = np.ones((1024, 2048, 3)) * skin
    if mark.startswith('face_') and mark != 'face_00':
        # face mark, stretched over the face: where its mask is red it multiplies the skin (freckles, exact to 1/255);
        # where green it is the code's mark colour (fields 69-71) x the part (paint, scars; Fantasy, 1-3 % mean error)
        T = tex.g4tx(f'dx11/chr/_face/20_EDIT/_facetex/00_face/{mark}.g4tx')
        P = np.asarray(T[mark].convert('RGB').resize((2048, 1024), Image.BILINEAR)) / 255.
        g = (np.asarray(T[mark + 'msk'].convert('RGBA').resize((2048, 1024), Image.BILINEAR)) / 255.)[..., 1:2]
        face = (1 - g) * face * P + g * np.array(ab.hsv64(*r[69:72])) * P
    R = facetex.placements(r)
    A = np.zeros((1024, 2048, 4))
    for cy in range(2):
        for cx in range(4): A[cy * 512:(cy + 1) * 512, cx * 512:(cx + 1) * 512] = render(R, (cy, cx))
    parts = np.dstack([np.where(A[..., 3:] > 1e-3, A[..., :3], skin), A[..., 3]])
    u8 = lambda x: (np.clip(x, 0, 1) * 255 + 0.5).astype(np.uint8)
    face = u8(np.dstack([face, np.ones((1024, 2048))])); parts = u8(parts)
    tx = rename_tex(open(FINN, 'rb').read(), 'c90800070', row); _check_tex(tx)
    tx = put_image(put_image(tx, f'{row}_face_10', face), f'{row}_parts_10', parts)
    return tx, face, parts

def build(code, row, out, headshot=None, crop=None):
    _, r = avcode.unpack(code.replace(' ', ''))
    hid = lambda i: f'h{row[1:]}{i}'
    for d in (f'Head/{row}', 'Face'): os.makedirs(f'{out}/{d}', exist_ok=True)
    # head: bones from the code, texture names -> ours, rigid on the head bone (our row's base is an editor extra)
    md, mg = ab.build_head(r)
    sfx = [n.split('_', 1)[1] for n in tex.g4tx(FINN)]
    md = rigid(retex(md, TEMPLATE_ID, row, sfx))
    tx, face, partsimg = face_tex(r, row)
    for ext, b in (('g4md', md), ('g4mg', mg), ('g4tx', tx)): open(f'{out}/Head/{row}/{row}.{ext}', 'wb').write(b)
    # extra meshes: front hair, back hair (hairF/hairB, or a whole hairU), accessory; each with its colour in the material
    hairs = []
    col = ab.hsv64(*r[13:16])
    parts = []
    for f in (12, 11):
        nm = name(f, r[f], r[0]).split()[0]
        if nm.startswith('hair') and nm != 'hairU026':   # no. 71 is the bald head: a 1.6 mm cube inside it
            txp = f'_face/20_EDIT/_hair{nm[4]}/{nm}M.g4tx'
            parts.append((nm, f'_hair{nm[4]}', col, txp if F_.existe('dx11/chr/' + txp) else None))
    an = name(72, r[72], r[0])
    if an.startswith('accessory'):
        # the big and muscular bodies wear 001-020 in their own "_07" size (m_CharaEditPartsBodyTypeDataList)
        if r[1] in (3, 7) and F_.existe(f'common/chr/_face/20_EDIT/_accessory/{an}_07.g4md'): an += '_07'
        parts.append((an, '_accessory', ab.hsv64(*r[73:76]), '_face/20_EDIT/_accessorytex/accessory_10.g4tx'))
    for i, (nm, folder, c, txp) in enumerate(parts, 1):
        if not F_.existe(f'common/chr/_face/20_EDIT/{folder}/{nm}.g4md'): folder = '_hairB'   # hairU045's mesh is only there
        hmd, hmg = ab.build_hair(f'common/chr/_face/20_EDIT/{folder}/{nm}', r, c)
        os.makedirs(f'{out}/Hair/{hid(i)}', exist_ok=True)
        if nm.startswith('hair'):
            # the editor's hair UVs point into the shared 4096 shading atlas; with the small M texture they wrap and give
            # dark blotches. As the Fantasy does: own texture with the atlas tile cut out, UVs moved to 0..1
            hmd, hmg, htx = hairtex.bake(hmd, hmg, hid(i), txp and 'dx11/chr/' + txp, 16 if nm[4] == 'U' else 32)
            open(f'{out}/Hair/{hid(i)}/{hid(i)}.g4tx', 'wb').write(htx); txp = f'_face/97_CUSTOM/{hid(i)}/{hid(i)}.g4tx'
        open(f'{out}/Hair/{hid(i)}/{hid(i)}.g4md', 'wb').write(hmd); open(f'{out}/Hair/{hid(i)}/{hid(i)}.g4mg', 'wb').write(hmg)
        hairs.append((hid(i), nm, txp))
    # card icon: from an in-game headshot if given, else our own toon render of the built head and hairs (no print needed)
    if headshot:
        import avatar_icon
        ics = [avatar_icon.icon(headshot, tuple(round(c * 255) for c in ab.hsv64(*r[8:11])), crop)] * 2
    else:
        import headrender
        ics = headrender.render(f'{out}/Head/{row}/{row}.g4md', [(f'{out}/Hair/{h}/{h}.g4md', f'{out}/Hair/{h}/{h}.g4tx' if t.startswith('_face/97') else 'dx11/chr/' + t, c)
                               for (h, _, t), (_, _, c, _) in zip(hairs, parts)], np.asarray(ab.hsv64(*r[8:11])))
    if True:
        it = rename_tex(open(ICON0, 'rb').read(), 'c90800070', row)
        for k in (1, 2): it = put_image(it, f'{row}_{k}_l00', np.asarray(ics[k - 1]))   # 1 behind the card's body, 2 in front of it
        open(f'{out}/Face/{row}_l.g4tx', 'wb').write(it)
    # self-checks: every image of our texture is referenced by the head; written images read back as written
    for k in tex.g4tx(f'{out}/Head/{row}/{row}.g4tx'):
        assert struct.pack('<I', zlib.crc32(k.encode())) in md or k.endswith('parts_10msk'), k
    T = tex.g4tx(f'{out}/Head/{row}/{row}.g4tx')
    for nm_, ref in ((f'{row}_face_10', face), (f'{row}_parts_10', partsimg)):
        assert np.abs(np.asarray(T[nm_]).astype(int) - ref).mean() < 3, nm_
    hexc = lambda c: '0x%02X%02X%02XFF' % tuple(round(x * 255) for x in c)
    # editor-made extras' chara_model rows: (sex, body) -> row (body cell, uniform and base head of that body)
    FROM = {(0, 2): '0xBA0FC5BA', (1, 2): '0xFF4EF207', (0, 5): '0x9107AD66', (0, 6): '0x9107AD66',
            (0, 1): '0x2220F813', (1, 1): '0xEEE16741', (1, 5): '0x9107AD66', (0, 3): '0xEA7D755B', (1, 3): '0xB22A0C95', (0, 4): '0x2220F813', (1, 4): '0x6869BDCD',
            (1, 6): '0x9107AD66', (0, 7): '0xEA7D755B'}   # no extra has these (other body's row): the pack's own body cell says which
    borrowed = (r[0], r[1]) in ((1, 5), (0, 4), (1, 6), (0, 7), (0, 6))
    assert (r[0], r[1]) in FROM, 'no base row for sex %d / body %d' % (r[0], r[1])
    # model scale: the editor's height setting (field 2, 4 = normal) -> 1 + 0.01 * (h - 4) (all 45 Fantasy characters)
    # on the chara_scale row of the body (crc32 of its name)
    BODY = {(0, 1): 'body_small', (1, 1): 'body_smallfemale', (0, 2): 'body_male', (1, 2): 'body_female', (0, 5): 'body_tall', (1, 5): 'body_tallfemale', (0, 6): 'body_tallmuscle',
            (0, 3): 'body_big', (1, 3): 'body_bigfemale', (0, 4): 'body_smallfat', (1, 4): 'body_smallfatfemale', (1, 6): 'body_tallmusclefemale', (0, 7): 'body_muscle'}
    scale = round(1 + 0.01 * (int(r[2]) - 4), 2)
    # third cell of the look's exmesh row = the body's skeleton group (0 normal, 1 small, 2 tall, 3 big; the game's chara_parts)
    look_body = {1: 1, 2: 0, 3: 3, 4: 1, 5: 2, 6: 2, 7: 3}[int(r[1])]
    # added chest of the girls (field 3: small, medium, large; the game's own labels) -> chara_model col 31 = 1, 2, 3
    body_cells = {'col_31': int(r[3]) + 1 if r[0] else 0}
    # outfit style (fields 77-79: collar, sleeves, hem), as the game reads its own avatars (nie.exe v7.2.1 RVA 0x1738410, 0x180D883):
    # col 12 raised collar, col 13 shirt out, col 32 cut of the kit (1 bare shoulders, 7 knotted shirt); 0 too, over the base row's
    body_cells.update(col_12=int(r[77] == 1), col_13=int(r[79] == 1), col_32=1 if r[78] == 1 else 7 if r[79] == 2 else 0)
    # a borrowed row forces its own body's shirt (col 2): cleared. Its outfit has no version for the girls' big and tall bodies
    # (they got a boy's shoulders): the one that has all 18
    if borrowed: body_cells['col_2'] = 0
    if borrowed or r[0]: body_cells['clothes'] = '0xD86886F4'   # u115101_10
    return dict(body_cells=body_cells, look_body=look_body, scale=scale, scale_from='0x%08X' % zlib.crc32(BODY[(r[0], r[1])].encode()), scale_id='0x%08X' % zlib.crc32(row.encode()),
                female=bool(r[0] == 1), from_row=FROM[(r[0], r[1])], skin=ab.hexcol(ab.hsv64(*r[8:11])),
                eyes=hexc(ab.hsv64(*r[32:35])), hair=hexc(col), hairs=hairs)

if __name__ == '__main__':
    ARGS = sys.argv[1:]
    crop = tuple(map(int, ARGS[4].split(','))) if len(ARGS) > 4 else None
    print(json.dumps(build(ARGS[0], ARGS[1], ARGS[2], ARGS[3] if len(ARGS) > 3 else None, crop), indent=1))
