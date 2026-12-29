# Rediseño 2026 · Clover Rifadores móvil · plan (fase A)

Fecha: 23/12/2026. Rama `rediseno-marca-2026`. Este plan no cambia código: dice qué hay hoy, qué falla y cómo queda. Manda [DIRECCION-2026.md](../../docs-ui/DIRECCION-2026.md); aquí se aplica a las pantallas de esta app.

- **Antes:** `rediseno/antes/` (367 estados a 390 × 844; en `completas/`, el alto entero de los que se desplazan), tomado de una copia compilada de la app antes de que cambiaran los paquetes del sistema. `rediseno/antes/estados.json` guarda las medidas de cada estado.
- **Capturas iguales, a propósito o por límite:** las de una misma página en otra posición (R14, R15, R16, R17 y R18) repiten el alto entero. Tres no muestran su estado propio: 004 (R1 sin conexión solo avisa al tocar «Crear cuenta»), 036 (la cámara ya había tomado la foto) y 052 (la hoja de notificaciones se abre encima). En crear rifa y subir video, el cambio suele quedar abajo: hay que mirar `completas/`.
- **Cómo se usa en la fase B:** cada pantalla trae «Hoy hace» como lista de comprobación. Una pantalla está terminada cuando todas sus casillas se marcan contra la captura de antes y cumple la sección 8 de la dirección.

## 1. La app en una idea

Quien entra trabaja: quiere saber cuánto vendió, qué le falta por hacer y cuánta plata le queda. Hoy la app responde con una pila de tarjetas iguales y cifras en monoespaciada. La nueva responde con **una cifra, un paso y una cuenta**.

**El color dice de qué plata hablamos.** Es la decisión que ordena todas las pantallas:

| Color del bloque | Significa | Dónde |
| --- | --- | --- |
| Verde Pino | Lo que está andando | Inicio («Hoy vendiste»), panel de la rifa, sorteo en vivo |
| Verde Menta | Lo que estás armando o lo que viene | Simulador, revisión en curso, verificación en curso, «te vamos a desembolsar» |
| Verde Trébol | Lo que ya es tuyo o ya se logró, y la acción que avanza | «Te desembolsamos», ganador confirmado, botón del dock |
| Negro | Cámara y video; botón neutro | Cámara, videos, «Ver comprobante» |

Las pantallas de trabajo (formularios, listas, chat, bandejas) no llevan bloque. Amarillo solo en reservas; rojo solo en errores y acciones destructivas.

## 2. Lo que hoy la hace genérica (toda la app)

1. **Todo es la misma tarjeta.** Contorno gris de 1 px, esquina de 12 y relleno de 16 para una regla, una rifa, un aviso o una cuenta. Nada manda en la pantalla.
2. **La plata no manda.** El título de la pantalla mide casi lo mismo que la cifra que se vino a ver, y las cifras van en monoespaciada (333 usos), que parece recibo de sistema y se parte al final de la línea.
3. **La acción visible no es la que sigue.** En Inicio, lo más fuerte es «Crear rifa» aunque haya una foto por corregir; en la verificación, un botón gris apagado.
4. **Rollos largos.** R8 trae 821 a 1.040 px de más, R9 1.612 y R14 mide unos 3.500. Lo que decide queda al fondo.
5. **Los errores salen donde nadie mira:** debajo del dock, al final del rollo o arriba de lo que se está leyendo (R2, R9, R19, R20).
6. **Tres dialectos de la misma pieza:** cinco esqueletos, tres hojas, tres pantallas de permiso, cuatro cámaras.

## 3. Piezas comunes

### 3.1 Marco, títulos y dock
- **Hoy:** cabecera de 56 con título a la izquierda, barra de acción blanca con línea arriba, banda de ensayo negra pegada al borde superior.
- **Queda:** las raíces y las pantallas de lectura usan título grande que se recoge al desplazarse. Los pasos y formularios llevan el H1 en el contenido y una barra superior mínima. El dock flota sobre el área segura. El contenido reserva abajo el alto real del dock **medido**, no fijo, para que nada quede tapado con texto al 200 %.
- **Dock de vidrio** cuando solo lleva botones. **Dock sólido** cuando lleva una cifra («Pagas ahora $ …»), porque precios y texto legal no van sobre vidrio.
- **Teclado:** el dock sube y se compacta a una línea. En Android hoy el `KeyboardAvoidingView` no hace nada (`src/locales/marco.tsx`); hay que probarlo de borde a borde en el teléfono.
- **Banda de ensayo:** se conserva el texto completo en todas las pantallas, sobre sólido.

### 3.2 Pestañas
- **Hoy:** barra blanca pegada abajo con línea; Crear es un rectángulo negro de 40 × 28 dentro de una pestaña.
- **Queda en iOS:** barra flotante de vidrio, pestaña activa en cápsula Menta con texto Pino, Crear como círculo negro que abre la hoja. **En Android:** barra sólida de borde a borde con el indicador Menta.
- Se conservan: tocar Inicio estando en Inicio sube al principio, la cuenta de mensajes sin leer y su lectura («Mensajes, 8 sin leer»), y que Crear no cambia de pestaña.
- El sistema ya descartó las pestañas nativas (`SISTEMA-2026.md`): no dejan medir la altura ni traen la cápsula Menta. `BarraPestanas` va sobre el mismo vidrio nativo y falta que reciba «Crear» como acción y no como destino.

### 3.3 Hojas y diálogos
- **Hoy:** la hoja tiene la esquina derecha recta y se dibuja de tres formas distintas (local, F5 y F7).
- **Queda:** una sola hoja con las dos esquinas a 28, asa, X, fondo **sólido**, botones al pie y cierre con el atrás de Android. Los diálogos quedan para confirmar algo destructivo o de pago.

### 3.4 Permisos
- **Hoy:** tres versiones de la pantalla previa y de la de permiso negado (`src/locales/estados.tsx`, `src/flujos/f5/componentes.tsx`, `app/videos/subir.tsx`).
- **Queda:** una sola: ícono en caja Menta, título de qué ganas, una frase de por qué, botón «Continuar» y la alternativa sin permiso. Negado: cómo activarlo, «Abrir ajustes» y la misma alternativa. El diálogo del sistema se imita solo en el recorrido de ensayo.

### 3.5 Vacíos, errores y cargas
- **Hoy:** cinco esqueletos distintos (`Esqueleto` en F4, F5 y F7, `Hueso` en F6 y el de inicio), un «Cargando…» con rueda y errores con caja gris.
- **Queda:** un esqueleto del sistema con la forma del contenido; vacío con Patrón Giro, qué hacer y un botón; error con qué pasó, «Reintentar» y, si hay datos guardados, los datos con su hora.

### 3.6 Cámara
Un solo marco para cédula, selfie, documento y video (se detalla en R3.1). El contraste del vidrio oscuro sobre papel blanco lo resuelve el sistema (sección 5).

### 3.7 Vidrio: dónde sí
| Zona | Pantallas | Modo |
| --- | --- | --- |
| Pestañas | Inicio, Mis rifas, Mensajes, Perfil | claro |
| Barra superior al desplazarse | todas las de lectura | claro |
| Barra de pasos | R7 a R12 | claro |
| Contenedor del dock, si solo lleva botones | formularios, panel, entrega, videos | claro |
| Botones circulares | cámara, detalle de video, foto del premio | oscuro |

En ningún otro lugar. Con «reducir transparencia» todo pasa a sólido con borde.

### 3.8 Accesibilidad que hoy falta en toda la app
| Tema | Qué falla hoy | Cómo queda |
| --- | --- | --- |
| Tamaño de texto del sistema | 28 textos forzados a una línea y 23 alturas fijas de 40 a 59. La cifra de R17 se encoge cuando la persona agranda el texto. Las seis casillas del código y el mapa tienen ancho fijo y se salen en teléfonos de 360 | Nada con alto fijo si lleva texto. Se prueba a 200 %: renglones que se apilan y cifra que ajusta sin bajar de 28 |
| Zonas táctiles | Segmentos de 40 de alto, celdas del mapa de 32, «Quitar foto» de 24 × 24 y enlaces dentro de avisos de 21 de alto | Mínimo 44 en iOS y 48 en Android |
| Áreas seguras | En Android la línea legal del Perfil queda cortada por las pestañas, y los avisos breves caen al final del rollo | El contenido reserva el alto medido del dock y las pestañas; el aviso va anclado encima |
| Lector de pantalla | La respuesta automática no dice «Inteligencia artificial»; los enlaces de reglamento y términos quedan dentro de la casilla; R8 anuncia ganancias aunque la rifa no cumpla | Cada pantalla trae su lectura en el plan |
| Gestos | Reportar una respuesta automática, silenciar en Grupos y marcar como leído existen solo con gesto | Todo gesto tiene un equivalente visible |
| Teclado | En Android `KeyboardAvoidingView` no hace nada | Dock que sube y se compacta |
| Movimiento y transparencia | La app no consulta «reducir movimiento» ni «reducir transparencia». Vibra como castigo al fallar un código o una foto | Se respetan los dos; háptica solo para confirmar |

Medido en web a 390 × 844 (367 estados: 215 con algún control de menos de 44 px, 0 con controles sin nombre, 0 con desborde horizontal). Lo de teléfono (teclado, recorte a 200 %, áreas seguras y lectores) sale del código y de las capturas de Android: **falta comprobarlo en un equipo**.

## 4. Dos niveles de garantías

Decisión del usuario, sección 8 bis de la dirección. El nivel es un dato **de cada rifa**, y en la misma cuenta pueden convivir rifas de los dos. Cada pantalla que cambia trae su bloque «Dos niveles».

- **Un solo lugar decide.** Las pantallas no preguntan por el nivel con condiciones sueltas: leen qué garantías tiene la rifa y pintan lo que hay. Sin el dato, la app trata la rifa como «Verificada por Clover»: es preferible callar una garantía que afirmar una falsa.
- **La frase honesta va donde el rifador decide y donde paga**, no en un pie: «Esta rifa no tiene todavía autorización de operador».
- **Prueba automática para la fase B:** pintar cada pantalla en el primer nivel y fallar si aparece «legal», «autorizada», «oficial», «Coljuegos», «Res.» o «póliza» fuera de las frases que dicen que no la tiene.

**Abreviaturas de este plan:** «V» es «Verificada por Clover» y «5G» es «Cinco garantías». Son atajos del documento; en pantalla siempre va el nombre completo.

| Pantalla | Qué cambia en V |
| --- | --- |
| R1 | Salen derechos y póliza de las reglas y del ejemplo. El conteo de reglas se calcula, no se escribe. El nivel es el de una rifa creada hoy |
| R8 | El recibo queda sin derechos, administración, timbre ni póliza. Si no hay nada que pagar, el dock dice «Hoy no pagas nada» |
| R9 y TR1 | Los textos hablan de Clover y no de la autoridad ni del operador |
| R11 | No existe. El asistente baja de 6 a 5 pasos y la numeración la da la lista de pasos |
| R12 | «Pagar y enviar a revisión» o «Enviar a revisión», según haya o no cobro |
| R13 | Sale «Radicada»; «Autorizada» pasa a «Aprobada por Clover» |
| R14 | Sello «Verificada por Clover» y detalle con el estado real de las cinco garantías. Piezas para compartir sin número |
| R15, TR2 | Sale el paso del operador y la autoridad; «resultado oficial» pasa a «resultado de la lotería» |
| TR3 | Igual en los dos |
| R16 | El acta usa el código de la rifa. La declaración queda sin la frase de la autorización |
| R17 | Dos grupos (ventas y comisión) en vez de tres o más |
| R18 | Los papeles que ninguna rifa tiene no aparecen |
| R19 a R28 | Franja del video, sello de cada rifa, asistente, preguntas, canal y respuestas automáticas |

**Cobrar es la excepción a «sin el dato, V».** Para mostrar una rifa basta esa regla; para activar el botón de R12, la API tiene que confirmar el nivel y el total.

**Única excepción a las palabras prohibidas:** la frase que dice que la rifa *no* tiene autorización, póliza o derechos pagados. Quedan aparte «representante legal» y «certificado de existencia y representación legal», que nombran una figura y un documento de la empresa, y la autorización de datos personales, que no habla de la rifa.

## 5. Medidas que obligan a ajustar el diseño

Calculadas con la fórmula de WCAG sobre los valores de la dirección. Los tres primeros ya los resolvió el sistema en los tokens (blanco sobre vidrio oscuro 5,41; rojo de texto en `alerta-texto`): **la app no los parcha**.

| Par | Contraste | Qué hacemos |
| --- | --- | --- |
| Texto terciario `#5D6A64` sobre vidrio claro, con negro o Pino debajo | 2,84 y 3,28 | Resuelto en el sistema |
| Blanco sobre vidrio oscuro (42 %), con una hoja blanca debajo | 2,76 | Resuelto en el sistema. Importaba aquí porque en la cámara el fondo es una cédula o una factura |
| Rojo `#E11D48` sobre superficie `#F6F8F7` | 4,40 | Resuelto con `alerta-texto` |
| Rojo sobre Menta | 3,81 | No se pone texto de error dentro de un bloque Menta |
| Trébol sobre superficie hundida (barra de avance) | 2,30 | La barra siempre lleva la cifra al lado |
| Trébol sobre Menta | 2,11 | Dentro de un bloque Menta la barra va en Pino (10,0) |
| Trébol sobre Pino | 4,73 | Sirve para la barra dentro del bloque Pino |
| Borde sutil sobre blanco | 1,20 | El borde no puede ser lo único que marca un campo: el campo lleva fondo hundido |

## 6. Flujo 4 · Alta e inicio (R1 a R6 y piezas comunes)
Medido a 390 px en `rediseno/antes/estados.json` (estados 1 a 79). «Sobra» = px que quedan por desplazar. 
### R1 · Bienvenida
`app/alta/bienvenida.tsx`, `src/flujos/f4/reglas.tsx`  
**Hoy hace**
- [ ] Portada negra: logo, «PARA RIFADORES», «Rifas legales. Reglas claras.», «Antes de empezar, conoce lo que pide la ley en Colombia…», «Creas la cuenta una vez. Después, cada rifa la revisamos contigo antes de publicarla.», «Desliza para ver las reglas».
- [ ] «Seis reglas para cada rifa»: 01 a 06, cada una con su porqué. Las cifras (14 %, 40 %, 2 rifas, 30 días) salen de `repo.obtenerReglas()`, nunca fijas.
- [ ] «Ejemplo: la rifa de una moto»: 1.000 boletos a $ 80.000; total emitido $ 80.000.000; por adelantado $ 11.200.000; premio mínimo $ 32.000.000; al vender 900 se devuelven $ 1.120.000. «Además pagas la comisión de Clover y la póliza…»
- [ ] «Ten a mano»: cédula original, NIT y certificado de Cámara si es empresa, certificación bancaria, unos 10 minutos y buena luz. «Lee las reglas completas» abre la hoja «Términos para rifadores». «Solo mayores de 18 años pueden crear rifas o comprar boletos.»
- [ ] «Crear cuenta» lleva a `/alta/registro`. «¿Ya tienes cuenta? Ingresar» lleva a Inicio. `?modo=lectura`: cabecera «Reglas de una rifa», sin portada, sin «Ten a mano» y sin dock. Se abre desde Inicio.

**Estados** R1: arriba, reglas 3 a 6, ejemplo, sin conexión (aviso al tocar «Crear cuenta»). Solo en código: modo lectura, «Cargando las reglas…», error de carga con Reintentar, hoja del documento, banda de ensayo.  
**Qué falla**
- La portada ocupa el 55 % del alto casi vacía y las reglas empiezan fuera de vista: sobra 1.595. `height: altoPortada` es fija (`bienvenida.tsx:92`) y la hoja sube 24 px encima. Con texto al 200 % se corta (por comprobar en teléfono).
- Las cifras van en monoespaciada dentro de la frase y se parten («14 / %»). Las seis reglas son cajas iguales. «Crear cuenta» sigue activo aunque las reglas no hayan cargado.

**Cómo queda**
1. Logo sobre lienzo blanco, título de 40/44 a la izquierda, un párrafo y la primera regla asomada en la primera pantalla. Se retira «Desliza para ver las reglas»: la regla que asoma ya lo dice.
2. Reglas como lista editorial: número grande tabular a la izquierda, regla en 16 seminegrita, porqué en 14. Sin cajas.
3. Ejemplo en el bloque. 4. «Ten a mano» como lista. 5. Enlace a las reglas completas y línea de +18.
- **Bloque**: Menta, el ejemplo de la moto (se está armando), con el total emitido como cifra protagonista. **Dock**: «Crear cuenta» (Trébol) y «¿Ya tienes cuenta? Ingresar» como enlace. En lectura, ninguno. **Vidrio**: sí, contenedor del dock y barra superior en modo lectura. No en reglas ni ejemplo.
- Cargando: esqueleto con forma de lista. Error: «No pudimos cargar las reglas» en su sitio; «Crear cuenta» sigue disponible porque R1 no es requisito técnico, pero el error queda a la vista. Movimiento: las reglas entran con opacidad y 8 px, 300 ms, una sola vez. Android: barra sólida en lectura.

**Dos niveles**
- **De dónde sale el nivel:** aquí no hay rifa. R1 explica el nivel que tendría **una rifa creada hoy**, y eso lo debe decir la API junto con las reglas (pedido: `obtenerReglas()` entrega los niveles abiertos para rifas nuevas y qué reglas aplican en cada uno). No se deduce de las rifas existentes ni de una variable de la app.
- **Si solo hay uno abierto:** se explica solo ese. **Si conviven los dos:** primero las reglas comunes y después «Dos formas de rifar en Clover», dos secciones con su sello, qué se revisa y qué se paga. **Si el dato no llega:** no se afirma ninguna garantía; se muestra el error de carga. **Modo lectura:** explica el mismo nivel que una rifa nueva. Para una rifa ya creada mandan su panel y su detalle de garantías, no esta pantalla.
- **Se quita en V:** regla 01 (derechos), regla 06 (póliza), las filas «Pagas por adelantado» y la frase de devolución del ejemplo, y «póliza» en la línea de comisión. **Se reemplaza en V:**

| Hoy | V |
| --- | --- |
| Rifas legales. Reglas claras. | Rifas revisadas. Reglas claras. |
| …conoce lo que pide la ley en Colombia. Estas reglas te protegen… | Antes de empezar, conoce qué revisa Clover y qué te pedimos. Estas reglas te protegen a ti y a quienes te compran. |
| Seis reglas para cada rifa | «{N} reglas para cada rifa», con N contado de la lista (4 si siguen las otras cuatro) |
| Son de la ley de juegos… Te las mostramos todas… / Lo pone la ley. Cuentan por el mes… | Te las mostramos todas antes de que pagues algo. / Cuentan por el mes en que envías cada rifa a revisión. |
| Da tiempo para revisar, tramitar la autorización y vender sin afanes. | Da tiempo para revisar y vender sin afanes. |
| Además pagas la comisión de Clover y la póliza. Antes de pagar ves cada valor en el simulador. | Además pagas la comisión de Clover. Antes de pagar ves el valor en el simulador. |

- **Frase honesta en V**, en 16, entre las reglas y el ejemplo: «Las rifas que creas hoy no tienen todavía autorización de operador. Clover verifica tu identidad y el premio, y aprueba cada rifa a mano antes de publicarla.» La numeración se recalcula (01 a N): no queda un hueco donde estaba la póliza. En 5G todo conserva su texto actual, y las seis reglas siguen siendo seis.

**Componentes**
| Parte | Sistema | Local que se retira |
| --- | --- | --- |
| Reglas, «Ten a mano» | Lista + ElementoLista | tarjetas de `ReglasRifa`, `TenAMano` |
| Ejemplo | Bloque Menta + Resumen | caja del ejemplo |
| Carga y error | Esqueleto, EstadoError | `Cargando`, `ErrorCarga` |
| Pie y documento | Dock; HojaInferior alta | `PieConEnlace`; `HojaDocumento` sube al sistema |
### R2 · Registro
`app/alta/registro.tsx`, `src/flujos/f4/validar.ts`, `src/flujos/f4/archivos.ts`  
**Hoy hace**
- [ ] «Paso 1 de 3 · Tu cuenta», «Crea tu cuenta de rifador», «Te enviamos un código para confirmar que eres tú. No necesitas contraseña.» «¿Cómo quieres entrar?»: Correo o Celular, con teclado, autocompletado, ayuda y formato propios (+57, 300 000 0000).
- [ ] «¿A nombre de quién vas a rifar?»: persona natural (nombre completo, cédula) o jurídica (razón social, NIT con dígito de verificación, nombre y cédula del representante legal, certificado de existencia).
- [ ] Certificado: «De la Cámara de Comercio, expedido hace menos de 30 días. Solo PDF, hasta 10 MB.», fecha de expedición, Cambiar. Si solo se admite PDF va directo al selector. Aviso: «En el paso 2, el representante legal se verifica con su cédula y una selfie…»
- [ ] Tres casillas separadas: mayor de 18 (y poder para actuar por la empresa), Términos y condiciones para rifadores, Política de tratamiento de datos. Las dos últimas abren su documento.
- [ ] «Continuar» valida todo, sube al primer error y lleva a `/alta/codigo`. Foco encadenado entre campos. «¿Ya tienes cuenta? Ingresar». Mensajes exactos de `validar.ts` (los fija `f4-alta.test.tsx:112-128`).

**Estados** R2: inicial, jurídica, natural, celular, errores, hoja del certificado (Elegir archivo / Fotos / Tomar foto), certificado vencido, cuenta existente, NIT registrado (Hablar con soporte), «Enviando código…», error de red. Solo en código: archivo inválido, hojas de documentos.  
**Qué falla**
- Jurídica es un solo rollo: sobra 1.046 a 1.194 y hay hasta 18 controles de tres temas.
- **Función:** con cuenta o NIT existentes «Continuar» no hace nada visible (`registro.tsx:206`) y el aviso queda arriba, fuera de vista. **Función:** todo rechazo «invalido» de la API se muestra como «Ya hay una cuenta», y los demás errores como falta de conexión.
- Segmentado de 40 px de alto con letra de 12. «Continuar» deshabilitado con contraste 2,12. La casilla con error no marca su recuadro ni se asocia al mensaje para el lector de pantalla.

**Cómo queda**
Sigue siendo «Paso 1 de 3», repartido en tres pantallas de un tema, sin quitar ningún campo:
1. **Contacto y tipo**: correo o celular; a nombre de quién.
2. **Tus datos o tu empresa**: natural (2 campos) o jurídica. En jurídica el certificado va **primero**, y después los campos. Hoy no hay lectura del archivo: no se promete autollenado.
3. **Declaraciones**: resumen corto de lo escrito con «Cambiar», las tres casillas y «Continuar», que envía el código.
- **Bloque**: ninguno. **Dock**: «Continuar» (Trébol), siempre activo: al tocarlo muestra qué falta. **Vidrio**: sí, dock y barra de pasos. Se valida al salir de cada campo y otra vez al continuar. Un error de otra pantalla lleva a ella con el foco puesto. Volver conserva lo escrito. Cuenta o NIT existentes: aviso junto al campo, con «Ingresar» o «Hablar con soporte», y el dock lo repite.
- iOS: teclado con «Siguiente». Android: atrás del sistema retrocede una subpantalla.

**Dos niveles**
- **Qué cambia:** casi nada, porque se registra la persona y no una rifa. No se quita ningún campo; conteo igual. «Representante legal» y «certificado de existencia y representación legal» se quedan: nombran una figura y un documento, no califican la rifa. Ver Dudas.
- Los Términos enlazados deben ser los del nivel abierto. En V, en Declaraciones: «Clover verifica tu identidad y el premio, y aprueba cada rifa a mano. Las rifas que creas hoy no tienen todavía autorización de operador.» No es una casilla. El texto de los términos lo aporta el usuario; aquí no se redacta.

**Componentes**
| Parte | Sistema | Local que se retira |
| --- | --- | --- |
| Avance y tipo de persona | BarraPasos; GrupoOpciones | `Avance`; `OpcionRadio` |
| Campos y casillas | Campo + Entrada; Casilla con error | `ErrorCampo`; `ErrorCasilla` |
| Certificado y su origen | CargaArchivo; HojaInferior | `ZonaCarga`, `ArchivoFila`; `HojaOrigen` sube al sistema |
### R2.1 · Código
`app/alta/codigo.tsx`  
**Hoy hace**
- [ ] «Escribe el código», «Lo enviamos a …», «Cambiar correo» o «Cambiar celular». Seis casillas con un solo campo: pega, autocompleta desde SMS y envía al llegar a seis.
- [ ] «El código no coincide. Te quedan N intentos.» (3); «Superaste los intentos. Pide un código nuevo en mm:ss.» (10 min); «Este código venció. Pide uno nuevo.» «Puedes pedir otro código en 00:44», «El código vence en 10 minutos.», «Te enviamos un código nuevo.»
- [ ] Al acertar reinicia la pila en `/alta/verificacion`. Recupera el foco al volver a la app.

**Estados** R2.1: vacío, lleno, error, verificando, sin intentos, vencido, reenviado, por celular. Solo en código: éxito.  
**Qué falla**
- **Función:** `verificarCodigo` y `reenviarCodigo` no atrapan errores (`codigo.tsx:86,105`). Si falla la red, queda en «Verificando…» sin salida.
- Las casillas miden 328 px fijos (`componentes.tsx:230`); en un teléfono de 360 caben 320. Alto 56 y cifra 28 fijos: no crecen con el texto grande.
- Sin intentos o vencido, sigue diciendo «El código vence en 10 minutos.» Vibra tres veces al fallar (`Vibration`), contra «nunca como castigo».

**Cómo queda**
1. H1, destino y «Cambiar». 2. Casillas flexibles a todo el ancho. 3. Una sola línea de estado debajo: vence, no coincide, venció o sin intentos; nunca dos a la vez. 4. Reenviar, con su cuenta regresiva.
- **Bloque**: ninguno. **Dock**: «Continuar» (Trébol), sobre el teclado; vencido o sin intentos pasa a «Pedir un código nuevo». **Vidrio**: sí, dock. Estado nuevo sin conexión: «No pudimos verificar el código. Revisa tu conexión e inténtalo de nuevo.», con el código aún escrito. Acierto: las casillas pasan a Menta con Giro de 12°, 420 ms, y háptica leve. Error: borde y texto rojo, sin vibrar.

**Componentes**
| Parte | Sistema | Local que se retira |
| --- | --- | --- |
| Casillas | CodigoVerificacion (falta el estado de éxito) | `CampoCodigo` |
| Cuenta regresiva y reenvío | Cuenta; Aviso éxito | cálculo y aviso locales |
### R3.0 · Verificación
`app/alta/verificacion/index.tsx`  
**Hoy hace**
- [ ] «Paso 2 de 3 · Tu identidad». Jurídica: «Verifica al representante legal», con nombre y empresa. Natural: «Verifica tu identidad», «Lo haces una sola vez. Tarda unos 3 minutos.»
- [ ] Cuatro filas: Cédula: frente, Cédula: reverso, Autorización de datos biométricos, Selfie con prueba de vida. Estados: Pendiente, Lista, «Toma la foto otra vez», «Primero da la autorización». «Tus fotos viajan cifradas y solo se usan para verificarte. Cómo cuidamos tus datos» (documento).
- [ ] «Completa los cuatro pasos para enviar.» y «Enviar» deshabilitado hasta tener los cuatro. «Más tarde» abre «¿Terminas después?» (Seguir verificando / Terminar después, que va a Inicio). En Android el atrás abre esa hoja.

**Estados** R3.0: pendiente, listo, error de foto, enviando («No cierres esta pantalla.»), error de envío («Tus fotos siguen guardadas en este celular…», Reintentar), hoja de salida, natural. Solo en código: documento.  
**Qué falla**
- La única acción visible es un botón gris (2,12). Hay que adivinar qué fila tocar. La fila bloqueada tiene contraste 2,52.
- «Guardamos lo que ya hiciste» solo es cierto mientras la app esté abierta: vive en memoria (`src/flujos/f4/estado.ts:4-5`). «Enviando» muestra un esqueleto de lista, que parece carga y no envío.

**Cómo queda**
1. H1. 2. Bloque. 3. Las cuatro filas, todas tocables; la bloqueada explica por qué. 4. Línea de privacidad con su enlace.
- **Bloque**: Menta, «{N} de 4 listos» como cifra y qué sigue en una frase. **Dock**: Trébol con el paso que sigue: «Tomar el frente», «Tomar el reverso», «Dar la autorización», «Tomar la selfie» y, al final, «Enviar». Encima, «Completa los cuatro pasos para enviar.» mientras falten. **Vidrio**: sí, dock y barra superior. Error de foto: esa fila en blanco con texto rojo y el dock dice «Repetir el frente».
- Enviando: el bloque cambia a «Enviando tus fotos…» con avance y «No cierres esta pantalla.»; las filas quedan quietas. Al completar un paso, la marca entra con Giro y háptica leve.

**Componentes**
| Parte | Sistema | Local que se retira |
| --- | --- | --- |
| Filas | ElementoLista | `FilaPaso` |
| Privacidad y salida | texto + Enlace; HojaInferior | caja gris con `CajaIcono`; hoja local |
### R3.P · Permiso de cámara
`app/alta/verificacion/permiso.tsx`, `src/permisos.tsx`  
**Hoy hace**
- [ ] Previa: «Clover necesita tu cámara», para qué se usa, puntos, «Ahora tu celular te pedirá el permiso.», Continuar y «Ahora no». Negado: «La cámara está desactivada para Clover», cómo activarla, Abrir Ajustes, Subir desde Fotos (solo cédula), «Verifícate por videollamada».
- [ ] Al volver de Ajustes con el permiso dado abre la captura sola. Destinos: frente, reverso, selfie, certificado, certificación.

