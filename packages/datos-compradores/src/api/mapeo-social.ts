/**
 * Mapeo de lo social: comunidad, perfiles, mensajes, grupos, reportes, Descubrir y asistente.
 * Funciones puras. El backend publica estas respuestas como objetos libres (sin esquema en el OpenAPI): la forma
 * sale de `docs/api/CAMBIOS.md` y de lo que responde el servidor, y se lee con tolerancia.
 *
 * Ids: personas «US-…», conversaciones y grupos «CV-…», videos «VD-…», preguntas «PR-…».
 */
import type {
  AccionAsistente,
  CatalogoCategorias,
  Categoria,
  Comunidad,
  Conversacion,
  DocumentoDescarga,
  EntregaRifador,
  EstadoEnGrupo,
  Grupo,
  GrupoResumen,
  Id,
  Mensaje,
  ObjetoReporte,
  PerfilComprador,
  Persona,
  Pregunta,
  Privacidad,
  RespuestaAsistente,
  Rifa,
  RifaPasada,
  Rifador,
  Video,
  Visibilidad,
} from '../tipos';
import type { ElementoDescubrir } from '../repositorio';
import { cifrasDe } from '../logica/formato';
import { reglaSorteo } from '../logica/reserva';
import { categoriaDe, estadoRifaDe, fechaApi, grupoNombreDe, inicialesDe, loteriaDe, lugarVentaDe, pesosDe, premiosDe } from './mapeo';

type Abierto = Record<string, unknown>;
export const abierto = (x: unknown): Abierto => (typeof x === 'object' && x !== null ? (x as Abierto) : {});
export const texto = (x: unknown): string | undefined => (typeof x === 'string' && x.trim() !== '' ? x : undefined);
export const entero = (x: unknown): number | undefined => (typeof x === 'number' && Number.isFinite(x) ? x : undefined);
export const lista = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
/** `items` de una respuesta con lista. */
export const items = (r: unknown): unknown[] => lista(abierto(r).items);
/** Una lista suelta o dentro de `{items}`; `undefined` si no viene (la persona no lo muestra). */
const listaOpcional = (x: unknown): unknown[] | undefined => (Array.isArray(x) ? x : Array.isArray(abierto(x).items) ? items(x) : undefined);

/** Ruta de la API («/rifas/RF-00142/portada») → dirección completa. */
export const urlDeRuta = (base: string, ruta: unknown): string | undefined => {
  const r = texto(ruta);
  return r ? (/^https?:/.test(r) ? r : `${base}${r}`) : undefined;
};

// ---- Personas ------------------------------------------------------------------------------------

export function personaDe(x: unknown, base: string): Persona {
  const o = abierto(x);
  const foto = urlDeRuta(base, o.foto_url);
  const razon = texto(o.razon);
  const alias = texto(o.alias);
  const ciudad = texto(o.ciudad);
  return {
    id: texto(o.codigo) ?? texto(o.id) ?? '',
    nombre: texto(o.nombre) ?? alias ?? '',
    tipo: o.tipo === 'rifador' || o.es_rifador === true ? 'rifador' : 'comprador',
    ...(alias ? { alias } : {}),
    ...(ciudad ? { ciudad } : {}),
    ...(o.verificado === true ? { verificado: true } : {}),
    ...(foto ? { foto } : {}),
    ...(typeof o.lo_sigo === 'boolean' ? { loSigo: o.lo_sigo } : {}),
    ...(typeof o.me_sigue === 'boolean' ? { meSigue: o.me_sigue } : {}),
    ...(typeof o.es_amigo === 'boolean' ? { esAmigo: o.es_amigo } : {}),
    ...(o.es_yo === true ? { esYo: true } : {}),
    ...(razon ? { motivo: razon } : {}),
    ...(texto(abierto(o.rifa).codigo) ? { rifaEnComun: { id: texto(abierto(o.rifa).codigo) as string, nombre: texto(abierto(o.rifa).nombre_premio) ?? razon ?? '' } } : {}),
  };
}

const estadoEnGrupo = (miEstado: unknown, tambien?: unknown): EstadoEnGrupo =>
  miEstado === 'activo' || tambien === true ? 'miembro' : miEstado === 'solicitado' ? 'solicitado' : miEstado === 'invitado' ? 'invitado' : 'fuera';

/** Grupo de la comunidad, de un enlace (`grupo_id`, `ya_eres_miembro`) o de una invitación (`invitado_por`). */
export function grupoResumenDe(x: unknown): GrupoResumen {
  const o = abierto(x);
  const descripcion = texto(o.descripcion);
  const categoria = texto(abierto(o.categoria).nombre) ?? texto(o.categoria) ?? texto(abierto(o.tema).nombre) ?? texto(o.tema);
  const invitadoPor = texto(abierto(o.invitado_por).nombre) ?? texto(o.invitado_por);
  const reglas = texto(o.reglas);
  const foto = texto(o.foto_url);
  const estado: EstadoEnGrupo =
    o.ya_eres_miembro === true
      ? 'miembro'
      : o.solicitud_enviada === true
        ? 'solicitado'
        : invitadoPor || o.invitado_en || o.entra_directo === true
          ? 'invitado'
          : estadoEnGrupo(o.mi_estado, o.tu_tambien);
  return {
    id: texto(o.codigo) ?? '',
    nombre: texto(o.nombre) ?? '',
    ...(descripcion ? { descripcion } : {}),
    cantidadMiembros: entero(o.miembros) ?? 0,
    ...(categoria ? { categoria } : {}),
    ...(typeof o.publico === 'boolean' ? { publico: o.publico } : {}),
    ...(reglas ? { reglas } : {}),
    estado,
    ...(foto ? { foto } : {}),
    ...(invitadoPor ? { invitadoPor } : {}),
  };
}

