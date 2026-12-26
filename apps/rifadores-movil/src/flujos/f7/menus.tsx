/** Hojas que comparten la conversación, el canal y las preguntas. */
import { Dialogo as DialogoBase, ProveedorTema } from "@clover/ui-movil";
import * as ImagePicker from "expo-image-picker";
import { Boton, Fila, Hoja, Lista, Texto } from "@/locales";

/** Una foto de la cámara o de la galería. Devuelve su dirección, o `null` si no se eligió. */
export async function tomarFoto(de: "camara" | "galeria"): Promise<string | null> {
  try {
    if (de === "camara") {
      const permiso = await ImagePicker.requestCameraPermissionsAsync();
      if (!permiso.granted) return null;
    }
    const r = de === "camara" ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"] }) : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"] });
    return r.canceled ? null : (r.assets[0]?.uri ?? null);
  } catch {
    return null;
  }
}

/** Qué adjuntar: una foto o, en el chat, una rifa. */
export function HojaAdjuntar({ visible, onCerrar, onFoto, onRifa }: { visible: boolean; onCerrar: () => void; onFoto: (uri: string) => void; onRifa?: () => void }) {
  const foto = (de: "camara" | "galeria") => async () => {
    const uri = await tomarFoto(de);
    onCerrar();
    if (uri) onFoto(uri);
  };
  return (
    <Hoja visible={visible} onCerrar={onCerrar} titulo="Agregar">
      <Lista suelta>
        <Fila icono="camara" titulo="Tomar una foto" onPress={() => void foto("camara")()} />
        <Fila icono="imagen" titulo="Elegir de la galería" onPress={() => void foto("galeria")()} />
        {onRifa ? (
          <Fila
            icono="rifas"
            titulo="Enviar una rifa"
            onPress={() => {
              onCerrar();
              onRifa();
            }}
          />
        ) : null}
      </Lista>
      <Texto nivel="pie" tono="secundario">
        Sin dinero en efectivo, sin menores y sin datos de contacto.
      </Texto>
    </Hoja>
  );
}

/** Confirma una publicación: el botón principal es el que avanza, en Trébol. */
export function DialogoPublicar({ visible, titulo, texto, onPublicar, onCerrar }: { visible: boolean; titulo: string; texto: string; onPublicar: () => void; onCerrar: () => void }) {
  return (
    <ProveedorTema nombre="claro">
      <DialogoBase
        abierto={visible}
        alCerrar={onCerrar}
        titulo={titulo}
        descripcion={texto}
        conCerrar={false}
        acciones={
          <>
            <Boton bloque variante="compra" texto="Publicar" onPress={onPublicar} />
            <Boton bloque variante="secundario" texto="Seguir editando" onPress={onCerrar} />
          </>
        }
      />
    </ProveedorTema>
  );
}