**Estados** R3.P: previa, diálogo del sistema (simulado solo en web), negado. Solo en código: vuelta de Ajustes.  
**Qué falla**
- Negado habla de la selfie y ofrece videollamada aunque se venga del certificado (`permiso.tsx:91,99`). Para el certificado, conceder solo regresa (`:42`) y hay que volver a tocar «Tomar foto».
- Android: una negativa que aún se puede preguntar se trata como definitiva y manda a Ajustes (`src/permisos.tsx:23`). `PermisoPrevio` y `PermisoNegado` de `src/locales/estados.tsx` no se usan en ninguna parte.

**Cómo queda**
Una sola pantalla para toda la app, con el motivo como parámetro (cédula, selfie, documento, video, notificaciones, fotos). Ícono en caja Menta, qué ganas, una frase de para qué y la alternativa sin permiso.
- **Bloque**: ninguno. **Dock**: previa «Continuar» (Trébol) + «Ahora no»; negado «Abrir Ajustes» («Abrir configuración» en Android) + la alternativa de ese motivo. **Vidrio**: sí, dock. Conceder siempre sigue al destino. La videollamada solo sale en cédula y selfie. Si Android permite preguntar otra vez, el botón vuelve a pedirlo.

**Componentes**
| Parte | Sistema | Local que se retira |
| --- | --- | --- |
| Pantalla | Pantalla de permiso (nueva); el diálogo web se queda, solo para revisión | la de R3.P, `PermisoPrevio`, `PermisoNegado` |
### R3.1 y R3.2 · Cédula, frente y reverso (marco de cámara de toda la app)
`app/alta/verificacion/cedula.tsx`, `app/alta/verificacion/camara.tsx`  
**Hoy hace**
- [ ] «Cédula: frente · 1 de 4» / «Cédula: reverso · 2 de 4». Cerrar vuelve al resumen. Antes: ilustración, tres consejos, «Sirven la cédula amarilla con hologramas y la cédula digital.», Tomar foto, Subir desde Fotos.
- [ ] Captura: guía, «Encuadra el frente de tu cédula», «Buscando las cuatro esquinas…», «Quieto, ya casi…», linterna, obturador y toma automática. Error con un solo motivo y qué hacer: borrosa, esquinas, reflejo, oscura, cara, no es cédula. Tomar otra vez / Subir desde Fotos.
- [ ] Lista: «Se lee bien», «Leímos: nombre · C.C.», Usar esta foto / Tomar otra. No coincide con el registro: explica el número y ofrece «Corregir el registro».

**Estados** R3.1/R3.2: antes, capturando, detectada, error (6 motivos), lista, no coincide, reverso. Solo en código: sin cámara (fondo simulado). La captura 036 salió como «lista»: la toma automática se dispara a los 3,2 s.  
**Qué falla**
- «No coincide» titula «Se lee bien» y deja «Usar esta foto» como acción principal (captura 040).
- La cámara es una caja gris dentro de una pantalla blanca, y la guía mide 310 px fijos. Los textos se ubican con márgenes fijos (`196 + 56`); al 200 % se montan sobre la guía (por comprobar en teléfono).
- «Subir desde Fotos» desaparece justo durante la captura. Entre frente y reverso obliga a volver al resumen. Vibra al fallar (`cedula.tsx:178`).

**Cómo queda · marco único (cédula, selfie, documento, video)**
1. A sangre, fondo negro. 2. Arriba, cerrar y linterna en círculos de vidrio oscuro. 3. Instrucción sobre velo, 16 seminegrita, máximo dos líneas. 4. Guía blanca proporcional al ancho, con esquinas; pasa a Trébol cuando está lista. 5. Obturador blanco de 72 en la zona del pulgar. 6. «Subir desde Fotos» a la izquierda, siempre.
- **Revisión**: la toma a pantalla completa, lo que leímos, «Usar» y «Repetir». **Bloque**: ninguno (cámara negra). **Dock**: en la revisión. **Vidrio**: sí, circulares oscuros; no en el resultado leído. «Antes» se conserva solo la primera vez, sobre blanco, con la ilustración redibujada. Al usar el frente se pasa directo al reverso. Error: la toma queda de fondo; motivo y qué hacer en superficie blanca, «Repetir» como principal.
- No coincide: título «El número no coincide», principal «Corregir el registro», secundaria «Tomar otra». «Usar esta foto» deja de ofrecerse. Es cambio de función: ver Dudas. Movimiento: guía de blanco a Trébol en 150 ms y háptica leve al capturar. El lector de pantalla anuncia cada instrucción. **Variante documento** (R5, crear rifa, entrega): guía vertical. **Variante video**: sin guía, con tiempo. Se detallan en sus flujos.

**Componentes**
| Parte | Sistema | Local que se retira |
| --- | --- | --- |
| Captura y revisión | MarcoCamara a sangre, con estado revisión (nuevo) | `camara.tsx`, `EsquinasGuia`, pantalla «lista» |
| Ilustración | sube al sistema, redibujada con la forma nueva | `IlustracionCedula` |
### R3.3 · Autorización biométrica
`app/alta/verificacion/biometria.tsx`  
**Hoy hace**
- [ ] «3 de 4», «Tu cara, solo para verificarte» y el párrafo de dato sensible. Cuatro puntos: para qué, quién, cuánto tiempo (90 días) y tus derechos. «No es obligatorio autorizarlo. Si no lo haces, te verificamos por videollamada.»
- [ ] Casilla propia, separada de los términos: «Autorizo a Clover a tratar mi imagen facial para verificar mi identidad.» y «Lee la autorización completa». «Autorizar y seguir» lleva a la selfie. «Prefiero no autorizarlo» abre la videollamada (10 minutos, hasta 3 días hábiles).

**Estados** R3.3: sin marcar, marcada, hoja de videollamada. Solo en código: documento.  
**Qué falla**
- **Promete algo que no existe:** «consultar, corregir o retirar este permiso en Perfil, Privacidad» (`biometria.tsx:81`). Perfil no tiene esa pantalla.
- La casilla queda pegada al dock y el enlace fuera de vista (sobra 59, captura 043). Dock de tres pisos y botón deshabilitado con 2,12.

**Cómo queda**
1. H1. 2. Párrafo. 3. Los cuatro puntos como lista sin caja. 4. «No es obligatorio…» en 16. 5. Casilla y enlace juntos.
- **Bloque**: ninguno. **Dock**: «Autorizar y seguir» (Trébol) y «Prefiero no autorizarlo» del mismo tamaño y a la vista: el consentimiento es libre. **Vidrio**: sí, solo el contenedor; el texto legal nunca. Tocar «Autorizar y seguir» sin marcar señala la casilla y anuncia «Marca la casilla para autorizar.» No la marca por la persona. **Dos niveles:** igual en ambos. «Autorizo» y «autorización» hablan del dato personal, no de la rifa.

**Componentes**
| Parte | Sistema | Local que se retira |
| --- | --- | --- |
| Puntos y casilla | Lista; Casilla con error | `ListaIconos` |
| Videollamada | HojaInferior | `HojaVideollamada` se queda como contenido |
### R3.4 · Selfie
`app/alta/verificacion/selfie.tsx`  
**Hoy hace**
- [ ] «4 de 4», «Ahora, una selfie en vivo», tres consejos, Empezar. Óvalo con cuatro instrucciones en orden (dentro del óvalo, derecha, izquierda, parpadea), anillo por tramos y «Paso 2 de 4». Automático, sin obturador. «Listo, procesando…», «Listo, ya tenemos tu selfie», Seguir.
- [ ] Errores: no es en vivo, varias caras, cara tapada, oscuro. «Intentar otra vez»; tras 3 fallos, «¿Sigue sin funcionar? Verifícate por videollamada».

**Estados** R3.4: antes, instrucciones 1 a 4, procesando, lista, errores (4), tercer fallo.  
**Qué falla**
- Otra cámara distinta: blanca, con anillo Trébol de 4 px sobre blanco (2,6, no llega a 3).
- Óvalo de 360 de alto fijo: con título y texto al 200 % no cabe (por comprobar en teléfono). No se puede repetir una selfie lista. En error el aviso queda en el dock, lejos del título.

**Cómo queda**
- Marco de R3.1 con guía ovalada proporcional, anillo Trébol sobre negro (8,1) y **sin obturador**: la prueba es automática y no se simula un botón. Sin «Subir desde Fotos», como hoy, porque debe ser en vivo. Instrucción arriba en 20 seminegrita, por la distancia al teléfono, anunciada al cambiar, con «Paso 2 de 4». **Bloque**: ninguno. **Dock**: antes «Empezar»; al final «Usar» y «Repetir». **Vidrio**: sí, circular de cerrar.
- Cada paso cumplido: tramo del anillo en 300 ms y háptica leve. Reducir movimiento: el tramo aparece sin girar.

**Componentes**
| Parte | Sistema | Local que se retira |
| --- | --- | --- |
| Captura y errores | MarcoCamara modo rostro + anillo (nuevo) | óvalo, anillo y aviso locales |
### R4 · Estado de la verificación
`app/alta/estado.tsx`, `src/flujos/f4/historia.ts`  
**Hoy hace**
- [ ] Aprobada: «Identidad verificada», texto por tipo de persona, línea de tiempo, «Qué sigue» y Continuar a la cuenta bancaria. «Tu perfil muestra la insignia de rifador verificado. La pone Clover; no se edita.»
- [ ] En revisión: «Estamos revisando tus datos», «Respuesta a más tardar», «Normalmente es en menos de 1 día hábil…», «Mientras tanto», Continuar e «Ir al inicio». Videollamada: a dónde escribimos para agendarla y «Hasta 3 días hábiles.»
- [ ] Rechazada: cinco motivos con miniatura, «Cómo corregirlo», «Puedes corregir y reenviar las veces que necesites.», «¿Crees que es un error? Escríbenos» y un botón por motivo. Hoja «¿Te avisamos cuando tengamos respuesta?» y permiso. Tirar para actualizar.

**Estados** R4: aprobada, revisión, notificaciones, videollamada, rechazada (reverso, frente, selfie, Cámara, vencida). Solo en código: cargando, error con Reintentar, diálogo.  
**Qué falla**
- **Función grave:** con datos reales el motivo se adivina: si el texto no dice «borrosa», manda a repetir el reverso (`estado.tsx:63`). Un rechazo por selfie, cédula vencida o Cámara pide la foto equivocada. **Función grave:** la fecha límite es fija, «05/03/2025 · 18:00» (`historia.ts:15`, `estado.tsx:198`, `inicio.tsx:278`), aunque `respuestaEstimada` ya llega (`tipos.ts:146`).
- «Falta corregir una foto» y «Lo demás quedó bien» salen también cuando lo malo es el certificado. La hoja de notificaciones se abre sola a los 600 ms y tapa el estado recién leído (capturas 052 y 054).

**Cómo queda**
- **Aprobada**: bloque **Trébol** (logro) con «Identidad verificada», «Qué sigue» y línea de tiempo recogida. Dock **negro**: «Registrar mi cuenta bancaria». **En revisión y videollamada**: bloque **Menta** con la fecha límite real como cifra. Si no llega, el texto del plazo, nunca una fecha inventada. Dock Trébol «Continuar» e «Ir al inicio».
- **Rechazada**: **sin bloque**. H1, motivo real sobre blanco con ícono rojo, pasos numerados y línea de tiempo. Dock Trébol con la corrección. **Motivo desconocido**: se muestra el texto de la API tal cual y el dock lleva a R3.0, donde se elige qué repetir. Nunca se supone. **Vidrio**: sí, dock y barra superior. Notificaciones: fila dentro de «Mientras tanto» con «Activar»; no se abre sola. Aprobada: Giro de 12° en la insignia, 420 ms, y háptica leve.

**Dos niveles**
- Nada se quita: se verifica a la persona y vale en los dos niveles. Se agrega en Aprobada, en «Qué sigue»: «Ya eres un rifador verificado. El premio lo verificamos en cada rifa, cuando la envías a revisión.» La insignia de la persona se llama «Rifador verificado» y no usa el sello «Verificada por Clover», que es de la rifa. Aprobar la identidad no aprueba ninguna rifa.

**Componentes**
| Parte | Sistema | Local que se retira |
| --- | --- | --- |
| Encabezado, historial y motivo | Bloque + InsigniaVerificado; Pasos; Aviso de corregir (nuevo) | caja gris de 72; `LineaTiempo`; tarjeta de borde rojo |
### R5 · Cuenta bancaria
`app/cuenta/datos-bancarios.tsx`  
**Hoy hace**
- [ ] Tres entradas: alta («Paso 3 de 3», «Lo hago después»), Inicio y Perfil (sin avance; vuelve atrás). «¿Dónde te enviamos el dinero?», «Aquí te desembolsamos lo recaudado después de entregar el premio…»
- [ ] Titular bloqueado con NIT o cédula. Banco en hoja con buscador sin tildes. Ahorros o Corriente. Número y confirmación en grupos de cuatro. Certificación bancaria de menos de 30 días a nombre del titular. Aviso de que se revisa y de que cambiar de cuenta pide código y certificación nueva.
- [ ] Guardar: «Cuenta guardada. La confirmamos en máximo 1 día hábil.» y sigue a Inicio o atrás. «¿Lo dejas para después?» y «¿Sales sin guardar?».

**Estados** R5: vacío, normal, errores, titular distinto, número distinto, certificación vencida, ilegible, archivo inválido, leyendo, bancos, guardando, éxito, error de red, después, salir, natural, desde Perfil.  
**Qué falla**
- **Se contradice:** «Solo PDF, hasta 10 MB.» y debajo «PDF o foto, máximo 10 MB» (`datos-bancarios.tsx:352`). El límite real es PDF. Desde Perfil abre vacío aunque ya haya cuenta (`Rifador.cuentaBancaria`).
- Con titular distinto, «Guardar» queda gris sin decir por qué y el error está al final (sobra 746). El éxito aparece arriba, lejos del botón que se tocó.

**Cómo queda**
1. H1 y para qué. 2. Titular como fila de dato, sin parecer campo. 3. **Certificación primero**. 4. Banco, tipo, número y confirmación. 5. Aviso de revisión.
- **Bloque**: ninguno; todavía no hay plata. **Dock**: «Guardar» (Trébol) y, en el alta, «Lo hago después». **Vidrio**: sí, dock; no en números de cuenta. Un solo texto de formato, desde `LIMITES_ARCHIVO`. Titular distinto: el error va junto a la certificación y tocar «Guardar» lleva ahí. Con cuenta registrada: primero «Banco · Ahorros · termina en 4321» y su estado, con «Cambiar cuenta».
- Éxito: la pantalla pasa a confirmación y espera el toque en «Ir al inicio»; no salta sola a 1,5 s. **Dos niveles:** igual en ambos.

**Componentes**
| Parte | Sistema | Local que se retira |
| --- | --- | --- |
| Banco y tipo | Selector + HojaInferior con buscador; Segmentado de 48 | selector, hoja y segmentado de 40 |
| Certificación | CargaArchivo | `ZonaCarga`, `ArchivoFila` |
### R6 · Inicio
`app/(pestanas)/inicio.tsx`, `src/flujos/f4/inicio.ts`  
**Hoy hace**
- [ ] Logo y campana a `/cuenta/notificaciones`. «Hola, Motos del Valle», «Lunes 30/11/2026», «Actualizado 9:41» al tirar. «Ventas de hoy»: 38 boletos, $ 3.040.000, «En todas tus rifas en venta.» Sin ventas: «Hoy aún no hay ventas. Compartir tu rifa ayuda.» y Compartir.
- [ ] Cupo: «Te queda 1 rifa en noviembre» o «Ya creaste 2 rifas en noviembre. Podrás crear otra desde el 01/12/2026.», «Cuentan por el mes en que envías la rifa a revisión.», Crear rifa o Preparar un borrador.
- [ ] Rifas activas: estado, título, sorteo, lotería, días, «640 de 1.000 boletos · 64 %», recaudo, disponibles, número de resolución. Llevan al panel o a revisión. «Ver todas mis rifas». Pendientes: perfil público, cuenta bancaria, verificación, preguntas, mensajes, video en revisión.
- [ ] Avisos de verificación pendiente o rechazada. «Entérate de cada venta» (Activar, Descartar). Vacío: «Aún no tienes rifas» y «Repasa las seis reglas». Tocar Inicio otra vez sube al principio.

**Estados** R6: hoy, vacío, sin cupo, sin ventas, notificaciones, verificación pendiente, verificación rechazada, sin conexión, cargando, error.  
**Qué falla**
- La acción más visible es «Crear rifa»; lo urgente queda bajo el pliegue (sobra 416 a 596).
- «Ver estado» mide 83 × 21 y «Corregir» 63 × 21 (mediciones 76 y 77). **Función:** «Corregir» abre `/alta/estado?variante=rechazada` (`inicio.tsx:286`), que fuerza el motivo y las fechas de ejemplo.
- **Función:** si falla una de las consultas, cae todo el inicio (`inicio.tsx:60`), y los `pendientes` de la API se ignoran. Todo lo que no está «En venta» se rotula «En revisión» (`inicio.tsx:444-474`), aunque hay 10 estados.

**Cómo queda**
1. Logo, campana y saludo con fecha.
2. **Bloque**: Pino, «Hoy vendiste», recaudo como cifra protagonista, boletos debajo y «En todas tus rifas en venta.»
3. Pegado, **«Tu siguiente paso»**: una tarjeta blanca y el único botón Trébol. Orden: corregir lo que frena; terminar verificación o cuenta; responder preguntas o mensajes; compartir si hoy no hay ventas; crear rifa.
4. Rifas activas: foto o marcador Menta, título, barra con su cifra, recaudo, sorteo y sello.
5. Resto de pendientes en lista. 6. Cupo en fila compacta con su texto completo y Crear rifa o Preparar un borrador.
- **Dock**: ninguno; van las pestañas. **Vidrio**: sí, pestañas y barra al desplazarse; no en el bloque ni las tarjetas. Vacío: bloque Menta de bienvenida y siguiente paso «Crear tu primera rifa»; conserva el enlace a las reglas. Sin ventas: el bloque queda Pino con «$ 0» y el paso es compartir. Sin conexión: datos guardados con su hora real. Error parcial: solo falla su sección, con Reintentar. Cargando: esqueleto con esta misma forma.
- La cifra cuenta una vez al entrar, 600 ms; con reducir movimiento aparece fija. Notificaciones: fila descartable bajo el siguiente paso.

**Dos niveles** (los decide cada rifa; en la misma lista pueden salir los dos)
- **5G:** sello «5 garantías» y el número de autorización real, solo si llega. **V:** sello «Verificada por Clover» y nada más; nunca «Res. 0000» ni «2 de 5». Hoy el número va suelto al pie (`inicio.tsx:502`). En V ese renglón no queda vacío: lo ocupa el sello. Renglones iguales.
- Estados: en V no salen «Radicada» ni «Autorizada»; el que sigue a la revisión se lee «Aprobada por Clover». La lectura de la tarjeta dice estado y nivel: «…, En venta. Verificada por Clover. Sorteo…». «Siguiente paso» en V nunca pide póliza, derechos ni autorización. Si la API manda un pendiente de esos para una rifa V, es un error de datos: se anota, no se pinta.
- «Repasa las seis reglas» pasa a «Repasa las reglas de una rifa»: sirve para cualquier conteo. La frase honesta no va en la tarjeta: va en crear, pagar y en el detalle de la rifa.

**Componentes**
| Parte | Sistema | Local que se retira |
| --- | --- | --- |
| Ventas y siguiente paso | Bloque Pino; tarjeta de acción (nueva) | tarjeta de ventas; avisos de verificación |
| Rifas | TarjetaRifa con sello por nivel | `TarjetaRifa` local |
| Pendientes, cupo y carga | ElementoLista; Esqueleto | filas, caja gris y esqueleto locales |
### Piezas comunes · entrada, pestañas, crear, sesión, permisos y estados
`app/index.tsx`, `app/(pestanas)/_layout.tsx`, `src/navegacion/HojaCrear.tsx`, `src/navegacion/AvisoSesion.tsx`, `src/permisos.tsx`, `src/locales/estados.tsx`  
**Hoy hace**
- [ ] Entrada: a R1 o a Inicio, según `altaHecha`. Pestañas: Inicio, Mis rifas, Crear (abre hoja y no cambia de pestaña), Mensajes con «N sin leer», Perfil.
- [ ] Hoja «¿Qué quieres crear?»: una rifa o un video. Con borrador: «quedó en el paso N de 6», Seguir con el borrador / Empezar otra rifa. Sin cupo: Preparar un borrador / Entendido.
- [ ] Sesión: «Abriste Clover en otro dispositivo», «Por seguridad, tu cuenta solo puede estar abierta en un dispositivo a la vez.», Ingresar de nuevo. Permisos de cámara, micrófono, fotos y notificaciones. Carga, error y vacío comunes.

**Estados** hoja: elegir, borrador, sin cupo. Pestañas: con y sin insignia. Permiso: sin pedir, concedido, negado. Solo en código: sesión reemplazada, fuentes cargando.  
**Qué falla**
- **Función:** «Empezar otra rifa» borra el borrador sin avisar ni confirmar (`HojaCrear.tsx:65`). **Función:** si la consulta falla o se toca antes de que llegue, se saltan el borrador y el cupo (`:26`, sin `catch`).
- `altaHecha` vive en memoria: al reabrir, quien ya tiene cuenta cae en R1. No hay pantalla de ingreso; «Ingresar de nuevo» deja en las reglas. `ErrorCarga` culpa siempre a la conexión. La insignia de mensajes no se refresca.

**Cómo queda**
- **Pestañas**: según la dirección. Crear, círculo negro con rol de botón. La insignia se actualiza al volver a la app. **Hoja de crear**: dos filas grandes. Mientras consulta, la fila de la rifa espera; si falla, lo dice y ofrece Reintentar. **Empezar otra rifa**: pide confirmar: «¿Empezar otra rifa? Se borra el borrador de «…». No se puede recuperar.», botones «Borrar y empezar» (rojo) y «Seguir con el borrador».
- **Sesión**: hoja sólida de un solo mensaje. **Permisos**: la pantalla única de R3.P; `usePermiso` se refresca al volver a la app. **Bloque**: ninguno. **Dock**: ninguno. **Vidrio**: sí, solo las pestañas; las hojas son sólidas.

**Dos niveles**
- «Paso N de 6» se vuelve «paso N de {total}», con el total del nivel del borrador. En V el paso de póliza no existe y quedan 5; `rutaPaso` (`HojaCrear.tsx:105`) debe buscar el paso por nombre y no por posición, o abre la pantalla equivocada. Detalle de «Una rifa» en V: «Clover revisa el premio y aprueba la rifa antes de publicarla.»

**Componentes**
| Parte | Sistema | Local que se retira |
| --- | --- | --- |
| Pestañas y hojas | BarraPestanas; HojaInferior, Dialogo | barra de `_layout.tsx`; `Hoja` |
| Estados | Esqueleto, EstadoError, EstadoVacio | `Cargando`, `ErrorCarga`, `Vacio` |
### Dudas y necesidades del flujo
**Para el usuario o la directora (dos niveles)**
1. En V, ¿siguen el premio mínimo del 40 %, el cupo de 2 rifas y los más de 30 días? Diseñado para que mande el dato: cada regla sale solo si la API dice que aplica, y el conteo se ajusta. Lo mismo el cupo de Inicio: sin cupo, la fila desaparece.
2. En V, ¿se cobra comisión y cuándo? Si el dato no llega, R1 no menciona ningún cobro.
3. ¿«Representante legal» y «certificado de existencia y representación legal» quedan fuera de la regla «ningún texto dice legal»? Propongo que sí: son nombres propios de la figura y del documento.
4. ¿Los Términos cambian por nivel? ¿Quien se registró en V vuelve a aceptar cuando se abra 5G? ¿Una rifa en curso puede pasar de V a 5G? Si pasa, el sello cambia con el dato.

- **Para `packages/datos-rifadores` (sesión web):** Nivel y garantías por rifa y por borrador; niveles abiertos para rifas nuevas; reglas con su nivel; total de pasos. Hoy no existe ninguno. Motivo de rechazo con código, no solo texto. `respuestaEstimada` ya llega y hay que usarla: el punto 7 de `BRECHAS-api.md` parece desactualizado.
- **Para el sistema:** Dock (vidrio y sólido, con enlace y aviso encima, sobre el teclado) y bloque protagonista en tres colores. MarcoCamara a sangre: revisión Usar/Repetir, anillo de progreso, linterna, modo automático y «Subir archivo». Sello de garantías en dos niveles, compacto y detalle. Pantalla de permiso única. Aviso de corregir (el Aviso actual no tiene error). CodigoVerificacion con éxito. Casilla con error. Tarjeta «siguiente paso». HojaInferior con buscador. Botón deshabilitado legible (el nuevo ya envuelve a dos líneas y trae háptica).
- **Bugs de función (se anotan, no se arreglan aquí):** R2 `registro.tsx:206`; R2.1 `codigo.tsx:86,105`; R3.P `permiso.tsx:42,91,99` y `permisos.tsx:23`; R3.3 `biometria.tsx:81`; R4 `estado.tsx:63,198`; R5 `datos-bancarios.tsx:352`; R6 `inicio.tsx:60,278,286,444`; HojaCrear `:26,65`; `app/index.tsx`. R4: al reenviar sin foto nueva se manda una referencia inventada («reverso-local»), y `puedeReintentar` no se usa aunque se promete reenviar siempre. «Guardamos lo que ya hiciste» (R3.0) exige guardar en el dispositivo o cambiar la frase.
- **Cambios que piden visto bueno:** R3.1 «no coincide» deja de ofrecer «Usar esta foto»; R4 no abre sola la hoja de notificaciones; R5 no salta sola tras guardar; R2 en tres subpantallas. Pruebas de `__tests__/f4-alta.test.tsx` que se deben actualizar a conciencia: «no deja enviar hasta tener los cuatro pasos» (el dock ya no dice «Enviar» desde el inicio) y las seis reglas (sumar el caso V).
- Selfie sobre negro: se pierde la luz que la pantalla blanca da a la cara. Por comprobar en teléfono con poca luz; si falla más, el velo de esta variante sube a blanco.

## 7. Flujo 5 · Crear rifa (R7 a R13, con TR1)
Rutas desde `apps/rifadores-movil/`. «V» = nivel «Verificada por Clover»; «5G» = nivel «Cinco garantías». Capturas: `rediseno/antes/completas/`, con el número de cada estado (081 a 156); los estados sin número se leyeron en el código. Medidas de `estados.json`; anchos de cifras nuevas calculados con los avances tabulares de `PlusJakartaSans-Bold/ExtraBold.ttf` (0,6 em por dígito), no vistos en pantalla.
### Marco común del asistente
`src/flujos/f5/componentes.tsx` (`MarcoPaso`), `src/estado/borrador.tsx`, `app/crear-rifa/_layout.tsx`, `src/locales/marco.tsx`
- **Hoy hace**
  - [ ] Seis pasos: Premio, Números y precio, Sorteo, Evidencias, Póliza, Resumen. Seis segmentos y «Paso N de 6 · nombre» (accesible «Paso N de 6: nombre»).
  - [ ] Paso 1: X «Cerrar y guardar borrador». Los demás: flecha «Paso anterior». En corrección: «Volver a la revisión», título «Corregir rifa», sin pasos ni guardar. «Guardar y salir»: guarda y vuelve a donde se entró, o a `/inicio`.
  - [ ] Guardado automático 600 ms después de cada cambio, en cola, y al cambiar de paso. Adopta el código RF y el `cierreVentas` de la API.
  - [ ] Región viva: «Guardando…», «Guardado HH:MM», «Sin guardar: {mensaje}» (por defecto «No pudimos guardar el borrador.»). `desde=resumen`: el botón dice «Volver al resumen» y regresa.
  - [ ] Al fallar una validación sube al primer error (`useIrAError`). Aviso breve de 4 s, anunciado. Banda de ensayo. «Cargando…» sin borrador o sin reglas. Previa de permiso a pantalla completa: ícono, título, texto, «Continuar», «Ahora no», y luego el diálogo del sistema.
- **Estados** cargando · guardando · guardado · sin guardar · desde resumen · corrección · permiso (previa, diálogo, negado, limitado).
- **Qué falla**
  - «Guardar y salir» sale aunque el guardado haya fallado: `guardar` no lanza y `useSalirAsistente` no mira `errorGuardado`. Se puede perder trabajo sin aviso.
  - Un fallo de guardado se ve igual que un guardado bueno (12 px gris). Además la línea es absoluta sin límite izquierdo (`componentes.tsx:352`, `:579`): un mensaje largo o texto grande se monta sobre el nombre del paso. En el paso 1, la X y «Guardar y salir» hacen lo mismo.
  - Con `desde=numeros` o `desde=evidencias` el botón dice «Siguiente» pero devuelve. Cabecera fija de 56 y títulos de una línea: se cortan con texto al 200 %. Teclado en Android: por comprobar en teléfono.
