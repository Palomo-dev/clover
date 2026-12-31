/**
 * R27 con la API: la conversación se guarda en el servidor, las tarjetas salen de los datos de la rifa y nada cambia sin
 * confirmarlo viendo el antes y el después.
 */
import { formatearFecha, formatearHora, formatearPorcentaje, validarArchivo } from "@clover/datos-rifadores";
import * as Clipboard from "expo-clipboard";
import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { ScrollView, View, type ScrollViewInstance } from "react-native";
import { adjuntoDe, useAdjuntos, type Adjunto } from "@/datos/adjuntos";
import { useCarga } from "@/datos/repositorio";
import { leerBorradorVideo, useBorradorVideo } from "@/estado/borradorVideo";
import { Boton, BotonIcono, Campo, Dialogo, ErrorCarga, Fila, Grupo, Hoja, Icono, Lista, Pantalla, Tarjeta, Texto, Vacio, type NombreIcono } from "@/locales";
import { claro, espacio, margen } from "@/tema";
import { AntesDespues, Botones, HojaComoFunciona, HojaLeer, Leyendo, PreguntaPropia, Puntos, RespuestaAsistente, TablaDatos } from "@/flujos/f7/asistente";
import { AvisoAbajo, BarraEscritura, BurbujasEsqueleto, ChipsAsistente, LogoAsistente, MarcoHilo, useAviso } from "@/flujos/f7/chat";
import { PIE_ASISTENTE } from "@/flujos/f7/guion";
import { Bloque, type AccionesBloque, type RutaCrear } from "@/pantallas/asistente/bloques";
import { useConversacion, type Item, type Propuesta } from "@/pantallas/asistente/conversacion";
import { leerEscena, type Escena } from "@/pantallas/asistente/escena";
import { RespuestaMinimo } from "@/pantallas/asistente/minimo";
import { abrirArchivos, abrirGaleria } from "@/datos/selector";

const SOPORTE = { pathname: "/cuenta/historial", params: { segmento: "soporte" } } as const;
const MAX_ARCHIVO = 10 * 1024 * 1024;

const cabeceraDe = (onOpciones?: () => void) => ({
  titulo: "Asistente de Clover",
  subtitulo: "Inteligencia artificial",
  cerrar: () => (router.canGoBack() ? router.back() : router.replace("/mensajes")),
  inicio: <LogoAsistente tamano={40} />,
  acciones: onOpciones ? <BotonIcono relleno icono="mas-opciones" etiqueta="Más opciones del asistente" onPress={onOpciones} /> : undefined,
});

export function AsistenteServidor() {
  const { contexto, rifa: rifaId } = useLocalSearchParams<{ contexto?: string; rifa?: string }>();
  const video = contexto === "video";
  const carga = useCarga((r) => leerEscena(r, { video, ...(rifaId ? { rifaId } : {}) }), [video, rifaId]);
  if (carga.estado === "listo") return <Charla e={carga.datos} video={video} />;
  return (
    <Pantalla cabecera={cabeceraDe()}>
      {carga.estado === "error" ? <ErrorCarga titulo="No pudimos abrir el asistente" mensaje="Revisa tu conexión y vuelve a intentar." onReintentar={carga.reintentar} /> : <BurbujasEsqueleto />}
    </Pantalla>
  );
}

interface Idea {
  icono: NombreIcono;
  /** En la primera vista; sin él, solo sale como atajo. */
  texto?: string;
  chip: string;
  clave: string;
  pregunta: string;
}

