import { ErrorRepositorio } from '../repositorio';
import type { DetalleCaso, EstadoCaso, FichaComprador, Invitable, MiembroGrupo, PreguntaOculta, ServiciosAtencion } from '../servicios/atencion';
import type { ArchivoParaSubir } from '../tipos';
import type { ContextoApi } from './contexto';
import { enBogota, instante } from './fechas';
import { casoDesdeApi, conversacionDesdeApi, grupoDesdeApi, motivoReporte, preguntaDesdeApi, tipoSoporte, type CasoApi, type ConversacionApi, type GrupoApi, type PreguntaApi } from './social';

interface PersonaApi {
  id: string;
  codigo: string;
  nombre: string;
  foto_url?: string | null;
}
interface CompradorApi {
  conversacion_id: string;
  alias: string;
  foto_url?: string | null;
  en_clover_desde: number;
  te_sigue_desde: string | null;
  compras: { rifa_codigo: string; rifa_titulo: string | null; rifa_estado: string; boletos: number; numeros: string[]; pagado: number }[];
  primera_compra_en: string | null;
}
interface MensajeCasoApi {
  id: string;
  autor: string;
  autor_tipo: string;
  texto: string;
  adjuntos: unknown[];
  creado_en: string;
}
export interface DetalleCasoApi extends CasoApi {
  estado_texto: string;
  abierto: boolean;
  cerrado_en: string | null;
  mensajes?: MensajeCasoApi[];
}

const SITUACION: Record<string, EstadoCaso> = { abierto: 'abierto', en_tramite: 'en_tramite', escalado: 'en_tramite', esperando_usuario: 'esperando_usuario', resuelto: 'resuelto' };

export function detalleCasoDesdeApi(c: DetalleCasoApi): DetalleCaso {
  return {
    ...casoDesdeApi(c),
    situacion: SITUACION[c.estado] ?? 'cerrado',
    estadoTexto: c.estado_texto,
    abierto: c.abierto,
    cerradoEn: instante(c.cerrado_en) ?? null,
    mensajes: (c.mensajes ?? []).map((m) => ({
      id: m.id,
      autor: m.autor_tipo === 'equipo' ? 'equipo' : m.autor_tipo === 'sistema' ? 'sistema' : 'yo',
      nombre: m.autor,
      texto: m.texto,
      adjuntos: m.adjuntos.length,
      instante: enBogota(m.creado_en).instante,
    })),
  };
}

export function fichaDesdeApi(c: CompradorApi): FichaComprador {
  return {
    conversacionId: c.conversacion_id,
    alias: c.alias,
    enCloverDesde: c.en_clover_desde,
    teSigueDesde: instante(c.te_sigue_desde) ?? null,
    compras: c.compras.map((x) => ({ rifaId: x.rifa_codigo, titulo: x.rifa_titulo ?? x.rifa_codigo, estado: x.rifa_estado, boletos: x.boletos, numeros: x.numeros.map(Number), ...(x.numeros[0] ? { cifras: x.numeros[0].length } : {}), pagado: x.pagado })),
    primeraCompra: instante(c.primera_compra_en) ?? null,
  };
}

const conBusqueda = (ruta: string, q?: string) => (q?.trim() ? `${ruta}?q=${encodeURIComponent(q.trim())}` : ruta);