- **Cómo queda**
  - **Orden:** barra superior mínima (atrás o X · «Guardar y salir») → segmentos y «Paso N de M · nombre» → H1 en el contenido → formulario → dock. En el paso 1 queda la X sola, con su etiqueta accesible.
  - **Guardado:** se dice en su propia línea si no cabe al lado. Si falla, franja blanca con ícono, texto y «Reintentar»; «Guardar y salir» abre un diálogo: «No pudimos guardar. ¿Salir sin guardar?» (texto nuevo) con «Reintentar» y «Salir sin guardar». **Botón:** «Volver al premio» o «Volver a las evidencias» cuando la llegada fue desde ahí (texto nuevo).
  - **Bloque:** ninguno. **Dock:** vidrio con un botón Trébol; sólido en R8 y R12 porque lleva cifra. **Vidrio:** barra de pasos con contenido debajo y contenedor del dock. **iOS y Android:** en iOS, gesto de volver; en Android, atrás del sistema con el mismo guardado. Táctil 44 / 48. **Movimiento:** el segmento se llena en 300 ms y el paso entra en 300; háptica leve al avanzar. Con reducir movimiento, solo opacidad.
- **Dos niveles: la numeración la da la lista de pasos, no una constante**

  | | 5G | V |
  | --- | --- | --- |
  | Pasos | 6: Premio, Números y precio, Sorteo, Evidencias, Póliza, Resumen | 5: Premio, Números y precio, Sorteo, Evidencias, Resumen |
  | Después de Evidencias y antes de Resumen | Póliza | nada: van seguidos en los dos sentidos |
  | Último paso | «Paso 6 de 6 · Resumen» | «Paso 5 de 5 · Resumen» |
  - Hoy el 6 está escrito en `NOMBRES_PASO` y en cada pantalla (`<MarcoPaso paso={6}>`): cada pantalla pasa a decir su nombre de paso y el marco calcula N y M.
  - **El nivel lo fija la API, nunca el rifador ni la app.** Se lee al abrir el borrador y al llegar a Resumen.
  - **V → 5G:** aparece Póliza como pendiente y no se borra nada. Aviso en la pantalla actual, una vez y anunciado: «Tu rifa ahora lleva las cinco garantías. Falta el paso de póliza y cambió lo que pagas por adelantado.» En Resumen, el dock dice «Ir a la póliza» hasta completarla. Las cuentas se recalculan.
  - **5G → V:** Póliza sale de la barra; si estaba en `/crear-rifa/poliza`, pasa a Resumen. Aviso: «Esta rifa no lleva póliza. Ya no la pagas ni la subes.» La póliza cargada se conserva en el borrador, sin mostrarla ni enviarla, por si el nivel vuelve.
  - **Enlace directo a Póliza en V** (hoy lo ofrece `src/flujos/f7/guion.ts:340`): redirige a Resumen. **Con pago en curso** el nivel no cambia en pantalla; si la API lo rechaza por cambio de nivel, vuelve a Resumen con el aviso y la cifra nueva. Las casillas de R12 se desmarcan si cambia el nivel: aceptó otra cosa.
- **Componentes**

  | Parte | Sistema | Local |
  | --- | --- | --- |
  | Marco y barra | `Cabecera`, `BarraPasos` (falta estado de guardado) | `MarcoPaso` se queda solo como lógica de pasos y guardado |
  | Aviso, enlace, esqueleto, hojas, radios, permiso | `Notificacion`, `Boton` de texto, `Esqueleto`, `HojaInferior`, `Opcion`; la previa de permiso falta | `useAvisoBreve`, `Enlace`, `Esqueleto`, `HojaOpciones`, `Radio`, `CampoSeleccion`, `PantallaPermiso` se retiran |
### R7 · Premio
`app/crear-rifa/premio.tsx`
- **Hoy hace**
  - [ ] «¿Qué vas a rifar?» · «Cuéntanos del premio. Así lo verán los compradores.»
  - [ ] Cupo: «Al enviarla a revisión, esta rifa usa 1 de tus 2 rifas de noviembre.» Sin cupo: «Ya creaste 2 rifas en noviembre. Podrás crear otra desde el 01/12/2026.» y «Puedes dejarla lista como borrador y enviarla desde esa fecha.»
  - [ ] «Reglas del premio»: nuevo y sin uso; factura a nombre de {rifador}; «Nada de dinero, bienes usados, armas, alcohol ni tabaco.»; enlace «Qué no se puede rifar» (hoja de 9 puntos, «Escribir a soporte», «Entendido»).
  - [ ] Nombre (n/60, «Marca, modelo y año. Sin precios ni promesas.»), Categoría (hoja, 8 opciones), Descripción (n/600) con «Redactar con el asistente» → `/mensajes/asistente?contexto=rifa` e identificación «Asistente de Clover · Inteligencia artificial», Valor en pesos con ayuda. `foco=valor` enfoca el valor al llegar de R8 o R10.
  - [ ] Fotos: 3 a 8, JPG o PNG de hasta 10 MB, portada = primera, mover (mantener presionada, y acciones de lector «Mover antes / después»), quitar, avance por foto.
  - [ ] Video opcional: vertical, hasta 60 s, MP4 o MOV; Cambiar, Quitar, avance, duración y tamaño; aclara que los videos de Descubrir van aparte.
  - [ ] Permiso de fotos: previa, diálogo, negado con «Abrir Ajustes» (Android «Abrir configuración»), limitado con «Elegir más fotos». Android 13+ no pide permiso.
  - [ ] Errores: nombre, categoría, descripción, valor, mínimo de fotos con las que lleva, formato, peso, duración y orientación del video.
- **Estados** lleno 081 · vacío 082 · errores 083 · hoja categoría 084 · hoja no se puede rifar 085 · hoja agregar 086 · permiso previa 087, diálogo 088, negado 089 · limitado 090 · subiendo 091 · error de archivo 092 · sin cupo 093 · foco en valor · video cargando.
- **Qué falla**
  - 1.044 px de más bajo el borde, y en la primera pantalla solo caben Nombre y Categoría (081). Lo que vende la rifa, las fotos, queda al final. «Quitar foto» mide 24 × 24, y no se puede cancelar una foto que está subiendo.
  - Mover es un modo invisible: tras mantener presionada hay que tocar el destino, y solo lo dice la etiqueta accesible. Rejilla de ancho fijo 352: con margen 20 quedan 350 y se partiría a 3 columnas. Contador absoluto sobre la etiqueta: choca con texto grande.
- **Cómo queda**
  - **Orden:** H1 y bajada → sin cupo, si aplica → **Fotos** (portada grande 350 × 262 y tira de miniaturas; vacío: marcador Menta con Patrón Giro y «Agregar fotos») → Nombre → Categoría → Valor → Descripción y asistente → Video → Reglas del premio y cupo en dos líneas con enlace.
  - **Bloque:** ninguno. **Dock:** «Siguiente». **Vidrio:** solo marco. Cada miniatura con botón de quitar o cancelar de 44 / 48. El error nombra la foto: «Foto 4: pesa 12 MB. Súbela de hasta 10 MB.» (texto ajustado). Mover por arrastre real, con hueco visible, háptica al levantar y soltar, y las mismas acciones de lector. Sin cupo: superficie blanca con ícono arriba, no negra; se puede seguir editando.
  - **Dos niveles:** la ayuda del valor cambia. 5G: igual que hoy. V: «El valor de la factura, con IVA. Con él revisamos que el premio valga lo suficiente para tu rifa.» y sin «calculamos la póliza»; si la regla del mínimo no aplica: «El valor de la factura, con IVA. Lo ven los compradores.» El aviso de cupo solo sale si la API trae cupo.
- **Componentes**

  | Parte | Sistema | Local |
  | --- | --- | --- |
  | Fotos | falta rejilla reordenable; base `FotoPremio` | `RejillaFotos` sube al sistema como `FotosOrdenables` |
  | Campos, hojas, avisos | `Campo`, `Entrada`, `AreaTexto`, `Selector`, `HojaInferior`, `Aviso` | `ConContador`, `CampoSeleccion` y hojas locales se retiran |
### R8 · Números y precio
`app/crear-rifa/numeros.tsx`, `src/flujos/f5/Simulador.tsx`, `src/flujos/f5/cuentas.ts`
- **Hoy hace**
  - [ ] «Números y precio» · «Elige cuántos boletos y a qué precio. Las cuentas cambian al instante.»
  - [ ] Cantidad del catálogo: 100, 1.000, 10.000, 100.000 (este con `NOTA_POR_VALIDAR` anunciada, solo en ensayo). Ayuda con el rango y cuáles cifras ganan; cinco cifras usa la serie. Precio en pesos, múltiplos de $ 100, con el máximo para tu premio. «Tu premio: $ …» y «Cambiar» → R7.
  - [ ] Regla: total emitido con fórmula, premio mínimo («40 % del total emitido», chip Regla legal), estado anunciado: «Calculando…», «Cumple. Tu premio está justo en el mínimo.», «Cumple. Tu premio supera el mínimo.», «No cumple. Faltan $ X de valor de premio.» Pagas por adelantado, escenarios «Si vendes todo» y «Si vendes el 60 %», renglones completos en la hoja «Cómo se calcula» («Ver el cálculo completo»).
  - [ ] Notas: «Lo que te desembolsamos, menos lo que pagaste por adelantado. Son estimaciones: lo que vendas depende de tu rifa.», «Después de restar el premio», «Los boletos que no se vendan no participan en el sorteo.», «Porcentajes de ejemplo. Los valores finales los confirma Clover.», «Pasarela de pagos: 2,9 % de lo vendido.» y nota de ajuste.
  - [ ] Anuncio 800 ms después de cambiar: «Pagas por adelantado $ … Si vendes todo, te quedan $ … Si vendes el 60 %, te quedan $ …» Barra con teclado: «Pagas ahora» o «Premio mínimo», cumple o no, «Listo».
  - [ ] Errores: precio vacío, cero, múltiplo de $ 100 y «Con este precio, el premio debe valer al menos $ X. El tuyo vale $ Y. Baja el precio o la cantidad de boletos.» Si incumple: «Las cuentas aparecen cuando la rifa cumpla la regla del 40 %.», «Ajusta el precio o la cantidad para seguir.» y Siguiente apagado.
- **Estados** normal, premio justo 094 · teclado 095 · calculando 096 · incumple por precio 097 · incumple por cantidad 098 · hoja 099 · precio vacío 100 · precio cero 101 · póliza propia 102 · 100.000 por validar · sin valor de premio.
- **Qué falla**
  - Los dos escenarios van lado a lado con 149 px útiles; «$ 928.750.000» en mono 20 pide 156. Toda cifra desde $ 100.000.000 se parte.
  - La respuesta («te quedan») no está en la primera pantalla; hay 821 a 1.040 px de más. Lo más fuerte es lo que pagas.
  - Con precio vacío y teclado abierto, la barra dice «Pagas ahora — · Cumple el 40 %»: `cuentasR8.cumple` vale `true` sin cuentas. Es falso.
  - El anuncio de lector dicta ganancias aunque no cumpla, con cuentas que la pantalla oculta. Y «Si subes el precio o la cantidad, el premio ya no alcanza.» sale también cuando el premio supera el mínimo con holgura.
  - `formatearPesos` usa espacio normal: el «$» queda solo al final de la línea (097). Segmentos de 84 × 40, bajo el mínimo táctil; Siguiente apagado con contraste 2,12.
- **Cómo queda**
  - **Orden:** H1 → perilla Cantidad (4 opciones de 48 de alto, ayuda) → perilla Precio (cifra editable 40/44 con «$» fijo; ayuda o error debajo) → «Tu premio $ … · Cambiar» → medidor de la regla → **bloque Menta** → recibo → notas → dock.
  - **Medidor:** barra con marca del mínimo, «Total emitido» y «Premio mínimo» con cifra y chip, y el estado con ícono y texto. Justo: la barra llega exacta a la marca y la nota «Si subes el precio…» sale solo aquí. No cumple: barra corta en rojo con «Faltan $ X».
  - **Bloque:** Menta. Selector «Si vendes todo / Si vendes el 60 %», «Te quedan», cifra 40/44, base «1.000 boletos · $ 80.000.000», comparación siempre visible «Si vendes el 60 %, te quedan $ …», y «Ganancia estimada $ … · Después de restar el premio».
  - **Dock:** sólido, «Pagas ahora $ …» (24/28) y «Siguiente» Trébol. **Vidrio:** solo la barra de pasos. **Movimiento:** la cifra cruza en 150 ms, sin conteo; háptica leve al cambiar de cantidad y al pasar de no cumplir a cumplir.
- **Recibo.** Superficie blanca única con grupos y subtotales. Renglón: concepto y chip a la izquierda, cifra a la derecha que nunca se parte, fórmula debajo a todo el ancho. Sigue el escenario elegido en el bloque.

  | Renglón (origen) | 5G: fórmula | 5G: todo / 60 % | V: qué pasa | V: todo / 60 % |
  | --- | --- | --- | --- | --- |
  | Pagas ahora · Derechos de explotación (ley) | 14 % del total emitido | $ 11.200.000 | no existe | — |
  | Gastos de administración (A-21, si viene; origen de las reglas) | X % de los derechos | según reglas | no existe | — |
  | Impuesto de timbre (A-21, si viene) | X % de los derechos, si superan $ umbral; o «No aplica: los derechos no superan $ umbral» | según reglas | no existe | — |
  | Comisión Clover (supuesto) | 8 % del total emitido | $ 6.400.000 | igual, solo si el dato dice que va por adelantado | $ 6.400.000 |
  | Póliza (supuesto) | 2 % del valor del premio, con la aseguradora aliada | $ 640.000 | no existe | — |
  | Póliza propia (reemplaza la anterior) | No la pagas en Clover | $ 0 | no existe | — |
  | **= Pagas ahora** | | **$ 18.240.000** | | **$ 6.400.000** |
  | Entra · Ventas | N boletos × $ precio | $ 80.000.000 / $ 48.000.000 | igual | $ 80.000.000 / $ 48.000.000 |
  | Te devolvemos derechos (ley) | Pagaste $ A; el 14 % de lo vendido es $ B | — / + $ 4.480.000 | no existe | — |
  | Te devolvemos comisión (supuesto) | Pagaste $ A; el 8 % de lo vendido es $ B | — / + $ 2.560.000 | igual, si fue por adelantado | — / + $ 2.560.000 |
  | Te devolvemos gastos de administración | Pagaste $ A; el X % de los derechos ajustados es $ B | según reglas | no existe | — |
  | Te devolvemos impuesto de timbre (solo si se pagó) | Pagaste $ A; sobre los derechos ajustados es $ B | según reglas | no existe | — |
  | Ajuste de derechos y comisión, sin devolución | Ya pagaste lo justo | $ 0 / — | «Ajuste de comisión» | $ 0 / — |
  | Sale · Pasarela de pagos (supuesto) | 2,9 % de lo vendido | − $ 2.320.000 / − $ 1.392.000 | igual | − $ 2.320.000 / − $ 1.392.000 |
  | **= Te desembolsamos** | | **$ 77.680.000 / $ 53.648.000** | | **$ 77.680.000 / $ 49.168.000** |
  | Pagaste por adelantado | | − $ 18.240.000 | igual | − $ 6.400.000 |
  | **= Te quedan** | | **$ 59.440.000 / $ 35.408.000** | | **$ 71.280.000 / $ 42.768.000** |
  | Valor del premio | | − $ 32.000.000 | igual | − $ 32.000.000 |
  | **= Ganancia estimada** | | **$ 27.440.000 / $ 3.408.000** | | **$ 39.280.000 / $ 10.768.000** |
  - Ejemplo: moto de $ 32.000.000, 1.000 boletos a $ 80.000, sin administración ni timbre. Conceptos sin contar subtotales, si vendes todo / el 60 %: 5G, 8 / 9 (10 / 13 con administración y timbre); V con comisión por adelantado, 6 / 6; V sin adelanto, 4 / 4 (3 / 3 si no hay comisión). Tres casos de V, según el dato (la regla está en Dudas):

  | Comisión en V | Pagas ahora | Dónde sale la comisión | Te quedan, todo / 60 % |
  | --- | --- | --- | --- |
  | Por adelantado | $ 6.400.000 | «Pagas ahora», con su ajuste | $ 71.280.000 / $ 42.768.000 |
  | Se descuenta al desembolsar | $ 0 | «Sale»: «Comisión Clover · 8 % de lo vendido», − $ 6.400.000 / − $ 3.840.000 | $ 71.280.000 / $ 42.768.000 |
  | No se cobra | $ 0 | no hay renglón | $ 77.680.000 / $ 46.608.000 |
  - **Dock con adelanto en cero:** «Hoy no pagas nada» en 16/600 y «Siguiente». Sin «$ 0» grande. Se quitan el grupo «Pagas ahora», el renglón «Pagaste por adelantado» y la nota de ajuste; «Te desembolsamos» y «Te quedan» serían iguales, así que queda solo «Te quedan». Cero real y «sin cuentas» son distintos: sin cuentas el dock no lleva cifra ni frase. Si la comisión se descuenta después, se dice bajo el recibo y en R12: «Clover descuenta su comisión cuando te desembolsa.»
  - **Nota de ajuste:** 5G igual que hoy (con A-21, «Derechos, comisión, gastos de administración e impuesto de timbre se ajustan a lo que vendas al cerrar. La póliza no se devuelve.»). V con comisión por adelantado: «La comisión se ajusta a lo que vendas al cerrar.» V sin adelanto: no sale. **Anuncio en V sin adelanto:** «Hoy no pagas nada. Si vendes todo, te quedan $ … Si vendes el 60 %, te quedan $ …»
- **Casos**
  - **No cumple:** se retiran bloque y recibo, queda «Las cuentas aparecen cuando la rifa cumpla la regla del 40 %.», y el anuncio dice solo lo que falta.
  - **Vacío o cero:** bloque Menta con «Escribe el precio para ver tus cuentas.» (texto nuevo); sin recibo, sin cifra en el dock y sin «Cumple». **Sin valor de premio:** «Escribe el valor de tu premio para ver tus cuentas.» y «Ir al premio» (textos nuevos). **Calculando:** se conservan las cifras anteriores atenuadas y «Calculando…» anunciado; esqueleto solo la primera vez.
  - **Póliza propia:** renglón en $ 0; adelanto $ 17.600.000, te quedan $ 60.080.000 / $ 36.048.000, ganancia $ 28.080.000 / $ 4.048.000.
  - **Teclado abierto:** dock de una línea: «Pagas ahora $ …» (o «Premio mínimo $ …» si no cumple, o «Hoy no pagas nada»), «Cumple el 40 %» / «No cumple el 40 %» solo con cuentas, y «Listo».
  - **Hoja «Cómo se calcula»:** se conserva con su enlace; reutiliza el mismo recibo. La exigen el recorrido (099) y `__tests__/f5-cuentas.test.tsx`.
- **Cifras largas a 390 px** (350 útiles; 302 dentro del bloque; 310 dentro del recibo)

  | Cifra | Dónde | Ancho | ¿Cabe? |
  | --- | --- | --- | --- |
  | $ 500.000.000 | bloque, 40 px | 258 | sí, en 302 |
  | $ 1.213.750.000 (desembolso con premio de $ 500.000.000) | bloque, 40 px | 295 | sí, con 7 px de sobra: probar; si no, baja a 36 (266) |
  | − $ 500.000.000 | renglón, 16 px | 126 | sí; quedan 184 para concepto y chip |
  | $ 285.000.000 | dock, 24 px | 163 | sí, con el botón al lado |
  | $ 1.213.750.000 | subtotal a 200 % (20 → 40 px) | 295 | sí, en su propia línea |
  - Desde 130 % de texto la cifra del renglón baja a su línea y el dock se apila. La cifra del bloque no crece más allá del ancho: se ajusta a una línea. El subtotal va en 20 y no en 24 porque a 48 px mediría 354 y no cabría. Espacio duro entre «$» y la cifra, y entre «−» y «$».
- **Dos niveles (resto de la pantalla)**
  - La frase honesta va bajo el recibo, en 16 px, antes del dock: «Esta rifa no tiene todavía autorización de operador. Clover revisa tu identidad y el premio, y la aprueba a mano. Por eso no pagas póliza ni derechos.»
  - El chip «Regla legal» no puede salir en V: la API debe mandar otro origen. Si el mínimo sigue, chip «Regla de Clover»; si no, se quitan el medidor completo, el máximo del precio y los textos del 40 %, y queda «Total emitido» como línea simple. Cantidad: la ayuda no cambia. La nota de 100.000 sigue lo que diga el catálogo.
- **Componentes**

  | Parte | Sistema | Local |
  | --- | --- | --- |
  | Perillas y medidor; bloque y recibo | `Segmentado` a 48; `Progreso` con marca y campo de cifra grande (faltan); falta `Recibo`; `Resumen` no trae grupos ni fórmula | locales se retiran; `Entrada` mientras tanto; `Simulador.tsx`, `FilaDesglose` se retiran |
  | Cuentas | el `Simulador` del sistema no sirve: calcula por su lado | `cuentas.ts` se queda: única fuente de renglones, para los dos niveles |
### R9 · Lotería y fecha
`app/crear-rifa/sorteo.tsx`, `src/flujos/f5/Calendario.tsx`, `src/flujos/f5/coljuegos.ts`
- **Hoy hace**
  - [ ] Selector de lotería con día de juego, hora y primera fecha posible. Cambiarla borra la fecha y avisa: «Cambiaste a la Lotería de X. Juega los …: elige una fecha de nuevo.»
  - [ ] Calendario con mes anterior y siguiente (tope 365 días) y motivo de cada fecha apagada, en la etiqueta y en aviso breve. Leyenda Disponible, Elegida, No disponible.
  - [ ] Explica los 30 días desde la solicitud de autorización, los días de revisión y la primera fecha posible. Ficha: fecha y hora («La fija la lotería.»), cierre de ventas de la API («Las ventas cierran el día hábil anterior al sorteo.», chip Regla legal), «Desde que publiques la rifa autorizada hasta el cierre.» «Cómo se elige al ganador» con ejemplo 5427 → 0427 y rango de boletos. Errores «Elige una lotería.», «Elige la fecha del sorteo.»; «Elige primero una lotería para ver las fechas disponibles.»
- **Estados** fecha elegida 103 · sin fecha 104 · sin lotería 105 · hoja 106 · cambio de lotería 107 · fecha apagada 108 · error 109 · cargando 110.
- **Qué falla**
  - Tocar «Siguiente» sin fecha parece no hacer nada: `MarcoPaso` no recibe `scrollRef` ni se usa `irA`, y el error queda fuera de la vista.
  - 1.612 px de más: dos decisiones (tipo y fecha) en una pantalla; el calendario empieza cerca de los 1.170 px. Calendario fijo de 336 con celdas de 44 de alto: bajo los 48 de Android, y no cabe en 320.
  - Días apagados con contraste 2,52, y son la mayoría. La leyenda «No disponible» no trae muestra (104, 109).
- **Cómo queda**
  - **Orden:** H1 → TR1 compacto → lotería (una fila que abre la hoja) → calendario → ficha → cómo se gana, plegado con el ejemplo visible → dock. **Bloque:** Menta, solo con fecha elegida: «Viernes 15/01/2027 · 23:00», «Las ventas cierran el …» y chip. Sin fecha, ninguno. **Dock:** «Siguiente»; si falta algo, sube al error y lo anuncia. **Vidrio:** solo marco.
  - Calendario de ancho flexible, celdas de 48. Disponible: fondo Menta. Elegida: Trébol con texto negro y marca. Apagada: texto terciario legible, sin fondo. La leyenda muestra las tres. **Movimiento:** la fecha elegida gira 12° y la ficha entra en 300 ms; háptica leve. Android: el mes también cambia con flechas visibles. La fecha de cierre la da la API en ambos niveles; la app no la calcula.
- **Dos niveles**

  | Hoy (5G) | V |
  | --- | --- |
  | «El sorteo debe quedar a más de 30 días de la solicitud de autorización…» | «El sorteo debe quedar a más de N días de hoy, para que alcancemos a revisar tu rifa.», con el N del dato; si no viene, sin frase ni fechas apagadas por ese motivo |
  | «El DD/MM está muy cerca: los 30 días se cuentan desde la solicitud de autorización, después de unos N días de revisión.» | «El DD/MM está muy cerca. La primera fecha posible es el DD/MM/AAAA.» |
  | «Desde que publiques la rifa autorizada hasta el cierre.» | «Desde que publiques la rifa aprobada hasta el cierre.» |
  | Chip «Regla legal» en el cierre | sin chip, o «Regla de Clover» si el cierre se mantiene |
- **Componentes**

  | Parte | Sistema | Local |
  | --- | --- | --- |
  | Calendario; lotería, hora del aleatorio | `Calendario` (faltan motivo por fecha y alto 48); `Selector` + `HojaInferior`, `Entrada` | `Calendario.tsx` se retira; `HojaOpciones` se retira; `validarDiaHora` se queda: es lógica |
### TR1 · Tipo de sorteo (dentro de R9)
`src/flujos/f5/TipoSorteo.tsx`, `src/flujos/f5/tipo-sorteo.ts`
- **Hoy hace**
  - [ ] «¿Cómo se elige al ganador?», dos opciones de un grupo de radio: «Con una lotería tradicional» y número aleatorio en vivo, cada una con sus puntos (tamaños, quién transmite, fecha, costo si las reglas lo traen).
  - [ ] Bajadas: elegir una sola vez, y 100.000 boletos solo con número aleatorio. Lotería apagada con motivo: «No disponible para 100.000 boletos: el premio mayor tiene 4 cifras.»
  - [ ] «Pronto»: motivo, «Avisarme cuando esté», confirmación o error, y «Mientras tanto, las rifas de 100.000 boletos no se pueden crear.» Sin forma posible: error y «Cambiar la cantidad de boletos». Al cambiar de tipo se conservan lotería y fecha.
  - [ ] Aleatorio: fecha y hora escritas, «Entre las 08:00 y las 22:00, a más de 30 días», y «Lo que implica» (en vivo en Clover y al menos dos redes, enlace único, costo, boleto sin vender). Boleto sin vender: no hay ganador en ese intento y se pide nueva fecha.
- **Estados** lotería, ambos disponibles (TR1a) 111 · aleatorio con 100.000 (TR1b) 112 · aleatorio con 1.000 113 · pronto (TR1c) 114 · en Resumen 148 · 100.000 sin aleatorio 115 · avisarme: enviado, error.
- **Qué falla**
  - Las dos opciones muestran todos sus puntos a la vez y empujan la fecha fuera de la pantalla (111).
  - La fecha del aleatorio se escribe a mano, sin calendario, en campos de 24 de alto útil (112, 113). «Pronto» pesa lo mismo que una opción que sí se puede tocar.
- **Cómo queda**
  - Dos opciones de una línea y un resumen. La elegida se abre con sus puntos; la otra deja «Ver qué implica». «Pronto» va debajo, sin radio, con su chip, motivo y botón. El aviso de boleto sin vender va una vez, debajo de las dos. Con aleatorio aparecen calendario y hora en el lugar de la lotería. **Bloque:** ninguno. Elegida: borde y marca Trébol, texto negro. Háptica leve al elegir.
- **Dos niveles**

  | Hoy (5G) | V |
  | --- | --- |
  | «…No la puedes cambiar después de que la autoridad apruebe la rifa.» | «…No la puedes cambiar después de que Clover apruebe la rifa.» |
  | «…registras el número ganador y el enlace oficial.» | «…registras el número ganador y el enlace del resultado de la lotería.» |
  | «…a la hora autorizada, y lo transmite en vivo.»; «…obligatoria, en la fecha y hora de la autorización.» | «…a la hora que elegiste, y lo transmite en vivo.»; «…obligatoria, en la fecha y hora que elegiste.» |
  | «…cuando el operador y la autoridad aprueben el generador.» | «Lo activamos cuando el generador esté aprobado.» |
  | «…debes pedir a la autoridad una nueva fecha. Clover te guía.» | «…eliges una nueva fecha y Clover la aprueba.» (procedimiento por confirmar, ver Dudas) |
- **Componentes:** `GrupoOpciones` + `Opcion` que se abre (falta) → `OpcionTipo` se retira; `Aviso` y `Chip` → locales se retiran.
### R10 · Evidencias (y modo corrección)
`app/crear-rifa/evidencias.tsx`, `src/flujos/f5/CamaraDocumento.tsx`
- **Hoy hace**
  - [ ] «Pruebas del premio» · «Con estos documentos verificamos que el premio es nuevo y es tuyo.» · «N de 3 listas». Factura: solo PDF, hasta 10 MB, a nombre de {rifador}. Prueba de propiedad: solo PDF.
  - [ ] Serial: chasis (17, con contador) y motor en motos, IMEI en celulares, «Número de serie» en lo demás; foto con cámara, galería o archivo.
  - [ ] Carga: agregar, subiendo N %, cancelar, lista, ver, cambiar, y errores de formato, tamaño e ilegible.
  - [ ] Asistente opcional: leer factura, leyendo, no pudo, datos leídos con coincidencias y avisos, confirmar o corregir, «El asistente puede equivocarse. Revisa cada dato antes de confirmar.» Factura a nombre de otro: bloquea. Permisos de cámara y fotos con previa; negado: «Abrir Ajustes» y «Elegir un archivo».
  - [ ] **Corrección:** observación con fecha y texto, solo la factura editable, resto «Sin cambios», «No tienes que pagar de nuevo.», «Reenviar a revisión», éxito → R13, y error propio.
