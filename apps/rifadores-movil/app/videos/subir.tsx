/**
 * R20 · Nuevo video. Primero las reglas y de dónde sale el video (cámara o galería); con el video ya elegido, la rifa,
 * el texto, la portada, la subida simulada y la revisión previa del asistente; al final, el envío con `repo.subirVideo`.
 * `?variante=` permiso · permiso-galeria · dialogo · negado · negado-galeria · camara · toma · toma-corta · subiendo ·
 * fallida · revision-curso · observaciones · confirmar-texto · sin-observaciones · detalles · portada · rifa ·
 * enviar-con-observaciones · enviado · sin-rifas · reglas · salir · error-horizontal|largo|corto|pesado|formato.
 * `?texto=` precarga el texto (desde el asistente o «Subir versión corregida»).
 */
import { CajaIcono, Bloque, SelloGarantias } from "@clover/ui-movil";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Linking, Platform, Pressable, StyleSheet, View } from "react-native";
import { ErrorRepositorio, formatearFecha, formatearPesos, type Rifa, type RevisionPreviaVideo, type Video, type VideoPorRevisar } from "@clover/datos-rifadores";
import { mensajeServidor } from "@/datos/errores";
import { ahoraBogota } from "@/datos/reloj";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { contenidoParaSubir } from "@/datos/subir";
import { cuadroDeVideo, SE_SACAN_CUADROS } from "@/datos/video";
import {
  Boton,
  Enlace,
  Fila,
  Grupo,
  Hoja,
  Icono,
  Lista,
  MiniaturaPremio,
  Pantalla,
  Progreso,
  Seccion,
  Tarjeta,
  Texto,
  TituloGrande,
  useTema,
  Vacio,
  type NombreIcono,
} from "@/locales";
import { usePermiso } from "@/permisos";
import { esquina, espacio } from "@/tema";
import { ARCHIVOS_CON_ERROR, avanceSubida, errorDeVideo, mmss, resumenArchivo, type ArchivoVideo, type ErrorVideo } from "@/flujos/f7/archivo";
import { VistaCamara, VistaVideo } from "@/flujos/f7/camara";
import { AvisoBreve, BotonAyuda, CampoTexto, Dialogo, Esqueleto, FilaMarca, HojaAntesDespues, NotaDock, useAvisoBreve } from "@/flujos/f7/comun";
import { ARCHIVO_EJEMPLO, CODIGO_VIDEO_ENVIADO, MAX_TEXTO_VIDEO, REVISION_PREVIA, TEXTO_VIDEO_AGREGADO, TEXTO_VIDEO_ANTES, type FilaChequeo } from "@/flujos/f7/guion";
import { errorContacto } from "@/flujos/f7/ocultos";
import { BloqueRevision, HojaReglas, LineaMarcada, ListaChequeo, Miniatura, ReglasContenido, selloDe } from "@/flujos/f7/video";

type Etapa = "eligiendo" | "subiendo" | "fallida" | "revisando" | "revisado" | "enviado";
type Modo = "grabar" | "galeria";

interface Cargado extends ArchivoVideo {
  uri: string | null;
}

const EJEMPLO: Cargado = { uri: null, nombre: ARCHIVO_EJEMPLO.nombre, ancho: 1080, alto: 1920, duracionMs: 30000, bytes: 48 * 1024 * 1024 };

const REVISADAS = ["observaciones", "confirmar-texto", "sin-observaciones", "detalles", "enviar-con-observaciones", "portada", "rifa"];
const CON_VIDEO = ["subiendo", "fallida", "revision-curso", "salir", ...REVISADAS];
const CON_TEXTO_COMPLETO = ["sin-observaciones", "detalles", "portada", "rifa"];
const CUADROS = 7;

function etapaInicial(v: string): Etapa {
  if (v === "subiendo" || v === "salir") return "subiendo";
  if (v === "fallida") return "fallida";
  if (v === "revision-curso") return "revisando";
  if (REVISADAS.includes(v)) return "revisado";
  if (v === "enviado") return "enviado";
  return "eligiendo";
}

function filasIniciales(v: string): FilaChequeo[] {
  if (["sin-observaciones", "portada", "rifa"].includes(v)) return REVISION_PREVIA.map((f) => ({ ...f, cumple: true }));
  if (v === "detalles") return REVISION_PREVIA.map((f) => (f.id === "fecha" ? { ...f, cumple: true } : f));
  return REVISION_PREVIA;
}

const textoInicial = (v: string) => (CON_TEXTO_COMPLETO.includes(v) ? TEXTO_VIDEO_ANTES + TEXTO_VIDEO_AGREGADO : CON_VIDEO.includes(v) ? TEXTO_VIDEO_ANTES : "");