function ideasDe(e: Escena, video: boolean): Idea[] {
  if (video)
    return [
      { icono: "editar", texto: "Un guion de 30 segundos", chip: "Un guion de 30 segundos", clave: "guion", pregunta: "Hazme un guion de 30 segundos" },
      { icono: "mensajes", texto: "Escribir los subtítulos", chip: "Escribir los subtítulos", clave: "subtitulos", pregunta: "Ponle subtítulos a mi video" },
      { icono: "check", texto: "Revisar antes de enviar", chip: "Revisar antes de enviar", clave: "revision", pregunta: "Revisa mi video antes de enviarlo" },
    ];
  // Con la rifa ya enviada no hay nada que llenar: sirve lo que ayuda a venderla.
  if (e.rifa && !e.borrador)
    return [
      { icono: "compartir", texto: "Escribe un texto para compartirla", chip: "Un texto para compartir", clave: "compartir", pregunta: "Escribe un texto para compartir mi rifa" },
      { icono: "video", texto: "Haz el guion de un video", chip: "Un guion de 30 segundos", clave: "guion", pregunta: "Hazme un guion de 30 segundos" },
      { icono: "documento", texto: "¿Qué garantías tiene?", chip: "Sus garantías", clave: "garantias", pregunta: "¿Qué garantías tiene mi rifa?" },
    ];
  // El porcentaje de las reglas es el de una rifa nueva; una que ya se vende puede tener otro.
  const pct = e.borrador || !e.rifa ? formatearPorcentaje(e.porcentajeMinimo) : null;
  const regla = pct ? `¿Cómo funciona la regla del ${pct}?` : "¿Cómo funciona la regla del premio mínimo?";
  return [
    { icono: "check", texto: "¿Qué me falta para enviarla?", chip: "Qué me falta", clave: "pendientes", pregunta: "¿Qué me falta para enviarla a revisión?" },
    { icono: "editar", texto: "Ayúdame con la descripción", chip: "Mejorar la descripción", clave: "descripcion", pregunta: "Ayúdame a mejorar la descripción" },
    { icono: "factura", texto: "Lee mi factura", chip: "Leer mi factura", clave: "factura", pregunta: "" },
    { icono: "info", texto: pct ? regla : "¿Cuánto debe valer el premio?", chip: `La regla del ${pct ?? "premio"}`, clave: "regla", pregunta: regla },
    { icono: "boleto", chip: "Poner una compra mínima", clave: "minimo", pregunta: "¿Me conviene poner un mínimo?" },
  ];
}

