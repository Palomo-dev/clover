# Compradores móvil · brechas con la API

Lo que falta para la app móvil. Los fallos y brechas del servidor son los mismos de la web y están en `apps/compradores-web/BRECHAS-api.md`; aquí solo va lo propio del teléfono. Revisado el 25/12/2026.

## Cómo se activa la API

- `EXPO_PUBLIC_DATOS=api` y `EXPO_PUBLIC_API_URL=http://localhost:8000` en `.env`. En el emulador de Android, `localhost` se cambia solo por `10.0.2.2` (`src/datos/repositorio.tsx`).
- En modo API no hay datos de ejemplo: lo que no tiene ruta dice «Todavía no está disponible.».
- Las dos mitades («comprar y recibir» y «cuenta y comunidad») se recorrieron con clics contra la API en la web de Expo (25/12/2026). **Nada se ha probado en un teléfono contra la API.**

## Lo que falta

| Pantalla | Falta |
| --- | --- |
| Todas | **Sesión:** en iOS y Android el token va en `expo-secure-store`, sin probar en un teléfono. En la web de Expo queda en `localStorage`, igual que en la web de compradores |
| Todas | Un indicador de conexión en C9, C10, C24, C25, C26 y C30 |
| C2 y C4 | Disponibilidad en vivo: el servidor la ofrece por SSE, que React Native no trae. C4 revisa cada 15 s |
| C6 y C31 | En producción, `abrirPasarela` con la vista web de la pasarela. Nequi y Daviplata necesitan volver a la app por enlace profundo |
| C9 y C10 | «Resultado nuevo sin ver» para la marca en la lista y en la pestaña Boletos |
| C16 | Preguntas frecuentes: no hay contenido, así que la fila no se muestra |
| C24 a C28 | Mensajes en tiempo real: hoy se leen al abrir la conversación y al enviar |
| Notificaciones | Registrar el teléfono en el servidor para avisos fuera de la app. Hoy solo hay avisos locales |
| Enlaces `/g/…`, `/perfil/regalos/…` y `/avisos` | El sitio web debe publicar `/.well-known/assetlinks.json` y `/.well-known/apple-app-site-association`. Sin eso, el teléfono abre la web y no la app |
| Regalos | La foto del regalo (`foto_ref`) no se muestra: el diseño no la tiene |

`expo-file-system` quedó declarado en `package.json`: ya venía instalado con `expo` y sirve para guardar y compartir los PDF del servidor.

## Fallos y huecos del servidor hallados el 25/12/2026

Vistos en los recorridos con la base `clover_con_com`. No se tocó `backend/`.

### Abiertos

| Ruta | Qué se mandó | Qué respondió | Qué hace la app |
| --- | --- | --- | --- |
| `GET /rifas/{codigo}/canal` | RF-00142, con regalos creados | El canal no publica el regalo | No lo anuncia |
| `GET /premios/{boleto}/respaldo` | Un caso en curso | No dice qué persona lo atiende; el tablero la nombra | No nombra a nadie |
| Reglas de regalos y de grupos | Con la app en inglés o portugués | Llegan en español | Las muestra como llegan |

### Resueltos y comprobados en la app

| Ruta | Qué cambió |
| --- | --- |
| `GET /premios/{boleto}/declaracion.pdf` | Sale antes del acta (200). La app ofrece el formato donde se pide firmarlo |
| `GET /premios/{boleto}/respaldo` | `caso.equivalente_aceptado` y `caso.pasos[].en`. La app muestra «Lo que aceptaste» y la fecha de cada paso |
| `GET /respaldos/{codigo}` | `cerrado_en`. El verificador dice «Se cerró el …» |
| `GET /rifas/{codigo}` | `sorteo.fecha_sorteo` trae la fecha nueva (RF-00231, 02/01/2027) |
| `PUT /rifas/{codigo}/recordatorio` | Se guarda y se quita con un número sin vender (RF-00151). La app ofrece «Avisarme la nueva fecha» |
| `DELETE /usuarios/yo/avisos-de-paises/{codigo}` | La app ofrece «Ya no me avisen» |

**Registro de jugador:** la app móvil ya tiene la pantalla. `CLOVER_REGISTRO_JUGADOR_EXIGIDO` se puede prender para ella.

## Para revisar en la web de compradores

- En `boletos/[boleto]/premio/entrega/page.tsx`, el interruptor de mostrar el premio en el perfil no guarda nada.
- Con la ubicación poco exacta habla de «el límite entre» dos municipios, aunque queden lejos. La app solo lo dice si son del mismo departamento.
- En rifas con número al azar hay frases con «premio mayor de la» lotería (`rifas/[rifa]/page.tsx`, `f1/ficha.tsx`, `f2/regla.tsx`). `nombreLoteria` ya devuelve «Número aleatorio», pero la frase queda mal.

`PremioComboReclamo.vence` del paquete ya no lo usa la app móvil.
