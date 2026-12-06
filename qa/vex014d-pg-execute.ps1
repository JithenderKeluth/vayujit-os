param(
  [Parameter(Mandatory=$true)][string]$Reference,
  [Parameter(Mandatory=$true)][string]$PreflightProof,
  [switch]$StartAttestedContainer
)
# One explicitly granted lifecycle only. No credentials or captured native output are logged.
$ErrorActionPreference='Stop'
if ($Reference -notmatch '^owner-message:vex014d-[A-Za-z0-9_-]{4,60}$') { throw 'Exact D grant reference required' }
$repo=(Resolve-Path (Join-Path $PSScriptRoot '..')).Path
if ((Get-Location).Path -ne $repo) { throw 'Repository working directory required' }
if ($StartAttestedContainer) {
  & (Join-Path $repo 'scripts/qa-postgres.ps1') -Action Start
  Start-Sleep -Seconds 3
}
& (Join-Path $repo 'scripts/qa-postgres.ps1') -Action Status
& (Join-Path $repo 'scripts/qa-postgres.ps1') -Action Environment
$env:QA_VEX014D_APPROVAL_REFERENCE=$Reference
$env:QA_VEX014D_PREFLIGHT_PROOF=(Resolve-Path -LiteralPath $PreflightProof).Path
$node=(Get-Command node -ErrorAction Stop).Source
$records=[Collections.Generic.List[object]]::new()
& $node qa/vex014d-pg-controller.mjs | ForEach-Object {
  $record=$_ | ConvertFrom-Json
  $records.Add($record)
  Write-Output $_
}
$controllerExit=$LASTEXITCODE
$owned=@($records | Where-Object {$_.folder})[0].folder
if (-not $owned) { throw 'STOP: no owned lifecycle identified' }
if ($records[$records.Count-1].cleanup -eq 'CLEANUP BLOCKED') { throw 'CLEANUP BLOCKED: stop before recovery or another lifecycle' }
& $node qa/vex014d-pg-resources.mjs $owned
if ($controllerExit -ne 0 -or $LASTEXITCODE -ne 0) { throw 'STOP: replay or independent cleanup not certified' }
