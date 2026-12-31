/** Regalos contra la API: `/rifador/…/regalos` y la prueba pública de cómo se eligió. */
import { ErrorRepositorio } from '../repositorio';
import type { ContextoApi } from './contexto';
import type {
  ChequeoPrueba,
  DatosEntregaRegalo,
  DetalleRegalo,
  EstadoGanadorRegalo,
  EstadoRonda,
  GanadorRegalo,
  RegalosDeRifa,
  RondaRegalo,
  ServiciosRegalos,
  TipoRegalo,
} from '../servicios/regalos';
import { enBogota, instante, soloFecha } from './fechas';
import { fotoCompleta } from './social';

type Nulo<T> = T | null | undefined;

export interface RondaApi {
  codigo: string;
  nombre: string | null;
  tipo: TipoRegalo;
  que: string;
  descripcion: string | null;
  valor: number;
  cantidad: number;
  total: number;
  bono_vence: string | null;
  estado: EstadoRonda;
  estado_texto: string;
  elegir_en: string;
  lista_cerrada_en: string | null;
  participantes: number | null;
  participan?: number | null;
  elegidos_en: string | null;
  cerrado_en: string | null;
  prueba: string | null;
}

export interface GanadorApi {
  id: string;
  alias: string;
  foto_url?: string | null;
  puesto: number;
  suplente: boolean;
  estado: EstadoGanadorRegalo;
  elegido_en: string;
  avisos: number;
  datos_hasta: string | null;
  entregar_hasta: string | null;
  enviado_en: string | null;
  arreglar_hasta: string | null;
  a_tiempo: boolean | null;
  cerrado_en: string | null;
  agradecimiento: string | null;
  pruebas: { archivo_ref: string; subida_en: string; coincide: boolean; chequeos: ChequeoPrueba[]; motivo: string | null }[];
  reclamo: { motivo_texto: string; detalle: string | null; cuando: string; archivo_ref: string | null; respuesta_rifador: string | null } | null;
  decision: string | null;
  acciones: { ver_datos: boolean; subir_prueba: boolean; responder: boolean };
}

export interface DetalleRegaloApi extends RondaApi {
  acciones: { cambiar_fecha: boolean; elegir_ahora: boolean; cancelar: boolean };
  ganadores: GanadorApi[];
}

export interface RegalosApi {
  rifa: string;
  rondas_usadas: number;
  rondas_maximo: number;
  ganadores_maximo: number;
  valor_minimo: number;
  participan: number;
  antes_de: string | null;
  puede_crear: boolean;
  impedimento: { codigo: string; mensaje: string } | null;
  tipos: { tipo: TipoRegalo; disponible: boolean; nota: string | null }[];
  compromiso: string;
  rondas: RondaApi[];
}

/** Esparce la clave solo si trae valor (`exactOptionalPropertyTypes`). */
const si = <K extends string, V>(clave: K, valor: Nulo<V>) => (valor === null || valor === undefined ? {} : { [clave]: valor }) as Partial<Record<K, V>>;

export function rondaDesdeApi(r: RondaApi): RondaRegalo {
  return {
    codigo: r.codigo,
    nombre: r.nombre?.trim() || r.que,
    tipo: r.tipo,
    que: r.que,
    ...si('descripcion', r.descripcion),
    valor: r.valor,
    cantidad: r.cantidad,
    total: r.total,
    ...si('bonoVence', soloFecha(r.bono_vence)),
    estado: r.estado,
    estadoTexto: r.estado_texto,
    elegirEn: enBogota(r.elegir_en).instante,
    ...si('listaCerrada', instante(r.lista_cerrada_en)),
    participan: r.participan ?? r.participantes,
    ...si('elegidos', instante(r.elegidos_en)),
    ...si('cerrado', instante(r.cerrado_en)),
    conPrueba: r.prueba !== null,
  };
}

