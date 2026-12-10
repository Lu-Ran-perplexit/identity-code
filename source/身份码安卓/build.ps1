param(
    [string]$SdkRoot = $env:ANDROID_HOME,
    [string]$JdkRoot = $env:JAVA_HOME,
    [string]$OutputApk = (Join-Path $PSScriptRoot '身份码-1.0.0.apk')
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
if (-not $SdkRoot -or -not $JdkRoot) { throw '请指定 -SdkRoot（Android SDK 35）和 -JdkRoot（JDK 17）。' }

function Invoke-Tool([string]$Exe, [string[]]$Arguments) {
    & $Exe @Arguments
    if ($LASTEXITCODE -ne 0) { throw "构建命令失败 ($LASTEXITCODE): $Exe" }
}

function Assert-Entry([IO.Compression.ZipArchiveEntry]$Entry, [string]$Path) {
    if ($null -eq $Entry) { throw "APK 缺少 $Path" }
    $stream = $Entry.Open()
    $hash = [Security.Cryptography.SHA256]::Create()
    try { $digest = [BitConverter]::ToString($hash.ComputeHash($stream)).Replace('-', '') }
    finally { $hash.Dispose(); $stream.Dispose() }
    if ($digest -ne (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash) {
        throw "APK 与定稿源文件内容不同: $Path"
    }
}

Add-Type -AssemblyName System.IO.Compression.FileSystem
$tools = Join-Path $SdkRoot 'build-tools/35.0.0'
$platform = Join-Path $SdkRoot 'platforms/android-35/android.jar'
$java = Join-Path $JdkRoot 'bin/java.exe'
$javac = Join-Path $JdkRoot 'bin/javac.exe'
$keytool = Join-Path $JdkRoot 'bin/keytool.exe'
$aapt = Join-Path $tools 'aapt2.exe'
$align = Join-Path $tools 'zipalign.exe'
$signer = Join-Path $tools 'lib/apksigner.jar'
$d8 = Join-Path $tools 'lib/d8.jar'
$source = Join-Path $PSScriptRoot 'app/src/main'
$project = Split-Path -Parent $PSScriptRoot
$preview = Join-Path $project '身份码动效/身份码-动效预览.html'
$icon = Join-Path $project '设计稿/身份码-彩色蜡笔图标.png'
foreach ($path in @($platform,$java,$javac,$keytool,$aapt,$align,$signer,$d8,$preview,$icon)) {
    if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { throw "缺少构建输入: $path" }
}

$signing = [IO.Directory]::CreateDirectory((Join-Path $PSScriptRoot '.local-signing')).FullName
$lock = [IO.File]::Open((Join-Path $signing 'build.lock'), 'OpenOrCreate', 'ReadWrite', 'None')
$tempRoot = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd('\')
$workName = 'IdentityApk-' + [Guid]::NewGuid().ToString('N')
$work = [IO.Directory]::CreateDirectory((Join-Path $tempRoot $workName)).FullName
$previousPass = $env:IDENTITYCODE_BUILD_PASSWORD
try {
    foreach ($dir in @('assets','res','classes','dex')) {
        [IO.Directory]::CreateDirectory((Join-Path $work $dir)) | Out-Null
    }
    Copy-Item -LiteralPath (Join-Path $source 'AndroidManifest.xml') -Destination $work
    foreach ($dir in Get-ChildItem -LiteralPath (Join-Path $source 'res') -Directory) {
        Copy-Item -LiteralPath $dir.FullName -Destination (Join-Path $work 'res') -Recurse
    }
    $symbolDir = [IO.Directory]::CreateDirectory((Join-Path $work 'res/drawable-nodpi')).FullName
    [IO.File]::Copy($icon, (Join-Path $symbolDir 'identity_art.png'))
    [IO.File]::Copy($preview, (Join-Path $work 'assets/index.html'))
    foreach ($file in Get-ChildItem -LiteralPath (Join-Path $source 'assets') -File) {
        [IO.File]::Copy($file.FullName, (Join-Path $work ('assets/'+$file.Name)))
    }
    Push-Location -LiteralPath $work
    try {
        Invoke-Tool $aapt @('compile','--no-crunch','--dir','res','-o','compiled.zip')
        Invoke-Tool $aapt @('link','-o','base.apk','-I',$platform,'--manifest','AndroidManifest.xml','-A','assets','compiled.zip')
        $sources = @((Get-ChildItem -LiteralPath (Join-Path $source 'java') -Recurse -Filter '*.java').FullName)
        $boot = $platform + [IO.Path]::PathSeparator + (Join-Path $tools 'core-lambda-stubs.jar')
        Invoke-Tool $javac (@('-encoding','UTF-8','-source','8','-target','8','-bootclasspath',$boot,'-d','classes') + $sources)
        [IO.Compression.ZipFile]::CreateFromDirectory((Join-Path $work 'classes'), (Join-Path $work 'app.jar'))
        Invoke-Tool $java @('-cp',$d8,'com.android.tools.r8.D8','--release','--min-api','26','--lib',$platform,'--output','dex','app.jar')
        $zip = [IO.Compression.ZipFile]::Open((Join-Path $work 'base.apk'), 'Update')
        try {
            [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,(Join-Path $work 'dex/classes.dex'),
                'classes.dex',[IO.Compression.CompressionLevel]::NoCompression) | Out-Null
        } finally { $zip.Dispose() }
        Invoke-Tool $align @('-f','4','base.apk','aligned.apk')

        $keyPath = Join-Path $signing 'identitycode.p12'
        $passwordPath = Join-Path $signing 'password.dpapi'
        if (-not (Test-Path -LiteralPath $passwordPath)) {
            if (Test-Path -LiteralPath $keyPath) { throw '现有签名需要原来的密码，请恢复 password.dpapi。' }
            $random = [byte[]]::new(32)
            $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
            try { $rng.GetBytes($random) } finally { $rng.Dispose() }
            $protected = ConvertTo-SecureString ([Convert]::ToBase64String($random)) -AsPlainText -Force
            [IO.File]::WriteAllText($passwordPath, ($protected | ConvertFrom-SecureString))
        }
        $secret = ConvertTo-SecureString ([IO.File]::ReadAllText($passwordPath))
        $env:IDENTITYCODE_BUILD_PASSWORD = [Net.NetworkCredential]::new('', $secret).Password
        if (-not (Test-Path -LiteralPath $keyPath)) {
            Invoke-Tool $keytool @('-genkeypair','-keystore','new-key.p12','-storetype','PKCS12','-alias','identitycode',
                '-keyalg','RSA','-keysize','3072','-validity','10000','-storepass:env','IDENTITYCODE_BUILD_PASSWORD',
                '-dname','CN=IdentityCode Local Release','-noprompt')
            [IO.File]::WriteAllBytes(($keyPath + '.new'), [IO.File]::ReadAllBytes((Join-Path $work 'new-key.p12')))
            [IO.File]::Move(($keyPath + '.new'), $keyPath)
        }
        Invoke-Tool $java @('-jar',$signer,'sign','--ks',$keyPath,'--ks-key-alias','identitycode',
            '--ks-pass','env:IDENTITYCODE_BUILD_PASSWORD','--v4-signing-enabled','false','--out','signed.apk','aligned.apk')
        Invoke-Tool $java @('-jar',$signer,'verify','--verbose','--print-certs','signed.apk')
        Invoke-Tool $align @('-c','4','signed.apk')
        $apk = [IO.Compression.ZipFile]::OpenRead((Join-Path $work 'signed.apk'))
        try {
            Assert-Entry $apk.GetEntry('assets/index.html') $preview
            $packedIcon = $apk.Entries | Where-Object { $_.FullName -match '^res/drawable-nodpi[^/]*/identity_art\.png$' }
            Assert-Entry $packedIcon $icon
        } finally { $apk.Dispose() }
        $output = [IO.Path]::GetFullPath($OutputApk)
        [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($output)) | Out-Null
        $staged = $output + '.new'
        [IO.File]::WriteAllBytes($staged, [IO.File]::ReadAllBytes((Join-Path $work 'signed.apk')))
        if ([IO.File]::Exists($output)) { [IO.File]::Replace($staged, $output, [System.Management.Automation.Language.NullString]::Value) }
        else { [IO.File]::Move($staged, $output) }
        Write-Output ("APK: " + $output)
        Write-Output ("SHA-256: " + (Get-FileHash -LiteralPath $output -Algorithm SHA256).Hash)
    } finally { Pop-Location }
} finally {
    $env:IDENTITYCODE_BUILD_PASSWORD = $previousPass
    $lock.Dispose()
    $actual = (Resolve-Path -LiteralPath $work).Path
    if ((Split-Path -Parent $actual) -eq $tempRoot -and (Split-Path -Leaf $actual) -ceq $workName) {
        Remove-Item -LiteralPath $actual -Recurse -Force
    }
}
