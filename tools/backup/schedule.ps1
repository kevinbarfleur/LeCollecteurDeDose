# Registers the daily backup of the season (tools/backup/export.mjs) as a scheduled task of Windows,
# for the current user: every day at 05:00, or as soon as the PC is on if it was off at that time.
# Run again to update it; `-Remove` takes it away.
param([switch]$Remove)
$name = 'Collecteur de Dose - sauvegarde quotidienne'
if ($Remove) { Unregister-ScheduledTask -TaskName $name -Confirm:$false; "Removed: $name"; return }
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$node = (Get-Command node).Source
$action = New-ScheduledTaskAction -Execute $node -Argument '--no-warnings tools/backup/export.mjs' -WorkingDirectory $root
$trigger = New-ScheduledTaskTrigger -Daily -At 5:00
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 15)
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings -Description 'Exports every table of the season (Neon, production) to OneDrive, kept 35 days. See tools/backup/export.mjs.' -Force | Out-Null
"Registered: $name (daily at 05:00, from $root)"
