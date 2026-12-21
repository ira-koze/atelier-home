$ErrorActionPreference = 'Stop'
$dist = Join-Path $PSScriptRoot 'dist'
$payload = Join-Path $dist 'payload'
New-Item -ItemType Directory -Force -Path $payload | Out-Null
$release = Invoke-RestMethod 'https://api.github.com/repos/ira-koze/atelier-home-releases-1/releases/tags/1.0.4'
$resources = @()
$attributes = foreach ($name in 'main.js','manifest.json','styles.css','LICENSE','NOTICE') {
    $asset = $release.assets | Where-Object name -eq $name
    $path = Join-Path $payload $name
    if (!(Test-Path -LiteralPath $path)) {
        Invoke-WebRequest -UseBasicParsing $asset.browser_download_url -OutFile $path
    }
    $hash = (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($asset.digest -ne "sha256:$hash") { throw "Unexpected digest for $name" }
    $resources += "/resource:$path,$name"
    '[assembly:System.Reflection.AssemblyMetadata("' + $name + '","' + $hash + '")]'
}
$metadata = Join-Path $dist 'Verified.cs'
$attributes | Set-Content $metadata -Encoding ascii
$exe = Join-Path $dist 'Atelier-Home-1.0.4-Windows.exe'
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
& $compiler /nologo /target:winexe /optimize+ /reference:System.Web.Extensions.dll "/out:$exe" @resources $metadata (Join-Path $PSScriptRoot 'Windows.cs')
if ($LASTEXITCODE) { throw 'Compilation failed' }
Get-FileHash -LiteralPath $exe
