/**
 * Lo social contra la API: Descubrir, rifadores, preguntas, perfiles, comunidad, mensajes, grupos, reportes y el
 * asistente. Recibe del repositorio (`./index`) cómo pedir; el mapeo está en `./mapeo-social`.
 */
import { ErrorDatos, type RepositorioCompradores } from '../repositorio';
import type { ArchivoSubido, CatalogoCategorias, Comprador, Conversacion, Id, ImagenDocumento, Mensaje, ObjetoReporte, Persona } from '../tipos';
import type { ClaveOperacion, Operaciones } from './contrato';
import * as S from './mapeo-social';

type Consulta = Record<string, string | number | boolean | string[] | undefined>;

interface PeticionSocial<K extends ClaveOperacion> {
  ruta?: Record<string, string | number>;
  consulta?: Consulta;
  cuerpo?: Operaciones[K]['cuerpo'];
}

export interface ContextoSocial {
  base: string;
  llamar<K extends ClaveOperacion>(clave: K, p?: PeticionSocial<K>): Promise<Operaciones[K]['salida']>;
  haySesion(): boolean;
  exigirSesion(): void;
  catalogo(): Promise<CatalogoCategorias | null>;
  yo(): Promise<Comprador>;
  alAzar(rifaId: Id, cantidad: number, excluir?: string[]): Promise<string[]>;
  referenciaDe(archivo: string | ImagenDocumento | ArchivoSubido, proposito: string, nombre: string): Promise<string>;
}

export type MetodosSociales = Pick<
  RepositorioCompradores,
  | 'descubrir'
  | 'guardarRifa'
  | 'rifador'
  | 'rifasDeRifador'
  | 'videosDeRifador'
  | 'entregasDeRifador'
  | 'seguir'
  | 'preguntas'
  | 'preguntar'
  | 'rifasGuardadas'
  | 'descubrirPagina'
  | 'videoDescubrir'
  | 'perfilComprador'
  | 'privacidad'
  | 'guardarPrivacidad'
  | 'bloquear'
  | 'desbloquear'
  | 'seguidos'
  | 'seguidores'
  | 'amigos'
  | 'comunidad'
  | 'buscarEnComunidad'
  | 'conversaciones'
  | 'conversacion'
  | 'mensajes'
  | 'enviarMensaje'
  | 'ajustarConversacion'
  | 'solicitudesMensajes'
  | 'responderSolicitudMensaje'
  | 'grupo'
  | 'crearGrupo'
  | 'grupoPorEnlace'
  | 'unirseAGrupo'
  | 'retirarseDeGrupo'
  | 'invitacionesGrupos'
  | 'solicitudesGrupo'
  | 'responderSolicitudGrupo'
  | 'invitarAGrupo'
  | 'quitarMiembro'
  | 'salirDeGrupo'
  | 'compartirRifaEnGrupo'
  | 'motivosReporte'
  | 'reportar'
  | 'preguntarAsistente'
>;

/** Id fijo del asistente en la bandeja (en la API cada conversación con él tiene su propio id). */
const ASISTENTE = 'asistente';
/** «canal-RF-00142»: el canal de una rifa, pedido sin saber su código de conversación. */
const CANAL = /^canal-(RF-\d+)$/;
/** «nueva-US-200008»: chat que todavía no existe; se crea con el primer mensaje. */
const NUEVA = /^nueva-(.+)$/;
/** Páginas de listas y de mensajes que se traen como máximo. */
const PAGINAS = 10;
const PAGINAS_MENSAJES = 4;

