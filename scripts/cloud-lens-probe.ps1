param([switch]$AcceptLicense)
$ErrorActionPreference = 'Stop'
if (-not $AcceptLicense) { throw 'Explicit license acceptance is required.' }
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_OS -ne 'Windows') { throw 'Run only on the authorized temporary Windows cloud runner.' }

$probeRoot = Join-Path $env:RUNNER_TEMP 'lookbom-lensstudio-probe'
[void](New-Item -ItemType Directory -Path $probeRoot -Force)
$installerPath = Join-Path $probeRoot 'Lens_Studio_setup.exe'
$extractRoot = Join-Path $probeRoot 'extracted'
[void](New-Item -ItemType Directory -Path $extractRoot -Force)

$payload = @{ eula = $true; platform = 'WINDOWS'; version = '5.26.0'; locale = 'en-US'; country = 'KR' } | ConvertTo-Json -Compress
$metadata = Invoke-RestMethod -Uri 'https://lensstudio.com/_api/ls-download' -Method Post -ContentType 'application/json' -Headers @{ Origin = 'https://lensstudio.com' } -Body $payload
$downloadUri = [Uri]$metadata.url
if ($downloadUri.Scheme -ne 'https' -or $downloadUri.Host -ne 'storage.googleapis.com' -or -not $downloadUri.AbsolutePath.StartsWith('/binary-releases-prod/')) { throw 'Unexpected official installer origin.' }
Write-Output 'Downloading the official installer to the temporary cloud runner. No local PC installation.'
try { Invoke-WebRequest -Uri $downloadUri.AbsoluteUri -OutFile $installerPath } catch { throw 'Official installer download failed; temporary URL details suppressed.' }
Write-Output ('Installer bytes: ' + (Get-Item -LiteralPath $installerPath).Length)
$signature = Get-AuthenticodeSignature -LiteralPath $installerPath
Write-Output ('Installer signature: ' + $signature.Status)
Write-Output ('Installer publisher: ' + $signature.SignerCertificate.Subject)
if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch 'Snap(?:,)? Inc') { throw 'Installer signature or publisher did not match Snap.' }

$sevenZip = (Get-Command 7z -ErrorAction SilentlyContinue).Source
if (-not $sevenZip) { $sevenZip = Join-Path ${env:ProgramFiles} '7-Zip/7z.exe' }
if (-not (Test-Path -LiteralPath $sevenZip)) { throw 'The hosted runner has no 7-Zip extractor.' }
$listing = & $sevenZip l $installerPath
if ($LASTEXITCODE -ne 0) { throw 'Official installer archive could not be inspected.' }
Write-Output 'Official installer archive metadata:'
$listing | Select-Object -First 45 | Write-Output
& $sevenZip x -y ('-o' + $extractRoot) $installerPath | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Official installer extraction failed.' }

$executables = @(Get-ChildItem -LiteralPath $extractRoot -File -Recurse | Where-Object { $_.Name -in @('Lens Studio.exe', 'LensStudio.exe') })
Write-Output ('Lens Studio executable candidates: ' + $executables.Count)
$executables | ForEach-Object { Write-Output $_.FullName.Substring($probeRoot.Length) }
if ($executables.Count -eq 0 -and ($listing -join "`n") -match 'Inno Setup') {
  $installRoot = Join-Path $probeRoot 'installed'
  $installLog = Join-Path $probeRoot 'installer.log'
  Write-Output 'The signed official package is Inno Setup; installing into the temporary cloud runner only.'
  $installArgs = @('/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART', '/SP-', ('/DIR="' + $installRoot + '"'), ('/LOG="' + $installLog + '"'))
  $setup = Start-Process -FilePath $installerPath -ArgumentList $installArgs -WindowStyle Hidden -PassThru
  if (-not $setup.WaitForExit(600000)) { $setup.Kill($true); throw 'Temporary cloud installer timed out.' }
  Write-Output ('Temporary installer exit code: ' + $setup.ExitCode)
  if ($setup.ExitCode -notin @(0, 3010)) { throw 'The official cloud installer did not finish successfully.' }
  $executables = @(Get-ChildItem -LiteralPath $installRoot -File -Recurse | Where-Object { $_.Name -in @('Lens Studio.exe', 'LensStudio.exe') })
  Write-Output ('Installed Lens Studio executable candidates: ' + $executables.Count)
  $executables | ForEach-Object { Write-Output $_.FullName.Substring($probeRoot.Length) }
}
if ($executables.Count -ne 1) { throw 'One verified Lens Studio executable is required before running a probe.' }
$studio = $executables[0].FullName

