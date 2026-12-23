<#
.SYNOPSIS
  Completes Android project scaffolding, configures manifest permissions & icons,
  runs Flutter static analysis + widget tests, and builds Debug & Release APKs
  once C:\Users\dines\flutter\bin\flutter.bat is ready.
#>
$ErrorActionPreference = "Stop"
$flutter = "C:\Users\dines\flutter\bin\flutter.bat"
if (-not (Test-Path $flutter)) {
  throw "Flutter SDK not found at $flutter"
}

$env:Path = "C:\Users\dines\flutter\bin;$env:Path"
$env:JAVA_HOME = "C:\Program Files\Microsoft\jdk-17.0.21.103-hotspot"
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:ANDROID_SDK_ROOT = "$env:LOCALAPPDATA\Android\Sdk"
$env:GRADLE_OPTS = "-Djava.net.preferIPv4Stack=true"

$proj = "C:\Users\dines\.gemini\antigravity\scratch\heritage-pulse\mobile_flutter"
Set-Location $proj

$hasGradle = (Test-Path "$proj\android\app\build.gradle") -or (Test-Path "$proj\android\app\build.gradle.kts")
if (-not $hasGradle) {
  & $flutter create . --org com.heritagepulse --project-name heritage_pulse_mobile --platforms android
}

# Ensure IPv4 stack in android/gradle.properties for restricted networks
$gradleProps = "$proj\android\gradle.properties"
if (Test-Path $gradleProps) {
  $gp = Get-Content $gradleProps -Raw
  if ($gp -notmatch "preferIPv4Stack") {
    Add-Content -Path $gradleProps -Value "`nsystemProp.java.net.preferIPv4Stack=true"
  }
}

# Ensure AndroidManifest.xml has required HeritagePulse permissions, cleartext LAN support & sms/maps queries
$manifestPath = "$proj\android\app\src\main\AndroidManifest.xml"
if (Test-Path $manifestPath) {
  $m = Get-Content $manifestPath -Raw
  $permsBlock = @"
    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.CAMERA" />
    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
    <uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30" />
    <uses-permission android:name="android.permission.BLUETOOTH_ADMIN" android:maxSdkVersion="30" />
    <uses-permission android:name="android.permission.BLUETOOTH_SCAN" />
    <uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />
"@
  if ($m -notmatch "android.permission.BLUETOOTH_SCAN") {
    $m = $m -replace '(<manifest[^>]*>)', "`$1`n$permsBlock"
  }
  if ($m -notmatch "usesCleartextTraffic") {
    $m = $m -replace '(<application\b)', '$1 android:usesCleartextTraffic="true"'
  }
  $m = $m -replace 'android:label="[^"]*"', 'android:label="HeritagePulse"'
  if ($m -notmatch '<scheme android:scheme="sms"' -or $m -notmatch '<scheme android:scheme="tel"') {
    $queriesBlock = @"
    <queries>
        <intent><action android:name="android.intent.action.PROCESS_TEXT"/><data android:mimeType="text/plain"/></intent>
        <intent><action android:name="android.intent.action.VIEW"/><data android:scheme="sms"/></intent>
        <intent><action android:name="android.intent.action.DIAL"/><data android:scheme="tel"/></intent>
        <intent><action android:name="android.intent.action.VIEW"/><data android:scheme="tel"/></intent>
        <intent><action android:name="android.intent.action.VIEW"/><data android:scheme="https"/></intent>
        <intent><action android:name="android.intent.action.VIEW"/><data android:scheme="geo"/></intent>
        <intent><action android:name="android.intent.action.VIEW"/><data android:scheme="google.navigation"/></intent>
    </queries>
"@
    if ($m -match '<queries>[\s\S]*?</queries>') {
      $m = $m -replace '<queries>[\s\S]*?</queries>', $queriesBlock.Trim()
    } else {
      $m = $m -replace '</manifest>', "$queriesBlock`n</manifest>"
    }
  }
  Set-Content -Path $manifestPath -Value $m -Encoding UTF8
}

# Generate branded HeritagePulse launcher icons inside mobile_flutter Android res
$assetScript = "C:\Users\dines\.gemini\antigravity\scratch\heritage-pulse\scripts\generate_android_assets.ps1"
if (Test-Path $assetScript) {
  & $assetScript -TargetResDir "$proj\android\app\src\main\res"
}

& $flutter pub get
& $flutter analyze
& $flutter test
& $flutter build apk --debug
& $flutter build apk --release
Write-Output "Built Debug & Release APKs in $proj\build\app\outputs\flutter-apk\"
Get-ChildItem "$proj\build\app\outputs\flutter-apk\*.apk" | Select-Object Name, Length, LastWriteTime
