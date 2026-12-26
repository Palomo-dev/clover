/**
 * Ajustes de notificaciones (Perfil → «Notificaciones»): qué avisos recibir y el estado del permiso del sistema.
 * `?variante=` negado.
 */
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Linking, View } from "react-native";
import { AvisoEmergente, Boton, Fila, Grupo, InterruptorSolo, Pantalla, Tarjeta, Texto, TituloGrande, type NombreIcono } from "@/locales";
import { usePermiso } from "@/permisos";
import { espacio } from "@/tema";
import { useAvisoBreve } from "@/flujos/f7/comun";

const AVISOS: { id: string; titulo: string; detalle: string; icono: NombreIcono }[] = [
  { id: "mensajes", titulo: "Mensajes", detalle: "Compradores, canales y grupos", icono: "mensajes" },
  { id: "preguntas", titulo: "Preguntas", detalle: "En la ficha de tus rifas", icono: "preguntar" },
  { id: "revision", titulo: "Revisiones", detalle: "Tus rifas, videos y documentos", icono: "ojo" },
  { id: "ventas", titulo: "Resumen de ventas", detalle: "Al final del día, con los boletos vendidos", icono: "finanzas" },
  { id: "sorteo", titulo: "Sorteo y entrega", detalle: "Cierre de ventas, resultado y entrega", icono: "regalo" },
];

export default function Notificaciones() {
  const { variante = "" } = useLocalSearchParams<{ variante?: string }>();
  const permiso = usePermiso("notificaciones");
  const [activos, setActivos] = useState<Record<string, boolean>>({ mensajes: true, preguntas: true, revision: true, ventas: true, sorteo: true });
  const toast = useAvisoBreve();
  const negado = variante === "negado" || permiso.estado === "negado";
  const sinPedir = !negado && permiso.estado === "sin-pedir";

  return (
    <Pantalla cabecera={{}} encima={<AvisoEmergente texto={toast.aviso?.texto ?? ""} visible={Boolean(toast.aviso)} />} contenidoStyle={{ gap: espacio[4] }}>
      <TituloGrande detalle={negado ? "Los avisos de seguridad y de pagos siempre llegan por correo." : "Los avisos de seguridad y de pagos siempre llegan."}>Notificaciones</TituloGrande>

      {negado ? (
        <Tarjeta style={{ gap: 2 }}>
          <Texto nivel="h3">Tu celular tiene apagados los avisos</Texto>
          <Texto nivel="pie" tono="secundario">
            Actívalos en los ajustes del celular para usar estas opciones.
          </Texto>
          <Boton texto="Abrir los ajustes" bloque onPress={() => void Linking.openSettings()} style={{ marginTop: espacio[3] }} />
        </Tarjeta>
      ) : sinPedir ? (
        <Tarjeta style={{ gap: 2 }}>
          <Texto nivel="h3">Entérate a tiempo</Texto>
          <Texto nivel="pie" tono="secundario">
            Te avisamos de mensajes, preguntas y revisiones. Nada de publicidad.
          </Texto>
          <Boton texto="Activar notificaciones" bloque onPress={() => void permiso.pedir()} style={{ marginTop: espacio[3] }} />
        </Tarjeta>
      ) : null}
      {permiso.dialogo}

      <View style={{ opacity: negado ? 0.55 : 1 }}>
        <Grupo>
          {AVISOS.map((a) => (
            <Fila
              key={a.id}
              icono={a.icono}
              titulo={a.titulo}
              detalle={a.detalle}
              derecha={
                <InterruptorSolo
                  etiqueta={`${a.titulo}: ${a.detalle}`}
                  activo={Boolean(activos[a.id]) && !negado}
                  deshabilitado={negado}
                  onCambiar={(v) => {
                    setActivos((x) => ({ ...x, [a.id]: v }));
                    toast.mostrar(v ? `Activamos «${a.titulo}».` : `Desactivamos «${a.titulo}».`);
                  }}
                />
              }
            />
          ))}
        </Grupo>
      </View>
      {negado ? (
        <Texto nivel="pie" tono="secundario">
          Se activan cuando permitas las notificaciones.
        </Texto>
      ) : null}
    </Pantalla>
  );
}
