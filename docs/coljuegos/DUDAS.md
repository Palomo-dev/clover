# Coljuegos · dudas, contradicciones y vacíos del documento

Cada duda dice qué escribe la norma (con sección y página), por qué le importa a Clover, la pregunta concreta y a quién
llevarla: **operador** (el aliado), **Coljuegos** o **abogado**. Las marcadas ⚖ necesitan concepto jurídico. Las
referencias RQ-### son de `REQUISITOS.md`.

## Prioridad alta (cambian el diseño o la vía)

### D-01 · «Boleta», «boleto» y «tiquete»: ¿lo mismo?
- **Qué dice:** usa «boleta» en los estados y la venta (§3.3.2 p.30, §6.1 p.44, «Boleta nominal» y «Boleta al portador»
  p.37), «boleto» en el blockchain y el modelo (§7 p.45–50, `scj_boletos` p.79) y «tiquete» en los reportes (§15.2.17–19
  p.83–84). La ley (art. 27 Ley 643) dice «boletas».
- **Por qué importa:** Clover decidió decir «boleto» en todas las pantallas (`diseno/encargo/LEEME.md:62`). Si en la norma
  son la misma cosa, basta con un glosario; si el texto legal impreso en el comprobante debe decir «boleta», hay que cambiarlo.
- **Pregunta (Coljuegos o abogado ⚖):** ¿boleta, boleto y tiquete son el mismo objeto? ¿El comprobante electrónico debe usar
  el término «boleta»?

### D-02 · ¿Este documento ya está vigente y para quién? ⚖
- **Qué dice:** el glosario lo define como «Normativa expedida de manera conjunta entre Coljuegos y el Consejo Nacional de
  Juegos de Suerte y Azar» (p.5) y se basa en el Dec. 1486 de 2024 (p.12). La portada dice «Oficina de Tecnología de la
  Información», abril de 2025, sin número de acto.
- **Por qué importa:** si es un borrador o una guía, varias exigencias (SQL Server, Chainlink) podrían cambiar.
- **Pregunta (abogado):** ¿con qué acto se adoptó? ¿Está vigente? ¿Rige igual para rifas autorizadas por alcaldías y
  departamentos, o solo para las de Coljuegos?

### D-03 · SQL Server sin alternativa
- **Qué dice:** «Base de datos en motor SQL Server última versión estable y actualizable» (§1(b) p.15). No hay «o
  equivalente». §19 (p.93) permite proponer mejoras «sin poner en riesgo la seguridad».
- **Por qué importa:** Clover usa PostgreSQL 16 con funciones propias de ese motor (JSONB, índices parciales, disparadores
  de la bitácora, candados de migración). Migrar es caro (ver `PLAN.md` B-03).
- **Pregunta (Coljuegos):** ¿la exigencia es para la base de producción del SGR, para la réplica o para ambas? ¿Aceptan
  PostgreSQL (u otro motor ACID) en producción con la réplica en SQL Server, o una propuesta por §19?

### D-04 · Nube pública: ¿«deberán» o «podrán»?
- **Qué dice:** «El SGR y su respaldo (contingencia) deberán estar en nubes públicas» (§1 p.15), pero «podrán estar en
  nubes públicas» (§12 p.63 y §12.6 p.69).
- **Pregunta (Coljuegos):** ¿se permite un centro de datos privado o propio para el SGR, o la nube pública es obligatoria?

### D-05 · ¿El GNA es obligatorio aunque las rifas se sorteen con lotería?
- **Qué dice:** el SGR debe «Realizar sorteos por medio de un GNA con Smart Contract» (§2 p.21) y el GNA «será implementado
  mediante contrato inteligente usando Chainlink VRF» (§8.1 p.51); pero el escrutinio acepta «resultados oficiales de las
  loterías autorizadas o los resultados del GNA» (glosario 6 p.5) y §3.3.3.1 (p.35) describe los dos tipos de sorteo. Además,
  la elección al azar del número en la compra se hace «a través de un GNA» (§3.3.2.1 p.31), y §8 (p.51) dice que el GNA
  genera la combinación «en el caso de apuestas automáticas».
