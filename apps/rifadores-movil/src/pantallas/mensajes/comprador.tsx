/** R23 · La conversación con un comprador: de qué rifa se habla, sugerencias que solo llenan la caja, fotos, rifa y bloqueo. */
import { Avatar } from "@clover/ui-movil";
import { ErrorRepositorio, type Conversacion, type FichaComprador, type Rifa } from "@clover/datos-rifadores";
import { router } from "expo-router";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { View } from "react-native";
import { useAdjuntos } from "@/datos/adjuntos";
import { useMensajesNuevos } from "@/datos/enVivo";
import { codigoServidor, mensajeServidor } from "@/datos/errores";
import { useCarga, useRepositorio, useUltimos } from "@/datos/repositorio";
import {
  AvisoAbajo,
  BarraEscritura,
  BarraReemplazada,
  BurbujasEsqueleto,
  FilaSugerencias,
  iniciales,
  LineaSugerido,
  MarcoHilo,
  NotaHilo,
  PildoraSugerencias,
  TarjetaFlotante,
  TarjetaRifaChat,
  useAviso,
} from "@/flujos/f7/chat";
import { bandeja, conCambios, useAjustar, useBandeja } from "@/flujos/f7/estado-bandeja";
import { ANTES_DE_ENVIAR, AVISO_PRIVADO, CHAT_LAURA, sugerenciasChat } from "@/flujos/f7/guion";
import { HojaAdjuntar } from "@/flujos/f7/menus";
import { detectarContactos, partesDeMensaje } from "@/flujos/f7/ocultos";
import { Boton, BotonIcono, Dialogo, ErrorCarga, Fila, Hoja, Lista, Pantalla } from "@/locales";
import { espacio, margen } from "@/tema";
import { Desplazable, hoyDe, Mensajes, useEnvio } from "./hilo";
import { juntar, lineaDe, relacion, type Linea } from "./logica";
import { HojaReporte, ReporteRecibido } from "./reporte";

const SOPORTE = { pathname: "/cuenta/historial", params: { segmento: "soporte" } } as const;
const TELEFONO_RIFADOR = "Si prefieres, llámame al 300 000 0000";

export const AvatarAlias = ({ alias, foto, lado = 44 }: { alias: string; foto?: string; lado?: number }) => (
  <Avatar nombre={alias} iniciales={iniciales(alias)} imagen={foto} tamano={lado > 60 ? 72 : 48} decorativo style={{ width: lado, height: lado, borderRadius: lado / 2 }} />
);

interface Datos {
  mensajes: Linea[];
  rifa: Rifa | null;
  ficha: FichaComprador | null;
  /** No hay ficha porque la otra persona te bloqueó. */
  teBloqueo: boolean;
}

/** La conversación guionizada de los datos de ejemplo. */
function guion(variante: string, rifa: Rifa | null): Linea[] {
  const en = (id: string, tipo: Linea["tipo"], texto: string, hora: string, mas: Partial<Linea> = {}): Linea => ({ id, tipo, partes: partesDeMensaje(texto), instante: `2026-11-30T${hora}:00-05:00`, ...mas });
  const base: Linea[] = CHAT_LAURA.map((m) =>
    en(m.id, m.autor === "rifador" ? "propia" : m.autor === "automatica" ? "automatica" : "ajena", m.texto, m.hora, { partes: partesDeMensaje(m.texto, m.avisos), ...(m.leido ? { leido: true } : {}) }),
  );
  if (["telefono", "bloqueado-envio"].includes(variante) && rifa) base.push(en("s1", "propia", sugerenciasChat(rifa)[0] ?? "", "09:38"));
  if (variante === "bloqueado-envio") base.push(en("t1", "propia", "", "09:40", { partes: partesDeMensaje("Si prefieres, llámame al ••••", ["telefono"]) }));
  if (variante === "no-supo") {
    base.push(en("n1", "ajena", "¿Te puedo pagar por transferencia directa y me guardas el número?", "09:39"));
    base.push(en("n2", "automatica", "Le pasé tu pregunta a Motos del Valle S.A.S. Te responde por este chat.", "09:39"));
  }
  return base;
}

