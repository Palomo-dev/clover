/** El en vivo contra la API: `/rifador/rifas/{codigo}/en-vivo` y lo público que también usa quien transmite. */
import { diasEntre } from '../formato';
import type { ComentarioVivo, EstadoVivo, FinVivo, LatidoVivo, PermisoSala, PulsoVivo, ResumenVivo, ServiciosVivo, VivoDeRifa } from '../servicios/vivo';
import type { ContextoApi } from './contexto';
import { instante, soloFecha } from './fechas';

type Nulo<T> = T | null | undefined;

interface ResumenApi {
  estado: 'terminado' | 'cortado';
  fin: string | null;
  fin_motivo: FinVivo | null;
  cifras: Nulo<{ boletos?: number; seguidores_nuevos?: number; personas?: number; me_gusta?: number; preguntas_sin_responder?: number; segundos?: number }>;
  grabacion: { estado: string; visible: boolean; hasta: string | null } | null;
  corte: { motivo: string | null; detalle: string | null; levantado: boolean } | null;
}

export interface VivoApi {
  rifa: { codigo: string; nombre_premio: string };
  puede: boolean;
  por_que_no: { codigo: string; texto: string } | null;
  estado: EstadoVivo;
  programado_para: string | null;
  inicio: string | null;
  seguidores: number;
  minutos_maximo: number;
  segundos_volver: number;
  ultimo: ResumenApi | null;
}

interface PulsoApi {
  en_vivo: boolean;
  conectados?: number;
  me_gusta?: number;
  fijado?: number | null;
  comentarios: { id: number; autor: ComentarioVivo['autor']; alias: string; foto_url: string | null; texto: string; responde_a: number | null }[];
}

function resumenDesdeApi(r: ResumenApi): ResumenVivo {
  const fin = instante(r.fin);
  const hasta = soloFecha(r.grabacion?.hasta);
  const c = r.cifras ?? {};
  return {
    estado: r.estado,
    ...(fin ? { fin } : {}),
    ...(r.fin_motivo ? { motivo: r.fin_motivo } : {}),
    cifras: {
      boletos: c.boletos ?? 0,
      seguidoresNuevos: c.seguidores_nuevos ?? 0,
      personas: c.personas ?? 0,
      meGusta: c.me_gusta ?? 0,
      preguntasSinResponder: c.preguntas_sin_responder ?? 0,
      segundos: c.segundos ?? 0,
    },
    ...(r.grabacion
      ? { grabacion: { estado: r.grabacion.estado, visible: r.grabacion.visible, ...(hasta ? { hasta, ...(fin ? { dias: diasEntre(fin.slice(0, 10), hasta) } : {}) } : {}) } }
      : {}),
    ...(r.corte ? { corte: { motivo: r.corte.motivo ?? '', ...(r.corte.detalle ? { detalle: r.corte.detalle } : {}), levantado: r.corte.levantado } } : {}),
  };
}

export function vivoDesdeApi(v: VivoApi): VivoDeRifa {
  const programadoPara = instante(v.programado_para);
  const inicio = instante(v.inicio);
  return {
    rifa: { codigo: v.rifa.codigo, titulo: v.rifa.nombre_premio },
    puede: v.puede,
    ...(v.por_que_no ? { porQueNo: v.por_que_no } : {}),
    estado: v.estado,
    ...(programadoPara ? { programadoPara } : {}),
    ...(inicio ? { inicio } : {}),
    seguidores: v.seguidores,
    minutosMaximo: v.minutos_maximo,
    segundosVolver: v.segundos_volver,
    ...(v.ultimo ? { ultimo: resumenDesdeApi(v.ultimo) } : {}),
  };
}

export function crearVivoApi({ conSesion, protegida, pedirPublico, pedirCrudo, rutaRifa, fotoDe }: ContextoApi): ServiciosVivo {
  const mia = (id: string) => `${rutaRifa(id)}/en-vivo`;
  const publica = (id: string) => `/rifas/${encodeURIComponent(id)}/en-vivo`;
  const vivo = async (ruta: string, init?: RequestInit & { json?: unknown }) => vivoDesdeApi(await conSesion<VivoApi>(ruta, init));

  return {
    obtenerVivo: (id) => vivo(mia(id)),
    abrirSalaVivo: async (id) => {
      const s = await conSesion<PermisoSala>(`${mia(id)}/sala`, { method: 'POST' });
      return { url: s.url, permiso: s.permiso };
    },
    salirEnVivo: (id, avisar) => vivo(`${mia(id)}/salir`, { method: 'POST', json: { avisar } }),
    // Cruda a propósito: sale cada 8 segundos y no cambia nada de lo que ya se leyó, así que no debe borrar la memoria.
    latidoVivo: async (id) => {
      const r = await protegida(() => pedirCrudo(`${mia(id)}/latido`, { method: 'POST' }));
      const l = (await r.json()) as { estado: string; fin_motivo: FinVivo | null; segundos_restantes: number | null };
      const latido: LatidoVivo = { estado: l.estado };
      if (l.fin_motivo) latido.motivo = l.fin_motivo;
      if (l.segundos_restantes !== null) latido.segundosRestantes = l.segundos_restantes;
      return latido;
    },
    terminarVivo: (id) => vivo(`${mia(id)}/terminar`, { method: 'POST' }),
    programarVivo: (id, para) => vivo(`${mia(id)}/programado`, { method: 'PUT', json: { para } }),
    quitarVivo: (id) => vivo(mia(id), { method: 'DELETE' }),
    pulsoVivo: async (id) => {
      const p = await pedirPublico<PulsoApi>(`${publica(id)}/pulso`);
      const pulso: PulsoVivo = {
        enVivo: p.en_vivo,
        conectados: p.conectados ?? 0,
        meGusta: p.me_gusta ?? 0,
        fijado: p.fijado ?? null,
        comentarios: p.comentarios.map((c) => ({ id: c.id, autor: c.autor, alias: c.alias, ...fotoDe(c.foto_url), texto: c.texto, ...(c.responde_a ? { respondeA: c.responde_a } : {}) })),
      };
      return pulso;
    },
    comentarVivo: async (id, texto, respondeA) => {
      await conSesion(`${publica(id)}/comentarios`, { method: 'POST', json: { texto, responde_a: respondeA ?? null } });
    },
    fijarComentarioVivo: async (id, comentario) => {
      await conSesion(`${mia(id)}/fijado`, { method: 'PUT', json: { comentario_id: comentario } });
    },
    quitarComentarioVivo: async (id, comentario) => {
      await conSesion(`${publica(id)}/comentarios/${comentario}`, { method: 'DELETE' });
    },
    callarEnVivo: async (id, comentario) => {
      await conSesion(`${mia(id)}/comentarios/${comentario}/callar`, { method: 'POST' });
    },
    motivosReporteVivo: async (id) => (await conSesion<{ motivos_reporte: { codigo: string; texto: string }[] }>(publica(id))).motivos_reporte,
    reportarComentarioVivo: async (id, comentario, motivo) => {
      await conSesion(`${publica(id)}/reportes`, { method: 'POST', json: { motivo, comentario_id: comentario } });
    },
    mostrarGrabacionVivo: (id, visible) => vivo(`${mia(id)}/grabacion`, { method: 'PUT', json: { visible } }),
  };
}
