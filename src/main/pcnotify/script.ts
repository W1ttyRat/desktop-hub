/**
 * PowerShell program behind PC notifications: Windows' UserNotificationListener (WinRT), polled every 3 s.
 * It prints only `{t:'poll', items:[{id, app}]}` (toast id + sending app id). Titles and text are never read.
 * Passed as `-EncodedCommand`, like the voice host.
 */
export const LISTENER_SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
function Emit($o) { [Console]::Out.WriteLine(($o | ConvertTo-Json -Compress -Depth 4)); [Console]::Out.Flush() }
try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $null = [Windows.UI.Notifications.Management.UserNotificationListener, Windows.UI.Notifications, ContentType = WindowsRuntime]
  $l = [Windows.UI.Notifications.Management.UserNotificationListener]::Current
  $asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -like 'IAsyncOperation*' })[0]
  function Await($op, $t) { $x = $asTask.MakeGenericMethod($t).Invoke($null, @($op)); $null = $x.Wait(-1); $x.Result }
  $status = Await ($l.RequestAccessAsync()) ([Windows.UI.Notifications.Management.UserNotificationListenerAccessStatus])
  Emit @{ t = 'status'; value = [string]$status }
  if ([string]$status -ne 'Allowed') { exit 0 }
  $listType = [System.Collections.Generic.IReadOnlyList[Windows.UI.Notifications.UserNotification]]
  while ($true) {
    $n = Await ($l.GetNotificationsAsync([Windows.UI.Notifications.NotificationKinds]::Toast)) $listType
    $items = @(foreach ($x in $n) { @{ id = [int]$x.Id; app = [string]$x.AppInfo.AppUserModelId } })
    Emit @{ t = 'poll'; items = $items }
    Start-Sleep -Seconds 3
  }
} catch { Emit @{ t = 'error'; message = [string]$_ } }
`
