/**
 * R21 · Detalle del video (variante 8, pantalla apilada). Botones según el estado; retirar con
 * confirmación (`repo.retirarVideo`). `?variante=` opciones · retirar.
 */
import * as Clipboard from "expo-clipboard";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Share, View } from "react-native";
import { useRepositorio } from "@/datos/repositorio";
import { Boton, BotonIcono, Hoja, Pantalla, Texto, Vacio } from "@/locales";
import { espacio } from "@/tema";
import { AvisoBreve, FilaAccion, useAvisoBreve } from "@/flujos/f7/comun";
import { VIDEOS_F7, type VideoF7 } from "@/flujos/f7/guion";
import { EtiquetaVideo, FilaMetricas, metricasDe, Miniatura } from "@/flujos/f7/video";

export default function DetalleVideo() {
  const { id, variante = "" } = useLocalSearchParams<{ id: string; variante?: string }>();
  const repo = useRepositorio();
  const original = VIDEOS_F7.find((v) => v.id === id);
  const [video, setVideo] = useState<VideoF7 | undefined>(original);
  const [opciones, setOpciones] = useState(variante === "opciones");
  const [retirar, setRetirar] = useState(variante === "retirar");
  const toast = useAvisoBreve();

  if (!video) {
    return (
      <Pantalla cabecera={{ titulo: "Video" }}>
        <Vacio icono="video" titulo="No encontramos ese video" accion={<Boton texto="Ver mis videos" onPress={() => router.replace("/videos")} />} />
      </Pantalla>
    );
  }
  const metricas = metricasDe(video);
  const compartir = () => void Share.share({ message: `${video.titulo} · ${video.rifa} · Clover` });
  const confirmarRetiro = async () => {
    setRetirar(false);
    await repo.retirarVideo(id).catch(() => undefined);
    setVideo({ ...video, estado: "Retirado", linea: "Retirado el 30/11/2026", motivo: "Lo retiraste el 30/11/2026." });
    toast.mostrar("Retiramos el video.");
  };

  const botones =
    video.estado === "Publicado" ? (
      <>
        <Boton texto="Compartir" icono="compartir" onPress={compartir} bloque />
        <Boton texto="Retirar video" variante="secundario" onPress={() => setRetirar(true)} bloque />
      </>
    ) : video.estado === "En revisión" ? (
      <Boton texto="Cancelar envío" variante="secundario" onPress={() => setRetirar(true)} bloque />
    ) : video.estado === "Rechazado" ? (
      <Boton texto="Subir versión corregida" onPress={() => router.push({ pathname: "/videos/subir", params: { texto: video.texto } })} bloque />
    ) : null;

  return (
    <Pantalla cabecera={{ titulo: "Video", acciones: <BotonIcono icono="mas-opciones" etiqueta="Más opciones" onPress={() => setOpciones(true)} /> }}>
      <View style={{ alignItems: "center" }}>
        <Miniatura ancho={240} alto={427} sobreimpresion apagada={video.estado === "Retirado"} />
      </View>
      <View style={{ gap: espacio[1] }}>
        <EtiquetaVideo estado={video.estado} />
        <Texto nivel="h3">{video.titulo}</Texto>
        <Texto nivel="pie" tono="secundario">
          {video.rifa}
        </Texto>
        <Texto nivel="pie" mono tono="secundario">
          {video.linea}
        </Texto>
        <Texto nivel="pie" mono tono="secundario">
          Código {video.id}
        </Texto>
      </View>
      {video.motivo ? <Texto>{video.motivo}</Texto> : null}
      {metricas ? (
        <View style={{ gap: espacio[2] }}>
          <FilaMetricas metricas={metricas} arriba grande />
          <Texto nivel="pie" tono="secundario">
            Datos al <Texto nivel="pie" mono tono="secundario">30/11/2026</Texto> a las <Texto nivel="pie" mono tono="secundario">09:41</Texto>
          </Texto>
        </View>
      ) : null}
      <View style={{ gap: espacio[1] }}>
        <Texto nivel="pie" tono="secundario">
          Texto del video
        </Texto>
        <Texto>{video.texto}</Texto>
      </View>
      {botones}

      <AvisoBreve texto={toast.aviso?.texto ?? ""} visible={Boolean(toast.aviso)} onCerrar={toast.cerrar} />

      <Hoja visible={opciones} onCerrar={() => setOpciones(false)} accion={<Boton texto="Cancelar" variante="secundario" onPress={() => setOpciones(false)} bloque />}>
        <FilaAccion icono="compartir" texto="Compartir" onPress={() => (setOpciones(false), compartir())} />
        <FilaAccion
          icono="copiar"
          texto="Copiar código del video"
          onPress={() => {
            setOpciones(false);
            void Clipboard.setStringAsync(video.id);
            toast.mostrar(`Copiamos el código ${video.id}.`);
          }}
        />
        {video.estado !== "Retirado" ? <FilaAccion icono="eliminar" texto="Retirar video" onPress={() => (setOpciones(false), setRetirar(true))} /> : null}
      </Hoja>

      <Hoja
        visible={retirar}
        onCerrar={() => setRetirar(false)}
        titulo="¿Retirar este video?"
        accion={
          <>
            <Boton texto="Retirar video" onPress={() => void confirmarRetiro()} bloque />
            <Boton texto="Cancelar" variante="secundario" onPress={() => setRetirar(false)} bloque />
          </>
        }
      >
        <Texto>Deja de verse en Descubrir y en tu perfil. Sus cifras se guardan. No se puede volver a publicar: tendrías que subirlo otra vez.</Texto>
      </Hoja>
    </Pantalla>
  );
}
