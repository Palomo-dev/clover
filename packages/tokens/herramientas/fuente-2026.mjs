// Fuente única de los tokens de Clover 2026. Se edita AQUÍ y luego: npm run generar -w @clover/tokens
// Manda docs-ui/DIRECCION-2026.md (sección 3); los valores de partida son los del manual 2026 (páginas 8 a 13 y 22).
// Los nombres dicen el PAPEL, no el color, para poder sumar un modo oscuro sin tocar las apps.

const px = (n) => `${n}px`;
/** px → rem: el texto de la web crece con el tamaño de letra que la persona fije en su navegador. */
const rem = (n) => `${Number((n / 16).toFixed(4))}rem`;

/* ---------- Color por papel ---------- */
export const papeles = {
  /* La página, detrás de las tarjetas. El lienzo (blanco) es la tarjeta, la hoja y el campo. */
  "--cl-pagina": "#F3F6F4",
  "--cl-lienzo": "#FFFFFF",
  "--cl-superficie": "#F6F8F7",
  "--cl-superficie-hundida": "#EEF2F0",
  "--cl-superficie-elevada": "#FFFFFF",
  "--cl-borde": "rgba(6,61,39,.10)",
  /* Contorno de lo que solo se reconoce por su contorno (casilla, opción): 4,31:1 sobre lienzo. */
  "--cl-borde-control": "#6F7D77",
  /* Contorno de un campo en reposo: 3,3:1 sobre lienzo. */
  "--cl-borde-campo": "#84908A",
  "--cl-texto": "#000000",
  "--cl-texto-secundario": "#063D27",
  "--cl-texto-terciario": "#5D6A64",
  "--cl-texto-deshabilitado": "#5D6A64",
  "--cl-protagonista": "#00B86B",
  "--cl-protagonista-hundido": "#00A35F",
  "--cl-sobre-protagonista": "#000000",
  "--cl-energia": "#B8F5D4",
  "--cl-energia-hundida": "#9FEBC3",
  "--cl-sobre-energia": "#063D27",
  "--cl-autoridad": "#063D27",
  "--cl-autoridad-hundida": "#0B5236",
  "--cl-sobre-autoridad": "#FFFFFF",
  "--cl-estructura": "#000000",
  "--cl-estructura-hundida": "#1F2623",
  "--cl-sobre-estructura": "#FFFFFF",
  "--cl-reserva": "#FFB800",
  "--cl-sobre-reserva": "#000000",
  /* Alerta: relleno, borde e ícono. Como TEXTO sobre superficies tintadas baja a 4,16:1: usa alerta-texto. */
  "--cl-alerta": "#E11D48",
  "--cl-alerta-hundida": "#BE123C",
  "--cl-sobre-alerta": "#FFFFFF",
  "--cl-alerta-texto": "#BE123C",
  "--cl-alerta-suave": "#FFE8ED",
  /* La acción principal neutra: negra sobre claro, blanca sobre oscuro. */
  "--cl-accion": "#000000",
  "--cl-accion-hundida": "#1F2623",
  "--cl-sobre-accion": "#FFFFFF",
  "--cl-foco": "#063D27",
  "--cl-velo-modal": "rgba(0,0,0,.58)",
};

/* ---------- Estados del número (manual, página 13) ---------- */
export const estadosNumero = {
  disponible: { nombre: "Disponible", fondo: "#FFFFFF", texto: "#000000", borde: "rgba(6,61,39,.14)" },
  seleccionado: { nombre: "Seleccionado", fondo: "#000000", texto: "#FFFFFF", borde: "#000000" },
  reservado: { nombre: "Reservado", fondo: "#FFB800", texto: "#000000", borde: "#FFB800" },
  vendido: { nombre: "Vendido", fondo: "#E6EBE8", texto: "#5D6A64", borde: "#E6EBE8" },
  tuyo: { nombre: "Tuyo", fondo: "#063D27", texto: "#B8F5D4", borde: "#063D27" },
  "no-vendido": { nombre: "No vendido", fondo: "#F5F7F6", texto: "#5A6560", borde: "#97A39E" },
  ganador: { nombre: "Ganador", fondo: "#00B86B", texto: "#000000", borde: "#000000" },
};
const variablesNumero = Object.fromEntries(
  Object.entries(estadosNumero).flatMap(([k, e]) => [
    [`--cl-numero-${k}-fondo`, e.fondo],
    [`--cl-numero-${k}-texto`, e.texto],
    [`--cl-numero-${k}-borde`, e.borde],
  ]),
);

