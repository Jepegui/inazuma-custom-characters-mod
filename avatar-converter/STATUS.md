# Avatar Converter: status on 21/12/2026

## What works
- Every body of the editor. The .exe itself passes `src\test_app.py` before it is installed.
- The face uses the game editor's formula (`src/scripts/lib/facedeform.py`), the same as the Fantasy's 45 characters.
- Fixed after the first in-game test:
  - wide shoulders: bodies without a row of their own used another body's shirt, and tall/big girls an outfit with only boy versions (`body_cells` in `build_avatar.py`);
  - girls' chest (code field 3: small, medium, big) is written (`col_31`);
  - cards with the Fantasy's fixed camera, aimed at the face (`headrender.py`);
  - accessories 001 to 020 in the own size of bodies 3 and 7 (`_07`);
  - Custom Characters: big and muscular bodies are back to 0.9 in the menus.
- Fixed after the second in-game test:
  - eyes and lashes: the zones a part paints in its own colour came out black or were missing (`tint` in `comp.py`);
  - cards: the file has 2 images, `_1` behind the body and `_2` in front (only up to 8 cm behind the chin, measured on the Fantasy's 45) (`headrender.py`).
- **Known limit: shoulders of test 8 (tall muscular girl, body 6).** They come out wider than on the avatar. The user saw the 4 shirt versions and none matched; on 20/12 they decided to keep the original. Height, body scale and skeleton were checked and are right. Which shirt the game gives the avatar is unknown (the model is put together at run time).
- Cards: hair shine (`sp` × `spm` textures, strength 1, measured on the game's own cards); the `oc`/`spm` textures were read upside down; light from 60° above and an unshaded face, as in the Fantasy.
- Two-coloured eyes: the code's first colour is on the left as seen from the front, as in the game's editor (checked by the user in game for iris, eye and centre). The Fantasy's faces have them the other way round, so `test_fantasy.py` shows a bigger difference on those 14 characters (Akashi, Starling…): that is not a bug. `avatar.json` keeps the full code (`code`).
- Hair in one piece (24/12): the fringe and the back hair are joined after the card is drawn (`merge` in `hairtex.py`), so an avatar with glasses still has one of the three extra pieces free for an accessory. The textures are stacked without recompressing. A pair that does not fit together stays in two pieces and the converter says so. Checked on the Fantasy's 38 pairs, Jepegui and Jester; to be seen in the game. Packs made before keep working as they are.
- Outfit style (24/12): collar, sleeves and hem of the editor's Outfit tab (code fields 77, 78, 79) are written to chara_model: `col_12` raised collar, `col_13` shirt out, `col_32` cut (1 bare shoulders, 7 knotted shirt). Read from the game's own code and its `fashion_*` names in chara_edit; Axel has collar and shirt out at 1, Gazelle cut 1, Natalie Sunrise cut 7. As in the editor, some kits do not show them. The Fantasy's community characters ignore these fields, so they are no reference. To be seen in the game. The player card of a raised collar asks for a kit picture (`..._01_l`) that most outfits lack and lost its shoulders: Custom Characters writes `Characters/no_collar.toml` (`noCollarToml` in its `src/app.js`), so those cards take the usual picture.
- Link with Custom Characters: the .exe saves in `Custom Characters\face` and remembers the last folder used (`folder.txt`, next to the .exe). Custom Characters, with both folders connected, adds to the open mod the avatars in `face` that no mod has (`addPacks`); an avatar deleted from the list does not come back while its folder is there (`noAdd`, saved with the mod). «Generate the mod» is always still needed.
- Folders: the game is searched in every Steam library, then the folder the user chose (`game.txt`); the `face` folder of the Custom Characters folder the converter is in, then the one the user chose (`folder.txt`).

## Test avatars
Their codes are in `src\tests.txt` (tests 1 to 8, and teste9 to teste11).

## Known risks
- Ears of the big (3) and muscular (7) bodies: estimated size, no Fantasy character to compare with (`ear_xf` in `facedeform.py`).
- Eyebrows: approximate place and size on every body.
- Face paint (eyes, eyebrows, mouth): Akashi and Bartek differ from the Fantasy because of their face paint, which the comparison leaves out.

## Next steps
1. Tune the ears of bodies 3 and 7 with tests 5 and 7, then the eyebrows.
