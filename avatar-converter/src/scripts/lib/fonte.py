import g
import extrair as X
class F(X.Fonte):
    def __init__(s): s._jeu = g.jeu(); s.jogo_dir = s._jeu.jeu
F_ = F()
def mod(p, sk=None):
    return X.ler_modelo(F_, p, sk)
