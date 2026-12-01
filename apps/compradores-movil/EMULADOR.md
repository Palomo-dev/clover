# Emulador de Android (compartido por las dos apps móviles)

Dueña: la sesión de compradores móvil. Hay un solo emulador para compradores y rifadores: **no lo cierres** al terminar.

## Qué hay en este equipo

- SDK: `C:\Users\USUARIO\AppData\Local\Android\Sdk` (no está en el PATH ni hay `ANDROID_HOME`; defínelos solo en tu proceso).
- Dispositivo virtual: `Medium_Phone_API_35` (Android 15, imagen `google_apis_playstore`, x86_64). Aparece como `emulator-5554`.
- Java (solo para compilaciones nativas): `C:\Program Files\Android\Android Studio\jbr` como `JAVA_HOME` en tu proceso.
- Puertos de Metro para el emulador: **8201 compradores**, **8202 rifadores**. Expo para web: 8101 y 8102.

## Arrancarlo (si no está abierto)

PowerShell:

```powershell
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
& "$env:ANDROID_HOME\platform-tools\adb.exe" devices        # si ya sale emulator-5554 con «device», está abierto: no lo arranques otra vez
Start-Process "$env:ANDROID_HOME\emulator\emulator.exe" -ArgumentList "-avd","Medium_Phone_API_35","-no-snapshot-save","-no-boot-anim"
& "$env:ANDROID_HOME\platform-tools\adb.exe" wait-for-device
& "$env:ANDROID_HOME\platform-tools\adb.exe" shell getprop sys.boot_completed   # repite hasta que diga 1
```

Si se queda colgado varios minutos: ciérralo (`adb emu kill`) y ábrelo con `-no-snapshot-load`.

## Abrir la app de compradores en él

Con Expo Go (sin compilación nativa):

```powershell
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:PATH = "$env:ANDROID_HOME\platform-tools;$env:PATH"
cd C:\Users\USUARIO\clover\apps\compradores-movil
npx expo start --android --port 8201
```

Expo instala Expo Go en el emulador la primera vez (descarga oficial de Expo) y abre la app en `exp://10.0.2.2:8201` (10.0.2.2 es el equipo visto desde el emulador). Para volver a abrirla sin reiniciar Metro:

```powershell
adb shell am start -a android.intent.action.VIEW -d "exp://10.0.2.2:8201"
```

Rifadores hace lo mismo desde `apps\rifadores-movil` con `--port 8202` y `exp://10.0.2.2:8202`. Las dos apps no pueden estar en primer plano a la vez: la que abras último reemplaza a la otra en Expo Go.

## Capturas

```powershell
adb exec-out screencap -p > captura.png
```

(En Git Bash usa `adb exec-out screencap -p > captura.png` igual; en PowerShell 5.1 el `>` cambia la codificación: mejor `adb shell screencap -p /sdcard/c.png; adb pull /sdcard/c.png`.)
