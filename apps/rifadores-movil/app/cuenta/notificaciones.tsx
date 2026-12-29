/**
 * Ajustes de notificaciones (Perfil → «Notificaciones»): qué avisos recibir y el estado del permiso del sistema.
 * `?variante=` negado.
 */
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Linking, View } from "react-native";
import type { PreferenciasAvisos } from "@clover/datos-rifadores";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { AvisoEmergente, Boton, ErrorCarga, Fila, Grupo, InterruptorSolo, Pantalla, Tarjeta, Texto, TituloGrande, type NombreIcono } from "@/locales";
import { usePermiso } from "@/permisos";
import { espacio } from "@/tema";
import { FilasEsqueleto, useAvisoBreve } from "@/flujos/f7/comun";

const AVISOS: { id: keyof PreferenciasAvisos; titulo: string; detalle: string; icono: NombreIcono }[] = [
  { id: "mensajes", titulo: "Mensajes", detalle: "Compradores, canales y grupos", icono: "mensajes" },
  { id: "preguntas", titulo: "Preguntas", detalle: "En la ficha de tus rifas", icono: "preguntar" },
  { id: "revisiones", titulo: "Revisiones", detalle: "Tus rifas, videos y documentos", icono: "ojo" },
  { id: "resumenVentas", titulo: "Resumen de ventas", detalle: "Cada día a las 20:00", icono: "finanzas" },
  { id: "sorteoEntrega", titulo: "Sorteo y entrega", detalle: "Fechas, ganador y entrega", icono: "premio" },
];

export default function Notificaciones() {
  const { variante = "" } = useLocalSearchParams<{ variante?: string }>();
  const permiso = usePermiso("notificaciones");
  const repo = useRepositorio();
  const carga = useCarga((r) => r.obtenerPreferenciasAvisos());
  /** Lo que se acaba de tocar, encima de lo leído. */
  const [cambios, setCambios] = useState<Partial<PreferenciasAvisos>>({});
  const activos = carga.datos ? { ...carga.datos, ...cambios } : null;
  const toast = useAvisoBreve();
  const cambiar = async (id: keyof PreferenciasAvisos, titulo: string, v: boolean) => {
    setCambios((c) => ({ ...c, [id]: v }));
    try {
      await repo.guardarPreferenciasAvisos({ [id]: v });
      toast.mostrar(v ? `Activamos «${titulo}».` : `Desactivamos «${titulo}».`);
    } catch {
      setCambios((c) => ({ ...c, [id]: !v }));
      toast.mostrar(`No pudimos guardar «${titulo}». Inténtalo de nuevo.`);
    }
  };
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

      {activos ? (
        <View style={{ opacity: negado ? 0.55 : 1 }}>
          <Grupo>
            {AVISOS.map((a) => (
              <Fila
                key={a.id}
                icono={a.icono}
                titulo={a.titulo}
                detalle={a.detalle}
                derecha={<InterruptorSolo etiqueta={`${a.titulo}: ${a.detalle}`} activo={activos[a.id] && !negado} deshabilitado={negado} onCambiar={(v) => void cambiar(a.id, a.titulo, v)} />}
              />
            ))}
          </Grupo>
        </View>
      ) : carga.estado === "error" ? (
        <ErrorCarga onReintentar={carga.reintentar} />
      ) : (
        <FilasEsqueleto filas={5} etiqueta="Cargando tus notificaciones" />
      )}
      {negado && activos ? (
        <Texto nivel="pie" tono="secundario">
          Se activan cuando permitas las notificaciones.
        </Texto>
      ) : null}
    </Pantalla>
  );
}
