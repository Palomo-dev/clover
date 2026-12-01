#!/usr/bin/env bash
# Recorrido corto y controlado en el emulador: abre cada ruta, espera a que la pantalla cambie y se
# quede quieta, captura y vuelve atrás (para no apilar pantallas). Metro en el 8201, Expo Go abierto.
# Uso: bash herramientas/recorrido-android.sh "tab-C17=descubrir" "C2=rifa/moto-yamaha-mt03" ...
#   (los nombres con «tab-» son pestañas y no se cierran con «atrás»)
export MSYS_NO_PATHCONV=1
ADB="${ANDROID_HOME:-$LOCALAPPDATA/Android/Sdk}/platform-tools/adb.exe"
D="C:/Users/USUARIO/clover/apps/compradores-movil/capturas/android"
mkdir -p "$D"
huella() { "$ADB" exec-out screencap -p | md5sum | cut -c1-32; }
esperar_cambio() {
  local antes="$1" ultima="" igual=0 h
  for _ in $(seq 1 40); do
    sleep 4
    h=$(huella)
    if [ "$h" != "$antes" ]; then
      if [ "$h" = "$ultima" ]; then
        igual=$((igual + 1))
        [ $igual -ge 2 ] && return 0
      else
        igual=0
      fi
    fi
    ultima="$h"
  done
  return 1
}
for par in "$@"; do
  nombre="${par%%=*}"
  ruta="${par#*=}"
  volver=1
  [[ "$nombre" == tab-* ]] && volver=0
  antes=$(huella)
  "$ADB" shell am start -a android.intent.action.VIEW -d "'exp://127.0.0.1:8201/--/$ruta'" host.exp.exponent >/dev/null
  if esperar_cambio "$antes"; then estado=ok; else estado="SIN CAMBIO"; fi
  "$ADB" shell screencap -p /sdcard/c.png && "$ADB" pull /sdcard/c.png "$D/${nombre#tab-}.png" >/dev/null
  echo "$nombre $estado"
  if [ $volver = 1 ]; then
    "$ADB" shell input keyevent KEYCODE_BACK
    sleep 6
  fi
done
