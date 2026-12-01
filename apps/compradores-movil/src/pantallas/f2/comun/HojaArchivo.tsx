/**
 * Hoja inferior para subir un archivo (C14 declaración, C16 adjuntos): «Tomar una foto» (con el
 * Permiso previo de cámara si aún no se pidió), «Elegir de tus fotos» y «Elegir un archivo».
 * La base aún no tiene `expo-document-picker`: «Elegir un archivo» usa el selector de fotos (ver informe).
 */
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { View } from "react-native";
import { Aviso, Boton, CajaIcono, Fila, Hoja, Texto } from "@/locales";
import { PermisoPrevio, abrirAjustesTelefono, usePermiso } from "@/permisos/permisos";
import { espacio, margen } from "@/tema";

export const MAXIMO_BYTES = 10 * 1024 * 1024;
export const FORMATOS = ["application/pdf", "image/jpeg", "image/jpg", "image/png"];

/** Error de un archivo elegido, o null si sirve. */
export function errorArchivo(asset: Pick<ImagePicker.ImagePickerAsset, "mimeType" | "type" | "fileSize">, mensajes: { formato: string; peso: string }): string | null {
  const tipo = asset.mimeType ?? (asset.type === "image" ? "image/jpeg" : "");
  if (tipo && !FORMATOS.includes(tipo)) return mensajes.formato;
  if ((asset.fileSize ?? 0) > MAXIMO_BYTES) return mensajes.peso;
  return null;
}

export function HojaArchivo({ visible, titulo, onCerrar, onElegido }: { visible: boolean; titulo: string; onCerrar: () => void; onElegido: (a: ImagePicker.ImagePickerAsset) => void }) {
  const camara = usePermiso("camara");
  const [previa, setPrevia] = useState(false);
  const [aviso, setAviso] = useState<"camara" | "fotos" | null>(null);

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
      const r =
        origen === "camara"
          ? await ImagePicker.launchCameraAsync({ quality: 0.8 })
          : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
      if (r.canceled || !r.assets[0]) return;
      const asset = r.assets[0];
      cerrar();
      onElegido(asset);
    } catch {
      setAviso(origen === "camara" ? "camara" : "fotos");
    }
  }

  async function permitir() {
    const nuevo = await camara.solicitar();
    setPrevia(false);
    if (nuevo === "concedido") void abrir("camara");
    else setAviso("camara");
  }

  return (
    <Hoja visible={visible} onCerrar={previa ? () => setPrevia(false) : cerrar} titulo={previa ? undefined : titulo}>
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
              <View style={{ gap: espacio[1] }}>
                <Texto>{aviso === "camara" ? "Para tomar la foto, permite el acceso a la cámara en Ajustes." : "Para tomar la foto, permite el acceso a tus fotos en Ajustes."}</Texto>
                <Boton variante="texto" onPress={abrirAjustesTelefono} style={{ alignSelf: "flex-start", paddingHorizontal: 0 }}>
                  Abrir ajustes del teléfono
                </Boton>
              </View>
            </Aviso>
          ) : null}
          <View>
            <Fila titulo="Tomar una foto" izquierda={<CajaIcono icono="camara" tamano={40} />} onPress={() => void abrir("camara")} />
            <Fila titulo="Elegir de tus fotos" izquierda={<CajaIcono icono="imagen" tamano={40} />} onPress={() => void abrir("fotos")} />
            <Fila titulo="Elegir un archivo" izquierda={<CajaIcono icono="documento" tamano={40} />} onPress={() => void abrir("archivo")} linea={false} />
          </View>
          <Boton bloque variante="texto" onPress={cerrar}>
            Cancelar
          </Boton>
        </>
      )}
    </Hoja>
  );
}