- **Por qué importa:** si todo operador debe tener GNA con Chainlink, la vía propia suma un proyecto de blockchain aunque
  Clover solo use loterías. Y si el «al azar» de cada compra debe pasar por Chainlink, cada compra tendría un costo en la
  red y una espera.
- **Pregunta (Coljuegos):** ¿un operador que solo ofrece sorteos contra lotería debe tener GNA? ¿El número al azar para el
  comprador debe salir del GNA con contrato inteligente, o basta un generador criptográfico certificado por el laboratorio?

### D-06 · Rifas de más de 10.000 boletas con lotería
- **Qué dice:** con lotería, el gestor registra el «Número ganador» y el enlace al resultado (§3.3.3.1 p.35); no menciona la
  serie. La rifa tiene boletas «con numeración en serie continua» (glosario 7 p.5). No hay tope de tamaño.
- **Por qué importa:** el premio mayor tiene 4 cifras, así que con lotería el número alcanza para 10.000 boletas. Clover tiene
  un tamaño de 100.000 que usa la última cifra de la serie («por validar»), y su propia referencia anota que el decreto prohíbe
  series en las boletas (`catalogo/parametros_base.py:231–271`).
- **Pregunta (Coljuegos y abogado ⚖; operador):** ¿cómo se determina el ganador de una rifa de más de 10.000 boletas que se
  sortea con lotería? ¿Se puede usar la serie del premio mayor? ¿O esos tamaños solo son posibles con GNA?

### D-07 · Chainlink VRF y «más de 80 mil transacciones por segundo»
- **Qué dice:** obliga a Chainlink VRF (§8.1 p.51, §8.2 p.54) y a desplegar en «una blockchain pública que soporte más de 80
  mil transacciones por segundo» (§8.2 p.54). Nombra un producto comercial concreto.
- **Por qué importa:** hay que elegir una red donde funcione Chainlink VRF y que cumpla esa cifra; el documento no dice cómo
  se mide (capacidad teórica o sostenida) ni qué redes acepta.
- **Pregunta (Coljuegos):** ¿qué redes públicas aceptan? ¿Cómo se acredita la capacidad de 80.000 TPS? ¿Se acepta otro
  servicio de aleatoriedad verificable con el mismo nivel de prueba?

### D-08 · Sellado de boletos en blockchain: obligación, tiempos y quién lo hace
- **Qué dice:** «se requiere de usar la tecnología Blockchain para el blindaje» (§7 p.45); OpenTimestamps es un ejemplo
  («podemos mencionar»), pero las columnas de §15.2.11 (`registro_anchor`, `ruta_ots`, `hash_ots`, `altura_block`) suponen
  OpenTimestamps. El boleto debe volver «blindado» con un QR que muestre el número de bloque (§7.1.6 p.48), y a la vez la
  confirmación «no afecta el flujo» (§7.1.5 p.48).
- **Por qué importa:** con OpenTimestamps sobre Bitcoin, el número de bloque se conoce horas después de la emisión; el QR no
  podría traerlo al momento. En alianza, si el sello lo pone el SGR del operador, Clover solo debe mostrarlo.
- **Pregunta (Coljuegos; operador):** ¿el QR puede mostrar el sello cuando se confirme (actualizable) en vez de al emitir?
  ¿Qué redes o servicios de sellado se aceptan? En alianza: ¿quién genera el boleto y su sello, el SGR del operador o el canal?

### D-09 · Hora de cierre de ventas y reporte de boletería
- **Qué dice:** compras «hasta 1 día hábil anterior a la hora definida por el operador para el comienzo del sorteo» y el
  **operador** envía el reporte de vendida y no vendida (§2 p.20–21); pero también «hasta 1 día hábil anterior al sorteo y
  hasta la hora definida por el gestor» y el **gestor** envía por correo **al CNJSA** el reporte de vendida, no vendida
  **y anuladas** (§3.3.2.1 p.33).
