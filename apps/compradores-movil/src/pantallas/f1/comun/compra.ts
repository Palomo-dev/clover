/**
 * Estado del recorrido de compra del flujo 1 (C4 → C5 → C6 → C7/C8) que no vive en el repositorio:
 * la reserva en curso (también la que espera a que la persona ingrese), el último medio de pago,
 * la selección sin reservar de cada rifa (se conserva 10 minutos) y avisos de una sola vez.
 * Es memoria del proceso, como el estado de navegación: se pierde al cerrar la app.
 */
import { DURACION_RESERVA_MS, type MedioPago } from "@clover/datos-compradores";

/** Id de ruta para una reserva que aún no existe en el repositorio (sin sesión). */
export const RESERVA_PENDIENTE = "pendiente";

export interface ReservaEnCurso {
  rifaId: string;
  numeros: string[];
  /** ISO de vencimiento. */
  vence: string;
  /** null mientras la reserva espera a que la persona ingrese (C5). */
  reservaId: string | null;
}

let enCurso: ReservaEnCurso | null = null;
let medio: MedioPago | null = null;
let pistaVista = false;
let silenciado = false;
let propuestaVista = false;
const selecciones = new Map<string, { numeros: string[]; hasta: number }>();
const ultimosPagos = new Map<string, { medio: MedioPago; fecha: string; referencia?: string }>();

export const compra = {
  enCurso: (): ReservaEnCurso | null => enCurso,
  setEnCurso(r: ReservaEnCurso | null) {
    enCurso = r;
  },
  /** Reserva en curso si corresponde a ese id de ruta (o a la pendiente). */
  enCursoPara(reservaId: string): ReservaEnCurso | null {
    if (!enCurso) return null;
    if (reservaId === RESERVA_PENDIENTE) return enCurso.reservaId === null ? enCurso : null;
    return enCurso.reservaId === reservaId ? enCurso : null;
  },

  medio: (): MedioPago | null => medio,
  setMedio(m: MedioPago) {
    medio = m;
  },

  registrarPago(reservaId: string, m: MedioPago, fecha: string, referencia?: string) {
    ultimosPagos.set(reservaId, { medio: m, fecha, ...(referencia ? { referencia } : {}) });
  },
  pago: (reservaId: string) => ultimosPagos.get(reservaId) ?? null,

  /** Selección sin reservar de una rifa, si no han pasado 10 minutos. */
  seleccion(rifaId: string, ahora = Date.now()): string[] {
    const s = selecciones.get(rifaId);
    if (!s || s.hasta < ahora) return [];
    return s.numeros;
  },
  guardarSeleccion(rifaId: string, numeros: string[], ahora = Date.now()) {
    if (numeros.length === 0) selecciones.delete(rifaId);
    else selecciones.set(rifaId, { numeros, hasta: ahora + DURACION_RESERVA_MS });
  },

  pistaVista: () => pistaVista,
  marcarPista() {
    pistaVista = true;
  },
  silenciado: () => silenciado,
  setSilenciado(v: boolean) {
    silenciado = v;
  },

  /** «¿Quieres ver más?» sale una sola vez mientras la app esté abierta. */
  propuestaVista: () => propuestaVista,
  marcarPropuesta() {
    propuestaVista = true;
  },

  /** Solo para pruebas. */
  reiniciar() {
    enCurso = null;
    medio = null;
    pistaVista = false;
    silenciado = false;
    propuestaVista = false;
    selecciones.clear();
    ultimosPagos.clear();
  },
};
