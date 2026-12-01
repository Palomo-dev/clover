/**
 * R21 · Mis videos. Estados En revisión · Publicado · Rechazado (con motivo) · Retirado y lo que
 * trajo cada video. `?variante=` cargando · vacio · vacio-sin-rifa · error · filtro-vacio.
 * `?filtro=` en-revision | publicados | rechazados | retirados.
 */
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import type { EstadoVideo } from "@clover/datos-rifadores";
import { useCarga } from "@/datos/repositorio";
import { Boton, BotonIcono, Chip, ErrorCarga, Icono, Pantalla, Texto, Vacio } from "@/locales";
import { claro, espacio } from "@/tema";
import { RESUMEN_MES, VIDEOS_F7, type VideoF7 } from "@/flujos/f7/guion";
import { FilaMetricas, TarjetaVideo, TarjetaVideoEsqueleto } from "@/flujos/f7/video";

const TODOS: { id: string; texto: string; estado?: EstadoVideo; sustantivo: string } = { id: "todos", texto: "Todos", sustantivo: "" };
const FILTROS: (typeof TODOS)[] = [
  TODOS,
  { id: "en-revision", texto: "En revisión", estado: "En revisión", sustantivo: "en revisión" },
  { id: "publicados", texto: "Publicados", estado: "Publicado", sustantivo: "publicados" },
  { id: "rechazados", texto: "Rechazados", estado: "Rechazado", sustantivo: "rechazados" },
  { id: "retirados", texto: "Retirados", estado: "Retirado", sustantivo: "retirados" },
];

/** Ids del ejemplo del paquete: lo demás es lo que subió el rifador en esta sesión. */
const IDS_EJEMPLO = ["VD-301", "VD-288", "VD-276", "VD-270", "VD-201"];

export default function MisVideos() {
  const { variante = "", filtro: filtroParam } = useLocalSearchParams<{ variante?: string; filtro?: string }>();
  const carga = useCarga(async (r) => ({ videos: await r.listarVideos(), rifas: await r.listarRifas() }));
  const [filtro, setFiltro] = useState(filtroParam ?? (variante === "filtro-vacio" ? "rechazados" : "todos"));

  const subir = <BotonIcono icono="mas" etiqueta="Subir video" onPress={() => router.push("/videos/subir")} />;
  const cabecera = { titulo: "Mis videos", acciones: subir };

  if (variante === "error" || carga.estado === "error") {
    return (
      <Pantalla cabecera={cabecera}>
        <ErrorCarga mensaje="No pudimos cargar tus videos. Revisa tu conexión e inténtalo de nuevo." onReintentar={carga.reintentar} />
      </Pantalla>
    );
  }

  const cargando = variante === "cargando" || carga.estado === "cargando";
  const nuevos: VideoF7[] =
    carga.estado === "listo"
      ? carga.datos.videos
          .filter((v) => !IDS_EJEMPLO.includes(v.id))
          .map((v) => ({
            id: v.id,
            titulo: v.titulo,
            rifa: carga.datos.rifas.find((r) => r.id === v.rifaId)?.titulo ?? "",
            estado: v.estado,
            linea: `Enviado el 30/11/2026 · ${v.duracion}`,
            duracion: v.duracion,
            texto: v.titulo,
          }))
      : [];
  let videos = variante === "filtro-vacio" ? VIDEOS_F7.filter((v) => v.estado !== "Rechazado") : [...nuevos, ...VIDEOS_F7];
  if (variante === "vacio" || variante === "vacio-sin-rifa") videos = [];
  const sinRifaEnVenta = variante === "vacio-sin-rifa" || (carga.estado === "listo" && !carga.datos.rifas.some((r) => r.estado === "En venta"));

  if (!cargando && videos.length === 0) {
    return (
      <Pantalla cabecera={cabecera}>
        <Vacio
          icono="video"
          titulo="Aún no tienes videos"
          texto={sinRifaEnVenta ? "Para subir un video necesitas una rifa en venta." : "Los videos cortos ayudan a que los compradores conozcan el premio. Cada video va ligado a una rifa en venta."}
          accion={
            sinRifaEnVenta ? (
              <Boton texto="Ir a Mis rifas" onPress={() => router.push("/mis-rifas")} />
            ) : (
              <Boton texto="Subir video" onPress={() => router.push("/videos/subir")} />
            )
          }
        />
      </Pantalla>
    );
  }

  const activo = FILTROS.find((f) => f.id === filtro) ?? TODOS;
  const visibles = activo.estado ? videos.filter((v) => v.estado === activo.estado) : videos;
  const cuenta = (f: (typeof FILTROS)[number]) => (f.estado ? videos.filter((v) => v.estado === f.estado).length : videos.length);

  return (
    <Pantalla cabecera={cabecera} onActualizar={carga.recargar} actualizando={carga.actualizando}>
      <View style={{ gap: espacio[2] }}>
        <Texto nivel="pie" tono="secundario">
          Noviembre de <Texto nivel="pie" mono tono="secundario">2026</Texto> · videos publicados
        </Texto>
        {cargando ? null : (
          <FilaMetricas
            grande
            metricas={[
              { etiqueta: "vistas", valor: RESUMEN_MES.vistas },
              { etiqueta: "guardados", valor: RESUMEN_MES.guardados },
              { etiqueta: "boletos vendidos", valor: RESUMEN_MES.boletos },
            ]}
          />
        )}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: espacio[2] }} style={{ marginHorizontal: -16 }}>
        <View style={{ width: 8 }} />
        {FILTROS.map((f) => (
          <Chip key={f.id} texto={f.texto} cuenta={cargando ? undefined : cuenta(f)} activo={f.id === activo.id} onPress={() => setFiltro(f.id)} />
        ))}
        <View style={{ width: 8 }} />
      </ScrollView>

      {cargando ? (
        <View style={{ gap: espacio[3] }}>
          <TarjetaVideoEsqueleto />
          <TarjetaVideoEsqueleto />
          <TarjetaVideoEsqueleto />
        </View>
      ) : visibles.length === 0 ? (
        <Texto tono="secundario" accessibilityLiveRegion="polite">
          No tienes videos {activo.sustantivo}.
        </Texto>
      ) : (
        <View style={{ gap: espacio[3] }}>
          {visibles.map((v) => (
            <TarjetaVideo
              key={v.id}
              video={v}
              onPress={() => router.push({ pathname: "/videos/[id]", params: { id: v.id } })}
              onCorregir={() => router.push({ pathname: "/videos/subir", params: { texto: v.texto } })}
              onEscribir={() => router.push("/cuenta/historial")}
            />
          ))}
        </View>
      )}

      <View style={{ flexDirection: "row", gap: espacio[2] }}>
        <Icono nombre="info" tamano={16} color={claro.texto2} />
        <Texto nivel="pie" tono="secundario" style={{ flex: 1 }}>
          Boletos vendidos: compras hechas en las <Texto nivel="pie" mono tono="secundario">24</Texto> horas siguientes a ver el video, por la misma persona. Es una estimación.
        </Texto>
      </View>
    </Pantalla>
  );
}