/* ---------- Tipografía ---------- */
export const familias = {
  "--cl-familia-marca": '"Plus Jakarta Sans", "Inter", system-ui, sans-serif',
  "--cl-familia-texto": '"Inter", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  /* Solo huellas y códigos técnicos largos: la monoespaciada del sistema, sin descargar nada. */
  "--cl-familia-tecnica": 'ui-monospace, SFMono-Regular, Menlo, Consolas, "Roboto Mono", monospace',
};
export const pesos = { regular: 400, medio: 500, seminegrita: 600, negrita: 700, extra: 800 };
/** [tamaño, interlineado] en px para celular y escritorio (desde 1024). */
export const escala = {
  monumental: { familia: "marca", movil: [56, 56], escritorio: [72, 72], em: -0.045, peso: 800 },
  h1: { familia: "marca", movil: [34, 38], escritorio: [40, 44], em: -0.04, peso: 800 },
  h2: { familia: "marca", movil: [22, 27], escritorio: [24, 30], em: -0.03, peso: 800 },
  precio: { familia: "marca", movil: [24, 28], escritorio: [28, 32], em: -0.02, peso: 800 },
  cuerpo: { familia: "texto", movil: [16, 24], escritorio: [16, 24], em: 0, peso: 400 },
  compacto: { familia: "texto", movil: [15, 22], escritorio: [14, 20], em: 0, peso: 400 },
  metadato: { familia: "texto", movil: [12, 16], escritorio: [12, 16], em: 0.02, peso: 600 },
  legal: { familia: "texto", movil: [11, 14], escritorio: [12, 16], em: 0, peso: 500 },
  /* Dato: la cifra de una lista o tabla. Mismo tamaño que «compacto», en la familia de marca. */
  dato: { familia: "marca", movil: [15, 22], escritorio: [14, 20], em: 0, peso: 600 },
  /* Obsoletos: siguen vivos para las pantallas que aún no migran. */
  display: { familia: "marca", movil: [56, 56], escritorio: [72, 72], em: -0.045, peso: 800, usa: "monumental" },
  h3: { familia: "marca", movil: [16, 22], escritorio: [18, 24], em: -0.02, peso: 700 },
  pie: { familia: "texto", movil: [12, 16], escritorio: [12, 16], em: 0.01, peso: 500, usa: "metadato" },
};
const variablesEscala = (modo) =>
  Object.fromEntries(
    Object.entries(escala).flatMap(([n, e]) => {
      const [t, l] = e[modo];
      const p = `--cl-tipografia-escala-${n}`;
      return [
        [`${p}-size`, rem(t)],
        [`${p}-line`, String(Number((l / t).toFixed(4)))],
        [`${p}-tracking`, e.em ? `${e.em}em` : "0"],
        [`${p}-weight`, String(e.peso)],
      ];
    }),
  );
const variablesPeso = Object.fromEntries(Object.entries(pesos).map(([k, v]) => [`--cl-tipografia-peso-${k}`, String(v)]));

