from paths import GAME, CACHE
from moteur import paquets_jeu
def jeu(): return paquets_jeu.Jeu(GAME, CACHE)   # its own package list, rebuilt when the game updates
