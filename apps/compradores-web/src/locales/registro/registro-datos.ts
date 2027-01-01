/**
 * Lo que comparten el registro de computador y el de celular: las vistas, los datos que ya se saben, los errores del
 * servidor y, para el formulario de una sola pantalla del celular, el paso de lo escrito a los datos que pide la norma.
 */
import {
  CAMPOS_LECTURA,
  type ErrorDatos,
  formatoCelular,
  limpiarCelular,
  type BorradorJugador,
  type CampoLectura,
  type Comprador,
  type DatosJugador,
  type ErroresJugador,
  type LecturaDocumento,
  type ParametrosCompra,
} from '@clover/datos-compradores';

export type Simulacion = 'completa' | 'parcial' | 'ilegible';
/** «Te lo preguntamos cada 12 meses…», con el plazo de los parámetros (`jugador_actualizacion_meses`). */
export function textoRecordatorio(p: ParametrosCompra | null): string {
  return p
    ? `Te lo preguntamos cada ${p.textos.actualizacionJugador} para que tus boletos y premios lleguen bien.`
    : 'Te lo preguntamos cada cierto tiempo para que tus boletos y premios lleguen bien.';
}

export const BORRADOR_MAXIMO_MS = 30 * 60 * 1000;

export type VistaRegistro =
  | 'elegir'
  | 'camara'
  | 'negada'
  | 'reverso'
  | 'subir'
  | 'leyendo'
  | 'ilegible'
  | 'confirmacion'
  | 'parcial'
  | 'manual'
  | 'menor'
  | 'en-uso'
  | 'recordatorio'
  | 'resumen';

/**
 * Solo para revisar el diseño con `?vista=recordatorio` o `?vista=resumen` cuando la sesión todavía no tiene
 * datos guardados (como el paso de datos de C5 con `?paso=datos`).
 */
export const DATOS_REVISION: DatosJugador = {
  tipoIdentificacion: 'CC',
  numeroIdentificacion: '1036654821',
  primerNombre: 'Laura',
  segundoNombre: 'Marcela',
  primerApellido: 'Restrepo',
  segundoApellido: 'Gómez',
  genero: 'femenino',
  fechaNacimiento: '1994-03-15',
  lugarNacimiento: { municipio: { codigoDane: '05001', nombre: 'Medellín', departamento: 'Antioquia' }, texto: 'Medellín, Antioquia' },
  fechaExpedicion: '2012-04-10',
  lugarExpedicion: { municipio: { codigoDane: '05001', nombre: 'Medellín', departamento: 'Antioquia' }, texto: 'Medellín, Antioquia' },
  correo: 'laura@ejemplo.com',
  celular: '3001234567',
  municipio: { codigoDane: '05001', nombre: 'Medellín', departamento: 'Antioquia' },
  direccion: 'Calle 10 # 43A-30, apto 502',
  autorizaDatos: true,
};

/** Imagen de prueba para revisar con `?vista=` (la API exige una imagen real): un JPEG pequeño hecho en un lienzo. */
export function imagenDeRevision(): Promise<Blob> {
  return new Promise((resolver) => {
    try {
      const lienzo = document.createElement('canvas');
      lienzo.width = 640;
      lienzo.height = 400;
      const c = lienzo.getContext('2d');
      if (c) {
        c.fillStyle = '#f2f2f2';
        c.fillRect(0, 0, 640, 400);
      }
      lienzo.toBlob((b) => resolver(b ?? new Blob(['ensayo'], { type: 'image/jpeg' })), 'image/jpeg', 0.8);
    } catch {
      resolver(new Blob(['ensayo'], { type: 'image/jpeg' }));
    }
  });
}

/** Lectura sin ningún dato: se trata como documento ilegible. */
export function lecturaVacia(l: LecturaDocumento): boolean {
  return CAMPOS_LECTURA.every((c) => (l[c] as { valor: unknown }).valor === null);
}

/** Primer nombre y segundo a partir de «Laura María» (para precargar desde la cuenta). */
function partirNombre(texto: string | undefined): [string, string] {
  const [primero = '', ...resto] = (texto ?? '').trim().split(/\s+/);
  return [primero, resto.join(' ')];
}

export function deContacto(contacto?: string): BorradorJugador {
  if (!contacto) return {};
  return contacto.includes('@') ? { correo: contacto } : { celular: formatoCelular(limpiarCelular(contacto)) };
}

/** Lo que se sabe de la cuenta: correo, celular y, si los hay, nombres y apellidos. */
export function baseDesdeCuenta(c: Comprador | null): BorradorJugador {
  if (!c) return {};
  const [primerNombre, segundoNombre] = partirNombre(c.nombre);
  const [primerApellido, segundoApellido] = partirNombre(c.apellido);
  return {
    correo: c.correo || undefined,
    celular: c.celular ? formatoCelular(c.celular) : undefined,
    ...(primerNombre ? { primerNombre, segundoNombre: segundoNombre || undefined } : {}),
    ...(primerApellido ? { primerApellido, segundoApellido: segundoApellido || undefined } : {}),
  };
}

