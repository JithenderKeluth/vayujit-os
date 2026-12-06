param([Parameter(Mandatory=$true)][ValidateSet('Pause','Resume')][string]$Action)
$ErrorActionPreference='Stop'
$repo=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$statePath=Join-Path $repo 'tmp\qa-vex014-evidence\api-pause-state.json'
Import-Module (Join-Path $repo 'scripts\local-api-process-security.psm1') -Force
if($Action -eq 'Pause') {
  if(Test-Path -LiteralPath $statePath){throw 'VEX014_PAUSE_STATE_ALREADY_EXISTS'}
  $all=@(Get-CimInstance Win32_Process)
  $root=$all | Where-Object ProcessId -eq 45388 | Select-Object -First 1
  if(-not $root -or $root.ExecutablePath -ine (Join-Path $repo 'apps\api\.venv\Scripts\python.exe') -or $root.CommandLine -notmatch '-m\s+uvicorn\s+vayujit_api\.main:app' -or $root.CommandLine -notlike ('*'+$repo+'*') -or $root.CommandLine -notmatch '--host\s+127\.0\.0\.1\s+--port\s+8000\s+--reload\s*$'){throw 'VEX014_EXACT_APPROVED_API_IDENTITY_REQUIRED'}
  $tree=@($root)
  for($depth=0;$depth -lt 6;$depth++) {
    $ids=@($tree | ForEach-Object {$_.ProcessId})
    $children=@($all | Where-Object {$_.ParentProcessId -in $ids -and $_.ProcessId -notin $ids})
    $children=@($children | Where-Object {-not (Test-VayujitPrivateConsoleChild -Process $_ -RootId $root.ProcessId)})
    if(-not $children.Count){break}
    foreach($child in $children){if($child.Name -ine 'python.exe' -or ($child.CommandLine -notmatch 'uvicorn\s+vayujit_api\.main:app' -and $child.CommandLine -notmatch 'multiprocessing\.(spawn|resource_tracker)')){throw 'VEX014_UNEXPECTED_API_DESCENDANT'}}
    $tree+=@($children)
  }
  $ids=@($tree | ForEach-Object {$_.ProcessId})
  $listeners=@(Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue)
  if($listeners.Count -gt 1 -or ($listeners.Count -eq 1 -and ($listeners[0].LocalAddress -cne '127.0.0.1' -or $listeners[0].OwningProcess -notin $ids))){throw 'VEX014_EXACT_LISTENER_REQUIRED'}
  $state=@{purpose='VEX014_USER_APPROVED_API_PAUSE_ONLY';initial_listener_present=($listeners.Count -eq 1);paused=$false;resumed=$false;processes=@($tree | ForEach-Object {@{id=$_.ProcessId;created=$_.CreationDate.ToUniversalTime().ToString('o')}})}
  New-Item -ItemType Directory -Path (Split-Path $statePath -Parent) -Force | Out-Null
  [IO.File]::WriteAllText($statePath,($state | ConvertTo-Json -Depth 5))
  foreach($entry in $state.processes){Stop-VayujitCapturedProcess -CapturedId $entry.id -Created $entry.created}
  for($i=0;$i -lt 40;$i++){
    $remaining=@($state.processes | Where-Object {Get-Process -Id $_.id -ErrorAction SilentlyContinue})
    $port=@(Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue)
    if(-not $remaining.Count -and -not $port.Count){break}; Start-Sleep -Milliseconds 250
  }
  if($remaining.Count -or $port.Count){throw 'VEX014_API_QUIESCENCE_NOT_VERIFIED'}
  $state.paused=$true;[IO.File]::WriteAllText($statePath,($state | ConvertTo-Json -Depth 5))
  @{status='PAUSED';owned_process_count=$state.processes.Count;listener_absent=$true;database_operations=0} | ConvertTo-Json -Compress
  exit 0
}
$state=Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json
if($state.purpose -cne 'VEX014_USER_APPROVED_API_PAUSE_ONLY' -or -not $state.paused -or $state.resumed){throw 'VEX014_RESUME_STATE_INVALID'}
if(@(Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue).Count){throw 'VEX014_PORT_OCCUPIED_DO_NOT_REPLACE'}
$python=Join-Path $repo 'apps\api\.venv\Scripts\python.exe'
$api=Join-Path $repo 'apps\api'
$p=Start-Process -FilePath $python -ArgumentList @('-m','uvicorn','vayujit_api.main:app','--app-dir',('"'+$api+'"'),'--host','127.0.0.1','--port','8000','--reload') -WorkingDirectory $repo -WindowStyle Hidden -PassThru
$state | Add-Member -NotePropertyName new_root -NotePropertyValue $p.Id
$state.resumed=$true;[IO.File]::WriteAllText($statePath,($state | ConvertTo-Json -Depth 5))
@{status='RESUME_STARTED';pid=$p.Id;database_operations=0} | ConvertTo-Json -Compress
