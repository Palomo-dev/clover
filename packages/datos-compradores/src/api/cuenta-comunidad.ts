/**
 * Regalos, avisos, «Lo que te gusta», «Por qué veo esto», idioma, país y textos legales contra la API.
 * Recibe del repositorio (`./index`) cómo pedir. Lo que el servidor todavía no ofrece falla o no se ofrece: nunca se
 * completa con datos de ejemplo.
 */
import type { AvisoBandeja, IconoAviso, MetodosAvisos } from '../avisos';
import type { AjusteGusto, DetalleGusto, Gusto, Gustos, MetodosGustos, MotivoNoInteresa, NivelGusto, PorQueVideo } from '../gustos';
import { unirNombres } from '../gustos';
import type { ClaveLegal, CodigoIdioma, Idioma, MetodosInternacional, Pais, Region, TextoLegal } from '../internacional';
import { IDIOMAS, NOMBRE_MONEDA } from '../internacional';
import type { CampoRegalo, DatosRegalo, EstadoMiRegalo, EstadoRegalo, MetodosRegalos, MiRegalo, MotivoNoLlego, PruebaRegalo, Regalo, TipoRegalo } from '../regalos';
import { limpiarDatosRegalo, validarDatosRegalo, validarInformacion } from '../regalos';
import { ErrorDatos } from '../repositorio';
import type { ArchivoDescargado, ArchivoSubido, ImagenDocumento } from '../tipos';
import type { ClaveOperacion, Operaciones } from './contrato';
import { fechaApi, pesosDe } from './mapeo';
import { abierto, elementoDescubrirDe, entero, lista, texto } from './mapeo-social';

export type MetodosCuentaComunidad = MetodosRegalos & MetodosGustos & MetodosAvisos & MetodosInternacional;

export interface ContextoCuentaComunidad {
  base: string;
  llamar<K extends ClaveOperacion>(
    clave: K,
    p?: { ruta?: Record<string, string | number>; consulta?: Record<string, string | number | boolean | undefined>; cuerpo?: Operaciones[K]['cuerpo'] },
  ): Promise<Operaciones[K]['salida']>;
  haySesion(): boolean;
  exigirSesion(): void;
  bajar(ruta: string): Promise<ArchivoDescargado>;
  referenciaDe(archivo: string | ImagenDocumento | ArchivoSubido, proposito: string, nombre: string): Promise<string>;
  usarIdioma(idioma: CodigoIdioma): void;
}

/** Cuánto esperan los videos pasados rápido a que mire otro, y cuántos se juntan. */
const ESPERA_PASADOS_MS = 10_000;
const MAXIMO_PASADOS = 10;

const textos = (x: unknown): string[] => (Array.isArray(x) ? x.filter((t): t is string => typeof t === 'string') : []);
const uno = <T extends string>(valor: unknown, de: readonly T[], porDefecto: T): T => de.find((x) => x === valor) ?? porDefecto;

// ---- Regalos -------------------------------------------------------------------------------------

const TIPOS: readonly TipoRegalo[] = ['bono', 'producto', 'dinero'];
const ESTADOS: readonly EstadoRegalo[] = ['programado', 'cerrado', 'solicitado', 'entregando', 'cumplido', 'cancelado'];
const ESTADOS_MIO: readonly EstadoMiRegalo[] = ['por_datos', 'por_entregar', 'enviado', 'cumplido', 'vencido', 'atrasado', 'en_revision'];
const MOTIVOS: readonly MotivoNoLlego[] = ['no_veo', 'llego_menos', 'datos_mal', 'otra'];
const CAMPO: Record<string, CampoRegalo> = {
  correo: 'correo',
  direccion: 'direccion',
  ciudad: 'ciudad',
  talla: 'talla',
  medio: 'medio',
  numero: 'numero',
  llave: 'llave',
  banco: 'banco',
  tipo_cuenta: 'tipoCuenta',
  titular: 'titular',
  documento: 'documento',
};

function datosDe(x: unknown): DatosRegalo | undefined {
  if (!x || typeof x !== 'object') return undefined;
  const o = abierto(x);
  const d: Record<string, string> = {};
  for (const [api, campo] of Object.entries(CAMPO)) {
    const v = texto(o[api]);
    if (v) d[campo] = v;
  }
  return d as DatosRegalo;
}

