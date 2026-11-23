/**
 * One-shot PowerShell program for the attention report: reads the toasts waiting in the Windows action center
 * once (UserNotificationListener) and exits. App id always; title/text only when `withText` (user opt-in).
 * Passed as `-EncodedCommand`, like the phase 16 listener.
 */
export function snapshotScript(withText: boolean): string {
  return String.raw`
$ErrorActionPreference = 'Stop'
$withText = ${withText ? '$true' : '$false'}
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
function Emit($o) { [Console]::Out.WriteLine(($o | ConvertTo-Json -Compress -Depth 4)); [Console]::Out.Flush() }
try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $null = [Windows.UI.Notifications.Management.UserNotificationListener, Windows.UI.Notifications, ContentType = WindowsRuntime]
  $null = [Windows.UI.Notifications.KnownNotificationBindings, Windows.UI.Notifications, ContentType = WindowsRuntime]
  $l = [Windows.UI.Notifications.Management.UserNotificationListener]::Current
  $asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -like 'IAsyncOperation*' })[0]
  function Await($op, $t) { $x = $asTask.MakeGenericMethod($t).Invoke($null, @($op)); $null = $x.Wait(-1); $x.Result }
  $status = Await ($l.RequestAccessAsync()) ([Windows.UI.Notifications.Management.UserNotificationListenerAccessStatus])
  Emit @{ t = 'status'; value = [string]$status }
  if ([string]$status -ne 'Allowed') { exit 0 }
  $listType = [System.Collections.Generic.IReadOnlyList[Windows.UI.Notifications.UserNotification]]
  $n = Await ($l.GetNotificationsAsync([Windows.UI.Notifications.NotificationKinds]::Toast)) $listType
  $items = @(foreach ($x in $n) {
    $o = @{ app = [string]$x.AppInfo.AppUserModelId }
    if ($withText) {
      try {
        $b = $x.Notification.Visual.GetBinding([Windows.UI.Notifications.KnownNotificationBindings]::ToastGeneric)
        $t = @($b.GetTextElements() | ForEach-Object { [string]$_.Text })
        if ($t.Count -gt 0) { $o.title = $t[0] }
        if ($t.Count -gt 1) { $o.text = ($t[1..($t.Count - 1)] -join ' ') }
      } catch { }
    }
    $o
  })
  Emit @{ t = 'snap'; items = $items }
} catch { Emit @{ t = 'error'; message = [string]$_ } }
`
}
