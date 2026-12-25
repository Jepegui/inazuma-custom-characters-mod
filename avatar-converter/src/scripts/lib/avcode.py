"""Avatar code -> recipe (86 fields of chara_edit CHARA_EDIT_RECIPE_INFO), as nie.exe v7.2.1: the code (no spaces) in groups
of 11 characters, each a base-64 number (code alphabet, first character highest) of 64 bits, put one after the other
(first group highest); then AvatarCode.Unpack (RVA 0x984C0), LSB first: 16-bit check, 8-bit key, the rest XOR the key
in every byte, 8-bit version, fields 85..0 with their bit widths. The check is the high half of the CRC-32 of the fields,
each + 1 (at most 255): the game and VRFW refuse a code whose check is wrong, so unpack raises ValueError."""
import zlib
from recipe import A, FIELDS

def unpack(code):
    code = code.replace(' ', '')
    B = 0
    for i in range(0, len(code), 11):
        v = 0
        for c in code[i:i + 11]:
            v = v * 64 + A.index(c)
        B = ((B << 64) | (v & (1 << 64) - 1)) & ((1 << 512) - 1)
    check = B & 0xFFFF; B >>= 16
    key = B & 0xFF; B >>= 8
    B ^= int.from_bytes(bytes([key]) * 64, 'little')
    ver = B & 0xFF; B >>= 8
    rec = [0] * 86
    for i in range(85, -1, -1):
        n = FIELDS[i][2]
        rec[i] = B & ((1 << n) - 1); B >>= n
    if zlib.crc32(bytes(min(v + 1, 255) for v in rec)) >> 16 != check: raise ValueError('wrong check')
    return ver, rec

if __name__ == '__main__':
    from recipe import USER
    v, r = unpack(USER)
    # the user's avatar template (17/12): skin 4/20/61, hairstyle 16, front 45, hair 5/33/45
    assert v == 1 and r[8:16] == [4, 20, 61, 16, 45, 5, 33, 45], r[8:16]
    print('self-check ok', r)