export function crearAtencionApi({ conSesion, protegida, pedirCrudo, todas, subir, rutaRifa, fotoDe }: ContextoApi): ServiciosAtencion {
  const chat = (id: string) => `/conversaciones/${encodeURIComponent(id)}`;
  const grupo = (id: string) => `/grupos/${encodeURIComponent(id)}`;
  const pregunta = (id: string) => `/rifador/preguntas/${encodeURIComponent(id)}/ocultamiento`;
  const caso = (id: string) => `/rifador/soporte/${encodeURIComponent(id)}`;
  /** Una por una: si falla la segunda, no se manda nada y se puede reintentar. */
  const subirCapturas = async (capturas: readonly ArchivoParaSubir[]) => {
    const refs: string[] = [];
    for (const c of capturas) refs.push((await subir('adjunto_reclamo', c)).referencia);
    return refs;
  };

  return {
    ajustarConversacion: async (id, c) => {
      await conSesion(`${chat(id)}/ajustes`, {
        method: 'PATCH',
        json: {
          ...(c.silenciada === undefined ? {} : { silenciada: c.silenciada }),
          ...(c.archivada === undefined ? {} : { archivada: c.archivada }),
          ...(c.noLeida === undefined ? {} : { no_leida: c.noLeida }),
        },
      });
    },
    leerFotoMensaje: async (ref) => (await protegida(() => pedirCrudo(`/mensajes/adjuntos/${encodeURIComponent(ref)}`, { headers: { Accept: 'image/*' } }))).blob(),
    listarArchivadas: async () => (await conSesion<{ items: ConversacionApi[] }>('/mensajes/bandeja?archivadas=true')).items.map((c) => ({ ...conversacionDesdeApi(c), archivada: true })),
    obtenerFichaComprador: async (id) => {
      const c = await conSesion<CompradorApi>(`${chat(id)}/comprador`);
      return { ...fichaDesdeApi(c), ...fotoDe(c.foto_url) };
    },
    listarBloqueados: async () =>
      (await todas<{ codigo: string; alias?: string | null; nombre: string; bloqueado_en: string }>('/cuenta/bloqueos')).map((p) => ({ persona: p.codigo, alias: p.alias ?? p.nombre, desde: enBogota(p.bloqueado_en).instante })),
    desbloquearPersona: async (persona) => {
      await conSesion(`/bloqueos/${encodeURIComponent(persona)}`, { method: 'DELETE' });
    },
    borrarNovedad: async (rifaId, novedadId) => {
      await conSesion(`${rutaRifa(rifaId)}/canal/novedades/${encodeURIComponent(novedadId)}`, { method: 'DELETE' });
    },

    leerFotoPerfil: async (fotoRef) => {
      const { codigo } = await conSesion<{ codigo: string }>('/usuarios/yo');
      return (await protegida(() => pedirCrudo(`/perfiles/${encodeURIComponent(codigo)}/foto?ancho=320${fotoRef ? `&v=${encodeURIComponent(fotoRef)}` : ''}`, { headers: { Accept: 'image/*' } }))).blob();
    },
    leerFotoGrupo: async (id, foto) => (await protegida(() => pedirCrudo(foto ? `${foto}${foto.includes('?') ? '&' : '?'}ancho=320` : `${grupo(id)}/foto?ancho=320`, { headers: { Accept: 'image/*' } }))).blob(),
    listarMiembrosGrupo: async (id, q) => {
      const r = await conSesion<{ items: (PersonaApi & { rol: MiembroGrupo['rol']; es_yo: boolean; puedo_quitar: boolean })[] }>(conBusqueda(`${grupo(id)}/miembros`, q));
      return r.items.map((m) => ({ persona: m.codigo, nombre: m.nombre, ...fotoDe(m.foto_url), rol: m.rol, soyYo: m.es_yo, puedoSacar: m.puedo_quitar }));
    },
    listarInvitables: async (id, q) => {
      const r = await conSesion<{ items: (PersonaApi & { recibe_invitaciones: boolean; en_el_grupo: boolean; ya_invitado: boolean; rifas_que_te_compro: number | null })[] }>(conBusqueda(`${grupo(id)}/invitables`, q));
      return r.items.map((p): Invitable => ({ persona: p.codigo, nombre: p.nombre, ...fotoDe(p.foto_url), rifas: p.rifas_que_te_compro ?? 0, recibe: p.recibe_invitaciones, estado: p.en_el_grupo ? 'adentro' : p.ya_invitado ? 'invitado' : 'fuera' }));
    },
    invitarAlGrupo: async (id, personas) => {
      const r = await conSesion<{ invitaciones: { usuario: string; invitado: boolean; razon: string | null }[] }>(`${grupo(id)}/invitaciones`, { method: 'POST', json: { usuarios: personas } });
      return { invitadas: r.invitaciones.filter((x) => x.invitado).length, fuera: r.invitaciones.filter((x) => !x.invitado).map((x) => ({ persona: x.usuario, razon: x.razon ?? '' })) };
    },
    crearEnlaceGrupo: async (id, dias) => {
      const e = await conSesion<{ url: string | null; vence_en: string | null }>(`${grupo(id)}/enlace`, { method: 'POST', json: { dias } });
      if (!e.url) throw new ErrorRepositorio('invalido', 'No pudimos crear el enlace. Inténtalo de nuevo.');
      return { url: e.url, vence: instante(e.vence_en) ?? null };
    },
    quitarEnlaceGrupo: async (id) => {
      await conSesion(`${grupo(id)}/enlace`, { method: 'DELETE' });
    },
    sacarDelGrupo: async (id, persona) => {
      await conSesion(`${grupo(id)}/miembros/${encodeURIComponent(persona)}`, { method: 'DELETE' });
    },
    cambiarRolGrupo: async (id, persona, rol) => {
      await conSesion(`${grupo(id)}/miembros/${encodeURIComponent(persona)}`, { method: 'PATCH', json: { rol } });
    },
    editarGrupo: async (id, cambios) => grupoDesdeApi(await conSesion<GrupoApi>(grupo(id), { method: 'PATCH', json: cambios })),
    cerrarGrupo: async (id) => {
      await conSesion(`${grupo(id)}/cierre`, { method: 'POST' });
    },
    salirDelGrupo: async (id) => {
      await conSesion(`${grupo(id)}/salida`, { method: 'POST' });
    },

    listarPreguntasOcultas: async () =>
      (await todas<PreguntaApi & { oculta_motivo: string | null; puedes_mostrarla: boolean }>('/rifador/preguntas?estado=ocultas')).map(
        (p): PreguntaOculta => ({ ...preguntaDesdeApi(p), ...(p.oculta_motivo ? { motivo: p.oculta_motivo } : {}), puedesMostrarla: p.puedes_mostrarla }),
      ),
    ocultarPregunta: async (id, motivo) => {
      await conSesion(pregunta(id), { method: 'POST', json: motivo ? { motivo } : {} });
    },
    mostrarPregunta: async (id) => {
      await conSesion(pregunta(id), { method: 'DELETE' });
    },
    reportarPregunta: async (id, motivo) => {
      await conSesion('/reportes', { method: 'POST', json: { objeto_tipo: 'pregunta', objeto_id: id, motivo_codigo: motivoReporte(motivo), detalle: motivo } });
    },

    abrirCasoConCapturas: async (d) => {
      const adjuntos = await subirCapturas(d.capturas);
      return detalleCasoDesdeApi(
        await conSesion<DetalleCasoApi>('/rifador/soporte', {
          method: 'POST',
          json: { tipo: tipoSoporte(d.tema), descripcion: d.texto.trim(), asunto: d.tema, ...(d.rifaId ? { rifa_codigo: d.rifaId } : {}), adjuntos },
        }),
      );
    },
    obtenerCaso: async (id) => detalleCasoDesdeApi(await conSesion<DetalleCasoApi>(caso(id))),
    responderCaso: async (id, texto, capturas = []) => {
      const adjuntos = await subirCapturas(capturas);
      return detalleCasoDesdeApi(await conSesion<DetalleCasoApi>(`${caso(id)}/mensajes`, { method: 'POST', json: { texto: texto.trim(), adjuntos } }));
    },
    cerrarCaso: async (id) => detalleCasoDesdeApi(await conSesion<DetalleCasoApi>(`${caso(id)}/cierre`, { method: 'POST' })),
  };
}
