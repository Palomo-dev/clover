/**
 * R27 · Asistente del rifador, siempre marcado como inteligencia artificial. Responde sobre la rifa o el video que está
 * abierto y nada cambia sin confirmarlo con el antes y el después. `?contexto=rifa|video`. `?variante=` (rifa) regla ·
 * descripcion · confirmar-descripcion · aplicado · factura · confirmar-factura · pendientes · escribiendo · leyendo ·
 * no-lee · fuera · no-sabe · error · borrar · como-funciona · menu · adjuntar; (video) guion ·
 * confirmar-guion · subtitulos · confirmar-subtitulos · revision.
 */
import * as Clipboard from "expo-clipboard";
import * as DocumentPicker from "expo-document-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState, type ReactNode } from "react";
import { ScrollView, View, type ScrollViewInstance } from "react-native";
import { formatearCantidad, formatearPesos, formatearPorcentaje, simular, type ReglasRifa, type Rifa } from "@clover/datos-rifadores";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { Boton, BotonIcono, CajaIcono, Dialogo, ErrorCarga, Fila, Grupo, Hoja, Icono, Lista, Pantalla, Tarjeta, Texto, type NombreIcono } from "@/locales";
import { claro, espacio, margen } from "@/tema";
import {
  AntesDespues,
  AvanceRifa,
  BloqueGuion,
  BloqueRegla,
  BloqueSubtitulos,
  Botones,
  Leyendo,
  ListaRevision,
  Parrafo,
  PreguntaPropia,
  Puntos,
  RespuestaAsistente,
  TablaDatos,
  TarjetaPropuesta,
} from "@/flujos/f7/asistente";
import { AvisoAbajo, BarraEscritura, BurbujasEsqueleto, ChipsAsistente, LogoAsistente, MarcoHilo, useAviso } from "@/flujos/f7/chat";
import {
  ARCHIVO_FACTURA,
  DESCRIPCION_ANTES,
  DESCRIPCION_SUGERIDA,
  FACTURA_LEIDA,
  OTRA_DESCRIPCION,
  PIE_ASISTENTE,
  REVISION_PREVIA,
  TEXTO_VIDEO_AGREGADO,
  TEXTO_VIDEO_ANTES,
  VIDEOS_F7,
} from "@/flujos/f7/guion";
import { AsistenteServidor } from "@/flujos/f7/AsistenteServidor";
import { tomarFoto } from "@/flujos/f7/menus";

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
  | "texto-claro"
  | "no-sabe"
  | "no-lee"
  | "texto"
  | "escribiendo"
  | "leyendo";

interface Adjunto {
  icono: NombreIcono;
  texto: string;
}
type Item =
  | { id: string; de: "yo"; texto: string; hora: string; adjunto?: Adjunto; error?: boolean }
  | { id: string; de: "asistente"; clave: Clave; texto?: string };

interface Intencion {
  yo: string;
  clave: Clave;
  adjunto?: Adjunto;
  espera?: "escribiendo" | "leyendo";
}

const HORA = "09:41";
const VIDEO = VIDEOS_F7[0];
const TEXTO_VIDEO = `${TEXTO_VIDEO_ANTES}${TEXTO_VIDEO_AGREGADO}`;
const SOPORTE = { pathname: "/cuenta/historial", params: { segmento: "soporte" } } as const;

const intenciones = (regla: string): Record<string, Intencion> => ({
  regla: { yo: `¿Cómo funciona la regla del ${regla}?`, clave: "regla" },
  descripcion: { yo: "Ayúdame a mejorar la descripción", clave: "descripcion" },
  "otra-descripcion": { yo: "Escribe otra, más corta", clave: "otra-descripcion" },
  factura: { yo: "", clave: "factura", adjunto: { icono: "factura", texto: ARCHIVO_FACTURA }, espera: "leyendo" },
  pendientes: { yo: "¿Qué me falta para enviarla a revisión?", clave: "pendientes" },
  guion: { yo: "Hazme un guion de 30 segundos", clave: "guion" },
  subtitulos: { yo: "Ponle subtítulos", clave: "subtitulos" },
  revision: { yo: "Revísalo antes de enviarlo", clave: "revision" },
  fuera: { yo: "Escribe que quedan poquitos y que seguro ganan", clave: "fuera" },
  "texto-claro": { yo: "Escribe eso", clave: "texto-claro" },
  "no-sabe": { yo: "¿Cuánto pago de impuestos por la rifa?", clave: "no-sabe" },
});