export function comunidadDe(r: unknown, base: string): Comunidad {
  const o = abierto(r);
  const personasVacio = texto(o.personas_vacio);
  const gruposVacio = texto(o.grupos_vacio);
  const nota = texto(o.personas_nota);
  return {
    personas: lista(o.personas).map((p) => personaDe(p, base)),
    grupos: lista(o.grupos).map(grupoResumenDe),
    ...(personasVacio ? { personasVacio } : {}),
    ...(gruposVacio ? { gruposVacio } : {}),
    ...(nota ? { nota } : {}),
  };
}

const interesesDe = (x: unknown, catalogo: CatalogoCategorias | null): Categoria[] =>
  [
    ...new Set(
      lista(x)
        .map((i) => texto(i) ?? texto(abierto(i).codigo) ?? texto(abierto(i).nombre))
        .filter((i): i is string => i !== undefined)
        .map((i) => grupoNombreDe(catalogo, i) ?? categoriaDe(i)),
    ),
  ] as Categoria[];

/** Lo que acompaña a un grupo o a una rifa en el perfil de una persona. */
function deLista(x: unknown): { miembros?: number; tuTambien?: boolean; fechaSorteo?: string } {
  const o = abierto(x);
  const miembros = entero(o.miembros);
  const sorteo = texto(o.fecha_sorteo);
  return { ...(miembros !== undefined ? { miembros } : {}), ...(o.tu_tambien === true ? { tuTambien: true } : {}), ...(sorteo ? { fechaSorteo: fechaApi(sorteo) } : {}) };
}

/** `GET /compradores/{alias}` o `GET /cuenta/perfil-social`. Lo que la persona no muestra (null) no viene. */
export function perfilCompradorDe(r: unknown, base: string, catalogo: CatalogoCategorias | null): PerfilComprador {
  const o = abierto(r);
  const alias = texto(o.alias) ?? texto(o.nombre) ?? '';
  const ciudad = texto(o.ciudad);
  const foto = urlDeRuta(base, o.foto_url);
  const nota = o.como_escribirle === 'solicitud' ? 'Tu primer mensaje le llega como solicitud.' : texto(o.texto_no_escribe);
  const seguidores = entero(o.seguidores) ?? entero(abierto(o.cifras).seguidores);
  const intereses = listaOpcional(o.intereses);
  const siguiendo = listaOpcional(o.siguiendo) ?? listaOpcional(abierto(o.siguiendo).primeros);
  const premios = listaOpcional(o.premios);
  const grupos = listaOpcional(o.grupos);
  const rifas = listaOpcional(o.rifas);
  const nombrados = (x: unknown[]) =>
    x.map((g) => ({ id: texto(abierto(g).codigo) ?? texto(abierto(g).rifa_codigo) ?? '', nombre: texto(abierto(g).nombre) ?? texto(abierto(g).nombre_premio) ?? texto(abierto(g).titulo) ?? '' }));
  return {
    id: texto(o.codigo) ?? texto(o.id) ?? '',
    alias,
    iniciales: texto(o.iniciales) ?? inicialesDe(alias.replace(/[._]/g, ' ')),
    ...(ciudad ? { ciudad } : {}),
    ...(intereses ? { intereses: interesesDe(intereses, catalogo) } : {}),
    ...(siguiendo ? { siguiendo: siguiendo.map((s) => texto(s) ?? texto(abierto(s).nombre) ?? '').filter(Boolean) } : {}),
    ...(premios
      ? {
          premios: premios.map((p) => {
            const q = abierto(p);
            return { rifa: texto(q.nombre_premio) ?? texto(q.rifa) ?? texto(q.nombre) ?? '', fecha: fechaApi(texto(q.ganada_en) ?? texto(q.fecha_sorteo) ?? texto(q.fecha)) };
          }),
        }
      : {}),
    // Con «solicitud», `puede_escribirle` viene en falso: sí se le escribe, pero decide si la acepta.
    aceptaMensajes: o.como_escribirle ? o.como_escribirle !== 'no' : o.puede_escribirle !== false,
    ...(nota ? { notaMensajes: nota } : {}),
    ...(seguidores !== undefined ? { seguidores } : {}),
    ...(typeof o.lo_sigo === 'boolean' ? { loSigo: o.lo_sigo } : {}),
    ...(typeof o.me_sigue === 'boolean' ? { meSigue: o.me_sigue } : {}),
    ...(typeof o.es_amigo === 'boolean' ? { esAmigo: o.es_amigo } : {}),
    ...(o.es_rifador === true ? { esRifador: true } : {}),
    ...(typeof o.bloqueado_por_mi === 'boolean' ? { bloqueadoPorMi: o.bloqueado_por_mi } : {}),
    ...(foto ? { foto } : {}),
    ...(grupos ? { grupos: nombrados(grupos).map((g, i) => {
            const suFoto = texto(abierto(grupos[i]).foto_url);
            return { ...g, ...deLista(grupos[i]), ...(suFoto ? { foto: suFoto } : {}) };
          }) } : {}),
    ...(rifas ? { rifas: nombrados(rifas).map((g, i) => ({ ...g, ...deLista(rifas[i]) })) } : {}),
    ...(entero(o.en_clover_desde) !== undefined ? { enCloverDesde: entero(o.en_clover_desde) as number } : {}),
    ...(texto(abierto(o.en_comun).texto) ? { enComun: texto(abierto(o.en_comun).texto) as string } : {}),
  };
}

