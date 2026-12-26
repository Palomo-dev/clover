/** C29 · Reportar un video, un perfil, un mensaje, un grupo, una pregunta o una conversación. Hoja alta. */
import { fecha, hora, type ObjetoReporte } from "@clover/datos-compradores";
import { GrupoOpciones } from "@clover/ui-movil";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, View } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { Aviso, Boton, Cabecera, CajaIcono, Campo, Casilla, Desplazable, Dialogo, Dock, Esqueleto, Icono, Pantalla, Tarjeta, Texto, TituloGrande, useAtrasAndroid, useTema } from "@/locales";
import { esquina, espacio } from "@/tema";
import { frase } from "./comun/datos";
import { marcarSalida } from "./comun/estadoLocal";
import { archivoDeFoto } from "./comun/hilo";
import { AvatarChatGrupo, AvatarF3, BotonOpcion, Nota } from "./comun/piezas";

const ACOSO = "Acoso o insultos";
const MENOR = "Creo que es menor de edad";
const MOTIVOS = [
  "Pide pagar por fuera de Clover",
  "Pide datos personales o claves",
  "Se hace pasar por otra persona",
  "La rifa o el premio no son reales",
  ACOSO,
  "Contenido sexual o violento",
  "Es publicidad",
  MENOR,
];
const EXTRA: Partial<Record<ObjetoReporte, string>> = {
  video: "El video no coincide con la rifa",
  grupo: "Organiza compras por fuera de Clover",
};
const PELIGRO = [ACOSO, MENOR];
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
        evidencia: evidencias.flatMap((e) => (e.estado === "lista" ? [archivoDeFoto(e.uri)] : [])),
      });
      let bloqueo: string | null = null;
      if (tambien && contraparte) {
        if (tipo === "grupo") {
          const salio = await repo.salirDeGrupo(contraparte.id).then(
            () => true,
            () => false,
          );
          if (salio) marcarSalida(contraparte.id);
          bloqueo = salio ? frase(`También saliste de ${contraparte.nombre}`) : `No pudimos sacarte de ${contraparte.nombre}. Sal desde el menú del grupo.`;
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
        <Cabecera titulo="Reportar" iconoAtras="cerrar" etiquetaAtras="Cerrar" onAtras={intentarCerrar} />
        {enviado ? (
          <>
            <Desplazable contentContainerStyle={{ flexGrow: 1, justifyContent: "center" }}>
              <View style={{ gap: espacio[4], alignItems: "center" }} accessibilityLiveRegion="polite">
                <CajaIcono icono="check-circulo" grande tono="verde" />
                <Texto nivel="h1" alineacion="center">
                  Gracias por avisar
                </Texto>
                <Texto tono="2" alineacion="center">{`Lo revisa una persona del equipo de Clover. Tu reporte es el ${enviado.codigo}.`}</Texto>
                {enviado.bloqueo ? <Texto alineacion="center">{enviado.bloqueo}</Texto> : null}
              </View>
            </Desplazable>
            <Dock>
              <Boton bloque onPress={cerrar}>
                Listo
              </Boton>
            </Dock>
          </>
        ) : (
          <>
            <Desplazable>
              <TituloGrande detalle="No le decimos a nadie que fuiste tú.">¿Qué está mal?</TituloGrande>
              <Tarjeta gris>
                {contexto.estado === "cargando" ? (
                  <Esqueleto alto={40} />
                ) : contexto.datos ? (
                  <View style={{ flexDirection: "row", gap: espacio[3], alignItems: "center" }}>
                    {contexto.datos.avatar ? <AvatarF3 iniciales={contexto.datos.avatar.iniciales} tamano={40} empresa={contexto.datos.avatar.empresa} /> : null}
                    {contexto.datos.miniatura ? <CajaIcono icono="video" /> : null}
                    {tipo === "grupo" ? <AvatarChatGrupo tamano={40} /> : null}
                    <View style={{ flex: 1, gap: 2 }}>
                      {contexto.datos.cita ? <Texto>{`«${contexto.datos.cita.replace(/[[\]]/g, "")}»`}</Texto> : null}
                      <Texto nivel={contexto.datos.cita ? "pie" : "cuerpoFuerte"} tono={contexto.datos.cita ? "2" : "1"}>
                        {contexto.datos.linea}
                      </Texto>
                    </View>
                  </View>
                ) : (
                  <Texto nivel="cuerpoFuerte">Contenido reportado</Texto>
                )}
              </Tarjeta>

              <View style={{ gap: espacio[3] }}>
                <GrupoOpciones etiqueta="Elige un motivo">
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
                </GrupoOpciones>
                {motivo && PELIGRO.includes(motivo) ? <Aviso>Si alguien corre peligro, llama a la línea 123.</Aviso> : null}
                {sinMotivo ? (
                  <View style={{ flexDirection: "row", gap: 6 }} accessibilityLiveRegion="polite">
                    <Icono nombre="error-circulo" tamano={16} color={tema.alertaTexto} />
                    <Texto nivel="pieFuerte" tono="error">
                      Elige un motivo para continuar.
                    </Texto>
                  </View>
                ) : null}
              </View>

              <Campo
                etiqueta="Cuéntanos más (opcional)"
                placeholder="Qué pasó, cuándo, cuánto"
                multilinea
                maxLength={500}
                value={detalle}
                onChangeText={setDetalle}
                ayuda={detalle.length > 0 ? `${detalle.length} de 500` : "Máximo 500 caracteres"}
              />

              <View style={{ gap: espacio[2] }}>
                <Texto nivel="pieFuerte">Agrega hasta 3 capturas</Texto>
                <View style={{ flexDirection: "row", gap: espacio[3] }}>
                  {evidencias.map((e, i) => (
                    <Pressable
                      key={i}
                      onPress={() => void elegirEvidencia(i)}
                      disabled={e.estado === "cargando"}
                      accessibilityRole="button"
                      accessibilityLabel={e.estado === "lista" ? `Captura ${i + 1} agregada. Cambiar` : `Agregar captura ${i + 1}`}
                      style={[
                        { width: 80, height: 80, backgroundColor: tema.superficieElevada, alignItems: "center", justifyContent: "center", overflow: "hidden", borderWidth: 1, borderColor: e.estado === "error" ? tema.alertaTexto : tema.borde },
                        esquina.celda,
                      ]}
                    >
                      {e.estado === "cargando" ? (
                        <ActivityIndicator color={tema.texto} />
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
                  <Nota>{`JPG o PNG.${tipo === "mensaje" ? " Incluimos este mensaje y los 10 anteriores." : ""}`}</Nota>
                )}
              </View>

              {etiquetaCasilla ? (
                <Casilla marcada={tambien} onCambio={setTambien}>
                  {etiquetaCasilla}
                </Casilla>
              ) : null}
              {error ? <Aviso tono="alerta">No pudimos enviar el reporte. Lo que escribiste sigue aquí; intenta de nuevo.</Aviso> : null}
            </Desplazable>
            <Dock>
              <Boton bloque deshabilitado={!motivo} cargando={enviando} onPress={() => void enviar()}>
                {enviando ? "Enviando…" : "Enviar reporte"}
              </Boton>
            </Dock>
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