/* ---------- Forma, espacio, elevación y medidas ---------- */
export const radios = { celda: 14, chica: 16, tarjeta: 24, bloque: 28, hoja: 32, pildora: 999 };
export const espacios = [4, 8, 12, 16, 24, 32, 48, 64];
const ganadora = (r) => `${r}px 0 ${r}px ${r}px`;
const forma = {
  ...Object.fromEntries(Object.entries(radios).map(([k, r]) => [`--cl-radio-${k}`, px(r)])),
  "--cl-esquina-celda": ganadora(radios.celda),
  "--cl-esquina-chica": ganadora(radios.chica),
  "--cl-esquina-tarjeta": ganadora(radios.tarjeta),
  "--cl-esquina-bloque": ganadora(radios.bloque),
  "--cl-esquina-hoja": `${radios.hoja}px ${radios.hoja}px 0 0`,
};
export const elevaciones = {
  /* La tarjeta se separa por su línea de 1 px, no por sombra. La sombra se guarda para lo que flota o se oprime. */
  "--cl-elevacion-tarjeta": "0 0 0 1px rgba(6,61,39,.09)",
  "--cl-elevacion-flotante": "0 0 0 1px rgba(6,61,39,.08), 0 8px 22px rgba(6,61,39,.14)",
  "--cl-elevacion-capa": "0 -20px 50px rgba(0,0,0,.28)",
  "--cl-elevacion-compra": "inset 0 1px 0 rgba(255,255,255,.4), 0 1px 2px rgba(6,61,39,.16), 0 6px 14px rgba(0,148,86,.20)",
  "--cl-elevacion-accion": "0 1px 2px rgba(0,0,0,.18), 0 6px 14px rgba(0,0,0,.12)",
  "--cl-elevacion-numero": "0 2px 0 rgba(6,61,39,.12)",
  "--cl-elevacion-numero-elegido": "0 2px 3px rgba(0,0,0,.22), 0 5px 10px rgba(0,0,0,.16)",
};
/** Luz de los rellenos grandes: el mismo color con un punto de luz, nunca dos colores distintos. */
export const luces = {
  "--cl-luz-compra": "linear-gradient(180deg,#14C279,#00B86B 55%)",
  "--cl-luz-numero-elegido": "linear-gradient(180deg,#2A322E,#000000 62%)",
  "--cl-luz-trebol": "radial-gradient(120% 95% at 50% 8%,#3AD092 0%,#0FBF77 42%,#00B86B 78%)",
  "--cl-luz-negro": "radial-gradient(110% 130% at 96% 20%,#0A3A27 0%,#04140D 46%,#000000 78%)",
  "--cl-luz-pino": "radial-gradient(120% 120% at 90% 0%,#0B5A3A 0%,#084B30 45%,#063D27 80%)",
};
const medidas = {
  "--cl-margen-movil": "20px",
  "--cl-control-alto": "48px",
  "--cl-control-alto-grande": "56px",
  "--cl-campo-alto": "56px",
  "--cl-chip-alto": "40px",
  "--cl-cabecera-alto": "56px",
  "--cl-tabbar-alto": "64px",
  "--cl-tabbar-margen": "16px",
  "--cl-mesa-movil": "390px",
  "--cl-mesa-movil-alto": "844px",
  "--cl-mesa-panel": "1440px",
  "--cl-mesa-panel-alto": "900px",
  "--cl-menu-lateral": "256px",
  "--cl-detalle-ancho": "432px",
};

/* ---------- Liquid Glass (manual, página 11; dirección, 3.4) ---------- */
/* El velo no está en el manual: sin él, el blanco sobre una foto blanca da 2,76:1. Con él, 5,41:1. */
export const vidrio = {
  "--cl-vidrio-filtro": "blur(20px) saturate(180%)",
  "--cl-vidrio-oscuro-fondo": "rgba(18,18,18,.42)",
  "--cl-vidrio-oscuro-velo": "rgba(18,18,18,.36)",
  "--cl-vidrio-oscuro-borde": "rgba(255,255,255,.22)",
  "--cl-vidrio-oscuro-sombra": "inset 0 1px 0 rgba(255,255,255,.28), 0 8px 24px rgba(0,0,0,.28)",
  "--cl-vidrio-oscuro-texto": "#FFFFFF",
  "--cl-vidrio-oscuro-solido": "#121212",
  "--cl-vidrio-claro-fondo": "rgba(255,255,255,.72)",
  "--cl-vidrio-claro-borde": "rgba(255,255,255,.55)",
  "--cl-vidrio-claro-sombra": "inset 0 1px 0 rgba(255,255,255,.95), 0 0 0 1px rgba(6,61,39,.08), 0 8px 22px rgba(6,61,39,.14)",
  "--cl-vidrio-claro-texto": "#000000",
  "--cl-vidrio-claro-solido": "#FFFFFF",
  /* Degradado para texto directo sobre video. Solo va donde hay texto encima. */
  "--cl-velo-video-arriba": "linear-gradient(180deg,rgba(0,0,0,.62) 0,rgba(0,0,0,0) 100%)",
  "--cl-velo-video-abajo": "linear-gradient(0deg,rgba(0,0,0,.84) 0,rgba(0,0,0,.62) 62%,rgba(0,0,0,0) 100%)",
};

