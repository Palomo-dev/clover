/**
 * Flujo 6 · datos que el repositorio (`@clover/datos-rifadores`) todavía NO da y que las mesas
 * de `diseno/rweb/f6.md` necesitan para dibujarse. Todos son marcadores de la escena de la app
 * (`diseno/rifa/f6.md`, `COMUN.md`). Cada uno va en el informe como dato que falta en el repositorio.
 * Ninguna cifra que el repositorio ya da está aquí.
 */

/** Hora de la escena «hoy» (lunes 30/11/2026, 09:41): el repositorio da la fecha, no la hora. */
export const HORA_ESCENA = '09:41';

/**
 * TR2a · Instante de la escena del día del sorteo con número aleatorio (diseno/sorteo, TR2a: «Faltan 3 h 12 min»
 * a las 16:48 del 05/02/2027). Solo con la fuente de ejemplo; con la API, el reloj real.
 */
export const ESCENA_DIA_SORTEO = '2027-02-05T16:48:00-05:00';

/** R15 · Reporte previo al sorteo: horas de envío de la lista y código del reporte. */
export const REPORTE_SORTEO = {
  codigo: 'RP-0000-2027',
  enviadaAClover: '20:05',
  enviadaAlOperador: '20:12',
};

/** R15 · Horas del resultado (confirmado y ganador notificado) y documento del ganador. */
export const RESULTADO_ESCENA = {
  confirmado: '23:41',
  notificado: '23:45',
  /** Últimos cuatro dígitos de la cédula del ganador. */
  cedulaTermina: '4821',
  /** Celular del ganador (marcador). */
  celularGanador: '300 000 0000',
};

/** R16 · Datos de la entrega que no están en `Entrega`: hora, quién entrega, teléfono, serial y horas del acta. */
export const ENTREGA_ESCENA = {
  hora: '10:00',
  telefono: '602 000 0000',
  serial: 'N.º 0000000000',
  fotoPremio: '10:22',
  fotoGanador: '10:24',
  tarjeta: { nombre: 'tarjeta-propiedad-0427.pdf', peso: '1,2 MB', hora: '10:26' },
  firmaRecibe: '10:31',
  firmaEntrega: '10:33',
  declaracionGanador: '10:35',
  actaFirmada: '10:38',
  registro: '10:40',
};

/** R17 · Referencia del comprobante de transferencia. */
export const REFERENCIA_LIQUIDACION = 'LQ-0000-2027';

/** R18 · Reputación que el repositorio no calcula: entregas a tiempo y reclamos resueltos. */
export const REPUTACION_ESCENA = { aTiempo: 12, reclamosResueltos: 3, reclamos: 3 };

/** R18 · Aviso del certificado de cámara de comercio por vencer. */
export const CERTIFICADO_POR_VENCER = '2026-12-02';
