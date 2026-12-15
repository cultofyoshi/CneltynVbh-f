param([switch]$StopOnline, [switch]$ShowPage)
$ErrorActionPreference='Stop'
$root=(Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$dir=Join-Path $env:LOCALAPPDATA 'ParadoxOnline'
$page=Join-Path $dir 'Connect.html'
$port=Get-NetTCPConnection -LocalPort 18766 -State Listen -ErrorAction SilentlyContinue
if($port) {
  $parent=Get-CimInstance Win32_Process -Filter "ProcessId=$($port.OwningProcess)"
  if($parent.Name -ne 'node.exe' -or $parent.CommandLine -notmatch 'server[/\\]wireless\.mjs"?$') { throw 'Another process uses 18766.' }
  $tunnel=Get-CimInstance Win32_Process -Filter "ParentProcessId=$($parent.ProcessId)" | Where-Object { $_.Name -eq 'cloudflared.exe' -and $_.CommandLine -match '127\.0\.0\.1:18766' }
  if($StopOnline) {
    if($tunnel) { Stop-Process -Id $tunnel.ProcessId }
    else { Stop-Process -Id $parent.ProcessId }
    Write-Host 'PARADOX Online stopped.'
    return
  }
  if (!$tunnel) { throw 'Cloudflare is not running. Stop PARADOX Online and start it again.' }
} else {
  if($StopOnline) {return}
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
  $start=Get-Date
  $proc=Start-Process -FilePath (Get-Command node.exe).Source -ArgumentList 'server/wireless.mjs' -WorkingDirectory $root -WindowStyle Hidden -RedirectStandardError "$dir/errors.log" -RedirectStandardOutput "$dir/online.log" -PassThru
  for($i=0;$i -lt 100;$i++) {
    Start-Sleep -Seconds 1
    if($proc.HasExited){throw "Check Ollama, Gemma and cloudflared. Log: $dir/errors.log"}
    if ((Test-Path $page) -and (Get-Item $page).LastWriteTime -gt $start){break}
  }
  if (!(Test-Path $page) -or (Get-Item $page).LastWriteTime -le $start){throw 'Tunnel startup timed out.'}
}
if ($ShowPage) { Invoke-Item -LiteralPath $page }
