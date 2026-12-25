"""Where things are on this PC: the game (found through Steam), the few Inazuma Fantasy files used as containers, the cache."""
import atexit, os, shutil, sys, tempfile, zipfile
FROZEN = getattr(sys, 'frozen', False)
HERE = os.path.dirname(os.path.abspath(__file__))
BASE = os.path.dirname(sys.executable) if FROZEN else os.path.abspath(os.path.join(HERE, '..', '..', '..'))
if not FROZEN:   # the .exe carries these modules; from source they are the Extrator's, beside the repository
    X = os.path.join(BASE, '..', '..', 'Extrator')
    if not os.path.isdir(X): X = r'C:\Games\Extrator'   # a clone in C:\GitHub: the Extrator stays where the apps are
    sys.path[:0] = [os.path.join(X, 'atelier', d) for d in ('AtelierCouleurs', 'AtelierMaillots', 'AtelierD3D')]; sys.path.append(X)
from moteur import config_auto

CACHE = os.path.join(BASE, 'cache').replace('\\', '/')
GAME = config_auto.trouver_jeu(BASE)
if not GAME:   # not in any Steam library: the folder the user chose in the window, if any (app.py writes game.txt)
    try: GAME = open(os.path.join(BASE, 'game.txt'), encoding='utf-8').read().strip()
    except (OSError, UnicodeDecodeError): GAME = None
    if not config_auto.jeu_valide(GAME): raise RuntimeError('Inazuma Eleven: Victory Road was not found in the Steam libraries.')
VRMOD = os.path.join(GAME, 'mods', 'InazumaFantasy.vrmod')
if not os.path.isfile(VRMOD): raise RuntimeError('mods\\InazumaFantasy.vrmod is not in the game\'s folder: the converter needs Inazuma Fantasy installed.')
COMMUNITY = 'Content/Characters/Series/IECommunity/'
TMP = tempfile.mkdtemp(prefix='avatar-converter-').replace('\\', '/')   # one per run: two converters open at once must not write the same files
atexit.register(shutil.rmtree, TMP, True)
FANTASY = TMP + '/' + COMMUNITY

def extract(*starts):
    """copy the Fantasy files whose path (after IECommunity/) starts so into this run's folder"""
    with zipfile.ZipFile(VRMOD) as z:
        for n in z.namelist():
            if n.startswith(tuple(COMMUNITY + s for s in starts)): z.extract(n, TMP)

extract('c90800070_Finn/', 'c90800210_', 'c90800030_White/Models/h908000302/', 'c90800130_K/Models/h908001301/')
