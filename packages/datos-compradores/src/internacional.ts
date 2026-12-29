/**
 * Idioma y país de la persona, y los textos legales.
 *
 * El idioma se elige y se guarda: los avisos y los textos legales salen en él. Las pantallas que todavía no están
 * traducidas lo dicen. El país dice dónde participa; hoy Clover solo vende en Colombia.
 */
import type { SeccionAyuda } from './ayuda';
import type { FechaISO } from './tipos';

export type CodigoIdioma = 'es' | 'en' | 'pt';

export interface Idioma {
  /** «es», «en», «pt», «fr», «it» */
  codigo: string;
  /** En su propio idioma: «Português». */
  nombre: string;
  /** Cómo se dice en español: «Portugués de Brasil». */
  apoyo: string;
  disponible: boolean;
}

export interface Pais {
  /** ISO de dos letras. */
  codigo: string;
  nombre: string;
  /** Si ya se pueden comprar boletos. */
  disponible: boolean;
  /** Solo de los países que Clover ya tiene configurados. */
  moneda?: { codigo: string; nombre: string; simbolo: string };
  hora?: string;
  indicativo?: string;
  /** Línea pública de salud mental: «106». */
  lineaAyuda?: string;
}

export interface Region {
  /** Sin elegir: el del navegador o del teléfono. */
  idioma: CodigoIdioma | null;
  pais: string;
}

export type ClaveLegal = 'terminos' | 'politica-datos';

export interface TextoLegal {
  clave: ClaveLegal;
  titulo: string;
  version: string;
  vigenteDesde: FechaISO;
  idioma: string;
  /** Lo importante en corto. */
  corto: { titulo: string; texto: string }[];
  puntos: { titulo: string; texto: string }[];
  /** false: es una traducción para leer; vale la del idioma del país. */
  vale: boolean;
  aviso?: string;
}

export interface MetodosInternacional {
  idiomas(): Promise<Idioma[]>;
  /** Los que Clover tiene configurados; primero los disponibles. */
  paises(): Promise<Pais[]>;
  /** Lo guardado en la cuenta. Sin sesión: español (sin elegir) y Colombia. */
  region(): Promise<Region>;
  /** Guarda en la cuenta. Un país sin abrir falla con `no_disponible`. */
  guardarRegion(cambios: { idioma?: CodigoIdioma; pais?: string }): Promise<Region>;
  /** «Avísame cuando abran». */
  avisarmeDePais(pais: string): Promise<void>;
  /** Quita ese aviso. Se puede repetir. */
  quitarAvisoDePais(pais: string): Promise<void>;
  /** Países para los que ya pidió ese aviso. */
  avisosDePaises(): Promise<string[]>;
  /** En qué idioma pedir los textos del servidor desde ahora (también sin sesión). */
  usarIdioma(idioma: CodigoIdioma): void;
  /** Se pueden leer sin sesión. */
  preguntasFrecuentes(): Promise<SeccionAyuda[]>;
  textoLegal(clave: ClaveLegal, opciones?: { idioma?: CodigoIdioma }): Promise<TextoLegal>;
  /** Textos vigentes que la persona no ha aceptado. */
  textosPorAceptar(): Promise<{ clave: ClaveLegal; titulo: string; version: string }[]>;
  aceptarTextoLegal(clave: ClaveLegal, version: string, idioma?: CodigoIdioma): Promise<void>;
}

/** Los que se muestran. Francés e italiano todavía no se pueden elegir. */
export const IDIOMAS: readonly Idioma[] = [
  { codigo: 'es', nombre: 'Español', apoyo: 'Latinoamérica', disponible: true },
  { codigo: 'en', nombre: 'English', apoyo: 'Inglés', disponible: true },
  { codigo: 'pt', nombre: 'Português', apoyo: 'Portugués de Brasil', disponible: true },
  { codigo: 'fr', nombre: 'Français', apoyo: 'Francés', disponible: false },
  { codigo: 'it', nombre: 'Italiano', apoyo: 'Italiano', disponible: false },
];

/** El primero del dispositivo que Clover tiene; si no, español. */
export function idiomaDelDispositivo(preferidos: readonly string[]): CodigoIdioma {
  for (const p of preferidos) {
    const c = p.slice(0, 2).toLowerCase();
    if (c === 'es' || c === 'en' || c === 'pt') return c;
  }
  return 'es';
}
export const nombreIdioma = (codigo: string): string => IDIOMAS.find((i) => i.codigo === codigo)?.nombre ?? codigo;

export const NOMBRE_MONEDA: Record<string, string> = {
  COP: 'Pesos colombianos',
  BRL: 'Reales',
  USD: 'Dólares',
  MXN: 'Pesos mexicanos',
  PEN: 'Soles',
};