/* ---------- Movimiento (manual, página 12) ---------- */
export const movimientos = {
  "--cl-mov-pulsacion": "120ms",
  "--cl-mov-micro": "150ms",
  "--cl-mov-transicion": "300ms",
  "--cl-mov-confirmacion": "420ms",
  "--cl-mov-celebracion": "600ms",
  "--cl-mov-curva": "cubic-bezier(.2,.8,.2,1)",
  "--cl-mov-giro": "12deg",
  "--cl-mov-escala-pulsado": ".97",
  "--cl-mov-entrada": "8px",
};

/* ---------- Nombres de 2025: apuntan a los valores nuevos y se retiran cuando migren las apps ---------- */
export const alias = {
  "--cl-fondo": "--cl-lienzo",
  "--cl-superficie-2": "--cl-superficie-hundida",
  "--cl-linea": "--cl-borde",
  "--cl-linea-control": "--cl-borde-control",
  "--cl-texto-2": "--cl-texto-terciario",
  "--cl-texto-3": "--cl-texto-deshabilitado",
  "--cl-texto-verde": "--cl-texto-secundario",
  "--cl-error": "--cl-alerta-texto",
  "--cl-tipografia-familia-sans": "--cl-familia-texto",
  "--cl-tipografia-familia-mono": "--cl-familia-marca",
  "--cl-forma-radio-s": "--cl-radio-celda",
  "--cl-forma-radio-m": "--cl-radio-chica",
  "--cl-forma-radio-l": "--cl-radio-bloque",
  "--cl-forma-radio-pildora": "--cl-radio-pildora",
  "--cl-forma-esquina-s": "--cl-esquina-celda",
  "--cl-forma-esquina-m": "--cl-esquina-tarjeta",
  "--cl-forma-esquina-l": "--cl-esquina-bloque",
  "--cl-sombra-1": "--cl-elevacion-tarjeta",
  "--cl-sombra-2": "--cl-elevacion-flotante",
  "--cl-movimiento-giro-angulo": "--cl-mov-giro",
  "--cl-movimiento-giro-duracion": "--cl-mov-celebracion",
  "--cl-movimiento-giro-curva": "--cl-mov-curva",
};
/** Colores crudos de 2025. No cambian dentro de un bloque: usa el papel. */
const crudos = {
  "--cl-color-marca-papel": "#FFFFFF",
  "--cl-color-marca-tinta": "#000000",
  "--cl-color-marca-verde-trebol": "#00B86B",
  "--cl-color-texto-primario": "#000000",
  "--cl-color-texto-secundario": "#5D6A64",
  "--cl-color-texto-sobre-tinta": "#FFFFFF",
  "--cl-color-texto-sobre-tinta-secundario": "#B4C0BA",
  "--cl-color-texto-verde-texto": "#063D27",
  "--cl-color-funcional-error": "#BE123C",
  "--cl-color-funcional-error-sobre-tinta": "#FF8FA3",
  "--cl-color-neutro-50": "#F6F8F7",
  "--cl-color-neutro-100": "#EEF2F0",
  "--cl-color-neutro-200": "#DCE3E0",
  "--cl-color-neutro-300": "#BCC7C2",
  "--cl-color-neutro-400": "#97A39E",
  "--cl-color-neutro-500": "#6F7D77",
  "--cl-color-neutro-600": "#5D6A64",
  "--cl-color-neutro-700": "#3B4743",
  "--cl-color-neutro-800": "#1F2623",
  "--cl-color-neutro-900": "#121212",
};
export const obsoletas = [...Object.keys(alias), ...Object.keys(crudos), "--cl-velo-video"];