export default function SubirVideo() {
  const { variante = "", texto: textoParam, rifa: rifaParam } = useLocalSearchParams<{ variante?: string; texto?: string; rifa?: string }>();
  const repo = useRepositorio();
  const tema = useTema();
  const rifas = useCarga((r) => r.listarRifas());
  const enVenta = useMemo<Rifa[]>(
    () => (variante === "sin-rifas" ? [] : rifas.estado === "listo" ? rifas.datos.filter((r) => r.estado === "En venta") : []),
    [rifas, variante],
  );

  const [etapaElegida, setEtapa] = useState<Etapa>(etapaInicial(variante));
  const [archivo, setArchivo] = useState<Cargado | null>(CON_VIDEO.includes(variante) ? EJEMPLO : null);
  const [error, setError] = useState<ErrorVideo | null>(ARCHIVOS_CON_ERROR[variante] ? errorDeVideo(ARCHIVOS_CON_ERROR[variante]) : null);
  const [progreso, setProgreso] = useState(["subiendo", "fallida", "salir"].includes(variante) ? 42 : 0);
  const [rifaId, setRifaId] = useState<string | null>(null);
  const [hojaRifa, setHojaRifa] = useState(variante === "rifa");
  const [texto, setTexto] = useState(textoParam ?? textoInicial(variante));
  const [filas, setFilas] = useState<FilaChequeo[]>(() => filasIniciales(variante));
  const [portada, setPortada] = useState(0);
  const [imagenPortada, setImagenPortada] = useState<string | null>(null);
  const [hojaPortada, setHojaPortada] = useState(variante === "portada");
  const [previa, setPrevia] = useState<Modo | null>(variante === "permiso" || variante === "dialogo" ? "grabar" : variante === "permiso-galeria" ? "galeria" : null);
  const [negado, setNegado] = useState<Modo | null>(variante === "negado" ? "grabar" : variante === "negado-galeria" ? "galeria" : null);
  const [camaraAbierta, setCamaraAbierta] = useState(["camara", "toma", "toma-corta"].includes(variante));
  const [reglas, setReglas] = useState(variante === "reglas");
  const [hojaCambio, setHojaCambio] = useState(variante === "confirmar-texto");
  const [confirmarEnvio, setConfirmarEnvio] = useState(variante === "enviar-con-observaciones");
  const [salir, setSalir] = useState(variante === "salir");
  const [saltarA, setSaltarA] = useState<number | undefined>();
  const [enviando, setEnviando] = useState(false);
  /** En un combo: qué premios salen. `null` mientras no lo diga. */
  const [salen, setSalen] = useState<string[] | null>(null);
  const [otraCosa, setOtraCosa] = useState(false);
  const toast = useAvisoBreve();
  /** Con la API el video sube al enviarlo; mientras tanto, la revisión previa la hace el servidor con el texto y las medidas. */
  const api = repo.origen === "api";
  const etapa: Etapa = api && etapaElegida === "subiendo" ? "revisado" : etapaElegida;
  const [enviado, setEnviado] = useState<Video | null>(null);
  const [horaEnvio, setHoraEnvio] = useState("");
  /** En el celular no se puede sacar un cuadro del video: la portada es una imagen. */
  const conCuadros = !api || SE_SACAN_CUADROS;
  const camara = usePermiso("camara");
  const microfono = usePermiso("microfono");
  const fotos = usePermiso("fotos");

  // Preseleccionada: la que llega por `?rifa=`, o la primera en venta.
  const rifa = enVenta.find((r) => r.id === (rifaId ?? rifaParam)) ?? enVenta[0];
  const delCombo = api ? (rifa?.combo?.premios ?? []) : [];
  const dijoQueSale = delCombo.length === 0 || otraCosa || Boolean(salen?.length);
  const premio = { imagen: undefined, categoria: rifa?.premio.categoria ?? "motos" };

  // Subida simulada: 0 → 100 % y luego la revisión previa del asistente.
  useEffect(() => {
    if (etapa !== "subiendo" || variante === "subiendo" || variante === "salir") return;
    const t = setTimeout(() => (progreso >= 100 ? setEtapa("revisando") : setProgreso(Math.min(100, progreso + 9))), 220);
    return () => clearTimeout(t);
  }, [etapa, progreso, variante]);
  useEffect(() => {
    if (etapa !== "revisando" || variante === "revision-curso") return;
    const t = setTimeout(() => setEtapa("revisado"), 1600);
    return () => clearTimeout(t);
  }, [etapa, variante]);
  // Con `?variante=dialogo` el diálogo del sistema sale al entrar.
  useEffect(() => {
    if (variante === "dialogo") void camara.pedir();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variante]);

  const errorTexto = errorContacto(texto, {
    telefono: "Quita el teléfono. Los compradores te escriben por Clover.",
    "enlace-pago": "Quita el enlace. Los videos no pueden llevar enlaces.",
  });
  const segundos = Math.round((archivo?.duracionMs ?? 30000) / 1000);
  const { revision, revisando, falla } = useRevisionPrevia(
    api && etapa === "revisado" && archivo?.ancho && archivo.alto && rifa && texto.trim() && !errorTexto && texto.length <= MAX_TEXTO_VIDEO
      ? { rifaId: rifa.id, titulo: tituloDe(texto, rifa.titulo), texto: texto.trim(), duracionSegundos: segundos, ancho: archivo.ancho, alto: archivo.alto }
      : null,
  );
  const pendientes = api ? (revision?.observaciones.length ?? 0) : filas.filter((f) => !f.cumple).length;
  const hayAlgo = Boolean(archivo) || Boolean(texto.trim());
  const sinRifas = (variante === "sin-rifas" || rifas.estado === "listo") && enVenta.length === 0;
  const puedeEnviar = etapa === "revisado" && Boolean(rifa) && Boolean(texto.trim()) && !errorTexto && texto.length <= MAX_TEXTO_VIDEO && dijoQueSale;

  const cargar = (a: Cargado) => {
    const e = errorDeVideo(a);
    setError(e);
    setNegado(null);
    if (e) return setArchivo(null);
    setArchivo(a);
    setProgreso(0);
    setPortada(0);
    setImagenPortada(null);
    setSaltarA(undefined);
    setFilas(REVISION_PREVIA);
    setEtapa("subiendo");
  };

  const elegir = async (modo: Modo) => {
    setError(null);
    const listo = modo === "grabar" ? camara.estado === "concedido" && microfono.estado === "concedido" : fotos.estado === "concedido";
    if (!listo) {
      const negados = modo === "grabar" ? camara.estado === "negado" || microfono.estado === "negado" : fotos.estado === "negado";
      return negados ? setNegado(modo) : setPrevia(modo);
    }
    await abrir(modo);
  };

  const abrir = async (modo: Modo) => {
    if (modo === "grabar") return setCamaraAbierta(true);
    try {
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["videos"], quality: 1 });
      const a = r.canceled ? null : r.assets[0];
      if (!a) return;
      // En el navegador la duración llega en segundos; en el celular, en milisegundos.
      if (api && Platform.OS === "web" && !a.width) return setError({ titulo: "No pudimos leer ese video", texto: "Usa un archivo MP4 o MOV." });
      cargar({ uri: a.uri, nombre: a.fileName ?? "video.mp4", ancho: a.width, alto: a.height, duracionMs: Platform.OS === "web" && a.duration ? a.duration * 1000 : a.duration, bytes: a.fileSize, tipo: a.mimeType });
    } catch {
      if (api) return toast.mostrar("No pudimos abrir tus videos.");
      cargar(EJEMPLO);
    }
  };

  const subirPortada = async () => {
    try {
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.9, allowsEditing: true, aspect: [9, 16] });
      const uri = r.canceled ? null : r.assets[0]?.uri;
      if (uri) setImagenPortada(uri);
    } catch {
      toast.mostrar("No pudimos abrir tus fotos.");
    }
  };

  const continuarPrevia = async () => {
    const modo = previa;
    if (!modo) return;
    if (modo === "grabar") {
      const c = camara.estado === "concedido" ? "concedido" : await camara.pedir();
      const m = c === "concedido" ? (microfono.estado === "concedido" ? "concedido" : await microfono.pedir()) : "negado";
      setPrevia(null);
      if (c !== "concedido" || m !== "concedido") return setNegado("grabar");
    } else {
      const f = await fotos.pedir();
      setPrevia(null);
      if (f !== "concedido") return setNegado("galeria");
    }
    setNegado(null);
    await abrir(modo);
  };

  const accionChequeo = (accion: NonNullable<FilaChequeo["accion"]>) => {
    if (accion === "agregar-texto") return setHojaCambio(true);
    setSaltarA(21);
    if (!archivo?.uri) toast.mostrar("Reproduciendo desde el segundo 21.");
  };

  const agregado = rifa ? ` Boleto: ${formatearPesos(rifa.precio)}. Sorteo: ${formatearFecha(rifa.fechaSorteo)}.` : TEXTO_VIDEO_AGREGADO;
  const textoAntes = texto || TEXTO_VIDEO_ANTES;
  const textoDespues = `${textoAntes.trim()}${agregado}`;
  const aplicarCambio = () => {
    const anterior = texto;
    const filasAntes = filas;
    setTexto(textoDespues);
    setFilas((fs) => fs.map((f) => (f.id === "fecha" ? { ...f, cumple: true } : f)));
    setHojaCambio(false);
    toast.mostrar("Texto actualizado.", () => {
      setTexto(anterior);
      setFilas(filasAntes);
      toast.cerrar();
    });
  };

  const segundoDe = (i: number) => Math.floor(((i + 0.75) * segundos) / (CUADROS + 0.5));

  const enviar = async () => {
    if (!rifa) return;
    setConfirmarEnvio(false);
    setEnviando(true);
    try {
      // El servidor guarda la portada como imagen: del cuadro elegido se manda la foto.
      const portadaImagen = !api || !archivo?.uri ? null : imagenPortada ? await contenidoParaSubir({ uri: imagenPortada, nombre: "portada.jpg", tipo: "image/jpeg" }) : await cuadroDeVideo(archivo.uri, segundoDe(portada));
      const nuevo = await repo.subirVideo({
        rifaId: rifa.id,
        titulo: tituloDe(texto, rifa.titulo),
        texto,
        archivo: archivo?.nombre ?? ARCHIVO_EJEMPLO.nombre,
        portadaSegundo: segundoDe(portada),
        ...(archivo?.uri ? { archivoVideo: await contenidoParaSubir({ ...archivo, uri: archivo.uri }), duracionSegundos: segundos, ancho: archivo.ancho, alto: archivo.alto } : {}),
        ...(portadaImagen ? { portadaImagen } : {}),
        ...(delCombo.length ? { premios: salen ?? [] } : {}),
      });
      setEnviado(nuevo);
      setHoraEnvio(ahoraBogota().slice(11, 16));
      setEtapa("enviado");
    } catch (e) {
      toast.mostrar(e instanceof ErrorRepositorio && e.codigo !== "red" ? e.message : "No pudimos enviarlo. Intenta de nuevo.");
    } finally {
      setEnviando(false);
    }
  };

  /** Quita el video y deja lo escrito, para elegir otro. */
  const quitarVideo = () => {
    setEtapa("eligiendo");
    setArchivo(null);
    setFilas(REVISION_PREVIA);
    setProgreso(0);
    setError(null);
    setImagenPortada(null);
  };
  const empezarDeNuevo = () => {
    quitarVideo();
    setTexto("");
  };

  const irse = () => (router.canGoBack() ? router.back() : router.replace("/videos"));
  const cerrar = () => (hayAlgo && etapa !== "enviado" ? setSalir(true) : irse());
  const cabecera = {
    cerrar,
    acciones: <BotonAyuda onPress={() => router.push({ pathname: "/mensajes/asistente", params: { contexto: "video", ...(rifa ? { rifa: rifa.id } : {}) } })} />,
  };
  const dialogos = (
    <>
      {camara.dialogo}
      {microfono.dialogo}
      {fotos.dialogo}
    </>
  );

  // ---------------------------------------------------------------- Permiso: para qué, antes del diálogo del sistema
  if (previa) {
    const galeria = previa === "galeria";
    const puntos = galeria ? ["Tus otras fotos siguen siendo privadas"] : ["Puedes repetir la toma", "No se publica hasta que lo envíes"];
    return (
      <Pantalla cabecera={{ cerrar: () => setPrevia(null) }} encima={dialogos}>
        <Vacio
          icono={galeria ? "imagen" : "camara"}
          titulo={galeria ? "Elige el video que quieras" : "Vamos a usar tu cámara y tu micrófono"}
          texto={galeria ? "Clover solo ve los videos que tú elijas." : "Solo mientras grabas el video de tu rifa."}
          accion={
            <View style={{ gap: 10 }}>
              {puntos.map((p) => (
                <LineaMarcada key={p}>{p}</LineaMarcada>
              ))}
              <Boton texto="Continuar" onPress={() => void continuarPrevia()} bloque style={{ marginTop: espacio[2] }} />
              <Boton texto="Ahora no" variante="secundario" onPress={() => setPrevia(null)} bloque />
            </View>
          }
        />
      </Pantalla>
    );
  }

  // ---------------------------------------------------------------- Enviado
  if (etapa === "enviado") {
    return (
      <Pantalla cabecera={cabecera} accion={<Boton texto="Ver mis videos" onPress={() => router.replace("/videos")} bloque />}>
        <View style={{ gap: espacio[3] }}>
          <Bloque tono="menta">
            <Texto nivel="h1" tono="verde" style={{ fontSize: 38, lineHeight: 41 }} accessibilityLiveRegion="polite">
              Tu video está en revisión
            </Texto>
            <Texto nivel="cuerpoFuerte" tono="verde">Casi siempre tarda unos minutos. Si algo no se entiende, lo mira una persona.</Texto>
          </Bloque>
          <Lista>
            {[["Código", api ? (enviado?.id ?? "") : CODIGO_VIDEO_ENVIADO], ...(rifa ? [["Rifa", rifa.titulo]] : []), ["Enviado", api ? `${formatearFecha(enviado?.enviado ?? "")} · ${horaEnvio}` : "30/11/2026 · 09:40"]].map(([rotulo = "", valor = ""]) => (
              <View key={rotulo} style={estilos.dato} accessible accessibilityLabel={`${rotulo}: ${valor}`}>
                <Texto nivel="pie">{rotulo}</Texto>
                <Texto nivel="dato" style={{ flexShrink: 1, textAlign: "right" }}>
                  {valor}
                </Texto>
              </View>
            ))}
          </Lista>
          <Boton texto="Subir otro video" variante="secundario" onPress={empezarDeNuevo} bloque />
        </View>
      </Pantalla>
    );
  }

  // ---------------------------------------------------------------- Sin rifas en venta
  if (sinRifas) {
    return (
      <Pantalla cabecera={cabecera}>
        <Vacio
          icono="video"
          titulo="Primero publica una rifa"
          texto="Cada video va con una rifa en venta. Cuando tengas una, lo subes aquí."
          accion={
            <View style={{ gap: 10 }}>
              <Boton texto="Crear una rifa" onPress={() => router.push("/crear")} bloque />
              <Boton texto="Ver mis videos" variante="secundario" onPress={() => router.replace("/videos")} bloque />
            </View>
          }
        />
      </Pantalla>
    );
  }

  const conVideo = archivo !== null && etapa !== "eligiendo";

  // ---------------------------------------------------------------- Elegir el video
  if (!conVideo || !archivo) {
    const aviso = negado
      ? negado === "grabar"
        ? { icono: "camara" as const, titulo: "Clover no puede usar tu cámara", texto: "Actívala en los ajustes del celular o elige un video que ya tengas." }
        : { icono: "imagen" as const, titulo: "Clover no puede ver tus videos", texto: "Actívalo en los ajustes del celular o graba uno ahora." }
      : error
        ? { icono: "alerta" as const, alerta: true, ...error }
        : { icono: "video" as const, titulo: "Graba o elige un video", texto: "MP4 o MOV, hasta 200 MB. Lo revisamos antes de publicarlo." };
    return (
      <Pantalla cabecera={cabecera} encima={dialogos}>
        <TituloGrande>Nuevo video</TituloGrande>
        <TarjetaOrigen {...aviso}>
          {negado ? (
            <>
              <Boton texto="Ajustes" onPress={() => void Linking.openSettings()} style={estilos.mitad} />
              <Boton
                texto={negado === "grabar" ? "Galería" : "Grabar"}
                variante="secundario"
                onPress={() => {
                  setNegado(null);
                  void elegir(negado === "grabar" ? "galeria" : "grabar");
                }}
                style={estilos.mitad}
              />
            </>
          ) : error ? (
            <>
              <Boton texto="Elegir otro" onPress={() => void elegir("galeria")} style={estilos.mitad} />
              <Boton texto="Grabar" variante="secundario" onPress={() => void elegir("grabar")} style={estilos.mitad} />
            </>
          ) : (
            <>
              <Boton texto="Grabar" icono="video" onPress={() => void elegir("grabar")} style={estilos.mitad} />
              <Boton texto="Galería" icono="imagen" variante="secundario" etiqueta="Elegir de la galería" onPress={() => void elegir("galeria")} style={estilos.mitad} />
            </>
          )}
        </TarjetaOrigen>
        <ReglasContenido onVerReglas={() => setReglas(true)} />
        <HojaReglas visible={reglas} onCerrar={() => setReglas(false)} />
        <DialogoDescartar visible={salir} onSeguir={() => setSalir(false)} onDescartar={() => (setSalir(false), irse())} />
        {camaraAbierta ? (
          <VistaCamara
            tomaInicial={variante === "toma" ? 30 : variante === "toma-corta" ? 11 : undefined}
            onCerrar={() => setCamaraAbierta(false)}
            onGaleria={() => {
              setCamaraAbierta(false);
              void elegir("galeria");
            }}
            onUsar={(g) => {
              setCamaraAbierta(false);
              cargar({ uri: g.uri, nombre: "video-grabado.mp4", ancho: 1080, alto: 1920, duracionMs: g.segundos * 1000, tipo: "video/mp4" });
            }}
          />
        ) : null}
      </Pantalla>
    );
  }

  // ---------------------------------------------------------------- Con video
  const nota =
    etapa === "subiendo"
      ? "Espera a que termine de subir"
      : etapa === "fallida"
        ? "Falta subir el video"
        : etapa === "revisando"
          ? "Primero termina la revisión previa"
          : enviando && api
            ? `Subiendo el video${archivo.bytes ? ` (${Math.max(1, Math.round(archivo.bytes / 1024 / 1024))} MB)` : ""}. No cierres la app.`
            : errorTexto || texto.length > MAX_TEXTO_VIDEO
            ? "Corrige el texto del video"
            : !texto.trim()
              ? "Falta el texto del video"
              : dijoQueSale
                ? null
                : "Marca qué sale en tu video";
  const avance = avanceSubida(archivo, progreso);
  const incompleto = etapa === "subiendo" || etapa === "fallida";

  return (
    <Pantalla
      cabecera={cabecera}
      accion={
        <>
          {nota ? <NotaDock>{nota}</NotaDock> : null}
          <Boton texto="Enviar a revisión" variante="compra" onPress={() => (pendientes > 0 ? setConfirmarEnvio(true) : void enviar())} deshabilitado={!puedeEnviar} cargando={enviando} bloque />
        </>
      }
      encima={
        <AvisoBreve
          texto={toast.aviso?.texto ?? ""}
          visible={Boolean(toast.aviso)}
          onCerrar={toast.cerrar}
          accion={toast.aviso?.deshacer ? "Deshacer" : undefined}
          onAccion={toast.aviso?.deshacer}
        />
      }
    >
      <TituloGrande>Nuevo video</TituloGrande>
      <ReglasContenido compacta onVerReglas={() => setReglas(true)} />

      <View style={{ gap: espacio[4] }}>
        <Seccion titulo="Rifa">
          {rifa ? (
            <Tarjeta onPress={() => setHojaRifa(true)} etiqueta={`Rifa: ${rifa.titulo}. Cambiar`} style={{ flexDirection: "row", alignItems: "center", paddingVertical: 12, paddingHorizontal: 14 }}>
              <MiniaturaPremio categoria={rifa.premio.categoria} tono="pino" lado={56} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Texto nivel="h3" accessibilityRole="text">
                  {rifa.titulo}
                </Texto>
                <Texto nivel="pie" tono="secundario">
                  Sorteo {formatearFecha(rifa.fechaSorteo)} · {formatearPesos(rifa.precio)}
                </Texto>
                <SelloGarantias transparente nivel={rifa.autorizacion ? "cinco" : "verificada"} resolucion={rifa.autorizacion} />
              </View>
              <Icono nombre="abajo" tamano={20} color={tema.textoTerciario} />
            </Tarjeta>
          ) : rifas.estado === "error" ? (
            <Tarjeta>
              <Texto>No pudimos cargar tus rifas.</Texto>
              <Boton texto="Reintentar" variante="secundario" compacto onPress={rifas.reintentar} />
            </Tarjeta>
          ) : (
            <Esqueleto alto={82} />
          )}
        </Seccion>

        <View style={{ alignItems: "center", gap: espacio[3] }}>
          <VistaVideo
            uri={archivo.uri}
            ancho={236}
            alto={420}
            {...premio}
            duracion={incompleto ? undefined : mmss(segundos)}
            saltarA={saltarA}
            sobreimpresion
            sello={selloDe(rifa)}
            apagado={incompleto}
            onSinArchivo={() => toast.mostrar("Este es un video de ejemplo.")}
          >
            {etapa === "subiendo" ? (
              <View style={estilos.velo} accessibilityLiveRegion="polite">
                <Texto nivel="display" tono="sobreTinta" centrado style={{ fontSize: 44, lineHeight: 48 }}>
                  {`${Math.round(progreso)} %`}
                </Texto>
                <Progreso valor={progreso} sobreTinta etiqueta="Subiendo el video" />
                {avance ? (
                  <Texto nivel="pieFuerte" tono="sobreTinta" centrado>
                    {avance}
                  </Texto>
                ) : null}
              </View>
            ) : null}
          </VistaVideo>
          {etapa === "subiendo" ? (
            <Enlace centrado etiqueta="Cancelar la subida" onPress={quitarVideo}>
              Cancelar
            </Enlace>
          ) : null}
          {etapa === "revisando" || etapa === "revisado" ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
              <Texto nivel="pie" tono="secundario">
                {resumenArchivo(archivo)}
              </Texto>
              <Enlace enFila onPress={quitarVideo}>
                Cambiar video
              </Enlace>
            </View>
          ) : null}
        </View>

        {etapa === "fallida" ? (
          <Tarjeta style={{ padding: 18, gap: espacio[4] }}>
            <View style={{ flexDirection: "row", gap: 10 }} accessibilityRole="alert">
              <Icono nombre="alerta" tamano={24} color={tema.alertaTexto} />
              <View style={{ flex: 1 }}>
                <Texto nivel="h3" accessibilityRole="text">
                  Se cortó la subida
                </Texto>
                <Texto nivel="pie" tono="secundario">
                  {`Guardamos lo que ya subió, ${Math.round(progreso)} %. Sigue desde ahí.`}
                </Texto>
              </View>
            </View>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Boton texto="Seguir" etiqueta="Seguir con la subida" onPress={() => setEtapa("subiendo")} style={estilos.mitad} />
              <Boton texto="Otro video" variante="secundario" onPress={quitarVideo} style={estilos.mitad} />
            </View>
          </Tarjeta>
        ) : null}
      </View>

      <CampoTexto
        etiqueta="Texto"
        valor={texto}
        onCambiar={setTexto}
        max={MAX_TEXTO_VIDEO}
        lineas={3}
        placeholder="Qué rifas, cuándo es el sorteo y cuánto vale el boleto"
        error={errorTexto ?? (texto.length > MAX_TEXTO_VIDEO ? `Te pasaste por ${texto.length - MAX_TEXTO_VIDEO} ${texto.length - MAX_TEXTO_VIDEO === 1 ? "letra" : "letras"}.` : null)}
      />

      {delCombo.length ? (
        <Seccion titulo="¿Qué sale en tu video?">
          <Lista>
            {delCombo.map((p) => {
              const marcada = salen?.includes(p.id) ?? false;
              return <FilaMarca key={p.id} tipo="casilla" marcada={marcada} titulo={p.nombre} onPress={() => setSalen((xs) => (marcada ? (xs ?? []).filter((x) => x !== p.id) : [...(xs ?? []), p.id]))} />;
            })}
            <FilaMarca tipo="casilla" marcada={otraCosa} titulo="Otra cosa de la rifa" onPress={() => setOtraCosa((v) => !v)} />
          </Lista>
          <Texto nivel="pie" tono="secundario">
            Así se lo mostramos a quien le gusta cada premio. Lo confirma quien revisa tu video.
          </Texto>
        </Seccion>
      ) : null}

      <Seccion
        titulo="Portada"
        accion={
          <Enlace enFila etiqueta="Cambiar la portada" onPress={() => setHojaPortada(true)}>
            Cambiar
          </Enlace>
        }
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <Miniatura ancho={72} alto={108} categoria={premio.categoria} imagen={imagenPortada ?? undefined} duracion={imagenPortada || !conCuadros ? undefined : mmss(segundoDe(portada))} />
          <Texto nivel="pie" tono="secundario" style={{ flex: 1 }}>
            Es la imagen que se ve antes de reproducir.
          </Texto>
        </View>
      </Seccion>

      {etapa === "revisando" ? <BloqueRevision titulo="Mirando tu video…" detalle="Tarda unos segundos. Puedes ir escribiendo el texto." avance={55} /> : null}
      {api && etapa === "revisado" ? (
        revision ? (
          <RevisionServidor revision={revision} onAgregar={() => setHojaCambio(true)} />
        ) : revisando ? (
          <BloqueRevision titulo="Mirando tu video…" detalle="Tarda unos segundos." avance={55} />
        ) : falla ? (
          <Texto nivel="pie" tono="secundario" accessibilityLiveRegion="polite">
            {falla}
          </Texto>
        ) : null
      ) : null}
      {etapa === "revisado" && !api ? (
        <View style={{ gap: espacio[3] }}>
          <BloqueRevision
            titulo={pendientes === 0 ? "Todo se ve bien" : `${pendientes} ${pendientes === 1 ? "cosa" : "cosas"} por revisar`}
            detalle={pendientes === 0 ? `${filas.length} de ${filas.length} cumplen` : `${filas.length - pendientes} cumplen`}
          />
          <ListaChequeo key={pendientes === 0 ? "todo" : "parte"} filas={filas} onAccion={accionChequeo} abierta={pendientes === 0} />
          <Texto nivel="pie" tono="secundario">
            Esta revisión es una ayuda y puede equivocarse. Si algo no está claro, lo mira una persona.
          </Texto>
        </View>
      ) : null}

      <Hoja visible={hojaRifa} onCerrar={() => setHojaRifa(false)} titulo="¿De qué rifa es el video?" accion={<Boton texto="Listo" onPress={() => setHojaRifa(false)} bloque />}>
        <Lista suelta>
          {enVenta.map((r) => (
            <FilaMarca
              key={r.id}
              tipo="check"
              marca
              marcada={rifa?.id === r.id}
              titulo={r.titulo}
              detalle={`Sorteo ${formatearFecha(r.fechaSorteo)} · ${formatearPesos(r.precio)}`}
              izquierda={<MiniaturaPremio categoria={r.premio.categoria} tono="pino" lado={48} />}
              onPress={() => {
                setRifaId(r.id);
                setSalen(null);
                setOtraCosa(false);
              }}
            />
          ))}
        </Lista>
        <Texto nivel="pie" tono="secundario">
          Solo salen las rifas en venta. Cuando cierran las ventas, retiramos el video.
        </Texto>
      </Hoja>

      <Hoja visible={hojaPortada} onCerrar={() => setHojaPortada(false)} titulo="Elige la portada" accion={<Boton texto="Usar esta portada" onPress={() => setHojaPortada(false)} bloque />}>
        <View style={{ alignItems: "center" }}>
          <Miniatura ancho={190} alto={300} categoria={premio.categoria} imagen={imagenPortada ?? undefined} />
          {imagenPortada || !conCuadros ? null : (
            <Texto nivel="pieFuerte" style={{ marginTop: espacio[2] }}>
              {`Segundo ${mmss(segundoDe(portada))}`}
            </Texto>
          )}
        </View>
        {conCuadros ? null : (
          <Texto nivel="pie" tono="secundario">
            Elige una foto vertical del premio. Sin foto, se ve el dibujo del premio.
          </Texto>
        )}
        <View style={{ flexDirection: "row", gap: espacio[1], ...(conCuadros ? {} : { display: "none" }) }} accessibilityRole="radiogroup">
          {Array.from({ length: CUADROS }, (_, i) => {
            const elegido = !imagenPortada && portada === i;
            return (
              <Pressable
                key={i}
                onPress={() => (setPortada(i), setImagenPortada(null))}
                role="radio"
                aria-checked={elegido}
                accessibilityLabel={`Cuadro del segundo ${segundoDe(i)}`}
                style={{ flex: 1, height: 70, borderRadius: 8, overflow: "hidden", opacity: elegido ? 1 : 0.55, borderWidth: elegido ? 3 : 0, borderColor: tema.texto, alignItems: "center", justifyContent: "center", backgroundColor: tema.superficieHundida }}
              >
                <Texto nivel="datoPie">{mmss(segundoDe(i))}</Texto>
              </Pressable>
            );
          })}
        </View>
        <Enlace onPress={() => void subirPortada()}>Subir una imagen</Enlace>
      </Hoja>

      <HojaReglas visible={reglas} onCerrar={() => setReglas(false)} />

      <HojaAntesDespues
        visible={hojaCambio}
        titulo="Así queda el texto"
        rotuloDespues="Con la fecha y el precio"
        antes={textoAntes}
        despues={textoDespues}
        onConfirmar={aplicarCambio}
        onCancelar={() => setHojaCambio(false)}
      />

      <Dialogo
        visible={confirmarEnvio}
        titulo={`¿Enviar con ${pendientes} ${pendientes === 1 ? "cosa" : "cosas"} por revisar?`}
        texto="Es posible que el equipo de Clover lo devuelva."
        onCerrar={() => setConfirmarEnvio(false)}
        botones={[
          { texto: "Corregir primero", onPress: () => setConfirmarEnvio(false), principal: true },
          { texto: "Enviar así", onPress: () => void enviar() },
        ]}
      />
      <DialogoDescartar visible={salir} onSeguir={() => setSalir(false)} onDescartar={() => (setSalir(false), irse())} />
    </Pantalla>
  );
}

