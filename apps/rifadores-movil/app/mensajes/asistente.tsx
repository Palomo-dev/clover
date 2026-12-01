/**
 * R27 · Asistente del rifador. Conversación guionizada, siempre marcada «Asistente de Clover ·
 * Inteligencia artificial»; todo lo que cambia algo pide confirmación con antes y después.
 * `?contexto=rifa|video`. `?variante=` (rifa) regla · descripcion · confirmar-descripcion ·
 * aplicado · factura · confirmar-factura · pendientes · escribiendo · leyendo · no-lee · fuera ·
 * no-sabe · error · borrar · como-funciona; (video) guion · confirmar-guion · subtitulos ·
 * confirmar-subtitulos · revision.
 */
import * as Clipboard from "expo-clipboard";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatearCantidad, formatearPesos, formatearPorcentaje, simular, type ReglasRifa, type Rifa } from "@clover/datos-rifadores";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { Boton, BotonIcono, Chip, ErrorCarga, Hoja, Icono, Pantalla, Texto } from "@/locales";
import { claro, color, esquina, espacio, margen } from "@/tema";
import { Adjunto, BloqueGuion, BloqueSubtitulos, DatosDetectados, Escribiendo, ListaPendientes, TarjetaCalculo, TarjetaSugerencia } from "@/flujos/f7/asistente";
import { BurbujaAsistente, BurbujasEsqueleto, Compositor, SeparadorFecha } from "@/flujos/f7/chat";
import { AvisoBreve, Dialogo, FilaAccion, HojaAntesDespues, LineasEsqueleto, useAvisoBreve } from "@/flujos/f7/comun";
import { DESCRIPCION_ANTES, DESCRIPCION_SUGERIDA, PIE_ASISTENTE, PRESENTACION_ASISTENTE, REVISION_PREVIA, TEXTO_VIDEO_AGREGADO, TEXTO_VIDEO_ANTES } from "@/flujos/f7/guion";
import { ListaChequeo } from "@/flujos/f7/video";

/** «$ 36.000.000» sin partir entre líneas. */
const sinCorte = (t: string) => t.replace(/ /g, " ");

type Clave =
  | "regla"
  | "descripcion"
  | "otra-descripcion"
  | "aplicado"
  | "deshecho"
  | "factura"
  | "pendientes"
  | "guion"
  | "subtitulos"
  | "revision"
  | "fuera"
  | "no-sabe"
  | "no-lee"
  | "texto"
  | "escribiendo"
  | "leyendo";

type Item =
  | { id: string; de: "yo"; texto: string; hora: string; adjunto?: { icono: "factura" | "video"; texto: string }; error?: boolean }
  | { id: string; de: "asistente"; clave: Clave; hora: string; texto?: string };

interface Intencion {
  yo: string;
  clave: Clave;
  hora: string;
  adjunto?: { icono: "factura" | "video"; texto: string };
  espera?: "escribiendo" | "leyendo";
}

const INTENCIONES: Record<string, Intencion> = {
  regla: { yo: "Explícame la regla del 40 %.", clave: "regla", hora: "09:31" },
  descripcion: { yo: "Redacta la descripción.", clave: "descripcion", hora: "09:33" },
  factura: { yo: "", clave: "factura", hora: "09:35", adjunto: { icono: "factura", texto: "factura-mt03.pdf · 1 página · 820 KB" }, espera: "leyendo" },
  pendientes: { yo: "¿Qué me falta?", clave: "pendientes", hora: "09:37" },
  guion: { yo: "Hazme un guion de 30 segundos para un video de la moto.", clave: "guion", hora: "09:36" },
  subtitulos: { yo: "Hazle subtítulos.", clave: "subtitulos", hora: "09:38", adjunto: { icono: "video", texto: "prueba-manejo.mp4 · 00:28" } },
  revision: { yo: "Revisa mi video antes de enviarlo.", clave: "revision", hora: "09:39" },
  fuera: { yo: "Escribe algo para que compren rápido, que diga que quedan poquitos.", clave: "fuera", hora: "09:39" },
  "no-sabe": { yo: "¿Cuánto me cobran de impuestos por el premio?", clave: "no-sabe", hora: "09:39" },
};

