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
export const abrirArchivos = (o: DocumentPicker.DocumentPickerOptions) => conSelector(() => DocumentPicker.getDocumentAsync(o));

/** Lo que hay en un archivo del teléfono. El `fetch` de Expo no sabe mandar una dirección: necesita los bytes. */
export const leerArchivo = (uri: string): Promise<Uint8Array> => new File(uri).bytes();
