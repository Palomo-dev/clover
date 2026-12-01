/** C29 · Reportar un video, un perfil, un mensaje, un grupo, una pregunta o una conversación. Hoja alta. */
import { fecha, hora, type ObjetoReporte } from "@clover/datos-compradores";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { Aviso, Boton, BotonIcono, Campo, Casilla, Dialogo, Esqueleto, Icono, Pantalla, Texto, useAtrasAndroid, useTema } from "@/locales";
import { color, esquina, espacio, margen } from "@/tema";
import { TextoConOcultos } from "./comun/chat";
import { frase } from "./comun/datos";
import { alternar } from "./comun/estadoLocal";
import { AvatarF3, BotonOpcion, CajaGris, MarcadorPremio, Nota } from "./comun/piezas";

const MOTIVOS = [
  "Pide pagar o hablar por fuera de Clover",
  "Parece una estafa o una rifa falsa",
  "Información engañosa del premio o del sorteo",
  "Insultos, acoso o amenazas",
  "Contenido sexual o violento",
  "Se dirige a menores de edad",
  "Se hace pasar por otra persona o empresa",
  "Publicidad o mensajes repetidos",
];
const EXTRA: Partial<Record<ObjetoReporte, string>> = {
  video: "El video no coincide con la rifa",
  grupo: "Organiza compras por fuera de Clover",
};
const PELIGRO = ["Insultos, acoso o amenazas", "Se dirige a menores de edad"];
const TIPOS: ObjetoReporte[] = ["video", "perfil", "mensaje", "grupo", "pregunta", "conversacion"];

/** Qué se reporta, para la caja de contexto. */
interface Contexto {
  linea: string;
  cita?: string;
  avatar?: { iniciales: string; empresa?: boolean };
  miniatura?: boolean;
  /** A quién se puede bloquear o de qué grupo salir. */
  contraparte?: { id: string; nombre: string };
}

type Evidencia = { estado: "vacia" } | { estado: "cargando" } | { estado: "lista"; uri: string } | { estado: "error" };