function Invoke-StudioProbe([string]$Label, [string[]]$StudioArgs) {
  $stdoutPath = Join-Path $probeRoot ($Label + '-stdout.txt')
  $stderrPath = Join-Path $probeRoot ($Label + '-stderr.txt')
  $studioLogPath = Join-Path $probeRoot ($Label + '-studio.txt')
  $StudioArgs = @($StudioArgs) + @('--log-file', ('"' + $studioLogPath + '"'))
  Write-Host ('Probe arguments: ' + ($StudioArgs -join ' '))
  $process = Start-Process -FilePath $studio -ArgumentList $StudioArgs -WorkingDirectory (Split-Path -Parent $studio) -WindowStyle Hidden -RedirectStandardOutput $stdoutPath -RedirectStandardError $stderrPath -PassThru
  if (-not $process.WaitForExit(30000)) {
    $process.Kill($true)
    Write-Host 'Probe timed out after 30 seconds; terminated this probe process tree.'
  } else { Write-Host ('Probe exit code: ' + $process.ExitCode) }
  $stdout = if (Test-Path -LiteralPath $stdoutPath) { Get-Content -LiteralPath $stdoutPath -Raw } else { '' }
  $stderr = if (Test-Path -LiteralPath $stderrPath) { Get-Content -LiteralPath $stderrPath -Raw } else { '' }
  Write-Host 'STDOUT:'
  if ($stdout) { Write-Host $stdout.Substring(0, [Math]::Min(18000, $stdout.Length)) }
  Write-Host 'STDERR:'
  if ($stderr) { Write-Host $stderr.Substring(0, [Math]::Min(6000, $stderr.Length)) }
  if (Test-Path -LiteralPath $studioLogPath) {
    Write-Host 'Selected Studio diagnostics:'
    Get-Content -LiteralPath $studioLogPath -Tail 100 | Where-Object { $_ -match 'command|error|fail|config|plugin|OpenGL|graphics' } | ForEach-Object {
      $safeLine = $_ -replace 'https://[^\s?]+\?[^\s]+', '[URL query omitted]' -replace '[A-Za-z0-9_.~-]{100,}', '[LONG VALUE OMITTED]'
      Write-Host $safeLine
    }
  }
  return @{ stdout = $stdout; stderr = $stderr }
}
$help = Invoke-StudioProbe -Label 'help' -StudioArgs @('--help')
if ($help.stdout -match '--exec') {
  [void](Invoke-StudioProbe -Label 'export-options' -StudioArgs @('--exec', 'export-lens', '--help'))
  [void](Invoke-StudioProbe -Label 'export-string-options' -StudioArgs @('--exec', '"export-lens --help"'))
  [void](Invoke-StudioProbe -Label 'dump-options' -StudioArgs @('--dump', 'true', '--with-gui', 'false'))
}
Write-Output 'Installed plugin/configuration directory names:'
Get-ChildItem -LiteralPath (Split-Path -Parent $studio) -Directory | Select-Object -ExpandProperty Name | Write-Output
Write-Output 'Installed configuration template paths:'
Get-ChildItem -LiteralPath (Split-Path -Parent $studio) -File -Recurse -Filter '*config*.json' | Select-Object -First 20 | ForEach-Object { Write-Output $_.FullName.Substring($probeRoot.Length) }
Write-Output 'Capability probe finished. This does not certify a built or published Camera Kit Lens.'
