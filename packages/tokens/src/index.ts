/**
 * @clover/tokens: los tokens de Clover 2026 para web y React Native.
 *
 * Web: importa `@clover/tokens/css/tokens.css` (variables --cl-*) y `@clover/tokens/css/fuentes.css`.
 * React Native: usa los valores (`espacio[4]`, `tipo.cuerpo`, `esquina.tarjeta`).
 *
 * Los nombres dicen el papel, no el color. Reglas que protegen (docs-ui/DIRECCION-2026.md):
 * - Verde Trébol es bloque o botón de avance, siempre con texto negro. Nunca es texto sobre blanco.
 * - Amarillo solo para la reserva; rojo solo para errores y acciones destructivas.
 * - Esquina Ganadora: tres esquinas redondeadas y la superior derecha recta.
 * - Las cifras van en la familia de marca con números tabulares. Sin monoespaciada.
 */
import { generado } from "./generado";

const v = generado.variables;
type NombreVariable = keyof typeof v;
const px = (s: string): number => Number.parseFloat(s) * (s.endsWith("rem") ? 16 : 1);

/* ---------- Color ---------- */

export const color = {
  lienzo: v["--cl-lienzo"],
  superficie: v["--cl-superficie"],
  superficieHundida: v["--cl-superficie-hundida"],
  borde: v["--cl-borde"],
  bordeControl: v["--cl-borde-control"],
  texto: v["--cl-texto"],
  /** Bloques, compra y ganador. Encima solo va `sobreProtagonista` (negro, 8,07:1). */
  protagonista: v["--cl-protagonista"],
  protagonistaHundido: v["--cl-protagonista-hundido"],
  sobreProtagonista: v["--cl-sobre-protagonista"],
  /** Chips, sellos, estados verificados y bloques suaves. Encima, `sobreEnergia` (Pino). */
  energia: v["--cl-energia"],
  energiaHundida: v["--cl-energia-hundida"],
  sobreEnergia: v["--cl-sobre-energia"],
  /** Bloques de confianza, panel y «tuyo». */
  autoridad: v["--cl-autoridad"],
  autoridadHundida: v["--cl-autoridad-hundida"],
  sobreAutoridad: v["--cl-sobre-autoridad"],
  estructura: v["--cl-estructura"],
  estructuraHundida: v["--cl-estructura-hundida"],
  sobreEstructura: v["--cl-sobre-estructura"],
  /** Solo el tiempo de la reserva y el estado Reservado. */
  reserva: v["--cl-reserva"],
  sobreReserva: v["--cl-sobre-reserva"],
  /** Relleno, borde o ícono de error y de acción destructiva. Para texto usa `alertaTexto`. */
  alerta: v["--cl-alerta"],
  alertaHundida: v["--cl-alerta-hundida"],
  sobreAlerta: v["--cl-sobre-alerta"],
  alertaTexto: v["--cl-alerta-texto"],
  alertaSuave: v["--cl-alerta-suave"],
  veloModal: v["--cl-velo-modal"],

  /** @deprecated usa `lienzo`. */
  papel: v["--cl-color-marca-papel"],
  /** @deprecated usa `estructura` (fondo) o `texto`. */
  tinta: v["--cl-color-marca-tinta"],
  /** @deprecated usa `protagonista`. */
  verdeTrebol: v["--cl-color-marca-verde-trebol"],
  /** @deprecated usa `useTema().textoSecundario`. */
  textoVerde: v["--cl-color-texto-verde-texto"],
  /** @deprecated usa `texto`. */
  textoPrimario: v["--cl-color-texto-primario"],
  textoSecundario: v["--cl-texto-secundario"],
  textoTerciario: v["--cl-texto-terciario"],
  /** @deprecated usa `sobreEstructura`. */
  textoSobreTinta: v["--cl-color-texto-sobre-tinta"],
  /** @deprecated usa `temas.negativo.textoTerciario`. */
  textoSobreTintaSecundario: v["--cl-color-texto-sobre-tinta-secundario"],
  /** @deprecated usa `sobreProtagonista`. */
  sobreVerde: v["--cl-color-marca-tinta"],
  /** @deprecated usa `alertaTexto`. */
  error: v["--cl-color-funcional-error"],
  /** @deprecated usa `temas.negativo.alertaTexto`. */
  errorSobreTinta: v["--cl-color-funcional-error-sobre-tinta"],
  /** @deprecated los grises se piden por papel (superficie, superficieHundida, borde…). */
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

export type NombreSemantico = keyof typeof generado.temas.claro;

/** Los papeles resueltos sobre un fondo: blanco (`claro`) o un bloque de color. */
export interface Tema {
  /** Fondo de la pantalla, detrás de las tarjetas (papel «página»). */
  pagina: string;
  /** Fondo de la tarjeta, la hoja o el campo; dentro de un bloque, el del bloque (papel «lienzo»). */
  fondo: string;
  superficie: string;
  superficieHundida: string;
  /** Lo que va encima de `superficie` (tarjetas). */
  superficieElevada: string;
  /** Único borde en reposo, de 1 px. */
  borde: string;
  /** Contorno de lo que solo se reconoce por su contorno: casillas y opciones (3:1). */
  bordeControl: string;
  /** Contorno de un campo en reposo. */
  bordeCampo: string;
  texto: string;
  textoSecundario: string;
  textoTerciario: string;
  textoDeshabilitado: string;
  accion: string;
  accionHundida: string;
  sobreAccion: string;
  alertaTexto: string;
  alertaSuave: string;
  foco: string;
  /** @deprecated usa `superficieHundida`. */
  superficie2: string;
  /** @deprecated usa `borde`. */
  linea: string;
  /** @deprecated usa `bordeControl`. */
  lineaControl: string;
  /** @deprecated usa `textoTerciario` (metadatos) o `textoSecundario` (subtítulos y datos). */
  texto2: string;
  /** @deprecated usa `textoDeshabilitado`. */
  texto3: string;
  /** @deprecated usa `textoSecundario`. */
  textoVerde: string;
  /** @deprecated usa `alertaTexto`. */
  error: string;
}

const aTema = (s: Record<NombreSemantico, string>): Tema => ({
  pagina: s["pagina"],
  fondo: s["lienzo"],
  superficie: s["superficie"],
  superficieHundida: s["superficie-hundida"],
  superficieElevada: s["superficie-elevada"],
  borde: s["borde"],
  bordeControl: s["borde-control"],
  bordeCampo: s["borde-campo"],
  texto: s["texto"],
  textoSecundario: s["texto-secundario"],
  textoTerciario: s["texto-terciario"],
  textoDeshabilitado: s["texto-deshabilitado"],
  accion: s["accion"],
  accionHundida: s["accion-hundida"],
  sobreAccion: s["sobre-accion"],
  alertaTexto: s["alerta-texto"],
  alertaSuave: s["alerta-suave"],
  foco: s["foco"],
  superficie2: s["superficie-hundida"],
  linea: s["borde"],
  lineaControl: s["borde-control"],
  texto2: s["texto-terciario"],
  texto3: s["texto-deshabilitado"],
  textoVerde: s["texto-secundario"],
  error: s["alerta-texto"],
});

export const temas = {
  claro: aTema(generado.temas.claro),
  /** Bloque negro. */
  negativo: aTema(generado.temas.negativo),
  pino: aTema(generado.temas.pino),
  trebol: aTema(generado.temas.trebol),
  menta: aTema(generado.temas.menta),
} as const satisfies Record<string, Tema>;

export type NombreTema = keyof typeof temas;
/** Los cuatro fondos de un bloque protagonista. Como máximo uno por pantalla. */
export type TonoBloque = "negro" | "pino" | "trebol" | "menta";
export const temaDeBloque: Record<TonoBloque, NombreTema> = { negro: "negativo", pino: "pino", trebol: "trebol", menta: "menta" };
/** `true` si el fondo del tema es oscuro (logo y barra de estado en blanco). */
export const esTemaOscuro = (nombre: NombreTema): boolean => nombre === "negativo" || nombre === "pino";

/** `var(--cl-texto)` para estilos en línea de web. */
export const cssVar = (nombre: NombreSemantico | NombreVariable): string => `var(--cl-${nombre.replace(/^--cl-/, "")})`;

/* ---------- Estados del número ---------- */

export type EstadoNumeroToken = keyof typeof generado.estadosNumero;
export interface ColoresNumero {
  /** Nombre completo: es el que va en la leyenda y en el lector de pantalla. */
  nombre: string;
  fondo: string;
  texto: string;
  borde: string;
}
export const estadosNumero: Readonly<Record<EstadoNumeroToken, ColoresNumero>> = generado.estadosNumero;

/* ---------- Tipografía ---------- */

export const familia = {
  /** Titulares, precios y números. */
  marca: v["--cl-familia-marca"],
  /** Texto, metadatos y legal. */
  texto: v["--cl-familia-texto"],
  /** Solo huellas y códigos técnicos largos: la monoespaciada del sistema. */
  tecnica: v["--cl-familia-tecnica"],
  /** @deprecated usa `texto`. */
  sans: v["--cl-familia-texto"],
  /** @deprecated usa `marca` (cifras) o `tecnica` (huellas). */
  mono: v["--cl-familia-marca"],
} as const;

/**
 * Nombres de familia en React Native (los registra `useFuentesClover()` de `@clover/ui-movil`).
 * Cada peso es una familia aparte. En iOS el texto usa la fuente del sistema: pide el estilo con
 * `estiloTexto()` de `@clover/ui-movil`, que lo resuelve, en vez de usar `texto*` a mano.
 */
export const familiaMovil = {
  marcaSeminegrita: "PlusJakartaSans-SemiBold",
  marcaNegrita: "PlusJakartaSans-Bold",
  marcaExtra: "PlusJakartaSans-ExtraBold",
  textoRegular: "Inter-Regular",
  textoMedio: "Inter-Medium",
  textoSeminegrita: "Inter-SemiBold",
  /** @deprecated usa `estiloTexto()`. */
  sansRegular: "Inter-Regular",
  /** @deprecated usa `estiloTexto()`. */
  sansMedio: "Inter-Medium",
  /** @deprecated usa `estiloTexto()`. */
  sansSeminegrita: "Inter-SemiBold",
  /** @deprecated usa `marcaSeminegrita`. */
  monoMedio: "PlusJakartaSans-SemiBold",
} as const;

export const peso = { regular: 400, medio: 500, seminegrita: 600, negrita: 700, extra: 800 } as const;
export type Peso = (typeof peso)[keyof typeof peso];

/** `display`, `h3` y `pie` son de 2025: usa `monumental`, `h2` y `metadato`. */
export type NivelTipo = keyof typeof generado.escala;

export interface EstiloTipo {
  /** px (web) o puntos (móvil) */
  tamano: number;
  /** multiplicador */
  interlineado: number;
  /** px absolutos: lo que pide React Native */
  alturaLinea: number;
  trackingEm: number;
  /** px absolutos: lo que pide React Native */
  espaciadoLetras: number;
  peso: Peso;
  familia: "marca" | "texto";
  /** @deprecated usa `familia === "marca"`. */
  mono: boolean;
}

const escalaDe = (modo: "movil" | "escritorio"): Readonly<Record<NivelTipo, EstiloTipo>> =>
  Object.fromEntries(
    Object.entries(generado.escala).map(([nombre, e]) => {
      const [tamano, alturaLinea] = e[modo];
      const estilo: EstiloTipo = {
        tamano,
        alturaLinea,
        interlineado: Math.round((alturaLinea / tamano) * 1000) / 1000,
        trackingEm: e.em,
        espaciadoLetras: Math.round(tamano * e.em * 100) / 100,
        peso: e.peso,
        familia: e.familia,
        mono: nombre === "dato",
      };
      return [nombre, estilo];
    }),
  ) as Record<NivelTipo, EstiloTipo>;

/** Escala de celular. Es la que usan las apps nativas. */
export const tipo = escalaDe("movil");
/** Escala desde 1024 px. En web la aplica sola la hoja de estilos. */
export const tipoEscritorio = escalaDe("escritorio");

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

const r = generado.radios;
export const radio = {
  /** 14: celdas de número y miniaturas. */
  celda: r.celda,
  /** 16: tarjetas pequeñas y campos. */
  chica: r.chica,
  /** 24: tarjetas. */
  tarjeta: r.tarjeta,
  /** 28: bloques protagonistas. */
  bloque: r.bloque,
  /** 32: las dos esquinas superiores de una hoja. */
  hoja: r.hoja,
  pildora: r.pildora,
  /** @deprecated usa `celda`. */
  s: r.celda,
  /** @deprecated usa `chica`. */
  m: r.chica,
  /** @deprecated usa `bloque`. */
  l: r.bloque,
} as const;

export interface Esquinas {
  borderTopLeftRadius: number;
  borderTopRightRadius: number;
  borderBottomRightRadius: number;
  borderBottomLeftRadius: number;
}
const ganadora = (n: number): Esquinas => ({
  borderTopLeftRadius: n,
  borderTopRightRadius: 0,
  borderBottomRightRadius: n,
  borderBottomLeftRadius: n,
});

/** Esquina Ganadora (superior derecha recta), lista para React Native. */
export const esquina = {
  celda: ganadora(r.celda),
  chica: ganadora(r.chica),
  tarjeta: ganadora(r.tarjeta),
  bloque: ganadora(r.bloque),
  /** @deprecated usa `celda`. */
  s: ganadora(r.celda),
  /** @deprecated usa `tarjeta`. */
  m: ganadora(r.tarjeta),
  /** @deprecated usa `bloque`. */
  l: ganadora(r.bloque),
} as const;

/** Esquina Ganadora como `border-radius` de CSS: "24px 0 24px 24px". */
export const esquinaCss = {
  celda: v["--cl-esquina-celda"],
  chica: v["--cl-esquina-chica"],
  tarjeta: v["--cl-esquina-tarjeta"],
  bloque: v["--cl-esquina-bloque"],
  hoja: v["--cl-esquina-hoja"],
  /** @deprecated usa `celda`. */
  s: v["--cl-esquina-celda"],
  /** @deprecated usa `tarjeta`. */
  m: v["--cl-esquina-tarjeta"],
  /** @deprecated usa `bloque`. */
  l: v["--cl-esquina-bloque"],
} as const;

export const medida = {
  /** Botones y campos. Cumple los 48 dp de Android y supera los 44 pt de iOS. */
  controlAlto: px(v["--cl-control-alto"]),
  /** Botón del dock de acción. */
  controlAltoGrande: px(v["--cl-control-alto-grande"]),
  /** Campo de formulario. */
  campoAlto: px(v["--cl-campo-alto"]),
  /** Chip: 40 a la vista, 48 de área táctil. */
  chipAlto: px(v["--cl-chip-alto"]),
  areaTactil: px(v["--cl-control-alto"]),
  cabeceraAlto: px(v["--cl-cabecera-alto"]),
  tabbarAlto: px(v["--cl-tabbar-alto"]),
  /** Aire entre la barra flotante y el borde de la pantalla. */
  tabbarMargen: px(v["--cl-tabbar-margen"]),
  mesaMovil: px(v["--cl-mesa-movil"]),
  mesaMovilAlto: px(v["--cl-mesa-movil-alto"]),
  mesaPanel: px(v["--cl-mesa-panel"]),
  mesaPanelAlto: px(v["--cl-mesa-panel-alto"]),
  menuLateral: px(v["--cl-menu-lateral"]),
  detalleAncho: px(v["--cl-detalle-ancho"]),
  margenMovil: px(v["--cl-margen-movil"]),
  /** Desde este ancho la web usa la escala de escritorio. */
  escritorio: 1024,
} as const;

/* ---------- Elevación ---------- */

export const sombraCss = {
  tarjeta: v["--cl-elevacion-tarjeta"],
  flotante: v["--cl-elevacion-flotante"],
  /** @deprecated usa `tarjeta`. */
  1: v["--cl-elevacion-tarjeta"],
  /** @deprecated usa `flotante`. */
  2: v["--cl-elevacion-flotante"],
} as const;

/** Luz de los rellenos grandes, para `backgroundImage` en web y `experimental_backgroundImage` en móvil. */
export const luz = {
  compra: v["--cl-luz-compra"],
  numeroElegido: v["--cl-luz-numero-elegido"],
  trebol: v["--cl-luz-trebol"],
  negro: v["--cl-luz-negro"],
  pino: v["--cl-luz-pino"],
} as const;

const elevacionTarjeta = { boxShadow: v["--cl-elevacion-tarjeta"] } as const;
const elevacionFlotante = { boxShadow: v["--cl-elevacion-flotante"] } as const;
/** Las dos elevaciones, para React Native (`boxShadow`, igual en iOS y Android). */
export const sombra = {
  tarjeta: elevacionTarjeta,
  flotante: elevacionFlotante,
  /** La hoja o el diálogo sobre el velo. */
  capa: { boxShadow: v["--cl-elevacion-capa"] },
  /** Botón de compra y botón negro grandes: solo ellos se levantan. */
  compra: { boxShadow: v["--cl-elevacion-compra"] },
  accion: { boxShadow: v["--cl-elevacion-accion"] },
  /** Número disponible (canto de 2 px) y elegido. */
  numero: { boxShadow: v["--cl-elevacion-numero"] },
  numeroElegido: { boxShadow: v["--cl-elevacion-numero-elegido"] },
  /** @deprecated usa `tarjeta`. */
  1: elevacionTarjeta,
  /** @deprecated usa `flotante`. */
  2: elevacionFlotante,
} as const;

/* ---------- Liquid Glass ---------- */

export type ModoVidrio = "oscuro" | "claro";
/** Vidrio: solo navegación y controles que flotan. Nunca tarjetas, precios, números ni formularios. */
export const vidrio = {
  desenfoquePx: 20,
  filtroCss: v["--cl-vidrio-filtro"],
  /** Sobre foto o video. */
  oscuro: {
    fondo: v["--cl-vidrio-oscuro-fondo"],
    /** Capa extra que garantiza 4,5:1 sobre la foto más clara posible. */
    velo: v["--cl-vidrio-oscuro-velo"],
    borde: v["--cl-vidrio-oscuro-borde"],
    sombra: v["--cl-vidrio-oscuro-sombra"],
    texto: v["--cl-vidrio-oscuro-texto"],
    solido: v["--cl-vidrio-oscuro-solido"],
    bordeSolido: "rgba(255,255,255,.48)",
  },
  /** Sobre superficies claras. Encima solo texto negro o Pino. */
  claro: {
    fondo: v["--cl-vidrio-claro-fondo"],
    velo: "transparent",
    borde: v["--cl-vidrio-claro-borde"],
    sombra: v["--cl-vidrio-claro-sombra"],
    texto: v["--cl-vidrio-claro-texto"],
    solido: v["--cl-vidrio-claro-solido"],
    bordeSolido: v["--cl-borde-control"],
  },
} as const;

/* ---------- Movimiento ---------- */

const ms = (n: NombreVariable): number => Number.parseFloat(v[n]);
export const movimiento = {
  pulsacionMs: ms("--cl-mov-pulsacion"),
  escalaPulsado: Number(v["--cl-mov-escala-pulsado"]),
  microMs: ms("--cl-mov-micro"),
  transicionMs: ms("--cl-mov-transicion"),
  confirmacionMs: ms("--cl-mov-confirmacion"),
  celebracionMs: ms("--cl-mov-celebracion"),
  /** Recorrido con que entran las tarjetas. */
  entradaPx: ms("--cl-mov-entrada"),
  curvaCss: v["--cl-mov-curva"],
  /** Puntos de control de la única curva, para Easing.bezier de RN. */
  curva: [0.2, 0.8, 0.2, 1] as const,
  /** El Giro: +12°, solo al confirmar o celebrar. */
  giro: {
    anguloGrados: ms("--cl-mov-giro"),
    duracionMs: ms("--cl-mov-celebracion"),
    curvaCss: v["--cl-mov-curva"],
    curva: [0.2, 0.8, 0.2, 1] as const,
  },
  /** Con «reducir movimiento»: sin giro ni recorrido, solo opacidad en 150 ms. */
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

const aRgba = (c: string): [number, number, number, number] => {
  const m = /^rgba?\(([^)]+)\)$/.exec(c);
  if (m?.[1]) {
    const [r = 0, g = 0, b = 0, a = 1] = m[1].split(",").map(Number);
    return [r, g, b, a];
  }
  const n = Number.parseInt(c.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
};
/** Color opaco que resulta de poner una o varias capas translúcidas sobre un fondo (la última capa queda arriba). */
export const componer = (capas: readonly string[], fondo: string): string => {
  let base = aRgba(fondo).slice(0, 3);
  for (const capa of capas) {
    const [r, g, b, a] = aRgba(capa);
    base = [r, g, b].map((v, i) => v * a + (base[i] ?? 0) * (1 - a));
  }
  return `#${base.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
};

export interface ParContraste {
  nombre: string;
  texto: string;
  /** Fondo opaco contra el que se midió (ya compuesto, si era vidrio). */
  fondo: string;
  minimo: number;
  razon: number;
}
/** Todos los pares de texto y fondo del sistema, medidos. La galería muestra esta tabla y la prueba la exige. */
export const paresContraste: readonly ParContraste[] = [
  ...generado.pares.map(([nombre, texto, fondo, minimo]) => ({ nombre, texto, fondo, minimo, razon: contraste(texto, fondo) })),
  ...generado.paresVidrio.map(([nombre, texto, capas, debajo, minimo]) => {
    const fondo = componer(capas.map((c) => v[c]), debajo);
    return { nombre, texto, fondo, minimo, razon: contraste(texto, fondo) };
  }),
];

/** Variables CSS ya resueltas (todas las --cl-*), por si una app las necesita en JS. */
export const variablesCss = generado.variables;
/** Nombres de 2025 que siguen vivos como alias. No los uses en código nuevo. */
export const variablesObsoletas: readonly string[] = generado.obsoletas;
export const versionTokens = generado.version;

/** Ancho de cada signo de Plus Jakarta Sans 800 en em; las cifras son tabulares. */
const ANCHO_EM: Readonly<Record<string, number>> = { " ": 0.18, "\u00a0": 0.18, ".": 0.41, ",": 0.39, ":": 0.41, $: 0.65, "−": 0.68, "-": 0.64, "%": 1.07 };

/** Cuánto mide una cifra en em, para saber con qué tamaño cabe en una línea. */
export const anchoEnEm = (cifra: string, trackingEm = 0): number =>
  Math.max(0.6, [...cifra].reduce((suma, c) => suma + (/\d/.test(c) ? 0.6 : (ANCHO_EM[c] ?? 0.75)) + trackingEm, 0));
