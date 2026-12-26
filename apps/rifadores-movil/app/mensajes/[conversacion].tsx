/**
 * R23 · Conversación con un comprador (y chat de grupo). La rifa de la que se habla arriba, la respuesta automática
 * marcada, sugerencias del asistente que solo llenan la caja de escribir, aviso antes de enviar un teléfono o un enlace de
 * pago y el dato oculto con su porqué. `?variante=` sugerencia · sugerencias-cargando · telefono · bloqueado-envio ·
 * error-envio · reportar · reporte-enviado · bloquear · bloqueada · te-bloqueo · no-supo · cargando · opciones · adjuntar.
 */
import { AreaTexto, Avatar, Campo } from "@clover/ui-movil";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Image, ScrollView, View, type ScrollViewInstance } from "react-native";
import { formatearFecha, ocultarContactos, type Conversacion, type Mensaje, type Rifa } from "@clover/datos-rifadores";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { Boton, BotonIcono, CajaIcono, Dialogo, Enlace, ErrorCarga, Fila, Hoja, Icono, Lista, Pantalla, Tarjeta, Texto } from "@/locales";
import { color, espacio, esquina, margen } from "@/tema";
import {
  AvisoAbajo,
  AvisoBloqueo,
  BarraEscritura,
  BarraReemplazada,
  Burbuja,
  BurbujasEsqueleto,
  FilaRadio,
  FilaSugerencias,
  iniciales as inicialesDe,
  LineaSugerido,
  MarcoHilo,
  NotaHilo,
  PildoraSugerencias,
  SeparadorFecha,
  TarjetaFlotante,
  TarjetaRifaChat,
  useAviso,
  type TipoBurbuja,
} from "@/flujos/f7/chat";
import { bandeja, useBandeja } from "@/flujos/f7/estado-bandeja";
import { ANTES_DE_ENVIAR, AVISO_GRUPO, AVISO_PRIVADO, CHAT_LAURA, CODIGO_REPORTE, MOTIVOS_REPORTE, sugerenciasChat, YA_OCULTO, type MensajeGuion } from "@/flujos/f7/guion";
import { HojaAdjuntar } from "@/flujos/f7/menus";
import { avisosDe, detectarContactos, partesDeMensaje, type Parte } from "@/flujos/f7/ocultos";

interface Vista {
  id: string;
  tipo: TipoBurbuja;
  partes: Parte[];
  hora: string;
  autor?: string;
  foto?: string;
  /** Manda la tarjeta de la rifa. */
  rifa?: boolean;
  /** Recién enviado por ti: lleva «Enviado» debajo. */
  nuevo?: boolean;
  leido?: boolean;
  error?: boolean;
  original?: string;
}

const SOPORTE = { pathname: "/cuenta/historial", params: { segmento: "soporte" } } as const;

const tipoDe = (autor: Mensaje["autor"] | MensajeGuion["autor"]): TipoBurbuja => (autor === "rifador" ? "propia" : autor === "automatica" ? "automatica" : "ajena");

const deGuion = (m: MensajeGuion): Vista => ({ id: m.id, tipo: tipoDe(m.autor), partes: partesDeMensaje(m.texto, m.avisos), hora: m.hora, leido: m.leido });

/** En un grupo el mensaje viene como «andres.m: texto»: se separa quién lo dijo. */
const deRepo = (m: Mensaje, grupo: boolean): Vista => {
  const alias = grupo && m.autor === "comprador" ? /^([\w.]{3,20}): /.exec(m.texto) : null;
  return {
    id: m.id,
    tipo: tipoDe(m.autor),
    autor: alias?.[1],
    partes: partesDeMensaje(alias ? m.texto.slice(alias[0].length) : m.texto, m.avisos),
    hora: m.instante.slice(11, 16),
  };
};

const TELEFONO_RIFADOR = "Si prefieres, llámame al 300 000 0000";
const HORAS = ["09:38", "09:40", "09:41"];
/** Fecha y hora de Bogotá, para lo que se escribe con la API. */
const ahoraEnBogota = () => new Date(Date.now() - 5 * 3600_000).toISOString();

