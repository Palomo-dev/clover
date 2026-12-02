# Clover · Transparencia del sorteo · entrega

**Lienzo (tipo Design, privado):** https://claude.ai/artifact/DQZucPnUB6qJnCBMttGM2p
Un solo lienzo, sin páginas: la portada arriba y los tres grupos apilados hacia abajo, cada uno con su título.
Es privado hasta que el usuario lo comparta desde el menú Compartir.

**Plan:** `docs/coljuegos/PLAN-transparencia.md`: qué exige la norma, cómo funcionaría, opciones, costos a cotizar, fases y
preguntas.

## Qué hay: 42 mesas

- **Portada (1440):** las tres piezas en cuatro pasos cada una, el índice, la leyenda de variantes y lo que se decide al aprobar.
- **Compradores (18 mesas, 390; dos en web a 1440):**
  - TC1 · Boleto con sello público (amplía C10): sellado, sellando, la prueba completa (hoja) y sello demorado.
  - TC2 · Verificador público (amplía C15): tres formas (código, QR y PDF), válido con su prueba, el PDF no coincide, y la web
    1440 con el PDF arrastrado.
  - TC3 · Sorteo con número aleatorio: cómo se elige al ganador, la prueba del sorteo y los detalles técnicos (hoja).
  - TC4 · Sorteo en vivo: antes (recordatorio), durante, resultado (amplía C11), se cayó la señal, número sin vender y la
    alternativa con lotería.
  - TC5 · Página pública del sorteo, web 1440, en vivo.
- **Rifadores (10 mesas, 390):**
  - TR1 · Tipo de sorteo al crear la rifa (amplía R9): lotería, número aleatorio, y aleatorio todavía no disponible.
  - TR2 · Día del sorteo (amplía R15): variante A y variante B, en vivo, hay ganador, y pedir reprogramación.
  - TR3 · Sello de los boletos de la rifa (amplía R14): normal y con demorados.
- **Panel (13 mesas, 1440):**
  - TA1 · Conducir el sorteo con número aleatorio (amplía A6): armar (persona 1), armado (las dos), esperando el número,
    resultado y acta, y falla sin respuesta.
  - TA2 · Transmisión: en vivo con señales, redes y audiencia; cayó la principal; prueba en el canal alterno.
  - TA3 · Cola de sellado: lotes con las dos anclas, y lote con falla y reintentos.
  - TA4 · Autoridad, solo lectura (amplía A12): sorteos y pruebas, boletos sellados (§7.1.7 y §15.2.11) y transmisiones.

## Variantes dibujadas (recuadro discontinuo «Variante»)

1. **Sello:** A con OpenTimestamps, donde el bloque llega horas después y el boleto muestra «sellando» (TC1b); B con una red
   de bloque en segundos. La cola del panel (TA3a) muestra la recomendada, con las dos anclas.
2. **Entre quiénes se sortea:** entre todos los números emitidos, como dice la norma en la p. 36, o solo entre los vendidos
   (TC3a).
3. **Quién transmite:** variante A, Clover transmite (TR2a); variante B, el rifador transmite en sus redes (TR2b).
4. **Dominio de la página pública:** el del operador en alianza o el de Clover si es operador propio (TC5a).
5. **Alianza sin GNA:** la opción de número aleatorio se ve apagada (TR1c).
6. **Lotería:** sin transmisión obligatoria (TC4f).
7. **Preguntas abiertas marcadas en las mesas:** reenviar una solicitud sin respuesta (TA1e), 40 Mbps y fibra de quién (TA2c)
   y reprogramación (TR2e).

## Cómo se revisó

- Cada mesa se miró renderizada en local con Chrome sin interfaz y los mismos archivos del lienzo (`python diseno/sorteo/armar.py
  ver`), y se corrigió lo que se cortaba (alturas, hojas inferiores, estilos de la vista web).
