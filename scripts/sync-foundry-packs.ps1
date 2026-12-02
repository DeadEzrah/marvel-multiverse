$ErrorActionPreference = 'Stop'

$repoRoot = Split-Path -Parent $PSScriptRoot
$targetDir = Join-Path $env:LOCALAPPDATA 'FoundryVTT\Data\systems\marvel-multiverse'
$directories = @('assets', 'css', 'fonts', 'icons', 'lang', 'lib', 'templates', 'ui', 'docs')
$files = @('marvel-multiverse-compiled.mjs.map', 'CHANGELOG.md', 'LICENSE.txt', 'README.md', 'system.json')
$packSourceDir = Join-Path $repoRoot 'packs'

$foundryProcesses = Get-Process -Name 'Foundry Virtual Tabletop' -ErrorAction SilentlyContinue
if ($foundryProcesses) {
    $processIds = ($foundryProcesses.Id | Sort-Object) -join ', '
    throw "Foundry Virtual Tabletop is running (process IDs: $processIds). Close Foundry before syncing compendium packs."
}

foreach ($entry in ($directories + $files + @('marvel-multiverse-compiled.mjs', 'packs'))) {
    $source = Join-Path $repoRoot $entry
    if (-not (Test-Path -LiteralPath $source)) {
        throw "Required runtime build entry not found: $source. Run npm run build before syncing."
    }
}

$builtPacks = @(Get-ChildItem -LiteralPath $packSourceDir -Directory | Where-Object { $_.Name -ne '_source' })
if ($builtPacks.Count -eq 0) {
    throw "No built compendium packs found: $packSourceDir. Run npm run build:db before syncing."
}

if (Test-Path -LiteralPath $targetDir) {
    Remove-Item -LiteralPath $targetDir -Recurse -Force
}

New-Item -ItemType Directory -Force -Path $targetDir | Out-Null
foreach ($directory in $directories) {
    Copy-Item -LiteralPath (Join-Path $repoRoot $directory) -Destination $targetDir -Recurse -Force
    Write-Host "Synced: $directory"
}
foreach ($file in $files) {
    Copy-Item -LiteralPath (Join-Path $repoRoot $file) -Destination $targetDir -Force
    Write-Host "Synced: $file"
}
Copy-Item -LiteralPath (Join-Path $repoRoot 'marvel-multiverse-compiled.mjs') `
    -Destination (Join-Path $targetDir 'marvel-multiverse.mjs') -Force

$packTargetDir = Join-Path $targetDir 'packs'
New-Item -ItemType Directory -Force -Path $packTargetDir | Out-Null

$builtPacks | ForEach-Object {
    Copy-Item -Path $_.FullName -Destination $packTargetDir -Recurse -Force
    Write-Host "Synced pack: $($_.Name)"
}

Write-Host "`nFoundry system sync complete."
Write-Host "Target: $targetDir"
