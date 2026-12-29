/**
 * Fotos que acompañan un mensaje, un caso o una prueba: se eligen de la galería (o se toman), se revisan aquí con las
 * mismas reglas del servidor y se suben al enviar. El selector del sistema no pide permiso; la cámara sí.
 */
import { validarArchivo, type PropositoArchivo } from "@clover/datos-rifadores";
import type * as ImagePicker from "expo-image-picker";
import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { Icono, Tarjeta, Texto } from "@/locales";
import { Enlace } from "@/flujos/f7/comun";
import { usePermiso } from "@/permisos";
import { color } from "@/tema";
import type { ArchivoElegido } from "./subir";
import { abrirCamara, abrirGaleria } from "@/datos/selector";

export interface Adjunto extends ArchivoElegido {
  bytes: number;
}

export function pesoArchivo(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** En web el selector no siempre da nombre ni peso: el tipo sale de la dirección `data:` y el peso, de su largo. */
export function adjuntoDe(a: ImagePicker.ImagePickerAsset): Adjunto {
  const tipo = a.mimeType ?? /^data:([^;,]+)/.exec(a.uri)?.[1] ?? null;
  const ext = tipo?.split("/")[1]?.replace("jpeg", "jpg") ?? "jpg";
  const datos = a.uri.startsWith("data:") ? Math.floor((a.uri.length - a.uri.indexOf(",") - 1) * 0.75) : 0;
  const nombre = a.fileName ?? (a.uri.startsWith("data:") || a.uri.startsWith("blob:") ? `foto.${ext}` : (a.uri.split("/").pop() ?? `foto.${ext}`));
  // Sin peso conocido no se frena aquí: lo revisa el servidor.
  return { uri: a.uri, nombre, tipo, bytes: a.fileSize ?? (datos || 1) };
}

export function useAdjuntos(proposito: PropositoArchivo, max = 1) {
  const [archivos, setArchivos] = useState<Adjunto[]>([]);
  const [error, setError] = useState<string | null>(null);
  const camara = usePermiso("camara");
  const quedan = max - archivos.length;

  const recibir = (assets: readonly ImagePicker.ImagePickerAsset[]): Adjunto[] => {
    setError(null);
    const buenos: Adjunto[] = [];
    for (const a of assets.map(adjuntoDe)) {
      const mal = validarArchivo(proposito, { nombre: a.nombre, ...(a.tipo ? { tipo: a.tipo } : {}), tamano: a.bytes });
      if (mal) setError(mal.mensaje);
      else buenos.push(a);
    }
    // Con una sola foto, la nueva reemplaza a la anterior.
    if (buenos.length) setArchivos((x) => (max === 1 ? buenos.slice(0, 1) : [...x, ...buenos].slice(0, max)));
    return buenos;
  };
  const elegir = async (): Promise<Adjunto[]> => {
    setError(null);
    try {
      const caben = Math.max(1, quedan);
      const r = await abrirGaleria({ mediaTypes: ["images"], quality: 0.85, allowsMultipleSelection: caben > 1, selectionLimit: caben });
      return r.canceled ? [] : recibir(r.assets);
    } catch {
      setError("No pudimos abrir tus fotos. Vuelve a intentar.");
      return [];
    }
  };
  const tomar = async (): Promise<Adjunto[]> => {
    setError(null);
    if ((await camara.pedir()) !== "concedido") {
      setError("La cámara está desactivada. Actívala en Ajustes o elige una foto.");
      return [];
    }
    try {
      const r = await abrirCamara({ mediaTypes: ["images"], quality: 0.85 });
      return r.canceled ? [] : recibir(r.assets);
    } catch {
      setError("No pudimos abrir la cámara. Vuelve a intentar.");
      return [];
    }
  };
  return {
    archivos,
    quedan,
    error,
    elegir,
    tomar,
    quitar: (i: number) => setArchivos((x) => x.filter((_, j) => j !== i)),
    vaciar: () => (setArchivos([]), setError(null)),
    /** El diálogo de la cámara simulado en web. */
    dialogo: camara.dialogo,
  };
}
export type Adjuntos = ReturnType<typeof useAdjuntos>;

export function FilaArchivo({ nombre, detalle, accion, listo }: { nombre: string; detalle: string; accion?: ReactNode; listo?: boolean }) {
  return (
    <Tarjeta style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 14 }}>
      <View style={{ width: 44, height: 44, borderRadius: 14, borderTopRightRadius: 0, alignItems: "center", justifyContent: "center", backgroundColor: listo ? color.protagonista : color.energia }}>
        <Icono nombre={listo ? "check" : "documento"} tamano={20} color={listo ? color.texto : color.sobreEnergia} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Texto nivel="cuerpoFuerte" numberOfLines={1}>
          {nombre}
        </Texto>
        <Texto nivel="pie" tono="secundario">
          {detalle}
        </Texto>
      </View>
      {accion}
    </Tarjeta>
  );
}

/** Lo que ya se eligió, con «Quitar», y por qué no sirvió el último. */
export function ListaAdjuntos({ de }: { de: Adjuntos }) {
  return (
    <>
      {de.archivos.map((a, i) => (
        <FilaArchivo key={`${a.nombre}-${i}`} listo nombre={a.nombre} detalle={a.bytes > 1 ? pesoArchivo(a.bytes) : "Lista"} accion={<Enlace texto="Quitar" onPress={() => de.quitar(i)} />} />
      ))}
      {de.error ? (
        <Texto nivel="pie" tono="error" accessibilityLiveRegion="polite">
          {de.error}
        </Texto>
      ) : null}
    </>
  );
}