function Charla({ e, video }: { e: Escena; video: boolean }) {
  const scroll = useRef<ScrollViewInstance>(null);
  const yPregunta = useRef(0);
  const [texto, setTexto] = useState("");
  const [hoja, setHoja] = useState<"opciones" | "leer" | "texto" | "como" | "guardadas" | "borrar" | null>(null);
  /** El que se está armando en «Nuevo video»: la ayuda es sobre ese. */
  const { b: enCurso } = useBorradorVideo();
  const haciendo = video && (enCurso.archivo !== null || Boolean(enCurso.texto.trim()));
  const [porRevisar, setPorRevisar] = useState((haciendo ? enCurso.texto : e.video?.texto) ?? "");
  const [propuesta, setPropuesta] = useState<Propuesta | null>(null);
  const { aviso, mostrar, cerrar } = useAviso();
  const c = useConversacion(e, (t) => mostrar(t, { icono: "alerta" }));
  const fotos = useAdjuntos("evidencia_foto");
  const ideas = ideasDe(e, video);

  const elegir = (i: Idea) => {
    if (i.clave === "factura") return setHoja("leer");
    if (i.clave === "subtitulos") {
      const a = enCurso.archivo;
      if (haciendo && a?.uri) return c.leer({ uri: a.uri, nombre: a.nombre, tipo: a.tipo ?? null, bytes: a.bytes ?? 1, esVideo: true });
      return void elegirVideo();
    }
    if (i.clave === "revision") return setHoja("texto");
    if (i.clave === "pendientes" && !e.borrador) return c.contestarAqui(i.pregunta, "sin-borrador");
    c.preguntar(i.pregunta);
  };
  /** El asistente escribe lo que se oye en el video, así que necesita el archivo. */
  const elegirVideo = async () => {
    try {
      const r = await abrirGaleria({ mediaTypes: ["videos"], quality: 1 });
      const a = r.canceled ? undefined : r.assets[0];
      if (!a) return;
      const elegido = adjuntoDe(a);
      const archivo = { ...elegido, nombre: a.fileName ?? "video.mp4" };
      const mal = validarArchivo("video_contenido", { nombre: archivo.nombre, ...(archivo.tipo ? { tipo: archivo.tipo } : {}), tamano: archivo.bytes });
      if (mal) mostrar(mal.mensaje, { icono: "alerta" });
      else c.leer({ ...archivo, esVideo: true });
    } catch {
      mostrar("No pudimos abrir tus videos. Vuelve a intentar.", { icono: "alerta" });
    }
  };
  const leer = async (de: "camara" | "galeria" | "archivo") => {
    let archivo: Adjunto | undefined;
    if (de === "archivo") {
      const r = await abrirArchivos({ type: ["application/pdf", "image/jpeg", "image/png"] }).catch(() => null);
      const a = r && !r.canceled ? r.assets[0] : undefined;
      if (a) archivo = { uri: a.uri, nombre: a.name, tipo: a.mimeType ?? null, bytes: a.size ?? 1 };
    } else [archivo] = await (de === "camara" ? fotos.tomar() : fotos.elegir());
    setHoja(null);
    if (!archivo) return;
    if (archivo.bytes > MAX_ARCHIVO) return mostrar("Ese archivo pesa más de 10 MB. Elige otro.", { icono: "alerta" });
    c.leer(archivo);
  };
  const acciones: AccionesBloque = {
    onProponer: setPropuesta,
    onPreguntar: c.preguntar,
    onCopiar: (t, dicho = "Copiaste el texto.") => void Clipboard.setStringAsync(t).then(() => mostrar(dicho)),
    onOtroArchivo: () => setHoja("leer"),
    // Si «crear» ya está abierto detrás, vuelve a él en vez de abrir otro encima.
    onCrear: (ruta: RutaCrear) => router.dismissTo(ruta),
  };

  const pieza = (it: Item) => {
    switch (it.k) {
      case "propia":
        return <PreguntaPropia texto={it.texto} hora={it.hora} adjunto={it.archivo ? { icono: it.archivo.esVideo ? "video" : /\.pdf$/i.test(it.archivo.nombre) ? "factura" : "imagen", texto: it.archivo.nombre } : undefined} error={it.error} onReintentar={() => c.reintentar(it)} />;
      case "mensaje":
        return (
          <RespuestaAsistente texto={it.mensaje.texto} equipo={it.mensaje.autor === "equipo"}>
            {it.mensaje.bloques.map((b, i) => (
              <Bloque key={i} b={b} e={e} c={c} {...acciones} />
            ))}
            {/soporte/i.test(it.mensaje.texto) && !it.mensaje.bloques.length ? (
              <Botones>
                <Boton compacto texto="Escribir a Soporte" onPress={() => router.push(SOPORTE)} />
              </Botones>
            ) : null}
          </RespuestaAsistente>
        );
      case "aplicada":
        return (
          <RespuestaAsistente texto={it.texto}>
            <Botones>
              <Boton compacto texto={it.que === "descripcion" ? "Ver el premio" : "Ver las evidencias"} onPress={() => acciones.onCrear(it.que === "descripcion" ? "/crear-rifa/premio" : "/crear-rifa/evidencias")} />
              {it.puedeDeshacer && !c.deshecha(it.accionId) ? <Boton compacto variante="secundario" texto="Deshacer" cargando={c.ocupado} onPress={() => void c.deshacer(it.accionId)} /> : null}
            </Botones>
          </RespuestaAsistente>
        );
      case "local":
        return it.que === "minimo" ? (
          <RespuestaMinimo precio={e.precio ?? (e.borrador ? undefined : e.rifa?.precio)} topes={e.topes} hayBorrador={Boolean(e.borrador)} onNumeros={() => acciones.onCrear("/crear-rifa/numeros")} />
        ) : (
          <RespuestaAsistente texto="No tienes una rifa a medio armar. Si empiezas una, te digo qué le falta para enviarla.">
            <Botones>
              <Boton compacto texto="Crear una rifa" onPress={() => acciones.onCrear("/crear-rifa/premio")} />
            </Botones>
          </RespuestaAsistente>
        );
      case "texto":
        return <RespuestaAsistente texto={it.texto} />;
      case "espera":
        return (
          <RespuestaAsistente texto="Escribiendo una respuesta…">
            <Puntos />
          </RespuestaAsistente>
        );
      case "leyendo":
        return (
          <RespuestaAsistente texto="Leyendo tu factura…">
            <Leyendo />
          </RespuestaAsistente>
        );
      case "oyendo":
        return (
          <RespuestaAsistente texto="Escuchando tu video…">
            <Leyendo etiqueta="Escuchando tu video" texto="Mientras más largo, más tarda." />
          </RespuestaAsistente>
        );
    }
  };

  const ultimo = c.items.at(-1);
  // Los atajos se quedan mientras contesta: si se fueran y volvieran, el chat subiría y bajaría.
  const conAtajos = ultimo && !(ultimo.k === "propia" && ultimo.error === true);
  const enPantalla = ultimo?.k === "mensaje" ? ultimo.mensaje.bloques[0]?.tipo : undefined;
  const chips = ideas.filter((i) => !(video && i.clave === enPantalla)).map((i) => ({ texto: i.chip, clave: i.clave }));
  const ultimaPregunta = c.items.findLast((i) => i.k === "propia")?.id;
  const deQue: { icono: NombreIcono; texto: string; ir: () => void } | null = video
    ? { icono: "reproducir", texto: `Video: ${(haciendo ? enCurso.texto.split(/[.!?\n]/)[0]?.trim() : e.video?.titulo) || e.titulo}`, ir: () => (e.video && !haciendo ? router.push({ pathname: "/videos/[id]", params: { id: e.video.id } }) : router.dismissTo("/videos/subir")) }
    : e.avance
      ? { icono: "rifas", texto: `Creando: ${e.titulo} · Paso\u00a0${e.avance.numero}\u00a0de\u00a0${e.avance.total}`, ir: () => e.avance && router.dismissTo(e.avance.ruta) }
      : e.rifa
        ? { icono: "rifas", texto: `Tu rifa: ${e.titulo}`, ir: () => e.rifa && router.push({ pathname: "/rifa/[id]/panel", params: { id: e.rifa.id } }) }
        : null;
  /** Una respuesta se lee desde su pregunta; lo que se aplicó o se deshizo queda al final. */
  const alCrecer = () => {
    if (ultimo?.k === "aplicada" || ultimo?.k === "texto") scroll.current?.scrollToEnd({ animated: true });
    else if (ultimaPregunta) scroll.current?.scrollTo({ y: Math.max(0, yPregunta.current - espacio[3]), animated: true });
  };
  const ir = (accion: () => void) => () => {
    setHoja(null);
    accion();
  };

  return (
    <Pantalla fija cabecera={cabeceraDe(() => setHoja("opciones"))}>
      <MarcoHilo
        aviso={(abajo) => <AvisoAbajo aviso={aviso} onCerrar={cerrar} abajo={abajo} />}
        pie={
          <BarraEscritura
            valor={texto}
            onCambio={setTexto}
            onEnviar={() => {
              if (c.esperando) return;
              c.preguntar(texto);
              setTexto("");
            }}
            marcador="Pregunta lo que quieras"
            onAdjuntar={() => (video ? void elegirVideo() : setHoja("leer"))}
            arriba={conAtajos && !texto ? <ChipsAsistente opciones={chips} onElegir={(k) => (c.esperando ? undefined : ideas.filter((i) => i.clave === k).forEach(elegir))} /> : null}
            abajo={PIE_ASISTENTE}
          />
        }
      >
        {(hueco) => (
          <ScrollView
            ref={scroll}
            style={{ flex: 1 }}
            onContentSizeChange={alCrecer}
            contentContainerStyle={{ paddingHorizontal: margen, paddingTop: 10, gap: 22 }}
            keyboardShouldPersistTaps="handled"
          >
            {deQue ? (
              <Tarjeta onPress={deQue.ir} etiqueta={`${deQue.texto}. Ir ahí`} style={{ flexDirection: "row", alignItems: "center", paddingVertical: 12, paddingRight: 14 }}>
                <Icono nombre={deQue.icono} tamano={16} color={claro.textoSecundario} />
                <Texto nivel="pieFuerte" style={{ flex: 1, lineHeight: 19 }}>
                  {deQue.texto}
                </Texto>
                <Icono nombre="adelante" tamano={20} color={claro.textoTerciario} />
              </Tarjeta>
            ) : null}

            {c.items.length === 0 ? (
              <View style={{ gap: espacio[5], marginTop: espacio[5] }}>
                <LogoAsistente tamano={64} />
                <View style={{ gap: espacio[2] }}>
                  <Texto nivel="h1">{video ? "¿Te ayudo\ncon el video?" : "¿En qué te ayudo\ncon tu rifa?"}</Texto>
                  <Texto tono="secundario">
                    {video ? "Escribo un guion corto y los subtítulos, y lo reviso antes de que lo envíes." : "Reviso qué te falta, leo tu factura y te ayudo a escribir. Tú decides qué se cambia."}
                  </Texto>
                </View>
                <Grupo>
                  {ideas.map((i) => (i.texto ? <Fila key={i.clave} icono={i.icono} titulo={i.texto} onPress={() => elegir(i)} /> : null))}
                </Grupo>
              </View>
            ) : null}

            {c.items.map((it) => (
              <View
                key={it.id}
                accessibilityLiveRegion={it.id === ultimo?.id && it.k !== "propia" ? "polite" : "none"}
                onLayout={(ev) => {
                  if (it.id === ultimaPregunta) yPregunta.current = ev.nativeEvent.layout.y;
                }}
              >
                {pieza(it)}
              </View>
            ))}
            {/* Un bloque y no relleno: en web el relleno no avisa que cambió el alto y la respuesta quedaría detrás del campo. */}
            <View style={{ height: hueco - espacio[3] }} />
          </ScrollView>
        )}
      </MarcoHilo>

      <HojaPropuesta
        propuesta={propuesta}
        ocupado={c.ocupado}
        onCerrar={() => setPropuesta(null)}
        onAplicar={(p) => void c.aplicar(p).then(() => setPropuesta(null))}
      />
      <HojaLeer visible={hoja === "leer"} onCerrar={() => setHoja(null)} onElegir={(de) => void leer(de)} />
      <Hoja
        visible={hoja === "texto"}
        onCerrar={() => setHoja(null)}
        titulo="¿Qué texto reviso?"
        accion={
          <Boton
            bloque
            texto="Revisar"
            deshabilitado={!porRevisar.trim()}
            onPress={ir(() => {
              // El servidor revisa lo que va entre comillas.
              c.preguntar(`Revisa el texto de mi video: «${porRevisar.trim().replace(/[«»"“”]/g, "'").replace(/\s+/g, " ")}»`);
              setPorRevisar("");
            })}
          />
        }
      >
        <Campo etiqueta="Lo que dices o escribes en el video" value={porRevisar} onChangeText={setPorRevisar} multiline numberOfLines={5} maxLength={600} />
      </Hoja>
      <HojaComoFunciona visible={hoja === "como"} onCerrar={() => setHoja(null)} />
      <Hoja visible={hoja === "opciones"} onCerrar={() => setHoja(null)} titulo="Asistente de Clover">
        <Lista suelta>
          {c.items.length ? <Fila icono="mas" titulo="Nueva conversación" onPress={ir(() => void c.seguir())} /> : null}
          <Fila icono="historial" titulo="Conversaciones guardadas" onPress={() => setHoja("guardadas")} />
          <Fila icono="info" titulo="Cómo funciona" onPress={() => setHoja("como")} />
          <Fila icono="automatica" titulo="Respuestas automáticas" onPress={ir(() => router.push("/cuenta/respuestas-automaticas"))} />
          <Fila icono="perfil" titulo="Hablar con una persona" onPress={ir(() => router.push(SOPORTE))} />
          {c.items.length ? <Fila icono="eliminar" titulo="Borrar la conversación" onPress={() => setHoja("borrar")} /> : null}
        </Lista>
      </Hoja>
      <Hoja visible={hoja === "guardadas"} onCerrar={() => setHoja(null)} titulo="Conversaciones guardadas">
        {hoja === "guardadas" ? <Guardadas onAbrir={(id) => void c.seguir(id).then((bien) => bien && setHoja(null))} /> : null}
      </Hoja>
      <Dialogo
        visible={hoja === "borrar"}
        titulo="¿Borrar esta conversación?"
        texto="Se borran las preguntas y las respuestas. Los cambios que ya aplicaste en tu rifa se quedan."
        confirmar={{ texto: "Borrar", peligro: true, onPress: ir(() => void c.borrar()) }}
        cancelar={{ texto: "Cancelar", onPress: () => setHoja(null) }}
      />
      {fotos.dialogo}
    </Pantalla>
  );
}