/** Solo rutas de la propia API. */
const rutaPropia = (x: unknown): string | undefined => {
  const t = texto(x);
  return t && /^\/(?!\/)/.test(t) ? t : undefined;
};

function miRegaloDe(x: unknown, codigo: string): MiRegalo {
  const o = abierto(x);
  const p = o.prueba ? abierto(o.prueba) : null;
  const r = o.reclamo ? abierto(o.reclamo) : null;
  const a = abierto(o.acciones);
  const plazos = abierto(o.plazos);
  const clover = o.lo_ve_clover ? abierto(o.lo_ve_clover) : null;
  const archivo = p?.archivo ? abierto(p.archivo) : null;
  const rutaArchivo = rutaPropia(archivo?.url);
  // La foto de lo que agregó la persona se arma con la misma ruta de la prueba.
  const ganador = texto(o.ganador_id);
  const datos = datosDe(o.datos);
  const fecha = (v: unknown) => (texto(v) ? fechaApi(texto(v)) : undefined);
  const opcional = <K extends string, V>(k: K, v: V | undefined) => (v === undefined ? {} : ({ [k]: v } as Record<K, V>));
  return {
    estado: uno(o.estado, ESTADOS_MIO, 'en_revision'),
    ...opcional('alias', texto(o.alias)),
    que: texto(o.que) ?? '',
    elegidoEn: fechaApi(texto(o.elegido_en)),
    datosHasta: fechaApi(texto(o.datos_hasta)),
    ...opcional('entregarHasta', fecha(o.entregar_hasta)),
    ...opcional('enviadoEn', fecha(o.enviado_en)),
    ...opcional('cerradoEn', fecha(o.cerrado_en)),
    ...(datos ? { datos } : {}),
    pide: textos(o.datos_pide)
      .map((c) => CAMPO[c])
      .filter((c): c is CampoRegalo => c !== undefined),
    ...opcional('datosSeBorranEn', fecha(o.datos_se_borran_en)),
    ...(p
      ? {
          prueba: {
            subidaEn: fechaApi(texto(p.subida_en)),
            estado: uno(p.estado, ['coincide', 'a_persona', 'aceptada'] as const, 'a_persona'),
            conArchivo: rutaArchivo !== undefined,
            ...(rutaArchivo ? { archivo: { ruta: rutaArchivo, tipo: texto(archivo?.tipo_contenido) ?? '', esImagen: archivo?.es_imagen === true } } : {}),
            revisado: lista(p.chequeos).map((c) => ({ texto: texto(abierto(c).texto) ?? '', cumplido: abierto(c).cumplido === true })),
          },
        }
      : {}),
    ...(r
      ? {
          reclamo: {
            motivo: uno(r.motivo, MOTIVOS, 'otra'),
            texto: texto(r.motivo_texto) ?? '',
            cuando: fechaApi(texto(r.cuando)),
            ...opcional('detalle', texto(r.detalle)),
            ...opcional('respuestaRifador', texto(r.respuesta_rifador)),
            ...opcional('respuestaEn', fecha(r.respuesta_en)),
            ...(Array.isArray(r.informacion)
              ? {
                  informacion: lista(r.informacion).map((x) => {
                    const i = abierto(x);
                    const id = texto(i.id) ?? '';
                    const t = texto(i.texto);
                    return {
                      id,
                      cuando: fechaApi(texto(i.cuando)),
                      ...(t ? { texto: t } : {}),
                      ...(texto(i.archivo_ref) && ganador
                        ? { foto: `/regalos/${encodeURIComponent(codigo)}/ganadores/${encodeURIComponent(ganador)}/archivo?que=reclamo&informacion=${encodeURIComponent(id)}` }
                        : {}),
                    };
                  }),
                }
              : {}),
          },
        }
      : {}),
    ...opcional('respuestaClover', texto(o.respuesta_de_clover)),
    ...opcional('confirmarHasta', fecha(plazos.confirmar)),
    ...opcional('arreglarHasta', fecha(plazos.arreglo)),
    ...(o.lo_ve_clover === undefined ? {} : { loVeClover: clover ? { desde: fechaApi(texto(clover.desde)), ...opcional('respondeAntesDe', fecha(clover.responde_antes_de)) } : null }),
    ...opcional('informacionQuedan', entero(o.informacion_quedan)),
    puede: {
      dejarDatos: a.dejar_datos === true,
      confirmar: a.confirmar === true,
      noLlego: a.no_llego === true,
      ...(a.agregar_informacion === undefined ? {} : { agregarInformacion: a.agregar_informacion === true }),
    },
  };
}