export function ChatComprador({ conv: leida, variante }: { conv: Conversacion; variante: string }) {
  const repo = useRepositorio();
  const { id, titulo: alias } = leida;
  const conv = conCambios(leida, useBandeja());
  const guionizada = repo.origen === "ejemplo" && id === "CV-laura";
  const carga = useCarga(
    async (r): Promise<Datos> => {
      let teBloqueo = false;
      const [mensajes, rifa, ficha] = await Promise.all([
        r.listarMensajes(id),
        // Sin la rifa, la conversación se lee igual.
        leida.rifaId ? r.obtenerRifa(leida.rifaId).catch(() => null) : null,
        r.obtenerFichaComprador(id).catch((e: unknown) => {
          teBloqueo = codigoServidor(e) === "PERFIL_NO_DISPONIBLE";
          return null;
        }),
      ]);
      return {
        mensajes: guionizada ? guion(variante, rifa) : mensajes.map((m) => lineaDe(m)),
        rifa,
        ficha,
        teBloqueo,
      };
    },
    [id],
  );
  const d = useUltimos(carga.datos);
  const lineasLeidas = d?.mensajes ?? [];
  // Solo se piden para contestar: cambian cuando la otra persona escribe, no con cada mensaje tuyo.
  const porContestar = lineasLeidas.findLast((m) => m.tipo === "ajena")?.id ?? null;
  const contestada = lineasLeidas.length === 0 || lineasLeidas[lineasLeidas.length - 1]?.tipo === "propia";
  const pide = Boolean(d) && !contestada && !guionizada;
  const propuestas = useCarga(async (r) => (pide ? (await r.sugerenciasAsistente("chat", id).catch(() => [])).filter((s) => s.aplicable).map((s) => s.texto) : []), [id, porContestar, pide]);
  const sugerencias = guionizada && d?.rifa ? sugerenciasChat(d.rifa) : (propuestas.datos ?? []);
  const { aviso, mostrar, cerrar } = useAviso();
  const alerta = useCallback((m: string) => mostrar(m, { icono: "alerta" }), [mostrar]);
  const ajustar = useAjustar(alerta);
  const [cerradaPorOtro, setCerradaPorOtro] = useState(variante === "te-bloqueo");
  const alFallar = useCallback(
    (e: unknown) => {
      if (codigoServidor(e) === "NO_PUEDES_ESCRIBIR") return setCerradaPorOtro(true);
      const m = mensajeServidor(e);
      if (m) alerta(m);
    },
    [alerta],
  );
  const primera = sugerencias[0] ?? "";
  const { locales, enviar, reintentar } = useEnvio(id, false, {
    iniciales: variante === "error-envio" ? [{ id: "e1", tipo: "propia", partes: partesDeMensaje("No es nuestro. Los boletos solo se pagan dentro de Clover, en la ficha de la rifa."), instante: "2026-11-30T09:38:00-05:00", estado: "error" }] : [],
    alFallar,
  });
  useMensajesNuevos(carga.recargar);
  // La estás viendo: lo que llega queda leído, y la bandeja lo sabe.
  const instante = conv.instante;
  useEffect(() => {
    bandeja.marcar({ id, instante }, 0);
  }, [id, instante]);

  const [borrador, setBorrador] = useState(variante === "telefono" ? TELEFONO_RIFADOR : "");
  const [deSugerencia, setDeSugerencia] = useState(variante === "sugerencia");
  const [ocultarSug, setOcultarSug] = useState(false);
  const [revisar, setRevisar] = useState(variante === "telefono");
  const [opciones, setOpciones] = useState(variante === "opciones");
  const [adjuntar, setAdjuntar] = useState(variante === "adjuntar");
  const [elegirRifa, setElegirRifa] = useState<Rifa[] | null>(null);
  const [reportar, setReportar] = useState(variante === "reportar");
  const [reportada, setReportada] = useState(variante === "reporte-enviado");
  const [bloquear, setBloquear] = useState(variante === "bloquear");
  const [ocupado, setOcupado] = useState(false);
  const fotos = useAdjuntos("adjunto_mensaje");

  const bloqueada = Boolean(conv.bloqueada) || (variante === "bloqueada" && conv.bloqueada === undefined);
  const teBloqueo = !bloqueada && (cerradaPorOtro || Boolean(d?.teBloqueo));
  const texto = variante === "sugerencia" && deSugerencia && !borrador ? primera : borrador;
  const ponerTexto = (v: string) => {
    setBorrador(v);
    setRevisar(false);
    if (!v) setDeSugerencia(false);
  };
  const lineas = d ? juntar(d.mensajes, locales) : locales;
  const contactos = detectarContactos(texto);
  const antes = revisar && contactos[0] ? ANTES_DE_ENVIAR[contactos.includes("telefono") ? "telefono" : "enlace-pago"] : null;
  const pensando = variante === "sugerencias-cargando" || (pide && propuestas.estado === "cargando");
  // Sugieren qué contestar: si lo último lo escribiste tú, no hay nada que contestar.
  const haySugerencias = !bloqueada && !teBloqueo && !texto.trim() && !locales.length && (pensando || (sugerencias.length > 0 && !contestada));

  const mandar = () => {
    enviar({ texto: texto.trim() });
    ponerTexto("");
  };
  const pedirRifa = async () => {
    try {
      const enVenta = (await repo.listarRifas()).filter((r) => r.estado === "En venta");
      if (!enVenta.length) return alerta("No tienes rifas en venta para enviar.");
      const [una] = enVenta;
      if (enVenta.length === 1 && una) enviar({ texto: "", rifaId: una.id });
      else setElegirRifa(enVenta);
    } catch {
      alerta("No pudimos cargar tus rifas. Inténtalo de nuevo.");
    }
  };
  const hacerBloqueo = async (si: boolean) => {
    setOcupado(true);
    try {
      await (si ? repo.bloquearConversacion(id) : repo.desbloquearConversacion(id));
      bandeja.bloquear(id, si);
      if (!si) {
        mostrar(`Desbloqueaste a ${alias}.`);
        carga.recargar();
      }
      setReportada(false);
    } catch (e) {
      alerta(e instanceof ErrorRepositorio && e.codigo === "invalido" ? e.message : `No pudimos ${si ? "bloquear" : "desbloquear"} a ${alias}. Inténtalo de nuevo.`);
    }
    setOcupado(false);
    setBloquear(false);
  };

  const cabecera = {
    titulo: alias,
    inicio: <AvatarAlias alias={alias} foto={conv.foto} />,
    ...(d ? { subtitulo: guionizada ? "Compró 1 boleto" : relacion(d.ficha, conv.rifaId) } : {}),
    acciones: <BotonIcono relleno icono="mas-opciones" etiqueta="Más opciones" onPress={() => setOpciones(true)} />,
  };
  const dialogoBloquear = (
    <Dialogo
      visible={bloquear}
      titulo={`¿Bloquear a ${alias}?`}
      texto="No podrá escribirte. Sus boletos siguen vigentes y participa en el sorteo igual."
      confirmar={{ texto: "Bloquear", peligro: true, onPress: () => !ocupado && void hacerBloqueo(true) }}
      cancelar={{ texto: "Cancelar", onPress: () => setBloquear(false) }}
    />
  );

  if (reportada) {
    return (
      <>
        <ReporteRecibido alias={alias} onVolver={() => setReportada(false)} {...(bloqueada ? {} : { onBloquear: () => setBloquear(true) })} />
        {dialogoBloquear}
      </>
    );
  }
  if (!d || variante === "cargando") {
    if (carga.estado === "error") {
      return (
        <Pantalla cabecera={{ titulo: alias }}>
          <ErrorCarga titulo="No pudimos cargar la conversación" mensaje="Tus mensajes siguen guardados. Vuelve a intentar." onReintentar={carga.reintentar} />
        </Pantalla>
      );
    }
    return <HiloCargando cabecera={cabecera} />;
  }

  const pie: ReactNode = bloqueada ? (
    <BarraReemplazada texto={`Bloqueaste a ${alias}`} accion={{ texto: "Desbloquear", onPress: () => !ocupado && void hacerBloqueo(false) }} />
  ) : teBloqueo ? (
    <BarraReemplazada texto="Ya no puedes escribirle a esta persona. Si ganó y falta la entrega, habla con Soporte." accion={{ texto: "Escribir a Soporte", onPress: () => router.push(SOPORTE) }} />
  ) : (
    <BarraEscritura
      valor={texto}
      onCambio={ponerTexto}
      onEnviar={() => (contactos.length ? setRevisar(true) : mandar())}
      onAdjuntar={() => setAdjuntar(true)}
      arriba={
        antes ? (
          <TarjetaFlotante icono="candado" titulo={antes.titulo} texto={antes.texto(alias)}>
            <Boton compacto style={{ flex: 1 }} texto="Editar" onPress={() => setRevisar(false)} />
            <Boton compacto style={{ flex: 1 }} variante="secundario" texto="Enviar oculto" onPress={mandar} />
          </TarjetaFlotante>
        ) : deSugerencia && texto ? (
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
  const con = (accion: () => void) => () => {
    setOpciones(false);
    accion();
  };
  const silenciada = Boolean(conv.silenciada);

  return (
    <Pantalla fija cabecera={cabecera}>
      <MarcoHilo pie={pie} aviso={(abajo) => <AvisoAbajo aviso={aviso} onCerrar={cerrar} abajo={abajo} />}>
        {(hueco) => (
          <Desplazable cuantos={lineas.length} hueco={hueco}>
            {d.rifa ? <TarjetaRifaChat rifa={d.rifa} onPress={() => d.rifa && router.push({ pathname: "/rifa/[id]/panel", params: { id: d.rifa.id } })} /> : null}
            <NotaHilo>{AVISO_PRIVADO}</NotaHilo>
            {lineas.length ? <Mensajes lineas={lineas} hoy={hoyDe(repo.origen)} alias={alias} onReintentar={reintentar} /> : <NotaHilo>{`Aún no hay mensajes con ${alias}`}</NotaHilo>}
            {haySugerencias ? (
              ocultarSug ? (
                <PildoraSugerencias onPress={() => setOcultarSug(false)} />
              ) : (
                <FilaSugerencias
                  sugerencias={sugerencias}
                  cargando={pensando}
                  onElegir={(t) => {
                    setBorrador(t);
                    setDeSugerencia(true);
                  }}
                  onOcultar={() => setOcultarSug(true)}
                />
              )
            ) : null}
          </Desplazable>
        )}
      </MarcoHilo>

      <HojaAdjuntar visible={adjuntar} onCerrar={() => setAdjuntar(false)} fotos={fotos} onFoto={(foto) => enviar({ texto: "", foto })} onRifa={() => void pedirRifa()} />
      <Hoja visible={elegirRifa !== null} onCerrar={() => setElegirRifa(null)} titulo="¿Qué rifa le envías?">
        <View style={{ gap: 10 }}>
          {elegirRifa?.map((r) => (
            <TarjetaRifaChat
              key={r.id}
              rifa={r}
              onPress={() => {
                setElegirRifa(null);
                enviar({ texto: "", rifaId: r.id });
              }}
            />
          ))}
        </View>
      </Hoja>

      <Hoja visible={opciones} onCerrar={() => setOpciones(false)} titulo={alias}>
        <Lista suelta>
          <Fila icono="perfil" titulo="Ver su perfil" onPress={con(() => router.push({ pathname: "/mensajes/perfil/[id]", params: { id } }))} />
          <Fila
            icono={silenciada ? "volumen" : "silencio"}
            titulo={silenciada ? "Volver a avisarme" : "Silenciar"}
            onPress={con(() => void ajustar(conv, { silenciada: !silenciada }).then((si) => si && mostrar(silenciada ? `Ya te avisamos de ${alias}.` : `Silenciaste a ${alias}.`, { icono: silenciada ? "volumen" : "silencio" })))}
          />
          <Fila icono="mensajes" titulo="Marcar como no leída" onPress={con(() => void ajustar(conv, { noLeida: true }).then((si) => si && router.replace("/mensajes")))} />
          <Fila icono="archivar" titulo={conv.archivada ? "Volver a Mensajes" : "Archivar"} onPress={con(() => void ajustar(conv, { archivada: !conv.archivada }).then((si) => si && router.replace("/mensajes")))} />
          <Fila icono="reportar" titulo="Reportar" onPress={con(() => setReportar(true))} />
          {bloqueada ? null : <Fila icono="bloquear" titulo="Bloquear" onPress={con(() => setBloquear(true))} />}
        </Lista>
      </Hoja>
      <HojaReporte
        visible={reportar}
        id={id}
        alias={alias}
        onCerrar={() => setReportar(false)}
        onListo={() => {
          setReportar(false);
          setReportada(true);
        }}
        onFallo={(e) => {
          setReportar(false);
          alerta(mensajeServidor(e) ?? "No pudimos enviar tu reporte. Inténtalo de nuevo.");
        }}
      />
      {dialogoBloquear}
    </Pantalla>
  );
}

export function HiloCargando({ cabecera }: { cabecera: { titulo: string; subtitulo?: string; inicio?: ReactNode } }) {
  return (
    <Pantalla fija cabecera={cabecera}>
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