const VISIBILIDADES: readonly Visibilidad[] = ['todos', 'seguidos', 'nadie'];

/** `perfilVisible` no existe en la API: el perfil siempre se puede abrir y cada dato tiene su permiso. */
export function privacidadDe(r: unknown, bloqueos: unknown): Privacidad {
  const o = abierto(r);
  const si = (clave: string) => o[clave] === true;
  return {
    perfilVisible: 'todos',
    mostrarFoto: si('mostrar_foto'),
    mostrarIntereses: si('mostrar_intereses'),
    mostrarPremios: si('mostrar_premios'),
    mostrarSiguiendo: si('mostrar_siguiendo'),
    mostrarCiudad: si('mostrar_ciudad'),
    mostrarGrupos: si('mostrar_grupos'),
    mostrarRifas: si('mostrar_rifas'),
    quienPuedeEscribir: VISIBILIDADES.find((v) => v === o.quien_escribe) ?? 'nadie',
    bloqueados: items(bloqueos).map((b) => {
      const p = abierto(b);
      const desde = texto(p.desde_texto);
      return { id: texto(p.codigo) ?? texto(p.id) ?? '', alias: texto(p.alias) ?? texto(p.nombre) ?? '', ...(desde ? { desde } : {}) };
    }),
  };
}

export function privacidadApi(p: Privacidad): Record<string, boolean | string> {
  return {
    mostrar_foto: p.mostrarFoto,
    mostrar_intereses: p.mostrarIntereses,
    mostrar_premios: p.mostrarPremios,
    mostrar_siguiendo: p.mostrarSiguiendo,
    ...(p.mostrarCiudad !== undefined ? { mostrar_ciudad: p.mostrarCiudad } : {}),
    ...(p.mostrarGrupos !== undefined ? { mostrar_grupos: p.mostrarGrupos } : {}),
    ...(p.mostrarRifas !== undefined ? { mostrar_rifas: p.mostrarRifas } : {}),
    quien_escribe: p.quienPuedeEscribir,
  };
}

// ---- Rifador, sus rifas y Descubrir -----------------------------------------------------------------

const cumplimientoDe = (x: unknown): { cuantos: number; total: number } | undefined => {
  const o = abierto(x);
  const [cuantos, total] = [entero(o.cuantos), entero(o.total)];
  return cuantos !== undefined && total ? { cuantos, total } : undefined;
};

/** `GET /rifadores/{codigo}/perfil`. */
export function rifadorDePerfil(r: unknown, base = ''): Rifador {
  const o = abierto(r);
  const foto = urlDeRuta(base, o.foto_url);
  const nombre = texto(o.nombre_publico) ?? texto(o.nombre) ?? '';
  const aTiempo = cumplimientoDe(o.entregas_a_tiempo);
  const resueltos = cumplimientoDe(o.reclamos_resueltos);
  return {
    id: texto(o.codigo) ?? '',
    nombre,
    alias: nombre,
    iniciales: inicialesDe(nombre),
    ...(foto ? { foto } : {}),
    ciudad: texto(o.ciudad) ?? '',
    verificado: o.verificado === true,
    enCloverDesde: texto(o.en_clover_desde) ?? '',
    descripcion: texto(o.descripcion) ?? '',
    rifasRealizadas: entero(o.rifas_realizadas) ?? 0,
    premiosEntregados: entero(o.premios_entregados) ?? 0,
    ...(aTiempo ? { entregasATiempo: aTiempo } : {}),
    ...(resueltos ? { reclamosResueltos: resueltos } : {}),
    seguidores: entero(o.seguidores) ?? 0,
    ...(o.lo_sigo === true ? { loSigo: true } : {}),
  };
}

