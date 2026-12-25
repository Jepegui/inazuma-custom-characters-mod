"""Avatar Converter: an avatar code of the game's editor -> a character pack for the Custom Characters app.
  python app.py                                   the window
  python app.py <code> <name> <m|f> <out folder>  one pack, no window (exit code 1 if it fails)"""
import datetime, json, os, re, shutil, sys, tempfile, threading
import tkinter as tk
from tkinter import filedialog, messagebox, ttk

FROZEN = getattr(sys, 'frozen', False)
HERE = os.path.dirname(os.path.abspath(sys.executable if FROZEN else __file__))
if not FROZEN: sys.path.insert(0, os.path.join(HERE, 'scripts', 'lib'))
OUT = os.path.normpath(os.path.join(HERE, '..' if FROZEN else '../../app', 'face'))   # the converter's folder is inside Custom Characters
if not os.path.isdir(OUT): OUT = r'C:\Games\Custom Characters\face'   # a clone without the face folder
LAST = os.path.join(HERE, 'folder.txt')   # the folder of the last character made in the window
GAMEFILE = os.path.join(HERE if FROZEN else os.path.dirname(HERE), 'game.txt')   # read by paths.py when the game is not found
# the game has no generic voice: a voice is the card of a character. Derek Swing is the Inazuma Fantasy's usual choice
VOICES = {'m': 'c01000280', 'f': 'c11010060'}   # Derek Swing, Raika Shinohara
BODY = {(0, 1): ('body_small', 'c000201'), (1, 1): ('body_smallfemale', 'c000201'), (0, 2): ('body_male', 'c000101'), (1, 2): ('body_female', 'c000101'),
        (0, 5): ('body_tall', 'c000301'), (1, 5): ('body_tallfemale', 'c000301'), (0, 6): ('body_tallmuscle', 'c000301'),
        (1, 6): ('body_tallmusclefemale', 'c000301'), (0, 3): ('body_big', 'c000401'), (1, 3): ('body_bigfemale', 'c000401'), (0, 7): ('body_muscle', 'c000401'),
        (0, 4): ('body_smallfat', 'c000201'), (1, 4): ('body_smallfatfemale', 'c000201')}

class Refused(Exception): pass

def read_code(code):
    """the code checked and unpacked -> its 86 fields"""
    import avcode
    code = re.sub(r'\s', '', code)
    if len(code) != 77: raise Refused(f'The code has {len(code)} characters and should have 77 (not counting spaces). Copy it again.')
    bad = sorted(set(code) - set(avcode.A))
    if bad: raise Refused('The code has characters the game does not use: ' + ' '.join(bad))
    wrong = 'The code is not valid: at least one character is wrong. Check it against the game, capital and small letters too (D and d are different).'
    try: ver, r = avcode.unpack(code)
    except ValueError: raise Refused(wrong) from None
    if ver != 1 or any(v > f[1] for v, f in zip(r, avcode.FIELDS)): raise Refused(wrong)
    if (r[0], r[1]) not in BODY:
        raise Refused(f'{"Female" if r[0] else "Male"} body {r[1]}: not supported by the converter yet.')
    return code, r

def free_row(out):
    """lowest c975000NN that no head folder here, nor any mod made beside it, already uses"""
    used = set(os.listdir(out))
    for _, dirs, _ in os.walk(os.path.join(out, '..', 'mods')): used.update(dirs)
    used = {n[:9] for n in used}
    for n in range(1, 100):
        if f'c975000{n:02d}' not in used: return f'c975000{n:02d}'
    raise Refused('No free numbers left (c97500001 to c97500099).')

