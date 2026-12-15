@echo off
rem Opens Custom Characters in a window of its own (with Microsoft Edge, which comes with Windows).
rem While it is open, link-mods.ps1 links the mods made with it (the mods folder here) into the game's mods folder.
if not exist "%~dp0mods" mkdir "%~dp0mods"
start "" msedge --app="file:///%~dp0custom-characters.html" --window-size=1300,900
start "" /min powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0link-mods.ps1"
