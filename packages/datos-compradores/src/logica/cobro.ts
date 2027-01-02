/**
 * Pagar en las pantallas de Clover. El número de la tarjeta va del teléfono a la pasarela, que responde un código de un
 * solo uso: ese código es lo único que recibe Clover.
 */
import { ErrorDatos } from '../repositorio';
import type { MedioPago } from '../tipos';

export interface BancoCobro {
  codigo: string;
  nombre: string;
}

/** Lo que pide la pasarela para cobrar con un medio sin salir de Clover. */
export interface FormularioCobro {
  pasarela: string;
  /** Lo que la persona acepta al pagar, en el sitio de la pasarela. */
  terminosUrl: string;
  datosUrl: string;
  llavePublica?: string;
  tarjetasUrl?: string;
  bancos: BancoCobro[];
  /** «C.C. *4821»: con la que se paga en Daviplata. */
  documento?: string;
}

/** Lo que la persona escribió. Vive solo mientras la pantalla está abierta. */
export interface CamposCobro {
  numero: string;
  vence: string;
  cvv: string;
  nombre: string;
  cuotas: number;
  celular: string;
  /** El código del banco elegido. */
  banco: string;
  persona: 'natural' | 'juridica';
  acepta: boolean;
}

export const COBRO_VACIO: CamposCobro = { numero: '', vence: '', cvv: '', nombre: '', cuotas: 1, celular: '', banco: '', persona: 'natural', acepta: false };

export type ErroresCobro = Partial<Record<keyof CamposCobro, string>>;

const cifras = (t: string) => t.replace(/\D/g, '');

/** La cuenta con la que se sabe si un número de tarjeta está mal escrito (Luhn). */
function numeroBienEscrito(numero: string): boolean {
  if (numero.length < 13 || numero.length > 19) return false;
  let suma = 0;
  for (let i = 0; i < numero.length; i++) {
    let n = Number(numero[numero.length - 1 - i]);
    if (i % 2 === 1) n = n * 2 > 9 ? n * 2 - 9 : n * 2;
    suma += n;
  }
  return suma % 10 === 0;
}

function yaVencio(vence: string, hoy: Date): boolean {
  const mes = Number(vence.slice(0, 2));
  const ano = 2000 + Number(vence.slice(2));
  return ano < hoy.getFullYear() || (ano === hoy.getFullYear() && mes < hoy.getMonth() + 1);
}

/** Lo que falta o está mal, por campo. Vacío: se puede pagar. */
export function revisarCobro(medio: MedioPago, c: CamposCobro, hoy = new Date()): ErroresCobro {
  const e: ErroresCobro = {};
  if (medio === 'tarjeta') {
    const vence = cifras(c.vence);
    const mes = Number(vence.slice(0, 2));
    if (!numeroBienEscrito(cifras(c.numero))) e.numero = 'Revisa el número de la tarjeta.';
    if (vence.length !== 4 || mes < 1 || mes > 12) e.vence = 'Escribe el mes y el año.';
    else if (yaVencio(vence, hoy)) e.vence = 'Esta tarjeta ya venció.';
    if (cifras(c.cvv).length < 3) e.cvv = 'Son 3 o 4 números.';
    if (c.nombre.trim().length < 5) e.nombre = 'Escribe el nombre completo.';
  } else if (medio === 'pse') {
    if (!c.banco) e.banco = 'Elige tu banco.';
  } else if (medio === 'nequi' && !/^3\d{9}$/.test(cifras(c.celular))) e.celular = 'Escribe un celular de 10 números.';
  if (!c.acepta) e.acepta = 'Acéptalos para pagar.';
  return e;
}

/** Los bancos que contienen lo escrito, sin mirar tildes ni mayúsculas. */
export function buscarBanco(bancos: BancoCobro[], texto: string, maximo = 5): BancoCobro[] {
  const plano = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const busca = plano(texto);
  return bancos.filter((b) => plano(b.nombre).includes(busca)).slice(0, maximo);
}

/** Cada pasarela recibe la tarjeta a su manera, y solo en su propia dirección. */
interface ComoRecibe {
  sitio: RegExp;
  /** Cómo dice para qué comercio es, con la llave pública. */
  pedido: (url: string, llave: string) => { url: string; cabeceras?: Record<string, string> };
  cuerpo: (c: CamposCobro) => unknown;
  codigo: (r: unknown) => unknown;
}

const PASARELAS: Record<string, ComoRecibe> = {
  wompi: {
    sitio: /^https:\/\/(sandbox|production)\.wompi\.co\//,
    pedido: (url, llave) => ({ url, cabeceras: { Authorization: `Bearer ${llave}` } }),
    cuerpo: (c) => ({
      number: cifras(c.numero),
      cvc: cifras(c.cvv),
      exp_month: cifras(c.vence).slice(0, 2),
      exp_year: cifras(c.vence).slice(2),
      card_holder: c.nombre.trim().toUpperCase(),
    }),
    codigo: (r) => (r as { data?: { id?: unknown } }).data?.id,
  },
  mercadopago: {
    sitio: /^https:\/\/api\.mercadopago\.com\/v1\/card_tokens$/,
    pedido: (url, llave) => ({ url: `${url}?public_key=${encodeURIComponent(llave)}` }),
    cuerpo: (c) => ({
      card_number: cifras(c.numero),
      security_code: cifras(c.cvv),
      expiration_month: Number(cifras(c.vence).slice(0, 2)),
      expiration_year: 2000 + Number(cifras(c.vence).slice(2)),
      cardholder: { name: c.nombre.trim().toUpperCase() },
    }),
    codigo: (r) => (r as { id?: unknown }).id,
  },
};

/** Cambia la tarjeta por el código de un solo uso. Si los datos no sirven, `datos_invalidos`: todavía no hay pago. */
export async function codigoDeTarjeta(f: FormularioCobro, campos: CamposCobro, pedir: typeof fetch = fetch): Promise<string> {
  const como = PASARELAS[f.pasarela];
  if (!como || !f.tarjetasUrl || !f.llavePublica || !como.sitio.test(f.tarjetasUrl)) {
    throw new ErrorDatos('no_implementado', 'Aquí no se puede pagar con tarjeta. Prueba con otro medio.');
  }
  const { url, cabeceras } = como.pedido(f.tarjetasUrl, f.llavePublica);
  let r: Response;
  try {
    r = await pedir(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...cabeceras },
      body: JSON.stringify(como.cuerpo(campos)),
    });
  } catch {
    throw new ErrorDatos('sin_conexion', 'No hay conexión. Revísala e inténtalo de nuevo.');
  }
  if (r.status >= 500) throw new ErrorDatos('desconocido', 'La pasarela no responde. Inténtalo de nuevo en un momento.');
  const codigo = como.codigo(await r.json().catch(() => ({})));
  if (!r.ok || typeof codigo !== 'string') throw new ErrorDatos('datos_invalidos', 'Revisa los datos de tu tarjeta.', { campo: 'numero' });
  return codigo;
}
