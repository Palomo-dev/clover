/**
 * R23 · Conversación con comprador (y chat de grupo). Rifa fija arriba, respuesta automática
 * marcada, sugerencias de la IA que solo llenan el compositor, aviso antes de enviar si hay un
 * teléfono o enlace de pago y avisos fijos cuando se oculta (`ocultarContactos`, `repo.enviarMensaje`).
 * Eco local de lo enviado. `?variante=` sugerencia · sugerencias-cargando · telefono ·
 * bloqueado-envio · error-envio · reportar · reporte-enviado · bloquear · bloqueada · te-bloqueo ·
 * no-supo · cargando · opciones.
 */
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ScrollView, View, type ScrollViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ocultarContactos, type Conversacion, type Mensaje, type Rifa } from "@clover/datos-rifadores";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { Boton, BotonIcono, ErrorCarga, Hoja, Icono, Pantalla, Texto } from "@/locales";
import { claro, color, espacio, margen } from "@/tema";
import {
  AvisoBloqueo,
  AvisoChat,
  BarraSinEscritura,
  Burbuja,
  BurbujasEsqueleto,
  Compositor,
  FilaSugerencias,
  LineaSugerido,
  SeparadorFecha,
  TarjetaRifaChat,
  type TipoBurbuja,
} from "@/flujos/f7/chat";
import { BloqueGris, CampoTexto, Dialogo, FilaAccion, Radio } from "@/flujos/f7/comun";
import { AVISO_ANTES_DE_ENVIAR, AVISO_PRIVADO, CHAT_LAURA, MOTIVOS_REPORTE, SUGERENCIAS_CHAT, type MensajeGuion } from "@/flujos/f7/guion";
import { avisosDe, detectarContactos, partesDeMensaje, type Parte } from "@/flujos/f7/ocultos";

interface Vista {
  id: string;
  tipo: TipoBurbuja;
  partes: Parte[];
  hora: string;
  leido?: boolean;
  error?: boolean;
  original?: string;
}

const tipoDe = (autor: Mensaje["autor"] | MensajeGuion["autor"]): TipoBurbuja =>
  autor === "rifador" ? "propia" : autor === "automatica" ? "automatica" : "ajena";

const deGuion = (m: MensajeGuion): Vista => ({ id: m.id, tipo: tipoDe(m.autor), partes: partesDeMensaje(m.texto, m.avisos), hora: m.hora, leido: m.leido });
const deRepo = (m: Mensaje): Vista => ({ id: m.id, tipo: tipoDe(m.autor), partes: partesDeMensaje(m.texto, m.avisos), hora: m.instante.slice(11, 16) });

const SUGERIDA_ENVIADA: MensajeGuion = { id: "s1", autor: "rifador", texto: SUGERENCIAS_CHAT[0] ?? "", hora: "09:38" };
const TELEFONO_RIFADOR = "Si prefieres, llámame al 300 000 0000";
const HORAS = ["09:38", "09:40", "09:41"];

function inicialesGuion(variante: string): MensajeGuion[] {
  const base = [...CHAT_LAURA];
  if (["telefono", "bloqueado-envio"].includes(variante)) base.push(SUGERIDA_ENVIADA);
  if (variante === "no-supo") {
    base.push({ id: "n1", autor: "comprador", texto: "¿Te puedo pagar por transferencia directa y me guardas el número?", hora: "09:39" });
    base.push({ id: "n2", autor: "automatica", texto: "Le pasé tu pregunta a Motos del Valle S.A.S. Te responderá por este chat.", hora: "09:39" });
  }
  return base;
}

