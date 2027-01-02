# Guarda las llaves del en vivo propio en el secreto clover/mux, sin tocar las que ya tiene. Lo corre una persona.
#   powershell -ExecutionPolicy Bypass -File infra/aws/llaves-video.ps1
# Pide las tres de Cloudflare (no se ven al pegarlas) e inventa las otras tres. No muestra ninguna.
param([string]$Perfil = "clover", [string]$Region = "us-east-2", [string]$Secreto = "clover/mux")
$ErrorActionPreference = "Stop"

function Read-Llave([string]$que, [string]$forma) {
    while ($true) {
        $s = Read-Host $que -AsSecureString
        $p = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
        try { $v = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($p).Trim() } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($p) }
        if ($v -cmatch $forma) { return $v }
        Write-Host "Esa no tiene la forma esperada. Copiala completa y pegala otra vez." -ForegroundColor Yellow
    }
}
function New-Azar([int]$bytes) {
    $b = New-Object byte[] $bytes
    $r = [Security.Cryptography.RandomNumberGenerator]::Create()
    $r.GetBytes($b); $r.Dispose()
    return -join ($b | ForEach-Object { $_.ToString("x2") })
}
function Get-Secreto {
    $t = aws secretsmanager get-secret-value --secret-id $Secreto --query SecretString --output text --profile $Perfil --region $Region
    if ($LASTEXITCODE -ne 0) { throw "No se pudo leer $Secreto." }
    return ($t -join "`n") | ConvertFrom-Json
}

$ErrorActionPreference = "Continue"
aws sts get-caller-identity --profile $Perfil --query Account --output text *> $null
$sesion = $LASTEXITCODE
$ErrorActionPreference = "Stop"
if ($sesion -ne 0) {
    Write-Host "Se abre el navegador para entrar a Amazon..."
    aws login --profile $Perfil
    if ($LASTEXITCODE -ne 0) { throw "No se pudo entrar a Amazon." }
}

$todo = Get-Secreto
$antes = @{}
foreach ($c in $todo.PSObject.Properties) { $antes[$c.Name] = [string]$c.Value }

$nuevas = [ordered]@{
    r2_llave         = Read-Llave "1 de 3. R2, Access Key ID" '^[0-9a-f]{32}$'
    r2_secreto       = Read-Llave "2 de 3. R2, Secret Access Key" '^[0-9a-f]{64}$'
    cloudflare_purga = Read-Llave "3 de 3. Llave de Cache Purge" '^[A-Za-z0-9_-]{40,100}$'
}
# Las que se inventan solo se crean una vez: cambiarlas con un en vivo andando lo corta.
foreach ($x in @(@("sala_llave", 8), @("sala_secreto", 32), @("video_llave", 32))) {
    if (-not $antes[$x[0]]) { $nuevas[$x[0]] = New-Azar $x[1] }
}
foreach ($n in $nuevas.Keys) { $todo | Add-Member -NotePropertyName $n -NotePropertyValue $nuevas[$n] -Force }

$archivo = Join-Path $env:TEMP ("clover-" + [guid]::NewGuid().ToString("N") + ".json")
try {
    [IO.File]::WriteAllText($archivo, ($todo | ConvertTo-Json -Compress -Depth 5), (New-Object Text.UTF8Encoding $false))
    aws secretsmanager put-secret-value --secret-id $Secreto --secret-string "file://$archivo" --query VersionId --output text --profile $Perfil --region $Region | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Amazon no dejo guardar. No cambio nada." }
} finally {
    if (Test-Path $archivo) { Remove-Item $archivo -Force }
}

$hoy = Get-Secreto
foreach ($n in $antes.Keys) {
    if (-not $nuevas.Contains($n) -and [string]$hoy.$n -cne $antes[$n]) { throw "El campo $n cambio y no debia. Avisa antes de seguir." }
}
foreach ($n in $nuevas.Keys) { if ([string]$hoy.$n -cne $nuevas[$n]) { throw "El campo $n no quedo guardado." } }
Write-Host ""
Write-Host "Listo. Quedaron guardados: $($nuevas.Keys -join ', ')." -ForegroundColor Green
Write-Host "Los demas campos siguen iguales."
