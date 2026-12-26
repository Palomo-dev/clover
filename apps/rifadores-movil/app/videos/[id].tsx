/**
 * R21 · Detalle del video: el video a sangre, su estado, sus cifras, la rifa y el texto. Los botones cambian con el
 * estado; retirar y cancelar el envío piden confirmación (`repo.retirarVideo`). `?variante=` opciones · retirar.
 */
import { SelloGarantias } from "@clover/ui-movil";
import * as Clipboard from "expo-clipboard";
import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import { Pressable, Share, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { Boton, BotonIcono, Enlace, ErrorCarga, Hoja, Icono, Lista, MiniaturaPremio, Pantalla, Seccion, Tarjeta, Texto, useTema, Vacio } from "@/locales";
import { espacio, margen } from "@/tema";
import { VistaVideo } from "@/flujos/f7/camara";
import { AvisoBreve, Dialogo, FilaAccion, FilasEsqueleto, useAvisoBreve } from "@/flujos/f7/comun";
import { VIDEOS_F7, type VideoF7 } from "@/flujos/f7/guion";
import { aVideoF7, Duracion, EtiquetaVideo, FilaMetricas, metricasDe, selloDe } from "@/flujos/f7/video";

const ALTO_VIDEO = 520;

export default function DetalleVideo() {
  const { id, variante = "" } = useLocalSearchParams<{ id: string; variante?: string }>();
  const repo = useRepositorio();
  const tema = useTema();
  const zona = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const carga = useCarga(async (r) => ({ videos: await r.listarVideos(), rifas: await r.listarRifas() }));
  const [retirado, setRetirado] = useState<VideoF7 | null>(null);
  const [opciones, setOpciones] = useState(variante === "opciones");
  const [retirar, setRetirar] = useState(variante === "retirar");
  const [silencio, setSilencio] = useState(false);
  const toast = useAvisoBreve();

  const rifas = carga.estado === "listo" ? carga.datos.rifas : [];
  const subido = carga.estado === "listo" ? carga.datos.videos.find((v) => v.id === id) : undefined;
  const video = retirado ?? (repo.origen === "api" ? undefined : VIDEOS_F7.find((v) => v.id === id)) ?? (subido ? aVideoF7(subido, rifas) : undefined);

  if (!video) {
    return (
      <Pantalla>
        {carga.estado === "cargando" ? (
          <FilasEsqueleto bloque={380} filas={2} etiqueta="Cargando el video" />
        ) : carga.estado === "error" ? (
          <ErrorCarga onReintentar={carga.reintentar} />
        ) : (
          <Vacio icono="video" titulo="No encontramos ese video" accion={<Boton texto="Ver mis videos" onPress={() => router.replace("/videos")} bloque />} />
        )}
      </Pantalla>
    );
  }

  const { estado } = video;
  const enRevision = estado === "En revisión";
  const rifa = rifas.find((r) => r.titulo === video.rifa);
  const metricas = metricasDe(video);
  const compartir = () => void Share.share({ message: `${video.titulo} · ${video.rifa} · Clover` }).catch(() => undefined);
  const corregir = () => router.push({ pathname: "/videos/subir", params: { texto: video.texto } });
  const escribir = () => router.push({ pathname: "/cuenta/historial", params: { segmento: "soporte" } });
  const confirmarRetiro = async () => {
    setRetirar(false);
    if (repo.origen === "api") {
      try {
        await repo.retirarVideo(id);
      } catch {
        toast.mostrar("No pudimos retirarlo. Vuelve a intentar.");
        return;
      }
      setRetirado({ ...video, estado: "Retirado", linea: enRevision ? "Cancelaste el envío" : "Lo retiraste", motivo: undefined });
    } else {
      await repo.retirarVideo(id).catch(() => undefined);
      setRetirado({ ...video, estado: "Retirado", linea: enRevision ? "Cancelaste el envío el 30/11/2026" : "Lo retiraste el 30/11/2026", motivo: undefined });
    }
    toast.mostrar(enRevision ? "Cancelamos el envío." : "Retiramos el video.");
  };

  const dock =
    estado === "Publicado" ? (
      <Boton texto="Compartir" icono="compartir" onPress={compartir} bloque />
    ) : enRevision ? (
      <Boton texto="Cancelar el envío" variante="secundario" onPress={() => setRetirar(true)} bloque />
    ) : estado === "Rechazado" ? (
      <Boton texto="Subir versión corregida" variante="compra" onPress={corregir} bloque />
    ) : (
      <Boton texto="Subir otro video" onPress={() => router.push("/videos/subir")} bloque />
    );

  return (
    <Pantalla
      cabecera={false}
      accion={dock}
      contenidoStyle={{ paddingHorizontal: 0, paddingTop: 0, gap: 0 }}
      scrollProps={{ style: { flex: 1, marginTop: -zona.top } }}
      encima={<AvisoBreve texto={toast.aviso?.texto ?? ""} visible={Boolean(toast.aviso)} onCerrar={toast.cerrar} />}
    >
      <StatusBar style="light" />
      <VistaVideo
        uri={null}
        ancho={width}
        alto={ALTO_VIDEO}
        categoria={rifa?.premio.categoria ?? video.rifa}
        sobreimpresion
        sello={selloDe(rifa)}
        silencio={silencio}
        aSangre
        onSinArchivo={() => toast.mostrar("Este es un video de ejemplo.")}
      >
        <View style={[estilos.controles, { top: zona.top + espacio[2] }]} pointerEvents="box-none">
          <BotonIcono icono="atras" etiqueta="Volver" variante="sobre-video" onPress={() => (router.canGoBack() ? router.back() : router.replace("/videos"))} />
          <View style={{ flexDirection: "row", gap: espacio[2] }}>
            <BotonIcono icono={silencio ? "silencio" : "volumen"} etiqueta={silencio ? "Activar el sonido" : "Quitar el sonido"} variante="sobre-video" onPress={() => setSilencio((v) => !v)} />
            <BotonIcono icono="mas-opciones" etiqueta="Más opciones" variante="sobre-video" onPress={() => setOpciones(true)} />
          </View>
        </View>
        <View style={{ position: "absolute", right: margen - 12, top: zona.top + 52 }}>
          <Duracion valor={video.duracion} grande />
        </View>
      </VistaVideo>

      <View style={{ paddingHorizontal: margen, paddingTop: 18, gap: espacio[4] }}>
        <View>
          <EtiquetaVideo estado={estado} />
          <Texto nivel="h1" style={{ fontSize: 26, lineHeight: 31, marginTop: 10 }}>
            {video.titulo}
          </Texto>
          <Texto nivel="pie" tono="secundario">
            {video.linea.split(" · ")[0]} · {video.id}
          </Texto>
          {metricas ? (
            <View style={{ marginTop: 14, gap: 6 }}>
              <FilaMetricas metricas={metricas} arriba grande />
              <Texto nivel="pie" tono="secundario">
                Datos del 30/11/2026 a las 09:41
              </Texto>
            </View>
          ) : null}
        </View>

        {enRevision ? <Texto>Lo revisa una persona del equipo de Clover, casi siempre en menos de 24 horas.</Texto> : null}
        {estado === "Rechazado" ? (
          <Tarjeta style={{ padding: 18, gap: espacio[2] }}>
            <Texto nivel="h3">Por qué no lo publicamos</Texto>
            <Texto>{video.motivo ?? "No cumple las reglas de los videos."}</Texto>
            <Enlace onPress={escribir}>¿Crees que es un error? Escríbenos</Enlace>
          </Tarjeta>
        ) : null}
        {estado === "Retirado" ? (
          <View style={{ gap: espacio[2] }}>
            {video.motivo ? <Texto>{video.motivo}</Texto> : null}
            <Texto>No se puede volver a publicar. Si lo quieres de nuevo, súbelo otra vez.</Texto>
          </View>
        ) : null}

        <Pressable
          disabled={!rifa}
          onPress={() => rifa && router.push({ pathname: "/rifa/[id]/panel", params: { id: rifa.id } })}
          accessibilityRole={rifa ? "button" : "text"}
          accessibilityLabel={rifa ? `Ver la rifa ${video.rifa}` : video.rifa}
          style={({ pressed }) => [estilos.rifa, pressed ? { opacity: 0.7 } : null]}
        >
          <MiniaturaPremio categoria={rifa?.premio.categoria ?? video.rifa} tono={rifa ? "pino" : "trebol"} lado={48} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Texto nivel="h3" accessibilityRole="text">
              {video.rifa}
            </Texto>
            {rifa ? <SelloGarantias transparente nivel={rifa.autorizacion ? "cinco" : "verificada"} resolucion={rifa.autorizacion} /> : null}
          </View>
          {rifa ? <Icono nombre="adelante" tamano={20} color={tema.textoTerciario} /> : null}
        </Pressable>

        <Seccion titulo="Texto" style={{ gap: espacio[1], marginTop: espacio[2] }}>
          <Texto>{video.texto}</Texto>
        </Seccion>
        {estado === "Publicado" || estado === "Rechazado" ? (
          <Pressable onPress={() => setRetirar(true)} accessibilityRole="button" hitSlop={12} style={{ alignSelf: "flex-start", marginTop: espacio[2] }}>
            <Texto nivel="pieFuerte" tono="error">
              Retirar video
            </Texto>
          </Pressable>
        ) : null}
      </View>

      <Hoja visible={opciones} onCerrar={() => setOpciones(false)} titulo={video.titulo}>
        <Lista suelta>
          <FilaAccion icono="compartir" texto="Compartir" onPress={() => (setOpciones(false), compartir())} />
          <FilaAccion
            icono="copiar"
            texto="Copiar el código"
            detalle={video.id}
            onPress={() => {
              setOpciones(false);
              void Clipboard.setStringAsync(video.id);
              toast.mostrar(`Copiamos el código ${video.id}.`);
            }}
          />
          {estado !== "Retirado" ? <FilaAccion icono="eliminar" texto={enRevision ? "Cancelar el envío" : "Retirar video"} onPress={() => (setOpciones(false), setRetirar(true))} /> : null}
        </Lista>
      </Hoja>

      <Dialogo
        visible={retirar}
        titulo={enRevision ? "¿Cancelar el envío?" : "¿Retirar este video?"}
        texto={
          enRevision
            ? "Clover deja de revisarlo. El video original sigue en tu galería."
            : estado === "Rechazado"
              ? "No está publicado. Si lo quieres de nuevo, tendrías que subirlo otra vez."
              : "Deja de verse en Descubrir y en tu perfil. Sus cifras se guardan. No se puede volver a publicar: tendrías que subirlo otra vez."
        }
        onCerrar={() => setRetirar(false)}
        botones={[
          { texto: enRevision ? "Cancelar el envío" : "Retirar video", onPress: () => void confirmarRetiro(), peligro: true },
          { texto: enRevision ? "Seguir en revisión" : estado === "Rechazado" ? "Dejarlo así" : "Dejarlo publicado", onPress: () => setRetirar(false) },
        ]}
      />
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  controles: { position: "absolute", left: margen, right: margen, flexDirection: "row", justifyContent: "space-between" },
  rifa: { flexDirection: "row", alignItems: "center", gap: espacio[3], minHeight: 56 },
});