const CHIPS_RIFA: [string, string][] = [
  ["Explícame la regla del 40 %", "regla"],
  ["Redacta la descripción", "descripcion"],
  ["Lee mi factura", "factura"],
  ["¿Qué me falta?", "pendientes"],
];
const CHIPS_VIDEO: [string, string][] = [
  ["Guion para un video", "guion"],
  ["Subtítulos para mi video", "subtitulos"],
  ["Revisa mi video", "revision"],
];

const PRESETS: Record<string, string[]> = {
  regla: ["regla"],
  descripcion: ["regla", "descripcion"],
  "confirmar-descripcion": ["regla", "descripcion"],
  aplicado: ["regla", "descripcion", "+aplicado"],
  factura: ["factura"],
  "confirmar-factura": ["factura"],
  pendientes: ["factura", "pendientes"],
  fuera: ["fuera"],
  "no-sabe": ["no-sabe"],
  guion: ["guion"],
  "confirmar-guion": ["guion"],
  subtitulos: ["guion", "subtitulos"],
  "confirmar-subtitulos": ["guion", "subtitulos"],
  revision: ["revision"],
};

function itemsDe(variante: string): Item[] {
  const items: Item[] = [];
  for (const k of PRESETS[variante] ?? []) {
    if (k.startsWith("+")) {
      items.push({ id: k, de: "asistente", clave: k.slice(1) as Clave, hora: "09:34" });
      continue;
    }
    const i = INTENCIONES[k];
    if (!i) continue;
    items.push({ id: `${k}-yo`, de: "yo", texto: i.yo, hora: i.hora, adjunto: i.adjunto });
    items.push({ id: `${k}-as`, de: "asistente", clave: i.clave, hora: i.hora });
  }
  if (variante === "escribiendo" || variante === "leyendo" || variante === "no-lee") {
    const i = INTENCIONES[variante === "escribiendo" ? "regla" : "factura"] ?? { yo: "", clave: "texto" as Clave, hora: "" };
    items.push({ id: "e-yo", de: "yo", texto: i.yo, hora: "09:41", adjunto: i.adjunto });
    items.push({ id: "e-as", de: "asistente", clave: variante === "no-lee" ? "no-lee" : (variante as Clave), hora: "" });
  }
  if (variante === "error") items.push({ id: "x", de: "yo", texto: "¿Qué me falta?", hora: "09:41", error: true });
  return items;
}

function claveDeTexto(t: string, video: boolean): string | null {
  const x = t.toLowerCase();
  if (/poquitos|pocos|compren r[aá]pido/.test(x)) return "fuera";
  if (/40|regla/.test(x)) return "regla";
  if (/descripci/.test(x)) return "descripcion";
  if (/factura/.test(x)) return "factura";
  if (/falta/.test(x)) return "pendientes";
  if (/guion/.test(x)) return "guion";
  if (/subt[ií]tulo/.test(x)) return "subtitulos";
  if (/revisa/.test(x)) return video ? "revision" : "pendientes";
  if (/impuesto|retenci|devoluci|soporte/.test(x)) return "no-sabe";
  return null;
}

export default function Asistente() {
  const { contexto = "rifa", variante = "" } = useLocalSearchParams<{ contexto?: string; variante?: string }>();
  const carga = useCarga(async (r) => ({ rifa: await r.obtenerRifa("RF-00142"), reglas: await r.obtenerReglas() }));
  if (carga.estado === "error") {
    return (
      <Pantalla cabecera={{ titulo: "Asistente de Clover", subtitulo: "Inteligencia artificial" }}>
        <ErrorCarga onReintentar={carga.reintentar} />
      </Pantalla>
    );
  }
  if (carga.estado === "cargando") {
    return (
      <Pantalla fija cabecera={{ titulo: "Asistente de Clover", subtitulo: "Inteligencia artificial" }}>
        <View style={{ padding: margen }}>
          <BurbujasEsqueleto />
        </View>
      </Pantalla>
    );
  }
  return <Conversacion key={`${contexto}-${variante}`} video={contexto === "video"} variante={variante} rifa={carga.datos.rifa} reglas={carga.datos.reglas} />;
}

