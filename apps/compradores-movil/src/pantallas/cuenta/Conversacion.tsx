/** Un enlace a una conversación no dice de qué tipo es: aquí se mira y se abre el chat, el grupo o el canal. */
import { Redirect, router, useLocalSearchParams, type Href } from "expo-router";
import { codigoError, useCarga } from "@/datos/repositorio";
import { Cargando, Pantalla } from "@/locales";
import { rutaConversacion } from "@/pantallas/f3/C24Mensajes";
import { Centrado, ConSesion, MarcoCuenta, NoCargo } from "./piezas";

function Contenido({ id }: { id: string }) {
  const c = useCarga((r) => r.conversacion(id), [id]);
  if (c.estado === "listo") return <Redirect href={rutaConversacion(c.datos) as Href} />;
  if (c.estado === "cargando")
    return (
      <Pantalla>
        <Cargando />
      </Pantalla>
    );
  return (
    <MarcoCuenta centrada respaldo="/mensajes">
      {codigoError(c.error) === "no_encontrado" ? (
        <Centrado icono="mensajes" titulo="Esta conversación ya no está" texto="La borraron o saliste del grupo." acciones={[{ texto: "Ver mis mensajes", onPress: () => router.replace("/mensajes") }]} />
      ) : (
        <NoCargo titulo="No cargó la conversación" onReintentar={c.reintentar} />
      )}
    </MarcoCuenta>
  );
}

export default function PantallaConversacion() {
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  return (
    <ConSesion ruta={`/conversacion/${encodeURIComponent(id)}`} texto="Ingresa para ver tus mensajes.">
      <Contenido id={id} />
    </ConSesion>
  );
}