def generate(code, name, voice, out):
    """-> (the pack's folder, [what the user must know])"""
    name = re.sub(r'[<>:"/\\|?*\x00-\x1f]', '', name).strip(' .')
    if not name: raise Refused('Type the character\'s name.')
    if not os.path.isdir(out): raise Refused(f'The destination folder does not exist:\n{out}')
    code, r = read_code(code)
    import build_avatar, hairtex
    row = free_row(out); final = os.path.join(out, f'{row}_{re.sub(r"\s+", "_", name)}')
    with tempfile.TemporaryDirectory() as t:
        t = t.replace('\\', '/'); raw, pack = t + '/raw', t + '/pack'
        res = build_avatar.build(code, row, raw)
        res['hairs'] = hairtex.merge_files(raw + '/Hair', res['hairs'])   # leaves one of the model's three extra pieces for an accessory
        for kind in ('Head', 'Hair'):
            for i in os.listdir(f'{raw}/{kind}') if os.path.isdir(f'{raw}/{kind}') else []:
                for f in os.listdir(f'{raw}/{kind}/{i}'):
                    d = f'{pack}/{"dx11" if f.endswith("tx") else "common"}/chr/_face/97_CUSTOM/{i}'
                    os.makedirs(d, exist_ok=True); shutil.copy(f'{raw}/{kind}/{i}/{f}', d)
        d = f'{pack}/dx11/menu/200_icon/10_icon_chr/face'; os.makedirs(d); shutil.copy(f'{raw}/Face/{row}_l.g4tx', d)
        body, sk = BODY[r[0], r[1]]; ids = [h for h, _, _ in res['hairs']]
        path = lambda i, e: f'_face/97_CUSTOM/{i}/{i}.{e}'
        json.dump({
            'about': f'Avatar pack for the Custom Characters app: the avatar code «{code[:4]} {code[4:8]} …», made by Avatar Converter ({datetime.date.today():%d/%m/%Y})',
            'code': code, 'from': res['from_row'], 'body': body, 'sk': sk, 'height': res['scale'], 'voice': VOICES[voice],
            # every exmesh cell is written: a missing one would keep the hair of the model the pack is built on
            'cells': {'skin_color': res['skin'], 'col_17': res['eyes'], 'col_22': res['hair'], 'col_26': res['hair'],
                      'head_mesh_path': path(row, 'g4md'), 'head_texture_path': path(row, 'g4tx'),
                      **res['body_cells'],
                      **{f'exmesh_{i + 1}': ids[i] if i < len(ids) else 0 for i in range(3)}},
            'el': '', 'pos': '', 'passive': '', 'hair': '#' + res['hair'][2:8], 'hairCells': ['col_22', 'col_26'],
            'hairMaterials': [{'file': f'common/chr/_face/97_CUSTOM/{h}/{h}.g4md', 'at': 0x1d0, 'scale': [1, 1, 1]} for h, n, _ in res['hairs'] if n.startswith('hair')],
            'exmesh': [{'id': h, 'model': path(h, 'g4md'), 'tex': tx, 'group': res['look_body']} for h, _, tx in res['hairs']],
        }, open(f'{pack}/avatar.json', 'w', encoding='utf-8'), indent=2, ensure_ascii=False)
        part = final + '.tmp'   # copied under another name first: the app never sees half a pack
        try: shutil.copytree(pack, part); os.rename(part, final)
        except BaseException: shutil.rmtree(part, ignore_errors=True); raise
    notes = []
    if sum(n.startswith('hair') for _, n, _ in res['hairs']) > 1: notes.append('The fringe and the back hair could not be joined: they use two of the three places for extra pieces, so there may be none left for an accessory.')
    if r[1] in (3, 7): notes.append('Big or muscular body: the size of the ears is an estimate, check it in the game.')
    return final, notes

def last_out():
    try: d = open(LAST, encoding='utf-8').read().strip()
    except (OSError, UnicodeDecodeError): return OUT
    return d if os.path.isdir(d) else OUT

def game_ok(d):   # as the Atelier's jeu_valide: the game's exe and its packages
    return bool(d) and os.path.isfile(os.path.join(d, 'nie.exe')) and os.path.isfile(os.path.join(d, 'data', 'cpk_list.cfg.bin'))

