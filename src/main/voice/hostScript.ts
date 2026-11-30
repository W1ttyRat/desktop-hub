/**
 * The PowerShell program behind voice: Windows' built-in System.Speech, offline, no dependencies.
 * Speech-to-text = dictation grammar on the default microphone; text-to-speech = SpeechSynthesizer,
 * whose VisemeReached events drive the mascot's mouth. Protocol: JSON lines (see `HostCommand`/`HostEvent`
 * in src/shared/voice/voice.ts). Text never goes into code: it arrives base64-encoded.
 * It is passed as `-EncodedCommand`, so no script file and no execution-policy problems when packaged.
 */
export const HOST_SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
$enc = New-Object System.Text.UTF8Encoding $false
[Console]::OutputEncoding = $enc
[Console]::InputEncoding = $enc
Add-Type -AssemblyName System.Speech

function Emit($o) { [Console]::Out.WriteLine(($o | ConvertTo-Json -Compress)); [Console]::Out.Flush() }
function Fail($m) { Emit @{ t = 'error'; message = [string]$m } }

# stdin is read on a background runspace so the main loop can keep pumping speech events.
$q = New-Object 'System.Collections.Concurrent.ConcurrentQueue[string]'
$rs = [runspacefactory]::CreateRunspace(); $rs.Open()
$reader = [powershell]::Create(); $reader.Runspace = $rs
$null = $reader.AddScript({
  param($queue)
  while ($true) { $l = [Console]::In.ReadLine(); if ($null -eq $l) { break }; $queue.Enqueue($l) }
  $queue.Enqueue('{"c":"quit"}')
}).AddArgument($q)
$null = $reader.BeginInvoke()

$syn = New-Object System.Speech.Synthesis.SpeechSynthesizer
$null = Register-ObjectEvent $syn VisemeReached -SourceIdentifier vis
$null = Register-ObjectEvent $syn SpeakCompleted -SourceIdentifier spk
$script:prompt = $null
$script:player = $null

function StopPlayer { if ($script:player) { $script:player.Stop(); $script:player.Dispose(); $script:player = $null } }

$rec = $null
try {
  $rec = New-Object System.Speech.Recognition.SpeechRecognitionEngine ([System.Globalization.CultureInfo]'en-US')
  $rec.LoadGrammar((New-Object System.Speech.Recognition.DictationGrammar))
  $null = Register-ObjectEvent $rec SpeechRecognized -SourceIdentifier rec
  $null = Register-ObjectEvent $rec RecognizeCompleted -SourceIdentifier recdone
} catch { $rec = $null; Fail ('No speech recognizer: ' + $_.Exception.Message) }
$script:heard = New-Object System.Collections.Generic.List[string]
$script:listening = $false

Emit @{ t = 'ready'; recognizer = [bool]$rec }

function Handle($cmd) {
  switch ($cmd.c) {
    'listen-start' {
      if (-not $rec) { Fail 'Speech recognition is not available on this PC.'; return }
      if ($script:listening) { return }
      $script:heard.Clear()
      $rec.SetInputToDefaultAudioDevice()
      $rec.RecognizeAsync([System.Speech.Recognition.RecognizeMode]::Multiple)
      $script:listening = $true
      Emit @{ t = 'listening' }
    }
    'listen-stop' {
      if ($script:listening) { $rec.RecognizeAsyncStop() }
    }
    'wav-listen' {
      if (-not $rec) { Fail 'Speech recognition is not available on this PC.'; return }
      $script:heard.Clear()
      $rec.SetInputToWaveFile([string]$cmd.path)
      $rec.RecognizeAsync([System.Speech.Recognition.RecognizeMode]::Multiple)
      $script:listening = $true
    }
    'speak' {
      $text = [System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([string]$cmd.b64))
      StopPlayer
      $syn.SpeakAsyncCancelAll()
      if ($cmd.voices) {
        $picked = $false
        $have = @($syn.GetInstalledVoices() | Where-Object { $_.Enabled } | ForEach-Object { $_.VoiceInfo.Name })
        foreach ($n in @($cmd.voices)) { if ($have -contains $n) { $syn.SelectVoice($n); $picked = $true; break } }
        if (-not $picked) { try { $syn.SelectVoiceByHints([System.Speech.Synthesis.VoiceGender]::Female) } catch {} }
      }
      if ($cmd.ssml) { $script:prompt = $syn.SpeakSsmlAsync($text) } else { $script:prompt = $syn.SpeakAsync($text) }
      Emit @{ t = 'speak-start' }
    }
    'play' {
      StopPlayer
      $script:player = New-Object System.Media.SoundPlayer ([string]$cmd.path)
      $script:player.Load()
      $script:player.Play()
      Emit @{ t = 'play-start' }
    }
    'stop-speak' {
      StopPlayer
      if ($script:prompt) { $script:prompt = $null; $syn.SpeakAsyncCancelAll(); Emit @{ t = 'speak-end' } }
    }
    'wav-synth' {
      $text = [System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([string]$cmd.b64))
      $w = New-Object System.Speech.Synthesis.SpeechSynthesizer
      $w.SetOutputToWaveFile([string]$cmd.path)
      $w.Speak($text + ' ')
      $w.Dispose()
      Emit @{ t = 'wav-done' }
    }
    'quit' { $script:quit = $true }
  }
}

function Pump($e) {
  switch ($e.SourceIdentifier) {
    'vis' {
      if ($script:prompt) {
        $a = $e.SourceEventArgs
        Emit @{ t = 'viseme'; id = [int]$a.Viseme; ms = [int]$a.Duration.TotalMilliseconds }
      }
    }
    'spk' {
      if ($script:prompt -and $e.SourceEventArgs.Prompt -eq $script:prompt) { $script:prompt = $null; Emit @{ t = 'speak-end' } }
    }
    'rec' { $script:heard.Add($e.SourceEventArgs.Result.Text) }
    'recdone' {
      $script:listening = $false
      try { $rec.SetInputToNull() } catch {}
      Emit @{ t = 'heard'; text = ($script:heard -join ' ') }
    }
  }
}

$script:quit = $false
while (-not $script:quit) {
  $line = $null
  while ($q.TryDequeue([ref]$line)) {
    try { Handle ($line | ConvertFrom-Json) } catch { Fail $_.Exception.Message }
    $line = $null
  }
  foreach ($e in @(Get-Event)) {
    try { Pump $e } catch { Fail $_.Exception.Message }
    Remove-Event -EventIdentifier $e.EventIdentifier -ErrorAction SilentlyContinue
  }
  Start-Sleep -Milliseconds 8
}
`

/** `-EncodedCommand` wants base64 of UTF-16LE. */
export function encodedHostScript(script: string = HOST_SCRIPT): string {
  return Buffer.from(script, 'utf16le').toString('base64')
}