export default function ConversacionComprador() {
  const { conversacion: id = "CV-laura", variante = "" } = useLocalSearchParams<{ conversacion: string; variante?: string }>();
  const repo = useRepositorio();
  const zona = useSafeAreaInsets();
  const guionizada = id === "CV-laura";
  const carga = useCarga(
    async (r) => {
      const conversaciones = await r.listarConversaciones();
      const conv = conversaciones.find((c) => c.id === id);
      if (!conv) throw new Error("No encontramos la conversación.");
      const rifa = await r.obtenerRifa(conv.rifaId ?? "RF-00142");
      const mensajes = guionizada ? [] : await r.listarMensajes(id);
      return { conv, rifa, mensajes };
    },
    [id],
  );
  const sugerenciasRepo = useCarga((r) => r.sugerenciasAsistente("chat", id), [id]);

  if (variante !== "cargando" && carga.estado === "error") {
    return (
      <Pantalla cabecera={{ titulo: "Conversación" }}>
        <ErrorCarga mensaje="No pudimos cargar la conversación. Revisa tu conexión e inténtalo de nuevo." onReintentar={carga.reintentar} />
      </Pantalla>
    );
  }
  if (variante === "cargando" || carga.estado === "cargando") {
    return (
      <Pantalla cabecera={{ titulo: guionizada ? "laura.r" : "Conversación" }} fija>
        <View style={{ padding: margen }}>
          <BurbujasEsqueleto />
        </View>
      </Pantalla>
    );
  }
  if (carga.estado !== "listo") return null;
  const sugerencias = guionizada
    ? SUGERENCIAS_CHAT
    : sugerenciasRepo.estado === "listo"
      ? sugerenciasRepo.datos.filter((s) => s.aplicable).map((s) => s.texto)
      : [];
  return (
    <Chat
      key={id}
      conv={carga.datos.conv}
      rifa={carga.datos.rifa}
      iniciales={guionizada ? inicialesGuion(variante).map(deGuion) : carga.datos.mensajes.map(deRepo)}
      sugerencias={sugerencias}
      sugerenciasCargando={variante === "sugerencias-cargando" || sugerenciasRepo.estado === "cargando"}
      variante={variante}
      inferior={zona.bottom}
      enviar={(t) => repo.enviarMensaje(id, t)}
      reportar={(m) => repo.reportarConversacion(id, m)}
      bloquear={() => repo.bloquearConversacion(id)}
    />
  );
}

