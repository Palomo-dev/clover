/** Idiomas, países, textos legales y videollamada de verificación contra la API. */
import type { ClaveTextoLegal, CodigoIdioma, MisTextosLegales, PreferenciasRegion, ServiciosInternacional, TextoLegal } from '../servicios/internacional';
import type { Verificacion } from '../tipos';
import type { ContextoApi } from './contexto';
import { enBogota } from './fechas';

export interface TextoLegalApi {
  clave: string;
  idioma: string;
  version: string;
  titulo: string;
  corto: { titulo: string; texto: string }[];
  puntos: { titulo: string; texto: string }[];
  vale: boolean;
  aviso: string | null;
  revision: 'por_revisar' | 'revisado';
  revision_texto: string;
}

interface MisTextosApi {
  aceptados: { clave: string; version: string; idioma: string; aceptado_en: string }[];
  pendientes: { clave: string; titulo: string; version: string }[];
}

const esIdioma = (v: unknown): v is CodigoIdioma => v === 'es' || v === 'en' || v === 'pt';

export const textoLegalDesdeApi = (t: TextoLegalApi): TextoLegal => ({
  clave: t.clave as ClaveTextoLegal,
  idioma: esIdioma(t.idioma) ? t.idioma : 'es',
  version: t.version,
  titulo: t.titulo,
  corto: t.corto,
  puntos: t.puntos,
  vale: t.vale,
  ...(t.aviso ? { aviso: t.aviso } : {}),
  ...(t.revision === 'por_revisar' ? { porRevisar: t.revision_texto } : {}),
});

const misTextosDesdeApi = (m: MisTextosApi): MisTextosLegales => ({
  aceptados: m.aceptados.map((a) => ({ clave: a.clave as ClaveTextoLegal, version: a.version, idioma: a.idioma, cuando: enBogota(a.aceptado_en).instante })),
  // Los términos de quien compra no hacen falta para rifar ni para cobrar: los pide la app de compradores.
  pendientes: m.pendientes.filter((p) => p.clave !== 'terminos').map((p) => ({ clave: p.clave as ClaveTextoLegal, titulo: p.titulo, version: p.version })),
});

export function crearInternacionalApi({ conSesion, pedir }: ContextoApi, verificacion: (v: never) => Verificacion): ServiciosInternacional {
  const region = (u: { idioma?: string | null; pais?: string | null }): PreferenciasRegion => ({ idioma: esIdioma(u.idioma) ? u.idioma : null, pais: u.pais ?? 'CO' });
  const mios = async () => misTextosDesdeApi(await conSesion<MisTextosApi>('/usuarios/yo/textos-legales'));
  return {
    // Un idioma que la app todavía no conozca no se ofrece.
    listarIdiomas: async () => (await pedir<{ codigo: string; nombre: string }[]>('/idiomas')).flatMap((i) => (esIdioma(i.codigo) ? [{ codigo: i.codigo, nombre: i.nombre }] : [])),
    listarPaises: async () =>
      (await pedir<{ codigo: string; nombre: string; activo: boolean; moneda: string }[]>('/paises')).map((p) => ({ codigo: p.codigo, nombre: p.nombre, activo: p.activo, moneda: p.moneda })),
    obtenerPreferenciasRegion: async () => region(await conSesion('/usuarios/yo')),
    guardarPreferenciasRegion: async (cambios) => region(await conSesion('/usuarios/yo', { method: 'PATCH', json: cambios })),
    leerTextoLegal: async (clave, idioma) => textoLegalDesdeApi(await pedir<TextoLegalApi>(`/textos-legales/${clave}${idioma ? `?idioma=${idioma}` : ''}`)),
    misTextosLegales: mios,
    aceptarTextoLegal: async (t) => {
      await conSesion('/usuarios/yo/textos-legales', { method: 'POST', json: { clave: t.clave, version: t.version, idioma: t.idioma } });
      return mios();
    },
    pedirVideollamada: async () => verificacion(await conSesion<never>('/rifador/verificacion/videollamada', { method: 'POST' })),
  };
}
