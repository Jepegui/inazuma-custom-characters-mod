"""Checks of app.py, with the game: python test_app.py [the built .exe, checked too]"""
import filecmp, json, os, re, struct, subprocess, sys, tempfile
import numpy as np
import app
JEPEGUI = 'Dxub95HFfuTJN4si9ceAghCj88$X&Uqha6MqtnwqmC*R3=ipWGn??a>FU*&Dwqpnws5dc>3?rp5xe'   # body 2, face shape 6, glasses

def refused(text, f, *a):
    try: f(*a)
    except app.Refused as e: assert text in str(e), e
    else: raise AssertionError('not refused: ' + text)

refused('77', app.read_code, JEPEGUI[:-1]); refused('does not use', app.read_code, JEPEGUI[:-1] + '0')
MIXED = 'D&uT3M!=x<7HANmW+=pDcqD?BUsa7X-y6ATug#H<74<8FyypWGt-uV<JGjwDSNpDwi3!=dFVrp3iU'   # a user's code, typed with a small d in cqD?
app.read_code(MIXED); refused('at least one character', app.read_code, MIXED.replace('cqD?', 'cqd?'))
import avcode
real = avcode.unpack; _, base = real(JEPEGUI)
avcode.unpack = lambda c: (1, [{0: 1, 1: 7}.get(i, v) for i, v in enumerate(base)]); refused('Female body 7', app.read_code, JEPEGUI)   # the editor has no such body
avcode.unpack = real

import facetex, importlib, hairtex
with tempfile.TemporaryDirectory() as t:   # the game's folder the user chooses when the search fails
    assert not app.game_ok(t) and not app.game_ok('')
    os.makedirs(os.path.join(t, 'data')); [open(os.path.join(t, *f), 'w').close() for f in (('nie.exe',), ('data', 'cpk_list.cfg.bin'))]
    assert app.game_ok(t)
import paths
if not os.path.exists(app.GAMEFILE):   # the search fails, nothing chosen: the error the window answers with the folder picker
    from moteur import config_auto
    found, config_auto.trouver_jeu = config_auto.trouver_jeu, lambda *a: None
    try: importlib.reload(paths)
    except RuntimeError as e: assert 'Inazuma Eleven: Victory Road was not found' in str(e)
    else: raise AssertionError('found a game')
    config_auto.trouver_jeu = found; importlib.reload(paths)
    assert os.path.normcase(os.path.join(paths.BASE, 'game.txt')) == os.path.normcase(app.GAMEFILE)
# another run has its own folder for the Fantasy's files, gone when it ends
other = subprocess.check_output([sys.executable, '-c', 'import sys; sys.path.insert(0, sys.argv[1]); import paths; print(paths.FANTASY)', os.path.dirname(paths.__file__)], text=True).strip()
assert other != paths.FANTASY and os.path.isdir(paths.FANTASY) and not os.path.exists(other), other
iris = facetex.placements([{32: 44, 33: 27, 34: 63, 35: 0, 36: 0, 37: 20}.get(i, v) for i, v in enumerate(base)])['iris']
assert iris['L'][2] > .9 > iris['R'][2]   # the first of the two eyes is on the left of who looks at it, as in the editor

def corners(md, mg, tx, k=0, n=1):
    """every corner of a hair's triangles: its vertex without the bone numbers and UV, its UV moved to half k of n"""
    vb, ib, nv, ni = struct.unpack_from('<4I', md, 0xA0); i = np.frombuffer(mg, '<u2', ni, ib + struct.unpack_from('<I', md, 0x5C)[0])
    v = np.frombuffer(mg, np.uint8, nv * 68, vb).reshape(nv, 68)[i]; u = v[:, 64:68].copy().view('<u2') / 65535
    return v[:, :52], (u + [0, k]) / [1, n]
joined, merge = [], hairtex.merge
hairtex.merge = lambda a, b: joined.append((a, b, merge(a, b))) or joined[-1][2]

