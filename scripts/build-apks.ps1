# Builds signed APKs for 64-bit and 32-bit ARM phones into .\release (no phone needed).
$ErrorActionPreference = 'Stop'

function Invoke-CheckedCommand {
    param(
        [Parameter(Mandatory = $true)][string]$Command,
        [Parameter(Mandatory = $true)][string[]]$Arguments
    )

    & $Command @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "Command failed with exit code ${LASTEXITCODE}: $Command"
    }
}

$sdk = $env:ANDROID_HOME
if (-not $sdk) { $sdk = $env:ANDROID_SDK_ROOT }
if (-not $sdk) { $sdk = 'D:\Android\Sdk' }

$java = $env:JAVA_HOME
if (-not $java) { $java = 'D:\JDK' }

if (-not (Test-Path (Join-Path $java 'bin\java.exe'))) {
    throw "Java 17 was not found under '$java'. Set JAVA_HOME to your JDK folder."
}
if (-not (Test-Path $sdk)) {
    throw "Android SDK was not found at '$sdk'. Set ANDROID_HOME to your SDK folder."
}

if (-not $env:NDK_HOME -or -not (Test-Path $env:NDK_HOME)) {
    $ndk = Get-ChildItem (Join-Path $sdk 'ndk') -Directory -ErrorAction SilentlyContinue |
        Sort-Object Name -Descending |
        Select-Object -First 1
    if (-not $ndk) {
        throw "No Android NDK was found under '$sdk\ndk'. Install NDK (Side by side)."
    }
    $env:NDK_HOME = $ndk.FullName
}

$env:JAVA_HOME = $java
$env:ANDROID_HOME = $sdk
$env:Path = "$java\bin;$sdk\platform-tools;$env:Path"

$buildTools = Get-ChildItem (Join-Path $sdk 'build-tools') -Directory -ErrorAction SilentlyContinue |
    Where-Object {
        $_.Name -match '^\d+(\.\d+){1,3}$' -and
        (Test-Path (Join-Path $_.FullName 'apksigner.bat')) -and
        (Test-Path (Join-Path $_.FullName 'zipalign.exe'))
    } |
    Sort-Object { [version]$_.Name } -Descending |
    Select-Object -First 1
if (-not $buildTools) {
    throw "Android Build-Tools with apksigner and zipalign were not found under '$sdk\build-tools'."
}
$zipalign = Join-Path $buildTools.FullName 'zipalign.exe'
$apksigner = Join-Path $buildTools.FullName 'apksigner.bat'

$keystore = Join-Path $env:USERPROFILE '.android\debug.keystore'
if (-not (Test-Path $keystore)) {
    throw "Signing key not found at '$keystore'. Run 'npm run android:install' once to create it."
}

$root = Split-Path $PSScriptRoot
Set-Location $root
$version = (Get-Content (Join-Path $root 'src-tauri\tauri.conf.json') -Raw | ConvertFrom-Json).version
$release = Join-Path $root 'release'
New-Item -ItemType Directory -Force $release | Out-Null

Invoke-CheckedCommand 'rustup' @('target', 'add', 'aarch64-linux-android', 'armv7-linux-androideabi')

$unsigned = Join-Path $root 'src-tauri\gen\android\app\build\outputs\apk\universal\release\app-universal-release-unsigned.apk'
$targets = [ordered]@{ aarch64 = 'arm64'; armv7 = 'armv7' }

foreach ($target in $targets.Keys) {
    Write-Host "Building $($targets[$target])..."
    # Remove the previous output so an old APK can never be signed by mistake.
    if (Test-Path $unsigned) { Remove-Item -LiteralPath $unsigned }
    Invoke-CheckedCommand 'npx.cmd' @('tauri', 'android', 'build', '--apk', '--target', $target)
    if (-not (Test-Path $unsigned)) {
        throw "Tauri finished without producing the expected APK: $unsigned"
    }

    $aligned = Join-Path $env:TEMP "pipsprout-$target-aligned.apk"
    $signed = Join-Path $release "pipsprout-$version-$($targets[$target]).apk"
    Invoke-CheckedCommand $zipalign @('-f', '4', $unsigned, $aligned)
    Invoke-CheckedCommand $apksigner @(
        'sign', '--ks', $keystore, '--ks-key-alias', 'androiddebugkey',
        '--ks-pass', 'pass:android', '--key-pass', 'pass:android',
        '--out', $signed, $aligned
    )
    Invoke-CheckedCommand $apksigner @('verify', $signed)
    Remove-Item -LiteralPath $aligned
    Write-Host "Created: $signed"
}
