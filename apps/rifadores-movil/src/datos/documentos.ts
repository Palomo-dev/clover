/**
 * Documentos del servidor (PDF, Excel, CSV, JSON, ZIP) y del respaldo: se bajan con la sesión, se guardan en la caché
 * del celular y se abre la hoja del sistema para guardarlos o compartirlos. En web, se bajan.
 */
import type { ArchivoDescargado } from "@clover/datos-rifadores";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { useCallback, useRef, useState } from "react";
import { Platform } from "react-native";
import { mensajeServidor } from "./errores";

/** Contenido de un archivo como dirección `data:` (sirve para mostrar una foto o guardarlo). */
export function aDataUrl(contenido: Blob): Promise<string> {
  return new Promise((resolver, rechazar) => {
    const lector = new FileReader();
    lector.onload = () => resolver(String(lector.result));
    lector.onerror = () => rechazar(new Error("No se pudo leer el archivo"));
    lector.readAsDataURL(contenido);
  });
}

const UTI: Record<string, string> = { "application/pdf": "com.adobe.pdf", "text/csv": "public.comma-separated-values-text", "application/json": "public.json", "application/zip": "public.zip-archive" };

function bajarEnWeb(url: string, nombre: string): void {
  const { document } = globalThis as unknown as { document: { createElement(t: "a"): { href: string; download: string; click(): void } } };
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombre;
  enlace.click();
}

/** Lo entrega a la persona: en web lo baja; en el celular abre la hoja del sistema. */
export async function entregar(a: ArchivoDescargado): Promise<void> {
  const url = await aDataUrl(a.contenido);
  if (Platform.OS === "web") return bajarEnWeb(url, a.nombre);
  const archivo = new File(Paths.cache, a.nombre.replace(/[^\w.-]+/g, "-"));
  if (archivo.exists) archivo.delete();
  archivo.create();
  await archivo.write(url.slice(url.indexOf(",") + 1), { encoding: "base64" });
  const tipo = (a.tipo || "application/pdf").replace(/;.*$/, "").trim();
  await Sharing.shareAsync(archivo.uri, { mimeType: tipo, dialogTitle: a.nombre, ...(UTI[tipo] ? { UTI: UTI[tipo] } : {}) });
}

/** Una imagen hecha aquí (PNG en base64): en web se baja; en el celular abre la hoja del sistema para publicarla. */
export async function compartirImagen(base64: string, nombre: string): Promise<void> {
  const limpio = base64.replace(/^data:image\/png;base64,/, "").replace(/\s/g, "");
  if (!limpio) throw new Error("La imagen salió vacía");
  if (Platform.OS === "web") return bajarEnWeb(`data:image/png;base64,${limpio}`, nombre);
  const archivo = new File(Paths.cache, nombre);
  if (archivo.exists) archivo.delete();
  archivo.create();
  await archivo.write(limpio, { encoding: "base64" });
  await Sharing.shareAsync(archivo.uri, { mimeType: "image/png", dialogTitle: nombre, UTI: "public.png" });
}

/**
 * Bajar uno a la vez. `bajando` es la clave del que está en camino y `fallo` lo que pasó con el último, con el
 * mensaje del servidor cuando lo hay. `bajar` también devuelve ese mensaje, o `null` si salió bien.
 */
export function useBajar() {
  const [bajando, setBajando] = useState<string | null>(null);
  const [fallo, setFallo] = useState<string | null>(null);
  const ocupado = useRef(false);
  const bajar = useCallback(async (clave: string, pedir: () => Promise<ArchivoDescargado | null>): Promise<string | null> => {
    if (ocupado.current) return null;
    ocupado.current = true;
    setBajando(clave);
    setFallo(null);
    let mensaje: string | null = null;
    try {
      const archivo = await pedir();
      // `null`: con los datos de ejemplo no hay archivo que bajar.
      if (archivo) await entregar(archivo);
      else mensaje = "Este documento todavía no está listo.";
    } catch (e) {
      mensaje = mensajeServidor(e) ?? "No pudimos bajar el documento. Revisa tu conexión e intenta de nuevo.";
    } finally {
      ocupado.current = false;
      setBajando(null);
    }
    setFallo(mensaje);
    return mensaje;
  }, []);
  return { bajando, fallo, bajar, olvidarFallo: () => setFallo(null) };
}
