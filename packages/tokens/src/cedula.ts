/**
 * ¿La cédula está bien puesta dentro del marco? Se mira en el teléfono, con una imagen pequeña: no se manda ni se
 * guarda nada. Busca los cuatro bordes de una tarjeta con la proporción de la cédula y que adentro haya algo escrito y
 * enfocado. No dice si es una cédula de verdad: eso lo revisa el servidor con la foto.
 */
export interface Pixeles {
  width: number;
  height: number;
  /** RGBA, fila por fila. */
  data: Uint8Array | Uint8ClampedArray;
}

/** El marco dentro de la imagen, en puntos de la imagen. El alto sale de la proporción de la cédula. */
export interface MarcoEnImagen {
  x: number;
  y: number;
  ancho: number;
}

/** Proporción de la cédula: 85,6 × 54 mm. */
const PROPORCION = 85.6 / 54;
/** Cambio de color (de 255) que cuenta como un borde nítido. */
const BORDE = 16;
const LADO_MINIMO = 0.46;
const PROMEDIO_MINIMO = 0.62;
/** La cédula ocupa al menos esta parte del ancho del marco. */
const ANCHO_MINIMO = 0.76;
/** Cuánto puede salirse del marco, en anchos del marco. */
const SALIDA = 0.045;
/** Parte de lo escrito con cambios marcados. */
const MARCADOS_MINIMO = 0.035;
/** Cuánto del cambio ocurre en un solo punto: con desenfoque baja de 0,35 y enfocada pasa de 0,5. */
const FILO_MINIMO = 0.42;
/** Parte del borde en la que la mesa se distingue de la tarjeta. */
const SEPARADO_MINIMO = 0.6;
const INCLINACIONES = [-0.07, -0.052, -0.035, -0.017, 0, 0.017, 0.035, 0.052, 0.07];

interface Linea {
  en: number;
  nota: number;
}

/** Diferencia entre vecinos, con signo, en el canal que más cambia. */
function cambios({ width: w, height: h, data }: Pixeles, paso: number): Int16Array {
  const g = new Int16Array(w * h);
  for (let y = 2; y < h - 2; y++)
    for (let x = 2; x < w - 2; x++) {
      const i = y * w + x;
      let mayor = 0;
      for (let c = 0; c < 3; c++) {
        // Promedia a lo largo del borde: el grano de la mesa se anula y el borde se queda.
        const lado = paso === 1 ? w : 1;
        let d = 0;
        for (let k = -1; k <= 1; k++) d += (data[(i + k * lado + paso) * 4 + c] ?? 0) - (data[(i + k * lado - paso) * 4 + c] ?? 0);
        if (Math.abs(d) > Math.abs(mayor)) mayor = d;
      }
      g[i] = mayor / 3;
    }
  return g;
}

/** Las mejores rectas (casi verticales u horizontales) entre dos posiciones, con el cambio en el sentido que se pide. */
function rectas(g: Int16Array, w: number, h: number, vertical: boolean, desde: number, hasta: number, signo: number, centro: number, largo: number): Linea[] {
  const todas: Linea[] = [];
  const tope = vertical ? w : h;
  const a = Math.round(centro - largo / 2);
  const b = Math.round(centro + largo / 2);
  for (let en = Math.max(2, Math.round(desde)); en <= Math.min(tope - 3, Math.round(hasta)); en++) {
    let nota = 0;
    for (const inclina of INCLINACIONES) {
      let suma = 0;
      for (let k = a; k <= b; k += 2) {
        const p = Math.round(en + inclina * (k - centro));
        if (p < 2 || p > tope - 3) continue;
        // Un cambio al revés resta: un código de barras sube y baja, el borde de la cédula solo va en un sentido.
        const v = signo * (g[vertical ? k * w + p : p * w + k] ?? 0);
        suma += Math.max(-1, Math.min(1, v / BORDE));
      }
      nota = Math.max(nota, suma / (Math.floor((b - a) / 2) + 1));
    }
    if (nota >= LADO_MINIMO) todas.push({ en, nota });
  }
  todas.sort((x, y) => y.nota - x.nota);
  const buenas: Linea[] = [];
  for (const l of todas) if (buenas.length < 6 && buenas.every((o) => Math.abs(o.en - l.en) > 3)) buenas.push(l);
  return buenas;
}