function Chat({
  conv,
  rifa,
  iniciales,
  sugerencias,
  sugerenciasCargando,
  variante,
  inferior,
  enviar,
  reportar,
  bloquear,
}: {
  conv: Conversacion;
  rifa: Rifa;
  iniciales: Vista[];
  sugerencias: string[];
  sugerenciasCargando: boolean;
  variante: string;
  inferior: number;
  enviar: (texto: string) => Promise<Mensaje>;
  reportar: (motivo: string) => Promise<void>;
  bloquear: () => Promise<Conversacion>;
}) {
  const scroll = useRef<ScrollViewInstance>(null);
  const [mensajes, setMensajes] = useState<Vista[]>(() => {
    if (variante === "bloqueado-envio") {
      const f = ocultarContactos(TELEFONO_RIFADOR);
      return [...iniciales, { id: "t1", tipo: "propia", partes: partesDeMensaje(f.texto, f.avisos, TELEFONO_RIFADOR), hora: "09:40" }];
    }
    if (variante === "error-envio") return [...iniciales, { id: "e1", tipo: "propia", partes: [{ tipo: "texto", texto: SUGERENCIAS_CHAT[0] ?? "" }], hora: "09:38", error: true, original: SUGERENCIAS_CHAT[0] }];
    return iniciales;
  });
  const [borrador, setBorrador] = useState(variante === "sugerencia" ? (SUGERENCIAS_CHAT[0] ?? "") : variante === "telefono" ? TELEFONO_RIFADOR : "");
  const [deSugerencia, setDeSugerencia] = useState(variante === "sugerencia");
  const [ocultarSug, setOcultarSug] = useState(false);
  const [opciones, setOpciones] = useState(variante === "opciones");
  const [hojaReporte, setHojaReporte] = useState(variante === "reportar");
  const [motivo, setMotivo] = useState<string | null>(null);
  const [detalles, setDetalles] = useState("");
  const [reporteListo, setReporteListo] = useState(variante === "reporte-enviado");
  const [dialogoBloquear, setDialogoBloquear] = useState(variante === "bloquear");
  const [bloqueada, setBloqueada] = useState(variante === "bloqueada" || Boolean(conv.bloqueada));
  const [silenciada, setSilenciada] = useState(false);
  // Lo ya enviado en la variante cuenta para la hora del siguiente eco (09:38 → 09:40 → 09:41).
  const enviados = useRef(["telefono", "bloqueado-envio", "error-envio"].includes(variante) ? 1 : 0);
  const alias = conv.titulo;
  const esGrupo = conv.tipo === "grupo";

  useEffect(() => {
    const t = setTimeout(() => scroll.current?.scrollToEnd({ animated: false }), 50);
    return () => clearTimeout(t);
  }, [mensajes.length]);

  const avisosBorrador = detectarContactos(borrador);
  const mandar = async (texto: string, reintento?: string) => {
    const f = ocultarContactos(texto);
    const local: Vista = {
      id: reintento ?? `l${enviados.current}`,
      tipo: "propia",
      partes: partesDeMensaje(f.texto, f.avisos, texto),
      hora: HORAS[Math.min(enviados.current, HORAS.length - 1)] ?? "09:41",
      original: texto,
    };
    enviados.current += 1;
    setMensajes((ms) => (reintento ? ms.map((m) => (m.id === reintento ? local : m)) : [...ms, local]));
    setBorrador("");
    setDeSugerencia(false);
    try {
      await enviar(texto);
    } catch {
      setMensajes((ms) => ms.map((m) => (m.id === local.id ? { ...m, error: true } : m)));
    }
  };

  const verSugerencias = !bloqueada && variante !== "te-bloqueo" && !ocultarSug && !borrador.trim() && (sugerenciasCargando || sugerencias.length > 0);

  const encima = (
    <>
      {variante === "no-supo" ? (
        <View style={{ paddingHorizontal: margen }}>
          <BloqueGris icono="automatica" texto="El asistente no respondió esta pregunta: es sobre pagos por fuera de Clover. Te toca a ti." />
        </View>
      ) : null}
      {avisosBorrador.length ? (
        <View style={{ paddingHorizontal: margen }} accessibilityLiveRegion="polite">
          <BloqueGris icono="candado" texto={AVISO_ANTES_DE_ENVIAR[avisosBorrador.includes("telefono") ? "telefono" : "enlace-pago"]} />
        </View>
      ) : null}
      {deSugerencia && borrador ? <LineaSugerido onQuitar={() => (setBorrador(""), setDeSugerencia(false))} /> : null}
    </>
  );

  return (
    <Pantalla
      fija
      cabecera={{
        titulo: alias,
        subtitulo: esGrupo
          ? `Grupo · ${conv.miembros ?? 0} miembros`
          : conv.id === "CV-laura"
            ? "Compradora · 1 boleto de esta rifa"
            : "Compra en esta rifa",
        acciones: <BotonIcono icono="mas-opciones" etiqueta="Más opciones" onPress={() => setOpciones(true)} />,
      }}
    >
      <TarjetaRifaChat rifa={rifa} onPress={() => router.push({ pathname: "/rifa/[id]/panel", params: { id: rifa.id } })} />
      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ padding: margen, gap: espacio[3] }} keyboardShouldPersistTaps="handled">
        <AvisoChat texto={AVISO_PRIVADO} />
        <SeparadorFecha texto="Hoy · 30/11/2026" />
        {mensajes.map((m) => (
          <View key={m.id} style={{ gap: espacio[2] }}>
            <Burbuja tipo={m.tipo} partes={m.partes} hora={m.hora} leido={m.leido} error={m.error} onReintentar={() => m.original && void mandar(m.original, m.id)} />
            {avisosDe(m.partes).map((a) => (
              <AvisoBloqueo key={a} aviso={a} />
            ))}
          </View>
        ))}
      </ScrollView>

      {verSugerencias ? (
        <FilaSugerencias
          sugerencias={sugerencias.map((texto) => ({ texto }))}
          cargando={sugerenciasCargando}
          onElegir={(t) => (setBorrador(t), setDeSugerencia(true))}
          onOcultar={() => setOcultarSug(true)}
        />
      ) : null}

      {bloqueada ? (
        <BarraSinEscritura
          texto={`Bloqueaste a ${alias}. No puede escribirte.`}
          accion="Desbloquear"
          onAccion={() => setBloqueada(false)}
          inferior={inferior}
        />
      ) : variante === "te-bloqueo" ? (
        <BarraSinEscritura texto="No puedes escribir en esta conversación." inferior={inferior} />
      ) : (
        <Compositor
          valor={borrador}
          onCambiar={(v) => {
            setBorrador(v);
            if (!v) setDeSugerencia(false);
          }}
          onEnviar={() => void mandar(borrador)}
          placeholder="Escribe un mensaje"
          onAdjuntar={() => undefined}
          etiquetaAdjuntar="Adjuntar foto"
          encima={encima}
          inferior={inferior}
        />
      )}

      <Hoja visible={opciones} onCerrar={() => setOpciones(false)} accion={<Boton texto="Cancelar" variante="secundario" onPress={() => setOpciones(false)} bloque />}>
        {!esGrupo ? <FilaAccion icono="perfil" texto="Ver perfil" onPress={() => setOpciones(false)} /> : null}
        <FilaAccion icono="silencio" texto={silenciada ? "Quitar silencio" : "Silenciar"} onPress={() => (setOpciones(false), setSilenciada((s) => !s))} />
        <FilaAccion icono="automatica" texto="Respuestas automáticas" onPress={() => (setOpciones(false), router.push("/cuenta/respuestas-automaticas"))} />
        <FilaAccion icono="reportar" texto="Reportar" onPress={() => (setOpciones(false), setHojaReporte(true))} />
        {!esGrupo ? <FilaAccion icono="bloquear" texto="Bloquear" onPress={() => (setOpciones(false), setDialogoBloquear(true))} /> : null}
      </Hoja>

      <Hoja
        visible={hojaReporte}
        onCerrar={() => setHojaReporte(false)}
        titulo={`Reportar a ${alias}`}
        alta
        accion={
          <>
            <Boton
              texto="Enviar el reporte"
              deshabilitado={!motivo}
              onPress={async () => {
                setHojaReporte(false);
                await reportar(`${motivo ?? ""}${detalles ? ` · ${detalles}` : ""}`);
                setReporteListo(true);
              }}
              bloque
            />
            <Boton texto="Cancelar" variante="secundario" onPress={() => setHojaReporte(false)} bloque />
          </>
        }
      >
        <Texto>
          Cuéntanos qué pasó. El equipo de Clover revisa la conversación; {alias} no sabrá quién la reportó.
        </Texto>
        <View accessibilityRole="radiogroup" accessibilityLabel="Motivo">
          <Texto nivel="pie">Motivo</Texto>
          {MOTIVOS_REPORTE.map((m) => (
            <Radio key={m} marcado={motivo === m} texto={m} onPress={() => setMotivo(m)} />
          ))}
        </View>
        <CampoTexto etiqueta="Detalles (opcional)" valor={detalles} onCambiar={setDetalles} placeholder="Escribe lo que pasó" lineas={3} />
        <Texto nivel="pie" tono="secundario">
          Adjuntamos los últimos <Texto nivel="pie" mono tono="secundario">20</Texto> mensajes, incluido lo que ocultamos, para que el equipo pueda revisarlo.
        </Texto>
      </Hoja>

      <Hoja
        visible={reporteListo}
        onCerrar={() => setReporteListo(false)}
        accion={
          <>
            {!esGrupo ? <Boton texto={`Bloquear a ${alias}`} variante="secundario" onPress={() => (setReporteListo(false), setDialogoBloquear(true))} bloque /> : null}
            <Boton texto="Listo" onPress={() => setReporteListo(false)} bloque />
          </>
        }
      >
        <View style={{ gap: espacio[3] }} accessibilityLiveRegion="polite">
          <Icono nombre="check-circulo" tamano={32} />
          <Texto nivel="h3">Recibimos tu reporte</Texto>
          <Texto nivel="pie" mono tono="secundario">
            Reporte RP-00418 · 30/11/2026 09:39
          </Texto>
          <Texto>Te avisamos en Mensajes cuando lo revisemos. Si quieres, también puedes bloquear a {alias}.</Texto>
        </View>
      </Hoja>

      <Dialogo
        visible={dialogoBloquear}
        titulo={`¿Bloquear a ${alias}?`}
        texto="No podrá escribirte ni ver tus respuestas en este chat. Sus boletos siguen vigentes y participa en el sorteo igual."
        onCerrar={() => setDialogoBloquear(false)}
        botones={[
          { texto: "Cancelar", onPress: () => setDialogoBloquear(false) },
          {
            texto: "Bloquear",
            principal: true,
            onPress: () => {
              setDialogoBloquear(false);
              setBloqueada(true);
              void bloquear().catch(() => undefined);
            },
          },
        ]}
      />
      {silenciada ? (
        <View style={{ position: "absolute", top: 0, right: margen, backgroundColor: claro.superficie2, padding: espacio[1], borderRadius: 4 }}>
          <Texto nivel="pie" style={{ color: color.tinta }}>
            Silenciada
          </Texto>
        </View>
      ) : null}
    </Pantalla>
  );
}
