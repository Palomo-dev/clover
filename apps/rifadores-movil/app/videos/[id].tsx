/**
 * R21 · Detalle del video: el video a sangre, su estado, sus cifras, la rifa y el texto. Los botones cambian con el
 * estado; retirar y cancelar el envío piden confirmación (`repo.retirarVideo`).
 * `?variante=` retirar · auto (VideoAuto) · persona (VideoPersona).
 */
import { SelloGarantias } from "@clover/ui-movil";
import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import { Share, StyleSheet, useWindowDimensions, View } from "react-native";
import { Pressable } from "@clover/ui-movil";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { mensajeServidor } from "@/datos/errores";
import { useFoto, useFotoPremio } from "@/datos/fotos";
import { horaBogota } from "@/datos/reloj";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { olvidarVideo, videoParaVer } from "@/datos/video";
import { Boton, BotonIcono, Bloque, Enlace, ErrorCarga, Icono, MiniaturaDePremio, Pantalla, Seccion, Tarjeta, Texto, useTema, Vacio } from "@/locales";
import { espacio, margen } from "@/tema";
import { VistaVideo } from "@/flujos/f7/camara";
import { AvisoBreve, Dialogo, FilasEsqueleto, useAvisoBreve } from "@/flujos/f7/comun";
import { VIDEOS_F7, type VideoF7 } from "@/flujos/f7/guion";
import { aVideoF7, Duracion, EtiquetaVideo, FilaMetricas, metricasDe, selloDe } from "@/flujos/f7/video";
import { Traducida } from "@/idiomas";

const ALTO_VIDEO = 520;

export default function DetalleVideo() {
  return (
    <Traducida>
      <Contenido />
    </Traducida>
  );
}