function itemsDe(variante: string, lista: Record<string, Intencion>): Item[] {
  const yo = (i: Intencion | undefined, extra: Partial<Extract<Item, { de: "yo" }>> = {}): Item => ({ id: "v-yo", de: "yo", texto: i?.yo ?? "", hora: HORA, adjunto: i?.adjunto, ...extra });
  const as = (clave: Clave): Item => ({ id: "v-as", de: "asistente", clave });
  switch (variante) {
    case "aplicado":
      return [yo(lista.descripcion), as("aplicado")];
    case "escribiendo":
      return [yo(lista["otra-descripcion"]), as("escribiendo")];
    case "leyendo":
      return [yo(lista.factura), as("leyendo")];
    case "no-lee":
      return [yo(lista.factura, { adjunto: { icono: "imagen", texto: "foto-factura.jpg" } }), as("no-lee")];
    case "error":
      return [yo(lista.pendientes, { error: true })];
  }
  const i = lista[variante.replace("confirmar-", "")];
  return i ? [yo(i), as(i.clave)] : [];
}

function claveDeTexto(t: string, video: boolean): string | null {
  const x = t.toLowerCase();
  if (/poquitos|pocos|compren r[aá]pido|seguro gana|[uú]ltima oportunidad/.test(x)) return "fuera";
  if (/30 ?%|40 ?%|regla|m[ií]nimo/.test(x)) return "regla";
  if (/descripci/.test(x)) return "descripcion";
  if (/factura/.test(x)) return "factura";
  if (/falta/.test(x)) return "pendientes";
  if (/guion/.test(x)) return "guion";
  if (/subt[ií]tulo/.test(x)) return "subtitulos";
  if (/revisa/.test(x)) return video ? "revision" : "pendientes";
  if (/impuesto|retenci|devoluci|soporte|legal|demanda|contrato/.test(x)) return "no-sabe";
  return null;
}

const cabeceraDe = (acciones?: ReactNode) => ({
  titulo: "Asistente de Clover",
  subtitulo: "Inteligencia artificial",
  cerrar: () => (router.canGoBack() ? router.back() : router.replace("/mensajes")),
  inicio: <LogoAsistente tamano={40} />,
  acciones,
});

export default function Asistente() {
  // Con la API contesta el servidor; el guion de abajo (factura, video, descripción) es solo del ejemplo.
  return useRepositorio().origen === "api" ? <AsistenteServidor /> : <AsistenteEjemplo />;
}

function AsistenteEjemplo() {
  const { contexto = "rifa", variante = "" } = useLocalSearchParams<{ contexto?: string; variante?: string }>();
  const carga = useCarga(async (r) => ({ rifa: await r.obtenerRifa("RF-00142"), reglas: await r.obtenerReglas() }));
  if (carga.estado === "error") {
    return (
      <Pantalla cabecera={cabeceraDe()}>
        <ErrorCarga titulo="No pudimos abrir el asistente" mensaje="Revisa tu conexión y vuelve a intentar." onReintentar={carga.reintentar} />
      </Pantalla>
    );
  }
  if (carga.estado !== "listo") {
    return (
      <Pantalla cabecera={cabeceraDe()}>
        <BurbujasEsqueleto />
      </Pantalla>
    );
  }
  return <Conversacion key={`${contexto}-${variante}`} video={contexto === "video"} variante={variante} rifa={carga.datos.rifa} reglas={carga.datos.reglas} />;
}

