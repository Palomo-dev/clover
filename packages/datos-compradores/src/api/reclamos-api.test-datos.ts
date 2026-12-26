/** Reclamo a soporte como lo devuelve `/cuenta/reclamos` (C16). */
export const RECLAMO = {
  numero: 'REC-2026-0101',
  tipo: 'entrega',
  tipo_texto: 'Entrega del premio',
  asunto: 'La nevera llegó con un golpe.',
  estado: 'en_tramite',
  abierto: true,
  rifa: { codigo: 'RF-00142', nombre: 'Moto Yamaha MT-03 2027' },
  abierto_en: '2026-12-01T10:00:00-05:00',
  respuesta_antes_de: '2026-12-23T23:59:00-05:00',
  cerrado_en: null,
  respuesta_final: null,
};

export const HILO = [
  { id: 'm1', autor_tipo: 'usuario', texto: 'La nevera llegó con un golpe.', adjuntos: ['ARC-0000077'], creado_en: '2026-12-01T10:00:00-05:00' },
  { id: 'm2', autor_tipo: 'equipo', texto: '¿Nos mandas la factura?', adjuntos: [], creado_en: '2026-12-01T12:00:00-05:00' },
];
