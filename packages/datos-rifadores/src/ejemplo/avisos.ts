/** Avisos de ejemplo (tablero Avisos). Leerlos se recuerda en memoria. */
import type { AvisoRecibido, PreferenciasAvisos, ServiciosAvisos } from '../servicios/avisos';
import type { ContextoEjemplo } from './contexto';

const RIFA = 'RF-00142';
const en = (dia: string, hora: string) => `2026-11-${dia}T${hora}:00-05:00`;
const a = (id: string, tipo: string, icono: AvisoRecibido['icono'], titulo: string, detalle: string, instante: string, leido: boolean, pantalla: string, ruta: string, datos: Record<string, string> = {}): AvisoRecibido => ({ id, tipo, icono, titulo, detalle, instante, leido, enlace: { pantalla, ruta, datos } });

const AVISOS: readonly AvisoRecibido[] = [
  a('AV-1', 'venta', 'boleto', 'laura.r compró 1 boleto', 'Moto Yamaha MT-03 2027', en('30', '09:12'), false, 'mi_rifa', `/rifas/${RIFA}`, { rifa: RIFA }),
  a('AV-2', 'pregunta', 'chat', 'carlos.q te hizo una pregunta', '¿La moto incluye SOAT?', en('30', '08:10'), false, 'mis_preguntas', '/preguntas'),
  a('AV-3', 'regalo_por_elegir', 'regalo', 'El viernes se elige tu regalo', '4 bonos de $ 100.000 entre quienes te compraron', en('29', '18:00'), true, 'mi_rifa', `/rifas/${RIFA}/regalos`, { rifa: RIFA }),
  a('AV-4', 'revision_video', 'video', 'Tu video ya está en Descubrir', 'Así suena la MT-03', en('28', '16:20'), true, 'mis_videos', '/videos'),
  a('AV-5', 'revision_rifa', 'alerta', 'Corrige la factura de la nevera', 'Clover dejó una observación', en('27', '11:05'), true, 'mi_rifa_revision', '/rifas/RF-00151/revision', { rifa: 'RF-00151' }),
];

export function crearAvisosEjemplo({ esperar, rifas }: ContextoEjemplo): ServiciosAvisos {
  const corregir = rifas.find((r) => r.estado === 'Con observaciones');
  // El de corregir solo sale si hay una rifa con observaciones, y apunta a esa.
  const avisos = AVISOS.flatMap((x) => (x.tipo !== 'revision_rifa' ? [{ ...x }] : corregir ? [{ ...x, titulo: `Corrige ${corregir.titulo}`, enlace: { pantalla: 'mi_rifa_revision', ruta: `/rifas/${corregir.id}/revision`, datos: { rifa: corregir.id } } }] : []));
  const preferencias: PreferenciasAvisos = { mensajes: true, preguntas: true, revisiones: true, resumenVentas: false, sorteoEntrega: true };
  return {
    listarAvisos: (cuantos = 20) => esperar({ avisos: avisos.slice(0, cuantos), total: avisos.length }),
    contarAvisosSinLeer: () => esperar(avisos.filter((x) => !x.leido).length),
    marcarAvisosLeidos: (id) => {
      for (const x of avisos) if (!id || x.id === id) x.leido = true;
      return esperar(undefined);
    },
    obtenerPreferenciasAvisos: () => esperar(preferencias),
    guardarPreferenciasAvisos: (cambios) => esperar(Object.assign(preferencias, cambios)),
  };
}
