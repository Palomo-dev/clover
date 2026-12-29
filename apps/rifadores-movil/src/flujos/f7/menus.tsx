/** Hojas que comparten la conversación, el canal y las preguntas. */
import { Dialogo as DialogoBase, ProveedorTema } from "@clover/ui-movil";
import * as ImagePicker from "expo-image-picker";
import type { Adjunto, Adjuntos } from "@/datos/adjuntos";
import { Boton, Fila, Hoja, Lista, Texto } from "@/locales";
import { abrirCamara, abrirGaleria } from "@/datos/selector";

/** Una foto de la cámara o de la galería. Devuelve su dirección, o `null` si no se eligió. */
export async function tomarFoto(de: "camara" | "galeria"): Promise<string | null> {
  try {
    if (de === "camara") {
      const permiso = await ImagePicker.requestCameraPermissionsAsync();
      if (!permiso.granted) return null;
    }
    const r = de === "camara" ? await abrirCamara({ mediaTypes: ["images"] }) : await abrirGaleria({ mediaTypes: ["images"] });
    return r.canceled ? null : (r.assets[0]?.uri ?? null);
  } catch {
    return null;
  }
}

/** Qué adjuntar: una foto o, en el chat, una rifa. La foto se revisa antes de mandarla. */
export function HojaAdjuntar({ visible, onCerrar, fotos, onFoto, onRifa }: { visible: boolean; onCerrar: () => void; fotos: Adjuntos; onFoto: (foto: Adjunto) => void; onRifa?: () => void }) {
  const foto = async (pedir: () => Promise<Adjunto[]>) => {
    const [una] = await pedir();
    if (!una) return;
    onCerrar();
    fotos.vaciar();
    onFoto(una);
  };
  return (
    <>
      <Hoja visible={visible} onCerrar={onCerrar} titulo="Adjuntar">
        <Lista suelta>
          <Fila icono="camara" titulo="Tomar una foto" onPress={() => void foto(fotos.tomar)} />
          <Fila icono="imagen" titulo="Elegir de la galería" onPress={() => void foto(fotos.elegir)} />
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
        {fotos.error ? (
          <Texto nivel="pie" tono="error" accessibilityLiveRegion="polite">
            {fotos.error}
          </Texto>
        ) : null}
        <Texto nivel="pie" tono="secundario">
          Sin dinero en efectivo, sin menores y sin datos de contacto.
        </Texto>
      </Hoja>
      {fotos.dialogo}
    </>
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
