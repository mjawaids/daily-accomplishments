# Installs each test-signed package, opens it, and saves a screenshot and the Edge command lines.
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force shots | Out-Null
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$log = 'shots\log.txt'; "OS $([Environment]::OSVersion.Version)" | Tee-Object $log
Get-AppxPackage *MicrosoftEdge* | Select-Object Name, Version, SignatureKind | Out-String | Tee-Object $log -Append
"Edge $((Get-Item 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe').VersionInfo.ProductVersion)" | Tee-Object $log -Append
$vc = "$env:RUNNER_TEMP\vc.appx"; Invoke-WebRequest https://aka.ms/Microsoft.VCLibs.x86.14.00.Desktop.appx -OutFile $vc
try { Add-AppxPackage $vc } catch { "VCLibs: $_" | Tee-Object $log -Append }
foreach ($p in 'dailywins.msixbundle','dailywins.classic.appxbundle','spendless.msixbundle','spendless.classic.appxbundle') {
  "=== $p" | Tee-Object $log -Append
  try {
    Get-Process msedge -ErrorAction Ignore | Stop-Process -Force; Start-Sleep 2
    Get-AppxPackage Ibexoft.* | Remove-AppxPackage
    Add-AppxPackage "test\$p"
    $k = Get-AppxPackage Ibexoft.*
    "$($k.PackageFullName) $($k.Status)" | Tee-Object $log -Append
    Start-Process "shell:AppsFolder\$($k.PackageFamilyName)!App"
    Start-Sleep 30
    Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" | Where-Object { $_.CommandLine -notmatch '--type=' } | ForEach-Object { $_.CommandLine } | Tee-Object $log -Append
    Get-Process | Where-Object MainWindowTitle | ForEach-Object { "window: $($_.ProcessName) | $($_.MainWindowTitle)" } | Tee-Object $log -Append
    $b = [System.Windows.Forms.SystemInformation]::VirtualScreen; $bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height
    [System.Drawing.Graphics]::FromImage($bmp).CopyFromScreen($b.Left, $b.Top, 0, 0, $bmp.Size); $bmp.Save("$PWD\shots\$p.png")
  } catch { "FAILED: $_" | Tee-Object $log -Append }
}
