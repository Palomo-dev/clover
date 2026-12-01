/**
 * @clover/tokens — los tokens de Clover para web y React Native.
 *
 * Web: importa `@clover/tokens/css/tokens.css` (variables --cl-*) y
 * `@clover/tokens/css/fuentes.css`; en TypeScript usa `cssVar("texto")`.
 * React Native: usa los valores numéricos (`espacio[4]`, `tipo.cuerpo`, `esquina.m`).
 *
 * Reglas de marca que estos tokens protegen:
 * - Tres colores: papel, tinta y Verde Trébol (máximo 10 % de la superficie).
 * - Nunca texto blanco sobre verde: sobre verde va tinta (`color.sobreVerde`).
 * - Texto verde sobre blanco: `color.textoVerde` (#00804A), nunca Verde Trébol.
 * - Esquina ganadora: tres esquinas redondeadas, la superior derecha recta.
 */
import { generado } from "./generado";

const v = generado.variables;
type NombreVariable = keyof typeof v;
const leer = (nombre: string): string => {
  const valor = (v as Record<string, string>)[nombre];
  if (valor === undefined) throw new Error(`Falta el token ${nombre}`);
  return valor;
};

/* ---------- Color ---------- */

export const color = {
  papel: v["--cl-color-marca-papel"],
  tinta: v["--cl-color-marca-tinta"],
  verdeTrebol: v["--cl-color-marca-verde-trebol"],
  /** Texto e íconos verdes sobre blanco (5,02:1). Nunca Verde Trébol como texto pequeño. */
  textoVerde: v["--cl-color-texto-verde-texto"],
  textoPrimario: v["--cl-color-texto-primario"],
  textoSecundario: v["--cl-color-texto-secundario"],
  textoSobreTinta: v["--cl-color-texto-sobre-tinta"],
  textoSobreTintaSecundario: v["--cl-color-texto-sobre-tinta-secundario"],
  /** Lo único que va sobre verde: tinta (8,07:1). */
  sobreVerde: v["--cl-color-marca-tinta"],
  /** Rojo: solo errores de formulario. */
  error: v["--cl-color-funcional-error"],
  errorSobreTinta: v["--cl-color-funcional-error-sobre-tinta"],
  neutro: {
    50: v["--cl-color-neutro-50"],
    100: v["--cl-color-neutro-100"],
    200: v["--cl-color-neutro-200"],
    300: v["--cl-color-neutro-300"],
    400: v["--cl-color-neutro-400"],
    500: v["--cl-color-neutro-500"],
    600: v["--cl-color-neutro-600"],
    700: v["--cl-color-neutro-700"],
    800: v["--cl-color-neutro-800"],
    900: v["--cl-color-neutro-900"],
  },
} as const;

export type NombreSemantico = keyof typeof generado.semanticoClaro;

/** Paleta semántica resuelta. `claro` = papel; `negativo` = dentro de .cl-negativo. */
export interface Tema {
  fondo: string;
  superficie: string;
  superficie2: string;
  linea: string;
  lineaControl: string;
  texto: string;
  texto2: string;
  /** Solo deshabilitado. */
  texto3: string;
  textoVerde: string;
  accion: string;
  sobreAccion: string;
  error: string;
  foco: string;
}

const aTema = (s: Record<NombreSemantico, string>): Tema => ({
  fondo: s["fondo"],
  superficie: s["superficie"],
  superficie2: s["superficie-2"],
  linea: s["linea"],
  lineaControl: s["linea-control"],
  texto: s["texto"],
  texto2: s["texto-2"],
  texto3: s["texto-3"],
  textoVerde: s["texto-verde"],
  accion: s["accion"],
  sobreAccion: s["sobre-accion"],
  error: s["error"],
  foco: s["foco"],
});

export const temas = {
  claro: aTema(generado.semanticoClaro),
  negativo: aTema(generado.semanticoNegativo),
} as const satisfies Record<string, Tema>;

export type NombreTema = keyof typeof temas;

/** `var(--cl-texto)` para estilos en línea de web. */
export const cssVar = (nombre: NombreSemantico | NombreVariable): string =>
  `var(--cl-${nombre.replace(/^--cl-/, "")})`;

/* ---------- Tipografía ---------- */

export const familia = {
  /** Nombre CSS (web). */
  sans: "Geist, system-ui, sans-serif",
  mono: "'Geist Mono', ui-monospace, monospace",
} as const;

/**
 * Nombres de familia registrados en React Native (los registra `@clover/ui-movil`
 * con `useFuentesClover()`). En RN cada peso es una familia aparte.
 */
export const familiaMovil = {
  sansRegular: "Geist-Regular",
  sansMedio: "Geist-Medium",
  sansSeminegrita: "Geist-SemiBold",
  monoMedio: "GeistMono-Medium",
} as const;

export const peso = { regular: 400, medio: 500, seminegrita: 600 } as const;

export type NivelTipo = "display" | "h1" | "h2" | "h3" | "cuerpo" | "pie" | "dato";

export interface EstiloTipo {
  /** px */
  tamano: number;
  /** multiplicador del manual (1.5) */
  interlineado: number;
  /** px absolutos, redondeados (24): lo que pide React Native */
  alturaLinea: number;
  /** em del manual */
  trackingEm: number;
  /** px absolutos: lo que pide React Native */
  espaciadoLetras: number;
  peso: 400 | 500 | 600;
  mono: boolean;
}