- **Por qué importa:** Clover cierra 3 horas antes (`cierre_ventas_horas_antes`). Hay que cambiarlo, pero no está claro cuál
  es la hora exacta: ¿el día hábil anterior a la misma hora del sorteo, o hasta el fin de ese día? ¿Qué pasa si el sorteo es
  el lunes después de un puente? Y el reporte va al CNJSA aunque la autoridad que autorizó sea otra (Coljuegos, una alcaldía).
- **Pregunta (operador y Coljuegos):** ¿quién fija la hora, el operador o el gestor? ¿El corte es a la misma hora del sorteo
  del día hábil anterior? ¿El reporte va al CNJSA, a la autoridad que autorizó o a ambos? ¿Quién lo envía en una alianza?

### D-10 · Reserva de 10 minutos y pagos que tardan
- **Qué dice:** 10 minutos fijos; sin pago, la boleta vuelve a disponible (§3.3.2 p.30).
- **Por qué importa:** un pago por PSE puede tardar más que eso. Hoy, un pago aprobado después de vencer la reserva queda
  «por devolver» (supuesto 4 de `docs/ENTREGA-backend.md` §6).
- **Pregunta (operador):** ¿los 10 minutos se pueden extender mientras la pasarela confirma un pago ya iniciado? Si no, ¿se
  acepta la devolución automática como hoy?

### D-11 · Ingreso sin contraseña y «una sesión transaccional»
- **Qué dice:** la tabla del jugador trae `password` «Contraseña encriptada del usuario» (§15.2.4 p.76); §12.2 (p.66) habla de
  «nombre del usuario y la contraseña»; «Solo debe permitir una sesión transaccional por usuario y en un solo DCR» (§3.3.2.1 p.31).
- **Por qué importa:** Clover entra con un código por correo o celular, sin contraseña, con sesiones de 30 días que conviven.
- **Pregunta (operador y Coljuegos):** ¿el ingreso con código de un solo uso cumple, o el jugador debe tener contraseña? ¿Qué es
  una «sesión transaccional»: cualquier sesión abierta, o solo la que está comprando? ¿Se puede ver el catálogo en otro equipo
  mientras se compra en uno?

### D-12 · Campos del registro que no se entienden igual en todas partes
- **Qué dice:** el formulario pide «Ubicación del municipio (Cód. DANE)» (§3.3.2.1 p.31); la información del jugador en la base
  suma latitud y longitud (§11.2.2(d) p.61); la tabla del jugador pide `cod_departamento`, `cod_ciudad` y
  `dirección_de_residencia` pero no latitud ni longitud (§15.2.4 p.75–76). El lugar de nacimiento y de expedición son
  «código municipio divipola», que no existe para quien nació en el exterior. Admite NIT como tipo de documento del jugador y
  una ruta al certificado de representación legal.
- **Pregunta (operador):** ¿el municipio del formulario es el de residencia? ¿La latitud y longitud del jugador son las del
  registro o las de cada compra? ¿Qué se pone en lugar de nacimiento o expedición para extranjeros? ¿Puede comprar una persona
  jurídica?

### D-13 · Ubicación de la compra: ¿IP o GPS? ¿Y si el comprador no da permiso?
- **Qué dice:** verificar «la ubicación de la compra por parte del jugador (Latitud y Longitud)» (§3.3.2.1 p.31); en el boleto,
  el municipio es «el municipio donde se encuentra localizada la IP del DCR» (§6.1 p.44); restringir la venta fuera de Colombia o
  del territorio autorizado (p.32).
- **Por qué importa:** la IP ubica mal (operadores móviles, VPN), y el GPS pide permiso al usuario. Hay que saber qué es
  obligatorio y qué hacer si falta.
- **Pregunta (operador y Coljuegos):** ¿basta la IP, o se exige GPS? ¿Se puede vender si el comprador niega el permiso de
  ubicación? ¿Cómo se trata a un comprador en Colombia con IP extranjera (VPN, roaming)?

