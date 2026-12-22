# Custom Characters – new players for Inazuma Fantasy

**English** · [Português](#português) · [Español](#español)

Custom Characters is a small app that runs in your browser, on your own PC. With it you can make new **players** for *Inazuma Eleven: Victory Road* with the **Inazuma Fantasy** mod. Your players appear in the **Fantasy** tab of the bank. The game's own characters stay as they are.

- **Head:** start from the head of any of the game's characters and give it new hair, eye and skin colours. You can see it in 3D before you create the player.
- **Body and looks:** its body (only bodies that fit the head), height, body skin and an accessory.
- **Player:** the character whose voice and card it takes, element, position, stats, moves, and its name, short name and description. With Victory Road Deluxe it can also have its own passive.
- **Languages:** English, Portuguese and Spanish.

## Download and use

1. Go to [**Releases**](../../releases) and download `CustomCharacters-2.0.zip`. It holds the app and the **face** folder (the game's files of each character's head, which the app reads).
2. **Unzip it** in a folder of its own, for example `C:\Games\Custom Characters`: **not** inside the game's `mods` folder and **not** inside `Program Files`.
3. Always open the app with **Custom Characters.bat**. It creates a `mods` folder next to the app and, while the app is open, links the mods you make into the game's `mods` folder.
4. Click **Choose the app's mods folder** and choose the `mods` folder **next to the app** (not the game's). Then paste the game's `mods` folder (the one next to `nie.exe`) in the box that appears and click **Save the folder**.
5. Click **Choose the folder of the heads…** and choose the `face` folder. The app remembers both folders. Next time they come back by themselves, or with one click on **Reconnect**.
6. Choose a head on the left, set up the player and click **Create character**. With the game closed, click **Generate the mod**, then switch on **Custom Characters** in the game's **Mods** screen.

Your players live in the app's `mods` folder, so a Fantasy update (its installer deletes the game's `mods` folder) does not take them: open the app again with **Custom Characters.bat** and they are linked again. The game can stay in `Program Files`; only the app has to be outside it, because Edge and Chrome do not let a page open folders inside `Program Files`, `Windows` or `AppData`.

### Avatars from the game's editor

The **Avatar Converter** folder, inside the app's folder, turns an avatar code of the game's character editor into a character for this app: open `Avatar Converter\Avatar Converter.exe`, paste the code, type the name and click **Generate**. Then reload this app and reconnect both folders: the avatar joins the list by itself. How it works, and how to build it: [`avatar-converter`](avatar-converter/README.md).

Always close the game before you generate anything. Before you delete a player in the app, take it out of your teams.

The app only reads the folders you choose and only writes inside its own mods (`mods\CustomCharacters` and the ones you make with **+ New**). Nothing leaves your computer. Keep the app's folder: your mods live in it.

### Requirements

- Windows with Microsoft Edge (it comes with Windows) or Google Chrome. The app uses the browser's File System Access API.
- Inazuma Fantasy 0.4.6 or later (with VRFW 0.4.6). Victory Road Deluxe is optional (own passives).
- Do not use online play or cross-save with mods.

## For developers

The app is plain HTML and JavaScript, with no dependencies. The sources are in [`src`](src):

| File | What it does |
|---|---|
| `page.html` | The page and its styles |
| `i18n.js` | The interface's languages |
| `data.js` | The tables of `data/` and the helpers that read them |
| `app.js` | The mods folder, the character list, the editor and the mod's files (VRFW) |
| `head.js` | Copies a game head under a new code and recolours it |
| `viewer3d.js` | The 3D preview of the head (from Custom Kits) |
| `codec.js` | BC7 encoder/decoder and the G4TX texture container |
| `lib/folders.js` | The folders the app remembers, and reconnecting them (the same file in the three apps) |
| `lib/toml.min.js` | smol-toml's parser: the files are checked before they are written |
| `data/` | The game's characters, accessories, moves and Victory Road Deluxe's passives |

The Avatar Converter (Python) has its own folder, [`avatar-converter`](avatar-converter); its build goes into `app/Avatar Converter`.

To build `app/custom-characters.html` from the sources, run:

```
python build.py
```

## Credits

- **VRFW**, **Victory Road Deluxe** and **Inazuma Fantasy**: the framework and the mods this app writes for.
- **smol-toml** (BSD-3-Clause): the TOML parser in `src/lib`.
- The BC7 tables and decode flow follow **bimg** and **texture2ddecoder** (MIT / BSD-2).

*Inazuma Eleven* and everything from the game belong to LEVEL-5. This is a fan project, not affiliated with LEVEL-5.

## License

[GPL-3.0](LICENSE). You can fork, change and share this project. Copies and changed versions must keep the credits and the same license, and their source code must stay open. If you publish your own version, please let me know by opening an issue.

---

## Português

