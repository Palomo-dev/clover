/**
 * Documentos en PDF. En modo API los arma el servidor y casi todos piden sesión: se bajan con el repositorio, se
 * guardan en la caché del teléfono y se abre la hoja del sistema para guardarlos o compartirlos. Con datos de ejemplo
 * no hay documentos: se avisa.
 */
import { ErrorDatos, type ArchivoDescargado } from "@clover/datos-compradores";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { useCallback, useRef } from "react";
import { Platform } from "react-native";
import { useApp } from "@/estado/app";
import { useRepositorio } from "./repositorio";

/** Contenido de un archivo como dirección `data:` (sirve para mostrar una foto o guardarlo). */
export function aDataUrl(contenido: Blob): Promise<string> {
  return new Promise((resolver, rechazar) => {
    const lector = new FileReader();
    lector.onload = () => resolver(String(lector.result));
    lector.onerror = () => rechazar(new Error("No se pudo leer el archivo"));
    lector.readAsDataURL(contenido);
  });
}

/** Lo entrega a la persona: en web lo baja; en el teléfono abre la hoja del sistema. */
export async function entregar(a: ArchivoDescargado): Promise<void> {
  const url = await aDataUrl(a.contenido);
  if (Platform.OS === "web") {
    const { document } = globalThis as unknown as { document: { createElement(t: "a"): { href: string; download: string; click(): void } } };
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = a.nombre;
    enlace.click();
    return;
  }
  const archivo = new File(Paths.cache, a.nombre.replace(/[^\w.-]+/g, "-"));
  if (archivo.exists) archivo.delete();
  archivo.create();
  await archivo.write(url.slice(url.indexOf(",") + 1), { encoding: "base64" });
  await Sharing.shareAsync(archivo.uri, { mimeType: a.tipo || "application/pdf", dialogTitle: a.nombre, UTI: a.tipo === "text/calendar" ? "com.apple.ical.ics" : "com.adobe.pdf" });
}

/** Abre un documento por su ruta en la API («/boletos/1/comprobante.pdf»). Si no se puede, lo dice en un aviso. */
export function useDocumento(): (ruta: string | undefined) => Promise<void> {
  const repo = useRepositorio();
  const { avisar } = useApp();
  const ocupado = useRef(false);
  return useCallback(
    async (ruta) => {
      if (repo.modo !== "api" || !ruta) return avisar("El visor de documentos todavía no está disponible.");
      if (ocupado.current) return;
      ocupado.current = true;
      try {
        await entregar(await repo.descargar(ruta));
      } catch (e) {
        avisar(e instanceof ErrorDatos && e.message ? e.message : "No pudimos descargar el documento. Intenta de nuevo.");
      } finally {
        ocupado.current = false;
      }
    },
    [repo, avisar],
  );
}
