# Avatar Converter

Turns an avatar code from the character editor of *Inazuma Eleven: Victory Road* into a character pack for the
[Custom Characters](../README.md) app: head, face, hair, colours, body, height and card.

## How to use it

1. Open `Avatar Converter.exe` (in `Custom Characters\Avatar Converter`; from source, `python src/app.py`).
2. Paste the avatar code, type the name, choose the voice and click «Generate». The pack goes into `Custom Characters\face`.
3. In Custom Characters, reload the page: the avatar joins the list by itself. Click «Generate the mod».

Keep the `Avatar Converter` folder inside the `Custom Characters` folder, as it comes in the zip: that way it finds the `face` folder by itself.

- **The game** is found automatically in every Steam library. If it is not found, the converter asks for the game's folder (the one with `nie.exe`) and remembers it (`game.txt`).
- **The `face` folder** of Custom Characters: if the converter is not inside `Custom Characters`, it asks for it when you generate and remembers it (`folder.txt`).
- **The cache** (about 420 MB) is kept next to the `.exe`: do not put it in a read-only folder such as `Program Files`.

## Requirements

- The game, installed through Steam, and Inazuma Fantasy (`mods\InazumaFantasy.vrmod`): the converter reads their files on the user's PC, without changing them.
- To run from source or build: Python 3.12 with `numpy`, `scipy`, `Pillow`, `etcpak` and `pyinstaller`,
  and the Extrator with the Atelier Inazuma engine in `C:\Games\Extrator` (or in an `Extrator` folder next to the repository).
- Build: `src\build.bat` (it runs `src\test_app.py` on the new .exe before putting it in `app\Avatar Converter`).

## Third-party components

- **Atelier Inazuma** (`moteur`, `paquets.dll`): reads the game's files straight from the installed `.cpk` packages, in memory only, without changing or saving them. It ships inside the release `.exe`, with its author's permission. Building from source needs the Extrator with the Atelier in `C:\Games\Extrator`.
- **Inazuma Fantasy**: used with the team's permission. A few of its files, read from the user's own install, serve as templates, and the face placement rules were fitted on its characters. None of its files is included.
- None of the game's files is included.

## Credits

- Atelier Inazuma engine (reads the game's files): by the Atelier creator, included with permission.
- Inazuma Fantasy: used with the permission of the Fantasy mod creators.
