/**
 * C25 · Conversación uno a uno. Con un rifador, arriba la rifa de la que hablan; los teléfonos y enlaces
 * de pago se ocultan con su aviso. Lista invertida anclada al último mensaje y barra pegada al teclado.
 */
import { AVISO_TARJETA, pareceTarjeta, pareceTelefono, textoTusBoletos, type Conversacion, type Mensaje, type Rifa } from "@clover/datos-compradores";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, Pressable, View } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Aviso, BotonIcono, Cabecera, Casilla, Dialogo, ErrorCarga, Esqueleto, Pantalla, Texto } from "@/locales";
import { espacio, margen } from "@/tema";
import { LlegoComoSolicitud, PieSolicitud } from "@/pantallas/cuenta/solicitud-piezas";
import { mensajeError } from "@/pantallas/cuenta/textos";
import { NotaIcono } from "@/pantallas/cuenta/piezas";
import { AvisoBloqueoChat, BarraEscritura, BarraReemplazada, MarcoHilo, copiarTexto } from "./comun/chat";
import { frase, iniciales } from "./comun/datos";
import { useAjustesConversacion } from "./comun/estadoLocal";
import { HojaElegirRifa } from "./comun/elegir-rifa";
import { SelectorFoto } from "./comun/foto";
import { useHilo, useMensajesNuevos, type MensajeLocal } from "./comun/hilo";
import { ElementoHilo, construirFilas } from "./comun/mensajes";
import { AvatarF3, FilaSugerencias, MenuHoja, Nota } from "./comun/piezas";
import { RifaEnChat, lineaRifa } from "./comun/tarjetas";

interface DatosC25 {
  conversacion: Conversacion;
  mensajes: Mensaje[];
  rifa: Rifa | null;
  tusBoletos: string[];
  bloqueadoPorMi: boolean;
  /** Quien quiere escribir: «Van por la misma rifa: la moto…». */
  enComun?: string;
  compartidas?: Rifa[];
  esAmigo?: boolean;
}

const SUGERENCIAS = ["¿Cómo es la entrega?", "¿El premio es nuevo?", "¿Cuándo es el sorteo?"];

