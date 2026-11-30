import { BROWSER_APP_PATTERN } from '@shared/pet/media'

/**
 * The PowerShell program behind phase 34: one long-lived child that (1) lists the visible top-level windows as
 * rects (EnumWindows + DWM extended frame bounds, physical pixels, top-most first) and (2) reports whether any
 * media session is playing video, music or nothing (GlobalSystemMediaTransportControlsSessionManager).
 *
 * Privacy: it never reads window titles (only whether one exists), process names or media titles. For media it reads
 * the playback status, the media type and the playing app's id; the id only tells browsers apart (Windows reports
 * their video as music) and never leaves this script. For windows the only identifying filter is "this window belongs
 * to the hub's own process id", passed as `$ownPid`.
 * For mischief mode (phase 72), only on command: it pulls the cursor, shakes a window or puts the pet behind one.
 * Protocol (JSON lines out, see `DesktopEvent` in src/shared/pet/desktop.ts; lines in):
 *   in:  {"c":"hz","value":4}   window poll rate in Hz (0 = pause), {"c":"media","on":true}, {"c":"quit"},
 *        {"c":"tug","dx":110,"ms":450}, {"c":"nudge","id":1,"dx":16}, {"c":"behind","pet":2,"id":1}
 *   out: {"t":"ready"} {"t":"wins","list":[...]} (only when the list changed) {"t":"media","kind":"none|music|video"} (only on change)
 * Passed as `-EncodedCommand` like the voice host.
 */