function inicialesGuion(variante: string, rifa: Rifa): MensajeGuion[] {
  const base = [...CHAT_LAURA];
  if (["telefono", "bloqueado-envio"].includes(variante)) base.push({ id: "s1", autor: "rifador", texto: sugerenciasChat(rifa)[0] ?? "", hora: "09:38" });
  if (variante === "no-supo") {
    base.push({ id: "n1", autor: "comprador", texto: "¿Te puedo pagar por transferencia directa y me guardas el número?", hora: "09:39" });
    base.push({ id: "n2", autor: "automatica", texto: "Le pasé tu pregunta a Motos del Valle S.A.S. Te responde por este chat.", hora: "09:39" });
  }
  return base;
}

/** Quién está del otro lado, entre volver y el nombre. */
const inicioDe = (alias: string, grupo: boolean) =>
  grupo ? <CajaIcono icono="usuarios" tamanoIcono={20} /> : <Avatar nombre={alias} iniciales={inicialesDe(alias)} tamano={48} decorativo style={{ width: 44, height: 44, borderRadius: 22 }} />;

export default function ConversacionComprador() {
  const { conversacion: id = "CV-laura", variante = "" } = useLocalSearchParams<{ conversacion: string; variante?: string }>();
  const repo = useRepositorio();
  const guionizada = id === "CV-laura";
  const carga = useCarga(
    async (r) => {
      const conversaciones = await r.listarConversaciones();
      const conv = conversaciones.find((c) => c.id === id);
      if (!conv) throw new Error("No encontramos la conversación.");
      // Un grupo no tiene rifa: con la API no se le pone la del ejemplo.
      const rifa = conv.rifaId || r.origen === "ejemplo" ? await r.obtenerRifa(conv.rifaId ?? "RF-00142") : null;
      const mensajes = guionizada ? [] : await r.listarMensajes(id);
      return { conv, rifa, mensajes };
    },
    [id],
  );
  const sugerenciasRepo = useCarga((r) => r.sugerenciasAsistente("chat", id), [id]);

  if (variante !== "cargando" && carga.estado === "error") {
    return (
      <Pantalla cabecera={{ titulo: "Conversación" }}>
        <ErrorCarga titulo="No pudimos cargar la conversación" mensaje="Tus mensajes siguen guardados. Vuelve a intentar." onReintentar={carga.reintentar} />
      </Pantalla>
    );
  }
  if (variante === "cargando" || carga.estado !== "listo") {
    return (
      <Pantalla fija cabecera={guionizada ? { titulo: "laura.r", subtitulo: "Compró 1 boleto", inicio: inicioDe("laura.r", false) } : { titulo: "Conversación" }}>
        <MarcoHilo pie={<BarraEscritura valor="" onCambio={() => undefined} onEnviar={() => undefined} onAdjuntar={() => undefined} deshabilitado />}>
          {() => (
            <View style={{ paddingHorizontal: margen, paddingTop: espacio[5] }}>
              <BurbujasEsqueleto />
            </View>
          )}
        </MarcoHilo>
      </Pantalla>
    );
  }
  const { conv, rifa, mensajes } = carga.datos;
  const api = repo.origen === "api";
  const sugerencias = guionizada && rifa ? sugerenciasChat(rifa) : sugerenciasRepo.estado === "listo" ? sugerenciasRepo.datos.filter((s) => s.aplicable).map((s) => s.texto) : [];
  return (
    <Chat
      key={id}
      conv={conv}
      rifa={rifa}
      iniciales={guionizada && rifa ? inicialesGuion(variante, rifa).map(deGuion) : mensajes.map((m) => deRepo(m, conv.tipo === "grupo"))}
      dia={api ? (conv.instante.slice(0, 10) === ahoraEnBogota().slice(0, 10) ? "Hoy" : formatearFecha(conv.instante)) : guionizada || conv.instante.startsWith("2026-11-30") ? "Hoy" : conv.instante.startsWith("2026-11-29") ? "Ayer" : conv.instante.slice(0, 10).split("-").reverse().join("/")}
      sugerencias={sugerencias}
      sugerenciasCargando={variante === "sugerencias-cargando" || sugerenciasRepo.estado === "cargando"}
      variante={variante}
      enviar={(t) => repo.enviarMensaje(id, t)}
      reportar={(m) => repo.reportarConversacion(id, m)}
      bloquear={() => repo.bloquearConversacion(id)}
      desbloquear={() => repo.desbloquearConversacion(id)}
      api={api}
    />
  );
}

