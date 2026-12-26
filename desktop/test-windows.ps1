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
$old = (App).Id
$p = Start-Process .\GlassPlayer-Setup.exe '/S', '/UPDATE' -PassThru
Check ($p.WaitForExit(40000) -and $p.ExitCode -eq 0) 'updates while the app is open'
Wait-For 'app reopens after the update' { (App) -and (App).Id -ne $old -and (App).MainWindowHandle -gt 0 }
Start-Process "$dir\Uninstall.exe" '/S'
Wait-For 'uninstalls' { -not (Test-Path $exe) -and -not (App) }