export default function C29Reportar() {
  const params = useLocalSearchParams<{ tipo?: string; id?: string; conv?: string; rifa?: string }>();
  const tipo: ObjetoReporte = TIPOS.includes(params.tipo as ObjetoReporte) ? (params.tipo as ObjetoReporte) : "mensaje";
  const objetoId = params.id ?? "m-mv-5";
  const repo = useRepositorio();
  const tema = useTema();
  const zonas = useSafeAreaInsets();

  const contexto = useCarga<Contexto>(async (r) => {
    if (tipo === "mensaje") {
      const convId = params.conv ?? "c-motos-del-valle";
      const [conv, mensajes] = await Promise.all([r.conversacion(convId), r.mensajes(convId)]);
      const m = mensajes.find((x) => x.id === objetoId);
      const autor = m?.nombreAutor ?? conv.nombre;
      return {
        linea: m ? `Mensaje de ${autor} · ${fecha(m.fecha)} · ${hora(m.fecha)}` : `Mensaje de ${autor}`,
        cita: m?.texto,
        contraparte: conv.tipo === "grupo" ? undefined : conv.contraparteId ? { id: conv.contraparteId, nombre: conv.nombre } : undefined,
      };
    }
    if (tipo === "perfil") {
      const rifador = await r.rifador(objetoId).catch(() => null);
      if (rifador) return { linea: `Perfil de ${rifador.nombre}`, avatar: { iniciales: rifador.iniciales, empresa: true }, contraparte: { id: rifador.id, nombre: rifador.nombre } };
      const p = await r.perfilComprador(objetoId);
      return { linea: `Perfil de ${p.alias}`, avatar: { iniciales: p.iniciales }, contraparte: { id: p.id, nombre: p.alias } };
    }
    if (tipo === "grupo") {
      const [g, conv] = await Promise.all([r.grupo(objetoId), r.conversacion(objetoId).catch(() => null)]);
      const n = conv?.miembros ?? g.miembros.length;
      return { linea: `Grupo ${g.nombre} · ${n} miembros`, contraparte: { id: g.id, nombre: g.nombre } };
    }
    if (tipo === "video") {
      const elementos = await r.descubrir();
      const e = elementos.find((x) => x.video.id === objetoId);
      return e
        ? { linea: `Video “${e.video.titulo}” · ${e.rifador.nombre}`, miniatura: true, contraparte: { id: e.rifador.id, nombre: e.rifador.nombre } }
        : { linea: "Video", miniatura: true };
    }
    if (tipo === "pregunta") {
      const preguntas = await r.preguntas(params.rifa ?? "moto-yamaha-mt03");
      const p = preguntas.find((x) => x.id === objetoId);
      return { linea: p ? `Pregunta de ${p.alias} · ${fecha(p.fecha)}` : "Pregunta", cita: p?.texto };
    }
    const conv = await r.conversacion(objetoId);
    return {
      linea: conv.tipo === "canal" ? `Canal ${conv.nombre}` : `Conversación con ${conv.nombre}`,
      contraparte: conv.tipo !== "canal" && conv.contraparteId ? { id: conv.contraparteId, nombre: conv.nombre } : undefined,
    };
  }, [tipo, objetoId, params.conv, params.rifa]);

  const [motivo, setMotivo] = useState<string | null>(null);
  const [detalle, setDetalle] = useState("");
  const [evidencias, setEvidencias] = useState<Evidencia[]>([{ estado: "vacia" }, { estado: "vacia" }, { estado: "vacia" }]);
  const [tambien, setTambien] = useState(false);
  const [sinMotivo, setSinMotivo] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState(false);
  const [enviado, setEnviado] = useState<{ codigo: string; bloqueo: string | null } | null>(null);
  const [descartar, setDescartar] = useState(false);

  const conDatos = motivo !== null || detalle.length > 0 || evidencias.some((e) => e.estado === "lista");
  const cerrar = () => (router.canGoBack() ? router.back() : router.replace("/mensajes"));
  const intentarCerrar = () => {
    if (enviando) return;
    if (conDatos && !enviado) setDescartar(true);
    else cerrar();
  };
  useAtrasAndroid(() => {
    if (enviando) return true;
    if (conDatos && !enviado) {
      setDescartar(true);
      return true;
    }
    return false;
  });

  const motivos = [...MOTIVOS, ...(EXTRA[tipo] ? [EXTRA[tipo] as string] : []), "Otro motivo"];
  const contraparte = contexto.datos?.contraparte;
  const etiquetaCasilla = contraparte ? (tipo === "grupo" ? "Salir también del grupo" : `Bloquear también a ${contraparte.nombre}`) : null;

  const elegirEvidencia = async (i: number) => {
    setEvidencias((l) => l.map((e, j) => (j === i ? { estado: "cargando" } : e)));
    try {
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
      const a = r.canceled ? undefined : r.assets[0];
      if (!a) return setEvidencias((l) => l.map((e, j) => (j === i ? { estado: "vacia" } : e)));
      const tipoOk = !a.mimeType || /image\/(jpe?g|png)/.test(a.mimeType);
      const pesoOk = !a.fileSize || a.fileSize <= 10 * 1024 * 1024;
      setEvidencias((l) => l.map((e, j) => (j === i ? (tipoOk && pesoOk ? { estado: "lista", uri: a.uri } : { estado: "error" }) : e)));
    } catch {
      setEvidencias((l) => l.map((e, j) => (j === i ? { estado: "error" } : e)));
    }
  };

  const enviar = async () => {
    if (!motivo) return setSinMotivo(true);
    setEnviando(true);
    setError(false);
    try {
      const { id } = await repo.reportar({
        objeto: tipo,
        objetoId,
        motivo,
        detalle: detalle.trim() || undefined,
        evidencia: evidencias.flatMap((e) => (e.estado === "lista" ? [e.uri] : [])),
      });
      let bloqueo: string | null = null;
      if (tambien && contraparte) {
        if (tipo === "grupo") {
          alternar("gruposSalidos", contraparte.id, true);
          bloqueo = frase(`También saliste de ${contraparte.nombre}`);
        } else {
          await repo.bloquear(contraparte.id).catch(() => undefined);
          bloqueo = frase(`También bloqueaste a ${contraparte.nombre}`);
        }
      }
      setEnviado({ codigo: id, bloqueo });
    } catch {
      setError(true);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Pantalla sinZonaInferior>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <View style={{ alignItems: "center", paddingTop: espacio[2] }}>
          <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: color.neutro[300] }} />
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: espacio[1], minHeight: 56 }}>
          <BotonIcono icono="cerrar" etiqueta="Cerrar" onPress={intentarCerrar} deshabilitado={enviando} />
          <Texto nivel="cuerpoFuerte" accessibilityRole="header">
            Reportar
          </Texto>
        </View>

        {enviado ? (
          <View style={{ flex: 1, padding: margen, gap: espacio[4], justifyContent: "center" }} accessibilityLiveRegion="polite">
            <View style={{ width: 48, height: 48, backgroundColor: color.verdeTrebol, alignItems: "center", justifyContent: "center", ...esquina.s }}>
              <Icono nombre="verificado" tamano={24} color={color.sobreVerde} />
            </View>
            <Texto nivel="h2">Recibimos tu reporte</Texto>
            <Texto tono="2">Una persona del equipo de Clover lo revisa. Te contamos el resultado por notificación.</Texto>
            <Texto nivel="dato">{`Código del reporte: ${enviado.codigo}`}</Texto>
            {enviado.bloqueo ? <Texto>{enviado.bloqueo}</Texto> : null}
            <View style={{ flex: 1 }} />
            <Boton bloque onPress={cerrar}>
              Listo
            </Boton>
          </View>
        ) : (
          <>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: margen, paddingBottom: espacio[6], gap: espacio[5] }}>
              <CajaGris>
                {contexto.estado === "cargando" ? (
                  <Esqueleto alto={40} />
                ) : contexto.datos ? (
                  <View style={{ flexDirection: "row", gap: espacio[3], alignItems: "center" }}>
                    {contexto.datos.avatar ? <AvatarF3 iniciales={contexto.datos.avatar.iniciales} tamano={40} empresa={contexto.datos.avatar.empresa} /> : null}
                    {contexto.datos.miniatura ? <MarcadorPremio tamano={48} icono="video" /> : null}
                    {tipo === "grupo" ? <AvatarF3 icono="usuarios" tamano={40} /> : null}
                    <View style={{ flex: 1, gap: espacio[1] }}>
                      <Texto nivel="pieFuerte">{contexto.datos.linea}</Texto>
                      {contexto.datos.cita ? <TextoConOcultos texto={`«${contexto.datos.cita}»`} /> : null}
                    </View>
                  </View>
                ) : (
                  <Texto nivel="pieFuerte">Contenido reportado</Texto>
                )}
              </CajaGris>

              <View style={{ gap: espacio[1] }} accessibilityRole="radiogroup" accessibilityLabel="¿Qué pasa?">
                <Texto nivel="h3" accessibilityRole="header">
                  ¿Qué pasa?
                </Texto>
                {motivos.map((m) => (
                  <BotonOpcion
                    key={m}
                    texto={m}
                    elegido={motivo === m}
                    onPress={() => {
                      setMotivo(m);
                      setSinMotivo(false);
                    }}
                  />
                ))}
                {motivo && PELIGRO.includes(motivo) ? <Aviso style={{ marginTop: espacio[2] }}>Si alguien está en peligro, llama a la línea de emergencias 123.</Aviso> : null}
                {sinMotivo ? (
                  <View style={{ flexDirection: "row", gap: 6 }} accessibilityLiveRegion="polite">
                    <Icono nombre="error-circulo" tamano={16} color={tema.error} />
                    <Texto nivel="pieFuerte" tono="error">
                      Elige un motivo para continuar.
                    </Texto>
                  </View>
                ) : null}
              </View>

              <Campo
                etiqueta="Cuéntanos más (opcional)"
                placeholder="¿Qué pasó? Fechas, montos o lo que nos ayude a revisar."
                multilinea
                maxLength={500}
                value={detalle}
                onChangeText={setDetalle}
                sufijo={
                  <Texto nivel="datoPie" tono="2" style={{ alignSelf: "flex-end", paddingBottom: espacio[2] }}>
                    {`${detalle.length}/500`}
                  </Texto>
                }
              />

              <View style={{ gap: espacio[2] }}>
                <Texto nivel="pieFuerte">Evidencia (opcional)</Texto>
                <View style={{ flexDirection: "row", gap: espacio[3] }}>
                  {evidencias.map((e, i) => (
                    <Pressable
                      key={i}
                      onPress={() => void elegirEvidencia(i)}
                      disabled={e.estado === "cargando"}
                      accessibilityRole="button"
                      accessibilityLabel={e.estado === "lista" ? `Captura ${i + 1} agregada. Cambiar` : `Agregar captura ${i + 1}`}
                      style={{ width: 80, height: 80, backgroundColor: color.neutro[100], alignItems: "center", justifyContent: "center", overflow: "hidden", borderWidth: e.estado === "error" ? 1 : 0, borderColor: tema.error, ...esquina.s }}
                    >
                      {e.estado === "cargando" ? (
                        <ActivityIndicator color={color.tinta} />
                      ) : e.estado === "lista" ? (
                        <Image source={{ uri: e.uri }} style={{ width: 80, height: 80 }} />
                      ) : (
                        <Icono nombre="mas" tamano={24} />
                      )}
                    </Pressable>
                  ))}
                </View>
                {evidencias.some((e) => e.estado === "error") ? (
                  <Texto nivel="pieFuerte" tono="error" accessibilityLiveRegion="polite">
                    No pudimos subir la imagen. Usa JPG o PNG de hasta 10 MB.
                  </Texto>
                ) : (
                  <Texto nivel="pie" tono="2">
                    Hasta 3 capturas de pantalla.
                  </Texto>
                )}
                {tipo === "mensaje" ? (
                  <Texto nivel="pie" tono="2">
                    Incluimos este mensaje y los 10 anteriores de la conversación.
                  </Texto>
                ) : null}
              </View>

              {etiquetaCasilla ? (
                <Casilla marcada={tambien} onCambio={setTambien}>
                  {etiquetaCasilla}
                </Casilla>
              ) : null}
              <Nota>No le decimos a nadie que fuiste tú.</Nota>
              {error ? <Aviso tono="alerta">No pudimos enviar el reporte. Lo que escribiste sigue aquí; intenta de nuevo.</Aviso> : null}
            </ScrollView>
            <View style={{ borderTopWidth: 1, borderTopColor: tema.linea, paddingHorizontal: margen, paddingTop: espacio[3], paddingBottom: Math.max(zonas.bottom, espacio[3]) + espacio[4] }}>
              <Boton bloque deshabilitado={!motivo} cargando={enviando} onPress={() => void enviar()}>
                {enviando ? "Enviando…" : "Enviar el reporte"}
              </Boton>
            </View>
          </>
        )}
      </KeyboardAvoidingView>
      <Dialogo
        visible={descartar}
        titulo="¿Descartar el reporte?"
        texto="Perderás lo que escribiste."
        confirmar={{
          texto: "Descartar",
          onPress: () => {
            setDescartar(false);
            cerrar();
          },
        }}
        cancelar={{ texto: "Seguir reportando", onPress: () => setDescartar(false) }}
      />
    </Pantalla>
  );
}
