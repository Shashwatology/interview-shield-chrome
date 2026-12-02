$ErrorActionPreference = 'Stop'
$dir = Join-Path $env:LOCALAPPDATA 'Tayo\InterviewShield'
$manifest = Join-Path $dir 'org.tayo.interview_shield.json'
$key = 'HKCU:\Software\Google\Chrome\NativeMessagingHosts\org.tayo.interview_shield'
if ((Test-Path -LiteralPath $key) -and ((Get-Item -LiteralPath $key).GetValue('') -eq $manifest)) {
    Remove-Item -LiteralPath $key
}
foreach ($file in @($manifest, (Join-Path $dir 'InterviewShield.exe'))) {
    if (Test-Path -LiteralPath $file) { Remove-Item -LiteralPath $file }
}
Write-Output 'Companion removed.'
