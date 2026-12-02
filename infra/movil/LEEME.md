# Apps móviles · repartirlas a los invitados del piloto

Propuesta; **no se compiló nada en la nube ni se creó ninguna cuenta**. Las dos apps (compradores y rifadores) son
Expo SDK 58. `eas.json` de esta carpeta va dentro de cada app (`apps/compradores-movil/eas.json` y
`apps/rifadores-movil/eas.json`): pedidos M1 y M2.

## Qué necesita el usuario (en este orden)

1. **Cuenta de Expo** (gratis) para EAS Build y EAS Submit. Plan gratis: pocas compilaciones al mes en cola lenta;
   para el piloto alcanza. *Lo crea el usuario.*
2. **Apple Developer Program** (USD 99 al año), a nombre de la empresa (necesita número D-U-N-S) o de una persona.
   La de empresa tarda días o semanas en aprobarse: **pedirla ya**. Da acceso a App Store Connect y TestFlight.
3. **Google Play Console** (USD 25, pago único). Las cuentas personales nuevas deben hacer una prueba cerrada con
   al menos 12 personas durante 14 días antes de publicar en producción; para *prueba interna* (hasta 100
   personas) no hace falta. La de organización pide número D-U-N-S. *Lo crea el usuario.*
4. **Dominio propio** antes de compilar: los identificadores y los enlaces de las apps lo usan (ver abajo).

## Antes de la primera compilación (pedidos a las apps)

- Identificadores: hoy `co.clover.compradores` y `co.clover.rifadores`. Si el dominio final no es `clover.co`,
  cambiarlos **antes** de subir la primera versión: después ya no se pueden cambiar en las tiendas.
- `associatedDomains` (iOS) y `intentFilters` (Android) apuntan a `clover.co`, que no es del usuario. Hay que
  ponerlos con el dominio propio o quitarlos en el piloto (si no, los enlaces no abren la app; no es peligroso).
- Nombre visible «Clover»: ya hay apps y marcas con ese nombre en las tiendas (p. ej. el sistema de pagos Clover).
  Apple puede rechazar un nombre igual a otro; tener listo un nombre alterno («Clover Rifas»). Revisar la marca.
- Variables públicas por perfil en `eas.json`: `EXPO_PUBLIC_DATOS=api`, `EXPO_PUBLIC_ENTORNO=ensayo`,
  `EXPO_PUBLIC_API_URL=https://api.DOMINIO`. Son visibles dentro de la app: nunca secretos.
- `EXPO_PUBLIC_CORREO_ENSAYO` (rifadores) **no** se define en el perfil `piloto`.
- Íconos, pantalla de inicio y política de privacidad publicada en una URL (las dos tiendas la exigen, incluso
  para pruebas). La política es la misma autorización «pendiente de abogado»: no publicar sin revisión.

## Compilar y repartir (lo hace la directora o el usuario, no esta sesión)

Desde la carpeta de cada app:

```powershell
npx eas-cli@latest login
```

```powershell
npx eas-cli@latest build --profile piloto --platform all
```

```powershell
npx eas-cli@latest submit --profile piloto --platform ios
```

```powershell
npx eas-cli@latest submit --profile piloto --platform android
```

- **iOS → TestFlight.** La primera vez, EAS crea la app en App Store Connect y los certificados (pide iniciar
  sesión con Apple: lo hace el usuario). *Testers internos* (hasta 100 personas del equipo de App Store Connect)
  no necesitan revisión; *testers externos* (hasta 10.000, por correo o enlace público) necesitan una revisión
  beta de Apple de 1–2 días. Para invitados del piloto: grupo externo con enlace.
- **Android → prueba interna.** Subida como borrador a la pista `internal`; en Play Console se agrega la lista de
  correos de los invitados (cuentas de Google) y se comparte el enlace de inscripción. La primera subida de una
  app nueva hay que hacerla a mano en Play Console (la API de Google no deja crear la app); EAS sube las
  siguientes. La llave de la cuenta de servicio de Google se guarda con `npx eas-cli credentials` (en EAS, nunca
  en el repositorio).
- Actualizaciones de solo JavaScript: `npx eas-cli update --channel piloto` (sin pasar otra vez por las tiendas;
  cambios nativos sí requieren compilación nueva).

## Cuidado

- Invitar a alguien a TestFlight o a la prueba interna **no** lo invita al piloto: también hay que agregar su
  correo a la lista de invitados (panel o `python -m app.modulos.piloto.cli invitar`). Y al revés.
- Las apps muestran la banda de ensayo porque la API responde `es_ensayo: true`: no hay que tocar nada.
- El correo con el que entra a la app (Clover) puede ser distinto del de su cuenta de Apple o Google.
