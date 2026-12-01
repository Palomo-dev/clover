#!/usr/bin/env bash
# Capturas de la app en el emulador de Android (Expo Go, Metro en el 8201).
# Uso, desde apps/compradores-movil, con el emulador abierto y Metro corriendo:
#   bash herramientas/capturas-android.sh            # todas
#   bash herramientas/capturas-android.sh C2 C4-100k  # algunas
export MSYS_NO_PATHCONV=1
ADB="${ANDROID_HOME:-$LOCALAPPDATA/Android/Sdk}/platform-tools/adb.exe"
D="$(dirname "$0")/../capturas/android"
mkdir -p "$D"
"$ADB" reverse tcp:8201 tcp:8201 >/dev/null
RUTAS=(
  "C18 intereses" "C17 descubrir" "C1 rifas" "C2 rifa/moto-yamaha-mt03" "C3 rifa/moto-yamaha-mt03/garantias"
  "C4 numeros/moto-yamaha-mt03" "C4-100k numeros/carro-electrico-2027" "C5 ingreso" "C9 boletos" "C10 boleto/b-0427"
  "C11 rifa/nevera-samsung-400/resultado" "C12 premio/b-0058" "C13 verificacion/b-0058" "C14 premio/b-0058/entrega"
  "C15 verificar" "C15-valido verificar/CLV-0427-7KQ2" "C15-escaner verificar/escaner" "C16 perfil/cuenta"
  "C19 rifador/motos-del-valle" "C20 rifa/moto-yamaha-mt03/preguntas" "C21 perfil" "C22 comprador/andres-m"
  "C23 perfil/privacidad" "C24 mensajes" "C25 chat/c-motos-del-valle" "C26 grupo/g-moteros-medellin"
  "C27 grupo/nuevo" "C28 canal/canal-moto-yamaha-mt03" "C29 reportar?tipo=perfil&id=andres-m" "C30 asistente"
)
for par in "${RUTAS[@]}"; do
  nombre="${par%% *}"; ruta="${par#* }"
  if [ $# -gt 0 ] && [[ ! " $* " =~ " $nombre " ]]; then continue; fi
  # Con la app abierta: el enlace profundo navega dentro de Expo Go. Las modales (C18, C5, C27, C29)
  # se cierran con «atrás» después de capturarlas para que no tapen la siguiente pantalla.
  sep="?"; [[ "$ruta" == *"?"* ]] && sep="&"
  "$ADB" shell am start -a android.intent.action.VIEW -d "'exp://127.0.0.1:8201/--/$ruta${sep}__expo_disable_fab=1'" host.exp.exponent >/dev/null
  sleep "${ESPERA:-20}"
  "$ADB" shell screencap -p /sdcard/c.png && "$ADB" pull /sdcard/c.png "$D/$nombre.png" >/dev/null && echo "$nombre ok"
  case "$nombre" in C18|C5|C27|C29|C15-escaner) "$ADB" shell input keyevent KEYCODE_BACK; sleep 4 ;; esac
done