- **Estados** lectura lista 116 · vacío 117 · leyendo 118 · no pudo 119 · ilegible 120 · formato 121 · tamaño 122 · a nombre de otro 123 · valor distinto 124 · errores 125 · hoja 126 · permiso de cámara 127 · permiso negado 128 · corrección 129 (enviando, error) · cámara.
- **Qué falla**
  - La lectura del asistente empuja el serial varias pantallas (116: 1.164 px de más). «Corregir un dato» en realidad confirma todos los datos y baja al número de chasis.
  - Nombre de archivo cortado a 22 caracteres. «Ver» abre un archivo local con `Linking.openURL`: por comprobar en teléfono. La cámara no dice cuándo la toma está lista ni ofrece «Subir archivo».
- **Cómo queda**
  - **Orden:** H1 y avance «N de 3» → tres filas (Factura, Serial, Prueba de propiedad) con ícono, estado y acción; la que falta se abre. La lectura del asistente queda dentro de la fila Factura: resumen de una línea («Coinciden 6 de 7 datos») y «Revisar» a una hoja con todos los datos, «Sí, usar estos datos» y «Corregir un dato», que ahora sí deja editar cada uno.
  - **Bloque:** ninguno; el asistente va en superficie suave con su identificación de IA. **Dock:** «Siguiente». **Vidrio:** marco, y los botones circulares de la cámara. **Cámara:** el marco único ya decidido (guía blanca que pasa a Trébol, obturador de 72, «Subir archivo», revisión con «Usar» y «Repetir»), con instrucción «Encuadra el número de chasis completo y sin reflejos.»
  - **Corrección:** primero «Qué corregir» en superficie blanca con fecha y texto de la observación; luego solo la fila a corregir; las demás, plegadas en «Sin cambios». Dock: «No tienes que pagar de nuevo.» y «Reenviar a revisión».
  - **Dos niveles:** los tres documentos se piden igual: son la verificación del premio. En V, bajada «Con estos documentos el equipo de Clover verifica, uno por uno, que el premio es nuevo y es tuyo.» En corrección, si no hubo pago, se quita «No tienes que pagar de nuevo.» Siguiente lleva a Resumen.
- **Componentes**

  | Parte | Sistema | Local |
  | --- | --- | --- |
  | Documentos y datos leídos; cámara | `CargaArchivo`, `Resumen`, `HojaInferior`; `MarcoCamara` modo documento | `CargaArchivo` local y `FilaDato` se retiran; `CamaraDocumento` se retira |
### R11 · Póliza (solo en 5G)
`app/crear-rifa/poliza.tsx`
- **Hoy hace**
  - [ ] «Póliza del premio» · «La póliza respalda que el ganador reciba su premio.» Requisitos: cubrir el valor del premio y vigencia hasta cuatro meses después del sorteo (chip Supuesto).
  - [ ] Aliada: cotizando, error con «Intentar de nuevo», cotización (tipo, valor asegurado, vigencia, prima con chip), condiciones en hoja, elegir y cambiar. «La aseguradora la expide cuando confirmemos tu pago. La prima no se devuelve.»
  - [ ] Propia: PDF, aseguradora, número, valor asegurado, vigencia. «Revisamos la póliza con la aseguradora antes de autorizar la rifa. No pagas póliza en Clover.»
  - [ ] Errores: opción, PDF, aseguradora, número, cobertura menor al premio y vigencia corta, con cifras y fechas.
- **Estados** cotizada 130 · elegida 131 · cotizando 132 · sin elegir 133 · error de cotización 134 · propia 135 · propia con error de cobertura 136 · solo en código: hoja de condiciones, hoja de vigencia, otros errores de la propia.
- **Qué falla**
  - Los requisitos llevan ícono de «cumplido» antes de cumplir nada. La prima, que es lo que se viene a decidir, queda cortada al fondo.
  - «Siguiente» elige la aliada aunque no se haya tocado «Elegir esta póliza». «Ver» del PDF no hace nada (`onVer={() => undefined}`, línea 319).
- **Cómo queda**
  - **Orden:** H1 → requisitos en dos líneas neutras → dos opciones → contenido de la elegida. **Bloque:** aliada, Menta: «Prima $ 640.000», cobertura y vigencia; propia, ninguno: formulario. **Dock:** aliada, «Elegir y seguir»; propia, «Siguiente». Una sola acción que elige (texto nuevo). **Vidrio:** solo marco. Cotizando: esqueleto con la forma del bloque.
  - **Dos niveles:** en V esta pantalla no existe: ni paso, ni fila, ni enlace, ni «no aplica» en la barra. Su ausencia se explica en R8 y R12, donde el rifador decide y paga. Cambio de nivel: ver el marco común.
- **Componentes:** `GrupoOpciones`, `Campo`, `CargaArchivo`, `Calendario`, `HojaInferior`, `Esqueleto` → `OpcionRadio`, `FilaDato`, `Verificado` se retiran.
### R12 · Resumen y pago
`app/crear-rifa/resumen.tsx`
- **Hoy hace**
  - [ ] «Revisa y paga» · «Revisa tu rifa. Al pagar, la enviamos a revisión.» Premio, Números y precio, Sorteo, Evidencias y Póliza, cada uno con «Editar» (`desde=resumen`).
  - [ ] Desglose del pago (`filasPagoR12`) con fórmula en pesos, administración y timbre si vienen, póliza propia en $ 0, total, ajuste, devolución si no se autoriza (Supuesto) y «Porcentajes de ejemplo…».
  - [ ] Medio de pago en hoja; «Paga desde una cuenta o tarjeta a nombre de {rifador}.»; «Clover no ve ni guarda los datos de tu banco ni de tu tarjeta.»
  - [ ] Dos casillas: veracidad («Confirmo que la información y los documentos son verdaderos, y que el premio es nuevo y está a nombre de…») y reglamento con términos (dos hojas). Cupo: «Al enviarla, usas 1 de tus 2 rifas de noviembre.»
  - [ ] Dock con total y «Pagar y enviar a revisión»; «Marca las dos casillas para seguir.»; con lector el botón sigue activo y marca el error. Pasarela en hoja; cerrarla: «No completaste el pago. Tu rifa sigue guardada como borrador.» Pagando: pantalla completa, atrás bloqueado con mensaje.
  - [ ] Enviado: «Tu rifa está en revisión», comprobante, valor, fecha, medio, «Ver el estado de la revisión», «Descargar comprobante».
- **Estados** listo 137 · hoja de pago 138 · pasarela 139 · pagando 140 · enviado 141 · pendiente 142 · rechazado 143 · sin cupo 144 · fecha inválida 145 · póliza propia 146 · casilla sin marcar 147 · aleatorio 148 · solo en código: pago abandonado, hojas de reglamento y términos.
- **Qué falla**
  - `confirmar()`: cualquier error distinto de sin cupo, también red caída o tiempo agotado, dice «Tu pago no se aprobó. No se hizo ningún cobro.» La app no lo sabe: puede llevar a pagar dos veces.
  - El botón solo mira casillas, cupo y fecha: deja pagar con evidencias incompletas o sin cumplir el 40 %.
  - «Revisar el estado del pago» no consulta nada, y el pendiente se pierde al salir. Los enlaces de reglamento y términos están dentro del botón de la casilla: el lector no los alcanza (`resumen.tsx:422-439`). Todo es una sola tarjeta larga, con 1.440 px de más (137); el desglose queda muy abajo.
- **Cómo queda**
  - **Orden:** aviso de estado, si hay → H1 → **bloque Menta «Pagas ahora $ …»** con «Ver el detalle» que abre el recibo en su sitio → resumen en filas con «Editar» → medio de pago → notas → enlaces a reglamento y términos en filas propias → dos casillas → cupo → dock.
  - **Lo que falta** se junta arriba: «Te faltan 2 cosas para enviarla» (texto nuevo) con cada una y su enlace al paso. Mientras falte algo, el dock lleva a la primera, no a pagar. **Dock:** sólido, «Total a pagar $ …» y «Pagar y enviar a revisión». **Vidrio:** solo marco.

  | Estado | Composición |
  | --- | --- |
  | Pagando | negro a pantalla completa, símbolo girando (quieto con reducir movimiento), «No cierres la app. Puede tardar unos segundos.» |
  | Enviado | bloque Menta «Tu rifa está en revisión», datos del pago, botón negro «Ver el estado de la revisión» y «Descargar comprobante» |
  | Pendiente | superficie blanca, texto de hoy, «Revisar el estado del pago»; no se ofrece pagar otra vez |
  | Rechazado por el banco | aviso con «Tu pago no se aprobó. No se hizo ningún cobro…» solo si la API lo confirma; «Cambiar medio de pago», «Intentar de nuevo» |
  | Sin respuesta (nuevo) | «No sabemos si tu pago pasó. Revisa el estado antes de intentar de nuevo.» (texto nuevo) |
  | Sin cupo · fecha inválida | aviso arriba con su acción; dock sin cobro |
  - **Movimiento:** al enviar, Giro de 12° y háptica de éxito. **Android:** atrás bloqueado solo en Pagando, con su mensaje.
- **Dos niveles**

  | Parte | 5G | V con pago | V sin pago |
  | --- | --- | --- | --- |
  | H1; bajada | «Revisa y paga»; «Revisa tu rifa. Al pagar, la enviamos a revisión.» | «Revisa y paga»; igual | «Revisa y envía»; «Revisa tu rifa. Al enviarla, el equipo de Clover la revisa.» |
  | Qué se paga y fila Póliza | derechos, administración, timbre, comisión, póliza; con fila Póliza | solo comisión; sin fila Póliza | nada; sin fila Póliza, sin bloque de pago, medio, pasarela ni notas de pago |
  | Bloque Menta | «Pagas ahora $ 18.240.000» | «Pagas ahora $ 6.400.000» | «Enviar tu rifa no te cuesta nada hoy» |
  | Dock | total + «Pagar y enviar a revisión» | igual, con su total | «Enviar a revisión», sin cifra |
  | Devolución | «Si la rifa no se autoriza, te devolvemos los derechos y la comisión.» | «Si Clover no aprueba la rifa, te devolvemos la comisión.» (Supuesto, por confirmar) | no sale |
  | Ajuste | derechos y comisión…, «La póliza no se devuelve.» | «Al cerrar las ventas, ajustamos la comisión a lo que vendas y te devolvemos la diferencia.» | no sale |
  | Boleto sin vender | «…se pide a la autoridad una nueva fecha.» | «…eliges una nueva fecha y Clover la aprueba.» | igual que V con pago |
  | Fecha inválida | «…desde la solicitud de autorización. Elige otra.» | «La fecha del sorteo ya está muy cerca. Elige otra.» | igual |
  | Enviado | «Recibimos tu pago. Revisamos el premio, las evidencias y la póliza, y te avisamos…» | «Recibimos tu pago. Revisamos el premio y las evidencias, y te avisamos aquí y por correo.» | «Recibimos tu rifa. Revisamos el premio y las evidencias, y te avisamos aquí y por correo.», sin comprobante |
  | Enviando y error | «Pagando» y los de pago | igual | «Enviando tu rifa…» con carga en el botón, sin pantalla negra; «No pudimos enviar tu rifa. Sigue guardada como borrador. Intenta de nuevo.» |
  - En V, justo antes de las casillas y en 16 px: «Esta rifa no tiene todavía autorización de operador. Clover revisa tu identidad, la factura, el serial y la prueba de propiedad. Los compradores verán «Verificada por Clover».» Las casillas siguen iguales.
- **Componentes**

  | Parte | Sistema | Local |
  | --- | --- | --- |
  | Filas y desglose; casillas, pasarela, pagando | `ElementoLista`, `Recibo` (falta, el mismo de R8); `Casilla` con enlaces aparte (falta), `Pasarela`, pantalla de proceso (falta) | `Bloque`, `Dato`, `FilaDesglose` se retiran; `HojaPasarela` se retira y su simulador de ensayo se queda; `Pagando` sube al sistema como `PantallaProceso` |
### R13 · En revisión
`app/rifa/[id]/revision.tsx`
- **Hoy hace**
  - [ ] Miniatura, título, boletos, precio y sorteo; chip de estado; arrastrar para actualizar. «Pagaste $ X el DD/MM/AAAA», comprobante; cupo restante; «¿Dudas? Escribir a soporte».
  - [ ] Línea de tiempo: Enviada, En revisión, Con observaciones, Corregida, Radicada ante el operador, Autorizada, En venta, con fecha, nota, «Ahora» y lectura «paso actual», «hecho», «resuelto», «pendiente».
  - [ ] Autorizada: resolución («Ver la resolución») y sello de garantías con sus datos.
  - [ ] Dock: «Corregir»; o «Ver cómo la verán los compradores» y «Publicar rifa»; o «Ver el panel de ventas»; ninguno en espera.
  - [ ] Hojas: publicar (cierre, sorteo, boletos, «Publicar ahora», «Todavía no», error, éxito «Tu rifa está en venta.»), comprobante, resolución y vista previa con «Juega con responsabilidad · +18 · Aplican condiciones».
- **Estados** en revisión 149 · observaciones 150 · corregida 151 · radicada 152 · autorizada 153 · hoja publicar 154 · cargando 155 · sin conexión 156 · solo en código: publicando, error al publicar, en venta, error de carga, aviso de corrección enviada.
- **Qué falla**
  - La observación pide «una foto nítida, con las cuatro esquinas», pero R10 solo recibe PDF. El texto está fijo a la factura. «Sin conexión. Mostramos el último estado que tenemos.» solo existe en el ensayo; con la red caída sale el error completo.
  - «Pagaste $ …» se recalcula con las reglas de hoy, no con lo cobrado. No dice en grande en qué va; todo pesa igual. «Mis rifas» en la cabecera no se puede tocar.
- **Cómo queda**
  - **Orden:** barra con volver → premio en una fila → **bloque de estado** → línea de tiempo → sello → pago y comprobante → soporte. **Bloque y dock:** en revisión, corregida o radicada, Menta con «Qué sigue» y sin dock. Observaciones: sin bloque, «Qué corregir» en blanco, dock Trébol «Corregir». Autorizada: bloque Trébol y dock negro «Publicar rifa», con la vista previa como enlace dentro del contenido. En venta: Pino, dock «Ver el panel de ventas». **Vidrio:** barra superior y dock. **Movimiento:** al pasar a aprobada o autorizada, Giro de 12° y háptica de éxito, una vez.
- **Dos niveles**

  | Parte | 5G | V |
  | --- | --- | --- |
  | Hitos | Enviada, En revisión, (Con observaciones, Corregida), Radicada ante el operador, Autorizada, En venta | Enviada, En revisión, (Con observaciones, Corregida), Aprobada por Clover, En venta: uno menos |
  | En revisión | «Revisamos el premio, las evidencias, la póliza y tu pago…» | «El equipo de Clover revisa tu identidad, el premio y las evidencias. Si falta algo, te avisamos aquí y por correo.» |
  | Nota del hito pendiente | «Clover presenta tu rifa al operador…» · «Recibes el número de resolución.» | «Cuando la aprobemos, la publicas.» |
  | Listo para publicar; chip | «El operador autorizó tu rifa. Ya puedes publicarla.» + resolución; «Autorizada» | «Clover aprobó tu rifa. Ya puedes publicarla.», sin enlace ni hoja de resolución; «Aprobada por Clover» |
  | Sello | cinco garantías con su dato | «Verificada por Clover»; detalle: Rifador verificado y Premio verificado con su fecha, y «Esta rifa no tiene todavía autorización de operador» en neutro |
  | Vista previa | número de autorización y leyenda | «Verificada por Clover» y «+18 · Juega con responsabilidad» |
  | Pago | derechos, comisión y póliza | «Comisión Clover»; sin pago, no hay fila ni comprobante |
  - Los valores de relleno `Res. 0000 de 2026` y `Póliza N.º 000000` (`datos.ts:156-157`) aparecen hoy cuando falta el dato (`revision.tsx:496-498`): se quitan en los dos niveles. Si en 5G falta un dato, la garantía se muestra pendiente, no cumplida. La hoja publicar repite la frase honesta en V: es la última decisión antes de vender.
- **Componentes**

  | Parte | Sistema | Local |
  | --- | --- | --- |
  | Línea de tiempo, hojas, carga; sello | `Pasos`, `HojaInferior`, `Esqueleto`, `EstadoError`; `SelloGarantias`, `Garantias` en dos niveles | `LineaTiempo`, `Marca` y locales se retiran; `Sello` se retira |
### Dudas y necesidades del flujo
**Preguntas de los dos niveles** (el diseño ya cubre cada respuesta)
1. ¿En V se cobra comisión, y va por adelantado o se descuenta al desembolsar? Cambia R8 y R12 (tres casos). Hoy `cuentas.ts` solo conoce 5G.
2. ¿Siguen en V el mínimo del 40 %, el cupo de 2 al mes, los 30 días, el cierre un día hábil antes y la declaración de veracidad? Vienen de la norma. Si siguen, la API debe mandar un origen distinto de `ley`.
3. En V, ¿quién aprueba la nueva fecha si cae en un boleto sin vender, y se devuelve la comisión si Clover no aprueba? ¿Puede cambiar de nivel una rifa ya enviada o en venta? Aquí solo se resolvió el borrador.
4. Sin el dato, la app muestra V (regla de toda la app). Para cobrar no basta: R12 necesita el nivel y el total confirmados por la API antes de activar el botón.
- **Pedidos a `packages/datos-rifadores`:** nivel y garantías con evidencia por rifa; origen de cada regla; si la comisión va por adelantado; estado «Aprobada por Clover»; lo realmente cobrado; detalle de la observación; consulta del estado de un pago.
- **Pedidos al sistema:** `Recibo` con grupos, subtotal, fórmula, chip y apilado a texto grande; dock sólido con cifra y modo teclado; barra de pasos con M variable y estado de guardado; campo de cifra grande; medidor con marca; rejilla de fotos reordenable; calendario con motivo por fecha y alto 48; opción que se abre; previa de permiso; pantalla de proceso; casilla con enlaces aparte; `formatearPesos` con espacio duro (es de datos: revisar pruebas que comparan texto).
- **Bugs de función vistos, sin arreglar**
  - R12: mensaje de «ningún cobro» sin saberlo; pago sin evidencias o sin cumplir la regla; pendiente que no consulta ni se guarda.
  - R8: «Cumple» sin cuentas; anuncio con cuentas ocultas; precio máximo sugerido que no redondea a $ 100 y la validación rechaza; deja avanzar sin valor de premio.
  - R10: entrar a corrección siembra archivos de ejemplo en memoria y pisa las cargas del borrador en curso.
  - R11: «Ver» sin acción. R13: observación que contradice los formatos de R10; la hoja publicar pinta lotería también con número aleatorio (por comprobar). Marco: salir tras un guardado fallido; `descartar()` existe y ninguna pantalla lo ofrece (la API no tiene borrado).
- **Contradicciones:** los medios de pago con nombre están fijos en `datos.ts:42`, y la sección 9 de la dirección no deja adoptarlos sin decisión. El asistente de mensajes todavía ofrece la póliza como pendiente: le toca al flujo 7 en V.

## 8. Flujo 6 · Vender y cerrar

Rutas relativas a `apps/rifadores-movil/`. El nivel es un dato de la rifa que todavía no existe en `packages/datos-rifadores`: aquí se planea qué se ve en cada caso. Cada estado se busca por su código en `rediseno/antes/`.

**Color del flujo:** ventas andando = Pino; lo que viene = Menta; logrado o plata ya tuya = Trébol con botón negro; en vivo = negro (video); número sin vender = sin bloque.

**Falla común del flujo:** `useCarga` (`src/datos/repositorio.tsx:45-90`) cambia los datos por el error cuando falla una recarga. R14 recarga cada 30 s y TR2 en vivo cada 5 s: un corte de red borra la pantalla entera. En las dos queda igual: los datos se conservan, con aviso, hora y «Reintentar».

### Mis rifas
`app/(pestanas)/mis-rifas.tsx`
- **Hoy hace**
  - [ ] Grupos con conteo: En venta; En revisión (Borrador, En revisión, Con observaciones, Radicada, Autorizada); Sorteo y entrega (Ventas cerradas, Sorteada, Premio entregado); Terminadas (Liquidada).
  - [ ] Fila: título, estado, «Sorteo fecha · hora · lotería» o «Número aleatorio en vivo»; en venta, además barra, % y «640 de 1.000 vendidos».
  - [ ] Destino por estado (`rutaDeRifa`): Borrador → crear rifa; En revisión, Con observaciones, Radicada, Autorizada → R13; En venta → R14; Ventas cerradas y Sorteada → R15 o TR2; Premio entregado → R16; Liquidada → R17.
  - [ ] Historial: «12 rifas realizadas · 12 premios entregados» y «Ver el historial» → R18. Arrastrar para actualizar. Vacío «Aún no tienes rifas» con su texto y «Crear una rifa» (abre la hoja de Crear).
- **Estados** — lista (Mis rifas) · cada estado del cierre, sin rifas (Mis rifas+) · con número aleatorio (TR+) · solo en código: cargando, error, actualizando.
- **Qué falla**
  - «Borrador» y «Con observaciones», que esperan al rifador, están dentro de «En revisión», como si esperaran a Clover (`:26`).
  - La fila no dice qué sigue: Ventas cerradas y Sorteada solo repiten la fecha del sorteo.
  - Tarjetas iguales con contorno, sin foto y sin recaudo; el título de la pantalla mide lo mismo que el de cada rifa.
  - Fechas y conteos en monoespaciada de 12 y gris: es lo que el rifador viene a leer.
- **Cómo queda** — (1) Título grande «Mis rifas» que se recoge. (2) «Te toca a ti»: Borrador, Con observaciones y las que esperan entrega. Solo aparece si hay alguna. (3) «En venta»: foto 72 con Esquina Ganadora, título hasta 2 líneas, «$ 51.200.000» (vendidos × precio), barra, «640 de 1.000 vendidos · 64 %» y sorteo. (4) «En revisión», «Sorteo y entrega» y «Terminadas» en filas con separador: título, estado y una línea de qué sigue («Seguir donde ibas», «Coordina la entrega», «Mira tu liquidación»). (5) Historial como fila final.
  - **Bloque**: ninguno (Pino ya vive en Inicio y en R14). **Dock**: no; van las pestañas. **Vidrio**: pestañas y barra superior al desplazarse. Con texto al 200 % la foto pasa encima y el estado baja de línea. Vacío: Patrón Giro y botón Trébol. Error con datos: aviso arriba, la lista se queda.
- **Dos niveles**
  - La fila lleva el sello compacto como texto secundario, con el mismo peso en los dos: 5G «5 garantías · Res. …»; V «Verificada por Clover». Sin color distinto, sin conteo y sin ordenar por nivel: no es una nota.
  - En V no existen Radicada ni Autorizada. El estado aprobado se lee «Aprobada por Clover» (mismo texto que R13).
- **Componentes**

  | Parte | Sistema | Local que se retira |
  | --- | --- | --- |
  | Fila de rifa | `ElementoLista` con `FotoPremio` | tarjeta local, `Marcador` |
  | Estado · avance | `Etiqueta` · `Progreso` | `ChipEstado` · `Progreso` local |
  | Vacío, error, carga | `EstadoVacio`, `EstadoError`, `Esqueleto` | `Vacio`, `ErrorCarga`, `Hueso` |

### R14 · Panel de la rifa
`app/rifa/[id]/panel.tsx`, `src/flujos/f6/mapa.tsx`, `piezas.tsx`
- **Hoy hace**
  - [ ] Encabezado: título, estado, sorteo, lotería o «Número aleatorio en vivo», precio, boletos, autorización. Volver → Mis rifas.
  - [ ] Menú: ficha pública, reporte de ventas (PDF), canal de la rifa, preguntas, ayuda con esta rifa, Cancelar.
  - [ ] «Ventas en vivo» con hora; vendidos, barra, Recaudo, Vendidos hoy (boletos y pesos), Reservados ahora, Disponibles; «Un número reservado vuelve a estar disponible si no se paga en 10 minutos.»
  - [ ] Cuenta regresiva y «Las ventas cierran el día hábil anterior al sorteo: el … a las …. Después ya no se puede comprar.» Cerradas: fecha y hora, Recaudo, Sin vender, «Ver el sorteo».
  - [ ] «Día del sorteo» (número aleatorio) → TR2. «Sello de tus boletos · 634 de 640 sellados» → TR3.
  - [ ] Cinco garantías con su evidencia, «Ver los comprobantes» con descarga por fila y «Tus compradores ven este mismo sello en la ficha de la rifa y en su boleto.»
  - [ ] Mapa: buscar un número, leyenda con conteo, bloques, hoja por bloque con anterior, siguiente y volver, detalle del número.
  - [ ] Compradores: total, Más recientes / Más boletos, nota de privacidad completa, «Ver los 412 compradores» y «Buscar por alias». Vacío con «Copiar el enlace».
  - [ ] Compartir: enlace y Copiar; Historia 1080×1920, Publicación 1080×1350, Mensaje de texto; línea fija «Juega con responsabilidad · +18 · Aplican condiciones»; código QR; «El texto legal no se puede quitar.» Refresco cada 30 s y al arrastrar. Solo lectura: enlaces a Sorteo, Entrega y Liquidación.
- **Estados** — en vivo (R14a) · garantías (R14b) · mapa (R14c) · compradores (R14d) · compartir (R14e) · copiado (R14f) · bloque abierto (R14g) · sin ventas (R14h, R14i) · cargando, error al actualizar, cerradas, solo lectura, 100.000 (R14+) · número aleatorio (TR+) · solo en código: error total, hojas de menú, comprobantes y compradores, número fuera de rango.
- **Qué falla**
  - **En 100.000 boletos, con la API real, tocando bloques no se llega a los números.** La API agrupa de 1.000 y la app pide sub-bloques de 100 (`mapa.tsx:189`): el adaptador lanza «La API agrupa los números en bloques de 1000» y eso es lo que se lee en la hoja. Solo se entra buscando. En 10.000 salen 100 filas seguidas y un paso de más. El backend ya acepta `desde`, `hasta` y `tamano_bloque`; falta en el adaptador. (Leído en código, no ejecutado.)
  - **Datos inventados a la vista.** La hora de liberación sale de la última cifra del número (`logica.ts:247`); compradores y enlace son listas fijas (`panel.tsx:156, 164`); «Actualizado 09:41» es de la escena. Existe `listarVentasRecientes` y nadie la usa.
  - Celdas de 32 (36 con `hitSlop`) y ancho fijo de 356: se desborda en teléfonos de menos de 388 y muestra «27» en lugar de «0427» (`mapa.tsx:115`). El detalle queda debajo de 100 celdas.
  - Rollo de unos 3.500 px: recaudo, mapa y compartir pesan igual y no hay cómo saltar entre partes.
  - QR, reporte y comprobantes solo muestran «Descargamos…» (`:352, :405, :417`); no hay archivo. «Compartir» manda texto aunque se elija una imagen.
- **Cómo queda** — (1) Barra superior con título y menú. Foto 64, estado, sorteo y precio en dos líneas. (2) **Bloque Pino:** «Recaudo», «$ 51.200.000» (monumental), «640 de 1.000 vendidos · 64 %», barra Trébol y «Hoy: 38 boletos · $ 3.040.000». Pie: hora real del último dato. (3) Anclas fijas: **Resumen · Números · Compradores · Compartir** (`Segmentado` desplazable, 48 de alto). Conservan la posición de cada una. (4) *Resumen*: Reservados ahora, Disponibles y nota de los 10 minutos; cierre de ventas con su frase completa; Día del sorteo; garantías; sello de boletos. (5) *Compradores*: orden, filas con separador, total y nota de privacidad arriba de la lista. (6) *Compartir*: enlace, tres piezas en vista previa grande, QR.
  - **Bloque**: Pino con el recaudo. Cerradas: el mismo Pino, «Ventas cerradas el …», Recaudo y Sin vender. Sin ventas: Menta «Tu rifa ya está en venta. Comparte el enlace para que lleguen los primeros compradores.» **Dock**: «Compartir» Trébol; en Compartir comparte la pieza elegida; en cerradas «Ver el sorteo»; en solo lectura no hay dock. **Vidrio**: barra superior y dock. **Movimiento**: la cifra del recaudo cambia con transición de 300; sin rebote. Háptica ligera al copiar. El encabezado y el dock no usan alturas fijas.

#### Mapa de números

**Los siete estados** (manual p13; contraste calculado)

| Estado | Fondo / texto | Señal sin color | ¿Llega hoy? | Para el rifador |
| --- | --- | --- | --- | --- |
| Disponible | `#FFFFFF` / `#000000`, borde sutil | ninguna | Sí | Sí |
| Seleccionado | `#000000` / `#FFFFFF` | aro | Local | El número que está consultando |
| Reservado | `#FFB800` / `#000000` (12,1) | reloj | Sí, sin hora de vencimiento | Sí |
| Vendido | `#E8EEEC` / `#5D6A64` (4,8) | tachado | Sí | Sí |
| Tuyo | `#063D27` / `#B8F5D4` (10,0) | punto | Llega `tuyo`, es del comprador | No aplica; queda en el componente |
| No vendido | `#F5F7F6` / `#5A6560` (5,6) | borde discontinuo | **No** (BRECHAS A-10) | Sí, después del cierre |
| Ganador | `#00B86B` / `#000000` (8,1) | borde e ícono | **No** en el mapa | Sí, después del resultado |

