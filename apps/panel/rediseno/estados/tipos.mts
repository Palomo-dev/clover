export interface Estado {
  nombre: string;
  persona?: string;
  ruta: string;
  /** Tablero del lienzo aprobado con el que se compara: «PerfilRechazar». */
  tablero?: string;
  escenario?: string;
  /** Vuelve los datos a la semilla antes (estados que dependen del reloj de ejemplo). */
  fresco?: boolean;
  /** Clave de .estados.json para pintar dentro del marco: «/perfiles|loading». */
  inyectar?: string;
  /** Aviso de éxito que deja una acción. */
  aviso?: string;
  /** Código que corre en la página antes de la captura. */
  hacer?: string;
  /** false: no hace falta la captura completa. */
  completa?: boolean;
}

/** Personas de ejemplo: Operaciones, Finanzas, Superadministrador, Moderación, Cumplimiento, segunda de Operaciones y la autoridad. */
export const A = "agomez";
export const C = "crios";
export const D = "dcardenas";
export const S = "smejia";
export const V = "vortiz";
export const J = "jtorres";
export const F = "fiscal.01";