/** Tarjeta de Descubrir, del perfil del rifador o de los guardados → rifa (sin reglas ni descripción: van en la ficha). */
export function rifaDeTarjetaSocial(x: unknown, base: string, rifador?: { nombre?: string; verificado?: boolean }): Rifa {
  const o = abierto(x);
  const cantidad = entero(o.cantidad_boletos) ?? 0;
  const completa = /^5 garant/i.test(texto(o.sello) ?? '');
  const autorizacion = completa ? (texto(o.autorizacion) ?? '') : '';
  const portada = urlDeRuta(base, o.foto_url);
  const lugar = lugarVentaDe(o.lugar);
  const minima = entero(o.compra_minima);
  const pagoMinimo = entero(o.pago_minimo);
  const grupo = texto(o.categoria_grupo);
  const categoria = categoriaDe(texto(o.categoria));
  return {
    id: texto(o.codigo) ?? '',
    nombre: texto(o.nombre_premio) ?? '',
    categoria,
    ...(texto(o.categoria) ? { categoriaCodigo: texto(o.categoria) as string } : {}),
    ...(grupo ? { grupo } : {}),
    descripcion: '',
    valorPremio: pesosDe(entero(o.valor_premio)),
    precioBoleto: pesosDe(entero(o.precio_boleto)),
    cantidadBoletos: cantidad,
    cifras: cifrasDe(cantidad),
    reglaSorteo: reglaSorteo(cantidad),
    vendidos: entero(o.vendidos) ?? 0,
    reservados: Math.max(0, cantidad - (entero(o.vendidos) ?? 0) - (entero(o.disponibles) ?? cantidad)),
    loteria: loteriaDe(texto(o.loteria)),
    fechaSorteo: fechaApi(texto(o.fecha_sorteo)),
    cierreVentas: fechaApi(texto(o.cierre_ventas_en)),
    estado: estadoRifaDe(texto(o.estado) ?? 'en_venta'),
    rifadorId: texto(o.rifador_codigo) ?? '',
    ...(rifador?.nombre ? { rifadorNombre: rifador.nombre } : {}),
    ...(rifador?.verificado !== undefined ? { rifadorVerificado: rifador.verificado } : {}),
    garantias: {
      rifadorVerificado: rifador?.verificado ?? true,
      premioVerificado: true,
      autorizacion,
      poliza: '',
      polizaVigente: completa,
      derechos: '',
      derechosPagados: completa,
    },
    nivel: completa && autorizacion ? 'cinco' : 'verificada',
    ...(portada ? { portada } : {}),
    reglas: [],
    preguntas: 0,
    ...(o.es_combo === true ? { esCombo: true, premios: premiosDe(o.premios, base) } : {}),
    ...(minima !== undefined && minima > 1 ? { compraMinima: minima, ...(pagoMinimo ? { pagoMinimo } : {}) } : {}),
    ...(lugar ? { lugar } : {}),
    ...(typeof o.puede_comprar_aqui === 'boolean' ? { puedeComprarAqui: o.puede_comprar_aqui } : {}),
  };
}

export function rifaPasadaDe(x: unknown): RifaPasada {
  const o = abierto(x);
  return {
    id: texto(o.codigo) ?? '',
    nombre: texto(o.nombre_premio) ?? '',
    fechaSorteo: fechaApi(texto(o.fecha_sorteo)),
    loteria: loteriaDe(texto(o.loteria)),
    numeroGanador: texto(o.numero_ganador) ?? '',
    premioEntregado: o.estado === 'premio_entregado' || o.etiqueta === 'Premio entregado',
  };
}

export function entregaRifadorDe(x: unknown): EntregaRifador {
  const o = abierto(x);
  const ciudad = texto(o.ciudad);
  return {
    rifaId: texto(o.rifa_codigo) ?? '',
    premio: texto(o.nombre_premio) ?? '',
    numeroGanador: texto(o.boleto_ganador) ?? '',
    fechaSorteo: fechaApi(texto(o.fecha_sorteo)),
    entregadoEn: fechaApi(texto(o.entregada_en)),
    ...(ciudad ? { ciudad } : {}),
  };
}

export function videoDe(x: unknown, base: string): Video {
  const o = abierto(x);
  const fuente = urlDeRuta(base, o.url_contenido);
  const premios = (listaOpcional(o.premios_en_video) ?? []).flatMap((p) => {
    const [premioId, desde, hasta] = [texto(abierto(p).premio_id), entero(abierto(p).desde), entero(abierto(p).hasta)];
    return premioId && desde !== undefined && hasta !== undefined ? [{ premioId, desde, hasta }] : [];
  });
  return {
    id: texto(o.codigo) ?? '',
    rifaId: texto(abierto(o.rifa).codigo) ?? texto(o.rifa_codigo) ?? '',
    titulo: texto(o.texto) ?? texto(abierto(o.rifa).nombre_premio) ?? '',
    vistas: entero(o.vistas) ?? 0,
    duracion: entero(o.duracion_segundos) ?? 0,
    ...(fuente ? { fuente } : {}),
    ...(premios.length ? { premios } : {}),
  };
}

export function elementoDescubrirDe(x: unknown, base: string): ElementoDescubrir {
  const o = abierto(x);
  const r = abierto(o.rifador);
  const rifador: Rifador = { ...rifadorDePerfil(r, base) };
  return {
    video: videoDe(x, base),
    rifa: rifaDeTarjetaSocial(o.rifa, base, { nombre: rifador.nombre, verificado: rifador.verificado }),
    rifador,
    siguiendo: r.lo_sigo === true,
    guardada: o.guardado === true,
  };
}

