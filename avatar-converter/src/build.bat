@echo off
rem Makes "Avatar Converter.exe" and "_internal" in app\Avatar Converter (PyInstaller builds in %TEMP%: it empties its output folder).
setlocal
set S=%~dp0
set O=%~dp0..\..\app\Avatar Converter
set X=%~dp0..\..\..\Extrator
if not exist "%X%" set X=C:\Games\Extrator
set T=%TEMP%\avatar-conversor-build
python -m PyInstaller --noconfirm --clean --windowed --name "Avatar Converter" --distpath "%T%\dist" --workpath "%T%\work" --specpath "%T%" ^
 --paths "%S%scripts\lib" --paths "%X%" --paths "%X%\atelier\AtelierCouleurs" --paths "%X%\atelier\AtelierMaillots" --paths "%X%\atelier\AtelierD3D" ^
 --add-binary "%X%\atelier\AtelierCouleurs\moteur\natif\paquets.dll;moteur\natif" ^
 --collect-data archspec --collect-submodules scipy._external --exclude-module matplotlib --exclude-module pandas --exclude-module sklearn "%S%app.py" || exit /b 1
rem the .exe itself must make a pack before it replaces the one in use
python "%S%test_app.py" "%T%\dist\Avatar Converter\Avatar Converter.exe" || exit /b 1
robocopy "%T%\dist\Avatar Converter\_internal" "%O%\_internal" /MIR /R:2 /W:1 /NFL /NDL /NJH /NJS >nul
if errorlevel 8 (echo Close Avatar Converter and run this again. & exit /b 1)
copy /y "%T%\dist\Avatar Converter\Avatar Converter.exe" "%O%" >nul || exit /b 1