export default function C25Conversacion() {
  const { id = "c-motos-del-valle", con } = useLocalSearchParams<{ id: string; con?: string }>();
  const nueva = id === "nuevo";
  const repo = useRepositorio();
  const { avisar } = useApp();
  const { estaSilenciada, ajustar } = useAjustesConversacion();
  const carga = useCarga<DatosC25>(async (r) => {
    if (nueva) {
      const contraparte = con ?? "";
      const rifador = await r.rifador(contraparte).catch(() => null);
      const perfil = rifador ? null : await r.perfilComprador(contraparte);
      const nombre = rifador?.nombre ?? perfil?.alias ?? "";
      const conversacion: Conversacion = {
        /* En la API el chat se crea al enviar el primer mensaje a «nueva-…». */
        id: `${r.modo === "api" ? "nueva" : "nuevo"}-${contraparte}`,
        tipo: rifador ? "rifador" : "comprador",
        nombre,
        verificado: rifador?.verificado,
        vistaPrevia: "",
        fecha: new Date().toISOString(),
        noLeidos: 0,
        contraparteId: contraparte,
        // Si todavía no le sigue, el primer mensaje le llega como solicitud.
        ...(perfil?.aceptaMensajes && perfil.notaMensajes ? { solicitud: "enviada" as const } : {}),
      };
      return { conversacion, mensajes: [], rifa: null, tusBoletos: [], bloqueadoPorMi: false };
    }
    const [conversacion, mensajes, privacidad] = await Promise.all([r.conversacion(id), r.mensajes(id), r.privacidad().catch(() => null)]);
    let rifa: Rifa | null = null;
    let tusBoletos: string[] = [];
    if (conversacion.tipo === "rifador" && conversacion.rifaId) {
      const [ficha, boletos] = await Promise.all([r.rifa(conversacion.rifaId), r.boletos().catch(() => [])]);
      rifa = ficha.rifa;
      tusBoletos = boletos.filter((b) => b.rifa.id === rifa?.id).map((b) => b.boleto.numero);
    }
    const bloqueadoPorMi = privacidad?.bloqueados.some((b) => b.id === conversacion.contraparteId) ?? false;
    let enComun: string | undefined;
    if (conversacion.solicitud === "recibida" && conversacion.contraparteId) {
      const perfil = await r.perfilComprador(conversacion.contraparteId).catch(() => null);
      const comun = perfil?.rifas?.find((x) => x.tuTambien)?.nombre;
      enComun = comun ? `Van por la misma rifa: ${comun}` : perfil?.enComun;
    }
    // Las rifas que alguien compartió en el chat, para verlas con su tarjeta.
    const otras = [...new Set(mensajes.map((m) => m.rifaId).filter((x): x is string => Boolean(x) && x !== rifa?.id))];
    const [compartidas, amigos] = await Promise.all([
      Promise.all(otras.map((x) => r.rifa(x).then((f) => f.rifa).catch(() => null))).then((l) => l.filter((x): x is Rifa => x !== null)),
      conversacion.tipo === "comprador" ? r.amigos().catch(() => []) : [],
    ]);
    const esAmigo = amigos.some((p) => p.id === conversacion.contraparteId);
    return { conversacion, mensajes, rifa, tusBoletos, bloqueadoPorMi, enComun, compartidas, esAmigo };
  }, [id, con]);
  const chatDeApi = nueva && repo.modo === "api";
  const hilo = useHilo(chatDeApi ? `nueva-${con ?? ""}` : id, {
    soloLocal: nueva && !chatDeApi,
    // Es el mismo chat, que ya existe: cambia la dirección sin abrir otra pantalla encima.
    alCrear: (creada) => router.setParams({ id: creada, con: undefined }),
  });
  const [texto, setTexto] = useState("");
  const [avisoTarjeta, setAvisoTarjeta] = useState(false);
  const [menu, setMenu] = useState(false);
  const [adjuntar, setAdjuntar] = useState(false);
  const [elegirRifa, setElegirRifa] = useState(false);
  /** Las que acaba de compartir: todavía no vienen en los datos del chat. */
  const [nuevas, setNuevas] = useState<Rifa[]>([]);
  const [opcionesDe, setOpcionesDe] = useState<MensajeLocal | null>(null);
  const [bloquear, setBloquear] = useState(false);
  const [reportarTambien, setReportarTambien] = useState(false);
  const [teBloquearon, setTeBloquearon] = useState(false);
  const [respondiendo, setRespondiendo] = useState(false);

  useMensajesNuevos(id, carga.estado === "listo" && !nueva, (l) => {
    const conocidas = new Set([carga.datos?.rifa?.id, ...(carga.datos?.compartidas ?? []).map((r) => r.id), ...nuevas.map((r) => r.id)]);
    if (l.some((m) => m.rifaId && !conocidas.has(m.rifaId))) void carga.refrescar();
    else carga.actualizar((d) => ({ ...d, mensajes: l }));
  });
  const filas = useMemo(() => construirFilas([...(carga.datos?.mensajes ?? []), ...hilo.locales]).reverse(), [carga.datos?.mensajes, hilo.locales]);
  const volver = () => (router.canGoBack() ? router.back() : router.replace("/mensajes"));

  if (carga.estado === "cargando") {
    return (
      <Pantalla sinZonaInferior>
        <CabeceraChat onAtras={volver} />
        <View style={{ padding: margen, gap: espacio[4] }} accessibilityRole="progressbar" accessibilityLabel="Cargando la conversación">
          <Esqueleto alto={68} />
          <Esqueleto alto={48} ancho="60%" style={{ alignSelf: "flex-end" }} />
          <Esqueleto alto={64} ancho="70%" />
          <Esqueleto alto={48} ancho="55%" style={{ alignSelf: "flex-end" }} />
          <Esqueleto alto={64} ancho="70%" />
        </View>
      </Pantalla>
    );
  }
  if (carga.estado === "error") {
    return (
      <Pantalla sinZonaInferior>
        <CabeceraChat onAtras={volver} />
        <ErrorCarga onReintentar={carga.reintentar} />
      </Pantalla>
    );
  }

  const { conversacion: c, rifa, tusBoletos, bloqueadoPorMi } = carga.datos;
  const siguen = tusBoletos.length > 1 ? "Tus boletos siguen vigentes" : tusBoletos.length === 1 ? `${textoTusBoletos(tusBoletos)} sigue vigente` : undefined;
  const esRifador = c.tipo === "rifador";
  const silenciada = estaSilenciada(c);
  const rifas: Record<string, Rifa> = Object.fromEntries([...(rifa ? [rifa] : []), ...(carga.datos.compartidas ?? []), ...nuevas].map((r) => [r.id, r]));
  const verPerfil = () => c.contraparteId && router.push(esRifador ? `/rifador/${c.contraparteId}` : `/comprador/${c.contraparteId}`);
  const reportarMensaje = (m: MensajeLocal) => router.push({ pathname: "/reportar", params: { tipo: "mensaje", id: m.id, conv: c.id } });

  const enviar = async (t: string = texto) => {
    setAvisoTarjeta(pareceTarjeta(t));
    if (pareceTarjeta(t)) return;
    // La caja queda libre de una vez: el mensaje ya se ve en el hilo.
    if (t === texto) setTexto("");
    const r = await hilo.enviarTexto(t);
    if (r === "bloqueado") setTeBloquearon(true);
  };

  const responder = async (aceptar: boolean) => {
    setRespondiendo(true);
    try {
      await repo.responderSolicitudMensaje(c.id, aceptar);
      if (aceptar) carga.actualizar((d) => ({ ...d, conversacion: { ...d.conversacion, solicitud: undefined } }));
      else {
        avisar("Quitaste la solicitud.");
        volver();
      }
    } catch (e) {
      avisar(mensajeError(e, "No pudimos guardar tu respuesta. Intenta de nuevo."), "falla");
    } finally {
      setRespondiendo(false);
    }
  };

  const cambiarBloqueo = async (valor: boolean) => {
    if (!c.contraparteId) return;
    try {
      if (valor) await repo.bloquear(c.contraparteId);
      if (valor && c.solicitud === "recibida") await repo.responderSolicitudMensaje(c.id, false).catch(() => undefined);
      else await repo.desbloquear(c.contraparteId);
      carga.actualizar((d) => ({ ...d, bloqueadoPorMi: valor, conversacion: { ...d.conversacion, bloqueada: valor, ...(valor ? { solicitud: undefined } : {}) } }));
      avisar(valor ? frase(`Bloqueaste a ${c.nombre}`) : frase(`Desbloqueaste a ${c.nombre}`));
      if (valor && reportarTambien) router.push({ pathname: "/reportar", params: { tipo: "conversacion", id: c.id } });
    } catch {
      avisar("No pudimos hacerlo. Intenta de nuevo.", "falla");
    }
  };

  const bloqueadaPorOtro = !bloqueadoPorMi && (Boolean(c.bloqueada) || teBloquearon);
  const sinMensajes = filas.length === 0;
  const mandado = [...carga.datos.mensajes, ...hilo.locales].some((m) => m.autor === "yo" && m.estado !== "error");
  const espera = c.solicitud === "enviada" && mandado;

  return (
    <Pantalla sinZonaInferior>
      <CabeceraChat onAtras={volver} c={c} onPerfil={verPerfil} onMenu={() => setMenu(true)} silenciada={silenciada} amigos={carga.datos.esAmigo} />
      {rifa ? (
        <View style={{ paddingHorizontal: margen, paddingBottom: espacio[2] }}>
          <RifaEnChat rifa={rifa} detalle={textoTusBoletos(tusBoletos) || lineaRifa(rifa)} />
        </View>
      ) : null}
      <MarcoHilo
        pie={
          bloqueadoPorMi ? (
            <BarraReemplazada texto={`${frase(`Bloqueaste a ${c.nombre}`)} No puede escribirte.`} accion={{ texto: "Desbloquear", onPress: () => void cambiarBloqueo(false) }} />
          ) : c.solicitud === "recibida" ? (
            <PieSolicitud
              nombre={c.nombre}
              ocupado={respondiendo}
              onResponder={(si) => void responder(si)}
              onReportar={() => {
                setReportarTambien(true);
                setBloquear(true);
              }}
            />
          ) : espera ? (
            <BarraReemplazada texto={`Esperando a que ${c.nombre} acepte`} />
          ) : bloqueadaPorOtro || c.noPuedeEscribir ? (
            <BarraReemplazada texto={c.noPuedeEscribir ?? "No puedes enviar mensajes en esta conversación."} />
          ) : (
            <BarraEscritura
              valor={texto}
              onCambio={(t) => {
                setTexto(t);
                setAvisoTarjeta(false);
              }}
              onEnviar={() => void enviar()}
              marcador="Escribe un mensaje"
              onAdjuntar={c.solicitud === "enviada" ? undefined : () => setAdjuntar(true)}
              arriba={
                <>
                  {sinMensajes && esRifador ? <FilaSugerencias sugerencias={SUGERENCIAS} onElegir={(s) => void enviar(s)} /> : null}
                  {avisoTarjeta ? (
                    <View style={{ paddingHorizontal: margen, paddingTop: espacio[2] }}>
                      <AvisoBloqueoChat texto={AVISO_TARJETA} />
                    </View>
                  ) : pareceTelefono(texto) ? (
                    <View style={{ paddingHorizontal: margen, paddingTop: espacio[2] }} accessibilityLiveRegion="polite">
                      <Aviso>Parece un número de teléfono. Lo ocultaremos al enviar.</Aviso>
                    </View>
                  ) : null}
                </>
              }
            />
          )
        }
      >
        {(hueco) =>
          sinMensajes ? (
            <View style={{ flex: 1, justifyContent: "flex-end", paddingHorizontal: margen, paddingBottom: hueco + espacio[2], gap: espacio[4] }}>
              <View style={{ alignItems: "center", gap: espacio[3] }}>
                <AvatarF3 iniciales={iniciales(c.nombre)} foto={c.foto} tamano={72} empresa={esRifador} sello={esRifador && c.verificado} />
                <Texto nivel="h2" alineacion="center">{`Escríbele a ${c.nombre}`}</Texto>
              </View>
              <AvisoSeguridad />
              {c.solicitud === "enviada" ? <LlegoComoSolicitud mandado={false} /> : null}
              {esRifador ? <Texto nivel="pieFuerte">Para empezar</Texto> : null}
            </View>
          ) : (
            <FlatList
              inverted
              initialNumToRender={60}
              data={filas}
              keyExtractor={(f) => f.clave}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingHorizontal: margen, paddingTop: hueco, paddingBottom: espacio[2], gap: espacio[3], ...(c.solicitud ? { flexGrow: 1, justifyContent: "flex-end" } : null) }}
              ListHeaderComponent={c.solicitud === "enviada" ? <LlegoComoSolicitud mandado={espera} /> : undefined}
              ListFooterComponent={c.solicitud === "recibida" && carga.datos.enComun ? <NotaIcono menta icono="usuarios">{carga.datos.enComun}</NotaIcono> : <AvisoSeguridad />}
              renderItem={({ item }) => (
                <ElementoHilo
                  fila={item}
                  rifas={rifas}
                  rifaConversacion={rifa ?? undefined}
                  onLargo={setOpcionesDe}
                  onReintentar={(m) => void hilo.enviarTexto(m.texto, m.id)}
                  onReportar={reportarMensaje}
                />
              )}
            />
          )
        }
      </MarcoHilo>

      <MenuHoja
        visible={menu}
        onCerrar={() => setMenu(false)}
        titulo={c.nombre}
        opciones={[
          { texto: "Ver perfil", icono: "perfil", onPress: verPerfil },
          {
            texto: "Silenciar",
            activo: silenciada,
            detalle: "No te avisamos de mensajes nuevos",
            icono: "silencio",
            onPress: () => {
              void ajustar(c, { silenciada: !silenciada }).then((ok) => ok && !silenciada && avisar("Silenciaste esta conversación."));
            },
          },
          { texto: "Reportar conversación", icono: "reportar", onPress: () => router.push({ pathname: "/reportar", params: { tipo: "conversacion", id: c.id } }) },
          bloqueadoPorMi
            ? { texto: "Desbloquear", icono: "bloquear", onPress: () => void cambiarBloqueo(false) }
            : { texto: "Bloquear", detalle: siguen, icono: "bloquear", onPress: () => setBloquear(true) },
        ]}
      />
      <MenuHoja
        visible={opcionesDe !== null}
        onCerrar={() => setOpcionesDe(null)}
        titulo="Mensaje"
        opciones={
          opcionesDe
            ? [
                {
                  texto: "Copiar",
                  icono: "copiar",
                  onPress: () => void copiarTexto(opcionesDe.texto.replace(/\[|\]/g, "")).then((ok) => avisar(ok ? "Copiamos el mensaje." : "No pudimos copiar el mensaje.", "falla")),
                },
                ...(opcionesDe.autor === "otro" ? [{ texto: "Reportar mensaje", icono: "reportar" as const, onPress: () => reportarMensaje(opcionesDe) }] : []),
              ]
            : []
        }
      />
      <HojaElegirRifa
        visible={elegirRifa}
        onCerrar={() => setElegirRifa(false)}
        onElegir={(r) => {
          setNuevas((l) => [...l, r]);
          hilo.adjuntar({ tipo: "rifa", texto: r.nombre, rifaId: r.id });
        }}
      />
      <SelectorFoto
        visible={adjuntar}
        onCerrar={() => setAdjuntar(false)}
        titulo="Compartir"
        sinRecorte
        previo={{ titulo: "Usa tu cámara para enviar fotos", texto: "Solo abrimos la cámara cuando tú tomas una foto para este chat." }}
        onFoto={(uri) => hilo.adjuntar({ tipo: "texto", texto: "Foto", imagen: uri })}
        extra={[
          {
            texto: "Compartir una rifa",
            icono: "rifas",
            onPress: () => setElegirRifa(true),
          },
        ]}
      />
      <Dialogo
        visible={bloquear}
        titulo={`¿Bloquear a ${c.nombre}?`}
        texto={
          esRifador
            ? `No podrá escribirte. ${siguen ?? "Tus boletos siguen vigentes"} y seguirás viendo el canal de la rifa.`
            : "No podrá escribirte, ver tu perfil ni invitarte a grupos. No le avisamos."
        }
        confirmar={{
          texto: "Bloquear",
          peligro: true,
          onPress: () => {
            setBloquear(false);
            void cambiarBloqueo(true);
          },
        }}
        cancelar={{ texto: "Cancelar", onPress: () => setBloquear(false) }}
      >
        <Casilla marcada={reportarTambien} onCambio={setReportarTambien}>
          Reportar también esta conversación
        </Casilla>
      </Dialogo>
    </Pantalla>
  );
}

