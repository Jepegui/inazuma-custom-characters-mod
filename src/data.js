// ---------- data: the game's characters (tools/make_data.py), accessories and moves
const CHARS = /*DATA:characters*/.map(([code, name, body, sk, ex, card]) => ({ code, name, body, sk, ex, card }));
const BY = new Map(CHARS.map(c => [c.code, c]));
// the characters whose chara_base row has voice_bank 0: the game plays the bank named like the row's own code
const OWNVOICE = new Set(/*DATA:own_voice*/);
// only the accessories the player catalogued (10/12, a mod with one of each): { id: [en, pt, es, the skeleton it was seen on] };
// the others were copies of these a little out of place
const ACCNAME = /*DATA:accessory_names*/;
const ACCS = /*DATA:accessories*/.map(([id, file, sks, by]) => ({ id, file, sks, by })).filter(a => ACCNAME[a.id]);
const accName = a => ACCNAME[a.id][LANG === 'pt' ? 1 : LANG === 'es' ? 2 : 0];
const MOVES = /*DATA:moves*/;
// VictoryRoadDeluxe's own passives (tools/make_passives.py): { passives: { id: [en, pt, es] }, chars: { code: id } }
const NOCOLLAR = /*DATA:no_collar*/;   // see noCollarToml
const PASS = /*DATA:passives*/;
const passText = id => (PASS.passives[id] || [])[LANG === 'pt' ? 1 : LANG === 'es' ? 2 : 0] || '';
const passOf = c => c.passive || PASS.chars[c.voice] || '';   // its own choice, else the card's character's
