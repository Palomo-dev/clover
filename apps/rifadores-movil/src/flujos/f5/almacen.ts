/**
 * Datos locales del asistente que el `BorradorRifa` del paquete aún no guarda: archivos
 * elegidos (fotos, video, evidencias, póliza propia), seriales, lectura del asistente y medio
 * de pago. Viven en memoria mientras la app está abierta (ver «datos que le faltan al
 * repositorio» en el informe del flujo 5).
 */
import { useSyncExternalStore } from "react";
import { LECTURA_FACTURA, MB, type MedioPago } from "./datos";

export type EstadoCarga = "vacia" | "subiendo" | "lista" | "error-formato" | "error-tamano" | "ilegible" | "error-video-largo" | "error-video-horizontal";

export interface ArchivoLocal {
  id: string;
  nombre: string;
  bytes: number;
  uri?: string;
  estado: EstadoCarga;
  /** 0 a 100 mientras sube. */
  progreso: number;
  /** Duración en segundos (video). */
  duracion?: number;
  /** Mensaje de la revisión previa (`validarArchivo`) cuando el archivo no sirve. */
  mensaje?: string;
}

export type IdCarga = "factura" | "chasis" | "propiedad" | "poliza";
export type EstadoLectura = "ninguna" | "leyendo" | "leida" | "confirmada" | "no-pudo";

export interface DatosF5 {
  fotos: ArchivoLocal[];
  video: ArchivoLocal | null;
  cargas: Partial<Record<IdCarga, ArchivoLocal>>;
  vin: string;
  motor: string;
  lectura: EstadoLectura;
  /** Etiqueta de la categoría elegida (el tipo del paquete agrupa varias en «Otros»). */
  categoriaTexto: string | null;
  polizaPropia: { aseguradora: string; numero: string; vigenteHasta: string | null };
  /** Cotización con la aseguradora aliada elegida en R11. */
  cotizacionElegida: boolean;
  medioPago: MedioPago;
  accesoLimitado: boolean;
}

const inicial = (): DatosF5 => ({
  fotos: [],
  video: null,
  cargas: {},
  vin: "",
  motor: "",
  lectura: "ninguna",
  categoriaTexto: null,
  polizaPropia: { aseguradora: "", numero: "", vigenteHasta: null },
  cotizacionElegida: false,
  medioPago: "PSE",
  accesoLimitado: false,
});

let datos: DatosF5 = inicial();
const oyentes = new Set<() => void>();

export function leerF5(): DatosF5 {
  return datos;
}

export function cambiarF5(cambios: Partial<DatosF5> | ((d: DatosF5) => Partial<DatosF5>)) {
  const c = typeof cambios === "function" ? cambios(datos) : cambios;
  datos = { ...datos, ...c };
  oyentes.forEach((o) => o());
}

export function reiniciarF5() {
  datos = inicial();
  oyentes.forEach((o) => o());
}

const suscribir = (o: () => void) => {
  oyentes.add(o);
  return () => {
    oyentes.delete(o);
  };
};

export function useDatosF5(): DatosF5 {
  return useSyncExternalStore(suscribir, leerF5, leerF5);
}

let secuencia = 0;
export const nuevoIdArchivo = () => `AR-${++secuencia}`;

const lista = (nombre: string, bytes: number, extra: Partial<ArchivoLocal> = {}): ArchivoLocal => ({
  id: nuevoIdArchivo(),
  nombre,
  bytes,
  estado: "lista",
  progreso: 100,
  ...extra,
});

/** Archivos del ejemplo de `f5.md` (marcadores sin imagen real). */
export function sembrarEjemploF5() {
  cambiarF5({
    fotos: Array.from({ length: 5 }, (_, i) => lista(`foto-${i + 1}.jpg`, 2.1 * MB)),
    video: lista("video-premio.mp4", 38.5 * MB, { duracion: 42 }),
    cargas: {
      factura: lista("factura-moto.pdf", 1.2 * MB),
      chasis: lista("chasis.jpg", 2.4 * MB),
      propiedad: lista("certificado-inventario.pdf", 1.6 * MB),
    },
    vin: LECTURA_FACTURA.vin,
    motor: LECTURA_FACTURA.motor,
    lectura: "confirmada",
    categoriaTexto: "Motos",
    cotizacionElegida: true,
  });
}

export const archivoLista = lista;

/**
 * Subida simulada: avanza el progreso y deja el archivo «lista». Devuelve una función para
 * cancelar. `actualizar` recibe cada paso para que la pantalla lo guarde donde corresponda.
 */
export function simularSubida(actualizar: (progreso: number, terminado: boolean) => void, { hasta = 100, ms = 1800 } = {}) {
  let p = 0;
  const paso = 100 / (ms / 120);
  const t = setInterval(() => {
    p = Math.min(hasta, p + paso);
    const fin = p >= 100;
    actualizar(Math.round(p), fin);
    if (p >= hasta) clearInterval(t);
  }, 120);
  return () => clearInterval(t);
}
