# Custom Characters: links the mods made with the app (the "mods" folder next to this file) into the game's mods folder,
# the one the player pasted in the app (mods\game-path.txt). Started hidden by "Custom Characters.bat"; it runs while the app is
# open (the app touches mods\.app-open every few seconds) and writes what it did to mods\game-link.txt, which the app shows.
# A link is a junction: the mod's files stay here, so a Fantasy update (it deletes the game's mods folder) never takes them.
# one copy at a time: each start of the .bat started another, and two copies writing game-link.txt locked it for good
$one = New-Object Threading.Mutex($false, 'Local\CustomCharactersLinkMods')
try { if (-not $one.WaitOne(0)) { exit } } catch [Threading.AbandonedMutexException] { }
$own = Join-Path $PSScriptRoot 'mods'
$note = Join-Path $own 'game-link.txt'
$alive = Join-Path $own '.app-open'
$pathFile = Join-Path $own 'game-path.txt'
New-Item -ItemType Directory -Force $own | Out-Null

$started = Get-Date
while ($true) {
  $lines = @()
  $game = if (Test-Path $pathFile) { (Get-Content -LiteralPath $pathFile -Raw -Encoding UTF8).Trim().Trim('"') } else { '' }
  if (-not $game) { $lines += 'nogame' }
  elseif ((Split-Path $game -Leaf) -ne 'mods' -or -not (Test-Path (Join-Path (Split-Path $game -Parent) 'nie.exe'))) { $lines += 'badgame' }
  else {
    $lines += "game $game"
    foreach ($d in Get-ChildItem $own -Directory) {
      if (-not (Test-Path (Join-Path $d.FullName 'mod.toml'))) { continue }
      $link = Join-Path $game $d.Name
      $item = Get-Item -LiteralPath $link -Force -ErrorAction SilentlyContinue
      # a link to anywhere else (the app folder was moved or replaced) would show the launcher no mod, or an old one: made again
      if ($item.LinkType -eq 'Junction' -and "$($item.Target)" -ne $d.FullName) { cmd /c rmdir "$link"; $item = $null }
      if (-not $item) {
        try { New-Item -ItemType Junction -Path $link -Target $d.FullName -ErrorAction Stop | Out-Null; $lines += "linked $($d.Name)" }
        catch { $lines += "error $($d.Name) $($_.Exception.Message)" }
      }
      elseif ($item.LinkType -eq 'Junction') { $lines += "linked $($d.Name)" }
      else { $lines += "exists $($d.Name)" }   # a real folder of that name (an older copy): never touched
    }
    # links to mods deleted in the app: only junctions that point into this folder, never a real folder
    foreach ($j in Get-ChildItem $game -Directory -Force | Where-Object { $_.LinkType -eq 'Junction' -and "$($_.Target)" -like "$own\*" -and -not (Test-Path "$($_.Target)") }) {
      cmd /c rmdir "$($j.FullName)"
    }
  }
  # not Set-Content: once the file was left empty (the app reading it while it was written) it failed every round, «stream was not readable»
  try { [IO.File]::WriteAllLines($note, [string[]]$lines) } catch { }   # the next round writes it again
  # stop when the app has been closed for 2 minutes (and was opened at all within 15)
  $last = if (Test-Path $alive) { (Get-Item $alive).LastWriteTime } else { $started }
  if (((Get-Date) - $last).TotalMinutes -gt 2 -and ((Get-Date) - $started).TotalMinutes -gt 15) { break }
  Start-Sleep -Seconds 3
}