/* ---------- Ensamble ---------- */
export const variables = {
  ...papeles,
  ...variablesNumero,
  ...familias,
  ...variablesPeso,
  ...variablesEscala("movil"),
  ...forma,
  ...Object.fromEntries(espacios.map((n, i) => [`--cl-espacio-${i + 1}`, px(n)])),
  ...elevaciones,
  ...luces,
  ...medidas,
  ...vidrio,
  ...movimientos,
};
const deEscritorio = variablesEscala("escritorio");
/** Solo lo que cambia desde 1024 px. */
export const escritorio = Object.fromEntries(Object.entries(deEscritorio).filter(([k, v]) => variables[k] !== v));
export const heredadas = {
  ...crudos,
  "--cl-velo-video":
    "linear-gradient(180deg,rgba(0,0,0,.62) 0,rgba(0,0,0,0) 22%,rgba(0,0,0,0) 45%,rgba(0,0,0,.84) 100%)",
  ...Object.fromEntries(Object.entries(alias).map(([v, n]) => [v, `var(${n})`])),
};

/* ---------- Bloques: los mismos papeles, resueltos sobre un fondo de color ---------- */
const sobreOscuro = {
  "--cl-texto": "#FFFFFF",
  "--cl-texto-secundario": "#B8F5D4",
  "--cl-texto-terciario": "#B4C0BA",
  "--cl-texto-deshabilitado": "#B4C0BA",
  "--cl-borde": "rgba(255,255,255,.16)",
  "--cl-borde-control": "#7D8A84",
  "--cl-borde-campo": "#7D8A84",
  "--cl-accion": "#FFFFFF",
  "--cl-accion-hundida": "#EEF2F0",
  "--cl-sobre-accion": "#000000",
  "--cl-alerta-texto": "#FF8FA3",
  "--cl-alerta-suave": "#3A0D18",
  "--cl-foco": "#FFFFFF",
};
export const bloques = {
  negativo: {
    "--cl-pagina": "#000000",
    "--cl-lienzo": "#000000",
    "--cl-superficie": "#121212",
    "--cl-superficie-hundida": "#1F2623",
    "--cl-superficie-elevada": "#121212",
    ...sobreOscuro,
  },
  pino: {
    "--cl-pagina": "#063D27",
    "--cl-lienzo": "#063D27",
    "--cl-superficie": "#0B4A31",
    "--cl-superficie-hundida": "#0B5236",
    "--cl-superficie-elevada": "#0B4A31",
    ...sobreOscuro,
    "--cl-texto-terciario": "#C3D6CC",
    "--cl-texto-deshabilitado": "#C3D6CC",
    "--cl-borde-control": "#8FB3A2",
    "--cl-borde-campo": "#8FB3A2",
    "--cl-alerta-texto": "#FFB3C1",
  },
  trebol: {
    "--cl-pagina": "#00B86B",
    "--cl-lienzo": "#00B86B",
    "--cl-superficie": "#1FC47E",
    "--cl-superficie-hundida": "#00A35F",
    "--cl-superficie-elevada": "#FFFFFF",
    "--cl-borde": "rgba(0,0,0,.16)",
    "--cl-borde-control": "#000000",
    "--cl-borde-campo": "#000000",
    "--cl-texto": "#000000",
    "--cl-texto-secundario": "#000000",
    "--cl-texto-terciario": "#000000",
    "--cl-texto-deshabilitado": "#000000",
    "--cl-accion": "#000000",
    "--cl-accion-hundida": "#1F2623",
    "--cl-sobre-accion": "#FFFFFF",
    "--cl-alerta-texto": "#000000",
    "--cl-foco": "#000000",
  },
  menta: {
    "--cl-pagina": "#B8F5D4",
    "--cl-lienzo": "#B8F5D4",
    "--cl-superficie": "#CDF8E0",
    "--cl-superficie-hundida": "#9FEBC3",
    "--cl-superficie-elevada": "#FFFFFF",
    "--cl-borde": "rgba(6,61,39,.16)",
    "--cl-borde-control": "#063D27",
    "--cl-borde-campo": "#063D27",
    "--cl-texto": "#000000",
    "--cl-texto-secundario": "#063D27",
    "--cl-texto-terciario": "#063D27",
    "--cl-texto-deshabilitado": "#063D27",
    "--cl-accion": "#000000",
    "--cl-accion-hundida": "#1F2623",
    "--cl-sobre-accion": "#FFFFFF",
    "--cl-foco": "#063D27",
  },
};