### D-14 · ¿Qué es «verificar la autenticidad de la identidad» y la edad del jugador?
- **Qué dice:** «verificación de autenticidad de la identidad del jugador al momento del registro» (§3.3.2.1 p.32) y
  «verificar la edad del jugador» (p.33). No dice el método.
- **Por qué importa:** Clover solo verifica al rifador y al ganador (proveedor simulado); al comprador le pide una casilla.
  Verificar a cada comprador con documento y biometría cuesta dinero por persona y frena la compra.
- **Pregunta (operador y Coljuegos):** ¿basta validar el documento contra una fuente oficial (Registraduría) o se exige
  biometría? ¿La edad se verifica con la fecha de nacimiento del documento validado?

### D-15 · En alianza, ¿hay que certificar a Clover?
- **Qué dice:** el laboratorio prueba el SCJ «con los DCR para internet» (§17 p.91) y «Cualquier modificación o actualización
  que implique algún cambio en el SCJ certificado» pasa por el certificador antes de producción (§17 p.91).
- **Pregunta (operador):** si Clover vende como canal conectado a su SGR, ¿su certificación debe cubrir a Clover? ¿Cada versión
  nueva de Clover exige validación del laboratorio? ¿Quién paga?

### D-16 · Clover cobra los derechos: ¿choca con «se excluyen las integraciones entre plataformas para pagos»? ⚖
- **Qué dice:** el gestor elige un método de pago «de los dispuestos por la autoridad competente, de los cuales se excluyen las
  integraciones entre plataformas para pagos» y carga el soporte (§3.3.1.4 p.28). El operador es quien «será el responsable de
  liquidar y garantizar el recaudo» de derechos y gastos (glosario 46 p.10).
- **Por qué importa:** hoy el rifador le paga a Clover, por la pasarela de Clover, el 14 % y la comisión antes de la revisión
  (R12).
- **Pregunta (abogado y operador):** ¿Clover puede recaudar los derechos del gestor y luego pagarlos, o el gestor debe pagarle
  directamente a la autoridad? En alianza, ¿quién recauda: Clover, el operador o el gestor?

### D-17 · Videos y redes de Clover como publicidad de la rifa ⚖
- **Qué dice:** el gestor carga el «Texto del proyecto de publicidad con que se pretenda promover la venta de boletas», que debe
  cumplir el manual de imagen de la autoridad (§3.3.1.2 doc. 5 p.27). No habla de videos ni de redes propias de la plataforma.
- **Por qué importa:** Descubrir, los videos del rifador y el canal de la rifa son publicidad.
- **Pregunta (abogado; autoridad):** ¿cada video debe ser parte del proyecto de publicidad aprobado? ¿Se puede aprobar un
  formato (plantilla, reglas de contenido) en vez de cada pieza? ¿Qué debe decir siempre (número del acto, «+18»)?

### D-18 · Asistente de inteligencia artificial y datos personales ⚖
- **Qué dice:** nada sobre asistentes. Exige consentimiento «previo, expreso e informado» y privacidad por diseño (§10 p.58–59).
- **Pregunta (abogado):** si el asistente envía mensajes del usuario a un proveedor en el exterior, ¿qué autorización y qué
  aviso de transferencia internacional hacen falta? ¿Puede el asistente completar una compra si muestra la confirmación previa?

## Prioridad media (dinero, estados y plazos)

### D-19 · ¿La boleta lleva IVA? Y la regla de «tasa de retorno» que falta ⚖
- **Qué dice:** el plan de premios se valida al 40 % «del valor total de la emisión antes de IVA» (§3.3.1.1 p.26); la venta y la
  rifa guardan `valor_boleta_con_iva`, `valor_boleta_sin_iva` y `Valor_iva` (§15.2.6, §15.2.8). La línea «Tasa de retorno del
  plan de premios de acuerdo con la siguiente regla:» termina sin regla (p.26).
- **Por qué importa:** Clover no maneja IVA. Si la boleta lo lleva, cambia el precio, el 40 %, los derechos y la liquidación.
- **Pregunta (abogado y contador):** ¿la boleta de una rifa causa IVA? ¿Sobre qué base? ¿Cuál es la regla de tasa de retorno
  que quedó en blanco?