export const hostScript = (ownPid: number): string => String.raw`
$ErrorActionPreference = 'Stop'
$ownPid = ${Math.trunc(ownPid)}
$enc = New-Object System.Text.UTF8Encoding $false
[Console]::OutputEncoding = $enc
[Console]::InputEncoding = $enc
function Emit($o) { [Console]::Out.WriteLine(($o | ConvertTo-Json -Compress -Depth 5)); [Console]::Out.Flush() }

Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
public static class WinList {
  delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc p, IntPtr l);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr h);
  [DllImport("user32.dll")] static extern int GetWindowTextLength(IntPtr h);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int i);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int n);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out RECT v, int n);
  [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] struct POINT { public int X, Y; }
  [DllImport("user32.dll")] static extern bool GetCursorPos(out POINT p);
  [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int cx, int cy, uint flags);
  const uint NOSIZE = 0x1, NOMOVE = 0x2, NOZORDER = 0x4, NOACTIVATE = 0x10;
  // Mischief (phase 72). The cursor is let go the moment the user moves it.
  public static void Tug(int dx, int ms) {
    POINT start; if (!GetCursorPos(out start)) return;
    int last = start.X, steps = Math.Max(1, ms / 15);
    for (int i = 1; i <= steps; i++) {
      POINT now; if (!GetCursorPos(out now) || Math.Abs(now.X - last) > 4 || Math.Abs(now.Y - start.Y) > 4) return;
      last = start.X + dx * i / steps;
      SetCursorPos(last, start.Y);
      System.Threading.Thread.Sleep(15);
    }
  }
  // A short shake that ends exactly where the window was.
  public static void Nudge(long id, int dx) {
    var h = new IntPtr(id);
    RECT r; if (!IsWindowVisible(h) || IsIconic(h) || IsZoomed(h) || !GetWindowRect(h, out r)) return;
    foreach (int o in new[] { dx, 0, dx / 2, 0 }) {
      SetWindowPos(h, IntPtr.Zero, r.L + o, r.T, 0, 0, NOSIZE | NOZORDER | NOACTIVATE);
      System.Threading.Thread.Sleep(90);
    }
  }
  public static void Behind(long pet, long id) { SetWindowPos(new IntPtr(pet), new IntPtr(id), 0, 0, 0, 0, NOSIZE | NOMOVE | NOACTIVATE); }
  public static void Init() { SetProcessDPIAware(); }
  public static string Json(uint own) {
    var sb = new StringBuilder("[");
    var cls = new StringBuilder(64);
    bool first = true;
    EnumWindows((h, l) => {
      if (!IsWindowVisible(h) || IsIconic(h)) return true;
      int ex = GetWindowLong(h, -20);
      if ((ex & 0x80) != 0 || (ex & 0x08000000) != 0) return true; // tool window, no-activate
      if (GetWindowTextLength(h) == 0) return true;
      uint pid; GetWindowThreadProcessId(h, out pid);
      if (pid == own) return true;
      int cloaked; if (DwmGetWindowAttribute(h, 14, out cloaked, 4) == 0 && cloaked != 0) return true;
      cls.Clear(); GetClassName(h, cls, 64);
      string c = cls.ToString();
      if (c == "Shell_TrayWnd" || c == "Shell_SecondaryTrayWnd" || c == "Progman" || c == "WorkerW") return true;
      RECT r; if (DwmGetWindowAttribute(h, 9, out r, 16) != 0) return true;
      int w = r.R - r.L, hh = r.B - r.T;
      if (w < 120 || hh < 60) return true;
      if (!first) sb.Append(',');
      first = false;
      sb.Append("{\"id\":").Append(h.ToInt64()).Append(",\"x\":").Append(r.L).Append(",\"y\":").Append(r.T)
        .Append(",\"w\":").Append(w).Append(",\"h\":").Append(hh).Append(",\"max\":").Append(IsZoomed(h) ? "true" : "false").Append('}');
      return true;
    }, IntPtr.Zero);
    return sb.Append(']').ToString();
  }
}
'@
[WinList]::Init()

# stdin is read on a background runspace so the loop keeps polling.
$q = New-Object 'System.Collections.Concurrent.ConcurrentQueue[string]'
$rs = [runspacefactory]::CreateRunspace(); $rs.Open()
$reader = [powershell]::Create(); $reader.Runspace = $rs
$null = $reader.AddScript({
  param($queue)
  while ($true) { $l = [Console]::In.ReadLine(); if ($null -eq $l) { break }; $queue.Enqueue($l) }
  $queue.Enqueue('{"c":"quit"}')
}).AddArgument($q)
$null = $reader.BeginInvoke()

$mgr = $null
$mediaOn = $false
$asTask = $null
try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
  $asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -like 'IAsyncOperation*' })[0]
  $x = $asTask.MakeGenericMethod([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]).Invoke($null, @([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()))
  $null = $x.Wait(5000)
  $mgr = $x.Result
} catch { $mgr = $null }

function MediaKind {
  $kind = 'none'
  if (-not $mgr) { return $kind }
  try {
    foreach ($s in $mgr.GetSessions()) {
      $i = $s.GetPlaybackInfo()
      if ([string]$i.PlaybackStatus -ne 'Playing') { continue }
      if ([string]$i.PlaybackType -eq 'Video' -or $s.SourceAppUserModelId -match '${BROWSER_APP_PATTERN}') { return 'video' }
      $kind = 'music'
    }
  } catch { }
  return $kind
}

Emit @{ t = 'ready' }
$hz = 1.0
$lastWins = ''
$lastKind = $null
$nextWins = 0
$nextMedia = 0
$clock = [System.Diagnostics.Stopwatch]::StartNew()
while ($true) {
  $line = $null
  while ($q.TryDequeue([ref]$line)) {
    try { $cmd = $line | ConvertFrom-Json } catch { continue }
    switch ($cmd.c) {
      'hz' { $hz = [double]$cmd.value; $nextWins = 0; $lastWins = '' }
      'media' { $mediaOn = [bool]$cmd.on; $nextMedia = 0; $lastKind = $null }
      'tug' { [WinList]::Tug([int]$cmd.dx, [int]$cmd.ms) }
      'nudge' { [WinList]::Nudge([long]$cmd.id, [int]$cmd.dx) }
      'behind' { [WinList]::Behind([long]$cmd.pet, [long]$cmd.id) }
      'quit' { [Environment]::Exit(0) }
    }
  }
  $now = $clock.ElapsedMilliseconds
  if ($hz -gt 0 -and $now -ge $nextWins) {
    $nextWins = $now + [int](1000 / $hz)
    $json = [WinList]::Json([uint32]$ownPid)
    if ($json -ne $lastWins) { $lastWins = $json; [Console]::Out.WriteLine('{"t":"wins","list":' + $json + '}'); [Console]::Out.Flush() }
  }
  if ($mediaOn -and $now -ge $nextMedia) {
    $nextMedia = $now + 2000
    $k = MediaKind
    if ($k -ne $lastKind) { $lastKind = $k; Emit @{ t = 'media'; kind = $k } }
  }
  Start-Sleep -Milliseconds 40
}
`

export const encodedHostScript = (ownPid: number): string => Buffer.from(hostScript(ownPid), 'utf16le').toString('base64')