/* ---------- Tema por app: data-cl-tema="panel" en la raíz ---------- */
/** Compradores y rifadores comparten el tema base. El panel es denso: controles de 40, esquinas y letra más chicas. */
const panelEscala = { h1: [30, 36], h2: [24, 29], h3: [16, 22], precio: [28, 32], cuerpo: [14, 20], compacto: [14, 20], dato: [14, 20] };
const panelRadios = { celda: 12, chica: 16, tarjeta: 20, bloque: 20 };
export const temasApp = {
  panel: {
    "--cl-control-alto": "40px",
    "--cl-control-alto-grande": "48px",
    "--cl-campo-alto": "40px",
    "--cl-chip-alto": "36px",
    ...Object.fromEntries(Object.entries(panelRadios).map(([k, r]) => [`--cl-radio-${k}`, px(r)])),
    ...Object.fromEntries(Object.entries(panelRadios).map(([k, r]) => [`--cl-esquina-${k}`, ganadora(r)])),
    ...Object.fromEntries(
      Object.entries(panelEscala).flatMap(([n, [t, l]]) => [
        [`--cl-tipografia-escala-${n}-size`, rem(t)],
        [`--cl-tipografia-escala-${n}-line`, String(Number((l / t).toFixed(4)))],
      ]),
    ),
    "--cl-elevacion-compra": "none",
    "--cl-elevacion-accion": "none",
    "--cl-luz-compra": "none",
  },
};

/* ---------- Preferencias de la persona ---------- */
/** «Reducir transparencia» o «aumentar contraste»: el vidrio pasa a sólido con borde. */
export const vidrioSolido = {
  "--cl-vidrio-filtro": "none",
  "--cl-vidrio-oscuro-fondo": "var(--cl-vidrio-oscuro-solido)",
  "--cl-vidrio-oscuro-velo": "transparent",
  "--cl-vidrio-oscuro-borde": "rgba(255,255,255,.48)",
  "--cl-vidrio-oscuro-sombra": "none",
  "--cl-vidrio-claro-fondo": "var(--cl-vidrio-claro-solido)",
  "--cl-vidrio-claro-borde": "#6F7D77",
  "--cl-vidrio-claro-sombra": "0 8px 24px rgba(6,61,39,.12)",
};
export const masContraste = { "--cl-borde": "#6F7D77", "--cl-texto-terciario": "#3B4743" };
/** «Reducir movimiento»: solo opacidad en 150 ms. */
export const menosMovimiento = {
  "--cl-mov-pulsacion": "0ms",
  "--cl-mov-transicion": "150ms",
  "--cl-mov-confirmacion": "150ms",
  "--cl-mov-celebracion": "150ms",
  "--cl-mov-giro": "0deg",
  "--cl-mov-escala-pulsado": "1",
  "--cl-mov-entrada": "0px",
};

