/**
 * Ilustraciones de las categorías de premio (lienzo aprobado «Intereses»): dibujos propios de Clover, en negro con un
 * acento. No son íconos de interfaz: van grandes (28 a 48) en los intereses y donde una rifa todavía no tiene foto.
 *
 * Los colores van por papel: «tinta» es el dibujo, «acento» el relleno y «fondo» lo que hay detrás.
 */
export type NombreCategoria =
  | "motos"
  | "carros"
  | "tecnologia"
  | "hogar"
  | "electrodomesticos"
  | "viajes"
  | "deportes"
  | "videojuegos"
  | "musica"
  | "herramientas";

export type PapelIlustracion = "tinta" | "acento" | "fondo";

export interface NodoIlustracion {
  tipo: "g" | "path" | "circle" | "rect";
  /** Atributos SVG en camelCase; en `fill` y `stroke`, un papel o «none». */
  atributos: Readonly<Record<string, string | number>>;
  hijos?: readonly NodoIlustracion[];
}

export const CAJA_ILUSTRACION = "0 0 48 48";

export const ilustraciones: Readonly<Record<NombreCategoria, readonly NodoIlustracion[]>> = {
  motos: [
    { tipo: "circle", atributos: { cx: 11, cy: 33, r: 7.5, fill: "acento", stroke: "tinta", strokeWidth: 5 } },
    { tipo: "circle", atributos: { cx: 37, cy: 33, r: 7.5, fill: "acento", stroke: "tinta", strokeWidth: 5 } },
    { tipo: "path", atributos: { d: "M30 11l7 21", stroke: "tinta", strokeWidth: 4, strokeLinecap: "round", fill: "none" } },
    { tipo: "path", atributos: { d: "M25 10h6", stroke: "tinta", strokeWidth: 4, strokeLinecap: "round", fill: "none" } },
    { tipo: "path", atributos: { d: "M3 19c5-1 9 0 13 2h17l2 5-7 9H19l-4-7c-4-2-8-4-12-4z", fill: "tinta" } },
    { tipo: "path", atributos: { d: "M16 20c2-6 13-8 17-1l1 3H17z", fill: "acento", stroke: "tinta", strokeWidth: 2.5, strokeLinejoin: "round" } },
    { tipo: "circle", atributos: { cx: 37, cy: 16, r: 3.5, fill: "tinta" } },
  ],
  carros: [
    { tipo: "g", atributos: { transform: "translate(-.5 5) scale(.41)" }, hijos: [
      { tipo: "path", atributos: { d: "M10 58c0-8 4-13 13-14l12-14c3-4 7-6 12-6h22c6 0 10 2 14 6l11 13c12 1 17 6 17 15v5a3 3 0 0 1-3 3H13a3 3 0 0 1-3-3z", fill: "tinta" } },
      { tipo: "path", atributos: { d: "M41 42l9-10h13v10zM68 32h7c3 0 5 1 7 3l6 7H68z", fill: "acento" } },
      { tipo: "circle", atributos: { cx: 34, cy: 66, r: 11, fill: "acento", stroke: "tinta", strokeWidth: 7 } },
      { tipo: "circle", atributos: { cx: 88, cy: 66, r: 11, fill: "acento", stroke: "tinta", strokeWidth: 7 } },
    ] },
  ],
  tecnologia: [
    { tipo: "rect", atributos: { x: 4, y: 8, width: 33, height: 24, rx: 4, fill: "tinta" } },
    { tipo: "rect", atributos: { x: 8, y: 12, width: 25, height: 16, rx: 1.5, fill: "acento" } },
    { tipo: "path", atributos: { d: "M2 36h28", stroke: "tinta", strokeWidth: 5, strokeLinecap: "round", fill: "none" } },
    { tipo: "rect", atributos: { x: 29, y: 17, width: 17, height: 27, rx: 5, fill: "tinta", stroke: "fondo", strokeWidth: 3 } },
    { tipo: "path", atributos: { d: "M35 39h5", stroke: "acento", strokeWidth: 2.5, strokeLinecap: "round", fill: "none" } },
  ],
  hogar: [
    { tipo: "path", atributos: { d: "M9 23v-6a8 8 0 0 1 8-8h14a8 8 0 0 1 8 8v6z", fill: "acento" } },
    { tipo: "path", atributos: { d: "M4 25a5 5 0 0 1 10 0v4h20v-4a5 5 0 0 1 10 0v9a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z", fill: "tinta" } },
    { tipo: "path", atributos: { d: "M11 38v4M37 38v4", stroke: "tinta", strokeWidth: 4, strokeLinecap: "round", fill: "none" } },
  ],
  electrodomesticos: [
    { tipo: "rect", atributos: { x: 8, y: 4, width: 32, height: 40, rx: 6, fill: "tinta" } },
    { tipo: "circle", atributos: { cx: 24, cy: 28, r: 10.5, fill: "acento" } },
    { tipo: "path", atributos: { d: "M16 29c3-3 5 2 8 0s5-2 8 0a8 8 0 0 1-16 0z", fill: "tinta" } },
    { tipo: "circle", atributos: { cx: 15, cy: 11, r: 2.2, fill: "acento" } },
    { tipo: "path", atributos: { d: "M27 11h7", stroke: "acento", strokeWidth: 3, strokeLinecap: "round", fill: "none" } },
  ],
  viajes: [
    { tipo: "circle", atributos: { cx: 24, cy: 24, r: 20, fill: "acento" } },
    { tipo: "g", atributos: { transform: "rotate(45 24 24) translate(0 0) scale(2)" }, hijos: [
      { tipo: "path", atributos: { d: "M21 16v-2l-8-5V3.5C13 2.670 12.330 2 11.5 2S10 2.670 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z", fill: "tinta" } },
    ] },
  ],
  deportes: [
    { tipo: "circle", atributos: { cx: 24, cy: 24, r: 18.5, fill: "acento", stroke: "tinta", strokeWidth: 4 } },
    { tipo: "path", atributos: { d: "M24 6v36M6 24h36M11.5 11c7 7 7 19 0 26M36.5 11c-7 7-7 19 0 26", stroke: "tinta", strokeWidth: 3.2, fill: "none" } },
  ],
  videojuegos: [
    { tipo: "path", atributos: { d: "M14 12h20c6 0 9 4 10 10l1.5 10c.7 5-5 8-8.5 4l-5-6H16l-5 6c-3.5 4-9.2 1-8.5-4L4 22c1-6 4-10 10-10z", fill: "tinta" } },
    { tipo: "path", atributos: { d: "M15 17.5v8M11 21.5h8", stroke: "acento", strokeWidth: 3.5, strokeLinecap: "round", fill: "none" } },
    { tipo: "circle", atributos: { cx: 35, cy: 18.5, r: 2.5, fill: "acento" } },
    { tipo: "circle", atributos: { cx: 30.5, cy: 23.5, r: 2.5, fill: "acento" } },
  ],
  musica: [
    { tipo: "g", atributos: { transform: "rotate(40 24 24)" }, hijos: [
      { tipo: "path", atributos: { d: "M24 3v22", stroke: "tinta", strokeWidth: 5, strokeLinecap: "round", fill: "none" } },
      { tipo: "path", atributos: { d: "M19 4h10M19 9h10", stroke: "tinta", strokeWidth: 3, strokeLinecap: "round", fill: "none" } },
      { tipo: "path", atributos: { d: "M24 20c5 0 8 2 8 6 0 3 4 5 4 11 0 6-5 10-12 10s-12-4-12-10c0-6 4-8 4-11 0-4 3-6 8-6z", fill: "acento", stroke: "tinta", strokeWidth: 4 } },
      { tipo: "circle", atributos: { cx: 24, cy: 31, r: 4, fill: "tinta" } },
      { tipo: "path", atributos: { d: "M19 40h10", stroke: "tinta", strokeWidth: 3, strokeLinecap: "round", fill: "none" } },
    ] },
  ],
  herramientas: [
    { tipo: "g", atributos: { transform: "rotate(-45 24 24)" }, hijos: [
      { tipo: "rect", atributos: { x: 20, y: 17, width: 8, height: 29, rx: 4, fill: "acento", stroke: "tinta", strokeWidth: 3 } },
      { tipo: "path", atributos: { d: "M10 6h20c5 0 9 3 10 9h-9c-1-1-2-1-3-1H10a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z", fill: "tinta" } },
    ] },
  ],
};

export const nombresCategoria = Object.keys(ilustraciones) as NombreCategoria[];

export const esCategoria = (nombre: string): nombre is NombreCategoria => Object.hasOwn(ilustraciones, nombre);

/** Atributos con los papeles ya convertidos en colores. */
export function colorear(nodo: NodoIlustracion, colores: Readonly<Record<PapelIlustracion, string>>): Record<string, string | number> {
  const salida: Record<string, string | number> = { ...nodo.atributos };
  for (const clave of ["fill", "stroke"]) {
    const papel = salida[clave];
    if (papel === "tinta" || papel === "acento" || papel === "fondo") salida[clave] = colores[papel];
  }
  return salida;
}
