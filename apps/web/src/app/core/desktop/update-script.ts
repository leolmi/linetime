/**
 * Installer di un aggiornamento (Windows PowerShell 5.1), scritto nella cartella temporanea e
 * avviato dall'app appena prima di chiudersi. Legge le impostazioni dal JSON passato con -Config.
 * Solo ASCII: PowerShell 5.1 legge uno script senza BOM nella code page ANSI (i testi tradotti
 * arrivano dal JSON, letto come UTF-8).
 *
 * Controlla il pacchetto (scaricato dall'app), attende che tutte le finestre dell'app siano chiuse,
 * rinomina i file da sostituire in *.<stamp>.old, copia i nuovi, scrive il marcatore
 * linetime-update.json e avvia la nuova versione, che toglie marcatore e file vecchi
 * (UpdateService.startup). Se qualcosa fallisce, o la nuova versione esce senza togliere il
 * marcatore, rimette i file vecchi e riavvia la versione precedente.
 */
export const UPDATE_SCRIPT = String.raw`
param([Parameter(Mandatory = $true)][string]$Config)
$ErrorActionPreference = 'Stop'
$cfg = Get-Content -Raw -Encoding UTF8 -LiteralPath $Config | ConvertFrom-Json
$work = Split-Path -Parent $Config
Start-Transcript -LiteralPath (Join-Path $work 'update.log') -Force | Out-Null
Add-Type -AssemblyName System.Windows.Forms

$appDir = $cfg.appDir
$exe = Join-Path $appDir $cfg.exe
$exeName = [IO.Path]::GetFileNameWithoutExtension($cfg.exe)
$marker = Join-Path $appDir 'linetime-update.json'
$replaced = New-Object System.Collections.ArrayList
$added = New-Object System.Collections.ArrayList

function Ask($text, $buttons, $icon) {
  [System.Windows.Forms.MessageBox]::Show($text, $cfg.title, $buttons, $icon)
}

function Others {
  @(Get-Process -Name $exeName -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $exe })
}

function Restore {
  foreach ($path in $added) { Remove-Item -LiteralPath $path -Force -ErrorAction SilentlyContinue }
  foreach ($item in $replaced) {
    Remove-Item -LiteralPath $item.target -Force -ErrorAction SilentlyContinue
    Move-Item -LiteralPath $item.backup -Destination $item.target -Force
  }
}

try {
  $zip = $cfg.zip
  $hash = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash
  if ($hash -ne $cfg.sha256) { throw "checksum mismatch of the downloaded package" }

  Wait-Process -Id $cfg.pid -Timeout 60 -ErrorAction SilentlyContinue
  while ((Others).Count -gt 0) {
    $choice = Ask $cfg.waitOthers 'YesNoCancel' 'Warning'
    if ($choice -eq 'Cancel') {
      Start-Process -FilePath $exe -WorkingDirectory $appDir
      exit 0
    }
    if ($choice -eq 'No') { Others | Stop-Process -Force }
    for ($i = 0; $i -lt 20 -and (Others).Count -gt 0; $i++) { Start-Sleep -Milliseconds 500 }
  }

  $staging = Join-Path $work 'package'
  if (Test-Path -LiteralPath $staging) { Remove-Item -LiteralPath $staging -Recurse -Force }
  Expand-Archive -LiteralPath $zip -DestinationPath $staging -Force
  $stamp = Get-Date -Format 'yyyyMMddHHmmss'
  foreach ($file in Get-ChildItem -LiteralPath $staging -Recurse -File) {
    $target = Join-Path $appDir $file.FullName.Substring($staging.Length + 1)
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $target) | Out-Null
    if (Test-Path -LiteralPath $target) {
      $backup = "$target.$stamp.old"
      Move-Item -LiteralPath $target -Destination $backup -Force
      [void]$replaced.Add(@{ target = $target; backup = $backup })
    } else {
      [void]$added.Add($target)
    }
    Copy-Item -LiteralPath $file.FullName -Destination $target -Force
    Unblock-File -LiteralPath $target
  }

  [IO.File]::WriteAllText($marker, (@{ from = $cfg.from; to = $cfg.to } | ConvertTo-Json))
  $proc = Start-Process -FilePath $exe -WorkingDirectory $appDir -PassThru
  $deadline = (Get-Date).AddSeconds(60)
  while ((Test-Path -LiteralPath $marker) -and -not $proc.HasExited -and (Get-Date) -lt $deadline) {
    Start-Sleep -Milliseconds 500
  }
  if ((Test-Path -LiteralPath $marker) -and $proc.HasExited) { throw "the new version did not start" }
} catch {
  $message = $_.Exception.Message
  Write-Output "update failed: $message"
  Restore
  Remove-Item -LiteralPath $marker -Force -ErrorAction SilentlyContinue
  Ask $cfg.failed.Replace('{message}', $message) 'OK' 'Error' | Out-Null
  Start-Process -FilePath $exe -WorkingDirectory $appDir
}
Stop-Transcript | Out-Null
`;