function Contenido() {
  const { id, variante = "" } = useLocalSearchParams<{ id: string; variante?: string }>();
  const repo = useRepositorio();
  const tema = useTema();
  const zona = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const carga = useCarga(async (r) => {
    const [videos, rifas, pasadas] = await Promise.all([r.listarVideos(), r.listarRifas(), r.listarHistorial().catch(() => [])]);
    return { videos, rifas, pasadas };
  });
  const [retirado, setRetirado] = useState<VideoF7 | null>(null);
  const [retirar, setRetirar] = useState(variante === "retirar");
  const [silencio, setSilencio] = useState(false);
  const [archivo, setArchivo] = useState<string | null>(null);
  const [trayendo, setTrayendo] = useState(false);
  const toast = useAvisoBreve();

  const rifas = carga.estado === "listo" ? carga.datos.rifas : [];
  const subido = carga.estado === "listo" ? carga.datos.videos.find((v) => v.id === id) : undefined;
  const video = retirado ?? (repo.origen === "api" ? undefined : VIDEOS_F7.find((v) => v.id === id)) ?? (subido ? aVideoF7(subido, [...rifas, ...(carga.estado === "listo" ? carga.datos.pasadas : [])]) : undefined);
  const suya = useFoto(subido?.conPortada ? `portada:${id}` : null, (r) => r.leerPortadaVideo(id));
  // Mientras el servidor saca la portada, la foto del premio.
  const esperaPortada = Boolean(subido?.conPortada) && !suya.uri && !suya.fallo;
  const fotoPremio = useFotoPremio(subido && !suya.uri && !esperaPortada ? rifas.find((r) => r.id === subido.rifaId)?.premio : null, width);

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

  const api = repo.origen === "api";
  const auto = !api && variante === "auto";
  const persona = !api && variante === "persona";
  const estado = auto ? "Publicado" : video.estado;
  const enRevision = estado === "En revisión";
  const rifa = rifas.find((r) => (video.rifaId ? r.id === video.rifaId : r.titulo === video.rifa));
  const metricas = auto ? null : metricasDe(video);
  // Uno que no salió al aire no tiene nada que retirar.
  const sePuedeRetirar = estado === "Publicado" && !auto;
  const compartir = () => void Share.share({ message: `${video.titulo} · ${video.rifa} · Clover` }).catch(() => undefined);
  const corregir = () => router.push({ pathname: "/videos/subir", params: { texto: video.texto, ...(rifa ? { rifa: rifa.id } : {}) } });
  const escribir = () => router.push({ pathname: "/cuenta/historial", params: { segmento: "soporte" } });
  const confirmarRetiro = async () => {
    setRetirar(false);
    if (repo.origen === "api") {
      try {
        await repo.retirarVideo(id);
      } catch (e) {
        toast.mostrar(mensajeServidor(e) ?? "No pudimos retirarlo. Vuelve a intentar.");
        return;
      }
      setRetirado({ ...video, estado: "Retirado", linea: enRevision ? "Cancelaste el envío" : "Lo retiraste", motivo: undefined });
    } else {
      await repo.retirarVideo(id).catch(() => undefined);
      setRetirado({ ...video, estado: "Retirado", linea: enRevision ? "Cancelaste el envío el 30/11/2026" : "Lo retiraste el 30/11/2026", motivo: undefined });
    }
    toast.mostrar(enRevision ? "Cancelamos el envío." : "Retiramos el video.");
  };

  /** El video puede pesar mucho: se trae al tocar «Reproducir», no al entrar. */
  const traer = async () => {
    if (!api) return toast.mostrar("Este es un video de ejemplo.");
    if (trayendo) return;
    setTrayendo(true);
    try {
      setArchivo(await videoParaVer(id, () => repo.leerArchivoVideo(id)));
    } catch (e) {
      toast.mostrar(mensajeServidor(e) ?? "No pudimos traer el video. Vuelve a intentar.");
    } finally {
      setTrayendo(false);
    }
  };

  /** Vuelve la portada con su botón, para intentar otra vez con el video recién traído. */
  const noAbrio = () => {
    if (!archivo) return;
    olvidarVideo(id);
    setArchivo(null);
    toast.mostrar("No pudimos abrir el video. Vuelve a intentar.");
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
        key={archivo ?? "sin-archivo"}
        uri={archivo}
        imagen={suya.uri ?? fotoPremio.uri}
        cuadroCargando={esperaPortada || fotoPremio.cargando}
        arrancar
        cargando={trayendo}
        ancho={width}
        alto={ALTO_VIDEO}
        categoria={rifa?.premio.categoria ?? video.rifa}
        sobreimpresion
        sello={selloDe(rifa)}
        silencio={silencio}
        aSangre
        onSinArchivo={() => void traer()}
        onFallo={noAbrio}
      >
        <View style={[estilos.controles, { top: zona.top + espacio[2] }]} pointerEvents="box-none">
          <BotonIcono icono="atras" etiqueta="Volver" variante="sobre-video" onPress={() => (router.canGoBack() ? router.back() : router.replace("/videos"))} />
          <BotonIcono icono={silencio ? "silencio" : "volumen"} etiqueta={silencio ? "Activar el sonido" : "Quitar el sonido"} variante="sobre-video" onPress={() => setSilencio((v) => !v)} />
        </View>
        <View style={{ position: "absolute", right: margen - 12, top: zona.top + 52 }}>
          <Duracion valor={video.duracion} grande />
        </View>
      </VistaVideo>

      <View style={{ paddingHorizontal: margen, paddingTop: 18, gap: espacio[4] }}>
        <View>
          <EtiquetaVideo estado={estado} persona={persona} />
          <Texto nivel="h1" style={{ fontSize: 26, lineHeight: 31, marginTop: 10 }}>
            {video.titulo}
          </Texto>
          <Texto nivel="pie" tono="secundario">
            {`${auto ? "Hoy, 09:43" : video.linea.split(" · ")[0]} · ${video.id}`}
          </Texto>
          {metricas ? (
            <View style={{ marginTop: 14, gap: 6 }}>
              <FilaMetricas metricas={metricas} arriba grande />
              <Texto nivel="pie" tono="secundario">
                {api ? `Datos de hoy a las ${horaBogota()}` : "Datos del 30/11/2026 a las 09:41"}
              </Texto>
            </View>
          ) : null}
        </View>

        {auto ? (
          <Bloque tono="menta" style={{ gap: 2 }}>
            <Texto nivel="h2" tono="verde">
              Ya está en Descubrir
            </Texto>
            <Texto nivel="pieFuerte" tono="verde">
              Lo aprobó el sistema en 3 minutos.
            </Texto>
          </Bloque>
        ) : null}
        {persona && enRevision ? (
          <Tarjeta style={{ padding: 18, gap: espacio[1] }}>
            <Texto nivel="h3">Lo está mirando una persona</Texto>
            <Texto>En el segundo 12 no entendimos bien lo que dices. Te respondemos hoy antes de las 15:00.</Texto>
          </Tarjeta>
        ) : enRevision ? (
          <Texto>Casi siempre tarda unos minutos. Si algo no se entiende, lo mira una persona.</Texto>
        ) : null}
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
          <MiniaturaDePremio premio={rifa?.premio ?? { categoria: video.rifa }} tono={rifa ? "pino" : "trebol"} lado={48} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Texto nivel="h3" accessibilityRole="text">
              {video.rifa}
            </Texto>
            {rifa ? <SelloGarantias transparente nivel={rifa.autorizacion ? "cinco" : "verificada"} resolucion={rifa.autorizacion} /> : null}
          </View>
          {rifa ? <Icono nombre="adelante" tamano={20} color={tema.textoTerciario} /> : null}
        </Pressable>

        {estado === "Publicado" && !auto && video.texto ? (
          <Seccion titulo="Texto" style={{ gap: espacio[1], marginTop: espacio[2] }}>
            <Texto>{video.texto}</Texto>
          </Seccion>
        ) : null}
        {sePuedeRetirar ? (
          <Pressable onPress={() => setRetirar(true)} accessibilityRole="button" hitSlop={12} style={{ alignSelf: "flex-start", marginTop: espacio[2] }}>
            <Texto nivel="pieFuerte" tono="error">
              Retirar video
            </Texto>
          </Pressable>
        ) : null}
      </View>

      <Dialogo
        visible={retirar}
        titulo={enRevision ? "¿Cancelar el envío?" : "¿Retirar este video?"}
        texto={
          enRevision
            ? "Clover deja de revisarlo. El video original sigue en tu galería."
            : "Deja de verse en Descubrir y en tu perfil. No se puede volver a publicar: tendrías que subirlo otra vez."
        }
        onCerrar={() => setRetirar(false)}
        botones={[
          { texto: enRevision ? "Cancelar el envío" : "Retirar video", onPress: () => void confirmarRetiro(), peligro: true },
          { texto: enRevision ? "Seguir en revisión" : "Dejarlo publicado", onPress: () => setRetirar(false) },
        ]}
      />
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  controles: { position: "absolute", left: margen, right: margen, flexDirection: "row", justifyContent: "space-between" },
  rifa: { flexDirection: "row", alignItems: "center", gap: espacio[3], minHeight: 56 },
});
