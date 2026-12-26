# Installs, opens, updates and removes the app on a real Windows machine. Used by GitHub Actions.
$ErrorActionPreference = 'Stop'
$dir = "$env:LOCALAPPDATA\Programs\Glass Player"; $exe = "$dir\GlassPlayer.exe"
$want = (Get-Content latest.txt).Split(' ')[0]
function Check($ok, $what) { if (-not $ok) { throw "FAILED: $what" }; Write-Host "ok: $what" }
function Wait-For($what, [scriptblock]$test) { foreach ($i in 1..60) { if (& $test) { Write-Host "ok: $what"; return }; Start-Sleep -Milliseconds 500 }; throw "FAILED: $what" }
function App { Get-Process GlassPlayer -ErrorAction SilentlyContinue }

$p = Start-Process .\GlassPlayer-Setup.exe '/S' -Wait -PassThru
Check ($p.ExitCode -eq 0 -and (Test-Path $exe)) 'installs'
Check ((Get-Item $exe).VersionInfo.ProductVersion.StartsWith($want)) "is version $want"
Check (-not (App)) 'does not open by itself on a silent install'
Start-Process $exe
Wait-For 'window opens' { (App).MainWindowHandle -gt 0 }
Wait-For 'page loads' { (App).MainWindowTitle -eq 'Glass Player' -and (Test-Path "$env:LOCALAPPDATA\GlassPlayer\WebView2\EBWebView\Default\Local Storage") }
Start-Sleep 6
try {
  Add-Type -AssemblyName System.Windows.Forms, System.Drawing
  $b = [Windows.Forms.Screen]::PrimaryScreen.Bounds; $bmp = [Drawing.Bitmap]::new($b.Width, $b.Height)
  [Drawing.Graphics]::FromImage($bmp).CopyFromScreen(0, 0, 0, 0, $bmp.Size); $bmp.Save("$PWD\screenshot.png")
} catch { Write-Host "no screenshot: $_" }
Add-Type -Namespace T -Name U -MemberDefinition @"
[DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, int m, IntPtr w, IntPtr l);
[DllImport("user32.dll")] public static extern bool RegisterHotKey(IntPtr h, int id, uint mods, uint key);
[DllImport("user32.dll")] public static extern bool UnregisterHotKey(IntPtr h, int id);
"@
# If the app holds a shortcut, Windows refuses to give it to us too.
function Taken($key) { $free = [T.U]::RegisterHotKey(0, 9, 3, $key); if ($free) { [void][T.U]::UnregisterHotKey(0, 9) }; -not $free }
foreach ($k in 32, 37, 38, 39, 40, 76, 77) { Wait-For "global shortcut $k is registered" { Taken $k } }
Check (-not (Taken 81)) 'an unused shortcut stays free'
function Click-X { [void][T.U]::PostMessage((App).MainWindowHandle, 0x0112, 0xF060, 0) }
$first = (App).Id
Click-X
Wait-For 'X hides it in the tray' { (App).MainWindowHandle -eq 0 }
Start-Sleep 2
Check ((App).Id -eq $first) 'still running in the tray'
Start-Process $exe
Wait-For 'opening it again brings it back' { @(App).Count -eq 1 -and (App).Id -eq $first -and (App).MainWindowHandle -gt 0 }
Click-X
Wait-For 'hides again' { (App).MainWindowHandle -eq 0 }
$p = Start-Process .\GlassPlayer-Setup.exe '/S' -PassThru
Check ($p.WaitForExit(40000) -and $p.ExitCode -eq 0 -and -not (App)) 'installs over a copy hidden in the tray'
Start-Process $exe
Wait-For 'opens again' { (App).MainWindowHandle -gt 0 }
$old = (App).Id
$p = Start-Process .\GlassPlayer-Setup.exe '/S', '/UPDATE' -PassThru
Check ($p.WaitForExit(40000) -and $p.ExitCode -eq 0) 'updates while the app is open'
Wait-For 'app reopens after the update' { (App) -and (App).Id -ne $old -and (App).MainWindowHandle -gt 0 }
Start-Process "$dir\Uninstall.exe" '/S'
Wait-For 'uninstalls' { -not (Test-Path $exe) -and -not (App) }

# Upgrade from the version people have now.
Invoke-WebRequest https://github.com/Onii-Dev/Glass-Player/releases/latest/download/GlassPlayer-Setup.exe -OutFile previous.exe
Start-Sleep 2
$p = Start-Process .\previous.exe '/S' -Wait -PassThru
Check ($p.ExitCode -eq 0) "installs the published version ($((Get-Item $exe).VersionInfo.ProductVersion.Split('+')[0]))"
Start-Process $exe
Wait-For 'published version opens' { (App).MainWindowHandle -gt 0 }
$old = (App).Id
$p = Start-Process .\GlassPlayer-Setup.exe '/S', '/UPDATE' -PassThru
Check ($p.WaitForExit(40000) -and $p.ExitCode -eq 0) 'updates the published version'
Wait-For 'new version reopens' { (App) -and (App).Id -ne $old -and (App).MainWindowHandle -gt 0 }
Check ((Get-Item $exe).VersionInfo.ProductVersion.StartsWith($want)) "is now version $want"