export function preguntaDe(x: unknown, rifaId: Id, base = ''): Pregunta {
  const o = abierto(x);
  const respuesta = abierto(o.respuesta);
  const textoRespuesta = texto(respuesta.texto) ?? texto(o.respuesta);
  const [foto, suFoto] = [urlDeRuta(base, o.autor_foto_url), urlDeRuta(base, respuesta.foto_url)];
  return {
    id: texto(o.codigo) ?? texto(o.id) ?? '',
    rifaId,
    alias: texto(o.alias) ?? '',
    ...(foto ? { foto } : {}),
    fecha: fechaApi(texto(o.creada_en)),
    texto: texto(o.texto) ?? '',
    ...(o.oculta === true ? { oculta: true } : {}),
    ...(textoRespuesta
      ? {
          respuesta: {
            ...(suFoto ? { foto: suFoto } : {}),
            fecha: fechaApi(texto(respuesta.creada_en) ?? texto(respuesta.respondida_en) ?? texto(o.respondida_en) ?? texto(o.creada_en)),
            texto: textoRespuesta,
            automatica: respuesta.automatica === true,
          },
        }
      : {}),
  };
}

// ---- Mensajes --------------------------------------------------------------------------------------

/** Por qué no puede escribir (`razon` de la API), en palabras. */
const RAZONES: Record<string, string> = {
  canal_cerrado: 'Este canal está cerrado. Puedes seguir leyéndolo.',
  canal_solo_lectura: 'Este canal es de solo lectura: solo publica el rifador.',
  ya_no_eres_miembro: 'Ya no eres parte de este grupo.',
  no_eres_miembro: 'Para escribir, primero entra al grupo.',
  invitacion_pendiente: 'Acepta la invitación para escribir.',
  grupo_en_revision: 'Este grupo está en revisión. Por ahora no se pueden enviar mensajes.',
  cerrada: 'Esta conversación está cerrada.',
  suspendido: 'Por ahora no puedes enviar mensajes.',
  expulsado: 'No puedes enviar mensajes.',
  solicitud_pendiente: 'Le llegó como solicitud. Podrás seguir escribiendo cuando la acepte.',
  no_disponible: 'No puedes enviar mensajes en esta conversación.',
};

const TIPOS_CONVERSACION: Record<string, Conversacion['tipo']> = { directa: 'comprador', rifador: 'rifador', grupo: 'grupo', canal: 'canal' };

/** Fila de la bandeja o detalle de `GET /conversaciones/{id}` → conversación. */
export function conversacionDe(x: unknown, base = ''): Conversacion {
  const o = abierto(x);
  const contraparte = abierto(o.contraparte);
  const rifa = abierto(o.rifa);
  const solicitud = abierto(o.solicitud);
  const razon = texto(o.razon);
  const rifaId = texto(rifa.codigo);
  const contraparteId = texto(contraparte.codigo);
  const miembros = entero(o.miembros);
  const tipo = TIPOS_CONVERSACION[texto(o.tipo) ?? ''] ?? 'comprador';
  const foto = tipo === 'grupo' ? texto(o.foto_url) : tipo === 'canal' ? undefined : urlDeRuta(base, o.foto_url ?? contraparte.foto_url);
  return {
    id: texto(o.codigo) ?? texto(o.id) ?? '',
    tipo,
    nombre: texto(o.nombre) ?? texto(contraparte.nombre) ?? texto(rifa.titulo) ?? '',
    ...(o.verificado === true || contraparte.verificado === true ? { verificado: true } : {}),
    vistaPrevia: (texto(o.vista_previa) ?? '').replace(/^Tú: Compartió /, 'Compartiste '),
    fecha: fechaApi(texto(o.ultimo_mensaje_en) ?? texto(o.creada_en)),
    noLeidos: entero(o.no_leidos) ?? 0,
    ...(o.silenciada === true ? { silenciada: true } : {}),
    ...(o.archivada === true ? { archivada: true } : {}),
    ...(rifaId ? { rifaId } : {}),
    ...(foto ? { foto } : {}),
    ...(miembros !== undefined ? { miembros } : {}),
    ...(contraparteId ? { contraparteId } : {}),
    ...(razon === 'no_disponible' ? { bloqueada: true } : {}),
    ...(razon && o.puede_escribir === false ? { noPuedeEscribir: RAZONES[razon] ?? 'No puedes enviar mensajes en esta conversación.' } : {}),
    ...(solicitud.estado === 'pendiente' ? { solicitud: solicitud.soy_quien_recibe === true ? ('recibida' as const) : ('enviada' as const) } : {}),
  };
}