function Chat({
  conv,
  rifa,
  iniciales,
  dia,
  sugerencias,
  sugerenciasCargando,
  variante,
  enviar,
  reportar,
  bloquear,
  desbloquear,
  api,
}: {
  conv: Conversacion;
  rifa: Rifa | null;
  iniciales: Vista[];
  dia: string;
  sugerencias: string[];
  sugerenciasCargando: boolean;
  variante: string;
  enviar: (texto: string) => Promise<Mensaje>;
  reportar: (motivo: string) => Promise<void>;
  bloquear: () => Promise<Conversacion>;
  desbloquear: () => Promise<Conversacion>;
  /** Con la API: horas reales y sin adjuntos, que el servidor todavía no recibe. */
  api: boolean;
}) {
  const primera = sugerencias[0] ?? "";
  const scroll = useRef<ScrollViewInstance>(null);
  const [mensajes, setMensajes] = useState<Vista[]>(() => {
    if (variante === "bloqueado-envio") {
      const f = ocultarContactos(TELEFONO_RIFADOR);
      return [...iniciales, { id: "t1", tipo: "propia", partes: partesDeMensaje(f.texto, f.avisos, TELEFONO_RIFADOR), hora: "09:40", nuevo: true }];
    }
    if (variante === "error-envio") return [...iniciales, { id: "e1", tipo: "propia", partes: [{ tipo: "texto", texto: primera }], hora: "09:38", error: true, original: primera }];
    return iniciales;
  });
  const [borrador, setBorrador] = useState(variante === "sugerencia" ? primera : variante === "telefono" ? TELEFONO_RIFADOR : "");
  const [deSugerencia, setDeSugerencia] = useState(variante === "sugerencia");
  const [ocultarSug, setOcultarSug] = useState(false);
  const [revisar, setRevisar] = useState(variante === "telefono");
  const [opciones, setOpciones] = useState(variante === "opciones");
  const [adjuntar, setAdjuntar] = useState(variante === "adjuntar");
  const [hojaReporte, setHojaReporte] = useState(variante === "reportar");
  const [motivo, setMotivo] = useState<string | null>(null);
  const [detalles, setDetalles] = useState("");
  const [enviandoReporte, setEnviandoReporte] = useState(false);
  const [reporteListo, setReporteListo] = useState(variante === "reporte-enviado");
  const [dialogoBloquear, setDialogoBloquear] = useState(variante === "bloquear");
  const [bloqueada, setBloqueada] = useState(variante === "bloqueada" || Boolean(conv.bloqueada));
  const silenciada = useBandeja().silenciadas.includes(conv.id);
  const { aviso, mostrar, cerrar } = useAviso();
  // Lo ya enviado en la variante cuenta para la hora del siguiente eco (09:38 → 09:40 → 09:41).
  const enviados = useRef(["telefono", "bloqueado-envio", "error-envio"].includes(variante) ? 1 : 0);
  const alias = conv.titulo;
  const esGrupo = conv.tipo === "grupo";
  const teBloqueo = variante === "te-bloqueo";
  const puedeEscribir = !bloqueada && !teBloqueo;

  const alFinal = () => scroll.current?.scrollToEnd({ animated: false });
  useEffect(() => {
    const t = setTimeout(alFinal, 50);
    return () => clearTimeout(t);
  }, [mensajes.length]);

  const agregar = (m: Omit<Vista, "id" | "hora" | "tipo">, reintento?: string): string => {
    const local: Vista = { ...m, id: reintento ?? `l${enviados.current}`, tipo: "propia", nuevo: true, hora: api ? ahoraEnBogota().slice(11, 16) : HORAS[Math.min(enviados.current, HORAS.length - 1)] ?? "09:41" };
    enviados.current += 1;
    setMensajes((ms) => (reintento ? ms.map((x) => (x.id === reintento ? local : x)) : [...ms, local]));
    return local.id;
  };
  const mandar = async (texto: string, reintento?: string) => {
    const f = ocultarContactos(texto);
    const id = agregar({ partes: partesDeMensaje(f.texto, f.avisos, texto), original: texto }, reintento);
    setBorrador("");
    setDeSugerencia(false);
    setRevisar(false);
    try {
      await enviar(texto);
    } catch {
      setMensajes((ms) => ms.map((m) => (m.id === id ? { ...m, error: true } : m)));
    }
  };

  const enBorrador = detectarContactos(borrador);
  const antes = revisar && enBorrador[0] ? ANTES_DE_ENVIAR[enBorrador.includes("telefono") ? "telefono" : "enlace-pago"] : null;
  const haySugerencias = puedeEscribir && !esGrupo && !borrador.trim() && !mensajes.some((m) => m.nuevo || m.error) && (sugerenciasCargando || sugerencias.length > 0);
  const ultimo = mensajes[mensajes.length - 1];

  if (reporteListo) {
    return (
      <Pantalla cabecera={{ atras: () => setReporteListo(false) }}>
        <View style={{ paddingTop: 72, gap: espacio[4] }} accessibilityLiveRegion="polite">
          <View style={[esquina.bloque, { width: 96, height: 96, alignItems: "center", justifyContent: "center", backgroundColor: color.energia }]}>
            <Icono nombre="check" tamano={48} color={color.sobreEnergia} />
          </View>
          <Texto nivel="h1">Recibimos tu reporte</Texto>
          <Texto tono="secundario">{api ? "" : `Código ${CODIGO_REPORTE}. `}Una persona de Clover lo revisa y te contamos qué decidió.</Texto>
          <View style={{ gap: 10, marginTop: espacio[2] }}>
            <Boton bloque texto="Volver a Mensajes" onPress={() => router.replace("/mensajes")} />
            {!esGrupo && !bloqueada ? (
              <Boton
                bloque
                variante="secundario"
                texto={`Bloquear a ${alias}`}
                onPress={() => {
                  setReporteListo(false);
                  setDialogoBloquear(true);
                }}
              />
            ) : null}
          </View>
        </View>
      </Pantalla>
    );
  }

  const pie = bloqueada ? (
    <BarraReemplazada
      texto={`Bloqueaste a ${alias}`}
      accion={{
        texto: "Desbloquear",
        onPress: () =>
          void desbloquear().then(
            () => {
              setBloqueada(false);
              bandeja.desbloquear(conv.id);
              mostrar(`Desbloqueaste a ${alias}.`);
            },
            () => mostrar(`No pudimos desbloquear a ${alias}. Inténtalo de nuevo.`, { icono: "alerta" }),
          ),
      }}
    />
  ) : teBloqueo ? (
    <BarraReemplazada texto="Ya no puedes escribirle a esta persona. Si ganó y falta la entrega, habla con Soporte." accion={{ texto: "Escribir a Soporte", onPress: () => router.push(SOPORTE) }} />
  ) : (
    <BarraEscritura
      valor={borrador}
      onCambio={(v) => {
        setBorrador(v);
        setRevisar(false);
        if (!v) setDeSugerencia(false);
      }}
      onEnviar={() => (enBorrador.length ? setRevisar(true) : void mandar(borrador))}
      onAdjuntar={api ? undefined : () => setAdjuntar(true)}
      arriba={
        antes ? (
          <TarjetaFlotante icono="candado" titulo={antes.titulo} texto={antes.texto(alias)}>
            <Boton compacto style={{ flex: 1 }} texto="Editar" onPress={() => setRevisar(false)} />
            <Boton compacto style={{ flex: 1 }} variante="secundario" texto="Enviar oculto" onPress={() => void mandar(borrador)} />
          </TarjetaFlotante>
        ) : deSugerencia && borrador ? (
          <View style={{ paddingHorizontal: margen, paddingTop: espacio[2] }}>
            <LineaSugerido
              onQuitar={() => {
                setBorrador("");
                setDeSugerencia(false);
              }}
            />
          </View>
        ) : null
      }
    />
  );

  const deOpciones = (accion: () => void) => () => {
    setOpciones(false);
    accion();
  };

  return (
    <Pantalla
      fija
      cabecera={{
        titulo: alias,
        inicio: inicioDe(alias, esGrupo),
        subtitulo: esGrupo ? `${conv.miembros ?? 0} miembros` : conv.id === "CV-laura" ? "Compró 1 boleto" : api ? (rifa?.titulo ?? "") : "Compra en esta rifa",
        acciones: <BotonIcono relleno icono="mas-opciones" etiqueta="Más opciones" onPress={() => setOpciones(true)} />,
      }}
    >
      <MarcoHilo pie={pie} aviso={(abajo) => <AvisoAbajo aviso={aviso} onCerrar={cerrar} abajo={abajo} />}>
        {(hueco) => (
          <ScrollView
            ref={scroll}
            style={{ flex: 1 }}
            onContentSizeChange={alFinal}
            onLayout={alFinal}
            contentContainerStyle={{ paddingHorizontal: margen, paddingTop: 10, gap: 14 }}
            keyboardShouldPersistTaps="handled"
          >
            {esGrupo || !rifa ? null : <TarjetaRifaChat rifa={rifa} onPress={() => router.push({ pathname: "/rifa/[id]/panel", params: { id: rifa.id } })} />}
            <NotaHilo>{esGrupo ? AVISO_GRUPO : AVISO_PRIVADO}</NotaHilo>
            <SeparadorFecha texto={dia} />
            {mensajes.map((m) => {
              const avisos = avisosDe(m.partes);
              return (
                <View key={m.id} style={{ gap: espacio[2] }}>
                  {m.rifa && rifa ? (
                    <View style={{ width: 284, alignSelf: "flex-end" }}>
                      <TarjetaRifaChat rifa={rifa} onPress={() => router.push({ pathname: "/rifa/[id]/panel", params: { id: rifa.id } })} />
                    </View>
                  ) : (
                    <Burbuja
                      tipo={m.tipo}
                      autor={m.autor}
                      partes={m.partes}
                      hora={m.hora}
                      foto={m.foto ? <Image source={{ uri: m.foto }} style={{ width: 236, height: 170, borderRadius: 12 }} accessibilityLabel="Foto que enviaste" /> : undefined}
                      pie={m.nuevo && m === ultimo ? "Enviado" : undefined}
                      leido={m.leido}
                      error={m.error}
                      onReintentar={() => m.original && void mandar(m.original, m.id)}
                    />
                  )}
                  {m.tipo === "automatica" ? (
                    <View style={{ alignSelf: "flex-end" }}>
                      <Enlace etiqueta="Corregir esta respuesta automática" onPress={() => router.push("/cuenta/respuestas-automaticas")}>
                        Corregir esta respuesta
                      </Enlace>
                    </View>
                  ) : null}
                  {avisos.map((a) => (
                    <AvisoBloqueo key={a} aviso={a} propio={m.tipo === "propia"} texto={m.tipo === "propia" ? YA_OCULTO[a](alias) : undefined} />
                  ))}
                </View>
              );
            })}
            {variante === "no-supo" ? (
              <Tarjeta variante="menta" style={{ flexDirection: "row", gap: 10 }}>
                <Icono nombre="info" tamano={20} color={color.sobreEnergia} />
                <Texto nivel="pieFuerte" style={{ flex: 1 }}>
                  El asistente no contesta sobre pagos por fuera. Te toca a ti.
                </Texto>
              </Tarjeta>
            ) : null}
            {haySugerencias ? (
              ocultarSug ? (
                <PildoraSugerencias onPress={() => setOcultarSug(false)} />
              ) : (
                <FilaSugerencias
                  sugerencias={sugerencias}
                  cargando={sugerenciasCargando}
                  onElegir={(t) => {
                    setBorrador(t);
                    setDeSugerencia(true);
                  }}
                  onOcultar={() => setOcultarSug(true)}
                />
              )
            ) : null}
            {/* Un bloque y no relleno: en web el relleno no avisa que cambió el alto y el último mensaje quedaría tapado. */}
            <View style={{ height: Math.max(0, hueco - 14) }} />
          </ScrollView>
        )}
      </MarcoHilo>

      <HojaAdjuntar visible={adjuntar} onCerrar={() => setAdjuntar(false)} onFoto={(foto) => agregar({ partes: [], foto })} onRifa={() => agregar({ partes: [], rifa: true })} />

      <Hoja visible={opciones} onCerrar={() => setOpciones(false)} titulo={alias}>
        <Lista suelta>
          <Fila
            icono="silencio"
            titulo={silenciada ? "Volver a avisarme" : "Silenciar"}
            onPress={deOpciones(() => {
              bandeja.silenciar(conv.id, !silenciada);
              mostrar(silenciada ? `Ya te avisamos de ${alias}.` : `Silenciaste a ${alias}.`);
            })}
          />
          <Fila
            icono="mensajes"
            titulo="Marcar como no leída"
            onPress={deOpciones(() => {
              bandeja.marcar(conv.id, 1);
              router.replace("/mensajes");
            })}
          />
          <Fila
            icono="archivar"
            titulo="Archivar"
            onPress={deOpciones(() => {
              bandeja.archivar(conv.id);
              router.replace("/mensajes");
            })}
          />
          {esGrupo ? null : <Fila icono="automatica" titulo="Respuestas automáticas" onPress={deOpciones(() => router.push("/cuenta/respuestas-automaticas"))} />}
          <Fila icono="reportar" titulo="Reportar" onPress={deOpciones(() => setHojaReporte(true))} />
          {esGrupo || bloqueada ? null : <Fila icono="bloquear" titulo="Bloquear" onPress={deOpciones(() => setDialogoBloquear(true))} />}
        </Lista>
      </Hoja>

      <Hoja
        visible={hojaReporte}
        onCerrar={() => setHojaReporte(false)}
        titulo={`¿Qué pasó ${esGrupo ? "en" : "con"} ${alias}?`}
        accion={
          <Boton
            bloque
            texto="Enviar el reporte"
            deshabilitado={!motivo}
            cargando={enviandoReporte}
            onPress={async () => {
              setEnviandoReporte(true);
              try {
                await reportar(`${motivo ?? ""}${detalles.trim() ? ` · ${detalles.trim()}` : ""}`);
                setHojaReporte(false);
                setReporteListo(true);
              } catch {
                setHojaReporte(false);
                mostrar("No pudimos enviar tu reporte. Inténtalo de nuevo.", { icono: "alerta" });
              }
              setEnviandoReporte(false);
            }}
          />
        }
      >
        <View accessibilityRole="radiogroup" accessibilityLabel="Qué pasó">
          <Lista suelta>
            {MOTIVOS_REPORTE.map((m) => (
              <FilaRadio key={m} marcada={motivo === m} titulo={m} onPress={() => setMotivo(m)} />
            ))}
          </Lista>
        </View>
        {motivo ? (
          <Campo etiqueta="Detalles" opcional>
            <AreaTexto valor={detalles} onChangeText={setDetalles} marcador="Escribe lo que pasó" filas={3} maxLength={500} />
          </Campo>
        ) : null}
        <Texto nivel="pie" tono="secundario">
          Clover recibe los últimos 20 mensajes, con lo que ocultamos. {esGrupo ? "El grupo" : alias} no se entera.
        </Texto>
      </Hoja>

      <Dialogo
        visible={dialogoBloquear}
        titulo={`¿Bloquear a ${alias}?`}
        texto="No podrá escribirte. Sus boletos siguen vigentes y participa en el sorteo igual."
        confirmar={{
          texto: "Bloquear",
          peligro: true,
          onPress: () => {
            setDialogoBloquear(false);
            setBloqueada(true);
            bandeja.desbloquear(conv.id, false);
            void bloquear().catch(() => {
              setBloqueada(false);
              mostrar(`No pudimos bloquear a ${alias}. Inténtalo de nuevo.`, { icono: "alerta" });
            });
          },
        }}
        cancelar={{ texto: "Cancelar", onPress: () => setDialogoBloquear(false) }}
      />
    </Pantalla>
  );
}