O Custom Characters é uma app que corre no browser, no teu PC, e cria **jogadores** novos para o *Inazuma Eleven: Victory Road* com o mod **Inazuma Fantasy**. Aparecem no separador **Fantasy** do banco; as personagens do jogo ficam como estão. Escolhes a cara de uma personagem do jogo e mudas as cores do cabelo, dos olhos e da pele, o corpo, a altura, um acessório, a voz e a carta, o elemento, a posição, os stats, as técnicas e os nomes. Com o Victory Road Deluxe também pode ter passiva própria. A app está em inglês, português e espanhol.

Para usar:
1. Em [**Releases**](../../releases), descarrega o `CustomCharacters-2.0.zip`. Tem a app e a pasta **face** (os ficheiros do jogo da cara de cada personagem, que a app lê).
2. **Descomprime-o** numa pasta própria, por exemplo `C:\Games\Custom Characters`: **não** dentro da pasta `mods` do jogo nem dentro de `Program Files`.
3. Abre sempre a app pelo **Custom Characters.bat**: cria uma pasta `mods` ao lado da app e, enquanto a app está aberta, liga os teus mods à pasta `mods` do jogo.
4. Escolhe a pasta **mods** da app (a que está ao lado da app, não a do jogo). Depois cola a pasta `mods` do jogo (a que está ao lado do `nie.exe`) na caixa e carrega em **Guardar a pasta**.
5. Carrega em **Escolher a pasta das caras…** e escolhe a pasta `face`. A app lembra-se das duas pastas. Da próxima vez voltam sozinhas ou com um clique em **Religar**.
6. Escolhe uma cara à esquerda, prepara o jogador e carrega em **Criar personagem**. Com o jogo fechado, carrega em **Gerar o mod** e liga o **Custom Characters** no ecrã **Mods** do jogo.

Os teus jogadores ficam na pasta `mods` da app, por isso uma atualização do Fantasy não os leva: volta a abrir a app pelo **Custom Characters.bat** e ficam ligados outra vez. A pasta **Avatar Converter**, dentro da pasta da app, transforma o código de um avatar do editor do jogo numa personagem para esta app: gera-a, recarrega a app e religa as duas pastas. Precisas do Inazuma Fantasy 0.4.6 (VRFW 0.4.6) ou mais recente e do Edge ou do Chrome. Antes de apagar um jogador na app, tira-o das tuas equipas. Não uses jogo online nem cross-save com mods.

## Español

Custom Characters es una aplicación que funciona en el navegador, en tu PC, y crea **jugadores** nuevos para *Inazuma Eleven: Victory Road* con el mod **Inazuma Fantasy**. Aparecen en la pestaña **Fantasy** del banco; los personajes del juego no cambian. Eliges la cara de un personaje del juego y cambias los colores del pelo, los ojos y la piel, el cuerpo, la altura, un accesorio, la voz y la carta, el elemento, la posición, las estadísticas, las supertécnicas y los nombres. Con Victory Road Deluxe también puede tener pasiva propia. La aplicación está en inglés, portugués y español.

Para usarla:
1. En [**Releases**](../../releases), descarga `CustomCharacters-2.0.zip`. Tiene la aplicación y la carpeta **face** (los archivos del juego de la cara de cada personaje, que la aplicación lee).
2. **Descomprímelo** en una carpeta propia, por ejemplo `C:\Games\Custom Characters`: **no** dentro de la carpeta `mods` del juego ni dentro de `Program Files`.
3. Abre siempre la aplicación con **Custom Characters.bat**: crea una carpeta `mods` junto a la aplicación y, mientras la aplicación está abierta, enlaza tus mods con la carpeta `mods` del juego.
4. Elige la carpeta **mods** de la aplicación (la que está junto a la aplicación, no la del juego). Después pega la carpeta `mods` del juego (la que está junto a `nie.exe`) en la casilla y pulsa **Guardar la carpeta**.
5. Pulsa **Elegir la carpeta de las caras…** y elige la carpeta `face`. La aplicación recuerda las dos carpetas. La próxima vez vuelven solas o con un clic en **Reconectar**.
6. Elige una cara a la izquierda, prepara el jugador y pulsa **Crear personaje**. Con el juego cerrado, pulsa **Generar el mod** y activa **Custom Characters** en la pantalla **Mods** del juego.

Tus jugadores se guardan en la carpeta `mods` de la aplicación, así que una actualización de Fantasy no se los lleva: vuelve a abrir la aplicación con **Custom Characters.bat** y quedan enlazados otra vez. La carpeta **Avatar Converter**, dentro de la carpeta de la aplicación, convierte el código de un avatar del editor del juego en un personaje para esta aplicación: genéralo, recarga la aplicación y reconecta las dos carpetas. Necesitas Inazuma Fantasy 0.4.6 (VRFW 0.4.6) o más reciente y Edge o Chrome. Antes de borrar un jugador en la aplicación, quítalo de tus equipos. No uses el juego en línea ni cross-save con mods.