/** Solicitud de mensaje que llegó (`GET /mensajes/solicitudes`). */
export function solicitudMensajeDe(x: unknown, base = ''): Conversacion {
  const o = abierto(x);
  const de = abierto(o.de);
  const contraparteId = texto(de.codigo);
  const foto = urlDeRuta(base, de.foto_url);
  return {
    id: texto(o.codigo) ?? '',
    tipo: 'comprador',
    nombre: texto(de.nombre) ?? '',
    ...(foto ? { foto } : {}),
    vistaPrevia: texto(abierto(o.mensaje).texto) ?? '',
    fecha: fechaApi(texto(o.enviada_en)),
    noLeidos: 1,
    ...(contraparteId ? { contraparteId } : {}),
    solicitud: 'recibida',
  };
}

export function mensajeDe(x: unknown, conversacionId: Id, vistoHasta?: number, base = ''): Mensaje {
  const o = abierto(x);
  const autor = abierto(o.autor);
  const mio = autor.es_yo === true;
  const deClover = autor.tipo === 'clover';
  const rifaId = texto(abierto(o.rifa).codigo);
  const ocultos = [
    ...new Set(lista(o.fragmentos).map((f) => abierto(f).tipo).filter((t): t is 'telefono' | 'enlace_pago' => t === 'telefono' || t === 'enlace_pago')),
  ];
  const nombre = texto(abierto(o.en_nombre_de).nombre) ?? texto(autor.nombre);
  const fotoAutor = mio ? undefined : urlDeRuta(base, abierto(o.en_nombre_de).nombre ? undefined : autor.foto_url);
  const titulo = texto(o.titulo);
  const video = texto(abierto(o.datos).video_codigo) ?? texto(abierto(o.datos).video);
  const fotos = lista(o.adjuntos).flatMap((a) => texto(abierto(a).url) ?? []);
  // Lo que no está publicado solo le llega a quien lo subió, con su estado; a los demás, cuántas esperan.
  const estadoFotos: Record<string, string> = {};
  for (const a of lista(o.adjuntos)) {
    const url = texto(abierto(a).url);
    const suEstado = texto(abierto(a).estado_texto);
    if (url && suEstado && abierto(a).estado !== 'publicada') estadoFotos[url] = suEstado;
  }
  const enRevision = entero(o.fotos_en_revision) ?? 0;
  const secuencia = entero(o.secuencia) ?? 0;
  const idCliente = texto(o.id_cliente);
  return {
    id: texto(o.id) ?? '',
    ...(mio && idCliente ? { idCliente } : {}),
    conversacionId,
    autor: mio ? 'yo' : deClover ? 'sistema' : 'otro',
    ...(nombre && !mio ? { nombreAutor: nombre } : {}),
    ...(fotoAutor ? { fotoAutor } : {}),
    fecha: fechaApi(texto(o.enviado_en)),
    // `dato_clover` es una publicación de Clover en el canal: autor «sistema» con tarjeta de texto.
    tipo: o.tipo === 'rifa' && rifaId ? 'rifa' : o.tipo === 'sistema' ? 'sistema' : 'texto',
    // El servidor escribe «Creaste el grupo. Invitaste a…» para todo el mundo: quien no lo creó también lo lee.
    texto: abierto(o.datos).evento === 'grupo_creado' ? 'Se creó el grupo.' : (texto(o.texto) ?? ''),
    ...(rifaId ? { rifaId } : {}),
    ...(fotos.length > 0 ? { fotos } : {}),
    ...(Object.keys(estadoFotos).length > 0 ? { estadoFotos } : {}),
    ...(enRevision > 0 && fotos.length === 0 ? { fotosEnRevision: enRevision } : {}),
    ...(ocultos.length > 0 ? { ocultos } : {}),
    ...(mio ? { estado: vistoHasta !== undefined && secuencia <= vistoHasta ? ('visto' as const) : ('enviado' as const) } : {}),
    ...(titulo ? { titulo } : {}),
    ...(video ? { videoId: video } : {}),
  };
}

// ---- Grupos ----------------------------------------------------------------------------------------

const ADMINISTRA = new Set(['creador', 'administrador']);