/* ---------- Pares de texto y fondo que el sistema usa. Los mide la prueba y los muestra la galería. ---------- */
const T = 4.5;
const G = 3;
export const pares = [
  ["Texto sobre lienzo", "#000000", "#FFFFFF", T],
  ["Texto secundario sobre lienzo", "#063D27", "#FFFFFF", T],
  ["Texto secundario sobre superficie", "#063D27", "#F6F8F7", T],
  ["Texto secundario sobre superficie hundida", "#063D27", "#EEF2F0", T],
  ["Texto terciario sobre lienzo", "#5D6A64", "#FFFFFF", T],
  ["Texto terciario sobre superficie", "#5D6A64", "#F6F8F7", T],
  ["Texto terciario sobre página", "#5D6A64", "#F3F6F4", T],
  ["Contorno de campo sobre lienzo", "#84908A", "#FFFFFF", G],
  ["Contorno de campo sobre página", "#84908A", "#F3F6F4", G],
  ["Texto terciario sobre superficie hundida", "#5D6A64", "#EEF2F0", T],
  ["Botón principal", "#FFFFFF", "#000000", T],
  ["Botón principal pulsado", "#FFFFFF", "#1F2623", T],
  ["Botón de compra (Protagonista)", "#000000", "#00B86B", T],
  ["Botón de compra pulsado", "#000000", "#00A35F", T],
  ["Pino sobre Protagonista", "#063D27", "#00B86B", T],
  ["Texto sobre Energía", "#063D27", "#B8F5D4", T],
  ["Texto sobre Energía pulsada", "#063D27", "#9FEBC3", T],
  ["Negro sobre Energía", "#000000", "#B8F5D4", T],
  ["Blanco sobre Autoridad", "#FFFFFF", "#063D27", T],
  ["Menta sobre Autoridad", "#B8F5D4", "#063D27", T],
  ["Menta sobre Autoridad hundida", "#B8F5D4", "#0B5236", T],
  ["Texto terciario en bloque Pino", "#C3D6CC", "#063D27", T],
  ["Texto terciario en bloque Pino, hundido", "#C3D6CC", "#0B5236", T],
  ["Menta sobre negro", "#B8F5D4", "#000000", T],
  ["Texto terciario en bloque negro", "#B4C0BA", "#000000", T],
  ["Texto terciario en bloque negro, hundido", "#B4C0BA", "#1F2623", T],
  ["Reserva", "#000000", "#FFB800", T],
  ["Botón destructivo", "#FFFFFF", "#E11D48", T],
  ["Botón destructivo pulsado", "#FFFFFF", "#BE123C", T],
  ["Texto de alerta sobre lienzo", "#BE123C", "#FFFFFF", T],
  ["Texto de alerta sobre superficie hundida", "#BE123C", "#EEF2F0", T],
  ["Texto de alerta sobre alerta suave", "#BE123C", "#FFE8ED", T],
  ["Texto de alerta en bloque negro", "#FF8FA3", "#000000", T],
  ["Texto de alerta en bloque Pino", "#FFB3C1", "#063D27", T],
  ...Object.values(estadosNumero).map((e) => [`Número ${e.nombre.toLowerCase()}`, e.texto, e.fondo, T]),
  ["Contorno de casilla sobre lienzo", "#6F7D77", "#FFFFFF", G],
  ["Contorno de casilla sobre superficie", "#6F7D77", "#F6F8F7", G],
  ["Anillo de foco sobre lienzo", "#063D27", "#FFFFFF", G],
  ["Anillo de foco en bloque negro", "#FFFFFF", "#000000", G],
  ["Alerta (ícono) sobre lienzo", "#E11D48", "#FFFFFF", G],
];
/** Vidrio: contra el fondo más claro y el más oscuro que puede quedar debajo. */
export const paresVidrio = [
  ["Vidrio oscuro sobre foto blanca", "#FFFFFF", ["--cl-vidrio-oscuro-velo", "--cl-vidrio-oscuro-fondo"], "#FFFFFF", T],
  ["Vidrio oscuro sobre foto negra", "#FFFFFF", ["--cl-vidrio-oscuro-velo", "--cl-vidrio-oscuro-fondo"], "#000000", T],
  ["Vidrio claro, texto negro, sobre fondo negro", "#000000", ["--cl-vidrio-claro-fondo"], "#000000", T],
  ["Vidrio claro, texto Pino, sobre fondo negro", "#063D27", ["--cl-vidrio-claro-fondo"], "#000000", T],
  ["Vidrio claro, texto negro, sobre lienzo", "#000000", ["--cl-vidrio-claro-fondo"], "#FFFFFF", T],
];
