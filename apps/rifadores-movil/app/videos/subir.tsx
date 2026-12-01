/**
 * R20 · Subir video. Reglas de contenido siempre a la vista; permisos de cámara, micrófono y
 * fotos (previa → diálogo → negado); grabación con expo-camera o selección con expo-image-picker;
 * subida simulada; revisión previa guionizada del asistente; envío con `repo.subirVideo`.
 * `?variante=` permiso · permiso-galeria · dialogo · negado · negado-galeria · camara · subiendo ·
 * fallida · revision-curso · observaciones · confirmar-texto · sin-observaciones · detalles ·
 * enviar-con-observaciones · enviado · sin-rifas · reglas · salir · error-horizontal|largo|corto|pesado|formato.
 * `?texto=` precarga el texto (desde R27 o «Subir versión corregida»).
 */
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Linking, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatearCantidad, formatearFecha, formatearPesos, type Rifa } from "@clover/datos-rifadores";
import { configuracion, useCarga, useRepositorio } from "@/datos/repositorio";
import { BandaEnsayo, BarraAccion, Boton, BotonIcono, Cabecera, Cifra, Hoja, Icono, Progreso, Texto } from "@/locales";
import { usePermiso } from "@/permisos";
import { claro, color, esquina, espacio, margen } from "@/tema";
import { ARCHIVOS_CON_ERROR, datosArchivo, validarVideo, type ArchivoVideo } from "@/flujos/f7/archivo";
import { VistaCamara, VistaVideo } from "@/flujos/f7/camara";
import { BurbujaAsistente } from "@/flujos/f7/chat";
import { AvisoBreve, BloqueGris, CampoTexto, Dialogo, ETIQUETA_ASISTENTE, Enlace, EtiquetaIA, HojaAntesDespues, LineasEsqueleto, Radio, useAvisoBreve } from "@/flujos/f7/comun";
import { ARCHIVO_EJEMPLO, CODIGO_VIDEO_ENVIADO, MAX_TEXTO_VIDEO, REVISION_PREVIA, TEXTO_VIDEO_AGREGADO, TEXTO_VIDEO_ANTES, type FilaChequeo } from "@/flujos/f7/guion";
import { errorContacto } from "@/flujos/f7/ocultos";
import { HojaReglas, ListaChequeo, ReglasContenido, Sobreimpresion } from "@/flujos/f7/video";

type Etapa = "eligiendo" | "subiendo" | "fallida" | "revisando" | "revisado" | "enviado";
type Modo = "grabar" | "galeria";

interface Cargado extends ArchivoVideo {
  uri: string | null;
}

const EJEMPLO: Cargado = { uri: null, nombre: ARCHIVO_EJEMPLO.nombre, ancho: 1080, alto: 1920, duracionMs: 30000, bytes: 48 * 1024 * 1024 };

const CON_VIDEO = ["subiendo", "fallida", "revision-curso", "observaciones", "confirmar-texto", "sin-observaciones", "detalles", "enviar-con-observaciones"];

function etapaInicial(v: string): Etapa {
  if (v === "subiendo") return "subiendo";
  if (v === "fallida") return "fallida";
  if (v === "revision-curso") return "revisando";
  if (["observaciones", "confirmar-texto", "sin-observaciones", "detalles", "enviar-con-observaciones"].includes(v)) return "revisado";
  if (v === "enviado") return "enviado";
  return "eligiendo";
}

