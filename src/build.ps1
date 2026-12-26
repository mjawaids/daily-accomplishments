# Builds the Store packages (unsigned: the Store signs them) and test-signed copies for the smoke test.
$ErrorActionPreference = 'Stop'
$pub = 'CN=BB679594-21B7-487A-B194-72DC9416F650'
$sdk = Get-ChildItem 'C:\Program Files (x86)\Windows Kits\10\bin\10.*\x64\makeappx.exe' | Sort-Object { [version]$_.Directory.Parent.Name } | Select-Object -Last 1 -ExpandProperty DirectoryName
Write-Host "SDK $sdk"
$tpl = "$env:RUNNER_TEMP\classic.zip"
Invoke-WebRequest "https://raw.githubusercontent.com/pwa-builder/PWABuilder/059265afcfce26ec7887c4d0b9619018e852d900/apps/pwabuilder-microsoft-store/Resources/ClassicWindowsAppPackage.appx" -OutFile $tpl
if ((Get-FileHash $tpl).Hash -ne '37B89F0203912F2E583731A22827F33F77BE18E06C6C3B7CBDB80C8E380E51BB') { throw 'Template hash mismatch' }
$cert = New-SelfSignedCertificate -Type Custom -Subject $pub -KeyUsage DigitalSignature -CertStoreLocation Cert:\CurrentUser\My -TextExtension @('2.5.29.37={text}1.3.6.1.5.5.7.3.3','2.5.29.19={text}')
Export-Certificate -Cert $cert -FilePath "$env:RUNNER_TEMP\t.cer" | Out-Null
Import-Certificate -FilePath "$env:RUNNER_TEMP\t.cer" -CertStoreLocation Cert:\LocalMachine\TrustedPeople | Out-Null
New-Item -ItemType Directory -Force out, test | Out-Null
function Run { & $args[0] @($args[1..99]) | Out-Host; if ($LASTEXITCODE) { throw "$($args[0]) failed: $LASTEXITCODE" } }
function Pack($dir, $name, $ver, $ext, $bundleExt) {
  Remove-Item "$dir\resources.pri" -ErrorAction Ignore
  $cfg = "$env:RUNNER_TEMP\$name.pri.xml"
  Push-Location $dir
  Run "$sdk\makepri.exe" createconfig /cf $cfg /dq en-US /o /pv 10.0.0
  (Get-Content $cfg) | Where-Object { $_ -notmatch 'autoResourcePackage qualifier="Scale"' } | Set-Content $cfg
  Run "$sdk\makepri.exe" new /pr . /cf $cfg /of "$dir\resources.pri" /o
  Pop-Location
  $b = "$env:RUNNER_TEMP\b-$name"; New-Item -ItemType Directory -Force $b | Out-Null
  Run "$sdk\makeappx.exe" pack /o /d $dir /p "$b\$name.$ext"
  Run "$sdk\makeappx.exe" bundle /o /bv $ver /d $b /p "$PWD\out\$name.$bundleExt"
  Copy-Item "$PWD\out\$name.$bundleExt" "$PWD\test\"
  Run "$sdk\signtool.exe" sign /fd SHA256 /sha1 $cert.Thumbprint "$PWD\test\$name.$bundleExt"
}
foreach ($f in Get-ChildItem apps\*.json) {
  $a = Get-Content $f -Raw | ConvertFrom-Json
  $m = "$env:RUNNER_TEMP\m-$($a.key)"; New-Item -ItemType Directory -Force "$m\Images" | Out-Null
  python src\icons.py "icons\$($a.key).png" "$m\Images"
  $x = Get-Content src\modern.xml -Raw
  @{ '@ID@'=$a.id; '@PUB@'=$pub; '@NAME@'=$a.name; '@APPID@'=$a.appid; '@URL@'=$a.url; '@DESC@'=$a.desc; '@SHORT@'=$a.short }.GetEnumerator() | ForEach-Object { $x = $x.Replace($_.Key, $_.Value) }
  [IO.File]::WriteAllText("$m\AppxManifest.xml", $x)
  Pack $m $a.key '1.0.1.0' 'msix' 'msixbundle'

  $c = "$env:RUNNER_TEMP\c-$($a.key)"; Expand-Archive $tpl $c
  Remove-Item "$c\Images\*"; Copy-Item "$m\Images\*" "$c\Images\"
  [IO.File]::WriteAllText("$c\pwa.json", (@{ appid=$a.appid; appurl=$a.url } | ConvertTo-Json -Compress))
  $d = New-Object xml; $d.Load("$c\AppxManifest.xml")
  $i = $d.Package.Identity; $i.Name = $a.id; $i.Publisher = $pub; $i.Version = '1.0.0.0'
  $d.Package.Properties.DisplayName = $a.name; $d.Package.Properties.PublisherDisplayName = 'Ibexoft'
  $v = $d.Package.Applications.Application.VisualElements; $v.DisplayName = $a.name; $v.Description = $a.desc; $v.DefaultTile.ShortName = $a.short
  $d.Save("$c\AppxManifest.xml")
  Pack $c "$($a.key).classic" '1.0.0.0' 'appx' 'appxbundle'
}
Get-ChildItem out | Format-Table Name, Length
