# Copia las cuatro llaves de PRUEBA de Wompi, listas para pegar una sola vez en el secreto clover/mensajes.
# No las muestra, no las guarda en otro archivo y no las manda a ningun lado: quedan en el portapapeles.
# En Amazon: Recuperar valor del secreto > Editar > Texto no cifrado > pegar justo despues de la primera llave {
param([string]$Archivo = 'C:\Users\USUARIO\clover\backend\.env')

$pares = [ordered]@{
    wompi_llave_publica      = @('CLOVER_WOMPI_LLAVE_PUBLICA', 'pub_test_')
    wompi_llave_privada      = @('CLOVER_WOMPI_LLAVE_PRIVADA', 'prv_test_')
    wompi_secreto_eventos    = @('CLOVER_WOMPI_SECRETO_EVENTOS', 'test_events_')
    wompi_secreto_integridad = @('CLOVER_WOMPI_SECRETO_INTEGRIDAD', 'test_integrity_')
}
$lineas = [System.IO.File]::ReadAllLines($Archivo)
$trozo = ''
foreach ($campo in $pares.Keys) {
    $nombre, $inicio = $pares[$campo]
    $linea = $lineas | Where-Object { $_.StartsWith("$nombre=") } | Select-Object -Last 1
    $valor = if ($linea) { $linea.Substring($nombre.Length + 1).Trim().Trim('"') } else { '' }
    if (-not $valor.StartsWith($inicio) -or $valor -notmatch '^[A-Za-z0-9_]+$') {
        Write-Host "Falta $nombre o no es de prueba. No copie nada." -ForegroundColor Red
        exit 1
    }
    $trozo += '"' + $campo + '":"' + $valor + '",'
}
Set-Clipboard -Value $trozo
Write-Host 'Listo: las cuatro llaves de prueba estan copiadas. Pegalas en Amazon justo despues de la primera {' -ForegroundColor Green