export function ganadorDesdeApi(g: GanadorApi, base = ''): GanadorRegalo {
  return {
    id: g.id,
    alias: g.alias,
    ...fotoCompleta(base, g.foto_url),
    puesto: g.puesto,
    suplente: g.suplente,
    estado: g.estado,
    elegido: enBogota(g.elegido_en).instante,
    avisos: g.avisos,
    ...si('datosHasta', instante(g.datos_hasta)),
    ...si('entregarHasta', instante(g.entregar_hasta)),
    ...si('enviado', instante(g.enviado_en)),
    ...si('arreglarHasta', instante(g.arreglar_hasta)),
    ...si('aTiempo', g.a_tiempo),
    ...si('cerrado', instante(g.cerrado_en)),
    ...si('agradecimiento', g.agradecimiento),
    pruebas: g.pruebas.map((p) => ({ archivoRef: p.archivo_ref, subida: enBogota(p.subida_en).instante, coincide: p.coincide, chequeos: p.chequeos, ...si('motivo', p.motivo) })),
    ...(g.reclamo
      ? {
          reclamo: {
            motivo: g.reclamo.motivo_texto,
            ...si('detalle', g.reclamo.detalle),
            cuando: enBogota(g.reclamo.cuando).instante,
            conArchivo: g.reclamo.archivo_ref !== null,
            ...si('respuesta', g.reclamo.respuesta_rifador),
          },
        }
      : {}),
    ...si('decision', g.decision),
    puede: { verDatos: g.acciones.ver_datos, subirPrueba: g.acciones.subir_prueba, responder: g.acciones.responder },
  };
}

export const detalleDesdeApi = (d: DetalleRegaloApi, base = ''): DetalleRegalo => ({
  ...rondaDesdeApi(d),
  puede: { cambiarFecha: d.acciones.cambiar_fecha, elegirAhora: d.acciones.elegir_ahora, cancelar: d.acciones.cancelar },
  ganadores: d.ganadores.map((g) => ganadorDesdeApi(g, base)),
});

export const regalosDesdeApi = (r: RegalosApi): RegalosDeRifa => ({
  rifaId: r.rifa,
  usadas: r.rondas_usadas,
  maximo: r.rondas_maximo,
  ganadoresMaximo: r.ganadores_maximo,
  valorMinimo: r.valor_minimo,
  participan: r.participan,
  ...si('antesDe', instante(r.antes_de)),
  puedeCrear: r.puede_crear,
  ...si('impedimento', r.impedimento),
  tipos: r.tipos.map((t) => ({ tipo: t.tipo, disponible: t.disponible, ...si('nota', t.nota) })),
  compromiso: r.compromiso,
  // En la lista, los programados no traen cuántos van: son los mismos que participan hoy en la rifa.
  rondas: r.rondas.map((x) => (x.estado === 'programado' ? { ...rondaDesdeApi(x), participan: x.participan ?? r.participan } : rondaDesdeApi(x))),
});

const MEDIO: Record<string, string> = { nequi: 'Nequi', daviplata: 'Daviplata', llave: 'Llave', cuenta: 'Cuenta bancaria' };
const CAMPOS: [string, string][] = [
  ['correo', 'Correo'],
  ['direccion', 'Dirección'],
  ['ciudad', 'Ciudad'],
  ['talla', 'Talla'],
  ['medio', 'Medio'],
  ['numero', 'Número'],
  ['llave', 'Llave'],
  ['banco', 'Banco'],
  ['tipo_cuenta', 'Tipo de cuenta'],
];

/**
 * El rifador trabaja con el alias: el nombre y el documento del titular no se muestran. La excepción es la cuenta de
 * banco, porque el banco los pide para hacer la transferencia.
 */
export function datosEntregaDesdeApi(d: { alias: string; que: string; datos: Record<string, unknown>; nota: string }): DatosEntregaRegalo {
  const texto = (k: string) => (typeof d.datos[k] === 'string' && d.datos[k] ? (d.datos[k] as string) : undefined);
  const campos: [string, string][] = d.datos['medio'] === 'cuenta' ? [...CAMPOS, ['titular', 'A nombre de'], ['documento', 'Documento']] : CAMPOS;
  const filas = campos.flatMap(([k, etiqueta]) => {
    const v = texto(k);
    return v ? [{ etiqueta, valor: k === 'medio' ? (MEDIO[v] ?? v) : k === 'tipo_cuenta' ? (v === 'corriente' ? 'Corriente' : 'Ahorros') : v }] : [];
  });
  const direccion = texto('direccion');
  return { alias: d.alias, que: d.que, filas, ...si('copiar', texto('correo') ?? (direccion ? [direccion, texto('ciudad')].filter(Boolean).join(', ') : undefined) ?? texto('numero') ?? texto('llave')), nota: d.nota };
}