export function regaloDe(x: unknown): Regalo {
  const o = abierto(x);
  const rifa = abierto(o.rifa);
  const fecha = (k: string) => (texto(o[k]) ? fechaApi(texto(o[k])) : undefined);
  const bonoVence = fecha('bono_vence');
  const listaCerradaEn = fecha('lista_cerrada_en');
  const elegidoEn = fecha('elegidos_en');
  const miPuesto = entero(o.tu_puesto);
  const descripcion = texto(o.descripcion);
  const foto = texto(o.foto_ref);
  return {
    id: texto(o.codigo) ?? '',
    nombre: texto(o.nombre) ?? '',
    tipo: uno(o.tipo, TIPOS, 'producto'),
    ...(foto ? { foto: `/archivos/${encodeURIComponent(foto)}/contenido` } : {}),
    que: texto(o.que) ?? '',
    ...(descripcion ? { descripcion } : {}),
    valor: pesosDe(o.valor as number | null),
    cantidad: entero(o.cantidad) ?? 1,
    ...(bonoVence ? { bonoVence } : {}),
    estado: o.cancelado === true ? 'cancelado' : uno(o.estado, ESTADOS, 'programado'),
    eligeEn: fechaApi(texto(o.elegir_en)),
    ...(listaCerradaEn ? { listaCerradaEn } : {}),
    ...(elegidoEn ? { elegidoEn } : {}),
    participan: entero(o.participan) ?? 0,
    participas: o.participas === true,
    ...(miPuesto !== undefined ? { miPuesto } : {}),
    conPrueba: Boolean(texto(o.prueba)),
    rifa: { id: texto(rifa.codigo) ?? '', nombre: texto(rifa.premio) ?? '' },
    rifador: texto(o.rifador) ?? texto(abierto(o.rifador).nombre) ?? '',
    ...(o.avisame ? { avisame: { pedido: abierto(o.avisame).pedido === true, disponible: abierto(o.avisame).disponible === true } } : {}),
    ...(o.te_salio ? { mio: miRegaloDe(o.te_salio, texto(o.codigo) ?? '') } : {}),
  };
}

export function pruebaRegaloDe(x: unknown): PruebaRegalo {
  const o = abierto(x);
  const c = abierto(o.comprobacion);
  const comoRepetir = textos(abierto(o.como_repetir).explicado).join(' ') || undefined;
  const numeroAleatorio = texto(o.numero_aleatorio);
  const huellaLista = texto(o.huella_lista);
  const nombreDe = (v: unknown) => texto(v) ?? texto(abierto(v).premio) ?? texto(abierto(v).nombre) ?? '';
  return {
    id: texto(o.codigo) ?? '',
    titulo: texto(o.titulo) ?? '',
    nombre: texto(o.nombre) ?? texto(o.regalo) ?? '',
    rifa: nombreDe(o.rifa),
    rifador: nombreDe(o.rifador),
    participantes: entero(o.participantes) ?? 0,
    pasos: lista(o.pasos).map((p) => {
      const q = abierto(p);
      const cuando = texto(q.cuando);
      const t = texto(q.texto);
      return { titulo: texto(q.titulo) ?? '', ...(cuando ? { cuando: fechaApi(cuando) } : {}), ...(t ? { texto: t } : {}), hecho: q.hecho === true };
    }),
    ganadores: lista(o.ganadores).map((g) => {
      const q = abierto(g);
      return { puesto: entero(q.puesto) ?? 0, alias: texto(q.alias) ?? '', suplente: q.suplente === true };
    }),
    ...(comoRepetir ? { comoRepetir } : {}),
    ...(numeroAleatorio ? { numeroAleatorio } : {}),
    ...(huellaLista ? { huellaLista } : {}),
    daLoMismo: typeof c.da_lo_mismo === 'boolean' ? c.da_lo_mismo : null,
  };
}