- El verde máximo es 0,60 % (TR3a, por la barra de progreso). Todas las mesas quedan muy por debajo del 10 %.
- **No pude ver el lienzo publicado:** el panel del navegador estaba oculto, como les pasó a las sesiones anteriores. Usa los
  mismos archivos que la revisión local. Conviene abrirlo una vez y confirmar que cargan Geist, los íconos y los logos.

## Decisiones que tomé por mi cuenta

1. **Códigos nuevos con prefijo T** (TC, TR y TA) para no chocar con C1–C31, R1–R28 y A1–A16. Cada mesa dice qué pantalla
   aprobada amplía.
2. **El número lo pide el sistema, no una persona.** La norma dice «generar de manera automática el número ganador en la fecha
   y hora autorizada» (p. 35). Por eso el doble control **arma** el sorteo antes y **firma el acta** después; no hay botón para
   pedir el número. La solicitud sale a las 20:00:00 en punto.
3. **Ganador = las últimas 5 cifras del número al azar**, igual que con la lotería, para que se explique solo.
4. **Rifa de ejemplo nueva para el GNA:** «Yamaha Tracer 9 GT 2027», de Motos del Valle S.A.S., con 100.000 boletos a
   $ 2.000 y un premio de $ 82.000.000 (cumple el 40 %). El sorteo es el 05/02/2027 a las 20:00. Laura tiene el 00427, que no
   gana; gana el 31508 (Ana P.). En el intento sin vender sale el 86203.
5. **Rifa con lotería:** la de siempre (Moto MT-03, boleto 0427). El cierre está un día hábil antes (14/01/2027 · 23:00),
   según `PLAN.md` A-01.
6. **Sello por lotes de 5 minutos** con árbol de Merkle: «Sellado junto con 1.284 boletos más».
7. **La red de la prueba del GNA quedó como «[por definir]»** y la firma auditora como «[firma]». No elegí por el usuario.
8. **Redes propuestas: YouTube y Facebook**, el mínimo de dos.
9. **Íconos nuevos** en `sorteo/s-iconos.svg`, con la misma lógica de trazo 2: en vivo, huella, bloque, cadena, señal y
   contrato. La insignia de rifador verificado es el sello ondulado verde con chulo negro.
10. **Estilos nuevos en `sorteo/s.css`** (prefijo s-). Se reutilizan los de comp, rifa y panel tal cual; nadie editó
    `clover/clover.css`.

## Lo que debe decidir el usuario al aprobar

1. Sello: solo OpenTimestamps o dos anclas, y en qué red.
2. Si el número aleatorio acompaña a la lotería (recomendado) o la reemplaza, y si las rifas de 100.000 boletos quedan solo con
   número aleatorio.
3. Quién transmite (variante A o B) y en qué redes.
4. Proveedor de transmisión (propuesto: Mux) y quién paga el costo de cada sorteo con número aleatorio.
5. Si se hacen ya la Fase 0 y la Fase 1 del plan, que no dependen de ninguna respuesta.

## Lo que falta o quedó débil

- La conclusión sobre Chainlink VRF y los 80.000 TPS sale de la documentación consultada el 01/12/2026; puede cambiar. Hay que
  llevarla a Coljuegos.
- No hay mesas de cargando ni sin conexión para cada pantalla. Están los estados de pendiente, error y alternativa.
- Las cifras de audiencia, bloques y transacciones son inventadas; lo que va entre corchetes es un marcador, no una cifra.

## Archivos

- Mesas: `sorteo/p/*.html` (una por mesa; la primera línea trae el código, el nombre y el tamaño).
- Armador: `sorteo/armar.py`:
  - `ver [ID…]`: vista previa y captura en `sorteo/ver/`;
  - `hoja <escala> [ID…]`: hoja de contactos;
  - `lienzo <raíz>`: escribe `project/` y `canvas.json`.
- Estilos e íconos: `sorteo/s.css`, `sorteo/s-iconos.svg`.
