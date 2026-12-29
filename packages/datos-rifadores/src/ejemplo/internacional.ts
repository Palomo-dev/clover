/**
 * Idioma, país y textos legales de ejemplo. Los textos legales van solo en español y como borrador: las traducciones
 * las da el servidor y las revisa un abogado.
 */
import { ErrorRepositorio } from '../repositorio';
import type { ClaveTextoLegal, MisTextosLegales, PreferenciasRegion, ServiciosInternacional, TextoLegal } from '../servicios/internacional';
import type { ContextoEjemplo } from './contexto';

const VERSION = '2026-12-01';
const AHORA = '2026-11-30T09:41:00-05:00';

const borrador = (clave: ClaveTextoLegal, titulo: string, puntos: [string, string][]): TextoLegal => {
  const lista = puntos.map(([t, texto]) => ({ titulo: t, texto }));
  return { clave, idioma: 'es', version: VERSION, titulo, corto: lista, puntos: lista, vale: true, porRevisar: 'Por revisar por abogado' };
};

const TEXTOS: Record<ClaveTextoLegal, TextoLegal> = {
  terminos: borrador('terminos', 'Términos de uso', [
    ['Quién puede usar Clover', 'Personas mayores de 18 años.'],
    ['Quién responde', 'Clover revisa cada rifa antes de publicarla y guarda la plata hasta que se entrega el premio.'],
  ]),
  'terminos-rifadores': borrador('terminos-rifadores', 'Términos para rifadores', [
    ['Quién puede rifar', 'Personas mayores de 18 años y empresas con identidad verificada por Clover.'],
    ['Qué revisamos', 'Tu identidad, la factura, el serial y la prueba de propiedad de cada premio.'],
    ['Cuándo recibes la plata', 'Después de entregar el premio y de que Clover valide el acta.'],
    ['Si incumples', 'Pausamos las ventas y devolvemos la plata a quienes compraron.'],
  ]),
  'politica-datos': borrador('politica-datos', 'Cómo cuidamos tus datos', [
    ['Viajan cifrados', 'Solo el equipo de verificación los puede abrir.'],
    ['Los borramos a los 90 días', 'La selfie y las fotos de la cédula.'],
    ['No los mostramos', 'Quienes te compran solo ven tu nombre y la insignia.'],
    ['Puedes pedir que los borremos', 'Escríbenos desde tu perfil.'],
  ]),
};

export function crearInternacionalEjemplo({ esperar, intentar, rifador }: ContextoEjemplo): ServiciosInternacional {
  const region: PreferenciasRegion = { idioma: null, pais: 'CO' };
  // Al día: la app muestra uno pendiente con `?estado=textos`.
  const aceptados: MisTextosLegales['aceptados'] = (['terminos-rifadores', 'politica-datos'] as const).map((clave) => ({ clave, version: VERSION, idioma: 'es', cuando: AHORA }));
  return {
    listarIdiomas: () => esperar([{ codigo: 'es', nombre: 'Español' }, { codigo: 'en', nombre: 'English' }, { codigo: 'pt', nombre: 'Português' }]),
    listarPaises: () =>
      esperar([
        { codigo: 'CO', nombre: 'Colombia', activo: true, moneda: 'COP' },
        { codigo: 'MX', nombre: 'México', activo: false, moneda: 'MXN' },
        { codigo: 'BR', nombre: 'Brasil', activo: false, moneda: 'BRL' },
      ]),
    obtenerPreferenciasRegion: () => esperar(region),
    guardarPreferenciasRegion: (cambios) =>
      intentar(() => {
        if (cambios.pais && cambios.pais !== 'CO') throw new ErrorRepositorio('invalido', 'Todavía no se puede rifar en ese país.', 'PAIS_NO_DISPONIBLE');
        return Object.assign(region, cambios);
      }),
    leerTextoLegal: (clave) => esperar(TEXTOS[clave]),
    misTextosLegales: () => esperar({ aceptados, pendientes: [] }),
    aceptarTextoLegal: (t) =>
      intentar(() => {
        if (t.version !== VERSION) throw new ErrorRepositorio('invalido', 'Hay una versión más nueva de este texto. Léela antes de aceptar.', 'TEXTO_CON_OTRA_VERSION');
        return { aceptados: [...aceptados.filter((a) => a.clave !== t.clave), { ...t, cuando: AHORA }], pendientes: [] };
      }),
    pedirVideollamada: () =>
      intentar(() => {
        rifador.verificacion = { estado: 'En revisión manual', enviada: AHORA, videollamada: { estado: 'pedida', agendarAntesDe: '2026-12-03T17:00:00-05:00' } };
        return rifador.verificacion;
      }),
  };
}
