# Guarda las llaves del en vivo propio en el secreto clover/mux, sin tocar las que ya tiene. Lo corre una persona.
#   powershell -ExecutionPolicy Bypass -File infra/aws/llaves-video.ps1
# Pide las tres de Cloudflare (no se ven al pegarlas), toma las de LiveKit de backend/.env (si no estan, las pide) e inventa
# las otras tres. No muestra ninguna.
# Se puede repetir: Enter deja la que ya estaba. Con -Portapapeles las toma de lo que se copio y luego lo borra.
param([string]$Perfil = "clover", [string]$Region = "us-east-2", [string]$Secreto = "clover/mux",
    [switch]$Portapapeles,
    [string[]]$EnvLocal = @("$PSScriptRoot\..\..\backend\.env", "$HOME\clover\backend\.env"))
$ErrorActionPreference = "Stop"

function Read-Llave([string]$campo, [string]$que, [string]$forma, [bool]$opcional = $false) {
    $ya = [string]$antes[$campo]
    if ($ya) { $que += " (Enter deja la que ya esta)" } elseif ($opcional) { $que += " (Enter si no la tienes)" }
    while ($true) {
        $s = Read-Host $que -AsSecureString
        $p = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
        try { $v = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($p).Trim() } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($p) }
        if (-not $v -and ($ya -or $opcional)) { return $ya }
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

$cloudflare = [ordered]@{
    r2_llave         = @("1 de 3. R2, Access Key ID", '^[0-9a-f]{32}$')
    r2_secreto       = @("2 de 3. R2, Secret Access Key", '^[0-9a-f]{64}$')
    cloudflare_purga = @("3 de 3. Llave de Cache Purge", '^(?!cfat_)[A-Za-z0-9_-]{40,100}$')
}
$nuevas = [ordered]@{}
if ($Portapapeles) {
    while ($nuevas.Count -lt 3) {
        $nuevas.Clear()
        Read-Host "Copia las claves de Cloudflare, todas juntas, y pulsa Enter aqui" | Out-Null
        # Cada clave va sola en su linea. La de borrar cache empieza por cfut_: las de 64 tambien cabrian en su forma.
        $lineas = @((Get-Clipboard -Raw) -split "\s+" | Where-Object { $_ })
        foreach ($n in $cloudflare.Keys) {
            $forma = if ($n -eq "cloudflare_purga") { '^cfut_[A-Za-z0-9_-]{35,95}$' } else { $cloudflare[$n][1] }
            $hay = @($lineas | Where-Object { $_ -cmatch $forma } | Select-Object -Unique)
            if ($hay.Count -eq 1) { $nuevas[$n] = $hay[0]; Write-Host "  Encontrada: $n" }
            else { Write-Host "  Falta o esta repetida: $n" -ForegroundColor Yellow }
        }
    }
    Set-Clipboard -Value " "
} else {
    foreach ($n in $cloudflare.Keys) { $nuevas[$n] = Read-Llave $n $cloudflare[$n][0] $cloudflare[$n][1] }
}
# LiveKit es la sala de repuesto: o estan las tres o ninguna.
$formas = [ordered]@{
    livekit_url     = @("CLOVER_LIVEKIT_URL", "LiveKit, URL que empieza por wss://", '^wss://[a-z0-9.-]+/?$')
    livekit_llave   = @("CLOVER_LIVEKIT_API_KEY", "LiveKit, API Key", '^[A-Za-z0-9]{8,64}$')
    livekit_secreto = @("CLOVER_LIVEKIT_API_SECRET", "LiveKit, API Secret", '^[A-Za-z0-9_-]{32,128}$')
}
$locales = @{}
$env1 = $EnvLocal | Where-Object { Test-Path $_ } | Select-Object -First 1
if ($env1) {
    foreach ($linea in [IO.File]::ReadAllLines((Resolve-Path $env1))) {
        foreach ($n in $formas.Keys) {
            if ($linea -match ("^" + $formas[$n][0] + "=(.*)$")) {
                $v = $Matches[1].Trim().Trim('"', "'")
                if ($v -cmatch $formas[$n][2]) { $locales[$n] = $v }
            }
        }
    }
}
if ($locales.Count -eq 3) {
    Write-Host "Las de LiveKit se toman de backend/.env."
    foreach ($n in $formas.Keys) { $nuevas[$n] = $locales[$n] }
} else {
    $url = Read-Llave "livekit_url" $formas["livekit_url"][1] $formas["livekit_url"][2] $true
    if ($url) {
        $nuevas["livekit_url"] = $url
        foreach ($n in @("livekit_llave", "livekit_secreto")) { $nuevas[$n] = Read-Llave $n $formas[$n][1] $formas[$n][2] }
    }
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