- El adaptador solo traduce disponible, reservado y vendido; cualquier otro valor lo vuelve «Disponible» sin avisar. Falta `estado_coljuegos` (A, D, R, V, N, G).
- **Ganador** se puede pintar hoy sin inventar: `resultado.boletoGanador` ya llega. **No vendido** espera el dato; mientras tanto, con ventas cerradas esos números siguen como Disponible y el resumen dice «100 sin vender». «Autorizado» (A) no se dibuja: no es uno de los siete.
- Vendido es gris porque el manual piensa en el comprador; para el rifador es lo bueno. Por eso el avance se lee en la barra y la cifra del bloque, no en el color de la celda.
- **Leyenda:** nombre completo y conteo: «Vendido 640 · Reservado 12 · Disponible 348». Solo los estados presentes; envuelve en varias líneas.

**Niveles.** Siempre se termina en bloques de 100. Se quita el nivel de 10.

| Boletos | Camino | Toques hasta el número |
| --- | --- | --- |
| 100 | Directo a las 100 celdas, sin bloques | 0 |
| 1.000 | 10 bloques de 100 → celdas | 1 |
| 10.000 | 10 de 1.000 → 10 de 100 → celdas | 2 |
| 100.000 | 10 de 10.000 → 10 de 1.000 → 10 de 100 → celdas | 3 |

- **Mosaico** de 2 columnas (1 con texto grande): «0400–0499», «66 vendidos» y barra fina en Pino con la cifra al lado.
- **Migas** en 10.000 y 100.000: «Todos › 30000–39999 › 35000–35999 › 35400–35499». Cada una se toca; envuelven.
- **Celdas:** 5 columnas de ancho flexible, mínimo 48 × 48, separación 8, número completo con sus ceros («0427», «35427»). A 200 % pasan a 3 columnas. En 350 px útiles la celda mide unos 63: caben cinco cifras.
- **Dónde:** el mapa vive en la pestaña Números, no en una hoja. Bloque anterior y siguiente como botones circulares junto al rango. Atrás del sistema en Android sube un nivel. Hoja solo para el detalle.
- **Búsqueda.** Campo «Buscar un número», teclado numérico, máximo las cifras de la rifa. Al completar las cifras o tocar Buscar, abre el bloque, deja la celda en Seleccionado y muestra el detalle. Acepta menos cifras al tocar Buscar («427» → 0427). Error bajo el campo: «Escribe un número entre 0000 y 0999.»
- **Detalle del número.** Hoja baja, sin tapar la celda consultada. Vendido: número grande, estado, alias, nombre parcial, fecha y hora, y otros boletos de la misma compra. Hoy `obtenerNumero` de la API **no trae comprador**; se cruza con las ventas recientes (máximo 100). Si no aparece: «Vendido» y nada más. Reservado: «Se libera si no se paga en 10 minutos.» Sin hora exacta hasta que llegue. Disponible: «Todavía está a la venta.» y «Compartir la rifa». No vendido: «No participó en el sorteo.» Ganador: enlace al resultado.
- **Lector de pantalla.** Cada celda: «Número 0427, vendido». Hoy `mapa.tsx:117` usa siempre cuatro cifras y en 100.000 pierde el ancho de cinco. Cada bloque: «0400 a 0499, 66 vendidos, 34 disponibles, abrir». Para no recorrer 100 celdas: resumen del bloque como encabezado, «Ver como lista» (grupos Reservados, Vendidos, Disponibles con sus rangos) y la búsqueda antes del mapa. Al cambiar de bloque se anuncia el rango y el foco va al resumen.
- **Rendimiento.** Pedir solo los hijos del bloque abierto: hoy baja **todos** los bloques y filtra en el teléfono (1.000 en 100.000 con datos de ejemplo; con la API, el error ya descrito). Nunca más de 100 celdas montadas; celda memorizada; ícono de reloj en lugar de un SVG de rayado por celda. Precargar los bloques vecinos. El refresco de 30 s también actualiza el bloque abierto (hoy no) y solo repinta lo que cambió. Fluidez: por comprobar en teléfono.
- **Dos niveles**
  - **Sello compacto:** 5G «5 garantías · Res. …»; V «Verificada por Clover». Se quita el chip «5 de 5» en los dos.
  - **Detalle:** siempre cinco filas. En V: «Rifador verificado» y «Premio verificado» con comprobante; debajo, en texto normal y sin ícono de alerta: «Esta rifa no tiene todavía autorización de operador», «Esta rifa no tiene todavía póliza», «Esta rifa no tiene todavía derechos pagados». Hoy autorización y póliza **desaparecen** si no existen, y «Derechos pagados» sale siempre con un valor calculado (`panel.tsx:344-350`): en V mostraría plata que nadie pagó. Qué revisa Clover: «Clover revisó tu identidad, y la factura y el serial del premio.»
  - «Ver los comprobantes» baja de 5 a 2. El encabezado cambia el número de autorización por «Verificada por Clover». Con sin ventas las garantías hoy se ocultan: quedan visibles en los dos niveles.
  - **Historia y Publicación:** 5G «Rifador verificado · Autorización …» (`piezas.tsx:63`). V «Verificada por Clover» y abajo «+18 · Juega con responsabilidad · Aplican condiciones».
  - **Mensaje:** `logica.ts:500` ya omite «Rifa autorizada» sin número. V agrega: «Rifa verificada por Clover: rifador y premio revisados.» Se conserva el cierre «Juega con responsabilidad · +18 · Aplican condiciones». «El texto legal no se puede quitar» pasa a «Esta línea no se puede quitar».
- **Componentes**

  | Parte | Sistema | Local que se retira |
  | --- | --- | --- |
  | Bloque de recaudo | `Resumen` en bloque Pino con `Progreso` | tarjeta de ventas |
  | Celdas y leyenda | `Numero`, `CuadriculaNumeros`, `LeyendaNumeros` (con los cambios pedidos) | `Celda`, `Rayado`, `Muestra`, `Leyenda` |
  | Mosaico y migas | nuevos: `BloqueNumeros`, `Migas` | `FilaBloque`, `BarraApilada` |
  | Garantías | `Garantias`, `SelloGarantias` en dos niveles | `Garantias` local |
  | Cuenta regresiva · avisos | `Cuenta` · `Notificacion` | `useCuentaRegresiva` · `Toast` |
  | Piezas para compartir | `PiezaCompartir` (nueva; Rifadores web también las tiene) | las de `piezas.tsx` |

### R15 · Sorteo con lotería
`app/rifa/[id]/sorteo.tsx`, `src/flujos/f6/ganador.tsx`
- **Hoy hace**
  - [ ] Cerradas: vendidos, barra, Recaudo, Sin vender, «Los 100 boletos sin vender no participan en el sorteo.» y «El sorteo empieza en».
  - [ ] Reporte previo: cinco pasos con hora, código, «Ver el reporte (PDF)», y qué datos ve cada quien. Esperando: «La lotería ya jugó. Estamos confirmando el resultado en dos fuentes oficiales…».
  - [ ] Resultado: premio mayor con las cifras que cuentan marcadas; número y serie en 100.000 («3 y 5427 → 35427»); boleto ganador; «Clover ya le avisó al ganador.»
  - [ ] Evidencia: captura, Fuente 1, Fuente 2, confirmado por Clover; visor y Descargar.
  - [ ] Verificación en cuatro pasos y plazo de reclamo con su origen. Nombre completo y cédula solo después de verificar.
  - [ ] Sin vender: «Próximo a reprogramar» y su texto. «Cómo se elige al ganador». Canal de la rifa.
  - [ ] «Coordinar la entrega» → R16; antes, deshabilitado con «Podrás coordinar la entrega cuando Clover verifique al ganador.»
- **Estados** — cerradas (R15a) · reporte (R15b) · resultado, evidencia, verificando (R15c, d, e) · verificado (R15f, g) · esperando, rechazada, sin vender, número y serie, cargando, sin conexión (R15+) · hoja del visor.
- **Qué falla**
  - La verificación real no manda: `rechazada` solo existe por variante, aunque `ganadorEntrega.verificacionIdentidad` llega de la API y nadie la lee.
  - Cuatro estados ocupan el dock con un botón deshabilitado; en «sin vender» queda una barra vacía.
  - Horas del reporte, código y publicación son constantes sumadas al cierre (`:142-150`), no lo que pasó. `resultadoPublicado` y `lineaGanador` llegan y no se usan.
  - El ganador compite con cinco tarjetas de contorno; reporte, evidencia y ayuda pesan lo mismo que el resultado. La evidencia es un marcador gris; «Descargar» y «Ver el reporte (PDF)» solo muestran un aviso.
- **Cómo queda** — (1) Héroe según estado (abajo). (2) Qué sigue, en una frase, con el botón si ya se puede. (3) Verificación del ganador como línea de tiempo. (4) Evidencia; reporte previo y «Cómo se elige al ganador» plegados.
  - **Bloque**: cerradas, Pino (vendidos, recaudo, cuenta); esperando y verificando, Menta; verificado, Trébol con el boleto monumental y el ganador; rechazada y sin vender, ninguno: número grande sobre blanco, tono sereno. **Dock**: solo cuando hay acción: «Coordinar la entrega», negro sobre Trébol; el motivo de espera pasa al contenido. En sin vender y rechazada, «Escribir en el canal». **Vidrio**: barra superior y dock. **Movimiento**: celebración de 600 y Giro una vez al ver el ganador por primera vez; con reducir movimiento, solo opacidad. Las cifras que cuentan van en negrita y subrayadas, no solo en color.
- **Dos niveles**

  | 5G (hoy) | V |
  | --- | --- |
  | «…en dos fuentes oficiales» | «Estamos confirmando el resultado en dos fuentes de la lotería.» |
  | «Resultado oficial · Lotería de Medellín» | «Resultado de la Lotería de Medellín» |
  | «Evidencia oficial», «Captura del resultado oficial», «Sitio oficial de la …» | «Evidencia del resultado», «Captura del resultado», «Sitio web de la …» |
  | Reporte de 5 pasos, con «Lista enviada al operador» | **4 pasos**, sin ese paso |
  | «Clover y el operador reciben además el nombre y el documento…» | «Clover recibe además el nombre y el documento de cada comprador.» |
  | «Clover le pide al operador una nueva fecha…» (dos textos, `:253` y `:305`) | «La rifa queda próxima a reprogramar para los 900 boletos vendidos. Te avisamos aquí la nueva fecha.» |
  | Plazo de reclamo con chip «Regla legal» | Mismo plazo si el dato llega, sin ese chip |
  - «Acta del sorteo publicada por la lotería» se conserva: es un documento de la lotería. No hay menciones a observadores en el flujo.
- **Componentes**

  | Parte | Sistema | Local que se retira |
  | --- | --- | --- |
  | Número ganador | `Numero` en tamaño monumental (variante nueva) | `PremioMayor`, `TarjetaGanador` |
  | Pasos y verificación | `Pasos` como línea de tiempo | `LineaTiempo` |
  | Fuentes · ayuda | `ElementoLista` · plegable | `Evidencia`, `Rotulo` · `BloqueGris` |

### TR2 · Día del sorteo con número aleatorio
`src/flujos/f6/DiaSorteo.tsx` (misma ruta que R15)
- **Hoy hace**
  - [ ] Antes: «Hoy a las 20:00», cuánto falta, cinco pasos con fecha y detalle, enlace con Copiar y Compartir, redes, «Ya avisamos a los 4.812 compradores.» y «Ver la transmisión».
  - [ ] En vivo: marco 16:9, conectados, «Esperando el número», autorización y «+18 · Juega con responsabilidad», audiencia por canal con su nota, paso a paso anunciado, recarga cada 5 s.
  - [ ] Ganador: boleto, quién ganó, número al azar, registrado, prueba, «No tienes que registrar nada», lo que sigue, «Ir a la entrega del premio» → R16.
  - [ ] Sin vender: número, fecha y hora propuestas con validación y rango de horas, motivo, soporte, boletos que siguen, «Enviar la solicitud». Enviada: aviso y datos.
- **Estados** — antes (TR2a) · en vivo (TR2c) · ganador (TR2d) · sin vender (TR2e) · enviada, datos del repositorio, cargando, sin conexión (TR2+) · solo en código: sin datos, errores de fecha y hora.
- **Qué falla**
  - En vivo no se puede abrir ni compartir la transmisión: el único botón está en el estado anterior (captura TR2c, sin acción).
  - La franja legal del video usa una sola línea: con texto grande se corta.
  - «Vendido» en chip verde bajo el boleto ganador (TR2d): dice lo menos importante; quién ganó queda como una fila gris.
  - Fecha y hora se escriben a mano, con barras y dos puntos, sin calendario.
  - «Con lotería, tú los escribes» contradice a R15, donde el rifador no escribe el resultado.
- **Cómo queda** — (1) Antes: **bloque Menta** «Hoy a las 20:00», cuánto falta y compradores avisados; enlace para compartir; pasos. (2) En vivo: marco **negro** a lo ancho; debajo paso a paso y audiencia. El texto de la franja envuelve, sobre sólido. (3) Ganador: **bloque Trébol** con boleto monumental, nombre y ciudad; qué sigue; prueba en simple («Un número al azar que nadie puede escoger») y número, hora y referencia a un toque. (4) Sin vender: sin bloque; número, explicación, `Calendario` y selector de hora, resumen de lo que se envía.
  - **Bloque**: Menta antes, negro en vivo, Trébol con ganador, ninguno sin vender. **Dock**: antes y en vivo «Ver la transmisión» y compartir circular; ganador, negro; sin vender «Enviar la solicitud»; enviada, sin dock. **Vidrio**: controles sobre el video y dock. **Movimiento**: el número aparece una vez en 600; háptica de éxito. «En vivo» lleva texto, no solo punto. iOS y Android: selector de fecha del sistema en cada uno.
- **Dos niveles**
  - La línea de preparación baja de 5 a **4 pasos**: sale «Boletería reportada a la autoridad». Ese título viene en los datos: lo debe omitir la fuente, no la app. Franja del video: V «Verificada por Clover» en lugar de la autorización; «+18 · Juega con responsabilidad» queda.
  - Sin vender: «La norma te pide solicitar a la autoridad la reprogramación…» pasa a «El 86203 no se vendió, así que no hay ganador en este intento. Propón una nueva fecha y Clover la revisa.» La ayuda «La autoridad puede pedir otra» pasa a «Clover puede proponerte otra». Enviada: «Te avisamos aquí cuando Clover responda.»
- **Componentes**

  | Parte | Sistema | Local que se retira |
  | --- | --- | --- |
  | Transmisión | `Video` | marco local |
  | Fecha y hora | `Calendario`, `Selector` | dos `Campo` |
  | Datos, prueba y pasos | `Resumen`, `Pasos` | `Datos`, `NumeroGrande`, `EtiquetaClara`, `BotonSorteo` |

### TR3 · Sello de tus boletos
`app/rifa/[id]/sello.tsx`, `src/flujos/f6/transparencia.tsx`
- **Hoy hace**
  - [ ] «Tus 640 boletos vendidos tienen huella» y «Cada boleto que vendes queda con un sello público que prueba que no se alteró. No tienes que hacer nada: Clover lo hace solo.»
  - [ ] Barra; Sellados, Sellando (normal, unas horas), Con sello demorado, Último sello.
  - [ ] Demorados: aviso, número, «Intento 3 de 6», hora del próximo, plazo de revisión y «El sorteo no se mueve por esto.»
  - [ ] «Compartir el verificador» y «Descargar el reporte de sellos (CSV)». Sin sellos: su texto.
- **Estados** — normal (TR3a) · demorados (TR3b) · cargando, sin conexión (TR3+) · solo en código: sin boletos sellados, error al descargar.
- **Qué falla**
  - Habla de «huella» y «sello» como si fueran lo mismo, y nunca muestra una: solo viene en el CSV.
  - El título dice que los 640 tienen huella mientras la barra dice 634 sellados: parece contradicción.
  - Con demorados, un bloque negro de alerta ocupa el lugar del título para algo que el rifador no tiene que resolver (captura TR3b). «Sellados» aparece dos veces: en la barra y en la fila de abajo.
- **Cómo queda** — (1) Título «Sello de tus boletos». «634 de 640 boletos sellados», barra y «6 en camino: es normal, tarda unas horas.» (2) **La huella en simple:** «Cada boleto tiene una huella: un código que sale de sus datos. Si alguien cambia el boleto, la huella deja de coincidir. Guardamos esa huella en un registro público.» (3) Demorados: aviso blanco con reloj, «2 boletos se demoran en sellarse. Clover los reintenta solo.» y la lista. (4) «Para tus compradores» con Compartir el verificador. (5) **Detalle técnico**, a un toque (plegado): Último sello, intentos por boleto, y Descargar el reporte (CSV) con «número, huella, estado, registro y fecha». Solo aquí va la monoespaciada. La huella por boleto **no llega** a la pantalla: no se dibuja un ejemplo; se pide al contrato.
  - **Bloque**: ninguno; la cifra va sobre blanco. Todos sellados: ícono Trébol y «Todos tus boletos están sellados», sin bloque. **Dock**: no; «Compartir el verificador» es botón secundario. **Vidrio**: barra superior.
- **Dos niveles**: el sello no depende del nivel y es igual en los dos. Nunca llamarlo «registro oficial» ni sumarlo a las garantías.
- **Componentes**

  | Parte | Sistema | Local que se retira |
  | --- | --- | --- |
  | Avance y datos | `Progreso`, `Resumen` | `Datos`, `Progreso` local |
  | Aviso · detalle | `Aviso` · plegable (nuevo) | `Aviso` negro · `Huella` |

### R16 · Entrega del premio
`app/rifa/[id]/entrega.tsx`, `firma.tsx`, `archivos.tsx`
- **Hoy hace**
  - [ ] Cuatro pasos: Coordinar, Entregar, Registrar, Validación de Clover. Ganador verificado con documento, boleto, ciudad y celular; «Usa estos datos solo para la entrega del premio.»; escribirle → Mensajes.
  - [ ] Propuesta: fecha («Debe ser antes del …, 30 días después del sorteo.»), hora, lugar, quién entrega, teléfono, con validaciones; enviada con «Cambiar la propuesta»; confirmada.
  - [ ] Acta: premio, serial, rifa, entrega; dos permisos de fotos y «Pídele permiso antes de tomar las fotos…».
  - [ ] Fotos (premio, ganador si autorizó, tarjeta de propiedad con PDF); dos firmas; declaración jurada completa con casilla; declaración del ganador con plazo de 5 días hábiles y subida en PDF. «Registrar la entrega» con lo que falta y diálogo «…no podrás cambiar el acta».
  - [ ] Registrada en solo lectura, PDF del acta, validada con «Mostrar en mi perfil» y → R17, observaciones con «Corregir el acta».
- **Estados** — pendiente, datos (R16a, b) · en curso, fotos y firmas, declaración (R16c, d, e) · firma (R16f) · registrada, solo lectura (R16g, h) · propuesta, confirmada, validada, observaciones, cargando (R16+) · solo en código: permiso previo y negado, cámara, error, faltantes, diálogo.
- **Qué falla**
  - **El flujo no se puede terminar.** De «confirmada» no hay camino a «en curso»: solo se llega por variante o desde observaciones. Propuesta y confirmación viven en memoria y se pierden al salir.
  - **El acta puede mentir.** Registra la fecha fija `2027-01-22` y nombres de archivo fijos (`:236-240`); fotos y PDF no se suben, aunque el texto promete guardar «la fecha y la hora en que las tomas». `registrarEntrega` no captura el error: si falla, no pasa nada a la vista.
  - La declaración jurada, lo que más importa leer, va en una caja de 176 con desplazamiento interno. Trata al ganador siempre como «ella» («Ella la firma desde su app»).
- **Cómo queda** — (1) Pasos compactos arriba y H1 de lo que toca: «Coordina con Laura», «Haz el acta», «Clover revisa tu acta». (2) Coordinar: ganador en una fila con mensaje; formulario con calendario y hora. Enviada y confirmada se leen como resumen, no como campos apagados. Confirmada: «Empezar el acta» el día de la entrega. (3) Acta en cuatro secciones con avance: Permisos, Fotos, Firmas, Declaraciones. Se guarda al avanzar. (4) Fotos con el marco de cámara único y miniaturas reales. Firma: hoja con línea, «Borrar» y alternativa accesible por definir. (5) Declaración completa a la vista, sin caja interna; casilla debajo. (6) Registrada: resumen y PDF. Validada: «Premio entregado» y siguiente paso.
  - **Bloque**: ninguno mientras se trabaja; registrada, Menta «Clover está revisando tu acta»; validada, Trébol «Premio entregado» con «Ver la liquidación» en negro. **Dock**: la acción del paso; con faltantes «Ver lo que falta» lleva al primero. **Vidrio**: dock, barra y controles de cámara. Háptica de éxito al registrar. Atrás en Android avisa solo si algo no se guardó. Observaciones: superficie blanca, ícono y texto rojo solo en lo que hay que corregir.
- **Dos niveles**
  - Acta: sale la fila «Rifa · Res. …»; entra «Rifa · RF-00142 · Verificada por Clover». `FilasActa` ya la omite, pero sin reemplazo.
  - Declaración: hoy, sin autorización, el texto queda «…de la rifa autorizada con la , nuevo y a su nombre…» (`:484-485`): frase rota en un documento que se firma. **Si la declaración sigue en V**, propuesta: «Yo, {nombre}, en nombre de {rifador}, NIT {nit}, declaro que el {fecha} entregué a {ganador}, C.C. terminada en {cifras}, el premio {premio} de la rifa {código}, nuevo y a su nombre, y que los datos de esta acta son ciertos.» Casilla: «Leí la declaración y la firmo en nombre de {rifador}.»
  - «…declaro bajo la gravedad de juramento», los 30 días y los 5 días hábiles vienen de la norma. Si no aplican, el dato no llega: sin plazo no se muestra la frase y las secciones del acta bajan de 4 a 3 (sin Declaraciones). No se decide aquí.
  - «Autorizó tomar fotos» es permiso de la persona, pero choca con la regla de palabras: en los dos niveles queda «Laura dio permiso para tomar fotos…».
- **Componentes**

  | Parte | Sistema | Local que se retira |
  | --- | --- | --- |
  | Pasos | `BarraPasos` | `PasosAvance` |
  | Formulario | `Campo`, `Calendario`, `Selector`, `Casilla` | `Campo` y `Casilla` locales |
  | Fotos y PDF | `MarcoCamara`, `CargaArchivo` | `CargaDocumento`, tomas locales |
  | Firma · confirmación | `HojaInferior` · `Dialogo` | `HojaFirma` y `TrazoFirma` suben como `Firma` · `useConfirmar` |

### R17 · Liquidación
`app/rifa/[id]/liquidacion.tsx`, `desglosarLiquidacion` en `src/flujos/f6/logica.ts:328`
- **Hoy hace**
  - [ ] Valor del desembolso, cuenta y titular; boletos vendidos y fecha del sorteo.
  - [ ] Desglose por grupos con fórmula y origen (Regla legal o Supuesto). «Porcentajes de ejemplo. Los valores finales los confirma Clover.»
  - [ ] «Tu resultado de la rifa», «La póliza (2 % del valor del premio) no se devuelve.» y «Este resultado es una referencia para ti. No incluye impuestos ni otros gastos de tu empresa.»
  - [ ] Línea: Entrega registrada, En revisión, Aprobado (doble aprobación), Transferido. Programado y devuelto por el banco.
  - [ ] «Ver comprobante» (deshabilitado con motivo) y su hoja; «Revisar datos bancarios» → cuenta bancaria; Descargar PDF; «¿Algo no cuadra? Escríbenos» → soporte.
- **Estados** — transferido, desglose, resultado, estado, comprobante (R17a–e) · revisión, aprobado, devuelto, cargando, error (R17+) · solo en código: sin liquidación, comprobante no disponible.
- **Qué falla**
  - **`cuadra` se calcula y nadie lo mira** (`logica.ts:355`). Si los renglones no suman el desembolso, el rifador no se entera.
  - Ocho renglones con fórmula en monoespaciada antes del total; para saber por qué son $ 71.672.000 hay que leerlos todos. Sin subtotales.
  - La cifra principal se encoge al ampliar el texto (`:170`): hace lo contrario de lo que pide la persona. Sin liquidación todavía, dice «Revisa tu conexión» (`:70`).
  - La hoja del comprobante trae referencia y tipo de cuenta fijos, aunque llega `cuentaDestino`. La API no trae el estado «devuelto».
- **Cómo queda** — (1) **Bloque** con la plata: Menta «Te vamos a desembolsar» (revisión, aprobado); Trébol «Te desembolsamos» (transferido); cifra monumental, cuenta terminada en 4321, titular y fecha. Devuelto: bloque Menta y, **fuera**, aviso blanco con el error en rojo. (2) **La cuenta**, como recibo. Cada grupo muestra solo su subtotal; al tocarlo abre sus renglones con fórmula. Total fuerte al final. (3) **Tu resultado.** (4) **Línea de tiempo.** (5) Notas, PDF y «¿Algo no cuadra?».
  - **La cuenta con los renglones reales** (moto: 900 de 1.000 boletos a $ 80.000, premio de $ 32.000.000)

  | Grupo y renglón | Fórmula | 5G | V |
  | --- | --- | --- | --- |
  | **Ventas** (subtotal) | | **$ 69.912.000** | **$ 69.912.000** |
  | Boletos vendidos | 900 × $ 80.000 | $ 72.000.000 | igual |
  | Pasarela de pagos | 2,9 % de lo vendido | − $ 2.088.000 | igual |
  | **Derechos de explotación** (subtotal) | | **+ $ 1.120.000** | no existe |
  | Pagaste por adelantado | 14 % de $ 80.000.000 emitidos | $ 11.200.000 | — |
  | Corresponden a lo vendido | 14 % de $ 72.000.000 | $ 10.080.000 | — |
  | **Gastos de administración** | solo si llega el parámetro | devolución | no existe |
  | **Impuesto de timbre** | solo si llega; «No aplica: …» bajo el umbral | devolución | no existe |
  | **Comisión de Clover** (subtotal) | | **+ $ 640.000** | según la decisión |
  | Pagaste por adelantado | 8 % de $ 80.000.000 emitidos | $ 6.400.000 | caso A igual; caso B — |
  | Corresponde a lo vendido | 8 % de $ 72.000.000 | $ 5.760.000 | caso A igual; caso B − $ 5.760.000 |
  | **Desembolso** | suma de subtotales | **$ 71.672.000** | A $ 70.552.000 · B $ 64.152.000 |
  | *Tu resultado:* pagaste por adelantado | derechos + comisión + cargos + póliza | − $ 18.240.000 | A − $ 6.400.000 · B no existe |
  | Neto después de costos | | $ 53.432.000 | $ 64.152.000 en A y en B |
  | Valor del premio | | − $ 32.000.000 | igual |
  | Neto después del premio | | $ 21.432.000 | $ 32.152.000 |
  - La póliza (2 %, $ 640.000) va dentro de lo adelantado: no es renglón del desembolso y no se devuelve. «Pagaste» y «Corresponde» van en texto normal y solo «Te devolvemos» suma: así se entiende por qué dos cifras grandes no entran al total.
  - La fórmula del total usa los nombres de los subtotales, no una cadena de cifras: «Ventas netas + derechos devueltos + comisión devuelta».
  - Si `cuadra` es falso: aviso blanco «Estamos revisando esta cuenta. Escríbenos si tienes dudas.» y la cifra que entregó la API, sin recalcular.
  - **Dock**: transferido «Ver comprobante» negro; devuelto «Revisar datos bancarios» Trébol; revisión y aprobado, sin dock y con el motivo en la línea de tiempo. **Vidrio**: barra superior y dock; nunca bajo cifras. La cifra envuelve o baja de tamaño por escala, pero nunca menos de 28. Lector: cada renglón se lee «Pasarela de pagos, menos 2.088.000 pesos, 2,9 % de lo vendido». Háptica de éxito la primera vez que se ve «Transferido».
- **Dos niveles**
  - Grupos: de 3 (hasta 5 con cargos) a **2**, Ventas y Comisión. Renglones: de 8 (hasta 14) a 5 en el caso A y 3 en el B. «Tu resultado»: 5 en A; 3 en B, porque no hay adelanto que restar. Salen la frase de la póliza y el chip «Regla legal». Queda «Supuesto» mientras el porcentaje lo sea.
  - **Caso A:** la comisión se cobra por adelantado. **Caso B:** se descuenta al final. El neto es el mismo; cambia cuándo sale la plata. Manda el dato.
  - `desglosarLiquidacion` hoy no sirve en V: siempre arma el grupo de derechos («14 % de $ 80.000.000… $ 0»), saca la póliza por diferencia y siempre muestra su frase. Hay que decidir cada grupo por el dato, no por si da cero.
- **Componentes**

  | Parte | Sistema | Local que se retira |
  | --- | --- | --- |
  | Bloque de plata | `Resumen` en bloque Menta o Trébol | tarjeta y `EncabezadoCierre` |
  | Recibo por grupos | `Resumen` con subtotal y plegable (nuevo) | `FilaDato`, `Rotulo` |
  | Origen · línea | `Etiqueta` · `Pasos` | `ChipOrigen` · `LineaTiempo` |

### R18 · Historial y cuenta
`app/cuenta/historial.tsx`
- **Hoy hace**
  - [ ] Identidad, verificado, NIT, antigüedad, → perfil público. Reputación con cuatro hechos y «…No hay calificaciones con estrellas.» Rifas: en venta (→ R14), anteriores y «Ver las 12 rifas».
  - [ ] Documentos: aviso del certificado con «Subir el certificado» (PDF); 4 de la empresa y 4 de las rifas; visor con Descargar y Subir una versión nueva; «Clover revisa cada documento nuevo antes de aceptarlo.»
  - [ ] Soporte: escribir, horario, asistente identificado como inteligencia artificial, casos, ayuda.
  - [ ] Cuenta: datos de la empresa, datos bancarios, notificaciones, términos, tratamiento de datos, cerrar sesión con confirmación.