export function crearRegalosApi({ conSesion, protegida, pedir, pedirCrudo, rutaRifa }: ContextoApi): ServiciosRegalos {
  const ruta = (codigo: string) => `/rifador/regalos/${encodeURIComponent(codigo)}`;
  const deGanador = (codigo: string, id: string) => `${ruta(codigo)}/ganadores/${encodeURIComponent(id)}`;
  const publica = (codigo: string) => `/regalos/${encodeURIComponent(codigo)}`;
  const cambiar = async (r: string, init: { method: string; json?: unknown }) => detalleDesdeApi(await conSesion<DetalleRegaloApi>(r, init));
  return {
    obtenerRegalos: async (rifaId) => regalosDesdeApi(await conSesion<RegalosApi>(`${rutaRifa(rifaId)}/regalos`)),
    obtenerRegalo: async (codigo) => detalleDesdeApi(await conSesion<DetalleRegaloApi>(ruta(codigo))),
    crearRegalo: (rifaId, r) =>
      cambiar(`${rutaRifa(rifaId)}/regalos`, {
        method: 'POST',
        json: {
          tipo: r.tipo,
          ...(r.nombre ? { nombre: r.nombre } : {}),
          descripcion: r.descripcion.trim(),
          valor: r.valor,
          cantidad: r.cantidad,
          ...(r.fotoRef ? { foto_ref: r.fotoRef } : {}),
          ahora_mismo: !r.elegirEn,
          ...(r.elegirEn ? { elegir_en: r.elegirEn } : {}),
          acepta: r.acepta,
          clave_cliente: r.clave,
        },
      }),
    cambiarFechaRegalo: (codigo, elegirEn) => cambiar(`${ruta(codigo)}/fecha`, { method: 'PUT', json: { elegir_en: elegirEn } }),
    elegirRegaloAhora: (codigo) => cambiar(`${ruta(codigo)}/eleccion`, { method: 'POST' }),
    cancelarRegalo: (codigo) => cambiar(`${ruta(codigo)}/cancelacion`, { method: 'POST' }),
    datosGanadorRegalo: async (codigo, id) => datosEntregaDesdeApi(await conSesion(`${deGanador(codigo, id)}/datos`)),
    leerPruebaRegalo: async (codigo, id, archivoRef) => {
      const l = await conSesion<{ coincide: boolean; lectura: { valor: number | null; fecha: string | null; destino: string | null } | null; chequeos: ChequeoPrueba[] }>(`${deGanador(codigo, id)}/lectura`, {
        method: 'POST',
        json: { archivo_ref: archivoRef },
      });
      return { coincide: l.coincide, ...si('valor', l.lectura?.valor), ...si('fecha', instante(l.lectura?.fecha)), ...si('destino', l.lectura?.destino), chequeos: l.chequeos };
    },
    guardarPruebaRegalo: (codigo, id, p) => cambiar(`${deGanador(codigo, id)}/prueba`, { method: 'POST', json: { archivo_ref: p.archivoRef, mostrar_en_canal: p.mostrarEnCanal } }),
    responderReclamoRegalo: (codigo, id, texto) => cambiar(`${deGanador(codigo, id)}/respuesta`, { method: 'POST', json: { texto } }),
    pruebaEleccionRegalo: async (codigo) => {
      const p = await pedir<{
        codigo: string;
        participantes: number;
        pasos: { cuando: string | null }[];
        ganadores: { puesto: number }[];
        huella_en_grupos: string | null;
        comprobacion: { da_lo_mismo: boolean | null };
      }>(`${publica(codigo)}/prueba`);
      return {
        codigo: p.codigo,
        participaron: p.participantes,
        ...si('listaSellada', instante(p.pasos[0]?.cuando)),
        ...si('numeroAlAzar', instante(p.pasos[1]?.cuando)),
        puestos: p.ganadores.map((g) => g.puesto),
        ...si('huella', p.huella_en_grupos),
        daLoMismo: p.comprobacion.da_lo_mismo,
      };
    },
    // Los bytes exactos: si se vuelven a escribir, la huella ya no da.
    listaSelladaRegalo: async (codigo) => (await pedirCrudo(`${publica(codigo)}/lista.json`, { headers: { Accept: '*/*' } })).blob(),
    archivoRegalo: async (codigo, id, que) => {
      try {
        return await (await protegida(() => pedirCrudo(`${publica(codigo)}/ganadores/${encodeURIComponent(id)}/archivo?que=${que}`, { headers: { Accept: '*/*' } }))).blob();
      } catch (e) {
        if (e instanceof ErrorRepositorio && e.codigo === 'no-encontrado') return null;
        throw e;
      }
    },
  };
}