function CabeceraChat({ onAtras, c, onPerfil, onMenu, silenciada, amigos }: { onAtras: () => void; amigos?: boolean; c?: Conversacion; onPerfil?: () => void; onMenu?: () => void; silenciada?: boolean }) {
  const verificado = c?.tipo === "rifador" && c.verificado;
  const linea = [verificado ? "Rifador verificado" : c?.solicitud === "recibida" ? "Quiere escribirte" : c?.solicitud === "enviada" ? "Todavía no te sigue" : c?.tipo === "comprador" ? (amigos ? "Amigos" : "Comprador") : null, silenciada ? "Silenciada" : null].filter(Boolean).join(" · ");
  return (
    <Cabecera
      onAtras={onAtras}
      titulo={c?.nombre}
      subtitulo={linea || undefined}
      inicio={
        c ? (
          <Pressable onPress={onPerfil} accessibilityRole="button" accessibilityLabel={`${c.nombre}${verificado ? ", rifador verificado" : ""}. Ver perfil`} hitSlop={4}>
            <AvatarF3 iniciales={iniciales(c.nombre)} foto={c.foto} tamano={40} empresa={c.tipo === "rifador"} sello={verificado} />
          </Pressable>
        ) : undefined
      }
      acciones={onMenu ? <BotonIcono variante="relleno" icono="mas-opciones" etiqueta="Más opciones" onPress={onMenu} /> : undefined}
    />
  );
}

function AvisoSeguridad() {
  return (
    <View style={{ paddingHorizontal: espacio[4], paddingVertical: espacio[2] }}>
      <Nota centrada>Por tu seguridad, aquí no se comparten teléfonos ni enlaces de pago. Los boletos se compran solo en Clover.</Nota>
    </View>
  );
}
