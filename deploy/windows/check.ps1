# Shows at one look whether everything is fine. Changes nothing.
. "$PSScriptRoot\common.ps1"
Get-Service $Api, $Tunnel -ErrorAction SilentlyContinue | Format-Table Name, Status, StartType -AutoSize
"Release: $(if (Test-Path $Current) { Split-Path ((Get-Item $Current).Target | Select-Object -First 1) -Leaf } else { 'none' })"
"Ready:   $(Wait-Ready 6)"
$copy = Get-ChildItem "$Root\backups\*.db" -ErrorAction SilentlyContinue | Sort-Object Name | Select-Object -Last 1
"Backup:  $(if ($copy) { "$($copy.Name), $([math]::Round($copy.Length / 1KB)) KB" } else { 'none' })"
$system = Get-CimInstance Win32_OperatingSystem
"Memory:  $([math]::Round($system.FreePhysicalMemory / 1MB, 1)) GB free of $([math]::Round($system.TotalVisibleMemorySize / 1MB, 1)) GB"
"Disk:    $([math]::Round((Get-PSDrive C).Free / 1GB)) GB free"
