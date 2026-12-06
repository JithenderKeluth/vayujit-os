param([Parameter(Mandatory=$true)][ValidateSet('Pause','Resume')][string]$Action,[switch]$FinalSourceCorrection)
$ErrorActionPreference='Stop'
$repo=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$statePath=Join-Path $repo 'tmp\qa-vex014d-evidence\api-pause-state.json'
$approvedRoot=49232
if($FinalSourceCorrection){$statePath=Join-Path $repo 'tmp\qa-vex014d-evidence\api-final-source-pause-state.json';$approvedRoot=49164}
Import-Module (Join-Path $repo 'scripts\local-api-process-security.psm1') -Force
function Read-LocalListener { @(netstat -ano -p tcp | Select-String '^\s*TCP\s+127\.0\.0\.1:8000\s+\S+\s+\S+\s+(\d+)\s*$' | ForEach-Object { [int]$_.Matches[0].Groups[1].Value } | Select-Object -Unique) }
if($Action -eq 'Pause') {
  if(Test-Path -LiteralPath $statePath){throw 'VEX014D_PAUSE_STATE_ALREADY_EXISTS'}
  $all=@(Get-CimInstance Win32_Process)
  $root=$all | Where-Object ProcessId -eq $approvedRoot | Select-Object -First 1
  if(-not $root -or $root.ExecutablePath -ine (Join-Path $repo 'apps\api\.venv\Scripts\python.exe') -or $root.CommandLine -notmatch '-m\s+uvicorn\s+vayujit_api\.main:app' -or $root.CommandLine -notlike ('*'+$repo+'*') -or $root.CommandLine -notmatch '--host\s+127\.0\.0\.1\s+--port\s+8000\s+--reload\s*$'){throw 'VEX014D_EXACT_APPROVED_API_REQUIRED'}
  $tree=@($root)
  for($depth=0;$depth -lt 6;$depth++) {
    $ids=@($tree | ForEach-Object {$_.ProcessId})
    $children=@($all | Where-Object {$_.ParentProcessId -in $ids -and $_.ProcessId -notin $ids})
    $children=@($children | Where-Object {-not (Test-VayujitPrivateConsoleChild -Process $_ -RootId $root.ProcessId)})
    if(-not $children.Count){break}
    foreach($child in $children){if($child.Name -ine 'python.exe' -or ($child.CommandLine -notmatch 'uvicorn\s+vayujit_api\.main:app' -and $child.CommandLine -notmatch 'multiprocessing\.(spawn|resource_tracker)')){throw 'VEX014D_UNEXPECTED_DESCENDANT'}}
    $tree+=@($children)
  }
  $ids=@($tree | ForEach-Object {$_.ProcessId})
  $listeners=@(Read-LocalListener)
  if($listeners.Count -ne 1 -or $listeners[0] -notin $ids){throw ('VEX014D_LISTENER_IDENTITY_REQUIRED endpoint_count='+$listeners.Count+' endpoint_pid='+($listeners -join ',')+' captured_pids='+($ids -join ','))}
  $state=@{purpose='VEX014D_USER_APPROVED_API_PAUSE_ONLY';paused=$false;resumed=$false;processes=@($tree | ForEach-Object {@{id=$_.ProcessId;created=$_.CreationDate.ToUniversalTime().ToString('o')}})}
  New-Item -ItemType Directory -Path (Split-Path $statePath -Parent) -Force | Out-Null
  [IO.File]::WriteAllText($statePath,($state | ConvertTo-Json -Depth 5))
  foreach($entry in $state.processes){Stop-VayujitCapturedProcess -CapturedId $entry.id -Created $entry.created}
  for($i=0;$i -lt 40;$i++){
    $remaining=@($state.processes | Where-Object {Get-Process -Id $_.id -ErrorAction SilentlyContinue})
    if(-not $remaining.Count -and -not @(Read-LocalListener).Count){break}; Start-Sleep -Milliseconds 250
  }
  if($remaining.Count -or @(Read-LocalListener).Count){throw 'VEX014D_API_QUIESCENCE_NOT_VERIFIED'}
  $state.paused=$true;[IO.File]::WriteAllText($statePath,($state | ConvertTo-Json -Depth 5))
  @{status='PAUSED';owned_process_count=$state.processes.Count;listener_absent=$true} | ConvertTo-Json -Compress
  exit 0
}
$state=Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json
if($state.purpose -cne 'VEX014D_USER_APPROVED_API_PAUSE_ONLY' -or -not $state.paused -or $state.resumed){throw 'VEX014D_RESUME_STATE_INVALID'}
if(@(Read-LocalListener).Count){throw 'VEX014D_PORT_OCCUPIED_DO_NOT_REPLACE'}
$python=Join-Path $repo 'apps\api\.venv\Scripts\python.exe'
$api=Join-Path $repo 'apps\api'
$p=Start-Process -FilePath $python -ArgumentList @('-m','uvicorn','vayujit_api.main:app','--app-dir',('"'+$api+'"'),'--host','127.0.0.1','--port','8000','--reload') -WorkingDirectory $repo -WindowStyle Hidden -PassThru
$state | Add-Member -NotePropertyName new_root -NotePropertyValue $p.Id
$state.resumed=$true;[IO.File]::WriteAllText($statePath,($state | ConvertTo-Json -Depth 5))
@{status='RESUME_STARTED';pid=$p.Id} | ConvertTo-Json -Compress