const tituloDe = (texto: string, rifa: string): string => texto.split(/[.!?\n]/)[0]?.trim().slice(0, 60) || rifa;

/** La revisión del servidor, medio segundo después de dejar de escribir. */
function useRevisionPrevia(video: VideoPorRevisar | null): { revision?: RevisionPreviaVideo; revisando: boolean; falla?: string } {
  const repo = useRepositorio();
  const para = video ? JSON.stringify(video) : "";
  const [suya, setSuya] = useState<{ para: string; revision?: RevisionPreviaVideo; falla?: string } | null>(null);
  useEffect(() => {
    if (!para) return;
    let vivo = true;
    const t = setTimeout(() => {
      repo.revisarVideoAntes(JSON.parse(para) as VideoPorRevisar).then(
        (r) => vivo && setSuya({ para, ...(r ? { revision: r } : {}) }),
        (e: unknown) => vivo && setSuya({ para, falla: mensajeServidor(e) ?? "No pudimos hacer la revisión previa. Puedes enviarlo: lo mira una persona." }),
      );
    }, 500);
    return () => {
      vivo = false;
      clearTimeout(t);
    };
  }, [para, repo]);
  if (!para) return { revisando: false };
  return suya?.para === para ? { revision: suya.revision, falla: suya.falla, revisando: false } : { revisando: true };
}

