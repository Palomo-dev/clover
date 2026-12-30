/**
 * La cámara, la galería y los archivos del teléfono. Úsalos siempre desde aquí: esperan a que se cierre la hoja que
 * esté encima (si no, iOS los cancela y deja la pantalla trabada) y piden las fotos en JPG (el iPhone las guarda en
 * HEIC, que el servidor no recibe).
 */
import { conSelector } from "@clover/ui-movil";
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";

type Opciones = ImagePicker.ImagePickerOptions;

const enJpg = (o: Opciones): Opciones =>
  o.mediaTypes?.includes("videos") ? o : { ...o, preferredAssetRepresentationMode: "compatible" as ImagePicker.UIImagePickerPreferredAssetRepresentationMode };

export const abrirCamara = (o: Opciones) => conSelector(() => ImagePicker.launchCameraAsync(enJpg(o)));
export const abrirGaleria = (o: Opciones) => conSelector(() => ImagePicker.launchImageLibraryAsync(enJpg(o)));

/** Nadie alcanza a ver el selector y cerrarlo tan rápido: es que no abrió. */
const NO_ABRIO_MS = 300;

/**
 * Si iOS cancela un selector sin avisar, `expo-document-picker` cree que sigue abierto y rechaza todos los siguientes
 * hasta que se cierra la app. `expo-file-system` abre los mismos archivos por su cuenta: con él se sale del atasco.
 */
async function porOtraVia(o: DocumentPicker.DocumentPickerOptions, motivo: unknown): Promise<DocumentPicker.DocumentPickerResult> {
  const inicio = Date.now();
  const r = await File.pickFileAsync({ mimeTypes: o.type ?? "*/*" });
  if (r.canceled) {
    if (Date.now() - inicio < NO_ABRIO_MS) throw motivo;
    return { canceled: true, assets: null };
  }
  const f = r.result;
  return { canceled: false, assets: [{ uri: f.uri, name: f.name, size: f.size, lastModified: f.lastModified ?? Date.now(), ...(f.type ? { mimeType: f.type } : {}) }] };
}

export const abrirArchivos = (o: DocumentPicker.DocumentPickerOptions) =>
  conSelector(() =>
    DocumentPicker.getDocumentAsync(o).catch((e: unknown) => {
      if (e instanceof Error && /picking in progress/i.test(e.message)) return porOtraVia(o, e);
      throw e;
    }),
  );

/** Lo que hay en un archivo del teléfono. El `fetch` de Expo no sabe mandar una dirección: necesita los bytes. */
export const leerArchivo = (uri: string): Promise<Uint8Array> => new File(uri).bytes();
