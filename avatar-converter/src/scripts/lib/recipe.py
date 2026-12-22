import struct, re
from fonte import F_
A = "3456789ABCDEFGHJKLMNPQRSTUVWXYabcdefghijkmnpqrstuvwxy!?-#$*&=+><"
DATA = b = F_.ler(next(k for k in F_.todos() if re.fullmatch(r'common/gamedata/character/chara_edit_[\d.]+\.cfg\.bin', k)))
FIELDS = []
for i in range(0x56):
    o = 0x10e0 + 16 * i
    cid, idx, mx = struct.unpack_from('<3I', b, o)
    FIELDS.append((idx, mx, b[o + 12], b[o + 13], b[o + 14], b[o + 15]))
USER = "Dxub95HFfuTJN4si9ceAghCj88$X&Uqha6MqtnwqmC*R3=ipWGn??a>FU*&Dwqpnws5dc>3?rp5xe"
