param(
    [Parameter(Mandatory = $true)]
    [string] $OutDir
)

$ErrorActionPreference = 'Stop'
$startName = -join (@(0x555F, 0x52D5, 0x4F3A, 0x670D, 0x5668).ForEach({ [char]$_ })) + '.bat'
$resetName = -join (@(0x6E05, 0x7A7A, 0x5E33, 0x865F).ForEach({ [char]$_ })) + '.bat'
Copy-Item -LiteralPath (Join-Path $OutDir 'start-server.bat') -Destination (Join-Path $OutDir $startName) -Force
Copy-Item -LiteralPath (Join-Path $OutDir 'reset-accounts.bat') -Destination (Join-Path $OutDir $resetName) -Force

$shell = New-Object -ComObject WScript.Shell
$shortcutPath = Join-Path $OutDir (($startName -replace '\.bat$', '') + '.lnk')
$shortcut = $shell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = (Join-Path (Resolve-Path $OutDir) 'ScratchJudge.exe')
$shortcut.WorkingDirectory = (Resolve-Path $OutDir).Path
$shortcut.WindowStyle = 1
$shortcut.Description = 'Start Scratch Judge'
$shortcut.Save()

Write-Host "  $startName"
Write-Host "  $resetName"
Write-Host "  $([IO.Path]::GetFileName($shortcutPath))"
