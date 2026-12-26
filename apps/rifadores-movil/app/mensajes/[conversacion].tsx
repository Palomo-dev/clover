/**
 * R23 · Una conversación: con un comprador o de un grupo. Si es el canal de una rifa (los avisos llegan aquí con el código
 * de la conversación), abre el canal. `?variante=` sugerencia · sugerencias-cargando · telefono · bloqueado-envio ·
 * error-envio · reportar · reporte-enviado · bloquear · bloqueada · te-bloqueo · no-supo · cargando · opciones · adjuntar.
 */
import type { Conversacion } from "@clover/datos-rifadores";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useCarga, useUltimos } from "@/datos/repositorio";
import { Boton, ErrorCarga, Pantalla, Vacio } from "@/locales";
import { AvatarAlias, ChatComprador, HiloCargando } from "@/pantallas/mensajes/comprador";
import { ChatGrupo } from "@/pantallas/mensajes/grupo";

export default function PantallaConversacion() {
  const { conversacion: id = "CV-laura", variante = "" } = useLocalSearchParams<{ conversacion: string; variante?: string }>();
  return <Abrir key={id} id={id} variante={variante} />;
}

function Abrir({ id, variante }: { id: string; variante: string }) {
  const carga = useCarga(async (r): Promise<Conversacion | null> => {
    // Desde un aviso llega con otro identificador.
    const es = (c: Conversacion) => c.id === id || c.idAviso === id;
    const suya = (await r.listarConversaciones()).find(es) ?? (await r.listarArchivadas().catch(() => [])).find(es);
    if (suya) return suya;
    // Un grupo recién creado puede no estar todavía en la bandeja.
    const g = (await r.listarGrupos().catch(() => [])).find((x) => x.id === id);
    return g ? { id, tipo: "grupo", titulo: g.nombre, ultimo: "", instante: g.creado ?? "", sinLeer: 0, miembros: g.miembros } : null;
  }, [id]);
  const conv = useUltimos(carga.datos);

  if (conv?.tipo === "canal" && conv.rifaId) return <Redirect href={{ pathname: "/mensajes/canal/[rifaId]", params: { rifaId: conv.rifaId } }} />;
  if (conv?.tipo === "grupo") return <ChatGrupo conv={conv} variante={variante} />;
  if (conv) return <ChatComprador conv={conv} variante={variante} />;
  if (carga.estado === "cargando") return <HiloCargando cabecera={id === "CV-laura" ? { titulo: "laura.r", inicio: <AvatarAlias alias="laura.r" /> } : { titulo: "Conversación" }} />;
  return (
    <Pantalla cabecera={{ titulo: "Conversación" }}>
      {carga.estado === "error" ? (
        <ErrorCarga titulo="No pudimos cargar la conversación" mensaje="Tus mensajes siguen guardados. Vuelve a intentar." onReintentar={carga.reintentar} />
      ) : (
        <Vacio icono="mensajes" titulo="No encontramos la conversación" accion={<Boton bloque texto="Volver a Mensajes" onPress={() => router.replace("/mensajes")} />} />
      )}
    </Pantalla>
  );
}