### D-20 · Gastos de administración e impuesto de timbre ⚖
- **Qué dice:** GA del 1 % «sobre el valor total de los derechos de explotación»; timbre del 1 % sobre los derechos «cuando
  estos superen los 6.000 UVT» (§3.3.1.3 p.28), todo «o de acuerdo con la normativa vigente».
- **Pregunta (abogado o contador):** ¿estos porcentajes son los vigentes? ¿Qué UVT se usa (la del año de la solicitud)? ¿Los
  paga el gestor además del 14 %?

### D-21 · Catálogo de estados: ¿cuál es el oficial?
- **Qué dice:** seis estados de la boleta (§3.3.2 p.30, códigos A, D, R, V, N, G en §6.1); la tabla de boletos dice «vendido,
  reservado, no vendido, anulado, ganador, etc.» (§15.2.9 p.79); los reportes cuentan «tiquetes anulados» (§15.2.17). El sorteo
  queda «próximo a reprogramar» (p.36); el plan de premios «pendiente por reclamar» o «prescrito» (p.37); el premio por
  tiquete «Pagado», «Por pagar» o «Prescrito» (p.84); la cuenta «A: Activo» o «I: Inactivo» (p.76) o «habilitada/activa/
  suspendida» (p.33).
- **Por qué importa:** «anulada» no está en la lista oficial, pero Clover anula boletos (devoluciones, contracargos).
- **Pregunta (operador y Coljuegos):** ¿cuál es el catálogo oficial de estados de boleta, sorteo, premio y cuenta? ¿Cómo se
  reporta una boleta vendida y luego anulada?

### D-22 · Ganador no vendido: ¿nuevo sorteo automático o solicitud a la autoridad?
- **Qué dice:** si el número ganador no se vendió, el sorteo queda «próximo a reprogramar» y el gestor solicita la
  reprogramación (p.36); pide a la autoridad una nueva fecha «hasta que el premio o los premios queden en poder del público»,
  con soportes (p.37).
- **Por qué importa:** Clover sortea de nuevo solo, con el siguiente sorteo de la misma lotería (`regla_ganador_no_vendido`).
- **Pregunta (operador y abogado ⚖):** ¿cada nuevo sorteo necesita aprobación de la autoridad? ¿Cuánto tarda? ¿Se puede pactar
  de antemano «el siguiente sorteo de la misma lotería» en la solicitud de autorización?

### D-23 · Streaming: ¿quién transmite y cuándo aplica?
- **Qué dice:** §2.2 (p.22–23) exige streaming de los sorteos con GNA con fibra, 40 Mbps dedicados y dos redes sociales, sin
  decir quién; §3.3.3.1 (p.35) dice que «El Gestor trasmitirá el sorteo vía streaming en las plataformas de su elección».
- **Pregunta (Coljuegos):** ¿los requisitos técnicos de §2.2 son del operador o del gestor? ¿Aplican solo a sorteos con GNA?

### D-24 · Venta por internet y jurisdicción
- **Qué dice:** la autoridad depende del territorio (p.12); por internet hay que restringir la venta al territorio autorizado o a
  Colombia en rifas nacionales (p.32).
- **Pregunta (abogado ⚖ y operador):** una rifa que Clover vende por internet en todo el país, ¿es necesariamente de Coljuegos?
  ¿Se puede pedir una rifa municipal y venderla por internet solo a quien esté en ese municipio?

### D-25 · Medios de pago: ¿todos obligatorios?
- **Qué dice:** «Disponer de los medios de pago … como lo son» transferencias, tarjetas, otros de la Superfinanciera y «Pagos en
  efectivo» (§3.3.2.1 p.32); el efectivo se define como «a través de puntos físicos establecidos por el Operador» (p.44).
- **Pregunta (operador):** ¿hay que ofrecer los cuatro? ¿El efectivo en puntos físicos lo pone el operador en una alianza?

