import type { AvisoRecibido, IconoAviso, PreferenciasAvisos, ServiciosAvisos } from '../servicios/avisos';
import type { ContextoApi } from './contexto';
import { enBogota } from './fechas';

interface AvisoApi {
  id: string;
  tipo: string;
  icono: string;
  titulo: string;
  detalle: string | null;
  enlace: { pantalla: string; ruta: string; datos: Record<string, string> | null } | null;
  leido: boolean;
  creado_en: string;
}
interface PreferenciasApi {
  mensajes: boolean;
  preguntas: boolean;
  revisiones: boolean;
  resumen_ventas: boolean;
  sorteo_entrega: boolean;
}

const ICONOS: readonly IconoAviso[] = ['boleto', 'alerta', 'reloj', 'campana', 'corona', 'regalo', 'plata', 'cadena', 'chat', 'video', 'persona', 'escudo'];

const avisoDesdeApi = (a: AvisoApi): AvisoRecibido => ({
  id: a.id,
  tipo: a.tipo,
  icono: ICONOS.find((i) => i === a.icono) ?? 'campana',
  titulo: a.titulo,
  detalle: a.detalle ?? '',
  leido: a.leido,
  instante: enBogota(a.creado_en).instante,
  enlace: a.enlace ? { ...a.enlace, datos: a.enlace.datos ?? {} } : null,
});

const preferenciasDesdeApi = (p: PreferenciasApi): PreferenciasAvisos => ({
  mensajes: p.mensajes,
  preguntas: p.preguntas,
  revisiones: p.revisiones,
  resumenVentas: p.resumen_ventas,
  sorteoEntrega: p.sorteo_entrega,
});

export function crearAvisosApi({ conSesion }: ContextoApi): ServiciosAvisos {
  return {
    listarAvisos: async (cuantos = 20) => {
      const r = await conSesion<{ items: AvisoApi[]; total: number }>(`/avisos?app=rifadores&por_pagina=${cuantos}`);
      return { avisos: r.items.map(avisoDesdeApi), total: r.total };
    },
    contarAvisosSinLeer: async () => (await conSesion<{ no_leidos: number }>('/avisos/no-leidos?app=rifadores')).no_leidos,
    marcarAvisosLeidos: async (id) => {
      await conSesion(`/avisos/${id ? `${encodeURIComponent(id)}/` : ''}lectura?app=rifadores`, { method: 'POST' });
    },
    obtenerPreferenciasAvisos: async () => preferenciasDesdeApi(await conSesion<PreferenciasApi>('/usuarios/yo/notificaciones')),
    guardarPreferenciasAvisos: async (c) =>
      preferenciasDesdeApi(
        await conSesion<PreferenciasApi>('/usuarios/yo/notificaciones', {
          method: 'PUT',
          json: {
            ...(c.mensajes === undefined ? {} : { mensajes: c.mensajes }),
            ...(c.preguntas === undefined ? {} : { preguntas: c.preguntas }),
            ...(c.revisiones === undefined ? {} : { revisiones: c.revisiones }),
            ...(c.resumenVentas === undefined ? {} : { resumen_ventas: c.resumenVentas }),
            ...(c.sorteoEntrega === undefined ? {} : { sorteo_entrega: c.sorteoEntrega }),
          },
        }),
      ),
  };
}
