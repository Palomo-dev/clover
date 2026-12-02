# Coljuegos: qué pide la norma y qué tan lejos está Clover

Leí completo el documento de Coljuegos «Requerimientos técnicos del sistema para la operación del juego de suerte y azar
rifas» (abril de 2025, 93 páginas) y lo comparé con lo que Clover tiene hoy. Salen **289 requisitos**. El detalle está en
`REQUISITOS.md`, `BRECHAS.md`, `PLAN.md` y `DUDAS.md`. Esto no es asesoría legal: lo marcado para el abogado hay que llevárselo.

## Las diez cosas que más cambian el proyecto

1. **En una alianza, cada compra tiene que pasar por el sistema del operador en el momento.** El operador debe recibir cada
   venta al instante, generar el boleto y dejar que la autoridad vea el estado de cada número. Si su sistema no responde, no
   se vende. Hoy Clover vende por su cuenta y al operador solo le avisa al cierre.
2. **Las ventas cierran un día hábil antes del sorteo**, y el día del sorteo no se vende nada. Hoy Clover cierra 3 horas antes.
3. **El registro del comprador pide mucho más:** nombres y apellidos por separado, género, fecha y lugar de nacimiento, fecha y
   lugar de expedición del documento, municipio, correo y celular. Además hay que **verificar de verdad la identidad y que sea
   mayor de 18**; hoy basta con marcar una casilla.
4. **Una sola sesión abierta por persona.** Si alguien entra desde otro equipo, se cierra la sesión anterior. Hoy pueden convivir
   varias, de 30 días cada una.
5. **Hay que saber desde dónde compra cada persona** (municipio, latitud y longitud) y no venderle si está fuera de Colombia o
   fuera del territorio donde se autorizó la rifa. Hoy Clover no registra la ubicación.
6. **Cada boleto lleva una huella digital única** (un código que cambia si alguien altera el boleto) y un comprobante por correo
   con unos veinte datos fijos. Si Clover es operador, además la huella se sella en una blockchain pública.
7. **La reserva dura 10 minutos fijos** y los números tienen estados con nombres oficiales: autorizada, disponible, reservada,
   vendida, no vendida y ganadora. Hoy los 10 minutos ya están, pero se pueden cambiar, y faltan dos de los estados.
8. **El ganador tiene un año para reclamar** (hoy, 30 días), recibe un código para reclamar el premio, y el rifador tiene 5 días
   hábiles para presentar la declaración jurada. Los documentos van solo en PDF.
9. **El dinero cambia:** aparecen el IVA de la boleta (hay que confirmar si aplica), los gastos de administración (1 % de los
   derechos) y el impuesto de timbre. Además, la norma excluye «integraciones entre plataformas» para pagar los derechos, y hoy
   Clover los cobra con su propia pasarela. Eso lo debe mirar el abogado.
10. **Ser operador propio exige montar infraestructura y procesos de operador**, no solo software:
    - base de datos en SQL Server (Clover usa PostgreSQL);
    - copia completa en tiempo real en un centro de datos certificado en Colombia, con acceso de la autoridad por VPN;
    - sorteos con número aleatorio en blockchain (Chainlink);
    - transmisión en vivo de esos sorteos;
    - tableros y reportes para la autoridad;
    - disponibilidad del 99,982 %;
    - certificación de un laboratorio cada año.

Sobre las decisiones que ya estaban tomadas:
- **Rifas de 100.000 boletos con la serie de la lotería:** la norma no las prohíbe, pero tampoco las respalda; con lotería
  solo describe el número del premio mayor. Que sigan «por validar».
- **Reserva configurable:** debe quedar fija en 10 minutos.
- **Ingreso con código, sin contraseña:** es un riesgo, porque la norma habla de usuario y contraseña. Hay que preguntarlo.
- **Videos:** son publicidad de la rifa, y la publicidad la aprueba la autoridad.
- **Asistente:** cabe, si compra con los mismos controles que el resto.
- **PostgreSQL:** solo choca si Clover es operador propio.

## Qué tan lejos está Clover

| | Requisitos que le tocan a Clover | Cumple | Cumple en parte | No cumple |
| --- | ---: | ---: | ---: | ---: |
| **Alianza con un operador** | 114 | 4 | 80 | 30 |
| **Operador propio** | 271 | 10 | 139 | 122 |

- **Alianza: cerca en lo que vende, lejos en cómo se conecta.** Casi todo lo que falta es barato: cambiar reglas, agregar datos
  al registro y al boleto, una sola sesión, la ubicación. La pieza grande es conectar cada venta al sistema del operador, y esa
  depende de lo que el operador ofrezca.
- **Operador propio: muy lejos.** Lo que falta no es sobre todo código: son contratos, infraestructura en Colombia,
  certificaciones, auditorías y un equipo de operación permanente, con costos fijos cada año.

## Recomendación

1. **Seguir por la alianza** y no invertir en la vía propia hasta que Coljuegos aclare si exige SQL Server, el generador
   aleatorio en blockchain también con lotería y el sellado de boletos (`DUDAS.md` D-03, D-05, D-07 y D-08).
2. **Hacer ya los cambios baratos del bloque (a) de `PLAN.md`.** Sirven en las dos vías y cuestan más si se dejan para después.
   Los más urgentes:
   - cierre un día hábil antes;
   - un año para reclamar;
   - registro completo con fecha de nacimiento;
   - una sola sesión;
   - huella del boleto;
   - ubicación de la compra;
   - **preparar la conexión con el operador para cada venta** (A-23). Esta es la más importante.
3. **Llevar esta semana tres preguntas al operador y al abogado:**
   - ¿puede la plataforma de un gestor como Clover vender directamente, o la compra debe ocurrir en el sitio del operador (D-28)?
   - ¿quién emite el boleto y su sello, y debe el operador certificar a Clover como su canal (D-08, D-15)?
   - ¿quién cobra los derechos de explotación (D-16)?

   De esas respuestas depende el modelo de negocio de la alianza.

## Lo que no pude determinar

- No corrí las pruebas del backend ni revisé las apps pantalla por pantalla. La evidencia sale del código y de la última corrida
  documentada.
- El documento cita un modelo de datos de referencia que no viene en el PDF.
- No es claro si el documento ya está vigente como norma adoptada (D-02).
- Qué parte de estos requisitos le exigirá un operador a Clover depende del contrato con ese operador.
