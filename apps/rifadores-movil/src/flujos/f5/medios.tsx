/**
 * Tomar una foto o elegir fotos y video del celular, con el permiso explicado antes de pedirlo. En Android 13 o superior
 * el selector del sistema no pide permiso. Lo usan el premio, los premios de un combo y las fotos de los papeles.
 */
import type * as ImagePicker from "expo-image-picker";
import { useState, type ReactNode } from "react";
import { Platform } from "react-native";
import { usePermiso } from "@/permisos";
import { Fila, Hoja, Lista } from "@/locales";
import type { ArchivoLocal } from "./almacen";
import { PantallaPermiso } from "./componentes";
import { LIMITES, MB, formatearTamano } from "./datos";
import { abrirCamara, abrirGaleria } from "@/datos/selector";

export type TipoMedio = "foto" | "video";
type Capa = "agregar" | "previa" | "negado" | null;

/** El selector de fotos del sistema de Android 13 o superior no pide permiso. */
const SIN_PERMISO = Platform.OS === "android" && typeof Platform.Version === "number" && Platform.Version >= 33;

/** Por qué una foto no se puede subir, con el estado que muestra su miniatura. */
export function revisarFoto(asset: ImagePicker.ImagePickerAsset, nombre: string, numero: number): { estado: ArchivoLocal["estado"]; mensaje: string } | null {
  const bytes = asset.fileSize ?? 0;
  if (!/image\/(jpe?g|png|webp)/i.test(asset.mimeType ?? "") && !/\.(jpe?g|png|webp)$/i.test(nombre)) return { estado: "error-formato", mensaje: `Foto ${numero}: no es JPG, PNG ni WebP. Elige otra.` };
  if (bytes > LIMITES.fotoMB * MB) return { estado: "error-tamano", mensaje: `Foto ${numero}: pesa ${formatearTamano(bytes)}. Súbela de hasta ${LIMITES.fotoMB} MB.` };
  return null;
}

export const nombreDe = (a: ImagePicker.ImagePickerAsset, tipo: TipoMedio) => a.fileName ?? a.uri.split("/").pop() ?? (tipo === "foto" ? "foto.jpg" : "video.mp4");

export function useMedios({
  titulo = "Agregar",
  texto = "Para agregar imágenes de tus premios.",
  libres,
  alRecibir,
  alFallar,
  extra,
}: {
  titulo?: string;
  texto?: string;
  /** Cuántas fotos caben todavía. */
  libres: () => number;
  alRecibir: (assets: ImagePicker.ImagePickerAsset[], tipo: TipoMedio) => void;
  alFallar: (mensaje: string) => void;
  /** Otra fila en la hoja «Agregar». */
  extra?: (elegir: (tipo: TipoMedio) => void) => ReactNode;
}) {
  const permiso = usePermiso("fotos", { texto });
  const camara = usePermiso("camara");
  const [capa, setCapa] = useState<Capa>(null);
  /** Lo que se iba a agregar cuando hubo que pedir el permiso. */
  const [agregando, setAgregando] = useState<TipoMedio>("foto");

  const deGaleria = async (tipo: TipoMedio) => {
    const caben = Math.max(1, libres());
    const r = await abrirGaleria({
      mediaTypes: tipo === "foto" ? ["images"] : ["videos"],
      allowsMultipleSelection: tipo === "foto" && caben > 1,
      selectionLimit: tipo === "foto" ? caben : 1,
      quality: 1,
    });
    if (!r.canceled) alRecibir(r.assets.slice(0, tipo === "foto" ? caben : 1), tipo);
  };

  const tomarFoto = async () => {
    setCapa(null);
    if ((await camara.pedir()) !== "concedido") return alFallar("La cámara está desactivada. Actívala en Ajustes o elige una foto.");
    const r = await abrirCamara({ mediaTypes: ["images"], quality: 1 });
    if (!r.canceled) alRecibir(r.assets, "foto");
  };

  /** Primero el permiso (pantalla propia y diálogo del sistema); con acceso, el selector del sistema. */
  const elegir = async (tipo: TipoMedio) => {
    setCapa(null);
    setAgregando(tipo);
    if (SIN_PERMISO || permiso.estado === "concedido") return deGaleria(tipo);
    if (permiso.estado === "sin-pedir") return setCapa("previa");
    // Pudo activarlo en Ajustes: en el celular se vuelve a consultar antes de decir que no.
    if (Platform.OS !== "web" && (await permiso.pedir()) === "concedido") return deGaleria(tipo);
    setCapa("negado");
  };

  const continuar = async () => {
    const e = await permiso.pedir();
    setCapa(null);
    if (e === "concedido") return deGaleria(agregando);
    setCapa("negado");
  };

  const nodo = (
    <>
      <Hoja visible={capa === "agregar"} onCerrar={() => setCapa(null)} titulo={titulo}>
        <Lista suelta>
          <Fila icono="camara" titulo="Tomar una foto" onPress={() => void tomarFoto()} />
          <Fila icono="imagen" titulo="Elegir de mis fotos" detalle={`JPG, PNG o WebP hasta ${LIMITES.fotoMB} MB`} onPress={() => void elegir("foto")} />
          {extra?.((t) => void elegir(t))}
        </Lista>
      </Hoja>
      <PantallaPermiso
        visible={capa === "previa"}
        icono="imagen"
        titulo="Elige las fotos de tu premio"
        texto="Clover solo ve las que tú escojas. Tu celular te pedirá el permiso."
        puntos={["Puedes dar acceso a unas pocas", "Lo cambias cuando quieras en Ajustes"]}
        onContinuar={() => void continuar()}
        segundo={{ texto: "Ahora no", onPress: () => setCapa(null) }}
        onCerrar={() => setCapa(null)}
      >
        {permiso.dialogo}
      </PantallaPermiso>
      <PantallaPermiso
        visible={capa === "negado"}
        icono="imagen"
        titulo="Las fotos están desactivadas"
        texto="Actívalas en Ajustes, Clover, Fotos. Al volver sigues donde ibas."
        puntos={["También puedes tomar la foto aquí mismo"]}
        segundo={{ texto: "Tomar una foto", onPress: () => void tomarFoto() }}
        onCerrar={() => setCapa(null)}
      />
      {capa === "previa" ? null : permiso.dialogo}
      {camara.dialogo}
    </>
  );
  return {
    abrir: () => setCapa("agregar"),
    /** Muestra una de las capas tal cual (para las variantes de los tableros). */
    mostrar: setCapa,
    elegir,
    deGaleria,
    permiso,
    negado: !SIN_PERMISO && permiso.estado === "negado",
    nodo,
  };
}
