/**
 * El acta a medio llenar: permisos, fotos ya subidas (su referencia), firmas dibujadas y casillas. Se guarda en los
 * archivos privados de la app, porque la cámara puede cerrar Clover en celulares con poca memoria. Se borra al
 * registrar el acta y al cerrar sesión. En web queda en memoria.
 */
import { Directory, File, Paths } from "expo-file-system";
import { useCallback, useRef, useState } from "react";
import { Platform } from "react-native";
import type { Firma } from "./firma";

export interface FotoActa {
  nombre: string;
  uri?: string;
  hora: string;
  estado: "subiendo" | "lista" | "error";
  referencia?: string;
  mensaje?: string;
  /** Un PDF en lugar de una foto. */
  documento?: boolean;
}

export type ClaveFoto = "premio" | "ganador" | "tarjeta";
export type ClaveFirma = "entrega" | "recibe";

export interface BorradorActa {
  permisoFotos: boolean;
  permisoPerfil: boolean;
  fotos: Partial<Record<ClaveFoto, FotoActa>>;
  firmas: Partial<Record<ClaveFirma, { firma: Firma; hora: string }>>;
  declaro: boolean;
  /** El que le llega a quien ganó. No se guarda en el celular. */
  codigo: string;
  cedulaVista: boolean;
  declaracionGanador?: FotoActa;
  /** «09:41»: la última vez que se guardó. */
  guardado?: string;
}

export const ACTA_VACIA: BorradorActa = { permisoFotos: false, permisoPerfil: false, fotos: {}, firmas: {}, declaro: false, codigo: "", cedulaVista: false };

const memoria = new Map<string, BorradorActa>();
const CARPETA = "actas";
const nativo = Platform.OS !== "web";
const archivoDe = (clave: string) => new File(Paths.document, CARPETA, `${clave.replace(/[^\w-]+/g, "-")}.json`);
export const horaAhora = () => new Date(Date.now() - 5 * 3600_000).toISOString().slice(11, 16);

/** Lo que estaba subiendo cuando se cerró la app no llegó: hay que repetirlo. */
const alAbrir = (b: BorradorActa): BorradorActa => {
  const revisar = (f?: FotoActa): FotoActa | undefined => (f?.estado === "subiendo" ? { ...f, estado: "error", mensaje: "No terminó de subir. Repítela." } : f);
  return { ...b, fotos: { premio: revisar(b.fotos.premio), ganador: revisar(b.fotos.ganador), tarjeta: revisar(b.fotos.tarjeta) }, declaracionGanador: revisar(b.declaracionGanador) };
};

export function leerActa(clave: string): BorradorActa | null {
  const m = memoria.get(clave);
  if (m) return m;
  if (!nativo) return null;
  try {
    const a = archivoDe(clave);
    return a.exists ? alAbrir({ ...ACTA_VACIA, ...(JSON.parse(a.textSync()) as BorradorActa) }) : null;
  } catch {
    return null;
  }
}

function guardarActa(clave: string, b: BorradorActa) {
  memoria.set(clave, b);
  if (!nativo) return;
  try {
    const carpeta = new Directory(Paths.document, CARPETA);
    if (!carpeta.exists) carpeta.create({ intermediates: true });
    const a = archivoDe(clave);
    if (!a.exists) a.create();
    // El código es de quien ganó: no queda escrito.
    a.writeSync(JSON.stringify({ ...b, codigo: "" }));
  } catch {
    // Sin espacio en el celular el acta sigue en memoria.
  }
}

export function borrarActa(clave: string) {
  memoria.delete(clave);
  if (!nativo) return;
  try {
    const a = archivoDe(clave);
    if (a.exists) a.delete();
  } catch {
    // Nada que borrar.
  }
}

/** Al cerrar sesión no queda ninguna firma ni foto en el celular. */
export function borrarActas() {
  memoria.clear();
  if (!nativo) return;
  try {
    const carpeta = new Directory(Paths.document, CARPETA);
    if (carpeta.exists) carpeta.delete();
  } catch {
    // Nada que borrar.
  }
}

export function useActa(clave: string, inicial?: BorradorActa) {
  const [b, setB] = useState<BorradorActa>(() => inicial ?? leerActa(clave) ?? ACTA_VACIA);
  const ultimo = useRef(b);
  const cambiar = useCallback(
    (c: Partial<BorradorActa> | ((x: BorradorActa) => Partial<BorradorActa>)) => {
      const antes = ultimo.current;
      ultimo.current = { ...antes, ...(typeof c === "function" ? c(antes) : c), guardado: horaAhora() };
      setB(ultimo.current);
      if (!inicial) guardarActa(clave, ultimo.current);
    },
    [clave, inicial],
  );
  /** Lo último, aunque todavía no se haya vuelto a dibujar. */
  const actual = useCallback(() => ultimo.current, []);
  return { b, cambiar, actual, borrar: useCallback(() => borrarActa(clave), [clave]) };
}
