/** El en vivo contra la API. Las respuestas no traen esquema en el contrato: aquí se leen con cuidado. */
import { ErrorDatos } from '../repositorio';
import type { Rifa } from '../tipos';
import type { AutorComentario, ComentarioVivo, ListaVivos, MetodosVivo, MioVivo, PaginaVivo, PulsoVivo, RifadorVivo } from '../vivo';
import type { ContextoCuentaComunidad } from './cuenta-comunidad';
import { fechaApi } from './mapeo';

type Objeto = Record<string, unknown>;

const obj = (x: unknown): Objeto => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Objeto) : {});
const lista = (x: unknown): Objeto[] => (Array.isArray(x) ? x.map(obj) : []);
const texto = (x: unknown): string => (typeof x === 'string' ? x : '');
const numero = (x: unknown): number => (typeof x === 'number' && Number.isFinite(x) ? x : 0);
const fecha = (x: unknown): string => fechaApi(texto(x));
const id = (x: unknown): string => (typeof x === 'number' || typeof x === 'string' ? String(x) : '');

const foto = (x: unknown, base: string): { foto?: string } => {
  const url = texto(x);
  return url ? { foto: /^https?:/.test(url) ? url : `${base}${url}` } : {};
};

const rifadorDe = (x: unknown, base: string): RifadorVivo => {
  const r = obj(x);
  return { id: texto(r.codigo), nombre: texto(r.nombre), verificado: r.verificado === true, ...foto(r.foto_url, base) };
};

const autorDe = (x: unknown): AutorComentario => (x === 'rifador' || x === 'clover' ? x : 'comprador');

const comentarioDe = (c: Objeto, base: string): ComentarioVivo => ({
  id: id(c.id),
  autor: autorDe(c.autor),
  alias: texto(c.alias),
  ...foto(c.foto_url, base),
  texto: texto(c.texto),
  ...(id(c.responde_a) ? { respondeA: id(c.responde_a) } : {}),
  en: fecha(c.en),
});

/** De cada dirección: si sale del servidor de Clover y si le está llegando video. */
const caminosDe = (p: Objeto): { videoPropio?: string; sinSenal?: string[] } => {
  const dos = [
    { url: texto(p.video), camino: p.video_camino, llega: p.video_llega },
    { url: texto(p.video_respaldo), camino: p.video_respaldo_camino, llega: p.video_respaldo_llega },
  ].filter((c) => c.url);
  const propio = dos.find((c) => c.camino === 'propio');
  const sin = dos.filter((c) => c.llega === false).map((c) => c.url);
  return { ...(propio ? { videoPropio: propio.url } : {}), ...(sin.length ? { sinSenal: sin } : {}) };
};

export function pulsoVivoDe(x: unknown, base = ''): PulsoVivo {
  const p = obj(x);
  if (p.en_vivo !== true) return { enVivo: false, estado: p.estado === 'terminado' || p.estado === 'cortado' ? p.estado : 'nada' };
  return {
    enVivo: true,
    estado: p.estado === 'reconectando' ? 'reconectando' : 'en_vivo',
    ...(texto(p.inicio) ? { inicio: fecha(p.inicio) } : {}),
    ...(texto(p.video) ? { video: texto(p.video) } : {}),
    ...(texto(p.video_respaldo) ? { videoRespaldo: texto(p.video_respaldo) } : {}),
    ...caminosDe(p),
    llegaVideo: p.llega_video === true,
    conectados: numero(p.conectados),
    ...(numero(obj(p.presencia).uno_de) > 1 ? { unoDe: numero(obj(p.presencia).uno_de) } : {}),
    ...(numero(p.cada_ms) > 0 ? { cadaMs: numero(p.cada_ms) } : {}),
    meGusta: numero(p.me_gusta),
    vendidos: numero(p.vendidos),
    disponibles: numero(p.disponibles),
    ...(typeof p.en_venta === 'boolean' ? { enVenta: p.en_venta } : {}),
    ...(id(p.fijado) ? { fijado: id(p.fijado) } : {}),
    comentarios: lista(p.comentarios).map((c) => comentarioDe(c, base)),
  };
}

const mioDe = (x: unknown): MioVivo => {
  const m = obj(x);
  return {
    sigue: m.sigue === true,
    meGusta: m.me_gusta === true,
    recordar: m.recordar === true,
    puedeComentar: m.puede_comentar !== false,
    esMio: m.es_mio === true,
    ...(m.oculta === true ? { oculta: true } : {}),
  };
};

export function paginaVivoDe(x: unknown, base = ''): PaginaVivo {
  const p = obj(x);
  const r = obj(p.rifa);
  const a = obj(p.anterior);
  return {
    rifa: {
      id: texto(r.codigo),
      nombre: texto(r.nombre_premio),
      ...foto(r.foto_url, base),
      precioBoleto: numero(r.precio_boleto),
      compraMinima: Math.max(1, numero(r.compra_minima)),
      disponibles: numero(r.disponibles),
      vendidos: numero(r.vendidos),
      fechaSorteo: fecha(r.fecha_sorteo),
      enVenta: r.en_venta === true,
    },
    rifador: rifadorDe(p.rifador, base),
    ...(texto(p.programado_para) ? { programadoPara: fecha(p.programado_para) } : {}),
    ...(texto(a.video) && a.visible !== false
      ? { anterior: { video: texto(a.video), fecha: fecha(a.fecha), ...(numero(a.duracion_segundos) ? { duracionSegundos: numero(a.duracion_segundos) } : {}) } }
      : {}),
    ahora: pulsoVivoDe(p.ahora, base),
    ...(p.mio ? { mio: mioDe(p.mio) } : {}),
    motivosReporte: lista(p.motivos_reporte).map((m) => ({ codigo: texto(m.codigo), texto: texto(m.texto) })),
  };
}

