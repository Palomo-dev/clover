# Coljuegos · plan de las tres piezas de transparencia

Boletos sellados en una cadena de bloques, sorteo con generador de números aleatorios (GNA) y transmisión en vivo del sorteo.
Es un plan para aprobar, no código: nada de esto está construido. El diseño de las pantallas está en el lienzo
«Clover · Transparencia del sorteo» (enlace en `diseno/sorteo/ENTREGA.md`).

Fuentes:
- la norma de Coljuegos (`requerimientos-tecnicos-rifas-2025-04.txt`), leídas completas las secciones 2.2, 6, 7, 8, 15.2.8 a
  15.2.12 y 17, además de las partes que las tocan: §1 p. 12–13, §2 p. 20–22, §3.3.2–3.3.4 p. 29–37 y el glosario;
- los análisis previos: `REQUISITOS.md` (RQ-###), `DUDAS.md` (D-##) y `PLAN.md` (A-## y B-##);
- la documentación oficial de las herramientas, consultada el 01/12/2026. El detalle, con la URL de cada dato, está en las
  notas compartidas de esta sesión (`investigacion-transparencia.md`). Aquí se citan las fuentes principales.

No es asesoría legal. Lo marcado ⚖ va al abogado.

## Resumen en cinco líneas

1. **Las tres piezas obligan al operador tecnológico, no al gestor.** En la vía de alianza las pone el operador y Clover las
   muestra. En la vía propia las construye y certifica Clover.
2. **Sello de boletos: barato y útil ya.** OpenTimestamps es gratuito, pero el número de bloque llega horas después. Recomiendo
   dos anclas por lote: una red pública con bloque en segundos, para el QR, y Bitcoin con OpenTimestamps, el ejemplo de la norma.
3. **Número aleatorio: el más caro y el más incierto.** La norma exige Chainlink VRF en «una blockchain pública que soporte más
   de 80 mil transacciones por segundo». Hoy ninguna red donde funciona Chainlink VRF declara esa capacidad. Hay que preguntarle
   a Coljuegos antes de invertir.
4. **El número aleatorio debe acompañar a la lotería, no reemplazarla.** La lotería sigue para 100, 1.000 y 10.000 boletos. El
   GNA abre las rifas de más de 10.000 sin depender de la serie, que hoy es un supuesto «por validar».
5. **La transmisión en vivo solo es obligatoria para sorteos con GNA** (§2.2 p. 22). Se contrata cuando exista el GNA, no antes.

---

## 1. Boletos sellados («un sello público que prueba que tu boleto no se alteró»)

### 1.1 Qué exige la norma

| Qué | Dónde | Carácter | A quién |
| --- | --- | --- | --- |
| Usar «la tecnología Blockchain para el blindaje de la integridad» de los boletos, en todos los canales | §7 p. 45 (RQ-167) | **Obligatorio** | Operador tecnológico |
| OpenTimestamps sobre Bitcoin, «podemos mencionar» | §7 p. 45 | **Ejemplo**, no obligación | — |
| El sistema envía el boleto por HTTPS a un web service | §7.1.2–7.1.3 p. 47 (RQ-168) | Obligatorio | Operador |
| El blindaje lo hace «un Web Service en la Nube», que calcula el SHA-256 del boleto y envía ese hash a la cadena | §7.1.4 p. 48 (RQ-169) | Obligatorio: nube y SHA-256 | Operador |
| La confirmación no debe demorar el flujo; mientras tanto el boleto sigue funcional y verificable | §7.1.5 p. 48 (RQ-170) | Obligatorio | Operador |
| El boleto blindado vuelve con un QR que muestra los datos de §6.1 más hash, número del bloque, URL del dato, fecha y hora, y confirmación | §7.1.6 p. 48 (RQ-171) | Obligatorio | Operador y canal |
| Módulo de gestión en línea para «operadores o usuarios autorizados»: consultar, verificar y gestionar los boletos blindados | §7.1.7 p. 48–49 (RQ-172) | Obligatorio | Operador |
| Verificación por cualquier persona de tres formas: código alfanumérico, QR o PDF arrastrado. Debe mostrar §6.1 y los datos de la cadena, y validar comprador y vendedor | §7.2 p. 49–50 (RQ-173) | Obligatorio | Operador y canal |
| El comprobante lleva un «código hash de seguridad de la venta» | §6.1 p. 43 | Obligatorio | Operador |
| Cada boleto tiene un código hash rastreable en todo su ciclo de vida | §8.2 p. 55 (RQ-174) | Obligatorio | Operador |
| Tabla de boletos con `código_hash`, `hash_boleto` e `id_blockchain_boleto` | §15.2.9 p. 79 (RQ-259) | Obligatorio | Operador |
| Tabla «boletos en blockchain»: `id_blockchain`, `fecha_firma_blockchain`, `registro_anchor`, `id_anchor`, `estado_anchor`, `ruta_pdf`, `hash_pdf`, `altura_block`, `ruta_ots`, `hash_ots`, `firma` | §15.2.11 p. 80 (RQ-261) | Obligatorio: «todos los campos son de obligatorio diligenciamiento» (§15.2 p. 73). `ruta_pdf` y `ruta_ots` dicen «si aplica» | Operador |
| La certificación del laboratorio cubre todo el SCJ, y cada cambio pasa por el certificador antes de producción | §17 p. 91–92 (RQ-281–284) | Obligatorio | Operador |

Lo que la norma **no** dice: qué cadena usar (fuera del ejemplo), en cuánto tiempo debe aparecer el número de bloque, ni qué
pasa si la cadena no responde. Las columnas `ruta_ots` y `hash_ots` suponen OpenTimestamps, aunque el texto lo da como ejemplo
(D-08).

### 1.2 Cómo funcionaría en Clover

```
 compra pagada
      │
      ▼
 [1] huella del boleto ─── SHA-256 de los datos del boleto (A-09)        → se guarda ya: el boleto es válido
      │                    rifa, número, titular en clave, fecha, valor,
      │                    sorteo, autorización, pago, municipio
      ▼
 [2] lote de 5 minutos ─── árbol de Merkle con las huellas del lote       → se guarda la raíz y el camino de cada boleto
      │
      ├──► [3a] ancla rápida: la raíz va en una transacción de una red pública con bloque en segundos
      │          → id_anchor (hash de la transacción), altura_block, URL del explorador, fecha y hora
      │
      └──► [3b] Bitcoin con OpenTimestamps: la raíz va a 3 o 4 calendarios públicos
                 → prueba «pendiente» al instante; «completa» horas después (se completa cada 30 min)
                 → ruta_ots, hash_ots, altura del bloque de Bitcoin
      │
      ▼
 [4] el QR del boleto abre el verificador público: datos de §6.1 + huella + bloque + enlace + estado
```

- **Qué se guarda:** la huella de cada boleto y los datos exactos con que se calculó (para recalcularla), la raíz de cada lote,
  el camino de Merkle de cada boleto, la transacción de cada ancla, los archivos `.ots`, y el PDF del boleto con su hash.
- **Qué se publica:** solo raíces de lotes. En la cadena nunca hay nombres, documentos ni números de boleto, solo huellas.
  Esto ayuda con la protección de datos (§10), pero lo debe confirmar el abogado ⚖.
- **Qué ve cada persona:**
  - el **comprador**, en su boleto: «Sellado» con el bloque, o «Sellando: tu boleto ya es válido» (mesas TC1a–d);
  - **cualquier persona**, en el verificador: con código, QR o PDF, si las dos huellas coinciden, más los datos y el sello
    (TC2a–d);
  - el **rifador**: cuántos boletos de su rifa están sellados (TR3);
  - el **equipo**: la cola de lotes, con sus fallas y reintentos (TA3);
  - la **autoridad**: el módulo de gestión, con la tabla de §15.2.11 y una comprobación en el momento (TA4b).
- **Si algo falla:**
  - la cadena o un calendario no responde: el lote se reintenta solo, con espera creciente (10, 20, 30 y 60 minutos);
  - el boleto sigue válido, porque la norma lo exige (§7.1.5);
  - si pasan 24 horas sin sello, se avisa al rifador y a la autoridad (§2 p. 22: detectar fallas y reportarlas por correo);
  - si el PDF que alguien sube no coincide con la huella sellada, el verificador lo dice y muestra qué cambió (TC2c).

### 1.3 Opciones y recomendación

| Opción | Cómo cumple | A favor | En contra |
| --- | --- | --- | --- |
| **A. Solo OpenTimestamps (Bitcoin)** | El ejemplo literal de la norma | Gratis: los calendarios no cobran ni piden registro ([opentimestamps.org](https://opentimestamps.org/)). Abierto y estándar. Cliente Python mantenido (0.8.0, 27/10/2026) | El bloque llega **horas después**: el README dice «unas cuantas horas», y la semana pasada los calendarios anclaron cada 1,4 a 8,4 horas. El QR al emitir no puede mostrar bloque (D-08). Sin acuerdo de servicio. Verificar con Python pide un nodo de Bitcoin (podado sirve) |
| **B. Solo una red con bloque en segundos** (Polygon PoS, Base, Arbitrum…) | Bloque, URL y confirmación al momento | QR completo en segundos (Polygon PoS: finalidad de 2 a 5 s, [docs.polygon.technology](https://docs.polygon.technology/pos/concepts/finality/finality)) | Cuesta gas en cada lote. Hay que custodiar una billetera con fondos. Se aparta del ejemplo de la norma |
| **C. Las dos: B para el QR y A como respaldo** (recomendada) | B cumple §7.1.6 al instante; A cumple el ejemplo y deja `ruta_ots` y `hash_ots` | Lo mejor de los dos. Si una falla, la otra sostiene la prueba | Dos integraciones. La billetera de B necesita custodia de llaves |
| D. Un servicio comercial de sellado | Woleet, Truestamp u OriginStamp siguen activos; Chainpoint/Tierion parece inactivo desde 2022 | Menos trabajo propio | Dependencia y costo por contrato. Habría que ver si el laboratorio lo acepta como «web service en la nube» del operador |

**Recomiendo C**, en este orden: primero A (gratis, sirve en ensayo y en piloto) y luego B, cuando haya decisión de red y
custodia. Si Coljuegos acepta que el QR muestre el sello cuando se confirme (pregunta de D-08), A sola alcanza al inicio.

- **Costos a cotizar:**
  - gas de un lote cada 5 minutos en la red de B (depende del precio del gas y del token; no hay tarifa fija);
  - custodia de llaves (servicio de custodia o módulo de seguridad);
  - nodo de Bitcoin podado para verificar, o un explorador confiable;
  - almacenamiento de los `.ots` y los PDF;
  - la parte del sello dentro de la certificación del laboratorio.
- **Dependencias:** la huella del boleto (A-09) y sus estados (A-10). Si se sella el PDF, hace falta un PDF del boleto estable
  (`hash_pdf`).
- **Riesgos:**
  - calendarios gratuitos sin acuerdo de servicio (mitigación: usar 3 o 4 y, si hace falta, uno propio);
  - llaves de la billetera de B;
  - que Coljuegos pida otra red;
  - volumen: un lote cada 5 minutos alcanza para miles de boletos; no hay límites oficiales de OpenTimestamps publicados.

### 1.4 Cómo encaja en lo que ya existe

- **Capa de operador:** una interfaz nueva, `Sellador`, con los mismos tres modos:
  - *simulado* (ensayo): calcula la huella real y simula el ancla con bloque y URL marcados «ENSAYO»;
  - *aliado*: el SGR del operador sella y Clover guarda y muestra lo que devuelve, según `PLAN.md` A-23 («el boleto de Clover
    guarda lo que devuelve el SGR: hash y sello»);
  - *propio*: el web service de Clover hace A y B.
- **Huella:** A-09 ya prevé `hash_boleto`, `contenido_hash` y las columnas `sello_*`. Hay que sumarles las de §15.2.11.
- **Verificador:** `GET /verificador/{codigo}` ya existe (C15) y se amplía con el sello y la comparación de huellas.
- **Lotería:** el sello no depende del tipo de sorteo; vale igual para lotería y para GNA.

---

## 2. Sorteo con generador de números aleatorios («un número que nadie puede elegir»)

### 2.1 Qué exige la norma

| Qué | Dónde | Carácter | A quién |
| --- | --- | --- | --- |
| Dos tipos de sorteo: «Generador de números aleatorios (GNA) o por resultados del premio mayor de alguna lotería tradicional» | §6.1 p. 43; §3.3.3.1 p. 35; §15.2.8 p. 78 (`tipo_de_sorteo`: «GNA o Lotería») | Describe las dos | — |
| Entre las funciones del SCJ: «Realizar sorteos por medio de un GNA con Smart Contract» y publicar el resultado en línea y en tiempo real | §2 p. 21 (RQ-055) | Obligatorio, pero no dice si aplica a un operador que solo usa lotería (D-05) | Operador |
| El GNA genera números estadísticamente independientes e impredecibles, «validados estadísticamente» con pruebas reconocidas, «e.g., Chi-cuadrado, Kolmogorov-Smirnov, Entropía» | §8 p. 51 (RQ-176) | Obligatoria la validación; las pruebas son **ejemplo** | Operador |
| Integrado con el software central y disponible de forma continua | §8 p. 51 (RQ-177) | Obligatorio | Operador |
| «será implementado mediante contrato inteligente usando Chainlink VRF» | §8.1 p. 51; §8.2 p. 54 (RQ-178) | **Obligatorio y nombra el producto**: no es ejemplo | Operador |
| Auditoría de seguridad del contrato por firmas reconocidas en blockchain; sin ella el contrato «será considerado inválido». Con vulnerabilidades críticas o altas no se despliega | §8.1 p. 51–52 (RQ-179) | Obligatorio | Operador, que la paga (RQ-180) |
| El operador entrega toda la documentación del contrato y consigue los GNA | §8.1 p. 52 (RQ-180, RQ-181) | Obligatorio | Operador |
| Usar oráculos | §8.1 p. 52 (RQ-182) | Obligatorio | Operador |
| Desplegar en «una blockchain pública que soporte más de 80 mil transacciones por segundo» y guardar dirección y ABI | §8.2 p. 54 (RQ-183) | Obligatorio | Operador |
| Interfaz pública para verificar el resultado: hash de la transacción, fecha y hora, enlace al explorador y número generado | §8.2 p. 54–55 (RQ-184) | Obligatorio | Operador |
| Un enlace único a una página pública por rifa, «dentro del dominio principal que registre el Operador Tecnológico», con botón de registro o ingreso; el gestor lo usa en sus transmisiones | §3.3.3.1 p. 35 (RQ-129) | Obligatorio | Operador; el gestor lo usa |
| «el SGR deberá generar de manera automática el número ganador en la fecha y hora autorizada» | §3.3.3.1 p. 35 (RQ-130) | Obligatorio | Operador |
| Con GNA, la plataforma registra sola el número ganador y el enlace (con lotería lo hace el gestor a mano) | §3.3.3.1 p. 35–36 | Obligatorio | Operador |
| Si el número corresponde a una boleta no vendida, el sorteo se marca «próximo a reprogramar» y el gestor pide la reprogramación | §3.3.3.1 p. 36; §3.3.1.6 p. 29 | Obligatorio | Operador y gestor |
| Con GNA, el SGR valida solo si el ganador está entre las «VENDIDAS» | §3.3.4 p. 36 | Obligatorio | Operador |
| La rifa guarda `hash_transaccion_blockchain_sorteo` y el ganador guarda `id_transaccion_blockchain` | §15.2.8 p. 79; §15.2.12 p. 80 | Obligatorio | Operador |
| El número al azar que pide el comprador en la compra sale «a través de un GNA» | §3.3.2.1 p. 31; §8 p. 51 | Obligatorio; si debe pasar por Chainlink está en duda (D-05) | Operador |
| Laboratorio, certificación anual y revalidación de cada cambio | §17 p. 91–92 | Obligatorio | Operador |

**La contradicción que hay que llevar a Coljuegos (D-07).** Según la documentación oficial de Chainlink
([docs.chain.link/vrf/v2-5/supported-networks](https://docs.chain.link/vrf/v2-5/supported-networks)), VRF v2.5 funciona en
Arbitrum, Avalanche, Base, BNB Chain, Ethereum, OP, Polygon PoS, Ronin y Soneium. VRF v1 se apagó el 18/11/2026 y v2 el
30/11/2026. Ninguna de esas redes declara hoy más de 80.000 transacciones por segundo:
- Polygon PoS anuncia 5.000 por segundo y tiene los 100.000 como meta de su hoja de ruta;
- BNB Chain apunta a 20.000 en 2026;
- las redes que sí declaran más de 80.000 (Sui en prueba controlada, MegaETH) no tienen Chainlink VRF.

Con la letra de la norma, las dos condiciones no se pueden cumplir a la vez. No suavizo el requisito: es una pregunta para
Coljuegos (ver §6).

### 2.2 Cómo funcionaría en Clover

```
 un día hábil antes                      el día del sorteo, a la hora autorizada
 ─────────────────                       ──────────────────────────────────────────────
 [1] cierre de ventas                    [3] dos personas ARMAN el sorteo antes de 19:55
     reporte de boletería                    (revisan: lista sellada, contrato auditado, saldo,
     LISTA DE VENDIDOS SELLADA                transmisión, reloj). Nadie pide el número a mano.
     (huella de la lista → sello, pieza 1)         │
                                                    ▼
                                         [4] 20:00:00 el SGR llama al contrato → solicitud a Chainlink VRF
                                                    │  (confirmaciones de red)
                                                    ▼
                                         [5] llega el número + prueba; el contrato verifica la prueba
                                                    │
                                                    ▼
                                         [6] ganador = últimas 5 cifras (100.000 boletos) o 4, 3, 2
                                             ¿vendido? sí → ganador, publicado solo y en tiempo real
                                                       no → «próximo a reprogramar» → solicitud del gestor
                                                    │
                                                    ▼
                                         [7] acta firmada por las dos personas; todo queda en
                                             §15.2.8, §15.2.12, la bitácora y la página pública
```

- **El cálculo:** «las últimas cifras del número al azar», igual que con la lotería. Es lo más fácil de explicar y cualquiera lo
  puede repetir. Técnicamente es el número módulo 10ⁿ, sobre un número de 256 bits, así que el sesgo es despreciable. Se sortea
  **entre todos los números emitidos**, como manda la norma (p. 36: si cae en uno no vendido, se reprograma). Sortear solo
  entre los vendidos evitaría reprogramar, pero se aparta del texto: va como pregunta y está dibujado como variante en TC3a.
- **Qué se guarda:**
  - la huella de la lista de vendidos;
  - la dirección del contrato y su ABI;
  - las transacciones de solicitud y de respuesta;
  - el número completo, el cálculo y el ganador;
  - el acta con las dos firmas;
  - la grabación de la transmisión.
- **Qué se publica:**
  - en la página pública del sorteo y en la app: número, hash de la transacción, fecha y hora, enlace al explorador (RQ-184),
    lista de vendidos sin nombres y su huella, informe de auditoría del contrato y grabación;
  - en la cadena: la solicitud y la respuesta.
- **Qué ve cada persona:**
  - el **comprador**: la explicación en tres pasos y un ejemplo, la prueba y el detalle técnico a un toque (TC3a–c); el antes,
    el durante y el resultado (TC4a–e);
  - el **rifador**: elige el tipo de sorteo con sus implicaciones (TR1) y sigue el día del sorteo; no pide el número ni lo
    puede repetir (TR2);
  - el **equipo**: arma con doble control, espera, firma el acta y conduce el procedimiento de falla (TA1a–e);
  - la **autoridad**: cada sorteo con su prueba, comprobada en el momento contra la cadena (TA4a).
- **Si algo falla:**
  - si la revisión falla antes de las 19:55, el sorteo no se arma, se avisa a la autoridad y se pide reprogramar;
  - si la respuesta no llega en 10 minutos, se abre el procedimiento de falla (TA1e). Se puede seguir esperando, reenviar la
    misma solicitud o suspender y reprogramar, siempre con dos firmas y motivo, todo público. **Nunca** se pide un número
    nuevo para descartar uno que ya llegó;
  - si el saldo de la suscripción no alcanza, Chainlink deja la solicitud pendiente hasta 24 horas y luego vence
    ([docs.chain.link](https://docs.chain.link/vrf/v2-5/overview/subscription)); por eso el saldo está en la revisión previa;
  - si la transmisión se cae, el sorteo sigue (pieza 3).

### 2.3 Opciones y recomendación

| Opción | Cumple la letra | A favor | En contra |
| --- | --- | --- | --- |
| **A. Chainlink VRF v2.5 en una red soportada** (Polygon PoS o Ethereum, por ejemplo) | Chainlink sí; 80.000 TPS no (ver arriba) | Es lo que nombra la norma. Prueba verificada en la cadena. Documentación y seguridad publicadas | Requiere el concepto de Coljuegos sobre la red. Costo por solicitud = gas × (verificación + respuesta) más una prima publicada por red (por ejemplo 24 % en Ethereum y 84 % en Polygon pagando en nativo); no hay monto fijo |
| B. Otro servicio verificable en una red de más de 80.000 TPS (Supra dVRF en Aptos, ORAO en Solana) | 80.000 TPS quizá; Chainlink no | — | Contradice el producto que nombra la norma. Solo con aprobación de Coljuegos (§19 p. 93 permite proponer mejoras) |
| C. drand (League of Entropy) | No es Chainlink | Pública, gratuita, verificable por cualquiera, sin cadena propia | Igual que B |
| D. Generador criptográfico propio certificado por el laboratorio, sin cadena | No | Barato, rápido | No cumple §8.1. Podría servir para el número al azar de la compra, si Coljuegos lo acepta (D-05) |

**Recomiendo A**, con la red que Coljuegos acepte por escrito. Mientras no responda, **no se construye nada en real**: se
diseña, se prueba en ensayo y se pregunta. Si Coljuegos no acepta ninguna red con VRF, la alternativa es proponer B o C por
§19, con el operador.

- **Costos a cotizar:**
  - desarrollo del contrato consumidor (el que se audita es el de Clover, no el de Chainlink);
  - auditoría por una firma reconocida: OpenZeppelin, Trail of Bits, CertiK, Quantstamp y Halborn publican su proceso pero
    ninguna publica precios, todas cotizan según el alcance;
  - saldo de la suscripción en LINK o en la moneda nativa;
  - gas de despliegue;
  - pruebas estadísticas y certificación del laboratorio (§17), que se repiten con cada cambio del contrato;
  - custodia de la llave que despliega y administra el contrato.
- **Dependencias:**
  - `tipo_sorteo` en la rifa (A-11), la boletería y el cierre un día hábil antes (A-01);
  - la lista de vendidos sellada (pieza 1);
  - la transmisión (pieza 3), obligatoria con GNA;
  - la reprogramación como solicitud del gestor (D-22).
- **Riesgos:**
  - **normativo:** la red (D-07) y si el GNA es obligatorio aunque se use lotería (D-05);
  - **técnico:** llaves del contrato, reorganización de la red (Chainlink recomienda subir las confirmaciones según el valor en
    juego, [docs.chain.link/vrf/v2-5/security](https://docs.chain.link/vrf/v2-5/security)) y cambios de versión del servicio
    (v1 y v2 ya se apagaron);
  - **de reputación:** un reenvío mal explicado parece manipulación. Por eso hay doble control y todo queda público.

### 2.4 Cómo conviven la lotería y el GNA, y qué pasa con las rifas de más de 10.000 boletos

- **Conviven; el GNA no reemplaza a la lotería.** La rifa elige su tipo al crearse (TR1) y no lo cambia después de autorizada.
  `tipo_sorteo` ya está previsto en A-11 («hoy siempre `loteria`»).
- **Catálogo de tamaños:** cada tamaño ya trae su regla de sorteo. Se le suman los tipos permitidos:

  | Boletos | Lotería | GNA |
  | --- | --- | --- |
  | 100, 1.000, 10.000 | Sí: últimas 2, 3 o 4 cifras del premio mayor (como hoy) | Sí: últimas 2, 3, 4 o 5 cifras del número al azar |
  | 100.000 | **No recomendado:** hoy usa la última cifra de la serie, «por validar», y la propia referencia de Clover anota que el decreto prohíbe series (D-06) | **Sí:** las últimas 5 cifras, sin serie |

  Con GNA, el tamaño de 100.000 deja de depender de la serie. Mi propuesta es que 100.000 quede **solo con GNA**, y apagado
  mientras el GNA no exista (TR1c). Lo decide el usuario y lo confirma Coljuegos (D-06).
- **Ganador no vendido:** hoy Clover sortea de nuevo solo, con el siguiente sorteo de la misma lotería
  (`regla_ganador_no_vendido`). Con GNA la norma pide marcar «próximo a reprogramar» y que el gestor solicite la nueva fecha
  (TR2e). No se pide otro número automáticamente.
- **Lo que no cambia con lotería:** el gestor registra el número y el enlace del resultado (Campo 1 y Campo 2, p. 35) y Clover
  los confirma con dos fuentes, como hoy. No hay transmisión obligatoria (TC4f).

---

## 3. Transmisión en vivo del sorteo («lo ves mientras pasa»)

### 3.1 Qué exige la norma

| Qué | Dónde | Carácter | A quién |
| --- | --- | --- | --- |
| Transmitir en tiempo real los sorteos **realizados con GNA**, en la fecha y hora del acto de autorización, con libre acceso | §2.2 p. 22 (RQ-067) | Obligatorio **solo con GNA** | §2 es del SCJ (operador); §3.3.3.1 dice que «El Gestor trasmitirá el sorteo vía streaming en las plataformas de su elección» (D-23) |
| Web y compatible con iOS, Android, Windows, Linux, macOS «y otros», con un proveedor que garantice escalabilidad sin saturación ni retrasos | §2.2(a) p. 22–23 (RQ-068) | Obligatorio | Ídem |
| Señal por internet dedicado desde el lugar del sorteo, o desde el software del GNA con contrato inteligente, hasta el centro de distribución | §2.2(b) p. 23 (RQ-069) | Obligatorio | Ídem |
| Conexiones alternas: fibra óptica y «como mínimo 40 Mbps dedicados» | §2.2(c) p. 23 (RQ-070) | Obligatorio | Ídem |
| Un canal de streaming alterno para pruebas | §2.2(d) p. 23 (RQ-071) | Obligatorio | Ídem |
| Redes sociales con varias cuentas, mínimo dos a la vez (Facebook, X, YouTube, Twitch, Vimeo, Instagram, Kick «entre otros») | §2.2(e) p. 23 (RQ-072) | Obligatorio el mínimo de dos; las redes son **ejemplo** | Ídem |
| Portada con imagen de fondo, título y descripción del sorteo | §2.2(f) p. 23 (RQ-073) | Obligatorio | Ídem |
| Estadísticas de conectados en vivo por tipo de dispositivo, usuarios únicos, conectados y ubicación geográfica | §2.2(g) p. 23 (RQ-074) | Obligatorio | Ídem |
| Audio y video sincronizados | §2.2(h) p. 23 (RQ-075) | Obligatorio | Ídem |
| Publicar en línea las combinaciones ganadoras en los monitores o plataformas de la transmisión, con el aviso de que no se reciben más apuestas | §2 p. 21 (RQ-055) | Obligatorio | Operador |
| Botones a las plataformas de transmisión del gestor en el panel del usuario | §3.3.3.1 p. 36 | Obligatorio | Operador |

### 3.2 Cómo funcionaría en Clover

```
 estudio de Clover (o del operador)
   cámara + gráfico del sorteo (lee el estado del GNA en tiempo real)
        │ fibra dedicada ≥ 40 Mbps ──────► proveedor de streaming ──► reproductor propio: página pública + app
        │ conexión alterna (otro ISP) ───►   (señal alterna lista)  ──► YouTube  } mínimo dos redes
        │                                                            ──► Facebook } a la vez
        ▼
 canal alterno de PRUEBA el mismo día (nadie lo ve, queda grabado)
        ▼
 estadísticas del reproductor propio (dispositivo, únicos, ubicación) + total de cada red → reporte para la autoridad
```

- **Variante A (dibujada en TR2a):** Clover, o el operador, conduce y transmite. Es la lectura de §2, que trata la transmisión
  como función del SCJ.
- **Variante B (TR2b):** el rifador transmite en sus redes con la señal de Clover. Es la lectura de §3.3.3.1. En las dos el
  número lo pide el sistema, no la persona que transmite.
- **Qué se guarda:** la grabación con su huella, que se puede sellar como un boleto; el registro de señales y fallas; las
  estadísticas; la prueba del canal alterno.
- **Qué ve cada persona:**
  - el **comprador**: recordatorio y cuenta regresiva, la transmisión con el paso a paso debajo, y el resultado (TC4); la
    página pública en la web (TC5);
  - el **rifador**: lista de preparación, sus redes y la audiencia (TR2);
  - el **equipo**: señales, destinos, audiencia y controles; desde aquí no se puede escribir un número (TA2a–c);
  - la **autoridad**: grabación y reporte (TA4c).
- **Si algo falla:**
  - si la señal principal cae 5 segundos, se pasa sola a la alterna (TA2b) y el comprador ve «Reconectando» (TC4d);
  - **el sorteo no depende del video**: el número sale de la cadena y queda en la prueba;
  - si las dos señales caen, el paso a paso en la app y en la página sigue en tiempo real, el hecho queda en el acta y se avisa
    a la autoridad.

### 3.3 Opciones y recomendación

Lo que dice la documentación de cada proveedor, consultada el 01/12/2026:

| Proveedor | Varias redes a la vez | Señal de respaldo | Estadísticas (dispositivo, únicos, ubicación) | Cobro |
| --- | --- | --- | --- | --- |
| **Mux** (Video + Data) | Sí, hasta 6 destinos ([mux.com/docs](https://www.mux.com/docs/guides/stream-live-to-3rd-party-platforms)) | No documenta ingesta redundante; tiene ventana de reconexión | Las más completas: concurrentes, únicos, sistema operativo, región | Por minuto (codificación, entrega, simulcast por destino) |
| Cloudflare Stream | Sí, hasta 50 destinos | No documentada | País y sesiones únicas; sin dispositivo | Por minutos almacenados y entregados |
| AWS IVS | No documenta retransmisión a redes | Solo en el modo Real-Time | Concurrentes y país; sin dispositivo ni únicos | Por hora |
| Restream | Sí: de 2 a 8 redes según el plan | Solo en el plan Enterprise | Por canal; sin ubicación ni dispositivo | Suscripción mensual |
| YouTube Live | Solo YouTube | Sí, URL de respaldo | Dispositivo y ubicación solo al día siguiente | Sin tarifa |

- Las APIs de las redes casi no dan datos por espectador:
  - Twitch y Kick solo dan el total;
  - Facebook da país y región, sin dispositivo;
  - YouTube da dispositivo y ubicación, pero solo en diferido.

  **Por eso las estadísticas de §2.2(g) tienen que salir del reproductor propio** (página y app). De las redes se suma el total.
- **Recomiendo Mux:** reproductor propio con estadísticas que cubren §2.2(g), simulcast a YouTube y Facebook, y grabación.
  Para la señal alterna, un segundo codificador con otro proveedor de internet y conmutación en el estudio. Restream solo si se
  quieren más de 6 redes.
- **Costos a cotizar:**
  - el proveedor, con su tarifa por minuto y por destino según su página de precios (confirmarla al cotizar);
  - el enlace dedicado de fibra de 40 Mbps o más y la conexión alterna;
  - el estudio: cámara, codificador, gráfico en pantalla;
  - una persona de producción por sorteo;
  - el almacenamiento de las grabaciones.
- **Dependencias:** el GNA (pieza 2); el enlace único de la página pública (RQ-129), que en alianza va en el dominio del
  operador (D-28; dibujado en TC5a).
- **Riesgos:**
  - de quién es la obligación (D-23); si es del rifador, la fibra y los 40 Mbps son una barrera para rifadores pequeños;
  - las redes pueden cortar una transmisión de juegos de azar por sus propias reglas (verificar con cada red);
  - la latencia hace que el número salga en la app unos segundos antes que en el video. Se acepta y se explica.

---

## 4. Qué se construye cuándo y con qué

| | Ya, en ensayo, con adaptadores simulados | Necesita cuentas o contratos | Solo si Clover es operador propio |
| --- | --- | --- | --- |
| **Sello** | Huella SHA-256 real (A-09). Lotes y árbol de Merkle reales. `Sellador` simulado con bloque y URL «ENSAYO». Verificador con código, QR y PDF. Estados «sellando» y «demorado». Cola del panel. Tabla §15.2.11. **OpenTimestamps real también se puede usar en ensayo: es gratis y no pide cuenta** | Red con bloque en segundos: billetera, fondos y custodia. Servicio comercial si se elige D. Nodo de Bitcoin podado | El web service «en la nube» del operador, el módulo de gestión para la autoridad y su certificación |
| **GNA** | `GeneradorSorteo` simulado (número de un generador criptográfico local, con «prueba» falsa marcada ENSAYO). Armado con doble control, acta, falla, reprogramación. Página pública y pantallas. Lista de vendidos sellada (sirve también con lotería) | Contrato en una red de prueba con Chainlink (cuenta y fondos de prueba). Firma auditora. Saldo real en LINK o nativo | Despliegue real, auditoría, pruebas estadísticas, laboratorio, entrega de documentación (RQ-180) |
| **Transmisión** | `Transmision` simulada (video de muestra). Gráfico en pantalla conectado al estado del sorteo. Panel de señales con datos simulados. Reporte | Proveedor de streaming, cuentas de redes, enlace dedicado de fibra | Si la obligación es del SCJ (D-23): estudio, operación y estadísticas certificadas |

En la vía de **alianza**, el operador pone el sello, el GNA y quizá la transmisión. Clover guarda y muestra lo que el SGR
devuelve (A-23), con los modos *aliado* de cada adaptador. Si el operador no tiene GNA, la opción se ve apagada (TR1c).

## 5. Fases (de lo más barato y útil a lo más caro)

1. **Fase 0 · Ensayo, sin costo externo.**
   - Los tres adaptadores en modo simulado; huella del boleto (A-09) y `tipo_sorteo` (A-11).
   - **Lista de vendidos sellada al cierre**, también en las rifas con lotería: es barata y sube la confianza desde ya.
   - Pantallas del lienzo con datos de ensayo.
   - Sirve para mostrárselo al operador y a Coljuegos.
2. **Fase 1 · Sello con OpenTimestamps, real y gratuito**, en ensayo y en el piloto: lotes, `.ots` y el verificador con
   pendiente y confirmado. No necesita contratos. En alianza puede ser un sello propio extra, además del que ponga el operador.
3. **Fase 2 · Ancla rápida** en la red que se decida, para el QR al instante. Necesita billetera, custodia y gas.
4. **Fase 3 · GNA en red de prueba + auditoría**, solo después de la respuesta de Coljuegos (D-05, D-07) y de la decisión de la
   vía.
5. **Fase 4 · Transmisión real + GNA en producción + laboratorio.** Van juntas: sin GNA no hay obligación de transmitir, y sin
   transmisión no se puede sortear con GNA. Es la fase más cara y recurrente.

## 6. Preguntas que quedan

**A Coljuegos**
1. ¿Qué red pública aceptan para el GNA con Chainlink VRF, si ninguna de las redes donde funciona declara hoy más de 80.000
   transacciones por segundo? ¿Vale una capacidad teórica o de hoja de ruta? ¿Aceptan otro servicio de aleatoriedad verificable
   por §19? (D-07)
2. ¿Un operador que solo ofrece sorteos con lotería debe tener GNA? ¿El número al azar de la compra debe pasar por el contrato
   inteligente? (D-05)
3. ¿El QR puede mostrar el sello cuando se confirme, en vez de al emitir? ¿Qué redes aceptan para el sello? ¿Deben llenarse
   `ruta_ots` y `hash_ots` si no se usa OpenTimestamps? (D-08)
4. ¿Los requisitos técnicos de §2.2 (fibra, 40 Mbps, canal alterno, dos redes) son del operador o del gestor? (D-23)
5. ¿El GNA sortea entre todos los números emitidos o solo entre los vendidos? ¿Se permite reenviar una solicitud sin respuesta
   el mismo día, y con qué registro?
6. ¿Rifas de más de 10.000 boletos solo con GNA? (D-06)

**Al operador candidato**
1. ¿Su SGR ya sella boletos y tiene GNA con Chainlink VRF aprobado? ¿En qué red?
2. ¿Quién transmite, desde qué estudio y con qué proveedor?
3. ¿La página pública del sorteo va en su dominio? ¿Clover la puede insertar en su app? (D-28)
4. ¿Cómo entrega a Clover el hash, el bloque y la prueba de cada boleto y cada sorteo, y en cuánto tiempo?

**Al abogado ⚖**
1. ¿Publicar huellas de boletos en una cadena pública es tratamiento de datos personales, aunque no se puedan revertir? (§10)
2. ¿Quién responde si la cadena, el calendario o el oráculo fallan el día del sorteo?
3. ¿El acta del sorteo con firmas electrónicas internas basta, o necesita firma digital certificada (Ley 527)?
4. ¿Las reglas de las redes sociales permiten transmitir sorteos de juegos de azar autorizados, y qué pasa si una red corta la
   transmisión?

## 7. Lo que debe decidir el usuario al aprobar

1. **Sello:** solo OpenTimestamps (gratis, bloque en horas) o dos anclas (también una red con bloque en segundos), y qué red.
2. **GNA:** que acompañe a la lotería (recomendado) o que la reemplace. Y si las rifas de 100.000 boletos quedan solo con GNA.
3. **Quién transmite:** Clover (variante A) o el rifador (variante B), y en qué redes (propuestas: YouTube y Facebook).
4. **Proveedor de transmisión** (propuesto: Mux) y quién paga el costo del sorteo con GNA: el rifador en los pagos previos,
   Clover, o el operador.
5. **Si se hace ya la Fase 0** (incluida la lista de vendidos sellada para las rifas con lotería) y la Fase 1, que no dependen
   de ninguna respuesta.
