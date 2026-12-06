param([Parameter(Mandatory=$true)][string]$Folder)
$ErrorActionPreference='Stop'
& (Join-Path $PSScriptRoot '../scripts/qa-postgres.ps1') -Action Environment
& (Get-Command node -ErrorAction Stop).Source qa/vex014d-pg-diagnostic.mjs $Folder
if ($LASTEXITCODE -ne 0) { throw 'Read-only diagnostic did not pass' }
