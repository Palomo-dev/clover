/**
 * Estado compartido entre rutas del flujo 2 que no pasa por el repositorio:
 * - las fotos de C13 (la cámara y la selfie son rutas aparte y devuelven la foto a la principal);
 * - el código que leyó el escáner de C15 para el verificador.
 * Vive en memoria mientras la app está abierta («Tus fotos siguen aquí»).
 */
import { useEffect, useState, useSyncExternalStore } from "react";

type Oyente = () => void;

function crearAlmacen<T>(inicial: T) {
  let valor = inicial;
  const oyentes = new Set<Oyente>();
  return {
    leer: () => valor,
    escribir: (nuevo: T) => {
      valor = nuevo;
      oyentes.forEach((o) => o());
    },
    suscribir: (o: Oyente) => {
      oyentes.add(o);
      return () => {
        oyentes.delete(o);
      };
    },
  };
}

/* ---------- C13 · Fotos ---------- */

export type LadoFoto = "frente" | "reverso" | "selfie";
export interface Captura {
  uri: string;
  /** La foto ya revisada en el servidor. */
  ref: string;
}
export type Capturas = Partial<Record<LadoFoto, Captura>>;

const capturas = crearAlmacen<Record<string, Capturas>>({});

export function guardarCaptura(boletoId: string, lado: LadoFoto, captura: Captura | undefined) {
  const actual = capturas.leer();
  capturas.escribir({ ...actual, [boletoId]: { ...actual[boletoId], [lado]: captura } });
}

export function borrarCapturas(boletoId: string) {
  const { [boletoId]: _borradas, ...resto } = capturas.leer();
  capturas.escribir(resto);
  autorizados.escribir({ ...autorizados.leer(), [boletoId]: false });
}

/** Autorizó tratar sus datos biométricos: hace falta antes de tomar la selfie, no solo al enviar. */
const autorizados = crearAlmacen<Record<string, boolean>>({});
export const autorizar = (boletoId: string, si: boolean) => autorizados.escribir({ ...autorizados.leer(), [boletoId]: si });
export const useAutorizado = (boletoId: string) => useSyncExternalStore(autorizados.suscribir, autorizados.leer, autorizados.leer)[boletoId] ?? false;

const SIN_CAPTURAS: Capturas = {};

export function useCapturas(boletoId: string): Capturas {
  const todas = useSyncExternalStore(capturas.suscribir, capturas.leer, capturas.leer);
  return todas[boletoId] ?? SIN_CAPTURAS;
}

/** C13: desde el estado de cámara negada se pidió «Prefiero verificarme en persona». */
const enPersona = crearAlmacen(false);
export const pedirEnPersona = (v: boolean) => enPersona.escribir(v);
export const usePedidoEnPersona = () => useSyncExternalStore(enPersona.suscribir, enPersona.leer, enPersona.leer);

/* ---------- C15 · Escáner ---------- */

export interface Escaneo {
  /** Código leído o null si se eligió «Escribir el código». */
  codigo: string | null;
  vez: number;
}
const escaneo = crearAlmacen<Escaneo | null>(null);
let vez = 0;
export function devolverEscaneo(codigo: string | null) {
  vez += 1;
  escaneo.escribir({ codigo, vez });
}
export const useEscaneo = () => useSyncExternalStore(escaneo.suscribir, escaneo.leer, escaneo.leer);

/* ---------- Reloj ---------- */

/** Hora actual que se renueva cada `cadaMs` (cuentas regresivas con la hora del celular). */
export function useAhora(cadaMs = 1000): Date {
  const [ahora, setAhora] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setAhora(new Date()), cadaMs);
    return () => clearInterval(t);
  }, [cadaMs]);
  return ahora;
}