- **Estados** — rifas (R18a, b) · documentos (R18c) · soporte (R18d) · después de liquidar, sin rifas, sin casos, cargando, error (R18+) · hojas: visor, escribir a soporte, todas las rifas; diálogo de salida.
- **Qué falla**
  - **Escribir a soporte no envía nada:** muestra un aviso de éxito. «Ver todos los casos» abre la hoja de escribir.
  - «Toca una rifa para ver sus ventas…», pero las anteriores no se abren (no tienen id) y «Ver las 12 rifas» muestra 5.
  - Todo es fijo (`complementos.ts:113-150`) aunque existen `listarHistorial` y `listarDocumentos`. El certificado «por vencer» le sale hasta a quien no tiene rifas.
  - El selector queda a unos 590 px: al entrar por «soporte» no se ve el soporte. Mezcla historial, papeles, ayuda y cuenta; se repite con Perfil.
- **Cómo queda** — (1) Título según la entrada; identidad en una fila compacta. (2) `Segmentado` Rifas · Documentos · Soporte arriba, fijo al desplazarse. (3) Rifas: reputación en una línea de hechos y su nota; lista con foto, recaudo y resultado; cada fila abre su panel en solo lectura. (4) Documentos: primero lo que vence o falta; después empresa y rifas. (5) Soporte: casos abiertos, escribir, asistente, ayuda. Cuenta queda como última sección mientras Perfil no la reciba.
  - **Bloque**: ninguno. **Dock**: solo en Soporte, «Escribir a Soporte» negro. **Vidrio**: barra superior; el segmentado va sólido. Nuevo: vacío con «Crear una rifa», sin «0 de 0».
- **Dos niveles**
  - Documentos de las rifas: de 4 filas (Pólizas, Resoluciones de autorización, Actas de entrega, Liquidaciones) a **2** si todas son V. Con rifas mezcladas quedan las 4 y cada una cuenta solo las que la tienen; al abrirla se ve de qué rifa es. No se muestran «0 pólizas» ni «0 resoluciones».
  - «Cédula del representante legal» pasa a «Cédula de quien representa a la empresa».
  - La fila de cada rifa anterior lleva el mismo sello compacto de Mis rifas. Donde se listen papeles de una rifa V: «Esta rifa no tiene todavía autorización de operador.»
- **Componentes**

  | Parte | Sistema | Local que se retira |
  | --- | --- | --- |
  | Identidad · selector | `Avatar`, `InsigniaVerificado` · `Segmentado` | iniciales locales · `Segmentado` local |
  | Filas | `Lista`, `ElementoLista` | `Fila`, tarjetas |
  | Documento y subida | `HojaInferior`, `CargaArchivo` | visor local, `CargaDocumento` |

### Dudas y necesidades del flujo

**Al sistema.** (1) `Numero`: estado «No vendido»; los siete colores del manual (hoy Seleccionado y Ganador se ven iguales); que Vendido y Reservado respondan al toque en modo consulta (hoy solo libre y seleccionado); cinco cifras a 200 %. (2) `BloqueNumeros` (mosaico), `Migas` y `LeyendaNumeros` con conteo. (3) `Garantias` y `SelloGarantias` en los dos niveles, sin conteo. (4) Recibo por grupos: subtotal, renglones plegables, fórmula y origen. Lo necesitan también R8 y R12. (5) `Pasos` como línea de tiempo con fecha, nota y estado con error; plegable general; `Numero` monumental. (6) Íconos: en vivo, huella, bloque, cadena, señal, contrato (hoy en `iconos-sorteo.tsx`).

**A los datos.** (1) Nivel y garantías por rifa, con evidencia. Que la fuente omita los pasos del operador y la autoridad, y los grupos de la cuenta que no aplican. (2) Mapa: `desde`, `hasta` y `tamano_bloque` en el adaptador; `estado_coljuegos`; vencimiento de la reserva; comprador por número. (3) Desembolso devuelto; huella por boleto; propuesta y confirmación de la entrega; archivos del acta; envío a soporte.

**Preguntas para el usuario (V)**
1. ¿La comisión se cobra por adelantado o se descuenta al final? Cambia R17.
2. ¿Siguen la declaración jurada, sus 5 días hábiles, los 30 días de entrega y los 12 meses de reclamo? Cambia R15 y R16.
3. ¿Sigue el cierre un día hábil antes? El texto de R14 lo afirma como regla.
4. ¿Quién fija la nueva fecha si el número no se vendió?
5. ¿Hay sorteo con número aleatorio? Hoy espera la aprobación del operador y la autoridad (`sorteoAleatorio.disponible`). Si no, TR2 y las rifas de 100.000 no existen en este nivel.

**Contradicciones.** «Ningún texto dice “autorización”» y la frase obligatoria «no tiene todavía autorización de operador»: se tomó como la única excepción, junto con las dos filas hermanas de póliza y derechos. El manual apaga Vendido y para el rifador es el logro: se resuelve con la barra, sin cambiar el color.

**Bugs de función anotados (sin arreglar).** Recarga fallida que borra R14 y TR2 · mapa por niveles con la API · hora de liberación inventada · con ventas cerradas los bloques siguen con conteos de «en venta» · «Ver la ficha pública» lleva al perfil público. R15 no lee la verificación real y parpadea al cargar una rifa de número aleatorio. R16 sin salida desde «confirmada», fecha y archivos fijos, error silencioso; «Repetir» de la tarjeta en PDF abre la cámara; doble punto en «S.A.S..». R17 no usa `cuadra` · R18: soporte que no envía, «Datos de la empresa» lleva al perfil público. Descargas de R14, R15 y R17 que solo muestran un aviso. Compartir en iOS y Android, cámara, fluidez del mapa y áreas seguras: por comprobar en teléfono.

## 9. Flujo 7 · Perfil, videos, mensajes y asistente

Evidencia: código y capturas de `rediseno/antes/` y `capturas/android/`. Rutas relativas a `apps/rifadores-movil/`.

**Piezas que se describen una vez y se citan**
- **IA**: el rótulo visible es siempre «… · Inteligencia artificial» (`ETIQUETA_ASISTENTE`, `ETIQUETA_SUGERIDA`, `ETIQUETA_AUTOMATICA` en `src/flujos/f7/comun.tsx`) y el lector dice lo mismo. «IA» solo no basta.
- **Permiso y permiso negado**: la pantalla común 3.4. Hoja y diálogo: los comunes 3.3.
- **Aviso breve**: anclado a la pantalla, encima del dock, nunca dentro del rollo.
- **Contenido oculto**: «Teléfono oculto» o «Enlace oculto» con ícono dentro de la frase, y debajo el aviso completo de por qué.
- **Sello de la rifa**: `SelloGarantias` compacto. Con cinco, «5 garantías» y su número real; con dos, «Verificada por Clover». Sin dato, se trata como la segunda.

### Perfil · Raíz de la pestaña
`app/(pestanas)/perfil.tsx`
- **Hoy hace**
  - [ ] Avatar, nombre, ciudad e insignia «Rifador verificado» o «Verificación pendiente»
  - [ ] «Ver mi perfil público» abre la vista previa completa
  - [ ] Filas: Perfil público, Mis videos, Historial y cuenta, Datos bancarios, Grupos, Respuestas automáticas, Notificaciones; cerrar sesión vuelve a la bienvenida; «Recorrido de pantallas» solo en ensayo
  - [ ] «Clover Rifadores · Juega con responsabilidad · +18 · Aplican condiciones»
- **Estados**: normal (Perfil), cargando y error «No pudimos cargar tu perfil.» (solo código), verificación pendiente (solo código).
- **Qué falla**
  - Es un menú de ajustes: siete filas del mismo peso, sin grupos. Título pequeño, mientras Mensajes, también raíz, lo lleva grande (Android 12 y 13).
  - «Cerrar sesión» sale al primer toque, sin confirmar (`perfil.tsx:29`).
  - El asistente manda a «soporte de Clover desde Perfil» (captura 348), pero aquí no hay ninguna fila que diga Soporte: está dentro de Historial y cuenta.
  - En Android la línea legal queda cortada por la barra de pestañas (Android 13).
- **Cómo queda**: título grande «Perfil» → identidad (avatar 72, nombre, insignia, ciudad) sin tarjeta → «Ver mi perfil público» secundario → **Tu perfil**: Perfil público, Mis videos → **Atención**: Respuestas automáticas, Grupos → **Tu cuenta**: Historial y cuenta, Datos bancarios, Notificaciones, Soporte (abre `/cuenta/historial?segmento=soporte`, que ya existe) → Cerrar sesión aparte, con diálogo «¿Cerrar sesión?» → línea legal a 11, por encima de las pestañas.
  - **Bloque**: ninguno. **Dock**: no. **Vidrio**: pestañas y barra superior al desplazarse.
  - Pendiente: la insignia se cambia por una fila «Verificación pendiente» que lleva a `/alta/estado`.
- **Dos niveles**: nada cambia. «Rifador verificado» habla de la persona y es cierto en los dos.
- **Componentes** (parte → sistema → local que se retira): Identidad → `Avatar`, `InsigniaVerificado` → avatar propio; Filas → `Lista`, `ElementoLista` → `Fila` de `src/locales/bloques.tsx`; Cerrar sesión → `Dialogo` → —.

### R19 · Perfil público
`app/cuenta/perfil-publico.tsx`, `src/flujos/f7/perfil.tsx`
- **Hoy hace**
  - [ ] «Guardar» solo se habilita con cambios válidos; «¿Salir sin guardar?»
  - [ ] Foto: tomar, elegir, quitar; progreso «Subiendo foto… N %»; «Usa tu logo o una foto tuya. Sin dinero, sin menores y sin datos de contacto.»
  - [ ] Nombre (40): vacío «Escribe tu nombre público.»; al cambiar, «Tu nuevo nombre está en revisión. Mientras tanto, los compradores ven “…”»
  - [ ] Descripción (300) con contador; bloquea teléfono, enlace, promesa de ganar y largo, cada uno con su mensaje; ciudad obligatoria
  - [ ] «Lo pone Clover»: insignia activa o inactiva, «Actualizar verificación», rifas realizadas, premios entregados, En Clover desde; «Cómo se gana la insignia»
  - [ ] Vista previa en vivo y a pantalla completa, con «Los botones no funcionan aquí»; videos, rifas activas y pasadas, línea legal
- **Estados**: sin cambios (R19a), editando, cargando, error, teléfono (R19d), enlace, promesa, más de 300, hoja de foto, subiendo, guardado, nombre en revisión, insignia no activa, cómo se gana, salir sin guardar, vista previa completa (R19e); en código: permiso de cámara o fotos y negado, nombre o ciudad vacíos.
- **Qué falla**
  - Tras guardar no se ve ninguna confirmación: el aviso cae al final del rollo (captura 224; causa en `src/locales/marco.tsx:127-137`).
  - «Guardar» es texto arriba a la derecha, lejos del pulgar, en un formulario de más de una pantalla.
  - «Quitar foto» y la foto nueva avisan éxito, pero el avatar no cambia. En la vista previa, las cuatro pestañas parecen tocables y no hacen nada. El avatar es redondo aquí y con esquina en Perfil.
- **Cómo queda**: barra mínima → H1 «Tu perfil público» y una frase → control «Editar / Así te ven» → *Editar*: foto con «Cambiar foto», nombre, descripción, ciudad; luego «Lo pone Clover» como filas sin caja → *Así te ven*: la vista previa a todo el ancho con lo que se está escribiendo, sin guardar. Se conserva el botón de pantalla completa.
  - **Bloque**: ninguno. **Dock**: «Guardar cambios» negro, aparece con el primer cambio; sube con el teclado. Con un error, el botón queda apagado y el dock lleva el foco al campo.
  - **Vidrio**: barra superior y dock. Las rifas y cifras de la vista previa, sólidas. Nombre en revisión: aviso Menta pequeño bajo el campo, no solo al guardar.
- **Dos niveles**
  - El perfil no tiene nivel: lo tiene cada rifa. Cada rifa activa y pasada de la vista previa lleva su sello, y pueden verse los dos en la misma lista.
  - En «Verificada por Clover»: sello «Verificada por Clover», sin número ni «Autorizada». Nunca se resume el perfil como «rifador autorizado».
  - Hoja de la insignia: el texto de hoy sirve (identidad, datos bancarios, certificado de existencia). Se agrega: «La insignia habla de ti. Las garantías de cada rifa se ven en su ficha.»
  - Falta revisar la descripción: si el rifador escribe «autorizada», «oficial» o «Coljuegos», hoy pasa sin aviso (ver Dudas).
- **Componentes** (parte → sistema → local que se retira): Campos → `Campo`, `Entrada`, `AreaTexto`, `Selector` → `CampoTexto` de F7; Foto → `HojaInferior`, `Avatar` (falta 96) → `Hoja`, avatar redondo; Editar / Así te ven → `Segmentado` → —; Vista previa → `Perfil` → `VistaPreviaPerfil` se queda como armado.

### R20 · Subir video
`app/videos/subir.tsx`, `src/flujos/f7/{video,camara,archivo}.tsx`
- **Hoy hace**
  - [ ] Reglas completas al empezar (debe tener ×5, no puede tener ×4), compactas después, «Ver todas las reglas» con seis apartados
  - [ ] «Lo revisa una persona del equipo de Clover. Si no cumple, lo rechazamos y te decimos por qué.»
  - [ ] Grabar o elegir; vertical, 15 a 60 s, hasta 200 MB, MP4 o MOV; cinco errores con texto propio
  - [ ] Permisos de cámara, micrófono y fotos con sus tres momentos y alternativa; subida con %, cancelar, reintentar, cambiar video
  - [ ] Revisión previa IA de 9 puntos Cumple/Revisar, observación, «Agregar al texto» con antes y después, Deshacer, «Ver el segundo 00:21»; «Esta revisión es una ayuda y puede equivocarse. La decisión final la toma una persona del equipo de Clover.»
  - [ ] Rifa ligada (solo en venta; el video se retira al cerrar ventas), texto (150), portada, «Así se verá» con la franja obligatoria y «Esto se agrega solo»
  - [ ] Enviar; «¿Enviar con N cosas por revisar?»; enviado con código y menos de 24 horas; descartar; atajo al asistente
- **Estados**: eligiendo (R20a), permiso cámara (R20c), permiso fotos, diálogo del sistema (R20d), negado cámara, negado galería, grabando, subiendo (R20e), subida fallida, revisión en curso, 2 observaciones (R20f), confirmar texto (R20h), sin observaciones, detalles (R20i), enviar con pendientes, enviado (R20k), sin rifas, horizontal, largo, corto, pesado, formato, todas las reglas, descartar.
- **Qué falla**
  - **El video grabado se pierde.** Al parar se guarda `uri: null` antes de que termine `recordAsync`, y lo que llega después se ignora (`camara.tsx:45` y `:50-54`). Leído en código; falta verlo en teléfono.
  - Los errores de archivo y el permiso negado salen **bajo el pliegue**: la caja de reglas ocupa hasta ~722 de 844 px y la captura 267 con error se ve igual que la inicial 250.
  - «Cancelar subida» y «Cambiar video» borran el texto escrito sin avisar (`subir.tsx:195-202`); «Subir imagen» de la portada abre la galería de videos (`:445`).
  - En la revisión, lo que falla queda en 5.º y 6.º lugar, detrás del dock (captura 260).
  - Cámara: obturador de centro negro sobre negro (`camara.tsx:121`, captura 256), guía de 12 que desaparece y no vuelve, sin galería y sin ver lo grabado antes de usarlo.
- **Cómo queda**
  - *Elegir*: barra mínima con X y asistente → H1 «Nuevo video» → zona de carga con Grabar y Elegir de la galería; el error o el permiso negado aparecen **dentro de esa zona** → reglas completas debajo, sin caja.
  - *Con video*: reglas compactas siempre a la vista → Rifa → video grande vertical con la franja obligatoria **sobre sólido** → Texto → Portada → Revisión previa. La rifa va antes del video porque define qué dice la franja.
  - *Revisión previa*: rótulo IA, resumen «7 cumplen · 2 por revisar», primero lo que hay que revisar con su acción, y «Ver los 7 que cumplen» para abrir el resto.
  - *Cámara*: marco común con guía 9:16, cronómetro «00:12 / 01:00», instrucción fija antes de grabar, voltear, «Elegir de la galería», marca de los 15 s mínimos y revisión con reproducción, «Usar» y «Repetir». Menos de 15 s: «Usar» apagado y por qué.
  - **Bloque**: Menta en «Revisión previa» y en «Enviado» (en revisión); negro en video y cámara. **Dock**: «Enviar a revisión» Trébol, y sobre él la razón cuando está apagado; enviado: «Ver mis videos» negro.
  - **Vidrio**: botones sobre cámara y video en oscuro, dock. La franja obligatoria, nunca sobre vidrio. Háptica leve al empezar y parar de grabar. Android: atrás del sistema cierra la cámara y, si hay video, pregunta antes de descartar.
- **Dos niveles**
  - Franja, «Verificada por Clover»: «Verificada por Clover» y debajo «+18 · Juega con responsabilidad». Sin número. «Cinco garantías»: «Autorizada · Res. [número real]» y la línea de hoy. Si el número no llega, se usa la primera; nunca «Res. 0000» (hoy fijo en `video.tsx:49` y `:124`).
  - Reglas, antes de elegir rifa: «Lo ponemos nosotros: el sello de tu rifa y la línea “+18 · Juega con responsabilidad” salen solos en tu video.» Con la rifa elegida, el texto nombra su sello. Igual en el sexto apartado (`video.tsx:84`) y en la nota de la vista previa (`subir.tsx:474`): «El sello y la línea de juego responsable los pone Clover.»
  - Regla que se agrega a «No puede tener» solo en este nivel: «Decir que la rifa tiene autorización o póliza: todavía no las tiene.» Las reglas pasan de 4 a 5.
  - Rifa elegida: el selector muestra el sello de cada una; si se cambia, la franja cambia a la vista.
- **Componentes** (parte → sistema → local que se retira): Zona de carga → `CargaArchivo` → zona escrita en `subir.tsx`; Cámara → `MarcoCamara` (falta modo video) → `VistaCamara`; Franja y vista previa → `Video`, `SelloGarantias` → `Sobreimpresion`; Revisión de 9 puntos → falta lista de chequeo → `ListaChequeo` sube al sistema; Rifa y confirmaciones → `HojaInferior`, `Opcion` → `Hoja`, `Radio`.

### R21 · Mis videos (lista y detalle)
`app/videos/index.tsx`, `app/videos/[id].tsx`
- **Hoy hace**
  - [ ] Resumen del mes: publicados, vistas 18.382, guardados 444, boletos vendidos 53
  - [ ] Filtros con conteo: Todos, En revisión, Publicados, Rechazados, Retirados
  - [ ] Tarjeta con miniatura, estado en palabra, rifa, motivo del rechazo, «Subir versión corregida», «¿Crees que es un error? Escríbenos», métricas
  - [ ] «Boletos vendidos: compras hechas en las 24 horas siguientes… Es una estimación.»
  - [ ] Detalle: franja, código, motivo, métricas con fecha y hora, compartir, retirar, cancelar envío, copiar código; «No se puede volver a publicar: tendrías que subirlo otra vez.»; subir video; arrastrar para actualizar
- **Estados**: normal (R21a), cargando, vacío (R21d), vacío sin rifa, filtro sin resultados, error, detalle publicado, detalle rechazado, retirar; en código: detalle en revisión, retirado y «No encontramos ese video».
- **Qué falla**
  - El video recién enviado no abre: el detalle solo busca en los ejemplos (`[id].tsx:19`).
  - «Cancelar envío» abre «¿Retirar este video?» con un texto que no aplica.
  - El detalle de un video no reproduce el video; las miniaturas son cajas grises.
  - «Retirar», que no se puede deshacer, es el botón negro principal. «Subir video» es un «+» sin texto. Tres métricas en fila fija: al 200 % no envuelven.
- **Cómo queda**
  - *Lista*: título grande → bloque del mes → chips que se desplazan → filas con miniatura vertical, estado, título y rifa; el rechazo con motivo completo y su acción → nota de la estimación.
  - *Detalle*: visor negro a sangre con reproducir → franja obligatoria sólida → estado y motivo → métricas en columna si no caben → texto → «Retirar video» en rojo, de texto, al final.
  - **Bloque**: Pino «En noviembre» con boletos vendidos de protagonista (lista); negro (visor). **Dock**: lista, «Subir video» Trébol; detalle, «Compartir» negro si está publicado, «Subir versión corregida» Trébol si fue rechazado.
  - **Vidrio**: dock y botones circulares sobre el visor. **Gesto** arrastrar: hoy sin equivalente; se suma «Actualizar» en el menú de la barra. En revisión: hoja propia «¿Cancelar el envío?».
- **Dos niveles**: la franja del visor y la fila de la rifa usan el sello de **esa** rifa, con los textos de R20. En «Verificada por Clover» se quita «Autorizada · Res. …» del visor. El motivo de rechazo puede ser «Dice que la rifa tiene autorización».
- **Componentes** (parte → sistema → local que se retira): Tarjeta → `Video`, `Etiqueta` → `TarjetaVideo`; Filtros → `Chips` → `Chip`; Cargando, vacío, error → `Esqueleto`, `EstadoVacio`, `EstadoError` → los de F7.

### R22 · Bandeja de mensajes
`app/(pestanas)/mensajes.tsx`, `src/flujos/f7/bandeja.tsx`
- **Hoy hace**
  - [ ] Buscar por nombre y último mensaje; chips Todos, Compradores, Canales, Grupos; «Ver grupos»; Asistente fijado con «Inteligencia artificial»
  - [ ] «Tienes N preguntas sin responder. Son públicas: las ven todos en la ficha de la rifa.»
  - [ ] Fila: alias, rifa, vista previa con «Enlace oculto» y marca de respuesta automática, hora, sin leer
  - [ ] Silenciar, archivar (el canal no se archiva), leído/no leído, reportar, bloquear, Deshacer; menú con respuestas automáticas, bloqueados y archivados
  - [ ] Permiso de notificaciones, aviso de negadas, sin conexión con lo último cargado, arrastrar para actualizar
- **Estados**: normal (R22a), fila deslizada (R22b), permiso, negadas, cargando, vacío, filtro Grupos, búsqueda sin resultados, sin preguntas, sin conexión, error, menú; en código: toque largo, bloqueados, archivados.
- **Qué falla**
  - La primera conversación empieza a ~464 de 844 px (captura 283); con la tarjeta de permiso no se ve ninguna (285).
  - El engranaje se llama «Respuestas automáticas» para el lector, pero abre un menú de tres cosas (`mensajes.tsx:62`).
  - Los botones ocultos tras la fila siempre están montados: el lector y el foco los alcanzan sin verse (`bandeja.tsx:71-77`). Las acciones accesibles están en una vista que no recibe foco (`:78-83`); por comprobar en teléfono.
  - «Silenciar» y «Desbloquear» solo avisan: no guardan nada (`mensajes.tsx:305`).
- **Cómo queda**: título grande → buscador en píldora → chips → una fila de preguntas pendientes → fila del Asistente con su rótulo IA completo → conversaciones sin caja, con separador. El permiso pasa a una sola fila con «Activar» y cerrar. Meta: al menos cuatro conversaciones a la vista.
  - **Bloque**: ninguno. **Dock**: no. **Vidrio**: pestañas y barra superior. Sin conexión: una línea arriba con la hora de lo guardado.
- **Gestos y equivalente**

| Gesto | Hoy | Queda |
| --- | --- | --- |
| Deslizar a la derecha: leído/no leído | **sin equivalente** | en el menú de la fila y de la conversación |
| Deslizar a la izquierda: silenciar, archivar | toque largo, que también es un gesto | menú «Más» visible dentro de la conversación y del canal |
| Toque largo: reportar, bloquear | menú de R23 (en grupos y canales no) | igual, con lo que aplique en cada tipo |
| Arrastrar para actualizar | sin equivalente | «Actualizar» en el menú de la barra |

- **Dos niveles**: la segunda línea de la fila no lleva sello, para no cargarla. Solo cambia la vista previa de ejemplo del canal, que hereda R24.
- **Componentes** (parte → sistema → local que se retira): Fila → `ElementoLista` (falta deslizar accesible) → `FilaConversacion`, `FilaDeslizable`; Permiso, sin conexión → `Aviso` → tarjetas locales; Deshacer → `Notificacion` → `AvisoBreve`.

### R23 · Conversación
`app/mensajes/[conversacion].tsx`, `src/flujos/f7/chat.tsx`
- **Hoy hace**
  - [ ] Alias y relación con la rifa; tarjeta de la rifa que lleva al panel; «Esta conversación es privada. Los teléfonos y los enlaces de pago se ocultan solos. Puedes reportar o bloquear desde el menú.»
  - [ ] Dato oculto en la frase y aviso debajo: «Ocultamos un número de teléfono…» o «Ocultamos un enlace de pago. Los boletos solo se pagan dentro de Clover.»
  - [ ] Aviso **antes** de enviar teléfono o enlace
  - [ ] Sugerencias IA que solo llenan el campo; «Texto sugerido por el asistente. Revísalo y edítalo antes de enviar.»; Ocultar, Quitar
  - [ ] Respuesta automática marcada; «El asistente no respondió esta pregunta…»; reintentar envío
  - [ ] Silenciar, reportar (cinco motivos, últimos 20 mensajes, código), bloquear («Sus boletos siguen vigentes y participa en el sorteo igual.»), desbloquear
- **Estados**: normal (R23a), sugerencia en el campo (R23d), sugerencias cargando, teléfono antes de enviar (R23e), teléfono bloqueado (R23f), error al enviar, reportar (R23g), reporte recibido, bloquear, bloqueada, te bloqueó, no supo, cargando, automática, grupo; en código: silenciada, no encontrada.
- **Qué falla**
  - **Con lector de pantalla se pierde «Inteligencia artificial».** La burbuja anuncia «Respuesta automática, hora: …» y tapa la etiqueta visible (`chat.tsx:89-94`). El chip sugerido tampoco lo dice (`:208`).
  - Queda ~55 % del alto para leer (196 a 663 px): tarjeta, aviso, sugerencias y campo lo ocupan.
  - Las sugerencias se cortan a dos líneas (`chat.tsx:213`): no se lee lo que se va a poner.
  - Adjuntar no hace nada (`[conversacion].tsx:267`), «Ver perfil» solo cierra (`:275`), el error de envío va en gris.
  - En el grupo salen la tarjeta de una rifa, sugerencias de cobro y un aviso que invita a bloquear, que ahí no existe.
- **Cómo queda**: barra superior con alias y contexto → línea compacta de la rifa (nombre, sello, chevron) → aviso privado al inicio de la conversación → burbujas; el dato oculto va dentro de la frase, sin partirla → sugerencias con su rótulo IA en tarjetas que muestran la frase completa y se desplazan → campo.
  - **Bloque**: ninguno; la burbuja propia es negra. **Dock**: el campo de escribir, con enviar negro. Con teclado, las sugerencias se recogen a un botón «Sugerencias del asistente · Inteligencia artificial». **Vidrio**: barra superior; el campo sobre sólido.
  - Aviso previo a enviar: pegado al campo, blanco con ícono; ofrece «Editar» y «Enviar oculto». Error de envío: ícono y texto rojo, área de 48.
  - Grupo: sin tarjeta de rifa ni sugerencias de cobro; aviso sin «bloquear».
  - Tocar el dato oculto o su aviso no lo revela nunca. Mensaje nuevo: entra en 150 ms y se anuncia.
- **Dos niveles**
  - Línea de la rifa: «Verificada por Clover» en lugar de «5 garantías».
  - Tercera sugerencia (`guion.ts:172`), hoy «Puedes ver la autorización y la póliza en la ficha de la rifa.», queda: «Esta rifa no tiene todavía autorización de operador ni póliza. Clover verificó nuestra identidad y revisó el premio. Lo ves en la ficha.»
- **Componentes** (parte → sistema → local que se retira): Burbujas → `Burbuja`, `DiaChat` (falta el rótulo IA completo) → `Burbuja` de `chat.tsx`; Dato oculto y aviso → `DatoOculto`, `AvisoBloqueo` → los de `chat.tsx`; Rifa → `ContextoChat`, `SelloGarantias` → `TarjetaRifaChat`; Campo → `Redactar` (falta aviso, contador, error) → `Compositor`.

### R24 · Canal de la rifa
`app/mensajes/canal/[rifaId].tsx`
- **Hoy hace**
  - [ ] Solo publica el rifador; explica a cuántos llega y que reciben notificación
  - [ ] Novedades con autor, insignia, fecha, foto, «Lo vieron N compradores», borrar
  - [ ] Tres ideas IA; campo de 500; «Llega a los 412 compradores de esta rifa, con notificación.»; foto «sin menores, sin dinero en efectivo y sin datos de contacto»
  - [ ] Teléfono y enlace bloquean; revisión IA de presión con Usar o Ignorar
  - [ ] Confirmar: «No se puede editar después; sí puedes borrarla.»
  - [ ] Ventas cerradas, liquidada con resultado «Publicado por Clover», «Este canal está cerrado. Los compradores pueden seguir leyéndolo.»
