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
if (-not $sdk) {
    $sdk = $env:ANDROID_SDK_ROOT
}
if (-not $sdk) {
    $sdk = 'D:\Android\Sdk'
}

$java = $env:JAVA_HOME
if (-not $java) {
    $java = 'D:\JDK'
}

if (-not (Test-Path (Join-Path $java 'bin\java.exe'))) {
    throw "Java 17 was not found under '$java'. Set JAVA_HOME to your JDK folder."
}
if (-not (Test-Path $sdk)) {
    throw "Android SDK was not found at '$sdk'. Set ANDROID_HOME to your SDK folder."
}

$adb = Join-Path $sdk 'platform-tools\adb.exe'
$ndkRoot = Join-Path $sdk 'ndk'
if (-not (Test-Path $adb)) {
    throw "ADB was not found at '$adb'. Install Android SDK Platform-Tools."
}

if (-not $env:NDK_HOME -or -not (Test-Path $env:NDK_HOME)) {
    $ndk = Get-ChildItem $ndkRoot -Directory -ErrorAction SilentlyContinue |
        Sort-Object Name -Descending |
        Select-Object -First 1
    if (-not $ndk) {
        throw "No Android NDK was found under '$ndkRoot'. Install NDK (Side by side)."
    }
    $env:NDK_HOME = $ndk.FullName
}

$env:JAVA_HOME = $java
$env:ANDROID_HOME = $sdk
$env:Path = "$java\bin;$sdk\platform-tools;$env:Path"

# @() wraps the whole pipeline so a single device stays an array
$deviceLines = @(& $adb devices | Where-Object { $_ -match '^\s*\S+\s+device\s*$' })
if ($deviceLines.Count -eq 0) {
    throw 'No authorized Android device found. Connect and unlock your phone, then approve USB debugging.'
}
if ($deviceLines.Count -gt 1) {
    throw 'More than one Android device is connected. Disconnect extras and retry.'
}

$serial = ($deviceLines[0].Trim() -split '\s+')[0]
$env:ANDROID_SERIAL = $serial
# Quoting turns empty output into an empty string, so .Trim() cannot fail on null
$abis = "$(& $adb shell getprop ro.product.cpu.abilist)".Trim()
if ($LASTEXITCODE -ne 0 -or -not $abis) {
    throw "Could not read the connected device ABI list: $serial"
}

if ($abis -match 'arm64-v8a') {
    $target = 'aarch64'
} elseif ($abis -match 'armeabi-v7a') {
    $target = 'armv7'
} elseif ($abis -match 'x86_64') {
    $target = 'x86_64'
} elseif ($abis -match '(^|,)x86(,|$)') {
    $target = 'i686'
} else {
    throw "Unsupported device ABI list '$abis'."
}

Write-Host "Building for $serial ($abis) using target $target..."
Invoke-CheckedCommand 'npx.cmd' @('tauri', 'android', 'build', '--apk', '--target', $target)

$apk = Join-Path $PSScriptRoot "..\src-tauri\gen\android\app\build\outputs\apk\universal\release\app-universal-release-unsigned.apk"
$apk = [System.IO.Path]::GetFullPath($apk)
if (-not (Test-Path $apk)) {
    throw "Tauri finished without producing the expected APK: $apk"
}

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

$keystore = Join-Path $env:USERPROFILE '.android\debug.keystore'
if (-not (Test-Path $keystore)) {
    $keystoreDirectory = Split-Path $keystore
    New-Item -ItemType Directory -Force $keystoreDirectory | Out-Null
    $keytool = Join-Path $java 'bin\keytool.exe'
    Invoke-CheckedCommand $keytool @(
        '-genkeypair', '-keystore', $keystore, '-storepass', 'android',
        '-alias', 'androiddebugkey', '-keypass', 'android',
        '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000',
        '-dname', 'CN=Android Debug,O=Android,C=US'
    )
}

$output = Split-Path $apk
$aligned = Join-Path $env:TEMP ("pipsprout-$target-aligned-$([guid]::NewGuid().ToString('N')).apk")
$signed = Join-Path $output "pipsprout-$target-release-signed.apk"
$zipalign = Join-Path $buildTools.FullName 'zipalign.exe'
$apksigner = Join-Path $buildTools.FullName 'apksigner.bat'

try {
    Invoke-CheckedCommand $zipalign @('-f', '4', $apk, $aligned)
    Invoke-CheckedCommand $apksigner @(
        'sign', '--ks', $keystore, '--ks-key-alias', 'androiddebugkey',
        '--ks-pass', 'pass:android', '--key-pass', 'pass:android',
        '--out', $signed, $aligned
    )
    Invoke-CheckedCommand $apksigner @('verify', '--verbose', $signed)
    Invoke-CheckedCommand $adb @('install', '-r', $signed)
} finally {
    if (Test-Path $aligned) {
        Remove-Item -LiteralPath $aligned
    }
}

Write-Host "Installed successfully: $signed"