/** `p` es lo que se ve en el marco, con un poco de aire alrededor. */
export function cedulaEncuadrada(p: Pixeles, { x: x0, y: y0, ancho: marco }: MarcoEnImagen): boolean {
  const { width: w, height: h } = p;
  const alto = marco / PROPORCION;
  const cx = x0 + marco / 2;
  const cy = y0 + alto / 2;
  const gx = cambios(p, 1);
  const gy = cambios(p, w);
  const fuera = SALIDA * marco;
  const dentro = (1 - ANCHO_MINIMO) * marco + 1;
  const dentroV = alto - (ANCHO_MINIMO * marco) / PROPORCION + 1;
  // La cédula es más clara que la mesa por los cuatro lados, o más oscura por los cuatro.
  for (const signo of [1, -1]) {
    const tramoV = alto * 0.66;
    const tramoH = marco * 0.66;
    const izquierda = rectas(gx, w, h, true, x0 - fuera, x0 + dentro, signo, cy, tramoV);
    const derecha = rectas(gx, w, h, true, x0 + marco - dentro, x0 + marco + fuera, -signo, cy, tramoV);
    if (!izquierda.length || !derecha.length) continue;
    const arriba = rectas(gy, w, h, false, y0 - fuera, y0 + dentroV, signo, cx, tramoH);
    const abajo = rectas(gy, w, h, false, y0 + alto - dentroV, y0 + alto + fuera, -signo, cx, tramoH);
    for (const i of izquierda)
      for (const d of derecha)
        for (const s of arriba)
          for (const b of abajo) {
            const ancho = d.en - i.en;
            const forma = ancho / (b.en - s.en) / PROPORCION;
            if (ancho < ANCHO_MINIMO * marco || forma < 0.92 || forma > 1.08) continue;
            if ((i.nota + d.nota + s.nota + b.nota) / 4 < PROMEDIO_MINIMO) continue;
            if (![separa(p, true, i.en, -1, s.en, b.en), separa(p, true, d.en, 1, s.en, b.en), separa(p, false, s.en, -1, i.en, d.en), separa(p, false, b.en, 1, i.en, d.en)].every(Boolean)) continue;
            if (escritaYEnfocada(p, gx, i.en, d.en, s.en, b.en)) return true;
          }
  }
  return false;
}

/** Al otro lado del borde está la mesa, y sigue estando más allá: un renglón de texto también corta, pero vuelve el papel. */
function separa({ width: w, height: h, data }: Pixeles, vertical: boolean, en: number, afuera: number, desde: number, hasta: number): boolean {
  const tope = vertical ? w : h;
  const aire = (hasta - desde) * 0.12;
  let puntos = 0;
  let distintos = 0;
  for (let k = Math.ceil(desde + aire); k < hasta - aire; k += 2) {
    const punto = (lejos: number, c: number) => {
      const q = Math.max(0, Math.min(tope - 1, en + lejos * afuera));
      return data[(vertical ? k * w + q : q * w + k) * 4 + c] ?? 0;
    };
    puntos++;
    // La recta puede ir inclinada: se mira a cuatro puntos adentro y a tres distancias afuera.
    if ([5, 7, 9].every((lejos) => [0, 1, 2].some((c) => Math.abs(punto(lejos, c) - punto(-4, c)) > BORDE))) distintos++;
  }
  return distintos > puntos * SEPARADO_MINIMO;
}

/** Adentro hay letras (muchos cambios) y se ven con filo: en una foto movida o desenfocada el cambio se reparte. */
function escritaYEnfocada({ width: w, data }: Pixeles, gx: Int16Array, izquierda: number, derecha: number, arriba: number, abajo: number): boolean {
  const luz = (i: number) => (data[i * 4] ?? 0) * 0.3 + (data[i * 4 + 1] ?? 0) * 0.6 + (data[i * 4 + 2] ?? 0) * 0.1;
  const aire = (derecha - izquierda) * 0.06;
  let puntos = 0;
  let marcados = 0;
  let cerca = 0;
  let lejos = 0;
  for (let y = Math.ceil(arriba + aire); y < abajo - aire; y++)
    for (let x = Math.ceil(izquierda + aire); x < derecha - aire; x++) {
      const i = y * w + x;
      puntos++;
      if (Math.abs(gx[i] ?? 0) > BORDE) marcados++;
      const aDos = Math.abs(2 * luz(i) - luz(i + 2) - luz(i - 2));
      if (aDos <= 12) continue;
      lejos += aDos;
      cerca += Math.abs(2 * luz(i) - luz(i + 1) - luz(i - 1));
    }
  return marcados > puntos * MARCADOS_MINIMO && cerca > lejos * FILO_MINIMO;
}

/** Lo que se mira por fuera del marco a cada lado, en anchos del marco. */
const AIRE = 0.12;
/** Ancho de la imagen que se mira: alcanza para ver los bordes y tarda milésimas. */
export const ANCHO_MIRADA = 240;

export interface Rectangulo {
  x: number;
  y: number;
  ancho: number;
  alto: number;
}

/** El pedazo de la foto que se ve en el marco, con un poco de aire. La cámara llena su vista y recorta lo que sobra. */
export function recorteDelMarco(foto: { width: number; height: number }, area: { ancho: number; alto: number }, marco: Rectangulo) {
  const escala = Math.max(area.ancho / foto.width, area.alto / foto.height);
  const ancho = marco.ancho / escala;
  const alto = marco.alto / escala;
  const x = (marco.x - (area.ancho - foto.width * escala) / 2) / escala;
  const y = (marco.y - (area.alto - foto.height * escala) / 2) / escala;
  const aire = ancho * AIRE;
  // Un marco casi tan ancho como la pantalla deja menos aire a los lados: se recorta lo que haya.
  const originX = Math.max(0, Math.round(x - aire));
  const originY = Math.max(0, Math.round(y - aire));
  return {
    recorte: { originX, originY, width: Math.min(foto.width, Math.round(x + ancho + aire)) - originX, height: Math.min(foto.height, Math.round(y + alto + aire)) - originY },
    marco: { x: x - originX, y: y - originY, ancho },
  };
}