export default function SubirVideo() {
  const { variante = "", texto: textoParam, rifa: rifaParam } = useLocalSearchParams<{ variante?: string; texto?: string; rifa?: string }>();
  const repo = useRepositorio();
  const zona = useSafeAreaInsets();
  const rifas = useCarga((r) => r.listarRifas());
  const enVenta = useMemo<Rifa[]>(
    () => (variante === "sin-rifas" ? [] : rifas.estado === "listo" ? rifas.datos.filter((r) => r.estado === "En venta") : []),
    [rifas, variante],
  );

  const [etapa, setEtapa] = useState<Etapa>(etapaInicial(variante));
  const [archivo, setArchivo] = useState<Cargado | null>(CON_VIDEO.includes(variante) ? EJEMPLO : null);
  const [errorArchivo, setErrorArchivo] = useState<string | null>(ARCHIVOS_CON_ERROR[variante] ? validarVideo(ARCHIVOS_CON_ERROR[variante]) : null);
  const [progreso, setProgreso] = useState(variante === "subiendo" || variante === "fallida" ? 62 : 0);
  const [rifaId, setRifaId] = useState<string | null>(null);
  const [hojaRifa, setHojaRifa] = useState(false);
  const textoInicial = textoParam ?? (variante === "detalles" ? TEXTO_VIDEO_ANTES + TEXTO_VIDEO_AGREGADO : ["observaciones", "confirmar-texto", "enviar-con-observaciones"].includes(variante) ? TEXTO_VIDEO_ANTES : "");
  const [texto, setTexto] = useState(textoInicial);
  const [filas, setFilas] = useState<FilaChequeo[]>(() =>
    variante === "sin-observaciones" ? REVISION_PREVIA.map((f) => ({ ...f, cumple: true })) : variante === "detalles" ? REVISION_PREVIA.map((f) => (f.id === "fecha" ? { ...f, cumple: true } : f)) : REVISION_PREVIA,
  );
  const [portada, setPortada] = useState(1);
  const [previa, setPrevia] = useState<Modo | null>(variante === "permiso" || variante === "dialogo" ? "grabar" : variante === "permiso-galeria" ? "galeria" : null);
  const [negado, setNegado] = useState<Modo | null>(variante === "negado" ? "grabar" : variante === "negado-galeria" ? "galeria" : null);
  const [camaraAbierta, setCamaraAbierta] = useState(variante === "camara");
  const [hojaReglas, setHojaReglas] = useState(variante === "reglas");
  const [hojaCambio, setHojaCambio] = useState(variante === "confirmar-texto");
  const [hojaEnviar, setHojaEnviar] = useState(variante === "enviar-con-observaciones");
  const [salir, setSalir] = useState(variante === "salir");
  const [saltarA, setSaltarA] = useState<number | undefined>();
  const [enviando, setEnviando] = useState(false);
  const toast = useAvisoBreve();
  const camara = usePermiso("camara");
  const microfono = usePermiso("microfono");
  const fotos = usePermiso("fotos");

  // Preseleccionada: la que llega por `?rifa=`, o la primera en venta (en ensayo hay dos).
  const rifa = enVenta.find((r) => r.id === (rifaId ?? rifaParam)) ?? enVenta[0];

  // Subida simulada: 0 → 100 % y luego la revisión previa guionizada.
  useEffect(() => {
    if (etapa !== "subiendo" || variante === "subiendo") return;
    const t = setTimeout(() => (progreso >= 100 ? setEtapa("revisando") : setProgreso(Math.min(100, progreso + 9))), 220);
    return () => clearTimeout(t);
  }, [etapa, progreso, variante]);
  useEffect(() => {
    if (etapa !== "revisando" || variante === "revision-curso") return;
    const t = setTimeout(() => setEtapa("revisado"), 1600);
    return () => clearTimeout(t);
  }, [etapa, variante]);
  // Diálogo del sistema de la mesa R20d: se pide al entrar.
  useEffect(() => {
    if (variante === "dialogo") void camara.pedir();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variante]);

  const errorTexto = errorContacto(texto, {
    telefono: "Quita el número de teléfono del texto. Los datos de contacto no se publican en Clover.",
    "enlace-pago": "Quita el enlace del texto. Los videos no pueden llevar enlaces.",
  });
  const pendientes = filas.filter((f) => !f.cumple).length;
  const hayAlgo = Boolean(archivo) || Boolean(texto.trim());
  const sinRifas = rifas.estado === "listo" && enVenta.length === 0;
  const puedeEnviar = etapa === "revisado" && Boolean(rifa) && Boolean(texto.trim()) && !errorTexto && texto.length <= MAX_TEXTO_VIDEO;

  const cargar = (a: Cargado) => {
    const error = validarVideo(a);
    setErrorArchivo(error);
    if (error) return setArchivo(null);
    setArchivo(a);
    setProgreso(0);
    setEtapa("subiendo");
  };

  const elegir = async (modo: Modo) => {
    setErrorArchivo(null);
    const listo = modo === "grabar" ? camara.estado === "concedido" && microfono.estado === "concedido" : fotos.estado === "concedido";
    if (!listo) {
      const negados = modo === "grabar" ? camara.estado === "negado" : fotos.estado === "negado";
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
      cargar({ uri: a.uri, nombre: a.fileName ?? "video.mp4", ancho: a.width, alto: a.height, duracionMs: a.duration, bytes: a.fileSize, tipo: a.mimeType });
    } catch {
      cargar(EJEMPLO);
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
    if (!archivo?.uri) toast.mostrar("Reproduciendo desde el segundo 00:21.");
  };

  const textoAntes = texto || TEXTO_VIDEO_ANTES;
  const textoDespues = `${textoAntes.trim()}${TEXTO_VIDEO_AGREGADO}`;
  const aplicarCambio = () => {
    const anterior = texto;
    const filasAntes = filas;
    setTexto(textoDespues);
    setFilas((fs) => fs.map((f) => (f.id === "fecha" ? { ...f, cumple: true } : f)));
    setHojaCambio(false);
    toast.mostrar("Cambiamos el texto del video.", () => {
      setTexto(anterior);
      setFilas(filasAntes);
      toast.cerrar();
    });
  };

  const enviar = async () => {
    if (!rifa) return;
    setHojaEnviar(false);
    setEnviando(true);
    try {
      const titulo = texto.split(".")[0]?.slice(0, 60) || rifa.titulo;
      await repo.subirVideo({ rifaId: rifa.id, titulo, texto, archivo: archivo?.nombre ?? ARCHIVO_EJEMPLO.nombre, portadaSegundo: portada * 5 });
      setEtapa("enviado");
    } finally {
      setEnviando(false);
    }
  };

  const limpiar = () => {
    setEtapa("eligiendo");
    setArchivo(null);
    setTexto("");
    setFilas(REVISION_PREVIA);
    setProgreso(0);
    setErrorArchivo(null);
  };

  const cerrar = () => (hayAlgo && etapa !== "enviado" ? setSalir(true) : router.canGoBack() ? router.back() : router.replace("/videos"));
  const conVideo = Boolean(archivo) && etapa !== "eligiendo";
  const cabecera = (
    <Cabecera
      titulo="Nuevo video"
      cerrar={cerrar}
      acciones={<BotonIcono icono="asistente" etiqueta="Pedir ayuda al asistente" onPress={() => router.push({ pathname: "/mensajes/asistente", params: { contexto: "video" } })} />}
    />
  );

  // ---------------------------------------------------------------- Permiso: pantalla previa propia
  if (previa) {
    const galeria = previa === "galeria";
    return (
      <View style={{ flex: 1, backgroundColor: color.papel, paddingTop: zona.top }}>
        {configuracion.ensayo ? <BandaEnsayo /> : null}
        <ReglasContenido compacta onVerReglas={() => setHojaReglas(true)} />
        <ScrollView contentContainerStyle={{ padding: margen, gap: espacio[5] }}>
          <View style={estilos.cajaIcono}>
            <Icono nombre={galeria ? "imagen" : "camara"} tamano={48} />
          </View>
          <Texto nivel="h2">{galeria ? "Para elegir tu video, necesitamos acceso a tus fotos y videos" : "Para grabar tu video, necesitamos tu cámara y tu micrófono"}</Texto>
          {!galeria ? <FilaPermiso icono="camara" titulo="Cámara:" texto="para grabar el video desde la app." /> : null}
          {!galeria ? <FilaPermiso icono="volumen" titulo="Micrófono:" texto="para que se oiga lo que cuentas del premio." /> : null}
          <FilaPermiso icono="imagen" titulo="Fotos y videos:" texto="para elegir un video que ya grabaste y la portada." />
          <Texto nivel="pie" tono="secundario">
            Solo usamos estos permisos cuando tú grabas o eliges un archivo. Puedes cambiarlos cuando quieras en Ajustes.
          </Texto>
        </ScrollView>
        <BarraAccion inferior={zona.bottom}>
          <Boton texto="Continuar" onPress={() => void continuarPrevia()} bloque />
          <Boton texto="Ahora no" variante="texto" onPress={() => setPrevia(null)} bloque />
        </BarraAccion>
        {camara.dialogo}
        {microfono.dialogo}
        {fotos.dialogo}
        <HojaReglas visible={hojaReglas} onCerrar={() => setHojaReglas(false)} />
      </View>
    );
  }

  // ---------------------------------------------------------------- Enviado
  if (etapa === "enviado") {
    return (
      <View style={{ flex: 1, backgroundColor: color.papel, paddingTop: zona.top }}>
        {configuracion.ensayo ? <BandaEnsayo /> : null}
        <ReglasContenido compacta onVerReglas={() => setHojaReglas(true)} />
        <ScrollView contentContainerStyle={{ padding: margen, gap: espacio[5], paddingTop: espacio[7] }}>
          <View style={[estilos.cajaIcono, { backgroundColor: color.tinta }]}>
            <Icono nombre="check-circulo" tamano={48} color={color.verdeTrebol} />
          </View>
          <Texto nivel="h2" accessibilityLiveRegion="polite">
            Enviamos tu video a revisión
          </Texto>
          <Texto>
            Lo revisa una persona del equipo de Clover. Suele tardar menos de <Texto mono>24</Texto> horas. Te avisamos en Mensajes y en Mis videos.
          </Texto>
          <Texto nivel="pie" mono tono="secundario">
            Video {CODIGO_VIDEO_ENVIADO} · Enviado el 30/11/2026 a las 09:40
          </Texto>
          <Boton texto="Ver mis videos" onPress={() => router.replace("/videos")} bloque />
          <Boton texto="Subir otro video" variante="secundario" onPress={limpiar} bloque />
        </ScrollView>
        <HojaReglas visible={hojaReglas} onCerrar={() => setHojaReglas(false)} />
      </View>
    );
  }

  const pieBarra =
    etapa === "subiendo" ? "Espera a que termine de subir." : etapa === "revisado" ? null : "Primero pasa la revisión previa del asistente.";

  return (
    <View style={{ flex: 1, backgroundColor: color.papel, paddingTop: zona.top }}>
      {configuracion.ensayo ? <BandaEnsayo /> : null}
      {cabecera}
      {conVideo ? <ReglasContenido compacta onVerReglas={() => setHojaReglas(true)} /> : null}
      <ScrollView contentContainerStyle={{ padding: margen, paddingTop: espacio[2], gap: espacio[5], paddingBottom: espacio[7] }} keyboardShouldPersistTaps="handled">
        {!conVideo ? <ReglasContenido onVerReglas={() => setHojaReglas(true)} /> : null}

        {/* Carga de archivo */}
        {negado ? (
          <View style={estilos.carga}>
            <Icono nombre="candado" tamano={32} />
            <Texto centrado>{negado === "grabar" ? "No tenemos acceso a tu cámara ni a tu micrófono." : "No tenemos acceso a tus fotos y videos."}</Texto>
            <Texto nivel="pie" tono="secundario" centrado>
              {negado === "grabar"
                ? "Para grabar, actívalos en Ajustes. También puedes elegir un video de tu galería."
                : "Para elegir un video, activa el acceso en Ajustes. También puedes grabarlo ahora."}
            </Texto>
            <Boton texto={Platform.OS === "android" ? "Abrir configuración" : "Abrir Ajustes"} variante="secundario" onPress={() => void Linking.openSettings()} />
            <Boton
              texto={negado === "grabar" ? "Elegir de la galería" : "Grabar"}
              variante="texto"
              onPress={() => {
                const otro: Modo = negado === "grabar" ? "galeria" : "grabar";
                setNegado(null);
                void elegir(otro);
              }}
            />
          </View>
        ) : conVideo && archivo ? (
          <View style={{ gap: espacio[3] }}>
            <View style={{ flexDirection: "row", gap: espacio[3] }}>
              <VistaVideo uri={archivo.uri} ancho={112} alto={200} duracion={ARCHIVO_EJEMPLO.duracion} saltarA={saltarA} />
              <View style={{ flex: 1, gap: espacio[2] }}>
                <Texto nivel="pie" mono numberOfLines={2}>
                  {archivo.nombre}
                </Texto>
                <Texto nivel="pie" mono tono="secundario">
                  {datosArchivo(archivo)}
                </Texto>
                {etapa === "subiendo" ? (
                  <>
                    <Progreso valor={progreso} />
                    <Texto nivel="pie" accessibilityLiveRegion="polite">
                      Subiendo video… <Texto nivel="pie" mono>{Math.round(progreso)} %</Texto>
                    </Texto>
                    <Boton texto="Cancelar subida" variante="texto" onPress={limpiar} style={{ alignSelf: "flex-start" }} />
                  </>
                ) : null}
                {etapa === "fallida" ? (
                  <>
                    <View style={{ flexDirection: "row", gap: espacio[2] }} accessibilityRole="alert">
                      <Icono nombre="alerta" tamano={20} />
                      <Texto nivel="pie" style={{ flex: 1 }}>
                        Se cortó la subida en el <Texto nivel="pie" mono>{Math.round(progreso)} %</Texto>. Revisa tu conexión e inténtalo de nuevo.
                      </Texto>
                    </View>
                    <Boton texto="Reintentar" variante="secundario" onPress={() => setEtapa("subiendo")} />
                    <Boton texto="Cambiar video" variante="texto" onPress={limpiar} style={{ alignSelf: "flex-start" }} />
                  </>
                ) : null}
                {etapa === "revisando" || etapa === "revisado" ? (
                  <View style={{ flexDirection: "row", gap: espacio[1], alignItems: "center" }}>
                    <Icono nombre="check-circulo" tamano={16} />
                    <Texto nivel="pie">Video cargado</Texto>
                  </View>
                ) : null}
              </View>
            </View>
            {etapa === "revisando" ? (
              <BurbujaAsistente ancha>
                <Texto>Estoy revisando tu video con las reglas de Clover. Tarda unos segundos.</Texto>
                <LineasEsqueleto lineas={4} />
              </BurbujaAsistente>
            ) : null}
            {etapa === "revisado" ? (
              <View style={estilos.revision}>
                <EtiquetaIA texto={ETIQUETA_ASISTENTE} />
                <Texto nivel="h3" accessibilityLiveRegion="polite">
                  {pendientes === 0 ? "Revisión previa: todo en orden" : <>Revisión previa: <Cifra>{pendientes}</Cifra> {pendientes === 1 ? "cosa" : "cosas"} por revisar</>}
                </Texto>
                {pendientes === 0 ? <Texto>No encontré nada que incumpla las reglas. Igual lo revisa una persona antes de publicarlo.</Texto> : null}
                <ListaChequeo filas={filas} onAccion={accionChequeo} />
                <Texto nivel="pie" tono="secundario">
                  Esta revisión es una ayuda y puede equivocarse. La decisión final la toma una persona del equipo de Clover.
                </Texto>
                <Boton texto="Cambiar video" variante="secundario" onPress={limpiar} bloque />
              </View>
            ) : null}
          </View>
        ) : (
          <View style={[estilos.carga, sinRifas && { opacity: 0.5 }]}>
            <Icono nombre="video" tamano={32} />
            <Texto nivel="cuerpoFuerte" centrado>
              Graba o elige un video vertical
            </Texto>
            <Texto nivel="pie" tono="secundario" centrado>
              De <Texto nivel="pie" mono tono="secundario">15</Texto> a <Texto nivel="pie" mono tono="secundario">60</Texto> segundos · hasta <Texto nivel="pie" mono tono="secundario">200 MB</Texto> · MP4 o MOV
            </Texto>
            <View style={{ flexDirection: "row", gap: espacio[2], alignSelf: "stretch" }}>
              <Boton texto="Grabar" icono="camara" onPress={() => void elegir("grabar")} deshabilitado={sinRifas} style={{ flex: 1, paddingHorizontal: espacio[3] }} />
              <Boton texto="Elegir de la galería" variante="secundario" onPress={() => void elegir("galeria")} deshabilitado={sinRifas} style={{ flex: 1.4, paddingHorizontal: espacio[3] }} />
            </View>
          </View>
        )}
        {errorArchivo ? (
          <View style={{ flexDirection: "row", gap: espacio[1] }} accessibilityLiveRegion="polite" accessibilityRole="alert">
            <Icono nombre="error-circulo" tamano={16} color={claro.error} />
            <Texto nivel="pie" tono="error" style={{ flex: 1 }}>
              {errorArchivo}
            </Texto>
          </View>
        ) : null}

        {/* Rifa */}
        {sinRifas ? (
          <BloqueGris texto="No tienes rifas en venta. Los videos solo se publican ligados a una rifa en venta.">
            <Boton texto="Ir a Mis rifas" variante="secundario" onPress={() => router.push("/mis-rifas")} style={{ alignSelf: "flex-start" }} />
          </BloqueGris>
        ) : (
          <View style={{ gap: espacio[2] }}>
            <Texto nivel="pie">¿De qué rifa es el video?</Texto>
            <Pressable onPress={() => setHojaRifa(true)} accessibilityRole="button" accessibilityLabel={`Rifa: ${rifa?.titulo ?? "elige una"}. Cambiar`} style={estilos.selector}>
              <View style={{ flex: 1, gap: 2 }}>
                <Texto nivel="cuerpoFuerte">{rifa?.titulo ?? "Elige la rifa"}</Texto>
                {rifa ? (
                  <Texto nivel="pie" mono tono="secundario">
                    En venta · Sorteo {formatearFecha(rifa.fechaSorteo)} · {formatearPesos(rifa.precio)}
                  </Texto>
                ) : null}
              </View>
              <Icono nombre="abajo" tamano={20} />
            </Pressable>
            <Texto nivel="pie" tono="secundario">
              Solo puedes ligar videos a rifas en venta. El video se retira solo cuando cierran las ventas.
            </Texto>
          </View>
        )}

        <CampoTexto
          etiqueta="Texto del video"
          valor={texto}
          onCambiar={setTexto}
          max={MAX_TEXTO_VIDEO}
          lineas={3}
          placeholder="Cuenta qué rifas, cuándo es el sorteo y cuánto vale el boleto."
          ayuda="Aparece debajo del video. Sin teléfonos, enlaces ni promesas."
          error={errorTexto}
        />

        {/* Portada */}
        <View style={{ gap: espacio[2] }}>
          <Texto nivel="h3" tono={etapa === "revisado" ? "primario" : "deshabilitado"}>
            Portada
          </Texto>
          <Texto tono={etapa === "revisado" ? "secundario" : "deshabilitado"}>Elige un cuadro del video o sube una imagen.</Texto>
          {etapa === "revisado" ? (
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: espacio[2] }}>
                {Array.from({ length: 6 }, (_, i) => (
                  <Pressable
                    key={i}
                    onPress={() => setPortada(i)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: portada === i }}
                    accessibilityLabel={`Cuadro ${i + 1} del video`}
                    style={[estilos.cuadro, portada === i && { borderWidth: 2, borderColor: color.tinta, backgroundColor: claro.superficie2 }]}
                  />
                ))}
              </ScrollView>
              <Enlace texto="Subir imagen" icono="subir" onPress={() => void abrir("galeria")} />
              <Texto nivel="pie" tono="secundario">
                La portada es lo primero que ven en tu perfil.
              </Texto>
            </>
          ) : (
            <Texto nivel="pie" tono="deshabilitado">
              Disponible cuando cargues el video.
            </Texto>
          )}
        </View>

        {etapa === "revisado" ? (
          <View style={{ gap: espacio[2], alignItems: "center" }}>
            <Texto nivel="pie" tono="secundario">
              Así se verá
            </Texto>
            <View style={{ flexDirection: "row", gap: espacio[3], alignItems: "flex-end" }}>
              <View style={[{ width: 180, height: 320, overflow: "hidden" }, esquina.m]}>
                <View style={{ flex: 1, backgroundColor: color.neutro[700], alignItems: "center", justifyContent: "center" }}>
                  <Icono nombre="video" tamano={48} color={color.neutro[400]} />
                </View>
                <Sobreimpresion />
              </View>
              <View style={{ width: 120, gap: espacio[1] }}>
                <Texto nivel="pie" style={{ fontWeight: "600" }}>
                  Esto se agrega solo
                </Texto>
                <Texto nivel="pie" tono="secundario">
                  El número de autorización y la línea de juego responsable los pone Clover.
                </Texto>
              </View>
            </View>
          </View>
        ) : null}
      </ScrollView>

      <BarraAccion inferior={zona.bottom}>
        {pieBarra ? (
          <Texto nivel="pie" tono="secundario" centrado>
            {pieBarra}
          </Texto>
        ) : null}
        <Boton texto="Enviar a revisión" onPress={() => (pendientes > 0 ? setHojaEnviar(true) : void enviar())} deshabilitado={!puedeEnviar} cargando={enviando} bloque />
      </BarraAccion>

      <AvisoBreve
        texto={toast.aviso?.texto ?? ""}
        visible={Boolean(toast.aviso)}
        onCerrar={toast.cerrar}
        accion={toast.aviso?.deshacer ? "Deshacer" : undefined}
        onAccion={toast.aviso?.deshacer}
        abajo={96 + zona.bottom}
      />

      <Hoja
        visible={hojaRifa}
        onCerrar={() => setHojaRifa(false)}
        titulo="Elige la rifa"
        accion={<Boton texto="Listo" onPress={() => setHojaRifa(false)} bloque />}
      >
        <Texto nivel="pie" tono="secundario">
          Solo aparecen tus rifas en venta.
        </Texto>
        {enVenta.map((r) => (
          <Radio
            key={r.id}
            marcado={rifa?.id === r.id}
            texto={r.titulo}
            detalle={`En venta · ${formatearCantidad(r.vendidos)} de ${formatearCantidad(r.boletos)} vendidos · Sorteo ${formatearFecha(r.fechaSorteo)}`}
            onPress={() => setRifaId(r.id)}
          />
        ))}
      </Hoja>

      <HojaReglas visible={hojaReglas} onCerrar={() => setHojaReglas(false)} />

      <HojaAntesDespues
        visible={hojaCambio}
        titulo="¿Cambiar el texto del video?"
        antes={textoAntes}
        despues={textoDespues}
        pie="Solo cambia el texto del video. Puedes editarlo después."
        onConfirmar={aplicarCambio}
        onCancelar={() => setHojaCambio(false)}
      />

      <Hoja
        visible={hojaEnviar}
        onCerrar={() => setHojaEnviar(false)}
        titulo={`¿Enviar con ${pendientes} ${pendientes === 1 ? "cosa" : "cosas"} por revisar?`}
        accion={
          <>
            <Boton texto="Corregir primero" onPress={() => setHojaEnviar(false)} bloque />
            <Boton texto="Enviar así" variante="secundario" onPress={() => void enviar()} bloque />
          </>
        }
      >
        <Texto>Si lo envías así, es probable que lo rechacen. Puedes corregirlo ahora.</Texto>
      </Hoja>

      <Dialogo
        visible={salir}
        titulo="¿Descartar este video?"
        texto="Se borra lo que subiste y escribiste."
        onCerrar={() => setSalir(false)}
        botones={[
          { texto: "Seguir editando", onPress: () => setSalir(false), principal: true },
          { texto: "Descartar", onPress: () => (setSalir(false), router.canGoBack() ? router.back() : router.replace("/videos")) },
        ]}
      />

      {camaraAbierta ? (
        <VistaCamara
          onCerrar={() => setCamaraAbierta(false)}
          onUsar={(g) => {
            setCamaraAbierta(false);
            cargar({ uri: g.uri, nombre: "video-grabado.mp4", ancho: 1080, alto: 1920, duracionMs: Math.max(g.segundos, 15) * 1000, tipo: "video/mp4" });
          }}
        />
      ) : null}
    </View>
  );
}