/** Detalle del grupo con sus miembros y rifas (vacíos para quien no es miembro). `origen`: dominio de los enlaces. */
export function grupoDe(detalle: unknown, miembros: readonly unknown[], rifas: readonly unknown[], enlaceDe: (url: string) => string, catalogo: CatalogoCategorias | null = null, base = ''): Grupo {
  const o = abierto(detalle);
  const url = texto(abierto(o.enlace).url);
  const descripcion = texto(o.descripcion);
  const codigoCategoria = texto(o.categoria);
  const categoria = texto(abierto(o.categoria).nombre) ?? grupoNombreDe(catalogo, codigoCategoria ?? '') ?? codigoCategoria;
  const cuantos = entero(o.miembros);
  const foto = texto(o.foto_url);
  const fotoEnRevision = texto(abierto(o.foto_en_revision).estado_texto);
  const reglas = texto(o.reglas);
  const pendientes = entero(o.solicitudes_pendientes);
  const compartidas: Record<Id, string> = {};
  for (const r of rifas) {
    const id = texto(abierto(r).codigo);
    const quien = texto(abierto(abierto(r).compartida_por).nombre) ?? texto(abierto(r).compartida_por);
    if (id && quien) compartidas[id] = quien;
  }
  return {
    id: texto(o.codigo) ?? '',
    nombre: texto(o.nombre) ?? '',
    ...(foto ? { foto } : {}),
    ...(fotoEnRevision ? { fotoEnRevision } : {}),
    miembros: miembros.map((m) => {
      const p = abierto(m);
      const suFoto = urlDeRuta(base, p.foto_url);
      return { ...(suFoto ? { foto: suFoto } : {}), id: texto(p.codigo) ?? texto(p.id) ?? '', alias: texto(p.alias) ?? texto(p.nombre) ?? '', ...(ADMINISTRA.has(String(p.rol)) ? { admin: true } : {}) };
    }),
    rifas: rifas.map((r) => texto(abierto(r).codigo)).filter((r): r is string => r !== undefined),
    ...(Object.keys(compartidas).length > 0 ? { compartidasPor: compartidas } : {}),
    enlaceInvitacion: url ? enlaceDe(url) : '',
    ...(descripcion ? { descripcion } : {}),
    ...(typeof o.publico === 'boolean' ? { publico: o.publico } : {}),
    ...(categoria ? { categoria } : {}),
    ...(cuantos !== undefined ? { cantidadMiembros: cuantos } : {}),
    ...(reglas ? { reglas } : {}),
    estado: estadoEnGrupo(o.mi_estado),
    soyAdmin: o.mi_estado === 'activo' && ADMINISTRA.has(String(o.mi_rol)),
    ...(pendientes !== undefined ? { solicitudesPendientes: pendientes } : {}),
  };
}

// ---- Reportes ----------------------------------------------------------------------------------------

/** Objeto del dominio → `objeto_tipo` de la API (los nombres coinciden). */
export const objetoReporteApi = (objeto: ObjetoReporte): string => objeto;

const comparable = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, '')
    .trim();

/** Textos de las pantallas que no son iguales a los del servidor. */
const MOTIVO_POR_PALABRA: [RegExp, string][] = [
  [/por fuera|consigna|nequi|enlace de pago/, 'pago_por_fuera'],
  [/enganos|falsa sobre|no coincide/, 'enganoso'],
  [/estafa|fraude|rifa falsa|no son reales/, 'estafa'],
  [/acoso|insult|amenaz|ofens/, 'acoso'],
  [/sexual|violen/, 'sexual_violento'],
  [/menor/, 'menores'],
  [/suplant|hace pasar/, 'suplantacion'],
  [/telefono|contacto|datos personales/, 'datos_contacto'],
  [/spam|publicidad|repetid/, 'spam'],
];

/** Texto o código del motivo → código de la API. Lo que no se reconoce va como «otro», con su texto en el detalle. */
export function motivoReporteApi(motivo: string, motivos: readonly { codigo: string; texto: string }[]): string {
  const m = comparable(motivo);
  const exacto = motivos.find((x) => x.codigo === motivo.trim() || comparable(x.texto) === m);
  if (exacto) return exacto.codigo;
  const porPalabra = MOTIVO_POR_PALABRA.find(([patron]) => patron.test(m))?.[1];
  return porPalabra && motivos.some((x) => x.codigo === porPalabra) ? porPalabra : 'otro';
}

// ---- Asistente ----------------------------------------------------------------------------------------

const DESTINOS: Record<string, AccionAsistente['destino']> = {
  rifa: 'rifa',
  comprobantes: 'comprobantes',
  boletos: 'boletos',
  boleto: 'boleto',
  premio: 'premio',
  completar_cuenta: 'completar_cuenta',
  registro_jugador: 'completar_cuenta',
  control: 'control',
};

/** Números al azar que pide un resumen de compra («Al azar»: «3 números»). */
function azarDe(bloque: Abierto): number {
  const fila = lista(bloque.filas).map(abierto).find((f) => f.etiqueta === 'Al azar');
  return Number(/\d+/.exec(texto(fila?.valor) ?? '')?.[0] ?? 0);
}

export interface RespuestaAsistenteApi {
  respuesta: RespuestaAsistente;
  /** Números que faltan por elegir al azar para la confirmación (el repositorio los propone antes de mostrarla). */
  alAzar: number;
}