export function listaVivosDe(x: unknown, base = ''): ListaVivos {
  const l = obj(x);
  const fila = (f: Objeto) => {
    const r = obj(f.rifa);
    return { rifa: { id: texto(r.codigo), nombre: texto(r.nombre_premio), ...foto(r.foto_url, base) }, rifador: rifadorDe(f.rifador, base) };
  };
  return {
    ahora: lista(l.ahora).map((f) => ({ ...fila(f), conectados: numero(f.conectados) })),
    proximos: lista(l.proximos).map((f) => ({ ...fila(f), programadoPara: fecha(f.programado_para), ...(typeof f.recordar === 'boolean' ? { recordar: f.recordar } : {}) })),
  };
}

interface ContextoVivo extends ContextoCuentaComunidad {
  pedirPublico: (ruta: string) => Promise<unknown>;
  /** La ficha que viene en la página. `undefined`: esa rifa se pide completa aparte. */
  fichaDe: (ficha: unknown) => Promise<Rifa | undefined>;
}

/** Un servidor que todavía no tiene la página para todos: no es que la rifa no exista. */
const sinEsaRuta = (e: unknown): boolean => e instanceof ErrorDatos && e.codigo === 'no_encontrado' && (e.detalle as { codigoApi?: string } | undefined)?.codigoApi !== 'RIFA_NO_ENCONTRADA';

export function crearVivo(ctx: ContextoVivo): MetodosVivo {
  const { llamar, haySesion, exigirSesion, base, pedirPublico, fichaDe } = ctx;
  const mioEnVivo = async (rifaId: string) => mioDe(await llamar('GET /rifas/{codigo}/en-vivo/mio', { ruta: { codigo: rifaId } }));
  return {
    async enVivos() {
      return listaVivosDe(await llamar('GET /en-vivos'), base);
    },
    async enVivo(rifaId) {
      let datos: unknown;
      try {
        datos = await pedirPublico(`/rifas/${encodeURIComponent(rifaId)}/en-vivo/publico`);
      } catch (e) {
        if (!sinEsaRuta(e)) throw e;
        return paginaVivoDe(await llamar('GET /rifas/{codigo}/en-vivo', { ruta: { codigo: rifaId } }), base);
      }
      const ficha = await fichaDe(obj(datos).ficha);
      const pagina: PaginaVivo = { ...paginaVivoDe(datos, base), ...(ficha ? { ficha } : {}) };
      if (!haySesion()) return pagina;
      if (!(pagina.ahora.enVivo && (pagina.ahora.unoDe ?? 1) > 1)) {
        const mio = await mioEnVivo(rifaId).catch(() => null);
        if (mio) return { ...pagina, mio };
      }
      return { ...pagina, mioPendiente: true };
    },
    mioEnVivo,
    async pulsoEnVivo(rifaId) {
      return pulsoVivoDe(await pedirPublico(`/rifas/${encodeURIComponent(rifaId)}/en-vivo/pulso`), base);
    },
    async presenciaEnVivo(rifaId, sesion) {
      await llamar('POST /rifas/{codigo}/en-vivo/presencia', { ruta: { codigo: rifaId }, cuerpo: { sesion } });
    },
    async comentarEnVivo(rifaId, t) {
      exigirSesion();
      return { id: id(obj(await llamar('POST /rifas/{codigo}/en-vivo/comentarios', { ruta: { codigo: rifaId }, cuerpo: { texto: t } })).id) };
    },
    async quitarComentarioEnVivo(rifaId, comentarioId) {
      exigirSesion();
      await llamar('DELETE /rifas/{codigo}/en-vivo/comentarios/{comentario_id}', { ruta: { codigo: rifaId, comentario_id: comentarioId } });
    },
    async meGustaEnVivo(rifaId) {
      exigirSesion();
      return numero(obj(await llamar('PUT /rifas/{codigo}/en-vivo/me-gusta', { ruta: { codigo: rifaId } })).me_gusta);
    },
    async recordarEnVivo(rifaId, activar) {
      exigirSesion();
      const ruta = { codigo: rifaId };
      if (activar) await llamar('PUT /rifas/{codigo}/en-vivo/recordatorio', { ruta });
      else await llamar('DELETE /rifas/{codigo}/en-vivo/recordatorio', { ruta });
    },
    async reportarEnVivo(rifaId, { motivo, detalle, comentarioId }) {
      exigirSesion();
      const d = detalle?.trim();
      await llamar('POST /rifas/{codigo}/en-vivo/reportes', {
        ruta: { codigo: rifaId },
        cuerpo: { motivo, ...(d ? { detalle: d } : {}), ...(comentarioId ? { comentario_id: Number(comentarioId) } : {}) },
      });
    },
  };
}
