$ErrorActionPreference = 'Stop'
$exe = Join-Path $PSScriptRoot 'dist\Atelier-Home-1.0.4-Windows.exe'
[void][Reflection.Assembly]::LoadFrom($exe)
$vault = Join-Path $env:TEMP ('Atelier Windows test ' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $vault | Out-Null
function Assert-Refusal($expected) {
    try { [AtelierInstaller]::Install($vault) }
    catch {
        if ($_.Exception.GetBaseException().Message.Contains($expected)) { return }
        throw
    }
    throw 'Installation unexpectedly succeeded'
}
try {
    Assert-Refusal 'regular .obsidian'
    if (Get-ChildItem -Force -LiteralPath $vault) { throw 'Invalid vault changed' }
    $config = Join-Path $vault '.obsidian'
    New-Item -ItemType Directory -Path $config | Out-Null
    $registry = Join-Path $vault 'obsidian.json'
    @{ vaults = @{ abc = @{ path = $vault } } } | ConvertTo-Json -Depth 5 | Set-Content $registry -Encoding UTF8
    if ([AtelierInstaller]::Registered($registry)[0] -ne $vault) { throw 'Missing registered vault' }
    Add-Type -AssemblyName System.Windows.Forms
    $script:passed = $false
    $idle = [EventHandler]{
        [Windows.Forms.Application]::remove_Idle($idle)
        $form = [Windows.Forms.Application]::OpenForms[0]
        try {
            $list = $form.Controls | Where-Object { $_ -is [Windows.Forms.ComboBox] }
            $install = $form.Controls | Where-Object Text -eq 'Install'
            $browse = $form.Controls | Where-Object Text -eq 'Browse...'
            if ($list.Items[0] -ne $vault -or $install.Enabled -or !$browse.Enabled) { return }
            $list.SelectedIndex = 0
            $script:passed = $install.Enabled
        } finally { $form.Close() }
    }
    [Windows.Forms.Application]::add_Idle($idle)
    [AtelierInstaller]::ShowInstaller($registry)
    if (!$script:passed) { throw 'GUI checks failed' }
    'PASS: startup, Browse, initial disabled Install, selection and close'
    $settings = Join-Path $config 'community-plugins.json'
    '[]' | Set-Content $settings
    [AtelierInstaller]::Install($vault)
    $plugin = Join-Path $config 'plugins\atelier-home'
    if (@(Get-ChildItem -LiteralPath $plugin -Force).Count -ne 5) { throw 'Unexpected file count' }
    foreach ($name in 'main.js','manifest.json','styles.css','LICENSE','NOTICE') {
        if ((Get-FileHash "$plugin\$name").Hash -ne (Get-FileHash "$PSScriptRoot\dist\payload\$name").Hash) { throw $name }
    }
    'keep' | Set-Content "$plugin\data.json"
    'custom' | Set-Content "$plugin\main.js"
    Assert-Refusal 'already exists'
    if ((Get-Content "$plugin\data.json") -ne 'keep' -or (Get-Content "$plugin\main.js") -ne 'custom' -or (Get-Content $settings) -ne '[]') { throw 'Unexpected overwrite' }
    'PASS: vault validation, registry, payload, existing install, settings and data'
} finally {
    if ((Resolve-Path -LiteralPath $vault).Path -eq $vault -and (Split-Path $vault) -eq $env:TEMP) {
        Remove-Item -LiteralPath $vault -Recurse -Force
    }
}