function Conversacion({ video, variante, rifa, reglas }: { video: boolean; variante: string; rifa: Rifa; reglas: ReglasRifa }) {
  const repo = useRepositorio();
  const zona = useSafeAreaInsets();
  const scroll = useRef<ScrollViewInstance>(null);
  const secuencia = useRef(0);
  const [items, setItems] = useState<Item[]>(() => itemsDe(variante));
  const [borrador, setBorrador] = useState("");
  const [opciones, setOpciones] = useState(false);
  const [borrar, setBorrar] = useState(variante === "borrar");
  const [comoFunciona, setComoFunciona] = useState(variante === "como-funciona");
  const [hojaDescripcion, setHojaDescripcion] = useState(variante === "confirmar-descripcion");
  const [hojaFactura, setHojaFactura] = useState(variante === "confirmar-factura");
  const [hojaGuion, setHojaGuion] = useState(variante === "confirmar-guion");
  const [hojaSubtitulos, setHojaSubtitulos] = useState(variante === "confirmar-subtitulos");
  const toast = useAvisoBreve();
  const sim = simular({ boletos: rifa.boletos, precio: rifa.precio, valorPremio: rifa.premio.valor, porcentajes: reglas.porcentajes });
  const pct = reglas.porcentajes.premioMinimo.valor;
  /** Los textos del diseño dicen «40 %»; el porcentaje sale de las reglas del repositorio. */
  const conPct = (t: string) => t.replace("40 %", formatearPorcentaje(pct));
  const subido = simular({ boletos: rifa.boletos, precio: rifa.precio + 10_000, valorPremio: rifa.premio.valor, porcentajes: reglas.porcentajes });

  useEffect(() => {
    const t = setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 60);
    return () => clearTimeout(t);
  }, [items.length]);

  const preguntar = (clave: string, textoLibre?: string) => {
    const i = INTENCIONES[clave];
    const id = `p${++secuencia.current}`;
    const yo: Item = { id: `${id}-yo`, de: "yo", texto: textoLibre ?? i?.yo ?? "", hora: "09:41", adjunto: textoLibre ? undefined : i?.adjunto };
    const espera: Item = { id: `${id}-as`, de: "asistente", clave: i?.espera ?? "escribiendo", hora: "" };
    setItems((xs) => [...xs, yo, espera]);
    setTimeout(
      () => setItems((xs) => xs.map((x) => (x.id === espera.id ? { ...espera, clave: i?.clave ?? "texto", hora: "09:41" } : x))),
      i?.espera === "leyendo" ? 1600 : 900,
    );
  };

  const enviarLibre = async () => {
    const t = borrador.trim();
    if (!t) return;
    setBorrador("");
    const clave = claveDeTexto(t, video);
    if (clave) return preguntar(clave, t);
    const id = `p${++secuencia.current}`;
    setItems((xs) => [...xs, { id: `${id}-yo`, de: "yo", texto: t, hora: "09:41" }, { id: `${id}-as`, de: "asistente", clave: "escribiendo", hora: "" }]);
    try {
      const m = await repo.preguntarAsistente(t);
      setItems((xs) => xs.map((x) => (x.id === `${id}-as` ? { id: x.id, de: "asistente", clave: "texto", texto: m.texto, hora: "09:41" } : x)));
    } catch {
      setItems((xs) => xs.filter((x) => x.id !== `${id}-as`).map((x) => (x.id === `${id}-yo` ? { ...x, error: true } as Item : x)));
    }
  };

  const aplicarDescripcion = async () => {
    setHojaDescripcion(false);
    const b = await repo.obtenerBorrador().catch(() => null);
    if (b) await repo.guardarBorrador({ ...b, premio: { ...b.premio, descripcion: DESCRIPCION_SUGERIDA } }).catch(() => undefined);
    setItems((xs) => [...xs, { id: `ap${++secuencia.current}`, de: "asistente", clave: "aplicado", hora: "09:41" }]);
    toast.mostrar("Cambiamos la descripción.", () => {
      if (b) void repo.guardarBorrador(b).catch(() => undefined);
      setItems((xs) => [...xs, { id: `dh${++secuencia.current}`, de: "asistente", clave: "deshecho", hora: "09:41" }]);
      toast.mostrar("Volvimos a la descripción anterior.");
    });
  };

  const contenido = (it: Extract<Item, { de: "asistente" }>) => {
    switch (it.clave) {
      case "escribiendo":
        return (
          <BurbujaAsistente pie="Escribiendo…">
            <Escribiendo />
          </BurbujaAsistente>
        );
      case "leyendo":
        return (
          <BurbujaAsistente pie="Leyendo factura-mt03.pdf…">
            <LineasEsqueleto lineas={3} />
          </BurbujaAsistente>
        );
      case "no-lee":
        return <BurbujaAsistente hora="09:41"><Texto>No pude leer este archivo. Sube una foto nítida o un PDF de la factura, de máximo 10 MB.</Texto></BurbujaAsistente>;
      case "regla":
        return (
          <BurbujaAsistente hora={it.hora} ancha>
            <Texto>El premio debe valer al menos el {formatearPorcentaje(pct)} del total de boletos emitidos. Así queda tu rifa:</Texto>
            <TarjetaCalculo
              filas={[
                ["Boletos", formatearCantidad(rifa.boletos)],
                ["Precio del boleto", formatearPesos(rifa.precio)],
                ["Total emitido", formatearPesos(sim.totalEmitido)],
                [`Premio mínimo (${formatearPorcentaje(pct)})`, formatearPesos(sim.premioMinimo)],
                ["Tu premio", formatearPesos(rifa.premio.valor)],
              ]}
              conclusion={!sim.cumplePremioMinimo ? "No cumples el mínimo." : rifa.premio.valor === sim.premioMinimo ? "Cumples, justo en el mínimo." : "Cumples el mínimo."}
            />
            <Texto>
              Si subes el precio a <Texto mono>{sinCorte(formatearPesos(rifa.precio + 10_000))}</Texto>, el premio tendría que valer al menos <Texto mono>{sinCorte(formatearPesos(subido.premioMinimo))}</Texto>. Es una regla legal: si no se cumple, no se puede enviar la rifa a revisión.
            </Texto>
          </BurbujaAsistente>
        );
      case "descripcion":
      case "otra-descripcion":
        return (
          <BurbujaAsistente hora={it.hora} ancha>
            <Texto>{it.clave === "descripcion" ? "Esta es una propuesta con los datos de tu rifa. Revísala:" : "Otra versión, más corta:"}</Texto>
            <TarjetaSugerencia
              titulo="Sugerencia · Descripción del premio"
              texto={
                it.clave === "descripcion"
                  ? DESCRIPCION_SUGERIDA
                  : "Yamaha MT-03 2027 nueva, 0 kilómetros, con factura a nombre de Motos del Valle S.A.S. Se entrega matriculada y con SOAT en nuestra sede de Cali. Valor: $ 32.000.000."
              }
            />
            <Boton texto="Aplicar a la descripción" onPress={() => setHojaDescripcion(true)} bloque />
            <View style={{ flexDirection: "row", gap: espacio[2] }}>
              <Boton texto="Otra versión" variante="texto" onPress={() => setItems((xs) => [...xs, { id: `ov${++secuencia.current}`, de: "asistente", clave: "otra-descripcion", hora: "09:41" }])} />
              <Boton
                texto="Copiar"
                variante="texto"
                onPress={() => {
                  void Clipboard.setStringAsync(DESCRIPCION_SUGERIDA);
                  toast.mostrar("Copiamos la descripción.");
                }}
              />
            </View>
          </BurbujaAsistente>
        );
      case "aplicado":
        return <BurbujaAsistente hora={it.hora}><Texto>Listo. Cambié la descripción del premio.</Texto></BurbujaAsistente>;
      case "deshecho":
        return <BurbujaAsistente hora={it.hora}><Texto>Volví a la descripción anterior.</Texto></BurbujaAsistente>;
      case "factura":
        return (
          <BurbujaAsistente hora={it.hora} ancha>
            <Texto>Leí la factura. Confirma que estos datos estén bien antes de usarlos:</Texto>
            <DatosDetectados />
            <Texto>No pude leer bien el serial ni el número de motor: esa parte de la foto está borrosa. Compáralos con la moto o sube una foto más nítida.</Texto>
            <Boton texto="Usar estos datos" onPress={() => setHojaFactura(true)} bloque />
            <Boton texto="Corregir un dato" variante="secundario" onPress={() => router.push("/crear-rifa/evidencias")} bloque />
            <Boton texto="Subir otra foto" variante="texto" onPress={() => preguntar("factura")} />
          </BurbujaAsistente>
        );
      case "pendientes":
        return (
          <BurbujaAsistente hora={it.hora} ancha>
            <Texto>
              Llevas <Texto mono>4</Texto> de <Texto mono>7</Texto>. Esto es lo que falta para enviar la rifa a revisión:
            </Texto>
            <ListaPendientes onIr={(ruta) => router.push(ruta as Parameters<typeof router.push>[0])} />
            <Texto nivel="pie" tono="secundario">
              Al final pagas por adelantado <Texto nivel="pie" mono tono="secundario">{formatearPesos(sim.adelanto.total)}</Texto> en derechos, comisión y póliza. Porcentajes de ejemplo. Los valores finales los confirma Clover.
            </Texto>
          </BurbujaAsistente>
        );
      case "guion":
        return (
          <BurbujaAsistente hora={it.hora} ancha>
            <Texto>Este guion cumple las reglas de contenido. Grábalo en vertical, con buena luz y sin dinero en cámara.</Texto>
            <BloqueGuion />
            <Boton texto="Usar este guion en un video" onPress={() => setHojaGuion(true)} bloque />
            <View style={{ flexDirection: "row", gap: espacio[2] }}>
              <Boton
                texto="Copiar guion"
                variante="texto"
                onPress={() => {
                  void Clipboard.setStringAsync(`${TEXTO_VIDEO_ANTES}${TEXTO_VIDEO_AGREGADO}`);
                  toast.mostrar("Copiamos el guion.");
                }}
              />
              <Boton texto="Otra versión" variante="texto" onPress={() => preguntar("guion")} />
            </View>
          </BurbujaAsistente>
        );
      case "subtitulos":
        return (
          <BurbujaAsistente hora={it.hora} ancha>
            <Texto>Escuché tu video. Estos son los subtítulos:</Texto>
            <BloqueSubtitulos />
            <Texto>
              Ojo: en el <Texto mono>00:21</Texto> dices “seguro te la llevas”. Es una promesa de ganar y el video puede ser rechazado. Te sugiero grabar de nuevo ese tramo o cortarlo.
            </Texto>
            <Boton texto="Agregar subtítulos al video" onPress={() => setHojaSubtitulos(true)} bloque />
            <Boton texto="Editar subtítulos" variante="texto" onPress={() => toast.mostrar("Puedes editar cada línea antes de agregarla.")} />
          </BurbujaAsistente>
        );
      case "revision":
        return (
          <BurbujaAsistente hora={it.hora} ancha>
            <Texto nivel="h3">Revisión previa: 2 cosas por revisar</Texto>
            <ListaChequeo filas={REVISION_PREVIA} />
            <Texto nivel="pie" tono="secundario">
              Esta revisión es una ayuda y puede equivocarse. La decisión final la toma una persona del equipo de Clover.
            </Texto>
            <Boton texto="Volver al video" variante="secundario" onPress={() => router.push("/videos/subir")} bloque />
          </BurbujaAsistente>
        );
      case "fuera":
        return (
          <BurbujaAsistente hora={it.hora}>
            <Texto>
              No puedo escribir que quedan pocos si no es exacto, ni presionar a comprar. Puedo ayudarte con un texto claro: “Quedan {formatearCantidad(rifa.boletos - rifa.vendidos)} boletos de {formatearCantidad(rifa.boletos)}. Sorteo el 15/01/2027.”
            </Texto>
            <Boton
              texto="Usar este texto"
              variante="secundario"
              onPress={() => setBorrador(`Quedan ${formatearCantidad(rifa.boletos - rifa.vendidos)} boletos de ${formatearCantidad(rifa.boletos)}. Sorteo el 15/01/2027.`)}
            />
          </BurbujaAsistente>
        );
      case "no-sabe":
        return (
          <BurbujaAsistente hora={it.hora}>
            <Texto>No tengo ese dato. Para eso escríbele a soporte de Clover desde Perfil.</Texto>
            <Boton texto="Ir a soporte" variante="texto" onPress={() => router.push("/cuenta/historial")} />
          </BurbujaAsistente>
        );
      default:
        return <BurbujaAsistente hora={it.hora}><Texto>{it.texto}</Texto></BurbujaAsistente>;
    }
  };

  return (
    <Pantalla
      fija
      cabecera={{
        titulo: "Asistente de Clover",
        subtitulo: "Inteligencia artificial",
        acciones: <BotonIcono icono="mas-opciones" etiqueta="Más opciones" onPress={() => setOpciones(true)} />,
      }}
    >
      <Pressable
        onPress={() => router.push(video ? "/videos/subir" : "/crear-rifa/evidencias")}
        accessibilityRole="button"
        accessibilityLabel={video ? `Nuevo video: ${rifa.titulo}` : `Creando: ${rifa.titulo}. Paso 4 de 6, Evidencias`}
        style={estilos.contexto}
      >
        <Icono nombre={video ? "video" : "premio"} tamano={20} />
        <View style={{ flex: 1 }}>
          <Texto nivel="pie" style={{ fontWeight: "600" }} numberOfLines={1}>
            {video ? `Nuevo video: ${rifa.titulo}` : `Creando: ${rifa.titulo}`}
          </Texto>
          {!video ? (
            <Texto nivel="pie" mono tono="secundario">
              Paso 4 de 6 · Evidencias
            </Texto>
          ) : null}
        </View>
        <Icono nombre="adelante" tamano={20} />
      </Pressable>

      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ padding: margen, gap: espacio[3] }} keyboardShouldPersistTaps="handled">
        <SeparadorFecha texto={video ? "Hoy · 30/11/2026" : "Hoy · 10/11/2026"} />
        <BurbujaAsistente hora="09:30">
          <Texto>{PRESENTACION_ASISTENTE}</Texto>
        </BurbujaAsistente>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espacio[2], paddingLeft: 40 }}>
          {(video ? CHIPS_VIDEO : CHIPS_RIFA).map(([t, k]) => (
            <Chip key={k} texto={conPct(t)} onPress={() => preguntar(k)} />
          ))}
        </View>
        {items.map((it) =>
          it.de === "yo" ? (
            <View key={it.id} style={{ alignItems: "flex-end", gap: espacio[1] }}>
              <View style={estilos.propia} accessible accessibilityLabel={`Tú: ${it.adjunto?.texto ?? ""} ${it.texto}`}>
                {it.adjunto ? <Adjunto icono={it.adjunto.icono} texto={it.adjunto.texto} /> : null}
                {it.texto ? <Texto tono="sobreTinta">{conPct(it.texto)}</Texto> : null}
                <Texto nivel="pie" mono tono="sobreTinta2" style={{ alignSelf: "flex-end" }}>
                  {it.hora}
                </Texto>
              </View>
              {it.error ? (
                <Pressable onPress={() => (setItems((xs) => xs.filter((x) => x.id !== it.id)), setBorrador(it.texto))} accessibilityRole="button" style={{ flexDirection: "row", gap: 4, alignItems: "center", minHeight: 32 }}>
                  <Icono nombre="alerta" tamano={16} color={claro.texto2} />
                  <Texto nivel="pie" tono="secundario">
                    No se envió. Toca para reintentar.
                  </Texto>
                </Pressable>
              ) : null}
            </View>
          ) : (
            <View key={it.id}>{contenido(it)}</View>
          ),
        )}
      </ScrollView>

      <Compositor
        valor={borrador}
        onCambiar={setBorrador}
        onEnviar={() => void enviarLibre()}
        placeholder="Pregúntale al asistente"
        onAdjuntar={() => preguntar(video ? "subtitulos" : "factura")}
        etiquetaAdjuntar="Adjuntar un archivo"
        inferior={zona.bottom}
        encima={
          <Texto nivel="pie" tono="secundario" style={{ paddingHorizontal: margen }}>
            {PIE_ASISTENTE}
          </Texto>
        }
      />

      <AvisoBreve
        texto={toast.aviso?.texto ?? ""}
        visible={Boolean(toast.aviso)}
        onCerrar={toast.cerrar}
        accion={toast.aviso?.deshacer ? "Deshacer" : undefined}
        onAccion={toast.aviso?.deshacer}
        abajo={120 + zona.bottom}
      />

      <HojaAntesDespues
        visible={hojaDescripcion}
        titulo="¿Cambiar la descripción del premio?"
        donde="Paso 1 · Premio · Descripción"
        antes={DESCRIPCION_ANTES}
        despues={DESCRIPCION_SUGERIDA}
        pie="Puedes editarla después en el paso Premio."
        onConfirmar={() => void aplicarDescripcion()}
        onCancelar={() => setHojaDescripcion(false)}
      />
      <HojaAntesDespues
        visible={hojaGuion}
        titulo="¿Poner el guion como texto del video?"
        antes=""
        despues={`${TEXTO_VIDEO_ANTES}${TEXTO_VIDEO_AGREGADO}`}
        pie="El guion completo queda en tus notas del video; el texto del video es el resumen."
        confirmar="Sí, usar"
        onConfirmar={() => (setHojaGuion(false), router.push({ pathname: "/videos/subir", params: { texto: `${TEXTO_VIDEO_ANTES}${TEXTO_VIDEO_AGREGADO}` } }))}
        onCancelar={() => setHojaGuion(false)}
      />
      <Hoja
        visible={hojaFactura}
        onCerrar={() => setHojaFactura(false)}
        titulo="¿Llenar el paso Evidencias con estos datos?"
        accion={
          <>
            <Boton texto="Sí, llenar" onPress={() => (setHojaFactura(false), toast.mostrar("Llenamos el paso Evidencias."))} bloque />
            <Boton texto="Cancelar" variante="secundario" onPress={() => setHojaFactura(false)} bloque />
          </>
        }
      >
        {[
          "Factura: factura-mt03.pdf",
          `Valor del premio en la factura: ${formatearPesos(rifa.premio.valor)}`,
          "Fecha de la factura: 05/11/2026",
          "Serial y número de motor: quedan vacíos para que los escribas tú.",
        ].map((t) => (
          <View key={t} style={{ flexDirection: "row", gap: espacio[2] }}>
            <Icono nombre="check" tamano={20} />
            <Texto style={{ flex: 1 }}>{t}</Texto>
          </View>
        ))}
        <Texto nivel="pie" tono="secundario">
          Nada se envía a revisión todavía.
        </Texto>
      </Hoja>
      <Hoja
        visible={hojaSubtitulos}
        onCerrar={() => setHojaSubtitulos(false)}
        titulo="¿Agregar estos subtítulos?"
        accion={
          <>
            <Boton texto="Sí, agregar" onPress={() => (setHojaSubtitulos(false), toast.mostrar("Agregamos los subtítulos."))} bloque />
            <Boton texto="Cancelar" variante="secundario" onPress={() => setHojaSubtitulos(false)} bloque />
          </>
        }
      >
        <Texto>Se sobreimprimen en “Prueba de manejo en Cali”. Puedes quitarlos antes de enviarlo a revisión.</Texto>
      </Hoja>

      <Hoja visible={opciones} onCerrar={() => setOpciones(false)} accion={<Boton texto="Cancelar" variante="secundario" onPress={() => setOpciones(false)} bloque />}>
        <FilaAccion icono="eliminar" texto="Borrar conversación" onPress={() => (setOpciones(false), setBorrar(true))} />
        <FilaAccion icono="info" texto="Cómo funciona el asistente" onPress={() => (setOpciones(false), setComoFunciona(true))} />
      </Hoja>
      <Hoja visible={comoFunciona} onCerrar={() => setComoFunciona(false)} titulo="Cómo funciona el asistente" accion={<Boton texto="Entendido" onPress={() => setComoFunciona(false)} bloque />}>
        <Texto>
          El Asistente de Clover es una inteligencia artificial. Lee los datos de tu rifa y los archivos que le envías para ayudarte. No ve tus datos bancarios. Puede equivocarse: todo lo que cambia algo te pide confirmación. Lo que hablas aquí lo puede revisar el equipo de Clover para mejorar el asistente.
        </Texto>
      </Hoja>
      <Dialogo
        visible={borrar}
        titulo="¿Borrar la conversación con el asistente?"
        texto="Se borra este historial. Lo que ya aplicaste a tu rifa no cambia."
        onCerrar={() => setBorrar(false)}
        botones={[
          { texto: "Cancelar", onPress: () => setBorrar(false) },
          { texto: "Borrar", principal: true, onPress: () => (setBorrar(false), setItems([])) },
        ]}
      />
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  contexto: { flexDirection: "row", alignItems: "center", gap: espacio[3], backgroundColor: claro.superficie, paddingHorizontal: margen, paddingVertical: espacio[2], minHeight: 56 },
  propia: { ...esquina.m, backgroundColor: color.tinta, maxWidth: "80%", paddingHorizontal: espacio[4], paddingVertical: espacio[3], gap: espacio[2] },
});
