/**
 * Selector de documentos del flujo 6 (Coljuegos 2025, A-13): acepta solo lo que diga `LIMITES_ARCHIVO` del paquete
 * para su propósito (`declaracion_jurada` y `acta_entrega`: solo PDF), lo dice antes de elegir con
 * `textoArchivosPermitidos` y revisa el archivo con `validarArchivo` (los mismos mensajes de la API).
 * La subida real a `POST /archivos` la hace el repositorio cuando la API esté conectada.
 */
import { textoArchivosPermitidos, validarArchivo, type PropositoArchivo } from "@clover/datos-rifadores";
import * as DocumentPicker from "expo-document-picker";
import { useState } from "react";
import { View } from "react-native";
import { Boton, Icono, Texto, type NombreIcono } from "@/locales";
import { claro, espacio } from "@/tema";
import { mimeDe } from "./logica";

/** Abre el selector con los tipos del propósito y revisa el archivo. `null` si la persona cancela. */
export async function elegirDocumento(proposito: PropositoArchivo): Promise<{ nombre: string; uri: string; tipo?: string } | { error: string } | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: mimeDe(proposito) });
  if (r.canceled) return null;
  const a = r.assets[0];
  if (!a) return null;
  // Si el sistema no da el tamaño, se deja pasar: la API vuelve a revisarlo por el contenido.
  const error = validarArchivo(proposito, { nombre: a.name, tipo: a.mimeType, tamano: a.size ?? 1 });
  if (error) return { error: error.mensaje };
  return { nombre: a.name, uri: a.uri, tipo: a.mimeType };
}

/** Botón para subir un documento, con lo que se acepta escrito antes y el error del archivo, si lo hay. */
export function CargaDocumento({
  proposito,
  texto,
  etiqueta,
  icono = "subir",
  archivo,
  onArchivo,
}: {
  proposito: PropositoArchivo;
  texto: string;
  etiqueta?: string;
  icono?: NombreIcono;
  /** Nombre del archivo ya elegido. */
  archivo?: string;
  onArchivo: (nombre: string) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const permitidos = textoArchivosPermitidos(proposito);
  const elegir = async () => {
    const r = await elegirDocumento(proposito);
    if (!r) return;
    if ("error" in r) {
      setError(r.error);
      return;
    }
    setError(null);
    onArchivo(r.nombre);
  };
  return (
    <View style={{ gap: espacio[2], alignItems: "flex-start" }}>
      {archivo ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[2] }}>
          <Icono nombre="check" tamano={20} color={claro.textoVerde} />
          <Texto nivel="cuerpoFuerte" style={{ flexShrink: 1 }}>
            {archivo}
          </Texto>
        </View>
      ) : null}
      <Boton
        texto={archivo ? "Cambiar el archivo" : texto}
        variante="secundario"
        compacto
        icono={icono}
        etiqueta={`${archivo ? "Cambiar el archivo" : (etiqueta ?? texto)}. ${permitidos}`}
        onPress={() => void elegir()}
      />
      <Texto nivel="pie" tono="secundario">
        {permitidos}
      </Texto>
      {error ? (
        <Texto nivel="pieFuerte" tono="error" accessibilityLiveRegion="polite">
          {error}
        </Texto>
      ) : null}
    </View>
  );
}