function Conversacion({ video, variante, rifa, reglas }: { video: boolean; variante: string; rifa: Rifa; reglas: ReglasRifa }) {
  const repo = useRepositorio();
  const scroll = useRef<ScrollViewInstance>(null);
  const secuencia = useRef(0);
  const yPregunta = useRef(0);
  const deshacer = useRef<(() => void) | null>(null);
  const pct = formatearPorcentaje(reglas.porcentajes.premioMinimo.valor);
  const lista = intenciones(pct);
  const [items, setItems] = useState<Item[]>(() => itemsDe(variante, lista));
  const [borrador, setBorrador] = useState("");
  const [opciones, setOpciones] = useState(variante === "menu");
  const [adjuntar, setAdjuntar] = useState(variante === "adjuntar");
  const [borrar, setBorrar] = useState(variante === "borrar");
  const [comoFunciona, setComoFunciona] = useState(variante === "como-funciona");
  /** La descripción que se está por aplicar. */
  const [propuesta, setPropuesta] = useState<string | null>(variante === "confirmar-descripcion" ? DESCRIPCION_SUGERIDA : null);
  const [hojaFactura, setHojaFactura] = useState(variante === "confirmar-factura");
  const [hojaGuion, setHojaGuion] = useState(variante === "confirmar-guion");
  const [hojaSubtitulos, setHojaSubtitulos] = useState(variante === "confirmar-subtitulos");
  const { aviso, mostrar, cerrar } = useAviso();

  const cuentas = (precio: number) => simular({ boletos: rifa.boletos, precio, valorPremio: rifa.premio.valor, porcentajes: reglas.porcentajes });
  const sim = cuentas(rifa.precio);
  const quedan = rifa.boletos - rifa.vendidos;
  const textoClaro = `Quedan ${formatearCantidad(quedan)} boletos de ${formatearCantidad(rifa.boletos)}. El sorteo es el 15/01/2027 con la Lotería de Medellín.`;

  const agregar = (clave: Clave) => setItems((xs) => [...xs, { id: `a${++secuencia.current}`, de: "asistente", clave }]);
  const preguntar = (clave: string, textoLibre?: string, adjunto?: Adjunto) => {
    const i = lista[clave];
    const id = `p${++secuencia.current}`;
    const espera: Item = { id: `${id}-as`, de: "asistente", clave: i?.espera ?? "escribiendo" };
    setItems((xs) => [...xs, { id: `${id}-yo`, de: "yo", texto: textoLibre ?? i?.yo ?? "", hora: HORA, adjunto: adjunto ?? (textoLibre ? undefined : i?.adjunto) }, espera]);
    setTimeout(() => setItems((xs) => xs.map((x) => (x.id === espera.id ? { ...espera, clave: i?.clave ?? "texto" } : x))), i?.espera === "leyendo" ? 1600 : 900);
  };

  const enviar = async (texto: string) => {
    const t = texto.trim();
    if (!t) return;
    setBorrador("");
    const clave = claveDeTexto(t, video);
    if (clave) return preguntar(clave, t);
    const id = `p${++secuencia.current}`;
    setItems((xs) => [...xs, { id: `${id}-yo`, de: "yo", texto: t, hora: HORA }, { id: `${id}-as`, de: "asistente", clave: "escribiendo" }]);
    try {
      const m = await repo.preguntarAsistente(t);
      setItems((xs) => xs.map((x) => (x.id === `${id}-as` ? { id: x.id, de: "asistente", clave: "texto", texto: m.texto } : x)));
    } catch {
      setItems((xs) => xs.filter((x) => x.id !== `${id}-as`).map((x) => (x.id === `${id}-yo` && x.de === "yo" ? { ...x, error: true } : x)));
    }
  };

  const adjuntarFactura = async (de: "camara" | "galeria" | "archivo") => {
    let adjunto: Adjunto | null = null;
    if (de === "archivo") {
      const r = await DocumentPicker.getDocumentAsync({ type: ["application/pdf", "image/jpeg", "image/png"] }).catch(() => null);
      const a = r && !r.canceled ? r.assets[0] : undefined;
      if (a?.size && a.size > 10 * 1024 * 1024) {
        setAdjuntar(false);
        mostrar("Ese archivo pesa más de 10 MB. Elige otro.", { icono: "alerta" });
        return;
      }
      if (a) adjunto = { icono: "factura", texto: a.name };
    } else if (await tomarFoto(de)) adjunto = { icono: "imagen", texto: "Foto de la factura" };
    setAdjuntar(false);
    if (adjunto) preguntar("factura", undefined, adjunto);
  };

  const aplicarDescripcion = async (descripcion: string) => {
    setPropuesta(null);
    try {
      const antes = await repo.obtenerBorrador();
      if (antes) await repo.guardarBorrador({ ...antes, premio: { ...antes.premio, descripcion } });
      deshacer.current = () => {
        deshacer.current = null;
        if (antes) void repo.guardarBorrador(antes).catch(() => undefined);
        agregar("deshecho");
      };
      agregar("aplicado");
    } catch {
      mostrar("No pudimos cambiar la descripción. Inténtalo de nuevo.", { icono: "alerta" });
    }
  };
  const copiar = (texto: string, que: string) => {
    void Clipboard.setStringAsync(texto);
    mostrar(`Copiaste ${que}.`);
  };
  const ponerTexto = () => router.push({ pathname: "/videos/subir", params: { texto: TEXTO_VIDEO } });

  const respuesta = (it: Extract<Item, { de: "asistente" }>) => {
    switch (it.clave) {
      case "escribiendo":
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
      case "no-lee":
        return (
          <RespuestaAsistente texto="No alcanzo a leer esta foto: está oscura y el valor sale cortado. Prueba con el PDF que te dio el vendedor.">
            <Botones>
              <Boton compacto texto="Elegir otro archivo" onPress={() => setAdjuntar(true)} />
            </Botones>
          </RespuestaAsistente>
        );
      case "regla": {
        const subido = rifa.precio + 10_000;
        return (
          <RespuestaAsistente texto={`Tu premio debe valer al menos el ${pct} de lo que suman todos los boletos.`}>
            <BloqueRegla
              minimo={formatearPesos(sim.premioMinimo)}
              cuenta={`${formatearCantidad(rifa.boletos)} boletos × ${formatearPesos(rifa.precio)} = ${formatearPesos(sim.totalEmitido)}. El ${pct} es ${formatearPesos(sim.premioMinimo)}.`}
            />
            <Parrafo>
              {`Tu premio vale ${formatearPesos(rifa.premio.valor)}, ${sim.cumplePremioMinimo ? "así que cumple" : "así que no cumple"}. Es una regla de Clover: si vale menos, no se puede enviar la rifa a revisión.`}
            </Parrafo>
            <Texto nivel="pie" tono="secundario">
              Si subes el boleto a {formatearPesos(subido)}, el premio tendría que valer al menos {formatearPesos(cuentas(subido).premioMinimo)}.
            </Texto>
            <Botones>
              <Boton compacto variante="secundario" texto="Ver números y precio" onPress={() => router.push("/crear-rifa/numeros")} />
            </Botones>
          </RespuestaAsistente>
        );
      }
      case "descripcion":
      case "otra-descripcion": {
        const texto = it.clave === "descripcion" ? DESCRIPCION_SUGERIDA : OTRA_DESCRIPCION;
        return (
          <RespuestaAsistente texto={it.clave === "descripcion" ? "Usé solo los datos que ya escribiste. Así quedaría:" : "Con los mismos datos, más corta:"}>
            <TarjetaPropuesta>{texto}</TarjetaPropuesta>
            <Botones>
              <Boton compacto texto="Usar este texto" onPress={() => setPropuesta(texto)} />
              <Boton compacto variante="secundario" texto="Escribir otra" onPress={() => preguntar(it.clave === "descripcion" ? "otra-descripcion" : "descripcion")} />
              <Boton compacto variante="secundario" icono="copiar" texto="Copiar" onPress={() => copiar(texto, "la descripción")} />
            </Botones>
          </RespuestaAsistente>
        );
      }
      case "aplicado":
        return (
          <RespuestaAsistente texto="Listo. Ya cambié la descripción de tu premio.">
            <Botones>
              <Boton compacto texto="Ver el premio" onPress={() => router.push("/crear-rifa/premio")} />
              <Boton compacto variante="secundario" texto="Deshacer" onPress={() => (deshacer.current ? deshacer.current() : variante === "aplicado" && ultimo?.id === it.id ? agregar("deshecho") : undefined)} />
            </Botones>
          </RespuestaAsistente>
        );
      case "deshecho":
        return <RespuestaAsistente texto="Volví a la descripción anterior." />;
      case "factura":
        return (
          <RespuestaAsistente texto="Leí tu factura. Esto es lo que dice:">
            <TablaDatos
              datos={FACTURA_LEIDA.map((d) => ({ etiqueta: d.etiqueta, valor: d.valor, revisar: d.revisar, nota: d.revisar ? "Revísalo" : undefined, hablado: `${d.etiqueta}: ${d.valor}. ${d.estado}` }))}
            />
            <Parrafo>El valor y el nombre coinciden con lo que escribiste. El serial y el motor se ven borrosos: compáralos con la moto.</Parrafo>
            <Botones>
              <Boton compacto texto="Llenar evidencias" onPress={() => setHojaFactura(true)} />
              <Boton compacto variante="secundario" texto="Corregir un dato" onPress={() => router.push("/crear-rifa/evidencias")} />
              <Boton compacto variante="secundario" texto="Subir otra foto" onPress={() => setAdjuntar(true)} />
            </Botones>
          </RespuestaAsistente>
        );
      case "pendientes":
        return (
          <RespuestaAsistente texto="Te faltan 2 cosas. Con eso la puedes enviar.">
            <AvanceRifa onIr={(ruta) => router.push(ruta)} />
            <Texto nivel="pie" tono="secundario">
              {sim.adelanto.total > 0 ? `Al enviarla pagas ${formatearPesos(sim.adelanto.total)} por adelantado.` : "No pagas nada por adelantado."} Los valores finales los confirma Clover.
            </Texto>
            <Boton bloque texto="Completar evidencias" onPress={() => router.push("/crear-rifa/evidencias")} />
          </RespuestaAsistente>
        );
      case "guion":
        return (
          <RespuestaAsistente texto="Con los datos de tu rifa:">
            <BloqueGuion rifa={rifa} />
            <Texto nivel="pie" tono="secundario">
              Grábalo en vertical, con buena luz y sin dinero en cámara.
            </Texto>
            <Botones>
              <Boton compacto texto="Usar como texto" onPress={() => setHojaGuion(true)} />
              <Boton compacto variante="secundario" texto="Escribir otro" onPress={() => preguntar("guion", "Escribe otro")} />
              <Boton compacto variante="secundario" icono="copiar" texto="Copiar" onPress={() => copiar(TEXTO_VIDEO, "el texto")} />
            </Botones>
          </RespuestaAsistente>
        );
      case "subtitulos":
        return (
          <RespuestaAsistente texto="Escuché el video y escribí esto. Corrige lo que haga falta.">
            <BloqueSubtitulos rifa={rifa} duracion={VIDEO?.duracion ?? "00:28"} />
            <Tarjeta variante="menta" style={{ flexDirection: "row", gap: 10 }}>
              <Icono nombre="alerta" tamano={20} color={claro.textoSecundario} />
              <Texto nivel="pieFuerte" style={{ flex: 1 }}>
                En el 00:21 dices «seguro te la llevas». Es una promesa de ganar: corta ese tramo o grábalo de nuevo.
              </Texto>
            </Tarjeta>
            <Botones>
              <Boton compacto texto="Poner subtítulos" onPress={() => setHojaSubtitulos(true)} />
              <Boton compacto variante="secundario" texto="Corregir" onPress={() => mostrar("Puedes editar cada línea antes de ponerla.", { icono: "info" })} />
            </Botones>
          </RespuestaAsistente>
        );
      case "revision": {
        const mal = REVISION_PREVIA.filter((f) => !f.cumple);
        const filas = [...mal, ...REVISION_PREVIA.filter((f) => f.cumple)].map((f) => ({
          ...f,
          observacion: f.cumple ? undefined : f.observacion,
          onPress: f.cumple ? undefined : f.accion === "agregar-texto" ? ponerTexto : () => router.push("/videos/subir"),
        }));
        return (
          <RespuestaAsistente texto={`Hay ${mal.length} ${mal.length === 1 ? "cosa" : "cosas"} por corregir. Lo demás está bien.`}>
            <ListaRevision filas={filas} />
            <Texto nivel="pie" tono="secundario">
              Es una ayuda. La revisión final la hace una persona de Clover.
            </Texto>
            <Botones>
              <Boton compacto texto="Cambiar el video" onPress={() => router.push("/videos/subir")} />
            </Botones>
          </RespuestaAsistente>
        );
      }
      case "fuera":
        return (
          <RespuestaAsistente texto="Eso no lo puedo escribir. Nadie puede asegurar que alguien gane, y no presiono a comprar. Puedo ayudarte a contar cuántos boletos quedan y cuándo es el sorteo.">
            <Botones>
              <Boton compacto texto="Escribir eso" onPress={() => preguntar("texto-claro")} />
            </Botones>
          </RespuestaAsistente>
        );
      case "texto-claro":
        return (
          <RespuestaAsistente texto="Con las cifras de hoy:">
            <TarjetaPropuesta>{textoClaro}</TarjetaPropuesta>
            <Botones>
              <Boton compacto icono="copiar" texto="Copiar" onPress={() => copiar(textoClaro, "el texto")} />
            </Botones>
          </RespuestaAsistente>
        );
      case "no-sabe":
        return (
          <RespuestaAsistente texto="No tengo esa respuesta y prefiero no adivinar. Si es de impuestos, pregúntale a tu contador. Si es algo de Clover, te ayuda una persona del equipo.">
            <Botones>
              <Boton compacto texto="Escribir a Soporte" onPress={() => router.push(SOPORTE)} />
            </Botones>
          </RespuestaAsistente>
        );
      default:
        return <RespuestaAsistente texto={it.texto} />;
    }
  };

  const ideas: { icono: NombreIcono; texto: string; chip: string; clave: string }[] = video
    ? [
        { icono: "editar", texto: "Un guion de 30 segundos", chip: "Un guion de 30 segundos", clave: "guion" },
        { icono: "mensajes", texto: "Poner subtítulos", chip: "Poner subtítulos", clave: "subtitulos" },
        { icono: "check", texto: "Revisar antes de enviar", chip: "Revisar antes de enviar", clave: "revision" },
      ]
    : [
        { icono: "check", texto: "¿Qué me falta para enviarla?", chip: "Qué me falta", clave: "pendientes" },
        { icono: "editar", texto: "Ayúdame con la descripción", chip: "Mejorar la descripción", clave: "descripcion" },
        { icono: "factura", texto: "Lee mi factura", chip: "Leer mi factura", clave: "factura" },
        { icono: "info", texto: `¿Cómo funciona la regla del ${pct}?`, chip: `La regla del ${pct}`, clave: "regla" },
      ];
  const ultimo = items[items.length - 1];
  const respondio = ultimo?.de === "asistente" && ultimo.clave !== "escribiendo" && ultimo.clave !== "leyendo";
  const chips = ideas.filter((i) => !(video && ultimo?.de === "asistente" && ultimo.clave === i.clave)).map((i) => ({ texto: i.chip, clave: i.clave }));
  const ultimaPregunta = [...items].reverse().find((i) => i.de === "yo")?.id;
  const irAPregunta = () => {
    if (secuencia.current) scroll.current?.scrollTo({ y: Math.max(0, yPregunta.current - espacio[3]), animated: true });
  };
  const deOpciones = (accion: () => void) => () => {
    setOpciones(false);
    accion();
  };
  const contexto = video ? `Video: ${VIDEO?.titulo ?? rifa.titulo}` : `Creando: ${rifa.titulo} · Paso 4 de 6`;

  return (
    <Pantalla fija cabecera={cabeceraDe(<BotonIcono relleno icono="mas-opciones" etiqueta="Más opciones del asistente" onPress={() => setOpciones(true)} />)}>
      <MarcoHilo
        aviso={(abajo) => <AvisoAbajo aviso={aviso} onCerrar={cerrar} abajo={abajo} />}
        pie={
          <BarraEscritura
            valor={borrador}
            onCambio={setBorrador}
            onEnviar={() => void enviar(borrador)}
            marcador="Pregunta lo que quieras"
            onAdjuntar={() => (video ? preguntar("subtitulos") : setAdjuntar(true))}
            arriba={respondio && !borrador ? <ChipsAsistente opciones={chips} onElegir={(c) => preguntar(c)} /> : null}
            abajo={PIE_ASISTENTE}
          />
        }
      >
        {(hueco) => (
          <ScrollView
            ref={scroll}
            style={{ flex: 1 }}
            onContentSizeChange={irAPregunta}
            contentContainerStyle={{ paddingHorizontal: margen, paddingTop: 10, gap: 22 }}
            keyboardShouldPersistTaps="handled"
          >
            <Tarjeta onPress={() => router.push(video ? "/videos/subir" : "/crear-rifa/evidencias")} etiqueta={`${contexto}. Volver ahí`} style={{ flexDirection: "row", alignItems: "center", paddingVertical: 12, paddingRight: 14 }}>
              <Icono nombre={video ? "reproducir" : "rifas"} tamano={16} color={claro.textoSecundario} />
              <Texto nivel="pieFuerte" style={{ flex: 1, lineHeight: 19 }}>
                {contexto}
              </Texto>
              <Icono nombre="adelante" tamano={20} color={claro.textoTerciario} />
            </Tarjeta>

            {items.length === 0 ? (
              <View style={{ gap: espacio[5], marginTop: espacio[5] }}>
                <LogoAsistente tamano={64} />
                <View style={{ gap: espacio[2] }}>
                  <Texto nivel="h1">{video ? "¿Te ayudo\ncon el video?" : "¿En qué te ayudo\ncon tu rifa?"}</Texto>
                  <Texto tono="secundario">
                    {video
                      ? "Escribo un guion corto, pongo los subtítulos o lo reviso antes de que lo envíes."
                      : "Reviso qué te falta, leo tu factura y te ayudo a escribir. Tú decides qué se cambia."}
                  </Texto>
                </View>
                <Grupo>
                  {ideas.map((i) => (
                    <Fila key={i.clave} icono={i.icono} titulo={i.texto} onPress={() => preguntar(i.clave)} />
                  ))}
                </Grupo>
              </View>
            ) : null}

            {items.map((it) =>
              it.de === "yo" ? (
                <View
                  key={it.id}
                  onLayout={(e) => {
                    if (it.id === ultimaPregunta) yPregunta.current = e.nativeEvent.layout.y;
                  }}
                >
                  <PreguntaPropia
                    texto={it.texto}
                    hora={it.hora}
                    adjunto={it.adjunto}
                    error={it.error}
                    onReintentar={() => {
                      setItems((xs) => xs.filter((x) => x.id !== it.id));
                      void enviar(it.texto);
                    }}
                  />
                </View>
              ) : (
                <View key={it.id} accessibilityLiveRegion={it.id === ultimo?.id ? "polite" : "none"}>
                  {respuesta(it)}
                </View>
              ),
            )}
            {/* Un bloque y no relleno: en web el relleno no avisa que cambió el alto y la respuesta quedaría detrás del campo. */}
            <View style={{ height: hueco - espacio[3] }} />
          </ScrollView>
        )}
      </MarcoHilo>

      <Hoja
        visible={propuesta !== null}
        onCerrar={() => setPropuesta(null)}
        titulo="¿Cambiar la descripción?"
        accion={
          <View style={{ gap: espacio[3] }}>
            <Boton bloque variante="compra" texto="Aplicar el cambio" onPress={() => propuesta && void aplicarDescripcion(propuesta)} />
            <Boton bloque variante="secundario" texto="Dejarla como está" onPress={() => setPropuesta(null)} />
          </View>
        }
      >
        <AntesDespues antes={DESCRIPCION_ANTES} despues={propuesta ?? ""} />
      </Hoja>

      <Hoja
        visible={hojaGuion}
        onCerrar={() => setHojaGuion(false)}
        titulo="¿Ponerlo como texto del video?"
        accion={
          <View style={{ gap: espacio[3] }}>
            <Boton
              bloque
              variante="compra"
              texto="Aplicar el cambio"
              onPress={() => {
                setHojaGuion(false);
                ponerTexto();
              }}
            />
            <Boton bloque variante="secundario" texto="Cancelar" onPress={() => setHojaGuion(false)} />
          </View>
        }
      >
        <AntesDespues despues={TEXTO_VIDEO} />
        <Texto nivel="pie" tono="secundario">
          Hoy el texto del video está vacío.
        </Texto>
      </Hoja>

      <Hoja
        visible={hojaFactura}
        onCerrar={() => setHojaFactura(false)}
        titulo="¿Llenar las evidencias?"
        accion={
          <View style={{ gap: espacio[3] }}>
            <Boton
              bloque
              variante="compra"
              texto="Llenar evidencias"
              onPress={() => {
                setHojaFactura(false);
                mostrar("Llenamos el paso Evidencias.");
              }}
            />
            <Boton bloque variante="secundario" texto="Cancelar" onPress={() => setHojaFactura(false)} />
          </View>
        }
      >
        <TablaDatos
          suelta
          datos={[
            { etiqueta: "Factura", valor: ARCHIVO_FACTURA },
            { etiqueta: "Valor del premio", valor: formatearPesos(rifa.premio.valor) },
            { etiqueta: "Fecha de la factura", valor: "05/11/2026" },
            { etiqueta: "Serial y motor", valor: "Los escribes tú", nota: "No se leen bien" },
          ]}
        />
        <Texto nivel="pie" tono="secundario">
          Compara los datos con los de la moto antes de enviar. Clover los revisa.
        </Texto>
      </Hoja>

      <Hoja
        visible={hojaSubtitulos}
        onCerrar={() => setHojaSubtitulos(false)}
        titulo="¿Poner estos subtítulos?"
        accion={
          <View style={{ gap: espacio[3] }}>
            <Boton
              bloque
              variante="compra"
              texto="Poner subtítulos"
              onPress={() => {
                setHojaSubtitulos(false);
                mostrar("El video ya tiene subtítulos.");
              }}
            />
            <Boton bloque variante="secundario" texto="Cancelar" onPress={() => setHojaSubtitulos(false)} />
          </View>
        }
      >
        <Texto tono="secundario">Quedan sobre «{VIDEO?.titulo}». Los puedes quitar antes de enviarlo a revisión.</Texto>
      </Hoja>

      <Hoja visible={adjuntar} onCerrar={() => setAdjuntar(false)} titulo="¿Qué quieres que lea?">
        <Lista suelta>
          <Fila icono="camara" titulo="Tomar una foto" onPress={() => void adjuntarFactura("camara")} />
          <Fila icono="imagen" titulo="Elegir de la galería" onPress={() => void adjuntarFactura("galeria")} />
          <Fila icono="documento" titulo="Elegir un archivo" detalle="PDF, JPG o PNG hasta 10 MB" onPress={() => void adjuntarFactura("archivo")} />
        </Lista>
      </Hoja>

      <Hoja visible={opciones} onCerrar={() => setOpciones(false)} titulo="Asistente de Clover">
        <Lista suelta>
          <Fila icono="info" titulo="Cómo funciona" onPress={deOpciones(() => setComoFunciona(true))} />
          <Fila icono="automatica" titulo="Respuestas automáticas" onPress={deOpciones(() => router.push("/cuenta/respuestas-automaticas"))} />
          <Fila icono="perfil" titulo="Hablar con una persona" onPress={deOpciones(() => router.push(SOPORTE))} />
          <Fila icono="eliminar" titulo="Borrar la conversación" onPress={deOpciones(() => setBorrar(true))} />
        </Lista>
      </Hoja>

      <Hoja visible={comoFunciona} onCerrar={() => setComoFunciona(false)} titulo="Cómo funciona" accion={<Boton bloque texto="Entendido" onPress={() => setComoFunciona(false)} />}>
        <View style={{ gap: 18 }}>
          {COMO_FUNCIONA.map((f) => (
            <View key={f.titulo} style={{ flexDirection: "row", gap: 14 }}>
              <CajaIcono icono={f.icono} tamanoIcono={20} />
              <View style={{ flex: 1 }}>
                <Texto nivel="h3">{f.titulo}</Texto>
                <Texto nivel="pie" tono="secundario">
                  {f.texto}
                </Texto>
              </View>
            </View>
          ))}
        </View>
      </Hoja>

      <Dialogo
        visible={borrar}
        titulo="¿Borrar esta conversación?"
        texto="Se borran las preguntas y las respuestas. Los cambios que ya aplicaste en tu rifa se quedan."
        confirmar={{
          texto: "Borrar",
          peligro: true,
          onPress: () => {
            setBorrar(false);
            setItems([]);
          },
        }}
        cancelar={{ texto: "Cancelar", onPress: () => setBorrar(false) }}
      />
    </Pantalla>
  );
}

const COMO_FUNCIONA: { icono: NombreIcono; titulo: string; texto: string }[] = [
  { icono: "mensajes", titulo: "Es una inteligencia artificial", texto: "No es una persona y puede equivocarse. Revisa lo que te propone." },
  { icono: "check", titulo: "Tú confirmas cada cambio", texto: "Te muestra el antes y el después, y lo puedes deshacer." },
  { icono: "ojo-tachado", titulo: "No ve todo", texto: "No ve tus datos bancarios, tu cédula ni tus mensajes privados." },
  { icono: "perfil", titulo: "Siempre hay una persona", texto: "Si no sabe algo, te pasa con el equipo de Clover, que puede revisar lo que hablas aquí para mejorarlo." },
];
