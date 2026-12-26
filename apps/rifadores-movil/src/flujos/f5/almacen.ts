/**
 * Datos locales del asistente que el `BorradorRifa` del paquete aún no guarda: archivos
 * elegidos (fotos, video, evidencias, póliza propia), seriales, lectura del asistente y medio
 * de pago. Viven en memoria mientras la app está abierta (ver «datos que le faltan al
 * repositorio» en el informe del flujo 5).
 */
import { useSyncExternalStore } from "react";
import { Platform } from "react-native";
import { ErrorRepositorio, type BorradorRifa, type PropositoArchivo, type RepositorioRifadores } from "@clover/datos-rifadores";
import { LECTURA_FACTURA, MB, type MedioPago } from "./datos";

export type EstadoCarga = "vacia" | "subiendo" | "lista" | "error-formato" | "error-tamano" | "ilegible" | "error-video-largo" | "error-video-horizontal";

export interface ArchivoLocal {
  id: string;
  nombre: string;
  bytes: number;
  uri?: string;
  /** Referencia que dio el servidor al subirlo (`ARC-…`): es lo que se guarda en la rifa. */
  referencia?: string;
  estado: EstadoCarga;
  /** 0 a 100 mientras sube. */
  progreso: number;
  /** Duración en segundos (video). */
  duracion?: number;
  /** Hora en que terminó de subir («09:32»). */
  subida?: string;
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
      factura: lista("factura-moto.pdf", 1.2 * MB, { subida: "09:32" }),
      chasis: lista("chasis.jpg", 2.4 * MB),
      propiedad: lista("certificado-inventario.pdf", 1.6 * MB, { subida: "09:36" }),
    },
    vin: LECTURA_FACTURA.vin,
    motor: LECTURA_FACTURA.motor,
    lectura: "confirmada",
    categoriaTexto: "Motos",
    cotizacionElegida: true,
  });
}

export const archivoLista = lista;

/** Archivos de un borrador del servidor: solo se conocen sus referencias, así que van sin vista previa ni peso. */
export function sembrarDesdeBorrador(b: BorradorRifa) {
  const de = (nombre: string, referencia: string) => lista(nombre, 0, { referencia });
  const ev = (id: string) => b.evidencias.find((e) => e.id === id);
  const cargas: DatosF5["cargas"] = {};
  for (const [id, clave, nombre] of [["factura", "factura", "Factura de compra"], ["serial", "chasis", "Foto del serial"], ["propiedad", "propiedad", "Prueba de propiedad"]] as const) {
    const ref = ev(id)?.archivo;
    if (ref) cargas[clave] = de(nombre, ref);
  }
  if (b.poliza?.documentoRef) cargas.poliza = de("Póliza", b.poliza.documentoRef);
  const s = ev("serial")?.datos;
  cambiarF5({
    ...inicial(),
    fotos: (b.premio.fotosRef ?? []).map((r, i) => de(`Foto ${i + 1}`, r)),
    video: b.premio.videoRef ? de("Video del premio", b.premio.videoRef) : null,
    cargas,
    vin: String(s?.vin ?? s?.serial ?? s?.imei ?? ""),
    motor: String(s?.numero_motor ?? ""),
    polizaPropia: { aseguradora: "", numero: b.poliza?.numero ?? "", vigenteHasta: null },
  });
}

const TIPOS: Record<string, string> = { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm" };

/** Sube el archivo al servidor y devuelve su referencia. */
export async function subirAlServidor(repo: Pick<RepositorioRifadores, "subirArchivo">, proposito: PropositoArchivo, archivo: { uri: string; nombre: string; tipo?: string | null }): Promise<string> {
  const type = archivo.tipo || TIPOS[archivo.nombre.split(".").pop()?.toLowerCase() ?? ""] || "application/octet-stream";
  // En la versión de navegador de Expo la dirección es `blob:` y se manda el contenido; en el celular, la dirección del archivo.
  const contenido = Platform.OS === "web" ? await (await fetch(archivo.uri)).blob() : { uri: archivo.uri, name: archivo.nombre, type };
  return (await repo.subirArchivo(proposito, contenido, archivo.nombre)).referencia;
}

/**
 * Sube un archivo elegido: con la API, al servidor (queda su referencia); con el ejemplo, simulado.
 * `actualizar` recibe lo que cambia del archivo. Devuelve una función para cancelar.
 */
export function subir(repo: RepositorioRifadores, proposito: PropositoArchivo, archivo: ArchivoLocal, tipo: string | null | undefined, actualizar: (cambio: Partial<ArchivoLocal>) => void): () => void {
  if (repo.origen === "ejemplo") return simularSubida((progreso, fin) => actualizar({ progreso, estado: fin ? "lista" : "subiendo" }));
  let vigente = true;
  actualizar({ progreso: 40, estado: "subiendo" });
  subirAlServidor(repo, proposito, { uri: archivo.uri ?? "", nombre: archivo.nombre, tipo: tipo ?? null }).then(
    (referencia) => vigente && actualizar({ progreso: 100, estado: "lista", referencia }),
    (e: unknown) =>
      vigente && actualizar({ progreso: 0, estado: "error-formato", mensaje: e instanceof ErrorRepositorio && e.codigo !== "red" ? e.message : "No pudimos subir el archivo. Revisa tu conexión y vuelve a intentar." }),
  );
  return () => {
    vigente = false;
  };
}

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
