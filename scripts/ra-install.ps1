# Install the private Hermes desktop build after closing Hermes.
[CmdletBinding(SupportsShouldProcess = $true)]
param([switch]$Rollback, [switch]$DryRun)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$repo = 'rudrakshagrwal-maker/hermes-ra'
# RA 13 Dec: the app lives outside hermes-agent so `hermes update` rebuilds can never overwrite it.
$release = [IO.Path]::GetFullPath($env:LOCALAPPDATA)
$target = Join-Path $release 'HermesRA'
$backup = Join-Path $release 'HermesRA.previous'
$exe = Join-Path $target 'Hermes.exe'
$backupExe = Join-Path $backup 'Hermes.exe'

function Assert-RegularDirectory([string]$Path) {
    $item = Get-Item -LiteralPath $Path
    if (-not $item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw "Expected a regular directory at $Path"
    }
}

function Assert-HermesClosed {
    $open = Get-CimInstance Win32_Process -Filter "Name = 'Hermes.exe'" |
        Where-Object { $_.ExecutablePath -ieq $exe }
    if ($open) { throw 'Quit Hermes before continuing. The installer does not close it.' }
}

if ($DryRun -or $WhatIfPreference) {
    [pscustomobject]@{
        Mode = if ($Rollback) { 'Rollback' } else { 'Install' }
        Release = "$repo / ra-latest / hermes-ra-win-x64.zip"
        Destination = $target
        Backup = $backup
        CurrentAppExists = Test-Path -LiteralPath $exe -PathType Leaf
        PreviousAppExists = Test-Path -LiteralPath $backupExe -PathType Leaf
    }
    return
}

Assert-RegularDirectory $release
Assert-RegularDirectory $target
if (-not (Test-Path -LiteralPath $exe -PathType Leaf)) { throw 'Expected an existing Hermes installation.' }
Assert-HermesClosed
if (-not $PSCmdlet.ShouldProcess($target, $(if ($Rollback) { 'Restore previous Hermes Desktop' } else { 'Install Hermes RA' }))) { return }

$nonce = [guid]::NewGuid().ToString('N')
if ($Rollback) {
    Assert-RegularDirectory $backup
    if (-not (Test-Path -LiteralPath $backupExe -PathType Leaf)) { throw 'No valid rollback executable.' }
    $displaced = Join-Path $release "win-unpacked.ra-displaced-$nonce"
    Move-Item -LiteralPath $target -Destination $displaced
    try {
        Move-Item -LiteralPath $backup -Destination $target
    } catch {
        Move-Item -LiteralPath $displaced -Destination $target
        throw
    }
    Move-Item -LiteralPath $displaced -Destination $backup
    Write-Output "Restored Hermes at $target"
    return
}

if (-not (Get-Command gh -ErrorAction SilentlyContinue)) { throw 'Authenticated GitHub CLI is required.' }
$stage = Join-Path $release "hermes-ra-stage-$nonce"
New-Item -ItemType Directory -Path $stage | Out-Null
$archive = Join-Path $stage 'hermes-ra-win-x64.zip'
$incoming = Join-Path $stage 'win-unpacked'

try {
    gh release download ra-latest -R $repo -p 'hermes-ra-win-x64.zip' -D $stage
    if ($LASTEXITCODE -ne 0) { throw 'Could not download the private Windows archive.' }

    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $prefix = [IO.Path]::GetFullPath($incoming).TrimEnd('\') + '\'
    $zip = [IO.Compression.ZipFile]::OpenRead($archive)
    try {
        foreach ($entry in $zip.Entries) {
            $path = [IO.Path]::GetFullPath((Join-Path $stage $entry.FullName))
            if ($path.TrimEnd('\') -ieq $incoming -and -not $entry.Name) { continue }
            if (-not $path.StartsWith($prefix, [StringComparison]::OrdinalIgnoreCase)) {
                throw "Archive entry is outside win-unpacked: $($entry.FullName)"
            }
        }
    } finally { $zip.Dispose() }
    Expand-Archive -LiteralPath $archive -DestinationPath $stage
    Assert-RegularDirectory $incoming
    if (-not (Test-Path -LiteralPath (Join-Path $incoming 'Hermes.exe') -PathType Leaf) -or
        -not (Test-Path -LiteralPath (Join-Path $incoming 'resources/app.asar') -PathType Leaf)) {
        throw 'Archive is missing the executable or renderer.'
    }

    Assert-HermesClosed
    if (Test-Path -LiteralPath $backup) {
        Assert-RegularDirectory $backup
        Move-Item -LiteralPath $backup -Destination (Join-Path $release "win-unpacked.ra-older-$nonce")
    }
    Move-Item -LiteralPath $target -Destination $backup
    try { Move-Item -LiteralPath $incoming -Destination $target }
    catch { Move-Item -LiteralPath $backup -Destination $target; throw }
    Write-Output "Installed Hermes RA at $target"
} finally {
    $resolvedStage = [IO.Path]::GetFullPath($stage)
    $expected = Join-Path $release "hermes-ra-stage-$nonce"
    if ($resolvedStage -ieq $expected -and (Test-Path -LiteralPath $resolvedStage)) {
        Assert-RegularDirectory $resolvedStage
        Remove-Item -LiteralPath $resolvedStage -Recurse -Force
    }
}