const estadoDe = (e: unknown): number | undefined => (e instanceof ErrorDatos ? (e.detalle as { estado?: number } | undefined)?.estado : undefined);
const codigoDe = (e: unknown): string | undefined => (e instanceof ErrorDatos ? (e.detalle as { codigoApi?: string } | undefined)?.codigoApi : undefined);
const idCliente = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export function crearSocial(ctx: ContextoSocial): MetodosSociales {
  const { base, llamar, exigirSesion } = ctx;

  /** Todas las páginas de una lista con `siguiente_cursor`. */
  async function conCursor(pagina: (consulta: Consulta) => Promise<unknown>, paginas = PAGINAS): Promise<unknown[]> {
    const salida: unknown[] = [];
    let cursor: string | undefined;
    for (let n = 0; n < paginas; n++) {
      const r = S.abierto(await pagina(cursor ? { cursor } : {}));
      salida.push(...S.items(r));
      const siguiente = r.siguiente_cursor;
      if (r.hay_mas !== true || (typeof siguiente !== 'string' && typeof siguiente !== 'number')) break;
      cursor = String(siguiente);
    }
    return salida;
  }

  // ---- Lo que se recuerda ------------------------------------------------------------------------

  /** Alias de cada persona vista: el perfil público de un comprador se pide por alias, no por código. */
  const aliasDe = new Map<Id, string>();
  const persona = (x: unknown): Persona => {
    const p = S.personaDe(x, base);
    if (p.tipo === 'comprador' && p.id) aliasDe.set(p.id, p.alias ?? p.nombre);
    return p;
  };
  /** Video por el que se guarda cada rifa: la API guarda videos, no rifas. */
  const codigoCanal = new Map<Id, Id>();
  let asistenteId: string | null = null;

  const recordarContraparte = (c: Conversacion): Conversacion => {
    if (c.tipo === 'comprador' && c.contraparteId) aliasDe.set(c.contraparteId, c.nombre);
    return c;
  };

  /** Id de la app → código «CV-…» de la API. */
  async function codigoDeConversacion(id: Id): Promise<Id> {
    const rifa = CANAL.exec(id)?.[1];
    if (!rifa) return id;
    const previo = codigoCanal.get(rifa);
    if (previo) return previo;
    const canal = S.conversacionDe(await llamar('GET /rifas/{codigo}/canal', { ruta: { codigo: rifa } }), base);
    codigoCanal.set(rifa, canal.id);
    return canal.id;
  }

  // ---- Asistente ---------------------------------------------------------------------------------

  async function conversacionAsistente(crear: boolean): Promise<string | null> {
    if (asistenteId) return asistenteId;
    const previas = S.items(await llamar('GET /asistente/conversaciones', { consulta: { app: 'compradores' } }));
    let id = S.abierto(previas[0]).id;
    if (typeof id !== 'string' && crear) {
      id = S.abierto(await llamar('POST /asistente/conversaciones', { cuerpo: { app: 'compradores' } })).id;
    }
    asistenteId = typeof id === 'string' ? id : null;
    return asistenteId;
  }

  // ---- Grupos ------------------------------------------------------------------------------------

  /** La API da la ruta del enlace («/g/…»); la app le pone su dominio. */
  const enlaceDe = (url: string) => (/^https?:/.test(url) ? url : `goclover.app${url}`);

  async function grupoCompleto(id: Id) {
    const catalogo = ctx.catalogo();
    const detalle = S.abierto(await llamar('GET /grupos/{ident}', { ruta: { ident: id } }));
    // Los miembros y las rifas solo los ve quien está dentro.
    const dentro = detalle.mi_estado === 'activo';
    const [miembros, rifas] = dentro
      ? await Promise.all([
          llamar('GET /grupos/{ident}/miembros', { ruta: { ident: id } }).then(S.items),
          llamar('GET /grupos/{ident}/rifas', { ruta: { ident: id } }).then(S.items),
        ])
      : [[], []];
    const grupo = S.grupoDe(detalle, miembros, rifas, enlaceDe, await catalogo, base);
    for (const m of grupo.miembros) aliasDe.set(m.id, m.alias);
    return grupo;
  }

  // ---- Seguimientos --------------------------------------------------------------------------------

  async function listaDePersonas(cual: 'seguidos' | 'seguidores', id?: Id): Promise<Persona[]> {
    const codigo = id ?? (exigirSesion(), (await ctx.yo()).id);
    const clave = cual === 'seguidos' ? 'GET /usuarios/{codigo}/seguidos' : 'GET /usuarios/{codigo}/seguidores';
    try {
      return (await conCursor((consulta) => llamar(clave, { ruta: { codigo }, consulta }))).map(persona);
    } catch (e) {
      // Quien no muestra su lista: vacía, no es una falla de la pantalla.
      if (codigoDe(e) === 'LISTA_PRIVADA') return [];
      throw e;
    }
  }

  const motivosPorTipo = new Map<string, Promise<{ codigo: string; texto: string }[]>>();
  function motivos(objeto: ObjetoReporte) {
    const tipo = S.objetoReporteApi(objeto);
    let r = motivosPorTipo.get(tipo);
    if (!r) {
      r = llamar('GET /reportes/motivos', { consulta: { tipo } }).then((m) =>
        S.items(m).map((x) => ({ codigo: String(S.abierto(x).codigo ?? ''), texto: String(S.abierto(x).texto ?? '') })),
      );
      motivosPorTipo.set(tipo, r);
      r.catch(() => motivosPorTipo.delete(tipo));
    }
    return r;
  }

  async function miAlias(id: Id): Promise<boolean> {
    if (!ctx.haySesion()) return false;
    const yo = await ctx.yo().catch(() => null);
    return yo !== null && (yo.id === id || yo.alias === id);
  }

  return {
    // Descubrir (C17) ------------------------------------------------------------------------------
    // El gusto, «Por qué veo esto» y «No me interesa» están en `./cuenta-comunidad`.

    async descubrir({ municipio } = {}) {
      return (await conCursor((consulta) => llamar('GET /descubrir', { consulta: { ...consulta, ...(municipio ? { municipio } : {}) } }), 3)).map((x) => S.elementoDescubrirDe(x, base));
    },

    async descubrirPagina({ cursor, intereses, municipio, pestana } = {}) {
      const siguiendo = pestana === 'siguiendo';
      if (siguiendo) exigirSesion();
      const mios = siguiendo || ctx.haySesion() ? [] : (intereses ?? []).slice(0, 10);
      const r = S.abierto(await llamar('GET /descubrir', { consulta: { ...(siguiendo ? { pestana } : {}), ...(cursor ? { cursor } : {}), ...(mios.length ? { intereses: mios } : {}), ...(municipio ? { municipio } : {}) } }));
      const siguiente = r.siguiente_cursor;
      return {
        items: S.items(r).map((x) => S.elementoDescubrirDe(x, base)),
        ...(r.hay_mas === true && typeof siguiente === 'string' ? { cursor: siguiente } : {}),
      };
    },

    videoDescubrir: async (id) => S.elementoDescubrirDe(await llamar('GET /videos/{codigo}', { ruta: { codigo: id } }), base),

    async guardarRifa(rifaId, guardada) {
      exigirSesion();
      await llamar(guardada ? 'PUT /rifas/{codigo}/guardada' : 'DELETE /rifas/{codigo}/guardada', { ruta: { codigo: rifaId } });
    },

    async rifasGuardadas() {
      exigirSesion();
      return S.items(await llamar('GET /cuenta/rifas-guardadas')).map(String);
    },

    // Rifadores (C19) y preguntas (C20) --------------------------------------------------------------

    rifador: async (id) => S.rifadorDePerfil(await llamar('GET /rifadores/{codigo}/perfil', { ruta: { codigo: id } }), base),

    async rifasDeRifador(id) {
      const de = (tipo: 'activas' | 'pasadas') =>
        conCursor((consulta) => llamar('GET /rifadores/{codigo}/rifas', { ruta: { codigo: id }, consulta: { ...consulta, tipo } }));
      const [activas, pasadas] = await Promise.all([de('activas'), de('pasadas')]);
      return { activas: activas.map((r) => S.rifaDeTarjetaSocial(r, base)), pasadas: pasadas.map(S.rifaPasadaDe) };
    },

    async videosDeRifador(id) {
      return (await conCursor((consulta) => llamar('GET /rifadores/{codigo}/videos', { ruta: { codigo: id }, consulta }))).map((v) => S.videoDe(v, base));
    },

    entregasDeRifador: async (id) =>
      (await conCursor((consulta) => llamar('GET /rifadores/{codigo}/entregas', { ruta: { codigo: id }, consulta }))).map(S.entregaRifadorDe),

    async seguir(usuarioId, seguir) {
      exigirSesion();
      await llamar(seguir ? 'PUT /seguimientos/{codigo}' : 'DELETE /seguimientos/{codigo}', { ruta: { codigo: usuarioId } });
    },

    async preguntas(rifaId, { filtro = 'recientes', primeras } = {}) {
      const lista = await conCursor((consulta) => llamar('GET /rifas/{codigo}/preguntas', { ruta: { codigo: rifaId }, consulta: { ...consulta, filtro } }), primeras ? 1 : PAGINAS);
      return lista.map((p) => S.preguntaDe(p, rifaId, base));
    },

    async preguntar(rifaId, texto) {
      exigirSesion();
      const r = S.abierto(await llamar('POST /rifas/{codigo}/preguntas', { ruta: { codigo: rifaId }, cuerpo: { texto: texto.trim() } }));
      return S.preguntaDe(r.pregunta ?? r, rifaId, base);
    },

    // Perfiles, privacidad y comunidad (C21 a C23) ------------------------------------------------------

    async perfilComprador(id) {
      const catalogo = ctx.catalogo();
      // Su propia foto va como ruta, igual que la de un grupo: si no la muestra a otros, solo se entrega con su sesión.
      if (await miAlias(id)) return S.perfilCompradorDe(await llamar('GET /cuenta/perfil-social'), '', await catalogo);
      const perfil = S.perfilCompradorDe(await llamar('GET /compradores/{alias}', { ruta: { alias: aliasDe.get(id) ?? id } }), base, await catalogo);
      aliasDe.set(perfil.id, perfil.alias);
      return perfil;
    },

    async privacidad() {
      exigirSesion();
      const [permisos, bloqueados] = await Promise.all([
        llamar('GET /cuenta/privacidad'),
        conCursor((consulta) => llamar('GET /cuenta/bloqueos', { consulta })),
      ]);
      return S.privacidadDe(permisos, { items: bloqueados });
    },

    async guardarPrivacidad(p) {
      exigirSesion();
      await llamar('PUT /cuenta/privacidad', { cuerpo: S.privacidadApi(p) });
    },

    async bloquear(id) {
      exigirSesion();
      await llamar('PUT /bloqueos/{codigo}', { ruta: { codigo: id } });
    },

    async desbloquear(id) {
      exigirSesion();
      await llamar('DELETE /bloqueos/{codigo}', { ruta: { codigo: id } });
    },

    seguidos: (id) => listaDePersonas('seguidos', id),
    seguidores: (id) => listaDePersonas('seguidores', id),

    async amigos() {
      exigirSesion();
      return (await conCursor((consulta) => llamar('GET /cuenta/amigos', { consulta }))).map(persona);
    },

    async comunidad() {
      exigirSesion();
      const r = S.abierto(await llamar('GET /comunidad'));
      for (const p of Array.isArray(r.personas) ? r.personas : []) persona(p);
      return S.comunidadDe(r, base);
    },

    async buscarEnComunidad(texto) {
      exigirSesion();
      const q = texto.trim();
      if (q.length < 3) return { personas: [], grupos: [] };
      const r = S.abierto(await llamar('GET /comunidad/busqueda', { consulta: { q } }));
      for (const p of Array.isArray(r.personas) ? r.personas : []) persona(p);
      const { personas, grupos } = S.comunidadDe(r, base);
      return { personas, grupos };
    },

    // Mensajes (C24 a C27) ---------------------------------------------------------------------------

    async conversaciones() {
      exigirSesion();
      const [vivas, archivadas] = await Promise.all([
        llamar('GET /mensajes/bandeja'),
        llamar('GET /mensajes/bandeja', { consulta: { archivadas: true } }).catch(() => null),
      ]);
      const filas = [...S.items(vivas), ...S.items(archivadas).map((x) => ({ ...S.abierto(x), archivada: true }))];
      // El asistente no es una conversación de la bandeja en la API: la app lo muestra siempre de primero.
      const asistente: Conversacion = {
        id: ASISTENTE,
        tipo: 'asistente',
        nombre: 'Asistente de Clover',
        vistaPrevia: 'Pregúntame por rifas, boletos o garantías.',
        fecha: new Date().toISOString(),
        noLeidos: 0,
        fijada: true,
      };
      return [asistente, ...filas.map((x) => recordarContraparte(S.conversacionDe(x, base)))];
    },

    async conversacion(id) {
      exigirSesion();
      const rifa = CANAL.exec(id)?.[1];
      if (rifa) {
        const canal = S.conversacionDe(await llamar('GET /rifas/{codigo}/canal', { ruta: { codigo: rifa } }), base);
        codigoCanal.set(rifa, canal.id);
        return { ...canal, rifaId: rifa };
      }
      return recordarContraparte(S.conversacionDe(await llamar('GET /conversaciones/{ident}', { ruta: { ident: id } }), base));
    },

    async mensajes(id) {
      if (id === ASISTENTE) {
        if (!ctx.haySesion()) return [];
        const actual = await conversacionAsistente(false);
        if (!actual) return [];
        const r = S.abierto(await llamar('GET /asistente/conversaciones/{conversacion_id}', { ruta: { conversacion_id: actual } }));
        return (Array.isArray(r.mensajes) ? r.mensajes : S.items(r)).map(S.mensajeAsistenteDe);
      }
      if (NUEVA.test(id)) return [];
      exigirSesion();
      const ident = await codigoDeConversacion(id);
      const paginas: Mensaje[][] = [];
      let antes: number | undefined;
      for (let n = 0; n < PAGINAS_MENSAJES; n++) {
        const r = S.abierto(await llamar('GET /conversaciones/{ident}/mensajes', { ruta: { ident }, consulta: { limite: 50, ...(antes !== undefined ? { antes } : {}) } }));
        const visto = typeof r.visto_hasta === 'number' ? r.visto_hasta : undefined;
        paginas.unshift(S.items(r).map((m) => S.mensajeDe(m, id, visto, base)));
        if (r.hay_mas !== true || typeof r.cursor_antes !== 'number') break;
        antes = r.cursor_antes;
      }
      // Abrir la conversación la marca como leída; si falla, los mensajes se ven igual.
      await llamar('POST /conversaciones/{ident}/lectura', { ruta: { ident }, cuerpo: {} }).catch(() => undefined);
      return paginas.flat();
    },

    async enviarMensaje(id, texto, opciones = {}) {
      exigirSesion();
      const adjuntos = await Promise.all((opciones.fotos ?? []).map((f, i) => ctx.referenciaDe(f, 'adjunto_mensaje', `foto-${i + 1}.jpg`)));
      const nueva = NUEVA.exec(id)?.[1];
      const ident = nueva
        ? S.conversacionDe(await llamar('POST /conversaciones', { cuerpo: { usuario_id: nueva } })).id
        : await codigoDeConversacion(id);
      const r = S.abierto(
        await llamar('POST /conversaciones/{ident}/mensajes', {
          ruta: { ident },
          cuerpo: {
            texto: texto.trim(),
            ...(adjuntos.length > 0 ? { adjuntos } : {}),
            ...(opciones.rifaId ? { rifa_codigo: opciones.rifaId } : {}),
            id_cliente: opciones.idCliente ?? idCliente(),
          },
        }),
      );
      return S.mensajeDe(r.mensaje ?? r, nueva ? ident : id);
    },

    async ajustarConversacion(id, ajustes) {
      exigirSesion();
      await llamar('PATCH /conversaciones/{ident}/ajustes', { ruta: { ident: await codigoDeConversacion(id) }, cuerpo: { ...ajustes } });
    },

    async solicitudesMensajes() {
      exigirSesion();
      return S.items(await llamar('GET /mensajes/solicitudes')).map((x) => recordarContraparte(S.solicitudMensajeDe(x, base)));
    },

    async responderSolicitudMensaje(id, aceptar) {
      exigirSesion();
      await llamar(aceptar ? 'POST /mensajes/solicitudes/{ident}/aceptacion' : 'POST /mensajes/solicitudes/{ident}/rechazo', { ruta: { ident: id } });
    },

    // Grupos (C26, C27) --------------------------------------------------------------------------------

    async grupo(id) {
      exigirSesion();
      return grupoCompleto(id);
    },

    async crearGrupo(nombre, invitados, opciones = {}) {
      exigirSesion();
      const foto_ref = opciones.foto ? await ctx.referenciaDe(opciones.foto, 'foto_grupo', 'grupo.jpg') : undefined;
      const r = S.abierto(
        await llamar('POST /grupos', {
          cuerpo: {
            nombre: nombre.trim(),
            invitar: invitados,
            enlace_activo: opciones.enlace !== false,
            ...(foto_ref ? { foto_ref } : {}),
            ...(opciones.descripcion?.trim() ? { descripcion: opciones.descripcion.trim() } : {}),
            ...(opciones.publico ? { publico: true } : {}),
            ...(opciones.categoria ? { categoria: opciones.categoria } : {}),
          },
        }),
      );
      return grupoCompleto(String(r.codigo ?? S.abierto(r.grupo).codigo));
    },

    grupoPorEnlace: async (codigo) => S.grupoResumenDe(await llamar('GET /grupos/enlace/{codigo}', { ruta: { codigo } })),

    async unirseAGrupo(id, enlace) {
      exigirSesion();
      await llamar('POST /grupos/{ident}/union', { ruta: { ident: id }, cuerpo: enlace ? { enlace } : {} });
      try {
        return await grupoCompleto(id);
      } catch (e) {
        // Un grupo privado no se ve hasta que aprueben la solicitud: se muestra lo que dice el enlace.
        if (estadoDe(e) !== 404 || !enlace) throw e;
        const g = S.grupoResumenDe(await llamar('GET /grupos/enlace/{codigo}', { ruta: { codigo: enlace } }));
        return {
          id: g.id || id,
          nombre: g.nombre,
          miembros: [],
          rifas: [],
          enlaceInvitacion: '',
          ...(g.descripcion ? { descripcion: g.descripcion } : {}),
          cantidadMiembros: g.cantidadMiembros,
          estado: g.estado,
        };
      }
    },

    async retirarseDeGrupo(id) {
      exigirSesion();
      const invitado = S.items(await llamar('GET /grupos/invitaciones')).some((x) => S.grupoResumenDe(x).id === id);
      await llamar(invitado ? 'POST /grupos/{ident}/invitacion/rechazo' : 'DELETE /grupos/{ident}/solicitud', { ruta: { ident: id } });
    },

    async invitacionesGrupos() {
      exigirSesion();
      return S.items(await llamar('GET /grupos/invitaciones')).map((x) => ({ ...S.grupoResumenDe(x), estado: 'invitado' as const }));
    },

    async solicitudesGrupo(id) {
      exigirSesion();
      return S.items(await llamar('GET /grupos/{ident}/solicitudes', { ruta: { ident: id } })).map(persona);
    },

    async responderSolicitudGrupo(id, personaId, aceptar) {
      exigirSesion();
      await llamar(aceptar ? 'POST /grupos/{ident}/solicitudes/{persona}/aceptacion' : 'POST /grupos/{ident}/solicitudes/{persona}/rechazo', {
        ruta: { ident: id, persona: personaId },
      });
    },

    async invitarAGrupo(id, personas) {
      exigirSesion();
      await llamar('POST /grupos/{ident}/invitaciones', { ruta: { ident: id }, cuerpo: { usuarios: personas } });
    },

    async quitarMiembro(id, personaId) {
      exigirSesion();
      await llamar('DELETE /grupos/{ident}/miembros/{miembro}', { ruta: { ident: id, miembro: personaId } });
    },

    async salirDeGrupo(id) {
      exigirSesion();
      await llamar('POST /grupos/{ident}/salida', { ruta: { ident: id } });
    },

    async compartirRifaEnGrupo(id, rifaId, nombre) {
      exigirSesion();
      await llamar('POST /grupos/{ident}/rifas', { ruta: { ident: id }, cuerpo: { rifa_codigo: rifaId, id_cliente: nombre ?? idCliente() } });
    },

    // Reportes (C29) -------------------------------------------------------------------------------------

    motivosReporte: (objeto) => motivos(objeto),

    async reportar(reporte) {
      exigirSesion();
      const lista = await motivos(reporte.objeto).catch(() => []);
      const codigo = S.motivoReporteApi(reporte.motivo, lista);
      const texto = lista.find((m) => m.codigo === codigo)?.texto;
      // Un motivo que la API no tiene va como «otro», con lo que eligió la persona al comienzo del detalle.
      const detalle = [reporte.motivo !== codigo && reporte.motivo !== texto ? reporte.motivo : '', reporte.detalle?.trim() ?? ''].filter(Boolean).join('. ');
      const evidencias = await Promise.all((reporte.evidencia ?? []).map((e, i) => ctx.referenciaDe(e, 'evidencia_reporte', `evidencia-${i + 1}.jpg`)));
      const r = S.abierto(
        await llamar('POST /reportes', {
          cuerpo: {
            objeto_tipo: S.objetoReporteApi(reporte.objeto),
            objeto_id: CANAL.test(reporte.objetoId) ? await codigoDeConversacion(reporte.objetoId) : reporte.objetoId,
            motivo_codigo: codigo,
            ...(detalle ? { detalle } : {}),
            ...(evidencias.length > 0 ? { evidencias } : {}),
          },
        }),
      );
      return { id: String(r.codigo ?? '') };
    },

    // Asistente (C30, C31) ---------------------------------------------------------------------------------

    async preguntarAsistente(texto) {
      exigirSesion();
      const enviar = async () => {
        const id = await conversacionAsistente(true);
        return llamar('POST /asistente/conversaciones/{conversacion_id}/mensajes', { ruta: { conversacion_id: id ?? '' }, cuerpo: { texto: texto.trim() } });
      };
      let r: unknown;
      try {
        r = await enviar();
      } catch (e) {
        // La conversación recordada ya no existe (se borró o cambió la cuenta): se empieza otra.
        if (estadoDe(e) !== 404) throw e;
        asistenteId = null;
        r = await enviar();
      }
      const { respuesta, alAzar } = S.respuestaAsistenteDe(S.abierto(r).mensaje ?? r);
      const c = respuesta.confirmacion;
      if (c && alAzar > 0) {
        // «3 al azar»: la confirmación muestra números concretos, los mismos que después se reservan.
        c.numeros = [...c.numeros, ...(await ctx.alAzar(c.rifaId, alAzar, c.numeros))];
      }
      return respuesta;
    },
  };
}