function FilaPermiso({ icono, titulo, texto }: { icono: "camara" | "volumen" | "imagen"; titulo: string; texto: string }) {
  return (
    <View style={{ flexDirection: "row", gap: espacio[3], alignItems: "flex-start" }}>
      <Icono nombre={icono} tamano={24} />
      <Texto style={{ flex: 1 }}>
        <Texto nivel="cuerpoFuerte">{titulo}</Texto> {texto}
      </Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  cajaIcono: { ...esquina.m, width: 96, height: 96, backgroundColor: claro.superficie2, alignItems: "center", justifyContent: "center" },
  carga: {
    ...esquina.m,
    minHeight: 200,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: color.neutro[400],
    alignItems: "center",
    justifyContent: "center",
    gap: espacio[2],
    padding: espacio[4],
  },
  selector: { minHeight: 64, borderRadius: 8, borderWidth: 1, borderColor: claro.lineaControl, paddingHorizontal: espacio[4], paddingVertical: espacio[2], flexDirection: "row", alignItems: "center", gap: espacio[2] },
  revision: { ...esquina.m, backgroundColor: claro.superficie, borderWidth: 1, borderColor: claro.linea, padding: espacio[4], gap: espacio[3] },
  cuadro: { width: 56, height: 100, borderRadius: 4, backgroundColor: claro.superficie2 },
});