with tempfile.TemporaryDirectory() as t:
    app.LAST = os.path.join(t, 'folder.txt'); assert app.last_out() == app.OUT   # nothing kept yet
    for d, want in ((t, t), (t + '/gone', app.OUT)): open(app.LAST, 'w', encoding='utf-8').write(d); assert app.last_out() == want
    out = os.path.join(t, 'face'); os.makedirs(os.path.join(out, 'c97500001_X')); os.makedirs(os.path.join(t, 'mods', 'M', 'Head', 'c97500002'))
    d, notes = app.generate(' '.join(re.findall('.{1,4}', JEPEGUI)), 'Zé: Teste', 'f', out)
    assert os.path.basename(d) == 'c97500003_Zé_Teste', d
    a, b, one = joined[0]; (va, ua), (vb, ub), (v, u) = corners(*a, 0, 2), corners(*b, 1, 2), corners(*one)   # the joined hair is the two it came from
    assert (v == np.vstack([va, vb])).all() and np.abs(u - np.vstack([ua, ub])).max() < 1 / 256, 'joined hair'
    p = json.load(open(os.path.join(d, 'avatar.json'), encoding='utf-8'))
    assert p['code'] == JEPEGUI
    ex = os.path.join(app.OUT, 'c97500002_Jepegui', 'avatar.json')
    if os.path.isfile(ex):
        e = json.load(open(ex, encoding='utf-8')); assert [k for k in p if k != 'code'] == [k for k in e if k != 'code'] and set(p['cells']) >= set(e['cells'])
    # the condition of custom-characters.html, and every file the pack names is there (the game's own are under 20_EDIT)
    assert re.fullmatch(r'0x[0-9A-F]{8}', p['from']) and len(p['exmesh']) == 2 and p['cells']['exmesh_3'] == 0   # hair in one piece, glasses, one free
    for x in [p['cells']['head_mesh_path'], p['cells']['head_texture_path']] + [x[k] for x in p['exmesh'] for k in ('model', 'tex')]:
        assert '20_EDIT' in x or os.path.isfile(os.path.join(d, 'dx11' if x.endswith('tx') else 'common', 'chr', x)), x
    for m in p['hairMaterials']:   # the colour the app will rewrite is the hair's
        c = struct.unpack_from('<3f', open(os.path.join(d, m['file']), 'rb').read(), m['at'])
        assert '#%02X%02X%02X' % tuple(round(v * 255) for v in c) == p['hair'], c
    assert p['height'] == 1.03 and p['exmesh'][0]['group'] == 0 and not notes and sorted(os.listdir(out)) == ['c97500001_X', os.path.basename(d)]
    style = lambda q: [q['cells'][k] for k in ('col_12', 'col_13', 'col_32')]   # raised collar, shirt out, cut
    assert style(p) == [1, 1, 0], p['cells']   # its code: 1, 0, 1
    for n, (change, body, group) in enumerate((({1: 1, 77: 0, 78: 1, 79: 0}, 'body_small', 1), ({0: 1, 1: 1, 77: 0, 79: 2}, 'body_smallfemale', 1), ({0: 1, 1: 5, 77: 0, 79: 0}, 'body_tallfemale', 2),
                                               ({1: 5}, 'body_tall', 2), ({1: 6, 4: 5}, 'body_tallmuscle', 2), ({11: 71}, 'body_male', 0),
                                               ({1: 3, 4: 5}, 'body_big', 3), ({0: 1, 1: 3}, 'body_bigfemale', 3), ({1: 4}, 'body_smallfat', 1), ({0: 1, 1: 4}, 'body_smallfatfemale', 1),
                                               ({0: 1, 1: 6}, 'body_tallmusclefemale', 2), ({1: 7}, 'body_muscle', 3))):
        avcode.unpack = lambda c: (1, [change.get(i, v) for i, v in enumerate(base)])
        q = json.load(open(os.path.join(app.generate(JEPEGUI, f'N{n}', 'm', out)[0], 'avatar.json'), encoding='utf-8')); avcode.unpack = real
        assert style(q) == {0: [0, 0, 1], 1: [0, 0, 7], 2: [0, 0, 0]}.get(n, [1, 1, 0]), q['cells']
        assert q['body'] == body and all(x['group'] == group for x in q['exmesh']) and len(q['exmesh']) == 2, q
        girl, own = 0 in change, n in (0, 1, 3, 5, 6, 7, 9)   # own: an editor row of that very body
        assert q['cells']['col_31'] == girl and (q['cells'].get('col_2') == 0) != own and ('clothes' in q['cells']) == (girl or not own), q['cells']
    if len(sys.argv) > 1:   # the .exe must write the same files as the source, here under the same free number
        o2 = os.path.join(t, 'exe'); os.makedirs(os.path.join(o2, 'c97500001_X')); os.makedirs(os.path.join(o2, 'c97500002_X'))
        subprocess.run([sys.argv[1], JEPEGUI, 'Zé: Teste', 'f', o2], check=True, timeout=300)
        d2 = os.path.join(o2, os.path.basename(d)); files = [os.path.relpath(os.path.join(a, f), d) for a, _, fs in os.walk(d) for f in fs]
        assert len(files) >= 8 and filecmp.cmpfiles(d, d2, files, shallow=False)[0] == files
print('ok')