function RevisionServidor({ revision, onAgregar }: { revision: RevisionPreviaVideo; onAgregar: () => void }) {
  const tema = useTema();
  const [ver, setVer] = useState(false);
  const { cumplen, observaciones, porMirar } = revision;
  const n = observaciones.length;
  return (
    <View style={{ gap: espacio[3] }}>
      <BloqueRevision titulo={n ? `${n} ${n === 1 ? "cosa" : "cosas"} por revisar` : "Todo se ve bien"} detalle={n ? `${cumplen.length} cumplen` : `${cumplen.length} de ${cumplen.length} cumplen`} />
      {observaciones.map((o) => (
        <Tarjeta key={o.codigo} style={{ padding: 18, flexDirection: "row", gap: 10 }}>
          <Icono nombre="alerta" tamano={24} color={tema.alertaTexto} etiqueta="Por revisar" />
          <View style={{ flex: 1, gap: 2 }}>
            <Texto nivel="h3" accessibilityRole="text">
              {o.titulo}
            </Texto>
            <Texto nivel="pie" tono="secundario">
              {o.texto}
            </Texto>
            {o.codigo === "fecha_y_precio" ? <Boton texto="Agregar al texto" variante="secundario" compacto onPress={onAgregar} style={{ marginTop: 10 }} /> : null}
          </View>
        </Tarjeta>
      ))}
      {cumplen.length ? (
        <Grupo>
          <Pressable onPress={() => setVer(!ver)} accessibilityRole="button" accessibilityState={{ expanded: ver }} accessibilityLabel={`${cumplen.length} ${cumplen.length === 1 ? "cosa cumple" : "cosas cumplen"}`}>
            <Fila titulo={`${cumplen.length} ${cumplen.length === 1 ? "cosa cumple" : "cosas cumplen"}`} derecha={<Icono nombre={ver ? "arriba" : "abajo"} tamano={20} color={tema.textoTerciario} />} />
          </Pressable>
          {ver ? cumplen.map((c) => <Fila key={c} titulo={c} izquierda={<Icono nombre="check" tamano={20} color={tema.textoSecundario} />} />) : null}
        </Grupo>
      ) : null}
      {porMirar.length ? (
        <Texto nivel="pie" tono="secundario">
          {`Esto lo mira una persona: ${porMirar.map((t) => t.charAt(0).toLowerCase() + t.slice(1)).join("; ")}.`}
        </Texto>
      ) : null}
      <Texto nivel="pie" tono="secundario">
        {revision.pie}
      </Texto>
    </View>
  );
}

