from fonte import F_, X
class Loc:
    def ler(s, p):
        try: return open(p, 'rb').read()
        except FileNotFoundError: return F_.ler(p)
LOC = Loc()
def modl(p, sk=None): return X.ler_modelo(LOC, p, sk)