/** El dato que no aceptó el servidor, también si fue al crear la cuenta (ahí el nombre va en una sola pieza). */
export function camposDeError(e: ErrorDatos): ErroresJugador {
  const { nombre, apellido, documento, ...suyos } = (e.detalle as { campos?: ErroresJugador & { nombre?: string; apellido?: string; documento?: string } } | undefined)?.campos ?? {};
  return {
    ...suyos,
    ...(nombre ? { primerNombre: nombre } : {}),
    ...(apellido ? { primerApellido: apellido } : {}),
    ...(documento ? { numeroIdentificacion: documento } : {}),
  };
}

/* ---------- El formulario de una sola pantalla (celular), igual al de la app ---------- */

export type CampoFecha = 'fechaExpedicion' | 'fechaNacimiento' | 'vencimientoDocumento';
/** «Nombres» y «Apellidos» van en un solo campo cada uno, y las fechas en DD/MM/AAAA. */
export interface Formulario {
  nombres: string;
  apellidos: string;
  fechas: Record<CampoFecha, string>;
}

const UNIDAS = new Set(['de', 'del', 'la', 'las', 'los', 'san', 'santa', 'da', 'di', 'van', 'von']);

/** «Laura Marcela» → [Laura, Marcela]; «De la Cruz Pérez» → [De la Cruz, Pérez]. */
export function partirEnDos(texto: string): [string, string] {
  const palabras = texto.trim().split(/\s+/).filter(Boolean);
  let corte = 1;
  while (corte < palabras.length && UNIDAS.has((palabras[corte - 1] ?? '').toLowerCase())) corte += 1;
  return [palabras.slice(0, corte).join(' '), palabras.slice(corte).join(' ')];
}

const juntar = (a?: string, b?: string) => [a, b].filter(Boolean).join(' ');

/** «2012-03-14» → «14/03/2012». */
export function fechaEscrita(iso?: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

/** Pone las barras mientras se escribe: «14032012» → «14/03/2012». */
export function conBarras(texto: string): string {
  const n = texto.replace(/\D/g, '').slice(0, 8);
  return [n.slice(0, 2), n.slice(2, 4), n.slice(4)].filter(Boolean).join('/');
}

/** «14/03/2012» → «2012-03-14». A medias o vacía: tal cual, para que la validación diga qué revisar. */
export function fechaIso(texto: string): string {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto.trim());
  return m ? `${m[3]}-${m[2]}-${m[1]}` : texto.trim();
}

export const formularioDe = (d: BorradorJugador): Formulario => ({
  nombres: juntar(d.primerNombre, d.segundoNombre),
  apellidos: juntar(d.primerApellido, d.segundoApellido),
  fechas: { fechaExpedicion: fechaEscrita(d.fechaExpedicion), fechaNacimiento: fechaEscrita(d.fechaNacimiento), vencimientoDocumento: fechaEscrita(d.vencimientoDocumento) },
});

/** Une lo escrito con lo demás del borrador. `autoriza`: la autorización de datos, que con cuenta ya se dio al crearla. */
export function datosDe(d: BorradorJugador, f: Formulario, autoriza: boolean): DatosJugador {
  const [primerNombre, segundoNombre] = partirEnDos(f.nombres);
  const [primerApellido, segundoApellido] = partirEnDos(f.apellidos);
  const salida = {
    ...d,
    primerNombre,
    primerApellido,
    fechaExpedicion: fechaIso(f.fechas.fechaExpedicion),
    fechaNacimiento: fechaIso(f.fechas.fechaNacimiento),
    correo: (d.correo ?? '').trim(),
    autorizaDatos: autoriza,
  } as DatosJugador;
  delete salida.segundoNombre;
  delete salida.segundoApellido;
  delete salida.vencimientoDocumento;
  if (segundoNombre) salida.segundoNombre = segundoNombre;
  if (segundoApellido) salida.segundoApellido = segundoApellido;
  if (f.fechas.vencimientoDocumento) salida.vencimientoDocumento = fechaIso(f.fechas.vencimientoDocumento);
  return salida;
}

/** Los datos de la norma que caben en un mismo campo de la pantalla. */
const CAMPO_VISIBLE: Partial<Record<string, string>> = { primerNombre: 'nombres', segundoNombre: 'nombres', primerApellido: 'apellidos', segundoApellido: 'apellidos' };
export const visibleDe = (campo: string): string => CAMPO_VISIBLE[campo] ?? campo;

/** Los campos de la pantalla que hay que revisar tras leer el documento, sin repetir. */
export const porRevisarDe = (campos: readonly CampoLectura[]): string[] => [...new Set(campos.map(visibleDe))];
