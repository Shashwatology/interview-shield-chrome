[CmdletBinding()]
param([switch]$BuildOnly)
$ErrorActionPreference = 'Stop'
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (!(Test-Path -LiteralPath $compiler)) { $compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319\csc.exe' }
$buildDir = Join-Path $PSScriptRoot 'build'
New-Item -ItemType Directory -Force -Path $buildDir | Out-Null
$binary = Join-Path $buildDir 'InterviewShield.exe'
& $compiler /nologo /optimize+ /target:exe "/out:$binary" /reference:System.Web.Extensions.dll (Join-Path $PSScriptRoot 'Checker.cs')
if ($LASTEXITCODE -ne 0) { throw 'Windows checker build failed.' }
& $binary --self-test
if ($LASTEXITCODE -ne 0) { throw 'Checker self-test failed.' }
if ($BuildOnly) { Write-Output 'Windows checker built. Fixture self-test passed.'; return }
$installDir = Join-Path $env:LOCALAPPDATA 'Tayo\InterviewShield'
New-Item -ItemType Directory -Path $installDir -Force | Out-Null
$installed = Join-Path $installDir 'InterviewShield.exe'
Copy-Item -LiteralPath $binary -Destination $installed -Force
$manifest = Join-Path $installDir 'org.tayo.interview_shield.json'
$definition = [ordered]@{
    name='org.tayo.interview_shield'; description='Interview Shield consented Windows app-name check'
    path=$installed; type='stdio'; allowed_origins=@('chrome-extension://ghdobfekknpcfipemlinhihkpmgkafki/')
}
[IO.File]::WriteAllText($manifest, ($definition | ConvertTo-Json), (New-Object Text.UTF8Encoding($false)))
$key = 'HKCU:\Software\Google\Chrome\NativeMessagingHosts\org.tayo.interview_shield'
New-Item -Force -Path $key | Out-Null
Set-Item -LiteralPath $key -Value $manifest
Write-Output 'Companion registered for this Windows user. Choose Include Windows apps in the extension to use it.'
