/**
 * Ajustes de notificaciones (Perfil → «Notificaciones»). Sin mesa en el diseño: ajustes simples
 * con el estado del permiso del sistema y qué avisos recibir. `?variante=` negado.
 */
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Linking, Platform, View } from "react-native";
import { Boton, Interruptor, Pantalla, Seccion, Separador, Texto } from "@/locales";
import { usePermiso } from "@/permisos";
import { espacio } from "@/tema";
import { AvisoBreve, BloqueGris, useAvisoBreve } from "@/flujos/f7/comun";

const AVISOS = [
  { id: "mensajes", titulo: "Mensajes de compradores", detalle: "Cuando un comprador te escribe por chat." },
  { id: "preguntas", titulo: "Preguntas nuevas", detalle: "Preguntas públicas sobre tus rifas." },
  { id: "revision", titulo: "Revisión de rifas y videos", detalle: "Cuando Clover aprueba, observa o rechaza algo tuyo." },
  { id: "ventas", titulo: "Resumen de ventas", detalle: "Un resumen al final del día, con los boletos vendidos." },
  { id: "sorteo", titulo: "Sorteo y entrega", detalle: "Cierre de ventas, resultado del sorteo y pasos de la entrega." },
] as const;

export default function Notificaciones() {
  const { variante = "" } = useLocalSearchParams<{ variante?: string }>();
  const permiso = usePermiso("notificaciones");
  const [activos, setActivos] = useState<Record<string, boolean>>({ mensajes: true, preguntas: true, revision: true, ventas: true, sorteo: true });
  const toast = useAvisoBreve();
  const negado = variante === "negado" || permiso.estado === "negado";

  return (
    <Pantalla cabecera={{ titulo: "Notificaciones" }}>
      {negado ? (
        <BloqueGris icono="sin-notificaciones" texto="Las notificaciones están desactivadas en tu teléfono. Revisa Mensajes con frecuencia o actívalas en Ajustes.">
          <Boton texto={Platform.OS === "android" ? "Abrir configuración" : "Abrir Ajustes"} variante="secundario" onPress={() => void Linking.openSettings()} style={{ alignSelf: "flex-start" }} />
        </BloqueGris>
      ) : permiso.estado === "sin-pedir" ? (
        <BloqueGris icono="notificaciones" texto="Te avisamos de mensajes de compradores, preguntas nuevas y de la revisión de tus rifas y videos. Nada de publicidad.">
          <Boton texto="Activar notificaciones" onPress={() => void permiso.pedir()} style={{ alignSelf: "flex-start" }} />
        </BloqueGris>
      ) : null}
      {permiso.dialogo}

      <Seccion titulo="Qué te avisamos">
        <View>
          {AVISOS.map((a, i) => (
            <View key={a.id}>
              {i > 0 ? <Separador /> : null}
              <Interruptor
                etiqueta={a.titulo}
                detalle={a.detalle}
                activo={Boolean(activos[a.id]) && !negado}
                deshabilitado={negado}
                onCambiar={(v) => {
                  setActivos((x) => ({ ...x, [a.id]: v }));
                  toast.mostrar(v ? `Activamos «${a.titulo}».` : `Desactivamos «${a.titulo}».`);
                }}
              />
            </View>
          ))}
        </View>
      </Seccion>
      <View style={{ gap: espacio[2] }}>
        <Texto nivel="pie" tono="secundario">
          Los avisos de seguridad y de pagos siempre llegan, aunque apagues los demás.
        </Texto>
      </View>
      <AvisoBreve texto={toast.aviso?.texto ?? ""} visible={Boolean(toast.aviso)} onCerrar={toast.cerrar} />
    </Pantalla>
  );
}