/** De dónde sale el video, o por qué no se pudo: caja, dos frases y dos botones por mitades. */
function TarjetaOrigen({ icono, titulo, texto, alerta, children }: { icono: NombreIcono; titulo: string; texto: string; alerta?: boolean; children: React.ReactNode }) {
  const tema = useTema();
  return (
    <Tarjeta style={{ paddingVertical: 22, paddingHorizontal: 18, gap: 18 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }} accessibilityRole={alerta ? "alert" : undefined}>
        {alerta ? (
          <View style={[esquina.celda, estilos.cajaAlerta, { backgroundColor: tema.alertaSuave }]}>
            <Icono nombre={icono} tamano={24} color={tema.alertaTexto} />
          </View>
        ) : (
          <CajaIcono icono={icono} tamanoIcono={24} style={{ width: 56, height: 56 }} />
        )}
        <View style={{ flex: 1, gap: 2 }}>
          <Texto nivel="h3">{titulo}</Texto>
          <Texto nivel="pie" tono="secundario">
            {texto}
          </Texto>
        </View>
      </View>
      <View style={{ flexDirection: "row", gap: 10 }}>{children}</View>
    </Tarjeta>
  );
}

function DialogoDescartar({ visible, onSeguir, onDescartar }: { visible: boolean; onSeguir: () => void; onDescartar: () => void }) {
  return (
    <Dialogo
      visible={visible}
      titulo="¿Descartar este video?"
      texto="Se pierden el video, el texto y la portada. El original sigue en tu galería."
      onCerrar={onSeguir}
      botones={[
        { texto: "Seguir editando", onPress: onSeguir, principal: true },
        { texto: "Descartar", onPress: onDescartar, peligro: true },
      ]}
    />
  );
}

const estilos = StyleSheet.create({
  dato: { minHeight: 50, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: espacio[3] },
  mitad: { flex: 1, paddingHorizontal: espacio[2] },
  cajaAlerta: { width: 56, height: 56, alignItems: "center", justifyContent: "center" },
  velo: { position: "absolute", left: 24, right: 24, top: 140, gap: espacio[2] },
});
