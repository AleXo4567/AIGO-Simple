$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
$dir = [IO.Directory]::CreateDirectory((Join-Path $PWD '.runtime')).FullName
$file = Join-Path $dir 'python.zip'
Write-Host 'Downloading portable Python 3.12.10 (Windows x64)...'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
Invoke-WebRequest -UseBasicParsing -Uri 'https://api.nuget.org/v3-flatcontainer/python/3.12.10/python.3.12.10.nupkg' -OutFile $file
$sha = [Security.Cryptography.SHA256]::Create()
$hash = [BitConverter]::ToString($sha.ComputeHash([IO.File]::ReadAllBytes($file))).Replace("-", "")
if ($hash -ne '0EB85C2DFCCCCF1B17352DE4C397F69194035B7D37149EACC16F1147D93DE3B8') {
    throw 'Python package checksum mismatch'
}
Add-Type -AssemblyName System.IO.Compression.FileSystem
$temp = Join-Path $dir ('python-' + [guid]::NewGuid())
[IO.Compression.ZipFile]::ExtractToDirectory($file, $temp)
[IO.Directory]::Move($temp, (Join-Path $dir 'python'))
Remove-Item -LiteralPath $file