const px = (s: string): number => Number.parseFloat(s);
const nivel = (n: NivelTipo): EstiloTipo => {
  const p = `--cl-tipografia-escala-${n}`;
  const tamano = px(leer(`${p}-size`));
  const interlineado = Number(leer(`${p}-line`));
  const trackingEm = Number.parseFloat(leer(`${p}-tracking`)) || 0;
  return {
    tamano,
    interlineado,
    alturaLinea: Math.round(tamano * interlineado),
    trackingEm,
    espaciadoLetras: Math.round(tamano * trackingEm * 100) / 100,
    peso: Number(leer(`${p}-weight`)) as 400 | 500 | 600,
    mono: n === "dato",
  };
};

/** Escala estricta del manual: no hay tamaños intermedios. Geist Mono siempre en 500. */
export const tipo: Readonly<Record<NivelTipo, EstiloTipo>> = {
  display: nivel("display"),
  h1: nivel("h1"),
  h2: nivel("h2"),
  h3: nivel("h3"),
  cuerpo: nivel("cuerpo"),
  pie: nivel("pie"),
  dato: nivel("dato"),
};

/* ---------- Espacio, forma y medidas ---------- */

export const espacio = {
  1: px(v["--cl-espacio-1"]),
  2: px(v["--cl-espacio-2"]),
  3: px(v["--cl-espacio-3"]),
  4: px(v["--cl-espacio-4"]),
  5: px(v["--cl-espacio-5"]),
  6: px(v["--cl-espacio-6"]),
  7: px(v["--cl-espacio-7"]),
  8: px(v["--cl-espacio-8"]),
} as const;

export const radio = {
  s: px(v["--cl-forma-radio-s"]),
  m: px(v["--cl-forma-radio-m"]),
  l: px(v["--cl-forma-radio-l"]),
  pildora: px(v["--cl-forma-radio-pildora"]),
} as const;

export interface Esquinas {
  borderTopLeftRadius: number;
  borderTopRightRadius: number;
  borderBottomRightRadius: number;
  borderBottomLeftRadius: number;
}
const ganadora = (r: number): Esquinas => ({
  borderTopLeftRadius: r,
  borderTopRightRadius: 0,
  borderBottomRightRadius: r,
  borderBottomLeftRadius: r,
});

/** Esquina ganadora (superior derecha recta), lista para React Native. */
export const esquina = {
  s: ganadora(radio.s),
  m: ganadora(radio.m),
  l: ganadora(radio.l),
} as const;

/** Esquina ganadora como `border-radius` de CSS: "16px 0 16px 16px". */
export const esquinaCss = {
  s: v["--cl-forma-esquina-s"],
  m: v["--cl-forma-esquina-m"],
  l: v["--cl-forma-esquina-l"],
} as const;

export const medida = {
  /** Mínimo de marca para botones y campos. */
  controlAlto: px(v["--cl-control-alto"]),
  /** Chip: 40 a la vista, 48 de área táctil. */
  chipAlto: px(v["--cl-chip-alto"]),
  /** Objetivo táctil mínimo. */
  areaTactil: px(v["--cl-control-alto"]),
  cabeceraAlto: px(v["--cl-cabecera-alto"]),
  tabbarAlto: px(v["--cl-tabbar-alto"]),
  mesaMovil: px(v["--cl-mesa-movil"]),
  mesaMovilAlto: px(v["--cl-mesa-movil-alto"]),
  mesaPanel: px(v["--cl-mesa-panel"]),
  mesaPanelAlto: px(v["--cl-mesa-panel-alto"]),
  menuLateral: px(v["--cl-menu-lateral"]),
  detalleAncho: px(v["--cl-detalle-ancho"]),
  margenMovil: px(v["--cl-margen-movil"]),
} as const;

/* ---------- Sombra ---------- */

export const sombraCss = {
  1: v["--cl-sombra-1"],
  2: v["--cl-sombra-2"],
} as const;

/** Sombras para React Native (iOS usa shadow*, Android elevation). Solo para lo que flota. */
export const sombra = {
  1: { shadowColor: "#000000", shadowOpacity: 0.08, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  2: { shadowColor: "#000000", shadowOpacity: 0.12, shadowRadius: 32, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
} as const;

/* ---------- Movimiento ---------- */

export const movimiento = {
  giro: {
    anguloGrados: Number.parseFloat(v["--cl-movimiento-giro-angulo"]),
    duracionMs: Number.parseFloat(v["--cl-movimiento-giro-duracion"]),
    curvaCss: v["--cl-movimiento-giro-curva"],
    /** Puntos de control de cubic-bezier(.2,.8,.2,1) para Easing.bezier de RN. */
    curva: [0.2, 0.8, 0.2, 1] as const,
  },
  /** Con «reducir movimiento»: sin giro, solo opacidad en 150 ms. */
  reducido: { opacidadMs: 150 },
} as const;

/* ---------- Contraste (utilidad para pruebas y componentes) ---------- */

const canal = (c: number): number => {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
const luminancia = (hex: string): number => {
  const h = hex.replace("#", "");
  const n = Number.parseInt(h.length === 3 ? h.replace(/(.)/g, "$1$1") : h, 16);
  return 0.2126 * canal((n >> 16) & 255) + 0.7152 * canal((n >> 8) & 255) + 0.0722 * canal(n & 255);
};
/** Razón de contraste WCAG entre dos colores hex (1 a 21). */
export const contraste = (a: string, b: string): number => {
  const l1 = Math.max(luminancia(a), luminancia(b));
  const l2 = Math.min(luminancia(a), luminancia(b));
  return Math.round(((l1 + 0.05) / (l2 + 0.05)) * 100) / 100;
};

/** Variables CSS crudas (todas las --cl-*), por si una app las necesita en JS. */
export const variablesCss = generado.variables;
export const versionTokens = generado.version;