/** Mensaje del asistente (texto y bloques) → respuesta del dominio. */
export function respuestaAsistenteDe(m: unknown): RespuestaAsistenteApi {
  const o = abierto(m);
  const respuesta: RespuestaAsistente = { texto: texto(o.texto) ?? '' };
  const rifas: Id[] = [];
  const boletos: Id[] = [];
  const acciones: AccionAsistente[] = [];
  const sugerencias = lista(o.sugerencias).map((s) => texto(s) ?? texto(abierto(s).texto)).filter((s): s is string => s !== undefined);
  let alAzar = 0;
  for (const b of lista(o.bloques).map(abierto)) {
    const codigo = texto(b.codigo);
    switch (b.tipo) {
      case 'tarjeta_rifa':
        if (codigo) rifas.push(codigo);
        continue; // La tarjeta ya lleva a la rifa y a sus números.
      case 'garantias':
        if (codigo) respuesta.garantiasDe = codigo;
        break;
      case 'boletos':
        for (const x of lista(b.boletos)) {
          const id = texto(abierto(x).boleto_id);
          if (id) boletos.push(id);
        }
        break;
      case 'resumen_compra': {
        const rifaId = texto(b.rifa_codigo);
        alAzar = azarDe(b);
        if (rifaId) {
          respuesta.confirmacion = {
            pregunta: texto(b.pregunta) ?? '¿Los reservo?',
            accion: 'reservar',
            rifaId,
            numeros: lista(b.numeros_texto).filter((n): n is string => typeof n === 'string'),
          };
        }
        break;
      }
      case 'lugar_de_venta': {
        const ciudad = texto(abierto(b.tu_lugar).municipio_nombre);
        if (codigo) respuesta.porLugar = { rifaId: codigo, ...(ciudad ? { ciudad } : {}) };
        break; // «Ver rifas de {ciudad}» lo pinta la app con `porLugar`; «Ver la rifa» es una acción normal.
      }
      case 'opciones':
        for (const x of lista(b.opciones).map(abierto)) {
          const t = texto(x.texto);
          // «Tomar una pausa» y «Ver Tu control» son botones; lo demás se responde escribiendo.
          if (x.destino === 'control_pausa') respuesta.ayudaJuego = { linea: texto(b.linea) ?? '106' };
          else if (x.destino !== 'control' && t) sugerencias.push(t);
        }
        break;
      default: {
        const t = texto(b.texto);
        if (t && t !== respuesta.texto) respuesta.textoFinal = respuesta.textoFinal ? `${respuesta.textoFinal}\n${t}` : t;
      }
    }
    for (const a of lista(b.acciones).map(abierto)) {
      const destino = DESTINOS[texto(a.destino) ?? ''];
      const t = texto(a.texto);
      const id = texto(a.codigo) ?? texto(a.boleto_id) ?? texto(a.id);
      if (destino && t) {
        // Dos bloques pueden traer la misma acción: sale una vez. Si es de otra rifa, el botón dice de cuál.
        if (acciones.some((x) => x.destino === destino && x.id === id)) continue;
        const nombre = texto(b.nombre);
        const repetido = acciones.some((x) => x.texto === t);
        acciones.push({ texto: repetido && nombre ? `${t}: ${nombre}` : t, destino, ...(id ? { id } : {}) });
      }
      else if (t && a.destino === 'al_azar') sugerencias.push(codigo ? `${t} en ${codigo}` : t);
    }
  }
  if (rifas.length > 0) respuesta.rifas = rifas;
  if (boletos.length > 0) respuesta.boletos = boletos;
  if (acciones.length > 0) respuesta.acciones = acciones;
  if (sugerencias.length > 0) respuesta.sugerencias = [...new Set(sugerencias)];
  return { respuesta, alAzar };
}

/** Mensaje guardado de la conversación con el asistente. Una propuesta de compra ya pasada no se vuelve a ofrecer. */
export function mensajeAsistenteDe(m: unknown): Mensaje {
  const o = abierto(m);
  const mio = o.rol === 'usuario';
  const base: Mensaje = {
    id: texto(o.id) ?? '',
    conversacionId: 'asistente',
    autor: mio ? 'yo' : 'asistente',
    fecha: fechaApi(texto(o.creado_en)),
    tipo: 'texto',
    texto: texto(o.texto) ?? '',
  };
  if (mio) return { ...base, estado: 'enviado' };
  const { texto: _t, confirmacion: _c, ...datos } = respuestaAsistenteDe(m).respuesta;
  return Object.keys(datos).length > 0 ? { ...base, datosAsistente: datos } : base;
}

// ---- Documentos ----------------------------------------------------------------------------------------

/** Documentos disponibles de una respuesta `{documentos: […]}`; los que todavía no existen no se ofrecen. */
export function documentosDe(r: unknown): DocumentoDescarga[] {
  return lista(abierto(r).documentos)
    .map(abierto)
    .filter((d) => d.disponible === true && texto(d.ruta) !== undefined)
    .map((d) => {
      const detalle = texto(d.detalle);
      return {
        clave: texto(d.clave) ?? '',
        titulo: texto(d.titulo) ?? '',
        ...(detalle ? { detalle } : {}),
        ruta: texto(d.ruta) ?? '',
        formato: texto(lista(d.formatos)[0]) ?? 'pdf',
      };
    });
}

/** Nombre del archivo en `Content-Disposition` (con tildes en `filename*`). */
export function nombreDeDescarga(encabezado: string | null, ruta: string): string {
  const utf = /filename\*=(?:UTF-8'')?([^;]+)/i.exec(encabezado ?? '')?.[1];
  if (utf) {
    try {
      return decodeURIComponent(utf.trim().replace(/^"|"$/g, ''));
    } catch {
      // Un nombre mal codificado: se usa el otro.
    }
  }
  const simple = /filename="?([^";]+)"?/i.exec(encabezado ?? '')?.[1]?.trim();
  return simple ?? ruta.split('?')[0]?.split('/').filter(Boolean).pop() ?? 'documento.pdf';
}