### D-26 · ¿Cuánto tiempo se guardan los datos? ⚖
- **Qué dice:** la vigencia del contrato y dos años más (§5.2.1 p.42, §12 p.64, §13 p.70, §12.2 p.66); la base, la acreditación y
  dos años (§1(b) p.15); y poder «restaurar de forma segura la información de 5 años atrás» (§12 p.64).
- **Por qué importa:** choca con el derecho a suprimir datos (Ley 1581) y Clover permite borrar la cuenta.
- **Pregunta (abogado):** ¿qué plazo aplica a Clover en cada vía? ¿Qué datos de un comprador se pueden borrar y cuáles hay que
  conservar?

### D-27 · Reservar sin cuenta
- **Qué dice:** «El SGR no debe permitir el acceso a usuarios no registrados» (§3.3.2.1 p.34) y el registro da acceso a «la zona
  transaccional del juego» (p.31).
- **Por qué importa:** Clover deja reservar sin sesión y asociar la reserva antes de pagar.
- **Pregunta (operador):** ¿reservar números sin cuenta es «acceso» a la zona transaccional? ¿Se debe exigir la cuenta antes de
  reservar?

### D-28 · ¿Puede vender la plataforma del gestor, o solo el sitio del operador? ⚖
- **Qué dice:** el gestor puede ofrecer las rifas «de manera física o electrónica a través de una plataforma web o de redes
  sociales» (glosario 8 p.6); pero el sitio de venta es del SGR («El SGR debe contar con un sitio web», §3.3.2.1 p.30), el
  registro se hace «en el SGR» (p.31) y la página del sorteo con GNA va «dentro del dominio principal que registre el Operador
  Tecnológico» (p.35).
- **Por qué importa:** es la base de la vía de alianza. Si solo puede vender el sitio del operador, Clover sería vitrina y
  enlace, no canal de venta.
- **Pregunta (abogado y operador):** ¿la plataforma de un gestor puede ser canal de venta conectada al SGR, o la compra debe
  ocurrir en el dominio del operador? ¿Puede Clover operar como gestor de muchos gestores?

## Prioridad baja (redacción y anexos)

### D-29 · Errores del documento y anexo que falta
- «el submódulo 2.3. “liquidación”» (p.27) debería ser 3.3.1.3.
- La tabla de §15.2.14 se titula «INFORMACIÓN DE BOLETOS» y es de derechos de explotación (p.81).
- La tabla de premios (§15.2.16 p.82) empieza con el encabezado y tres filas de la de entidades territoriales.
- §15.2.18 habla de «Sorteo 1» y del «1er sorteo del día», propio de juegos de sorteo diario, no de rifas (p.83).
- §14 (p.72) cita la ISO/IEC 9001 (calidad) como guía de administración de servicios de TI.
- `valor_boleta_sin_iva` dice «electrónica IVA» (p.79); el glosario repite «Red de comunicaciones» (23 y 31) y «Plataformas
  digitales» (26 y 47).
- **Falta el anexo:** se citan «El modelo de datos que forma parte integral del presente anexo» (p.16) y «el diseño de
  referencia del modelo de datos» (p.73), que no vienen en el PDF.
- **Pregunta (Coljuegos):** ¿hay una versión corregida? ¿Pueden entregar el modelo de datos de referencia? ¿Los nombres
  `scj_*` de las tablas son obligatorios?

### D-30 · Plazo para reclamar el premio ⚖
- **Qué dice:** un año desde el sorteo (§3.3.4 p.37) y el código de verificación «activo hasta un año más, contado a partir de
  la realización del sorteo» (p.38); el boleto debe decir «el término de la caducidad del premio» (p.27).
- **Por qué importa:** Clover usa 30 días (`plazo_reclamo_premio_dias`).
- **Pregunta (abogado):** ¿el año es el plazo legal de caducidad para todas las rifas? ¿Qué pasa con el premio prescrito
  (traslado «a la salud», p.37) cuando el premio es un bien y no dinero?