def window():
    w = tk.Tk(); w.title('Avatar Converter'); w.resizable(False, False)
    f = ttk.Frame(w, padding=14); f.grid()
    name, voice, out, status = tk.StringVar(), tk.StringVar(value='m'), tk.StringVar(value=last_out()), tk.StringVar()
    label = lambda i, t: ttk.Label(f, text=t).grid(row=i, column=0, sticky='nw', padx=(0, 10), pady=5)
    label(0, 'Avatar code'); code = tk.Text(f, width=58, height=3, wrap='word'); code.grid(row=0, column=1, columnspan=2, pady=5)
    label(1, 'Name'); ttk.Entry(f, textvariable=name, width=40).grid(row=1, column=1, columnspan=2, sticky='w', pady=5)
    label(2, 'Voice'); v = ttk.Frame(f); v.grid(row=2, column=1, columnspan=2, sticky='w', pady=5)
    ttk.Radiobutton(v, text='Male', variable=voice, value='m').grid(); ttk.Radiobutton(v, text='Female', variable=voice, value='f').grid(row=0, column=1, padx=12)
    label(3, 'Save in'); ttk.Entry(f, textvariable=out, width=56).grid(row=3, column=1, sticky='w', pady=5)
    ttk.Button(f, text='Choose…', command=lambda: out.set(filedialog.askdirectory(initialdir=out.get()) or out.get())).grid(row=3, column=2, padx=(6, 0))
    go = ttk.Button(f, text='Generate'); go.grid(row=4, column=1, sticky='w', pady=(10, 5))
    bar = ttk.Progressbar(f, mode='indeterminate', length=460); bar.grid(row=5, column=0, columnspan=3, sticky='we', pady=5)
    ttk.Label(f, textvariable=status, wraplength=520).grid(row=6, column=0, columnspan=3, sticky='w')
    code.focus()
    def start():
        if not os.path.isdir(out.get()):   # no face folder beside the converter's, nor one chosen before
            d = filedialog.askdirectory(title='Choose the «face» folder of Custom Characters')
            if not d: return
            out.set(os.path.normpath(d))
        args = code.get('1.0', 'end'), name.get(), voice.get(), out.get(); result = []
        def work():
            try: result.append(generate(*args))
            except BaseException as e: result.append(e)   # extrair ends with SystemExit when something is missing
        t = threading.Thread(target=work, daemon=True); go.config(state='disabled'); bar.start(); status.set('Generating the character… (about 15 seconds)'); t.start()
        def poll():
            if t.is_alive(): w.after(100, poll); return
            bar.stop(); go.config(state='normal'); x = result[0]
            if isinstance(x, RuntimeError) and 'Inazuma Eleven: Victory Road was not found' in str(x):
                messagebox.showinfo('Avatar Converter', 'The game was not found in the Steam libraries. Choose the game\'s folder (the one with nie.exe).')
                d = filedialog.askdirectory(title='Choose the game\'s folder (the one with nie.exe)')
                if d and game_ok(d):
                    open(GAMEFILE, 'w', encoding='utf-8').write(os.path.normpath(d)); start(); return
                x = Refused('That is not the game\'s folder: nie.exe or the data folder is missing.') if d else Refused('Nothing was written: without the game\'s folder the character cannot be made.')
            if isinstance(x, BaseException):
                text = str(x) if isinstance(x, (Refused, RuntimeError)) else f'This character could not be made.\n\n{type(x).__name__}: {x}'
                status.set('Nothing was written.'); messagebox.showerror('Avatar Converter', text)
            else:
                status.set(f'Made: {x[0]}')
                try: open(LAST, 'w', encoding='utf-8').write(args[3])
                except OSError: pass   # only not remembered
                messagebox.showinfo('Avatar Converter', '\n\n'.join([f'Character made in:\n{x[0]}', 'In Custom Characters, reload the page (F5) and reconnect both folders: the character joins the list by itself. Then click «Generate the mod».', *x[1]]))
        w.after(100, poll)
    go.config(command=start); w.mainloop()

if __name__ == '__main__':
    if len(sys.argv) == 5:
        try: print(*generate(*sys.argv[1:]), sep='\n')
        except Refused as e: sys.exit(str(e))
    else: window()