/** Pone en `detalle.campo` el campo de la app que rechazó el servidor. */
function conCampoRegalo(e: unknown): unknown {
  if (!(e instanceof ErrorDatos)) return e;
  const d = (e.detalle ?? {}) as { detalles?: { campo?: unknown } };
  const campo = typeof d.detalles?.campo === 'string' ? (CAMPO[d.detalles.campo] ?? d.detalles.campo) : undefined;
  return campo ? new ErrorDatos(e.codigo, e.message, { ...d, campo }) : e;
}

// ---- Gustos --------------------------------------------------------------------------------------

const NIVELES: readonly NivelGusto[] = ['mucho', 'bastante', 'algo', 'poco', 'nunca'];
const AJUSTES: readonly AjusteGusto[] = ['mas', 'normal', 'menos', 'nunca'];

const detallesDe = (x: unknown, tipos: readonly DetalleGusto['tipo'][]): DetalleGusto[] =>
  lista(x).flatMap((d) => {
    const o = abierto(d);
    const [tipo, codigo, nombre] = [tipos.find((t) => t === o.tipo), texto(o.codigo), texto(o.nombre)];
    return tipo && codigo && nombre ? [{ tipo, codigo, nombre }] : [];
  });

export function gustosDe(x: unknown): Gustos {
  const o = abierto(x);
  const m = abierto(o.mostrar);
  const menos = lista(o.mostramos_menos)
    .map((x) => texto(abierto(x).texto))
    .filter((t): t is string => t !== undefined);
  return {
    aprender: o.aprender !== false,
    categorias: lista(o.categorias).map((c): Gusto => {
      const q = abierto(c);
      return {
        codigo: texto(q.codigo) ?? '',
        nombre: texto(q.nombre) ?? '',
        nivel: uno(q.nivel, NIVELES, 'poco'),
        motivo: texto(q.motivo) ?? '',
        elegida: q.elegida === true,
        ajuste: uno(q.ajuste, AJUSTES, 'normal'),
        detalles: detallesDe(q.detalles, ['producto', 'marca']),
      };
    }),
    agregar: lista(o.agregar).map((c) => ({ codigo: texto(abierto(c).codigo) ?? '', nombre: texto(abierto(c).nombre) ?? '' })),
    contenidos: detallesDe(o.contenidos, ['formato']),
    temas: detallesDe(o.temas, ['tema']),
    mostrar: { cierranPronto: m.cierran_pronto !== false, nuevas: m.nuevas !== false, distinto: m.distinto !== false },
    usamos: textos(o.usamos),
    noUsamos: textos(o.no_usamos),
    hayAprendido: o.hay_aprendido === true,
    ...(menos.length ? { mostramosMenos: menos } : {}),
  };
}

// ---- Avisos --------------------------------------------------------------------------------------

const ICONOS: readonly IconoAviso[] = ['boleto', 'regalo', 'corona', 'reloj', 'cadena', 'persona', 'campana', 'chat', 'video', 'plata', 'escudo', 'alerta'];

function avisoDe(a: Operaciones['GET /avisos']['salida']['items'][number]): AvisoBandeja {
  // Solo rutas de la propia web.
  const interna = a.enlace && /^\/(?!\/)/.test(a.enlace.ruta) ? a.enlace : null;
  return {
    id: a.id,
    tipo: a.tipo,
    icono: uno(a.icono, ICONOS, 'campana'),
    titulo: a.titulo,
    detalle: a.detalle,
    fecha: fechaApi(a.creado_en),
    leido: a.leido,
    ...(interna ? { enlace: { pantalla: interna.pantalla, ruta: interna.ruta, datos: interna.datos } } : {}),
  };
}

// ---- Métodos -------------------------------------------------------------------------------------