/** Países para buscar el de cada persona (ISO 3166). Solo nombres: si se puede comprar lo dice `paises()`. */
const NOMBRES_PAISES =
  'AF Afganistán|AL Albania|DE Alemania|AD Andorra|AO Angola|AG Antigua y Barbuda|SA Arabia Saudita|DZ Argelia|AR Argentina|AM Armenia|AU Australia|AT Austria|AZ Azerbaiyán|BS Bahamas|BD Bangladés|BB Barbados|BH Baréin|BE Bélgica|BZ Belice|BJ Benín|BY Bielorrusia|BO Bolivia|BA Bosnia y Herzegovina|BW Botsuana|BR Brasil|BN Brunéi|BG Bulgaria|BF Burkina Faso|BI Burundi|BT Bután|CV Cabo Verde|KH Camboya|CM Camerún|CA Canadá|QA Catar|TD Chad|CL Chile|CN China|CY Chipre|CO Colombia|KM Comoras|CG Congo|KP Corea del Norte|KR Corea del Sur|CI Costa de Marfil|CR Costa Rica|HR Croacia|CU Cuba|CW Curazao|DK Dinamarca|DM Dominica|EC Ecuador|EG Egipto|SV El Salvador|AE Emiratos Árabes Unidos|ER Eritrea|SK Eslovaquia|SI Eslovenia|ES España|US Estados Unidos|EE Estonia|SZ Esuatini|ET Etiopía|PH Filipinas|FI Finlandia|FJ Fiyi|FR Francia|GA Gabón|GM Gambia|GE Georgia|GH Ghana|GD Granada|GR Grecia|GT Guatemala|GN Guinea|GQ Guinea Ecuatorial|GW Guinea-Bisáu|GY Guyana|HT Haití|HN Honduras|HK Hong Kong|HU Hungría|IN India|ID Indonesia|IQ Irak|IR Irán|IE Irlanda|IS Islandia|MH Islas Marshall|SB Islas Salomón|IL Israel|IT Italia|JM Jamaica|JP Japón|JO Jordania|KZ Kazajistán|KE Kenia|KG Kirguistán|KI Kiribati|KW Kuwait|LA Laos|LS Lesoto|LV Letonia|LB Líbano|LR Liberia|LY Libia|LI Liechtenstein|LT Lituania|LU Luxemburgo|MK Macedonia del Norte|MG Madagascar|MY Malasia|MW Malaui|MV Maldivas|ML Malí|MT Malta|MA Marruecos|MU Mauricio|MR Mauritania|MX México|FM Micronesia|MD Moldavia|MC Mónaco|MN Mongolia|ME Montenegro|MZ Mozambique|MM Myanmar|NA Namibia|NR Nauru|NP Nepal|NI Nicaragua|NE Níger|NG Nigeria|NO Noruega|NZ Nueva Zelanda|OM Omán|NL Países Bajos|PK Pakistán|PW Palaos|PS Palestina|PA Panamá|PG Papúa Nueva Guinea|PY Paraguay|PE Perú|PL Polonia|PT Portugal|PR Puerto Rico|GB Reino Unido|CF República Centroafricana|CZ República Checa|CD República Democrática del Congo|DO República Dominicana|RW Ruanda|RO Rumania|RU Rusia|WS Samoa|KN San Cristóbal y Nieves|SM San Marino|VC San Vicente y las Granadinas|LC Santa Lucía|ST Santo Tomé y Príncipe|SN Senegal|RS Serbia|SC Seychelles|SL Sierra Leona|SG Singapur|SY Siria|SO Somalia|LK Sri Lanka|ZA Sudáfrica|SD Sudán|SS Sudán del Sur|SE Suecia|CH Suiza|SR Surinam|TH Tailandia|TW Taiwán|TZ Tanzania|TJ Tayikistán|TL Timor Oriental|TG Togo|TO Tonga|TT Trinidad y Tobago|TN Túnez|TM Turkmenistán|TR Turquía|TV Tuvalu|UA Ucrania|UG Uganda|UY Uruguay|UZ Uzbekistán|VU Vanuatu|VA Vaticano|VE Venezuela|VN Vietnam|YE Yemen|DJ Yibuti|ZM Zambia|ZW Zimbabue';
export const PAISES_DEL_MUNDO: readonly Pais[] = NOMBRES_PAISES.split('|').map((x) => ({ codigo: x.slice(0, 2), nombre: x.slice(3), disponible: false }));

const plano = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

/** Busca un país por nombre, sin tildes. Lo que sabe `conocidos` (moneda, si está abierto) manda. */
export function buscarPaises(texto: string, conocidos: readonly Pais[]): Pais[] {
  const q = plano(texto);
  const todos = PAISES_DEL_MUNDO.map((p) => conocidos.find((c) => c.codigo === p.codigo) ?? p);
  if (!q) return [...todos].sort((a, b) => Number(b.disponible) - Number(a.disponible) || a.nombre.localeCompare(b.nombre, 'es'));
  const pone = (p: Pais) => (plano(p.nombre).startsWith(q) ? 0 : plano(p.nombre).split(/[\s-]+/).some((w) => w.startsWith(q)) ? 1 : 2);
  return todos.filter((p) => pone(p) < 2).sort((a, b) => pone(a) - pone(b) || a.nombre.localeCompare(b.nombre, 'es'));
}
export const nombrePais = (codigo: string): string => PAISES_DEL_MUNDO.find((p) => p.codigo === codigo)?.nombre ?? codigo;