const TITULO: Record<Propuesta["tipo"], string> = { sugerencia: "¿Cambiar la descripción?", factura: "¿Llenar las evidencias?", guion: "¿Ponerlo como texto del video?" };

/** El antes y el después de un cambio: solo desde aquí se aplica. */
function HojaPropuesta({ propuesta: p, ocupado, onCerrar, onAplicar }: { propuesta: Propuesta | null; ocupado: boolean; onCerrar: () => void; onAplicar: (p: Propuesta) => void }) {
  return (
    <Hoja
      visible={p !== null}
      bloqueada={ocupado}
      onCerrar={onCerrar}
      titulo={p ? TITULO[p.tipo] : ""}
      accion={
        <View style={{ gap: espacio[3] }}>
          <Boton bloque variante="compra" texto={p?.tipo === "factura" ? "Llenar evidencias" : "Aplicar el cambio"} cargando={ocupado} onPress={() => p && onAplicar(p)} />
          <Boton bloque variante="secundario" texto={p?.tipo === "sugerencia" ? "Dejarla como está" : "Cancelar"} deshabilitado={ocupado} onPress={onCerrar} />
        </View>
      }
    >
      {p?.tipo === "sugerencia" && p.cambio ? <AntesDespues antes={p.cambio.antes} despues={p.cambio.despues} /> : null}
      {p?.tipo === "guion" ? <AntesDespues antes={leerBorradorVideo().texto.trim() || undefined} despues={p.resumen} /> : null}
      {p?.tipo === "factura" ? (
        <>
          <TablaDatos suelta datos={p.cambios} />
          <Texto nivel="pie" tono="secundario">
            Compara los datos con los del premio antes de enviar. Clover los revisa.
          </Texto>
        </>
      ) : null}
    </Hoja>
  );
}

function Guardadas({ onAbrir }: { onAbrir: (id: string) => void }) {
  const carga = useCarga((r) => r.listarCharlasAsistente());
  if (carga.estado === "error") return <ErrorCarga titulo="No pudimos traerlas" mensaje="Revisa tu conexión y vuelve a intentar." onReintentar={carga.reintentar} />;
  if (carga.estado !== "listo") return <Texto tono="secundario">Buscando tus conversaciones…</Texto>;
  if (!carga.datos.length) return <Vacio icono="mensajes" titulo="Aún no hay conversaciones" texto="Cuando le preguntes algo al asistente, queda guardado aquí." />;
  return (
    <Lista suelta>
      {carga.datos.map((x) => (
        <Fila key={x.id} titulo={x.titulo} detalle={`${formatearFecha(x.actividad)}, ${formatearHora(x.actividad)}`} onPress={() => onAbrir(x.id)} />
      ))}
    </Lista>
  );
}
