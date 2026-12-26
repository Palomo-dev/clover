/**
 * Hoja inferior para subir un archivo (C14 declaración, C16 adjuntos): «Tomar una foto» (con el
 * Permiso previo de cámara si aún no se pidió), «Elegir de la galería» y «Elegir un archivo» (tablero EntregaArchivo).
 */
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { View } from "react-native";
import { Aviso, Enlace, Fila, Hoja, Texto } from "@/locales";
import { PermisoPrevio, abrirAjustesTelefono, usePermiso } from "@/permisos/permisos";
import { espacio, margen } from "@/tema";

export const MAXIMO_BYTES = 10 * 1024 * 1024;
export const FORMATOS = ["application/pdf", "image/jpeg", "image/jpg", "image/png"];

/** Lo que se eligió: una foto de la cámara o de la galería, o un archivo del teléfono. */
export type ArchivoElegido = Pick<ImagePicker.ImagePickerAsset, "uri" | "type" | "fileName" | "fileSize" | "mimeType">;

/** Error de un archivo elegido, o null si sirve. */
export function errorArchivo(asset: Pick<ArchivoElegido, "mimeType" | "type" | "fileSize">, mensajes: { formato: string; peso: string }): string | null {
  const tipo = asset.mimeType ?? (asset.type === "image" ? "image/jpeg" : "");
  if (tipo && !FORMATOS.includes(tipo)) return mensajes.formato;
  if ((asset.fileSize ?? 0) > MAXIMO_BYTES) return mensajes.peso;
  return null;
}

async function elegirArchivo(): Promise<ArchivoElegido | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: FORMATOS, copyToCacheDirectory: true });
  const a = r.canceled ? undefined : r.assets[0];
  return a ? { uri: a.uri, type: undefined, fileName: a.name, fileSize: a.size, mimeType: a.mimeType } : null;
}

export function HojaArchivo({
  visible,
  titulo,
  soloFotos = false,
  onCerrar,
  onElegido,
}: {
  visible: boolean;
  titulo: string;
  /** Sin «Elegir un archivo»: donde un PDF no sirve. */
  soloFotos?: boolean;
  onCerrar: () => void;
  onElegido: (a: ArchivoElegido) => void;
}) {
  const camara = usePermiso("camara");
  const [previa, setPrevia] = useState(false);
  const [aviso, setAviso] = useState<"camara" | "fotos" | "archivo" | null>(null);

  const cerrar = () => {
    setPrevia(false);
    setAviso(null);
    onCerrar();
  };

  async function abrir(origen: "camara" | "fotos" | "archivo") {
    setAviso(null);
    if (origen === "camara") {
      if (camara.estado === "negado" || camara.estado === "bloqueado") return setAviso("camara");
      if (camara.estado !== "concedido") return setPrevia(true);
    }
    try {
      if (origen === "archivo") {
        const elegido = await elegirArchivo();
        if (!elegido) return;
        cerrar();
        onElegido(elegido);
        return;
      }
      const r =
        origen === "camara"
          ? await ImagePicker.launchCameraAsync({ quality: 0.8 })
          : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
      if (r.canceled || !r.assets[0]) return;
      const asset = r.assets[0];
      cerrar();
      onElegido(asset);
    } catch {
      setAviso(origen);
    }
  }

  async function permitir() {
    const nuevo = await camara.solicitar();
    setPrevia(false);
    if (nuevo === "concedido") void abrir("camara");
    else setAviso("camara");
  }

  return (
    <Hoja visible={visible} onCerrar={previa ? () => setPrevia(false) : cerrar} titulo={previa ? "Tomar una foto" : titulo}>
      {previa ? (
        <View style={{ marginHorizontal: -margen }}>
          <PermisoPrevio
            forma="camara"
            titulo="Necesitamos tu cámara"
            texto="La usamos para tomar la foto del documento. Solo se activa mientras tomas la foto y nunca grabamos sonido."
            boton="Continuar"
            onPermitir={() => void permitir()}
            onAhoraNo={() => setPrevia(false)}
          />
        </View>
      ) : (
        <>
          {aviso ? (
            <Aviso>
              {aviso === "archivo" ? (
                "No pudimos abrir tus archivos. Intenta de nuevo."
              ) : (
                <View style={{ gap: espacio[1] }}>
                  <Texto>{aviso === "camara" ? "Para tomar la foto, permite el acceso a la cámara en Ajustes." : "Para elegir la foto, permite el acceso a tus fotos en Ajustes."}</Texto>
                  <Enlace onPress={abrirAjustesTelefono}>Abrir ajustes del teléfono</Enlace>
                </View>
              )}
            </Aviso>
          ) : null}
          <View>
            <Fila sinFlecha titulo="Tomar una foto" icono="camara" onPress={() => void abrir("camara")} />
            <Fila sinFlecha titulo="Elegir de la galería" icono="imagen" onPress={() => void abrir("fotos")} linea={!soloFotos} />
            {soloFotos ? null : <Fila sinFlecha titulo="Elegir un archivo" detalle="PDF, JPG o PNG · máximo 10 MB" icono="documento" onPress={() => void abrir("archivo")} linea={false} />}
          </View>
        </>
      )}
    </Hoja>
  );
}
