/** El en vivo contra la API. Las respuestas no traen esquema en el contrato: aquí se leen con cuidado. */
import type { AutorComentario, ComentarioVivo, ListaVivos, MetodosVivo, PaginaVivo, PulsoVivo, RifadorVivo } from '../vivo';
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

export function pulsoVivoDe(x: unknown, base = ''): PulsoVivo {
  const p = obj(x);
  if (p.en_vivo !== true) return { enVivo: false, estado: p.estado === 'terminado' || p.estado === 'cortado' ? p.estado : 'nada' };
  return {
    enVivo: true,
    estado: p.estado === 'reconectando' ? 'reconectando' : 'en_vivo',
    ...(texto(p.inicio) ? { inicio: fecha(p.inicio) } : {}),
    ...(texto(p.video) ? { video: texto(p.video) } : {}),
    llegaVideo: p.llega_video === true,
    conectados: numero(p.conectados),
    meGusta: numero(p.me_gusta),
    vendidos: numero(p.vendidos),
    disponibles: numero(p.disponibles),
    ...(typeof p.en_venta === 'boolean' ? { enVenta: p.en_venta } : {}),
    ...(id(p.fijado) ? { fijado: id(p.fijado) } : {}),
    comentarios: lista(p.comentarios).map((c) => comentarioDe(c, base)),
  };
}

export function paginaVivoDe(x: unknown, base = ''): PaginaVivo {
  const p = obj(x);
  const r = obj(p.rifa);
  const a = obj(p.anterior);
  const mio = p.mio ? obj(p.mio) : null;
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
    ...(mio
      ? { mio: { sigue: mio.sigue === true, meGusta: mio.me_gusta === true, recordar: mio.recordar === true, puedeComentar: mio.puede_comentar !== false, esMio: mio.es_mio === true } }
      : {}),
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

export function crearVivo(ctx: ContextoCuentaComunidad & { pedirPublico: (ruta: string) => Promise<unknown> }): MetodosVivo {
  const { llamar, exigirSesion, base, pedirPublico } = ctx;
  return {
    async enVivos() {
      return listaVivosDe(await llamar('GET /en-vivos'), base);
    },
    async enVivo(rifaId) {
      return paginaVivoDe(await llamar('GET /rifas/{codigo}/en-vivo', { ruta: { codigo: rifaId } }), base);
    },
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
