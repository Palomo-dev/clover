# Reinicia la API del 8000 de este equipo (de la integradora) con su configuración de ensayo:
# - escucha en 0.0.0.0 (el usuario la usa desde su iPhone en la Wi-Fi, 192.168.80.13);
# - base principal `clover` (la de .env), buzón simulado activo;
# - CORS de .env más los orígenes de la red local;
# - registro del jugador NO exigido antes de comprar (hasta que las apps de compradores tengan la pantalla).
# Uso, desde backend\:  powershell -File scripts\arrancar_api_8000.ps1   (migra antes con: python -m scripts.migrar)

$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)

$conexiones = Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue
foreach ($c in $conexiones) {
    $p = Get-CimInstance Win32_Process -Filter "ProcessId=$($c.OwningProcess)"
    if ($p.CommandLine -like "*uvicorn*app.main:app*") {
        Stop-Process -Id $p.ProcessId -Force -Confirm:$false
        Get-Process -Id $p.ParentProcessId -ErrorAction SilentlyContinue |
            Where-Object { $_.Path -like "*clover\backend\.venv*" } | Stop-Process -Force -Confirm:$false
    }
}
Start-Sleep -Seconds 2

Remove-Item Env:CLOVER_MODULOS -ErrorAction SilentlyContinue
Remove-Item Env:CLOVER_DATABASE_URL -ErrorAction SilentlyContinue
$base = (Select-String -Path .env -Pattern '^CLOVER_CORS_ORIGENES=(.*)$').Matches[0].Groups[1].Value
$lan = (3000, 3001, 3002, 3003, 3101, 3102, 3103, 8081, 8101, 8102, 19006 | ForEach-Object { "http://192.168.80.13:$_" }) -join ","
$env:CLOVER_CORS_ORIGENES = "$base,$lan"
$env:CLOVER_REGISTRO_JUGADOR_EXIGIDO = "false"

Start-Process .\.venv\Scripts\uvicorn.exe -ArgumentList "app.main:app", "--host", "0.0.0.0", "--port", "8000" `
    -WindowStyle Hidden -RedirectStandardOutput api-8000.log -RedirectStandardError api-8000.err.log

for ($i = 0; $i -lt 60; $i++) {
    Start-Sleep -Seconds 3
    try {
        $salud = (Invoke-WebRequest http://192.168.80.13:8000/salud -UseBasicParsing -TimeoutSec 5).Content
        $rutas = ((Invoke-RestMethod http://127.0.0.1:8000/openapi.json).paths.PSObject.Properties | Measure-Object).Count
        $buzon = (Invoke-WebRequest "http://127.0.0.1:8000/ensayo/buzon?destino=x@y.co" -UseBasicParsing).StatusCode
        "API 8000 arriba en 0.0.0.0 · red: $salud · rutas: $rutas · buzón: $buzon"
        exit 0
    } catch { }
}
"La API del 8000 no respondió en 3 minutos. Mira api-8000.err.log"
exit 1
