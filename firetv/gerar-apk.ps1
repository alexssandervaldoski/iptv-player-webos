param(
    [Parameter(Mandatory)][string]$Jdk,
    [Parameter(Mandatory)][string]$BuildTools,
    [Parameter(Mandatory)][string]$AndroidJar,
    [Parameter(Mandatory)][string]$Saida,
    [Parameter(Mandatory)][string]$ChaveTeste
)

$ErrorActionPreference = "Stop"

function Rodar([string]$Programa, [string[]]$Argumentos) {
    & $Programa @Argumentos
    if ($LASTEXITCODE -ne 0) { throw "$Programa encerrou com código $LASTEXITCODE." }
}

$raiz = Split-Path -Parent $PSScriptRoot
$Saida = [IO.Path]::GetFullPath($Saida)
$ChaveTeste = [IO.Path]::GetFullPath($ChaveTeste)
$trabalho = Join-Path $Saida ("build-" + [Guid]::NewGuid().ToString("N"))
$drawable = Join-Path $trabalho "res/drawable"
$assets = Join-Path $trabalho "assets"
$web = Join-Path $assets "web"
$classes = Join-Path $trabalho "classes"
$dex = Join-Path $trabalho "dex"
New-Item -ItemType Directory -Force -Path $drawable,$web,$classes,$dex | Out-Null

Push-Location (Join-Path $raiz "app")
try {
    Rodar "npm.cmd" @("run","build","--","--mode","firetv","--outDir",$web)
} finally {
    Pop-Location
}

$icone = Join-Path $raiz "app/public/icon.png"
Copy-Item -LiteralPath $icone -Destination (Join-Path $drawable "cinebeco.png")
Add-Type -AssemblyName System.Drawing
$original = [System.Drawing.Image]::FromFile($icone)
$banner = [System.Drawing.Bitmap]::new(320,180)
$arte = [System.Drawing.Graphics]::FromImage($banner)
$fonte = [System.Drawing.Font]::new("Segoe UI",25,[System.Drawing.FontStyle]::Bold)
try {
    $arte.Clear([System.Drawing.Color]::FromArgb(10,17,31))
    $arte.DrawImage($original,28,59,62,62)
    $arte.DrawString("CineBeco",$fonte,[System.Drawing.Brushes]::White,108,67)
    $banner.Save((Join-Path $drawable "cinebeco_banner.png"),[System.Drawing.Imaging.ImageFormat]::Png)
} finally {
    $fonte.Dispose()
    $arte.Dispose()
    $banner.Dispose()
    $original.Dispose()
}

$java = Join-Path $Jdk "bin"
$env:JAVA_HOME = $Jdk
$fontes = @(Get-ChildItem -LiteralPath (Join-Path $PSScriptRoot "app/src") -Recurse -Filter *.java | ForEach-Object FullName)
Rodar (Join-Path $java "javac.exe") (@("-encoding","UTF-8","-source","8","-target","8","-classpath",$AndroidJar,"-d",$classes) + $fontes)
$jarClasses = Join-Path $trabalho "classes.jar"
Rodar (Join-Path $java "jar.exe") @("cf",$jarClasses,"-C",$classes,".")
Rodar (Join-Path $BuildTools "d8.bat") @("--min-api","28","--lib",$AndroidJar,"--output",$dex,$jarClasses)

$recursos = Join-Path $trabalho "recursos.zip"
$semAssinatura = Join-Path $trabalho "sem-assinatura.apk"
$alinhado = Join-Path $trabalho "alinhado.apk"
$apk = Join-Path $Saida "CineBeco-FireOS7.apk"
$aapt = Join-Path $BuildTools "aapt2.exe"
Rodar $aapt @("compile","--dir",(Join-Path $trabalho "res"),"-o",$recursos)
Rodar $aapt @("link","-o",$semAssinatura,"--manifest",(Join-Path $PSScriptRoot "AndroidManifest.xml"),"-I",$AndroidJar,"-A",$assets,$recursos)
# Algumas versões do aapt2 no Windows gravam barras invertidas nos assets.
# O Android procura entradas ZIP com separadores de caminho padrão.
Add-Type -AssemblyName System.IO.Compression.FileSystem
$pacote = [IO.Compression.ZipFile]::Open($semAssinatura, [IO.Compression.ZipArchiveMode]::Update)
try {
    foreach ($entrada in @($pacote.Entries | Where-Object { $_.FullName.Contains('\') })) {
        $nome = $entrada.FullName.Replace('\','/')
        $memoria = [IO.MemoryStream]::new()
        try {
            $origem = $entrada.Open()
            try { $origem.CopyTo($memoria) } finally { $origem.Dispose() }
            $entrada.Delete()
            $nova = $pacote.CreateEntry($nome)
            $destino = $nova.Open()
            try { $memoria.Position = 0; $memoria.CopyTo($destino) } finally { $destino.Dispose() }
        } finally { $memoria.Dispose() }
    }
} finally { $pacote.Dispose() }
Rodar (Join-Path $java "jar.exe") @("uf",$semAssinatura,"-C",$dex,"classes.dex")
Rodar (Join-Path $BuildTools "zipalign.exe") @("-f","4",$semAssinatura,$alinhado)

if (!(Test-Path -LiteralPath $ChaveTeste)) {
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $ChaveTeste) | Out-Null
    Rodar (Join-Path $java "keytool.exe") @("-genkeypair","-keystore",$ChaveTeste,"-storepass","android","-keypass","android","-alias","androiddebugkey","-keyalg","RSA","-keysize","2048","-validity","10000","-dname","CN=CineBeco Teste","-storetype","JKS")
}
Rodar (Join-Path $BuildTools "apksigner.bat") @("sign","--ks",$ChaveTeste,"--ks-key-alias","androiddebugkey","--ks-pass","pass:android","--key-pass","pass:android","--out",$apk,$alinhado)
Rodar (Join-Path $BuildTools "apksigner.bat") @("verify","--verbose",$apk)
Get-Item -LiteralPath $apk