export function crearCuentaComunidad(ctx: ContextoCuentaComunidad): MetodosCuentaComunidad {
  const { llamar, exigirSesion } = ctx;
  /** Cómo se deshace cada «No me interesa». */
  const deshacer = new Map<string, () => Promise<unknown>>();
  let marcas = 0;

  /** Los videos que pasó rápido y todavía no se han contado. */
  let pasados: Operaciones['POST /videos/vistas']['cuerpo']['vistas'] = [];
  let espera: ReturnType<typeof setTimeout> | null = null;
  async function mandarPasados(ultimo?: (typeof pasados)[number]) {
    if (espera) clearTimeout(espera);
    espera = null;
    const vistas = ultimo ? [...pasados, ultimo] : pasados;
    pasados = [];
    return vistas.length && ctx.haySesion() ? llamar('POST /videos/vistas', { cuerpo: { vistas } }) : {};
  }

  const elemento = async (videoId: string) => elementoDescubrirDe(await llamar('GET /videos/{codigo}', { ruta: { codigo: videoId } }), ctx.base);

  const paises = async (): Promise<Pais[]> =>
    (await llamar('GET /paises'))
      .map((p) => ({
        codigo: p.codigo,
        nombre: p.nombre,
        disponible: p.activo,
        moneda: { codigo: p.moneda, nombre: NOMBRE_MONEDA[p.moneda] ?? p.moneda, simbolo: p.moneda_simbolo },
        hora: p.zona_horaria,
        indicativo: p.indicativo,
        lineaAyuda: p.linea_ayuda,
      }))
      .sort((a, b) => Number(b.disponible) - Number(a.disponible));

  const region = async (): Promise<Region> => {
    if (!ctx.haySesion()) return { idioma: null, pais: 'CO' };
    const c = await llamar('GET /usuarios/yo/cuenta');
    return { idioma: c.idioma === 'es' || c.idioma === 'en' || c.idioma === 'pt' ? c.idioma : null, pais: c.pais || 'CO' };
  };

  return {
    // Regalos ------------------------------------------------------------------------------------
    async regalos() {
      exigirSesion();
      return lista(abierto(await llamar('GET /regalos')).regalos).map(regaloDe);
    },
    async regalosDeRifa(rifaId) {
      if (!ctx.haySesion()) return [];
      // Sin boleto llega vacía: el servidor no dice si la rifa tiene regalos.
      return lista(abierto(await llamar('GET /rifas/{codigo}/regalos', { ruta: { codigo: rifaId } })).regalos).map(regaloDe);
    },
    async regalo(id) {
      exigirSesion();
      return regaloDe(await llamar('GET /regalos/{codigo}', { ruta: { codigo: id } }));
    },
    async dejarDatosRegalo(id, datos) {
      exigirSesion();
      const tipo: TipoRegalo = datos.medio ? 'dinero' : datos.correo !== undefined ? 'bono' : 'producto';
      const [campo, mensaje] = Object.entries(validarDatosRegalo(tipo, datos))[0] ?? [];
      if (campo) throw new ErrorDatos('datos_invalidos', mensaje, { campo });
      const { tipoCuenta, ...resto } = limpiarDatosRegalo(tipo, datos);
      try {
        return regaloDe(
          await llamar('PUT /regalos/{codigo}/datos', {
            ruta: { codigo: id },
            cuerpo: { autoriza: true, ...resto, ...(tipoCuenta ? { tipo_cuenta: tipoCuenta } : {}) },
          }),
        );
      } catch (e) {
        throw conCampoRegalo(e);
      }
    },
    async confirmarRegalo(id, { mensaje, mostrar = false } = {}) {
      exigirSesion();
      const limpio = mensaje?.trim();
      return regaloDe(await llamar('POST /regalos/{codigo}/confirmacion', { ruta: { codigo: id }, cuerpo: { ...(limpio ? { mensaje: limpio } : {}), mostrar } }));
    },
    async avisarRegaloNoLlego(id, { motivo, detalle, archivo }) {
      exigirSesion();
      const limpio = detalle?.trim();
      const referencia = archivo ? await ctx.referenciaDe(archivo, 'reclamo_regalo', 'pantallazo.jpg') : undefined;
      return regaloDe(
        await llamar('POST /regalos/{codigo}/no-llego', {
          ruta: { codigo: id },
          cuerpo: { motivo, ...(limpio ? { detalle: limpio } : {}), ...(referencia ? { archivo_ref: referencia } : {}) },
        }),
      );
    },
    async avisarmeRegalo(id, si) {
      exigirSesion();
      return regaloDe(await llamar(si ? 'PUT /regalos/{codigo}/aviso' : 'DELETE /regalos/{codigo}/aviso', { ruta: { codigo: id } }));
    },
    async agregarInformacionRegalo(id, { texto: escrito = '', archivo }) {
      exigirSesion();
      const error = validarInformacion(escrito, archivo !== undefined);
      if (error) throw new ErrorDatos('datos_invalidos', error, { campo: 'texto' });
      const limpio = escrito.trim();
      const referencia = archivo ? await ctx.referenciaDe(archivo, 'reclamo_regalo', 'foto.jpg') : undefined;
      return regaloDe(
        await llamar('POST /regalos/{codigo}/informacion', { ruta: { codigo: id }, cuerpo: { ...(limpio ? { texto: limpio } : {}), ...(referencia ? { archivo_ref: referencia } : {}) } }),
      );
    },
    pruebaRegalo: async (id) => pruebaRegaloDe(await llamar('GET /regalos/{codigo}/prueba', { ruta: { codigo: id } })),
    descargarPruebaRegalo: (id, que) => ctx.bajar(`/regalos/${encodeURIComponent(id)}/${que === 'lista' ? 'lista.json' : 'documento.pdf'}`),

    // Gustos -------------------------------------------------------------------------------------
    async gustos() {
      exigirSesion();
      return gustosDe(await llamar('GET /cuenta/gustos'));
    },
    async guardarGustos(c) {
      exigirSesion();
      return gustosDe(
        await llamar('PATCH /cuenta/gustos', {
          cuerpo: {
            ...(c.aprender !== undefined ? { aprender: c.aprender } : {}),
            ...(c.cierranPronto !== undefined ? { cierran_pronto: c.cierranPronto } : {}),
            ...(c.nuevas !== undefined ? { nuevas: c.nuevas } : {}),
            ...(c.distinto !== undefined ? { distinto: c.distinto } : {}),
          },
        }),
      );
    },
    async ajustarGusto(codigo, cambio) {
      exigirSesion();
      return gustosDe(
        await llamar('PUT /cuenta/gustos/categorias/{categoria}', {
          ruta: { categoria: codigo },
          cuerpo: { ...(cambio.ajuste !== undefined ? { ajuste: cambio.ajuste ?? 'normal' } : {}), ...(cambio.elegida !== undefined ? { elegida: cambio.elegida } : {}) },
        }),
      );
    },
    async borrarGustos() {
      exigirSesion();
      return gustosDe(await llamar('DELETE /cuenta/gustos'));
    },
    async quitarDetalleGusto(tipo, codigo) {
      exigirSesion();
      return gustosDe(await llamar('DELETE /cuenta/gustos/detalles/{tipo}/{codigo}', { ruta: { tipo, codigo } }));
    },
    async registrarVista(videoId, { segundos, salida, premioId }) {
      if (!ctx.haySesion()) return null;
      const vista = { segundos: Math.min(3600, Math.max(0, Math.floor(segundos))), salida, ...(premioId ? { premio_id: premioId } : {}) };
      // Lo que pasó rápido no trae propuesta: espera y viaja con el siguiente que sí mire.
      if (salida === 'deslizo') {
        pasados.push({ codigo: videoId, ...vista });
        espera ??= setTimeout(() => void mandarPasados().catch(() => undefined), ESPERA_PASADOS_MS);
        if (pasados.length >= MAXIMO_PASADOS) await mandarPasados();
        return null;
      }
      const r = abierto(await (pasados.length ? mandarPasados({ codigo: videoId, ...vista }) : llamar('POST /videos/{codigo}/vistas', { ruta: { codigo: videoId }, cuerpo: vista })));
      const p = abierto(r.propuesta);
      const [categoria, frase] = [texto(p.categoria), texto(p.texto)];
      return categoria && frase ? { categoria, nombre: texto(p.nombre) ?? categoria, texto: frase } : null;
    },
    async responderPropuesta(categoria, respuesta) {
      exigirSesion();
      return texto(abierto(await llamar('POST /cuenta/gustos/propuestas/{categoria}', { ruta: { categoria }, cuerpo: { respuesta } })).mensaje) ?? 'Listo.';
    },
    async registrarCompartido(videoId) {
      await llamar('POST /videos/{codigo}/compartidos', { ruta: { codigo: videoId } });
    },
    async porQueVideo(videoId): Promise<PorQueVideo> {
      const [r, e] = await Promise.all([llamar('GET /videos/{codigo}/por-que', { ruta: { codigo: videoId } }).then(abierto), elemento(videoId).catch(() => null)]);
      const detalles = abierto(r.detalles);
      const premios = e?.rifa.esCombo ? (e.rifa.premios ?? []) : [];
      const motivos: MotivoNoInteresa[] = premios.length
        ? ['categoria', ...(premios.length > 1 ? (['varios_premios'] as const) : []), 'precio']
        : [...(e?.rifa.categoriaCodigo ? (['categoria'] as const) : []), 'precio', 'repetido', ...(e ? (['rifador'] as const) : []), 'video'];
      return {
        videoId,
        razones: textos(r.razones).map((razon) => {
          const titulo = razon.replace(/^Porque (.)/, (_, x: string) => x.toUpperCase());
          const detalle = texto(detalles[razon]);
          return {
            icono: /premios para/i.test(titulo) ? 'tema' : /sigues|mucha gente/i.test(titulo) ? 'persona' : /vende|comprar|ciudad|departamento/i.test(titulo) ? 'lugar' : /cierra|sortea/i.test(titulo) ? 'reloj' : /distinto|nuev/i.test(titulo) ? 'nuevo' : 'gusto',
            titulo,
            ...(detalle ? { detalle } : {}),
          };
        }),
        regla: texto(r.regla) ?? '',
        ...(premios.length ? { premios: premios.map((p) => ({ id: p.id, titulo: p.nombre, categoria: p.categoria ?? p.nombre })) } : {}),
        ...(e ? { categoria: (e.rifa.grupoNombre ?? e.rifa.categoria).toLowerCase(), rifador: { id: e.rifador.id, nombre: e.rifador.nombre } } : {}),
        motivos: ctx.haySesion() ? motivos : [],
        unaSolaRazon: true,
        puedeAjustar: r.puede_ajustar === true,
      };
    },
    async noMeInteresa(videoId, pedidos) {
      exigirSesion();
      const pasos: (() => Promise<unknown>)[] = [];
      let mensaje = '';
      let descartado = false;
      const descartar = async (consulta: { premio?: string; motivo?: string } = {}) => {
        const r = abierto(await llamar('PUT /videos/{codigo}/no-me-interesa', { ruta: { codigo: videoId }, consulta }));
        if (!descartado) pasos.push(() => llamar('DELETE /videos/{codigo}/no-me-interesa', { ruta: { codigo: videoId } }));
        descartado = true;
        mensaje ||= texto(r.mensaje) ?? 'Listo. Te mostraremos menos videos como este.';
      };
      const e = pedidos.some((p) => p.motivo === 'categoria' || p.motivo === 'rifador') ? await elemento(videoId) : null;
      for (const p of pedidos) {
        if (p.motivo === 'precio' || p.motivo === 'varios_premios') await descartar({ motivo: p.motivo === 'precio' ? 'precio' : 'combo' });
        else if (p.premios?.length) {
          for (const premio of p.premios) await descartar({ premio });
        } else if (p.motivo === 'categoria' && e) {
          const categoria = e.rifa.categoriaCodigo ?? e.rifa.grupo ?? e.rifa.categoria;
          const antes = gustosDe(await llamar('GET /cuenta/gustos')).categorias.find((g) => g.codigo === categoria)?.ajuste ?? 'normal';
          await llamar('PUT /cuenta/gustos/categorias/{categoria}', { ruta: { categoria }, cuerpo: { ajuste: 'menos' } });
          pasos.push(() => llamar('PUT /cuenta/gustos/categorias/{categoria}', { ruta: { categoria }, cuerpo: { ajuste: antes } }));
          mensaje ||= `Te mostramos menos rifas de ${unirNombres([(e.rifa.grupoNombre ?? e.rifa.categoria).toLowerCase()])}.`;
        } else if (p.motivo === 'rifador' && e) {
          await llamar('PUT /bloqueos/{codigo}', { ruta: { codigo: e.rifador.id } });
          pasos.push(() => llamar('DELETE /bloqueos/{codigo}', { ruta: { codigo: e.rifador.id } }));
          mensaje ||= `Ya no te mostramos los videos de ${e.rifador.nombre.replace(/\.$/, '')}.`;
        } else await descartar();
      }
      if (pasos.length === 0) return { mensaje };
      const marca = `nmi-${++marcas}`;
      deshacer.set(marca, () => Promise.all(pasos.map((f) => f())));
      return { mensaje, deshacer: marca };
    },
    async deshacerNoInteresa(marca) {
      exigirSesion();
      const f = deshacer.get(marca);
      if (!f) throw new ErrorDatos('no_encontrado', 'Ya no se puede deshacer.');
      await f();
      deshacer.delete(marca);
    },

    // Avisos -------------------------------------------------------------------------------------
    async avisos({ soloNoLeidos = false, pagina = 1 } = {}) {
      exigirSesion();
      const r = await llamar('GET /avisos', { consulta: { app: 'compradores', pagina, por_pagina: 30, ...(soloNoLeidos ? { solo_no_leidos: true } : {}) } });
      return { avisos: r.items.map(avisoDe), total: r.total, ...(pagina < r.paginas ? { siguiente: pagina + 1 } : {}) };
    },
    async avisosNoLeidos() {
      if (!ctx.haySesion()) return 0;
      return (await llamar('GET /avisos/no-leidos', { consulta: { app: 'compradores' } })).no_leidos;
    },
    async leerAviso(id) {
      exigirSesion();
      return (await llamar('POST /avisos/{aviso_id}/lectura', { ruta: { aviso_id: id } })).no_leidos;
    },
    async leerTodosLosAvisos() {
      exigirSesion();
      return (await llamar('POST /avisos/lectura', { consulta: { app: 'compradores' } })).no_leidos;
    },

    // Idioma y país --------------------------------------------------------------------------------
    async idiomas(): Promise<Idioma[]> {
      const hay = await llamar('GET /idiomas');
      const conocidos = IDIOMAS.map((i) => ({ ...i, disponible: hay.some((h) => h.codigo === i.codigo) }));
      // Uno nuevo del servidor se ve con su nombre, pero no se elige hasta que la app sepa mostrarlo.
      return [...conocidos, ...hay.filter((h) => !IDIOMAS.some((i) => i.codigo === h.codigo)).map((h) => ({ codigo: h.codigo, nombre: h.nombre, apoyo: '', disponible: false }))];
    },
    paises,
    region,
    async guardarRegion(cambios) {
      exigirSesion();
      await llamar('PATCH /usuarios/yo', { cuerpo: cambios });
      if (cambios.idioma) ctx.usarIdioma(cambios.idioma);
      return region();
    },
    async avisarmeDePais(codigo) {
      exigirSesion();
      await llamar('PUT /usuarios/yo/avisos-de-paises/{codigo}', { ruta: { codigo } });
    },
    async quitarAvisoDePais(codigo) {
      exigirSesion();
      await llamar('DELETE /usuarios/yo/avisos-de-paises/{codigo}', { ruta: { codigo } });
    },
    async avisosDePaises() {
      if (!ctx.haySesion()) return [];
      return (await llamar('GET /usuarios/yo/avisos-de-paises')).paises;
    },
    usarIdioma: ctx.usarIdioma,
    async preguntasFrecuentes() {
      return (await llamar('GET /ayuda/preguntas', { consulta: { app: 'compradores' } })).secciones;
    },
    async textoLegal(clave, { idioma } = {}): Promise<TextoLegal> {
      const t = await llamar('GET /textos-legales/{clave}', { ruta: { clave }, consulta: { pais: 'CO', ...(idioma ? { idioma } : {}) } });
      return {
        clave,
        titulo: t.titulo,
        version: t.version,
        vigenteDesde: fechaApi(t.vigente_desde),
        idioma: t.idioma,
        corto: t.corto.map((p) => ({ titulo: p.titulo, texto: p.texto })),
        puntos: t.puntos.map((p) => ({ titulo: p.titulo, texto: p.texto })),
        vale: t.vale,
        ...(t.aviso ? { aviso: t.aviso } : {}),
      };
    },
    async textosPorAceptar() {
      if (!ctx.haySesion()) return [];
      const { pendientes } = await llamar('GET /usuarios/yo/textos-legales');
      return pendientes
        .filter((p): p is typeof p & { clave: ClaveLegal } => p.clave === 'terminos' || p.clave === 'politica-datos')
        .map((p) => ({ clave: p.clave, titulo: p.titulo, version: p.version }));
    },
    async aceptarTextoLegal(clave, version, idioma) {
      exigirSesion();
      await llamar('POST /usuarios/yo/textos-legales', { cuerpo: { clave, version, ...(idioma ? { idioma } : {}) } });
    },
  };
}