- **Estados**: normal (R24a), borrador del asistente (R24b), confirmar (R24c), revisión previa, teléfono, con foto, vacío, borrar, ventas cerradas, liquidada; en código: enlace, enviando, cómo funciona, cargando, error.
- **Qué falla**
  - Quedan ~39 % del alto para leer novedades (287 a 617 px) y ~215 px de ancho para escribir 500 caracteres, con «Publicar» al lado.
  - El botón de la sugerencia sale cortado: «Usar: “Quedan 360 boletos d…» (captura 313).
  - Dice «Las ventas cerraron el 15/01/2027 a las 20:00», escrito a mano; la rifa del ejemplo cierra el 14/01/2027 a las 23:00 (`BRECHAS-api.md:71`). La foto siempre se dibuja como un regalo. Borrar, destructivo, va en negro.
- **Cómo queda**: barra superior → línea compacta de la rifa con sello → novedades sin caja → dock «Escribir una novedad» que abre un editor de pantalla completa: a quién llega, campo alto, foto, ideas IA con texto completo, errores y contador; al publicar, la confirmación con «Así saldrá».
  - **Bloque**: ninguno. **Dock**: lista, «Escribir una novedad» negro; editor, «Publicar» Trébol. **Vidrio**: barra superior y dock.
  - Cerrado: sin dock, aviso fijo. Liquidada: el resultado va primero, con el número completo.
  - Salir del editor con texto conserva el borrador. El menú suma Silenciar, hoy solo con gesto en la bandeja.
- **Dos niveles**
  - «Empezamos la venta. La rifa está autorizada con la Res. 0000 de 2026…» (`guion.ts:206`) queda: «Empezamos la venta. Clover verificó nuestra identidad y revisó el premio. El sorteo es el 15/01/2027 a las 23:00 con la Lotería de Medellín.»
  - «La factura y la póliza están en la ficha» (`:212`) queda: «La factura está en la ficha de la rifa.» Las tres ideas IA no nombran garantías: sirven en los dos.
- **Componentes** (parte → sistema → local que se retira): Novedad → `Avatar`, `InsigniaVerificado`, `FotoPremio` → `TarjetaNovedad`; Editor → `AreaTexto`, `CargaArchivo` → `Compositor`; Antes y después → falta en el sistema → `HojaAntesDespues` sube al sistema como `AntesDespues`.

### R25 · Grupos
`app/cuenta/grupos.tsx`
- **Hoy hace**
  - [ ] Lista con rol, miembros, último mensaje, fecha y sin leer; «Las ventas y los pagos van siempre por la rifa, nunca por el grupo.»
  - [ ] Crear: foto, nombre (40), descripción (200), quién puede entrar; «Solo mayores de 18 años. Nadie entra sin aceptar. En el grupo también se ocultan teléfonos y enlaces de pago.»
  - [ ] Invitar: compartir enlace, elegir seguidores, después
  - [ ] Límite: «Ya creaste 5 grupos, el máximo. Para crear otro, cierra uno.»; silenciar y Ajustes al deslizar
- **Estados**: lista (R25a), vacío (R25b), crear, invitar, límite, fila deslizada, cargando; en código: nombre vacío o con enlace, error.
- **Qué falla**
  - **Deslizar no tiene equivalente.** La fila no recibe toque largo (`grupos.tsx:115`) y aun así anuncia «Mantén presionado para más acciones» (`bandeja.tsx`).
  - «Ajustes» responde «llegan pronto» y Silenciar solo avisa.
  - El segundo grupo y los recién creados abren una conversación que no existe.
  - En el límite, el «+» de arriba sigue abriendo Crear, y «cierra uno» no tiene con qué cerrarlo. El nombre no revisa teléfonos; la descripción no revisa nada.
- **Cómo queda**: título grande → frase de ventas y pagos → filas sin caja con menú «Más» visible → dock. Crear pasa de hoja a pantalla, con las reglas junto al botón.
  - **Bloque**: ninguno. **Dock**: «Crear un grupo» Trébol; en el límite, la frase completa en su lugar. **Vidrio**: barra superior y dock.
  - Gesto deslizar → el mismo Silenciar en el menú «Más» de la fila y del chat. «Ajustes» no se muestra hasta que exista.
- **Dos niveles**: nada cambia; el grupo no pertenece a una rifa.
- **Componentes** (parte → sistema → local que se retira): Fila → `ElementoLista`, `Etiqueta` → `FilaConversacion`, `FilaDeslizable`; Crear → `Campo`, `AreaTexto`, `GrupoOpciones` → `CampoTexto`, `Radio`.

### R26 · Preguntas
`app/mensajes/preguntas.tsx`
- **Hoy hace**
  - [ ] Pendientes y Respondidas con conteo; filtro por rifa; «Las preguntas y tus respuestas son públicas: las ve cualquiera en la ficha de la rifa.»
  - [ ] Responder (500) con la pregunta a la vista; propuesta IA «Revísala antes de publicar. Puede equivocarse.»; «Se publica en la ficha de la rifa con tu nombre.»
  - [ ] Errores de vacío, teléfono y enlace; revisión de promesa con Usar o Ignorar; confirmar
  - [ ] Editar, ver en la ficha, ocultar («Queda registrado.»), reportar
- **Estados**: pendientes (R26a), respondiendo (R26b), sugerencia (R26c), cargando sugerencia, publicar, promesa, respondidas, vacío, ocultar; en código: errores del campo, reportar, cargando, error.
- **Qué falla**
  - «Usar sugerencia» en la revisión de promesa pone siempre la respuesta de la cuarta pregunta, aunque se conteste otra (`preguntas.tsx:257-258`).
  - Salir de la respuesta borra lo escrito sin preguntar. «Editar» y salir deja la pregunta duplicada (`:202`).
  - Cuatro tarjetas con dos botones iguales cada una: ocho acciones del mismo peso.
  - Una respuesta de 279 caracteres se escribe viendo dos líneas (captura 329). «Ver en la ficha» lleva al panel, no a la ficha.
- **Cómo queda**: título grande → pestañas con conteo → filtro por rifa → aviso público → preguntas sin caja; tocar una la abre. *Responder* es una pantalla: pregunta fija arriba, campo alto, propuesta IA completa con «Usar esta respuesta», «Se publica en la ficha…» junto al botón.
  - **Bloque**: ninguno. **Dock**: «Publicar respuesta» Trébol. **Vidrio**: barra superior y dock. Salir con texto conserva el borrador. Al publicar, la fila pasa a Respondidas y se anuncia.
- **Dos niveles**
  - El filtro y la pregunta abierta muestran el sello de la rifa.
  - Si preguntan por autorización, permisos o póliza, la propuesta es: «Esta rifa no tiene todavía autorización de operador ni póliza. Clover verificó nuestra identidad y revisó el premio antes de aprobar la rifa.» Con cinco garantías: el número real y la póliza vigente.
  - «¿Tiene garantía?» es la del fabricante: se responde «garantía de fábrica», para no mezclarla con las garantías de la rifa.
- **Componentes** (parte → sistema → local que se retira): Pendientes / Respondidas → `Pestanas` → `Segmentado` local; Pregunta → `ElementoLista` → tarjeta local; Responder → `AreaTexto` → `Compositor`.

### R27 · Asistente
`app/mensajes/asistente.tsx`, `src/flujos/f7/{asistente.tsx,guion.ts}`
- **Hoy hace**
  - [ ] «Asistente de Clover · Inteligencia artificial» en la barra y en cada respuesta; pie fijo «El asistente es una inteligencia artificial y puede equivocarse. No cambia nada sin tu confirmación.»
  - [ ] Contexto (rifa que se crea o video) que lleva al paso
  - [ ] Rifa: regla del 40 % con la cuenta, descripción, factura leída, qué falta. Video: guion, subtítulos, revisión
  - [ ] Todo cambio pide confirmar con antes y después, y se puede deshacer
  - [ ] No sabe → soporte; fuera de reglas; no lee el archivo; error con reintento; borrar conversación; cómo funciona («No ve tus datos bancarios…»)
- **Estados**: primera vez (R27a), regla (R27b), descripción (R27c), confirmar (R27d), aplicada, factura (R27e), llenar Evidencias, pendientes (R27g), escribiendo, leyendo, no puede leer, fuera de reglas, no sabe, error, borrar, cómo funciona, video primera vez, guion (R27i), usar guion, subtítulos, revisión del video; en código: otra descripción, confirmar subtítulos, deshecho.
- **Qué falla**
  - Tarjeta dentro de burbuja dentro de fila con avatar: ~230 px para una cuenta de cinco renglones; las etiquetas se parten (captura 337).
  - Cada respuesta trae su botón negro principal: con tres respuestas hay tres acciones principales a la vez.
  - «Copiar» copia siempre la primera versión (`asistente.tsx:276`) y «Copiar guion» copia el texto del video, no el guion (`:321`).
  - Adjuntar no abre nada: simula siempre el mismo archivo (`:446`).
  - Las sugerencias iniciales se pierden al avanzar. La respuesta nueva no se anuncia al lector.
- **Cómo queda**: barra con nombre e «Inteligencia artificial» → contexto en una línea → respuestas a todo el ancho, sin burbuja ni avatar repetido, con su rótulo IA en cada turno → solo la última respuesta tiene botón principal; las anteriores pasan a texto → sugerencias siempre a mano sobre el campo → pie IA fijo sobre sólido.
  - **Bloque**: Menta solo en el resultado de una cuenta o lista («Llevas 4 de 7»). **Dock**: el campo. **Vidrio**: barra superior.
  - Confirmar: hoja con antes y después. Aplicar en Trébol porque hace avanzar la rifa.
- **Dos niveles** (qué contesta)

| Tema | Verificada por Clover | Cinco garantías |
| --- | --- | --- |
| Regla del 40 % | Si el mínimo aplica: la misma cuenta y «Es una regla de Clover: si el premio vale menos, no se puede enviar la rifa a revisión.» Si no aplica, no se ofrece el chip | Lo de hoy, «Es una regla legal…» (`asistente.tsx:252`) |
| Póliza | «Esta rifa no necesita póliza por ahora: no la pedimos ni la cobramos.» | Cotizar o subir la propia |
| Autorización | «Esta rifa no tiene todavía autorización de operador. Clover verifica quién eres y revisa el premio; una persona del equipo aprueba la rifa.» | Estado del trámite y número cuando exista |
| Qué me falta | Sale el renglón de póliza: 6 en vez de 7, «Llevas 4 de 6» | 7 renglones |
| Lo que pagas (`:306`) | Sin derechos ni póliza. Solo la comisión, si el dato la trae; si no, el renglón desaparece | «derechos, comisión y póliza» |
| Guion (`guion.ts:350`) | «Clover verificó al rifador y el premio. Solo para mayores de 18. Juega con responsabilidad.» | Lo de hoy |
| Contexto | «Paso 4 de 5 · Evidencias», si se quita el paso Póliza | «Paso 4 de 6» |

  Nunca aconseja decir que la rifa «es legal» ni promete cuándo llegará la autorización.
- **Componentes** (parte → sistema → local que se retira): Respuesta → `Burbuja` tipo asistente (falta a todo el ancho y rótulo completo) → `BurbujaAsistente`; Cuenta y datos leídos → `Resumen`, `Etiqueta` → bloques de `asistente.tsx`; Sugerencias → `Chips` → `Chip`.

### R28 · Respuestas automáticas
`app/cuenta/respuestas-automaticas.tsx`
- **Hoy hace**
  - [ ] Explica que cada respuesta llega marcada como «Respuesta automática» y como inteligencia artificial
  - [ ] Interruptor por rifa en venta; a los 10 minutos o al instante; «Si contestas tú antes, el asistente no responde.»
  - [ ] Cinco temas con ejemplo; mínimo uno; «Usa solo los datos de la rifa…»
  - [ ] Nunca contesta: pagos por fuera, promesas, datos personales, quejas y devoluciones
  - [ ] Registro de 7 días con pregunta, respuesta, tema o «Pasada a ti»; ver conversación, responder, reportar; guardar, primera activación, salir sin guardar
- **Estados**: sin cambios (R28a), sin guardar, activar (R28e), guardado, desactivado, ningún tema, sin rifas, registro vacío, reportar, salir; en código: cargando, error, ver más.
- **Qué falla**
  - **Reportar una respuesta de la IA solo existe con toque largo** (`:230`), y el texto manda a «el menú de la respuesta», que no existe (`:265`).
  - Solo aparece la primera rifa en venta (`:25`): las demás no se pueden encender ni apagar.
  - «Cuándo contesta» se elige pero no se guarda (`:103`).
  - La hoja de primera activación dice «Respuesta automática» y calla «inteligencia artificial» (`:283`).
  - Con ningún tema, el error queda bajo el pliegue (captura 362).
- **Cómo queda**: H1 y explicación con IA → control «Ajustes / Registro». *Ajustes*: todas las rifas en venta con su interruptor y sello, cuándo, temas, nunca contesta. *Registro*: resumen de 7 días, filas con rótulo IA y menú «Más» visible.
  - **Bloque**: ninguno. **Dock**: «Guardar» negro con «Tienes cambios sin guardar.»; sin temas, el dock dice el error y lleva al grupo. **Vidrio**: barra superior y dock.
  - Gesto toque largo → «Reportar esta respuesta» en el menú «Más» y también en el menú de R23.
- **Dos niveles**
  - Los temas valen para todas las rifas y puede haber de los dos niveles: «Autorización y póliza» pasa a llamarse «Garantías de la rifa», con un ejemplo por cada nivel que el rifador tenga en venta.
  - Ejemplo «Verificada por Clover»: «Esta rifa no tiene todavía autorización de operador ni póliza. Clover verificó al rifador y revisó el premio.» Con cinco: número y póliza reales, nunca «Res. 0000» ni «N.º 000000» (`guion.ts:375`).
  - Se agrega a «Nunca contesta»: «Cuándo tendrá autorización la rifa». Esa pregunta te la pasa a ti.
- **Componentes** (parte → sistema → local que se retira): Ajustes → `Interruptor`, `GrupoOpciones`, `Casilla` → los de `controles.tsx`; Registro → `ElementoLista`, `Burbuja` automática → bloque local.

### Ajustes · Notificaciones
`app/cuenta/notificaciones.tsx`
- **Hoy hace**
  - [ ] Pedir el permiso; negado, explica y abre Ajustes
  - [ ] Cinco interruptores: mensajes, preguntas, revisión de rifas y videos, resumen de ventas, sorteo y entrega
  - [ ] «Los avisos de seguridad y de pagos siempre llegan, aunque apagues los demás.»
- **Estados**: sin pedir (Ajustes); en código: concedido, negado, aviso por cada cambio.
- **Qué falla**
  - Sin permiso, los cinco interruptores aparecen encendidos (captura 367): dice que avisa cuando no puede.
  - Nada se guarda: al volver, todo queda como antes.
  - El aviso «Activamos…» cae al final del rollo.
- **Cómo queda**: H1 «Notificaciones» → estado del permiso → cinco filas → la frase de seguridad y pagos junto al título de las filas, no al final. Sin permiso, los interruptores se ven pausados con «Se activan cuando permitas las notificaciones».
  - **Bloque**: ninguno. **Dock**: no; «Activar notificaciones» negro en su lugar. **Vidrio**: barra superior. iOS dice «Ajustes», Android «Configuración».
- **Dos niveles**: nada cambia.
- **Componentes**: permiso → `Aviso` → tarjeta local; filas → `Interruptor` → el de `controles.tsx`.

### Dudas y necesidades del flujo

**Al sistema**
1. `Burbuja`: sus rótulos dicen solo «Asistente de Clover» y «Respuesta automática». Falta «· Inteligencia artificial» visible y en la lectura, y una variante a todo el ancho.
2. `Notificacion` anclada sobre dock y pestañas; con «Deshacer» no debe irse a los 5 s.
3. `Redactar` con contador, error, aviso previo, espacio para sugerencias y modo compacto con teclado.
4. `MarcoCamara` en modo video: cronómetro, mínimo, voltear, galería y revisión con reproducción.
5. Fila deslizable cuyos botones no existan para el lector ni el foco mientras está cerrada, con menú «Más» equivalente.
6. `Video` y `SelloGarantias` con franja sobre sólido en los dos niveles; lista de chequeo Cumple/Revisar; hoja de antes y después; `Avatar` de 96.
7. `DatoOculto` con ícono y los textos «Teléfono oculto» y «Enlace oculto» dentro de la frase.

**Para decidir**
- ¿La franja del primer nivel conserva «Aplican condiciones»? La dirección trae «+18 · Juega con responsabilidad»; la línea de hoy tiene las tres partes.
- ¿Sigue el premio mínimo en «Verificada por Clover»? De eso depende la respuesta del 40 % y su texto «regla de Clover», que hoy no está confirmado.
- ¿Se cobra comisión por adelantado en ese nivel? El asistente la nombra solo si el dato existe.
- Si el rifador escribe «autorizada», «legal», «oficial» o «Coljuegos» en descripción, video, canal, chat o respuesta de una rifa sin autorización, hoy nada lo frena. Propongo la misma revisión de las promesas: «Esta rifa no tiene todavía autorización de operador. Quita “…”.» Es función nueva.
- Si una rifa cambia de nivel, ¿los videos ya publicados cambian de franja o se vuelven a procesar?

**Datos que hacen falta**: garantías por rifa con número y póliza reales. La API ya tiene `GET /rifas/{codigo}/garantias`; falta llevarlo a los tipos de `packages/datos-rifadores`. También notificaciones, silenciar y «cuándo contesta», que hoy no se guardan.

**Bugs de función vistos** (se anotan, no se arreglan; los demás están en «Qué falla» de R20, R21, R25, R26, R27 y R28)
- `subir.tsx:562`: una grabación de menos de 15 s pasa como de 15. Al llegar a 60 s la cámara sigue en «grabando».
- Por comprobar en teléfono: el video grabado, las acciones de las filas con TalkBack y VoiceOver, el teclado en Android y el hueco bajo el campo de escribir en iPhone.

## 10. Inventario de componentes

Regla del usuario, sección 4 bis de la dirección: **un solo componente por cosa**. En esta app solo quedan composiciones de pantalla: ninguna pieza con forma propia.

| | Piezas |
| --- | --- |
| Componentes propios hoy | **263** |
| Se retiran: el sistema ya los cubre | 162 |
| Suben, fundidos en 34 componentes nuevos (y 6 íconos) | 60 |
| Se quedan como composición | **41** |

Aparte están las rutas de `app/` (pantallas y sus marcos de navegación), que son composiciones y se quedan. 206 de las 263 tienen gemelo en otra app.

**Cómo leer la tabla.** «Se retira»: el sistema ya tiene esa pieza; entre paréntesis va lo que le falta para reemplazarla sin perder función. «Sube»: el sistema no la tiene y otra pantalla o app la necesita. «Se queda»: solo ordena piezas del sistema y las conecta con los datos. «Usos» es cuántas veces aparece en el código.

**Gemelos.** CM es compradores móvil; CW, compradores web; RW, rifadores web; P, panel. «=» quiere decir que la otra app tiene una pieza con el mismo nombre; con otro nombre, va escrito. Los nombres los saqué del código de cada app con un script. **Que hagan lo mismo lo juzgué por el nombre y el sitio, no comparé su código**: lo confirma la sesión del sistema al fundirlos.

### 10.1 El buscador y otras formas dibujadas a mano

- **El caso que notó el usuario también pasa dentro de esta app.** Mensajes dibuja su propio buscador con `TextInput` (`mensajes.tsx:150`), y bancos, compradores y el mapa usan `Campo` con una lupa. Los cuatro pasan a `Buscador`.
- **18 de los 45 archivos de `app/`** escriben radios en sus propios estilos, sin componente: miniaturas, cajas y marcos. No salen en el inventario porque no tienen nombre, y también se retiran.
- **Hay colores escritos a mano en 9 archivos:** velos negros, y los diálogos que imitan a iOS (`#0A60D6`, `#F2F2F2`) en F6, F7 y permisos. Pasan a `Dialogo` y `HojaInferior`. Solo se queda el diálogo del sistema que se imita en el ensayo web.
- **`src/tema.ts` se retira:** es la copia local de los tokens. La app toma el tema en la raíz.
- **Nombres que chocan** con los del sistema y significan otra cosa: `Bloque` y `Verificado` de crear rifa, y `Chat` de la conversación. La regla automática los marcaría; se retiran o se renombran.

### 10.2 Lo que sube al sistema

| Componente | Qué es | Piezas que reemplaza aquí |
| --- | --- | --- |
| `Encabezado` | Título y bajada de pantalla | 2 |
| `HojaOrigenArchivo` | Elegir archivo, foto o cámara | 2 |
| `FotosOrdenables` | Fotos que se mueven y se quitan | 1 |
| `PantallaProceso` | Pagando, enviando | 1 |
| `ComoSeElige` | Ejemplo de cuáles cifras ganan | 1 |
| `Metricas` | Cifras con su etiqueta, en fila o en columna | 2 |
| `Novedad` | Publicación de un canal | 1 |
| `Firma` | Firmar con el dedo y ver la firma | 3 |
| `EvidenciaSorteo` | Capturas y fuentes del resultado | 1 |
| `Enlace` | Enlace dentro de una frase | 1 |
| `HojaDocumento` | Leer un documento largo | 1 |
| `IlustracionCedula` | Dibujo de marca de la cédula | 1 |
| `Recibo` | Grupos, subtotal, fórmula y origen | 4 |
| `OrigenRegla` | Regla legal, de Clover o supuesto | 2 |
| `Permiso` | Previo y negado, con el motivo como dato | 1 |
| `MedidorRegla` | Barra con marca del mínimo | 1 |
| `ResultadoSorteo` | Número ganador con las cifras que cuentan | 3 |
| `Icono` | Ya existe: faltan 6 dibujos | 1 |
| `MosaicoNumeros` | Bloques de números con su avance | 1 |
| `PiezaCompartir` | Historia, publicación y mensaje | 8 |
| `Seccion` | Grupo con título y acción | 2 |
| `DatoTecnico` | Huella o enlace que se copia | 1 |
| `TarjetaIA` | Propuesta del asistente con su rótulo | 1 |
| `ListaChequeo` | Cumple, revisar o falta | 2 |
| `Escribiendo` | El asistente está escribiendo | 1 |
| `FilaDeslizable` | Acciones al deslizar, con menú equivalente | 2 |
| `FilaConversacion` | Fila de la bandeja | 3 |
| `Sugerencias` | Frases sugeridas y su línea de aviso | 3 |
| `EtiquetaIA` | Rótulo «Inteligencia artificial» | 1 |
| `AntesDespues` | Comparar dos textos | 1 |
| `FilaVideo` | Video en una lista | 1 |
| `Superficie` | Fondo neutro que agrupa | 1 |
| `Contador` | Número de sin leer | 1 |
| `Pantalla` | Áreas seguras, teclado y rollo | 1 |
| `AvisoSesion` | Sesión abierta en otro dispositivo | 1 |

Los nombres son una propuesta: el definitivo lo pone la sesión del sistema.

### 10.3 Pieza por pieza

**`app/(pestanas)/inicio.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `ConCifras` | se retira | `Texto` (cifras tabulares) | 1 | RW = |
| `TituloConCuenta` | se retira | `Lista` con encabezado y conteo | 2 | — |
| `SinPartir` | se retira | `Texto`; espacio duro en el formateador | 2 | — |
| `TarjetaRifa` | se retira | `TarjetaRifa` (falta la vista de quien vende) | 1 | CM = · CW = · RW `RifaGrande` |

**`app/(pestanas)/mis-rifas.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `FilaRifa` | se retira | `ElementoLista` + `FotoPremio` | 1 | CM = · RW = |

**`app/(pestanas)/_layout.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `BarraPestanas` | se retira | `BarraPestanas` (falta la acción central «Crear») | 1 | CM = · CW = · RW = |

**`app/alta/bienvenida.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `Portada` | se retira | Desaparece en el diseño nuevo | 1 | — |

**`app/alta/estado.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `Cabeza` | se retira | `Bloque` + `InsigniaVerificado` | 3 | P = |
| `Titulo` | **sube** | `Encabezado`: título y bajada de pantalla | 3 | — |

**`app/alta/registro.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `ErrorCasilla` | se retira | `Casilla` (falta el estado de error) | 3 | CM = · CW `ErrorCampo` |

**`app/alta/verificacion/cedula.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `ErrorVibra` | se retira | Se elimina: no se vibra como castigo | 1 | — |
| `Previa` | se queda | Orden de textos e ilustración antes de la cámara | 2 | — |
| `Leida` | se retira | `MarcoCamara` (falta la revisión) | 1 | CM `VisorCedula` |
| `Captura` | se retira | `MarcoCamara` | 1 | CM `VisorCedula` |

**`app/alta/verificacion/selfie.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `Ovalo` | se retira | `MarcoCamara` (falta el modo rostro) | 2 | CM `VisorSelfie` |
| `Captura` | se retira | `MarcoCamara` (falta el modo rostro) | 1 | CM `VisorSelfie` |

**`app/crear-rifa/evidencias.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `OpcionOrigen` | **sube** | `HojaOrigenArchivo` | 3 | CM `HojaArchivo` |
| `LecturaAsistente` | se queda | Orden de `Resumen`, `EtiquetaIA` y botones | 1 | — |

**`app/crear-rifa/poliza.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `OpcionRadio` | se retira | `Opcion` | 2 | CM `OpcionUnica` |

**`app/crear-rifa/premio.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `ConContador` | se retira | `Campo` y `AreaTexto` (falta el contador) | 2 | P `TextoConContador` |
| `RejillaFotos` | **sube** | `FotosOrdenables` | 1 | RW `SeccionFotos` |
| `TarjetaVideo` | se retira | `CargaArchivo` + `Video` | 1 | — |

**`app/crear-rifa/resumen.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `Bloque` | se retira | `Lista` con encabezado y «Editar». Choca con el `Bloque` del sistema | 5 | — |
| `Dato` | se retira | `Resumen` | 14 | P = |
| `AvisoNegro` | se retira | `Aviso` | 3 | — |
| `HojaPasarela` | se retira | `Pasarela` en `HojaInferior` | 1 | CM `FormularioPasarela` |
| `Pagando` | **sube** | `PantallaProceso` | 1 | CM `SimboloGirando` · CW `SimboloGirando` |
| `Enviado` | se queda | Orden de `Bloque`, `Resumen` y botones | 1 | RW = |

**`app/crear-rifa/sorteo.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `AvisoGris` | se retira | `Aviso` | 2 | P = |
| `FilaSorteo` | se retira | `Resumen` | 3 | — |
| `TarjetaGanador` | **sube** | `ComoSeElige`: ejemplo de cuáles cifras cuentan | 1 | RW = · CW `ComoSeElige` |

**`app/cuenta/datos-bancarios.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `HojaBancos` | se retira | `Selector` (falta la hoja con `Buscador`) | 1 | — |

**`app/cuenta/historial.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `Hecho` | **sube** | `Metricas` | 4 | RW `Reputacion` |
| `TarjetaEnVenta` | se retira | `TarjetaRifa` | 1 | — |
| `TarjetaAnterior` | se retira | `TarjetaRifa` compacta | 2 | CM `TarjetaCompacta` |
| `FilaDocumento` | se retira | `ElementoLista` | 2 | RW = |

**`app/cuenta/perfil-publico.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `Formulario` | se queda | Orden de campos y su validación | 1 | CW = |
| `FilaDato` | se retira | `Resumen` | 3 | CM = · RW = · P = |
| `PantallaCompleta` | se queda | Orden de la vista previa | 1 | — |

**`app/cuenta/respuestas-automaticas.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `Formulario` | se queda | Orden de campos y su validación | 1 | CW = |

**`app/mensajes/asistente.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `Conversacion` | se queda | Conecta el guion con las burbujas | 1 | RW = · P = |

**`app/mensajes/canal/[rifaId].tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `CanalListo` | se queda | Orden de la pantalla | 1 | — |
| `TarjetaNovedad` | **sube** | `Novedad` | 2 | RW = · CM `Publicacion` · CW `Publicacion` |

**`app/mensajes/[conversacion].tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `Chat` | se queda | Orden de la pantalla. Se renombra: choca con el `Chat` del sistema | 1 | — |

**`app/rifa/[id]/entrega.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `Contenido` | se queda | Orden de la pantalla | 1 | CW = |
| `FilasActa` | se retira | `Resumen` | 2 | RW `DatosActa` |
| `CargaFoto` | se retira | `CargaArchivo` + `MarcoCamara` | 1 | CM `SelectorFoto` |
| `FilaFirma` | **sube** | `Firma` | 4 | CW `Firma` · RW `Firma` |

**`app/rifa/[id]/panel.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `TarjetaEntrada` | se retira | `ElementoLista` | 2 | — |
| `CuentaCierre` | se retira | `Cuenta` | 1 | RW `CuentaRegresiva` |
| `Garantias` | se retira | `Garantias` (faltan los dos niveles) | 1 | CW `GarantiasCompletas` · RW `FilasGarantias` |
| `FilaComprador` | se retira | `ElementoLista` + `Avatar` | 2 | — |
| `Compradores` | se queda | Orden de la sección y su filtro | 1 | RW = |

**`app/rifa/[id]/revision.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `Contenido` | se queda | Orden de la pantalla | 1 | CW = |
| `LineaTiempo` | se retira | `Pasos` (faltan nota y error) | 1 | CW = |
| `Marca` | se retira | `Pasos` | 1 | — |
| `Sello` | se retira | `SelloGarantias` (faltan los dos niveles) | 2 | CW = · RW = · CM `SelloCompleto` |
| `FilasPublicar` | se retira | `Resumen` | 1 | — |
| `FilaPar` | se retira | `Resumen` | 3 | — |
| `TarjetaComprobante` | se retira | `Resumen` | 1 | CW `VisorComprobante` · P `VisorComprobante` |
| `VistaPrevia` | se queda | Orden de `TarjetaRifa` y `LineaResponsable` | 1 | P = |
| `EsqueletoRevision` | se retira | `Esqueleto` | 1 | — |

**`app/rifa/[id]/sorteo.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `SorteoResultado` | se queda | Orden de la pantalla | 1 | RW = |
| `CuentaSorteo` | se retira | `Cuenta` | 1 | CW = · RW `CuentaRegresiva` |
| `Evidencia` | **sube** | `EvidenciaSorteo`: capturas y fuentes del resultado | 2 | CM = |

**`app/videos/subir.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `FilaPermiso` | se retira | `ElementoLista` | 3 | — |

**`src/datos/repositorio.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `ProveedorRepositorio` | se queda | Entrega datos, no dibuja | 1 | CM = · CW `ProveedorDatos` · RW `ProveedorDatos` |

**`src/estado/app.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `ProveedorApp` | se queda | Estado de la app, no dibuja | 1 | CM = |

**`src/estado/borrador.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `ProveedorBorrador` | se queda | Estado del borrador, no dibuja | 1 | — |

**`src/flujos/f4/camara.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `VistaCamara` | se retira | `MarcoCamara` | 3 | CM `MarcoVisor` · CW `VisorCamara` · RW `Camara` |

**`src/flujos/f4/componentes.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `Enlace` | se retira | `Boton` de texto | 47 | — |
| `EnlaceEnLinea` | **sube** | `Enlace` dentro de un texto | 5 | — |
| `PieConEnlace` | se retira | `DockAccion` (faltan enlace y aviso encima) | 5 | CM `PieFijo` |
| `Avance` | se retira | `BarraPasos` | 7 | CM `PasosAvance` |
| `CajaIcono` | se retira | `CajaIcono` | 17 | CM = |
| `ListaIconos` | se retira | `Lista` + `ElementoLista` | 6 | CM `FilaIcono` |
| `OpcionRadio` | se retira | `Opcion` | 2 | CM `OpcionUnica` |
| `ErrorCampo` | se retira | `Campo` | 18 | CW = · RW = |
| `CampoCodigo` | se retira | `CodigoVerificacion` (falta el éxito) | 1 | CM = · CW = · P = · RW `PasoCodigo` |
| `ArchivoFila` | se retira | `CargaArchivo` | 2 | P = · CM `FilaArchivo` · CW `FilaArchivo` |
| `ZonaCarga` | se retira | `CargaArchivo` | 2 | CM = · CW = |
| `HojaOrigen` | **sube** | `HojaOrigenArchivo` | 2 | CM `HojaArchivo` |
| `HojaDocumento` | **sube** | `HojaDocumento`: leer un documento largo | 4 | P `VerDocumento` |
| `HojaVideollamada` | se queda | Texto y botón dentro de `HojaInferior` | 3 | — |
| `LineaTiempo` | se retira | `Pasos` (faltan nota y error) | 9 | CW = |
| `Esqueleto` | se retira | `Esqueleto` | 53 | CM = · CW = |
| `IlustracionCedula` | **sube** | `IlustracionCedula`: dibujo de marca | 4 | RW `VistaCedula` |
| `EsquinasGuia` | se retira | `MarcoCamara` | 2 | — |
| `FilaPaso` | se retira | `ElementoLista` | 2 | — |

**`src/flujos/f4/reglas.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `ListaReglas` | se queda | Orden y textos de las reglas | 1 | RW `TarjetaReglas` |
| `FilaDesglose` | **sube** | `Recibo` | 3 | RW `FilaCalculo` · P `Desglose` |
| `EjemploMoto` | se queda | Orden de `Bloque` y `Recibo` | 1 | RW `EjemploMovil` |
| `TenAMano` | se queda | Textos dentro de `Lista` | 1 | RW = |

**`src/flujos/f5/Calendario.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `Calendario` | se retira | `Calendario` (falta el motivo de cada fecha apagada) | 2 | RW = · P = · CM `SelectorFecha` |
| `LeyendaCalendario` | se retira | `Calendario` (falta la leyenda) | 1 | — |

**`src/flujos/f5/CamaraDocumento.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `CamaraDocumento` | se retira | `MarcoCamara` | 1 | RW `Camara` |

**`src/flujos/f5/componentes.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `ChipOrigenF5` | **sube** | `OrigenRegla`: regla legal, de Clover o supuesto | 9 | RW `ChipOrigen` |
| `FilaDesglose` | **sube** | `Recibo` | 4 | RW `FilaCalculo` · P `Desglose` |
| `Esqueleto` | se retira | `Esqueleto` | 53 | CM = · CW = |
| `Radio` | se retira | `Opcion` | 8 | CM `OpcionUnica` |
| `FilaDato` | se retira | `Resumen` | 42 | CM = · RW = · P = |
| `Verificado` | se retira | `ElementoLista`. Choca con el `Verificado` del sistema | 6 | CM = · CW = |
| `Enlace` | se retira | `Boton` de texto | 45 | — |
| `CampoSeleccion` | se retira | `Selector` | 4 | CM = · CW `CampoLista` |
| `ErrorCampo` | se retira | `Campo` | 22 | CW = · RW = |
| `HojaOpciones` | se retira | `Selector` (falta la hoja) | 3 | CM `MenuHoja` |
| `MarcoPaso` | se queda | Pasos y guardado; pierde toda su forma | 12 | RW `PasoFormulario` |
| `Encabezado` | **sube** | `Encabezado` | 5 | RW = · CM `CabeceraGrande` |
| `LineaIcono` | se retira | `ElementoLista` | 3 | CM `FilaIcono` |
| `CargaArchivo` | se retira | `CargaArchivo` | 2 | CM `ZonaCarga` |
| `PantallaPermiso` | **sube** | `Permiso`: previo y negado | 2 | CM `PermisoPrevio` · CW `CamaraNegada` |

**`src/flujos/f5/Simulador.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `Cifra` | se retira | `Texto` (cifras tabulares) | 6 | CM = · RW = |
| `TarjetaRegla` | **sube** | `MedidorRegla` | 1 | — |
| `TarjetaAdelanto` | **sube** | `Recibo` | 1 | RW `FilaPago` |
| `TarjetaEscenario` | se retira | `Bloque` + `Segmentado` | 2 | RW = |
| `Escenarios` | se queda | Orden de `Bloque` y selector | 1 | — |
| `NotaPorcentajes` | se retira | `Texto` | 1 | — |
| `CuentasR8Vista` | se queda | Orden de la pantalla | 1 | RW `PanelCalculo` |
| `HojaCalculo` | se queda | `Recibo` dentro de `HojaInferior` | 1 | — |
| `BarraResultado` | se retira | `DockAccion` (falta la variante sólida con cifra y modo teclado) | 1 | CM `BarraCompra` · RW `PieAdelanto` |

**`src/flujos/f5/TipoSorteo.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `OpcionTipo` | se retira | `Opcion` (falta que se abra) | 5 | RW = |
| `Puntos` | se retira | `Lista` | 2 | — |
| `DiaHoraAleatorio` | se queda | Orden de `Calendario` y hora | 1 | CW `ProponerFecha` |
| `LoQueImplica` | se queda | Textos dentro de `Pasos` | 1 | — |

**`src/flujos/f6/archivos.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `CargaDocumento` | se retira | `CargaArchivo` | 1 | CM `ZonaCarga` |

**`src/flujos/f6/componentes.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `ChipEstado` | se retira | `Etiqueta` | 14 | CM `Estado` · P `EtiquetaEstado` |
| `EncabezadoCierre` | se retira | `TarjetaRifa` compacta | 3 | CM `TarjetaCompacta` |
| `FilaDato` | se retira | `Resumen` | 42 | CM = · RW = · P = |
| `Rotulo` | se retira | `Texto` | 4 | CM = |
| `LineaTiempo` | se retira | `Pasos` (faltan nota y error) | 9 | CW = |
| `PasosAvance` | se retira | `BarraPasos` | 1 | CM = |
| `Rayado` | se retira | `Numero` | 3 | — |
| `Muestra` | se retira | `LeyendaNumeros` | 2 | — |
| `CajaIcono` | se retira | `CajaIcono` | 15 | CM = |
| `Marcador` | se retira | `FotoPremio` (falta el marcador sin foto) | 5 | CM = · CW `MarcadorFoto` |
| `Toast` | se retira | `Notificacion` | 11 | CM `AvisoEmergente` · CW `AvisoFlotante` |
| `Hueso` | se retira | `Esqueleto` | 28 | — |
| `Esqueleto` | se retira | `Esqueleto` | 53 | CM = · CW = |
| `HuesosFilas` | se retira | `Esqueleto` | 10 | RW `LineasEsqueleto` · P `FilasEsqueleto` |
| `BloqueGris` | se retira | `Aviso` | 11 | CM `CajaGris` |

**`src/flujos/f6/DiaSorteo.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `DiaSorteoAleatorio` | se queda | Orden de la pantalla | 1 | RW `DiaDelSorteo` |
| `Preparacion` | se queda | Orden de un estado | 1 | RW = |
| `EnVivo` | se queda | Orden de un estado | 1 | RW = |
| `ConGanador` | se queda | Orden de un estado | 1 | RW = |
| `SinVender` | se queda | Orden de un estado | 1 | RW = |
| `IconoEnVivo` | se retira | Nadie lo usa: se borra | 0 | RW = |

**`src/flujos/f6/firma.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `TrazoFirma` | **sube** | `Firma` | 1 | CW `Firma` · RW `Firma` |
| `HojaFirma` | **sube** | `Firma` | 1 | CW `Firma` · RW `Firma` |

**`src/flujos/f6/ganador.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `Cifras` | **sube** | `ResultadoSorteo` | 2 | — |
| `PremioMayor` | **sube** | `ResultadoSorteo`: número con las cifras que cuentan | 1 | CM `NumeroGanador` · CW `PremioMayorResaltado` |
| `TarjetaGanador` | **sube** | `ResultadoSorteo` | 1 | RW = · CM `BloqueResultado` |

**`src/flujos/f6/iconos-sorteo.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `IconoSorteo` | **sube** | `Icono` (6 dibujos que faltan) | 5 | CW `IconoS` |

**`src/flujos/f6/mapa.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `Leyenda` | se retira | `LeyendaNumeros` (falta el conteo) | 1 | CM = · CW = · RW = |
| `BarraApilada` | se retira | `Progreso` | 2 | — |
| `FilaBloque` | **sube** | `MosaicoNumeros`: bloques de números | 2 | RW = · CM `ListaBloques` · CW `TiraRangos` |
| `Celda` | se retira | `Numero` (faltan «No vendido» y el modo consulta) | 1 | CM = |
| `MapaNumeros` | se retira | `MapaNumeros` (faltan niveles y migas) | 1 | CM `Cuadricula` · CW `Cuadricula` |

**`src/flujos/f6/piezas.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `Datos` | **sube** | `PiezaCompartir` | 2 | CM = · P = |
| `Sello` | **sube** | `PiezaCompartir` | 2 | CW = · RW = |
| `Compra` | **sube** | `PiezaCompartir` | 2 | — |
| `Linea` | **sube** | `PiezaCompartir` | 2 | RW = · P = |
| `PiezaHistoria` | **sube** | `PiezaCompartir` | 1 | RW `Pieza` |
| `PiezaPublicacion` | **sube** | `PiezaCompartir` | 1 | RW `Pieza` |
| `PiezaMensaje` | **sube** | `PiezaCompartir` | 1 | RW `Pieza` |
| `Miniatura` | **sube** | `PiezaCompartir` | 5 | RW `Miniaturas` |

**`src/flujos/f6/transparencia.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `Datos` | se retira | `Resumen` | 5 | CM = · P = |
| `SeccionTR` | **sube** | `Seccion` | 10 | CM `Seccion` |
| `BotonSorteo` | se retira | `Boton` | 1 | CM `BotonComoFunciona` |
| `Huella` | **sube** | `DatoTecnico`: huella o enlace que se copia | 1 | CW `HuellaBoleto` |
| `NumeroGrande` | se retira | `CifraMonumental` | 2 | CW `NumeroDestacado` |
| `EtiquetaClara` | se retira | `Etiqueta` | 1 | — |
| `PasosIcono` | se retira | `Pasos` | 1 | — |

**`src/flujos/f7/asistente.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `TarjetaCalculo` | **sube** | `Recibo` | 1 | RW `FilasCalculo` |
| `TarjetaSugerencia` | **sube** | `TarjetaIA` | 1 | CW `TarjetaIa` |
| `DatosDetectados` | se queda | Orden de `Resumen` y `Etiqueta` | 1 | RW `TarjetaDatosFactura` |
| `ListaPendientes` | **sube** | `ListaChequeo` | 1 | RW `ListaFalta` |
| `BloqueGuion` | se queda | Textos dentro de `TarjetaIA` | 1 | RW = |
| `BloqueSubtitulos` | se queda | Textos dentro de `TarjetaIA` | 1 | RW = |
| `Adjunto` | se retira | `CargaArchivo` | 1 | CM `FilaAdjunto` |
| `Escribiendo` | **sube** | `Escribiendo` | 1 | CM `Pensando` |

**`src/flujos/f7/bandeja.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `FilaDeslizable` | **sube** | `FilaDeslizable` | 2 | CM `Desplazable` |
| `BotonDeslizar` | **sube** | `FilaDeslizable` | 2 | — |
| `FilaConversacion` | **sube** | `FilaConversacion` | 2 | CM = · RW = |
| `VistaPrevia` | **sube** | `FilaConversacion` | 1 | P = |
| `FilaAsistente` | **sube** | `FilaConversacion` | 1 | CM = |
| `BandaPreguntas` | se retira | `ElementoLista` | 1 | — |

**`src/flujos/f7/camara.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `VistaCamara` | se retira | `MarcoCamara` (falta el modo video) | 3 | RW `Camara` |
| `VistaVideo` | se retira | `Video` | 1 | CM `Reproductor` |

**`src/flujos/f7/chat.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `FragmentoOculto` | se retira | `DatoOculto` | 2 | CM `TextoConOcultos` · RW `Fragmento` |
| `AvisoChat` | se retira | `AvisoBloqueo` | 2 | CM `MensajeSistema` |
| `AvisoBloqueo` | se retira | `AvisoBloqueo` | 1 | CW = · RW = · P = · CM `AvisoBloqueoChat` |
| `SeparadorFecha` | se retira | `DiaChat` | 2 | CM = |
| `Contenido` | se retira | `Burbuja` | 1 | CW = · CM `TextoConOcultos` |
| `Burbuja` | se retira | `Burbuja` (falta decir «Inteligencia artificial») | 1 | CM = · CW = · RW = · P = |
| `BurbujaAsistente` | se retira | `Burbuja` (falta a todo el ancho) | 21 | CM = · CW `RespuestaIa` |
| `AvatarAsistente` | se retira | `Avatar` (falta el del asistente) | 2 | CM = · CW = |
| `BurbujasEsqueleto` | se retira | `Esqueleto` | 2 | CW `EsqueletoHilo` · RW `HiloCargando` |
| `TarjetaRifaChat` | se retira | `ContextoChat` | 2 | CM = · CW `TarjetaChatRifa` |
| `ChipSugerido` | **sube** | `Sugerencias` | 2 | CM `ChipSugerencia` |
| `FilaSugerencias` | **sube** | `Sugerencias` | 2 | CM = |
| `LineaSugerido` | **sube** | `Sugerencias` | 3 | — |
| `Compositor` | se retira | `Redactar` (faltan contador, error y adjunto) | 4 | RW = · CM `BarraEscritura` · CW `Redactor` |
| `BarraSinEscritura` | se retira | `Redactar` (falta el estado cerrado) | 3 | CM `BarraReemplazada` · CW `FranjaSinEscribir` |

**`src/flujos/f7/comun.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `EtiquetaIA` | **sube** | `EtiquetaIA` | 5 | CM `AutoriaAsistente` · RW `AutorAsistente` |
| `AvisoBreve` | se retira | `Notificacion` | 10 | RW = · CM `AvisoEmergente` · CW `AvisoFlotante` |
| `Esqueleto` | se retira | `Esqueleto` | 54 | CM = · CW = |
| `LineasEsqueleto` | se retira | `Esqueleto` | 3 | RW = · P `FilasEsqueleto` |
| `Dialogo` | se retira | `Dialogo` | 5 | CM = · CW = · RW = · P = |
| `CampoTexto` | se retira | `Campo` + `AreaTexto` | 8 | CW = · RW = · CM `Campo` |
| `FilaAccion` | se retira | `ElementoLista` | 26 | — |
| `Radio` | se retira | `Opcion` | 7 | CM `OpcionUnica` |
| `HojaAntesDespues` | **sube** | `AntesDespues` | 5 | RW `DialogoAntesDespues` · P `TablaComparacion` |
| `BloqueGris` | se retira | `Aviso` | 11 | CM `CajaGris` |
| `Enlace` | se retira | `Boton` de texto | 45 | — |

**`src/flujos/f7/perfil.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `VistaPreviaPerfil` | se queda | Arma `Perfil` con lo que se está escribiendo | 2 | RW `VistaPerfil` |

**`src/flujos/f7/video.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `ReglasContenido` | se queda | Textos de las reglas | 4 | — |
| `ListaReglas` | se queda | Textos dentro de `ListaChequeo` | 2 | — |
| `HojaReglas` | se queda | Textos dentro de `HojaInferior` | 3 | RW `DialogoReglas` |
| `Miniatura` | se retira | `Video` | 6 | — |
| `Sobreimpresion` | se retira | `Video` (falta la franja en los dos niveles) | 2 | CW `FranjaVideo` · RW `SobreimpresionLegal` |
| `EtiquetaVideo` | se retira | `Etiqueta` | 2 | RW = |
| `FilaMetricas` | **sube** | `Metricas` | 3 | — |
| `TarjetaVideo` | **sube** | `FilaVideo` | 1 | — |
| `TarjetaVideoEsqueleto` | se retira | `Esqueleto` | 3 | — |
| `ListaChequeo` | **sube** | `ListaChequeo` | 2 | RW = · P `Chequeos` |

**`src/locales/bloques.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `Tarjeta` | **sube** | `Superficie`: el fondo neutro que agrupa | 43 | CM = · CW = |
| `Seccion` | **sube** | `Seccion` | 6 | CM = · P = |
| `Separador` | se retira | `Lista` | 19 | CM = |
| `Fila` | se retira | `ElementoLista` | 20 | CM = · RW = |
| `Lista` | se retira | `Lista` | 13 | CW = |
| `Insignia` | **sube** | `Contador`: el número de sin leer | 2 | CM = · CW = |
| `Etiqueta` | se retira | `Etiqueta` | 10 | CM = · P = |
| `ChipOrigen` | **sube** | `OrigenRegla` | 6 | RW = |
| `Aviso` | se retira | `Aviso` | 40 | CM = · CW = · RW = · P = |
| `Progreso` | se retira | `Progreso` | 10 | CM = · CW = · RW = |
| `Resumen` | se retira | `Resumen`. Hoy nadie lo usa: se borra | 0 | CM = · RW = · P = |
| `Avatar` | se retira | `Avatar` | 4 | CM = · RW = |

**`src/locales/controles.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `Boton` | se retira | `Boton` | 273 | CM = |
| `BotonIcono` | se retira | `BotonIcono` | 34 | CM = · CW = |
| `Campo` | se retira | `Campo` + `Entrada` | 33 | CM = · RW = · CW `CampoTexto` |
| `Casilla` | se retira | `Casilla` | 9 | CM = · P = |
| `Interruptor` | se retira | `Interruptor` | 3 | CM = |
| `Chip` | se retira | `Chip` | 4 | CM = · RW = |
| `Segmentado` | se retira | `Segmentado` | 9 | CM = |

**`src/locales/estados.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `Cargando` | se retira | `Cargando` | 8 | CM = · CW = · RW = |
| `ErrorCarga` | se retira | `EstadoError` | 17 | CM = · CW = · RW = · P = |
| `Vacio` | se retira | `EstadoVacio` | 8 | CW = · RW = · CM `EstadoVacio` |
| `PermisoPrevio` | se retira | Nadie lo usa: se borra. Lo reemplaza `Permiso` | 0 | CM = |
| `PermisoNegado` | se retira | Nadie lo usa: se borra. Lo reemplaza `Permiso` | 0 | CM = |

**`src/locales/Icono.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `Icono` | se retira | `Icono` | 181 | CM = · CW = · RW = · P = |

**`src/locales/Logo.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `Logo` | se retira | `Logo` | 6 | CM = |

**`src/locales/marco.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `Cabecera` | se retira | `Cabecera` | 2 | CM = · P = |
| `Pantalla` | **sube** | `Pantalla`: áreas seguras, teclado y rollo | 85 | CM = · RW = · CW `Pagina` |
| `BarraAccion` | se retira | `DockAccion` (faltan enlace y aviso encima) | 4 | CM `PieFijo` |
| `Hoja` | se retira | `HojaInferior` | 66 | CM = · RW = · CW `Modal` |
| `BandaEnsayo` | se retira | `BandaEnsayo` | 5 | CM = · CW = · P = |
| `BarraPasos` | se retira | `BarraPasos` | 1 | CM = · CW = |

**`src/locales/Texto.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `Texto` | se retira | `Texto` | 1114 | CM = · CW `Mono` |
| `Cifra` | se retira | `Texto` (cifras tabulares) | 46 | CM = · RW = · CW `Mono` |
| `Fuerte` | se retira | `Texto` | 4 | — |

**`src/navegacion/AvisoSesion.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `AvisoSesion` | **sube** | `AvisoSesion` | 1 | CW `AvisoSesionPerdida` · RW `AvisoSesionReemplazada` |

**`src/navegacion/HojaCrear.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `HojaCrear` | se queda | Opciones y textos dentro de `HojaInferior` | 1 | RW `MenuOpciones` |

**`src/permisos.tsx`**

| Pieza | Destino | A qué pasa, o por qué se queda | Usos | Gemelos |
| --- | --- | --- | --- | --- |
| `DialogoSistema` | se queda | Solo existe en el recorrido de ensayo en web | 1 | RW `DialogoNavegador` |

## 11. Lo que necesito del sistema

**Bloquea la fase B (sin esto no arranco):**
1. `DockAccion` con una **variante sólida con cifra al lado del botón**, alto medido y modo teclado. En R8 el botón dice «Siguiente» y la cifra es lo que se paga después, así que no puede ir dentro del botón. Pestañas con «Crear» como acción.
2. Bloque protagonista en Pino, Menta y Trébol, con `CifraMonumental` a 40/44. Ya se ajusta sola, pero desde 56 un monto de millones se encogería distinto en cada pantalla.
3. **Recibo por grupos**: subtotal, fórmula, origen y renglones que se abren. Lo usan R8, R12 y R17.
4. Sello y detalle de garantías en los dos niveles.
5. Hoja única, esqueleto, `Permiso` único, `Notificacion` anclada y **`Buscador`** con nombre propio.

**Bloquea una pantalla:**
6. Marco de cámara con modos documento, rostro, código de chasis y video, y revisión con «Usar» y «Repetir» (R3, R10, R16, R20).
7. Número con los 7 estados y modo consulta, mosaico de bloques y migas (R14).
8. Medidor con marca del mínimo y cifra grande editable (R8).
9. Barra de pasos con total variable y estado de guardado (R7 a R12); calendario con el motivo de cada fecha apagada (R9); fotos reordenables (R7).
10. Línea de tiempo con nota y error (R4, R13, R15, R17); casilla con error y enlaces aparte (R2, R3.3, R12); burbuja con «Inteligencia artificial» visible y leída (R23, R27, R28).

`expo-haptics`, `expo-glass-effect` y `expo-blur` ya vienen con el sistema, pero no están en esta app. Son módulos nativos: hay que volver a compilar el cliente de desarrollo antes de la fase B.

## 12. Lo que necesito de los datos

- **Nivel y garantías por rifa y por borrador**, con evidencia, y qué nivel tiene una rifa creada hoy. Origen de cada regla: si es de la ley o de Clover.
- Si la comisión va por adelantado, se descuenta al final o no se cobra. Lo que de verdad se cobró y la consulta del estado de un pago.
- Mapa: `desde`, `hasta` y `tamano_bloque` en el adaptador, el estado completo de cada número y cuándo vence la reserva.
- Motivo de rechazo con código, propuesta y confirmación de la entrega, desembolso devuelto y huella por boleto.

## 13. Errores de función encontrados

No los arreglé: esta fase no toca código. Los marcados con ✔ los comprobé yo en el código después de la auditoría; los demás los leyó el auditor de ese flujo. Ninguno se ha reproducido en un teléfono.

| Gravedad | Dónde | Qué pasa |
| --- | --- | --- |
| Alta ✔ | R12 `resumen.tsx:206-229` | Cualquier error, también la red caída, dice «No se hizo ningún cobro». La app no lo sabe: puede llevar a pagar dos veces |
| Alta ✔ | R12 `resumen.tsx:191-192` | Deja pagar con evidencias incompletas o sin cumplir la regla del premio: solo mira casillas, cupo y fecha |
| Alta ✔ | R16 `entrega.tsx:235-245` | El acta se registra con fecha y archivos fijos, y si falla no avisa |
| Alta ✔ | R16 `entrega.tsx:273-281` | Después de «confirmada» no hay cómo empezar el acta: la entrega no se puede terminar |
| Alta ✔ | R20 `camara.tsx:41-55` | Al parar, el video queda sin archivo y el que llega después se ignora |
| Alta ✔ | R4 `estado.tsx:62-63` | El motivo de rechazo se adivina: si el texto no dice «borrosa», pide repetir el reverso |
| Alta ✔ | R14 y TR2 `repositorio.tsx:45-90` | Una recarga fallida borra la pantalla que ya se estaba viendo |
| Alta ✔ | R14 con 100.000 boletos | Tocando bloques sale un error: la app pide un tamaño que el adaptador rechaza |
| Media ✔ | R2.1 `codigo.tsx:86,105` | Si falla la red, queda en «Verificando…» sin salida |
| Media ✔ | Hoja de crear `HojaCrear.tsx:65` | «Empezar otra rifa» borra el borrador sin confirmar |
| Media ✔ | R6 `inicio.tsx:286` | «Corregir» abre el ejemplo y no el caso real |
| Media ✔ | R14 `logica.ts:247` | La hora en que se libera un número es inventada |
| Media ✔ | R13, R20, R24, R28 | «Res. 0000 de 2026» escrito a mano |
| Media | R8, R9, R18, R25, R27, R28 | Ver «Qué falla» y «Bugs» de cada flujo |

## 14. Decisiones que no son de esta app

**Del usuario, sobre el nivel «Verificada por Clover»:**
1. ¿Se cobra comisión? ¿Por adelantado, al desembolsar o no se cobra? El plan trae los tres casos con sus cifras.
2. ¿Siguen el premio mínimo, las 2 rifas al mes, los 30 días, el cierre un día hábil antes, los plazos de entrega y la declaración jurada? Vienen de la norma. Si siguen, pasan a ser reglas de Clover y se dicen así.
3. ¿Quién aprueba una nueva fecha si cae un boleto sin vender? ¿Se devuelve la comisión si Clover no aprueba la rifa?
4. ¿Puede una rifa publicada pasar de un nivel al otro? ¿Qué pasa con los videos ya publicados?
5. ¿Hay sorteo con número aleatorio en este nivel? Sin él no hay rifas de 100.000 boletos.

**Para un abogado, antes de publicar este nivel:** vende boletos con plata real sin autorización, y en Colombia las rifas son un juego de suerte y azar que la ley regula (Ley 643 de 2001, citada en `docs/coljuegos`). Quitar la palabra «legal» evita una afirmación falsa, pero no responde si esa rifa se puede vender. El diseño no depende de la respuesta; la publicación sí.

**Cambios de comportamiento que piden visto bueno:** R2 en tres pantallas cortas; R3.1 deja de ofrecer «Usar esta foto» cuando la cédula no coincide; R4 no abre sola la hoja de notificaciones; R5 espera el toque en vez de saltar; avisar al rifador que escribe «autorizada» en una rifa que no lo está (función nueva).

## 15. Orden propuesto para la fase B

1. Tema en la raíz y retiro de las copias que el sistema ya cubre. Marco: tema, barra superior, dock, pestañas, hoja, permisos, vacíos, errores y cargas.
2. Garantías en dos niveles y recibo.
3. Inicio, R14 y R17: lo que el rifador abre todos los días.
4. R7 a R13 con TR1. 5. Alta con la cámara única. 6. R15, R16, TR2 y TR3. 7. Perfil, videos, mensajes y asistente.

Cada tanda cierra con tsc, lint, pruebas, capturas de después y la sección 8 de la dirección. En lo tocado no queda ningún color, radio ni fuente escrito a mano, y si falta una pieza se le pide al sistema: no se hace una local «mientras tanto». Al final se informa cuántos componentes propios quedan contra los 263 de hoy. Los errores de la sección 13 se arreglan al tocar su pantalla, si la directora lo aprueba.
