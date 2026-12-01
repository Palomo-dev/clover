/**
 * C25 · Conversación uno a uno. Con un rifador, arriba la rifa de la que hablan; los teléfonos y enlaces
 * de pago se ocultan con su aviso. Lista invertida anclada al último mensaje y barra pegada al teclado.
 */
import { AVISO_TARJETA, fecha, miles, pareceTelefono, pesos, type Conversacion, type Mensaje, type Rifa } from "@clover/datos-compradores";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Aviso, Boton, BotonIcono, Casilla, Dialogo, Esqueleto, Estado, Pantalla, Progreso, Texto, useTema } from "@/locales";
import { espacio, esquina, margen } from "@/tema";
import { AvisoBloqueoChat, BarraEscritura, BarraReemplazada, copiarTexto } from "./comun/chat";
import { frase, iniciales } from "./comun/datos";
import { alternar, useEstadoF3 } from "./comun/estadoLocal";
import { SelectorFoto } from "./comun/foto";
import { useHilo, type MensajeLocal } from "./comun/hilo";
import { ElementoHilo, construirFilas } from "./comun/mensajes";
import { AvatarF3, FilaSugerencias, Insignia, MarcadorPremio, MenuHoja, Nota } from "./comun/piezas";
import { vendidosTexto } from "./comun/tarjetas";

interface DatosC25 {
  conversacion: Conversacion;
  mensajes: Mensaje[];
  rifa: Rifa | null;
  tuBoleto: string | null;
  bloqueadoPorMi: boolean;
}

const SUGERENCIAS = ["¿Cómo es la entrega?", "¿El premio es nuevo?", "¿Cuándo es el sorteo?"];

export default function C25Conversacion() {
  const { id = "c-motos-del-valle", con } = useLocalSearchParams<{ id: string; con?: string }>();
  const nueva = id === "nuevo";
  const repo = useRepositorio();
  const { avisar } = useApp();
  const local = useEstadoF3();
  const zonas = useSafeAreaInsets();
  const carga = useCarga<DatosC25>(async (r) => {
    if (nueva) {
      const contraparte = con ?? "";
      const rifador = await r.rifador(contraparte).catch(() => null);
      const nombre = rifador?.nombre ?? (await r.perfilComprador(contraparte)).alias;
      const conversacion: Conversacion = {
        id: `nuevo-${contraparte}`,
        tipo: rifador ? "rifador" : "comprador",
        nombre,
        verificado: rifador?.verificado,
        vistaPrevia: "",
        fecha: new Date().toISOString(),
        noLeidos: 0,
        contraparteId: contraparte,
      };
      return { conversacion, mensajes: [], rifa: null, tuBoleto: null, bloqueadoPorMi: false };
    }
    const [conversacion, mensajes, privacidad] = await Promise.all([r.conversacion(id), r.mensajes(id), r.privacidad().catch(() => null)]);
    let rifa: Rifa | null = null;
    let tuBoleto: string | null = null;
    if (conversacion.tipo === "rifador" && conversacion.rifaId) {
      const [ficha, boletos] = await Promise.all([r.rifa(conversacion.rifaId), r.boletos().catch(() => [])]);
      rifa = ficha.rifa;
      tuBoleto = boletos.find((b) => b.rifa.id === rifa?.id)?.boleto.numero ?? null;
    }
    const bloqueadoPorMi = privacidad?.bloqueados.some((b) => b.id === conversacion.contraparteId) ?? false;
    return { conversacion, mensajes, rifa, tuBoleto, bloqueadoPorMi };
  }, [id, con]);
  const hilo = useHilo(id, nueva);
  const [texto, setTexto] = useState("");
  const [avisoTarjeta, setAvisoTarjeta] = useState(false);
  const [menu, setMenu] = useState(false);
  const [adjuntar, setAdjuntar] = useState(false);
  const [opcionesDe, setOpcionesDe] = useState<MensajeLocal | null>(null);
  const [bloquear, setBloquear] = useState(false);
  const [reportarTambien, setReportarTambien] = useState(false);
  const [compacta, setCompacta] = useState(false);
  const [teBloquearon, setTeBloquearon] = useState(false);

  const filas = useMemo(() => construirFilas([...(carga.datos?.mensajes ?? []), ...hilo.locales]).reverse(), [carga.datos?.mensajes, hilo.locales]);
  const volver = () => (router.canGoBack() ? router.back() : router.replace("/mensajes"));

  if (carga.estado === "cargando") {
    return (
      <Pantalla>
        <CabeceraChat onAtras={volver} />
        <View style={{ padding: margen, gap: espacio[4] }} accessibilityRole="progressbar" accessibilityLabel="Cargando la conversación">
          <Esqueleto alto={96} />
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
      <Pantalla>
        <CabeceraChat onAtras={volver} />
        <Estado icono="error-circulo" titulo="No pudimos cargar la conversación." accion={{ texto: "Reintentar", onPress: carga.reintentar }} />
      </Pantalla>
    );
  }

  const { conversacion: c, rifa, tuBoleto, bloqueadoPorMi } = carga.datos;
  const esRifador = c.tipo === "rifador";
  const silenciada = local.silenciadas.includes(c.id);
  const rifas: Record<string, Rifa> = rifa ? { [rifa.id]: rifa } : {};
  const verPerfil = () => c.contraparteId && router.push(esRifador ? `/rifador/${c.contraparteId}` : `/comprador/${c.contraparteId}`);
  const reportarMensaje = (m: MensajeLocal) => router.push({ pathname: "/reportar", params: { tipo: "mensaje", id: m.id, conv: c.id } });

  const enviar = async (t: string = texto) => {
    setAvisoTarjeta(false);
    const r = await hilo.enviarTexto(t);
    if (r === "tarjeta") return setAvisoTarjeta(true);
    if (t === texto) setTexto("");
    if (r === "bloqueado") setTeBloquearon(true);
  };

  const cambiarBloqueo = async (valor: boolean) => {
    if (!c.contraparteId) return;
    try {
      if (valor) await repo.bloquear(c.contraparteId);
      else await repo.desbloquear(c.contraparteId);
      carga.actualizar((d) => ({ ...d, bloqueadoPorMi: valor, conversacion: { ...d.conversacion, bloqueada: valor } }));
      avisar(valor ? frase(`Bloqueaste a ${c.nombre}`) : frase(`Desbloqueaste a ${c.nombre}`));
      if (valor && reportarTambien) router.push({ pathname: "/reportar", params: { tipo: "conversacion", id: c.id } });
    } catch {
      avisar("No pudimos hacerlo. Intenta de nuevo.");
    }
  };

  const bloqueadaPorOtro = !bloqueadoPorMi && (Boolean(c.bloqueada) || teBloquearon);
  const sinMensajes = filas.length === 0;

  return (
    <Pantalla sinZonaInferior>
      <CabeceraChat onAtras={volver} c={c} onPerfil={verPerfil} onMenu={() => setMenu(true)} silenciada={silenciada} />
      {rifa ? <TarjetaFija rifa={rifa} tuBoleto={tuBoleto} compacta={compacta} /> : null}
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }} keyboardVerticalOffset={0}>
        {sinMensajes ? (
          <View style={{ flex: 1, justifyContent: "flex-end" }}>
            <AvisoSeguridad />
            <Estado icono="mensajes" titulo={`Escríbele a ${c.nombre} sobre esta rifa.`} />
          </View>
        ) : (
          <FlatList
            inverted
            initialNumToRender={60}
            data={filas}
            keyExtractor={(f) => f.clave}
            keyboardShouldPersistTaps="handled"
            onScroll={(e) => setCompacta(e.nativeEvent.contentOffset.y > 40)}
            scrollEventThrottle={32}
            contentContainerStyle={{ paddingHorizontal: margen, paddingVertical: espacio[3], gap: espacio[3] }}
            ListFooterComponent={<AvisoSeguridad />}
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
        )}
        <View style={{ paddingBottom: zonas.bottom }}>
          {bloqueadoPorMi ? (
            <BarraReemplazada texto={`Bloqueaste a ${c.nombre}. No puede escribirte.`} accion={{ texto: "Desbloquear", onPress: () => void cambiarBloqueo(false) }} />
          ) : bloqueadaPorOtro ? (
            <BarraReemplazada texto="No puedes enviar mensajes en esta conversación." />
          ) : (
            <BarraEscritura
              valor={texto}
              onCambio={(t) => {
                setTexto(t);
                setAvisoTarjeta(false);
              }}
              onEnviar={() => void enviar()}
              marcador="Escribe un mensaje"
              onAdjuntar={() => setAdjuntar(true)}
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
          )}
        </View>
      </KeyboardAvoidingView>

      <MenuHoja
        visible={menu}
        onCerrar={() => setMenu(false)}
        opciones={[
          { texto: "Ver perfil", icono: "perfil", onPress: verPerfil },
          {
            texto: silenciada ? "Quitar silencio" : "Silenciar",
            icono: "silencio",
            onPress: () => {
              alternar("silenciadas", c.id, !silenciada);
              if (!silenciada) avisar("Silenciaste esta conversación.");
            },
          },
          { texto: "Reportar", icono: "reportar", onPress: () => router.push({ pathname: "/reportar", params: { tipo: "conversacion", id: c.id } }) },
          bloqueadoPorMi
            ? { texto: "Desbloquear", icono: "bloquear", onPress: () => void cambiarBloqueo(false) }
            : { texto: "Bloquear", icono: "bloquear", onPress: () => setBloquear(true) },
        ]}
      />
      <MenuHoja
        visible={opcionesDe !== null}
        onCerrar={() => setOpcionesDe(null)}
        opciones={
          opcionesDe
            ? [
                {
                  texto: "Copiar",
                  icono: "copiar",
                  onPress: () => void copiarTexto(opcionesDe.texto.replace(/\[|\]/g, "")).then((ok) => avisar(ok ? "Copiamos el mensaje." : "No pudimos copiar el mensaje.")),
                },
                ...(opcionesDe.autor === "otro" ? [{ texto: "Reportar mensaje", icono: "reportar" as const, onPress: () => reportarMensaje(opcionesDe) }] : []),
              ]
            : []
        }
      />
      <SelectorFoto
        visible={adjuntar}
        onCerrar={() => setAdjuntar(false)}
        titulo="Adjuntar"
        sinRecorte
        previo={{ titulo: "Usa tu cámara para enviar fotos", texto: "Solo abrimos la cámara cuando tú tomas una foto para este chat." }}
        onFoto={(uri) => hilo.agregarLocal({ tipo: "texto", texto: "Foto", imagen: uri, estado: "enviado" })}
        extra={[
          {
            texto: "Compartir una rifa",
            icono: "rifas",
            onPress: () => (rifa ? hilo.agregarLocal({ tipo: "rifa", texto: rifa.nombre, rifaId: rifa.id, estado: "enviado" }) : router.push("/rifas")),
          },
        ]}
      />
      <Dialogo
        visible={bloquear}
        titulo={`¿Bloquear a ${c.nombre}?`}
        texto={
          esRifador
            ? tuBoleto
              ? `No podrá escribirte. Tu boleto ${tuBoleto} sigue vigente y seguirás viendo el canal de la rifa.`
              : "No podrá escribirte. Tus boletos siguen vigentes y seguirás viendo el canal de la rifa."
            : "No podrá escribirte, ver tu perfil ni invitarte a grupos. No le avisamos."
        }
        confirmar={{
          texto: "Bloquear",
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

function CabeceraChat({ onAtras, c, onPerfil, onMenu, silenciada }: { onAtras: () => void; c?: Conversacion; onPerfil?: () => void; onMenu?: () => void; silenciada?: boolean }) {
  const tema = useTema();
  const esRifador = c?.tipo === "rifador";
  return (
    <View style={{ minHeight: 56, flexDirection: "row", alignItems: "center", gap: espacio[1], paddingHorizontal: espacio[1], borderBottomWidth: 1, borderBottomColor: tema.linea }}>
      <BotonIcono icono="atras" etiqueta="Volver" onPress={onAtras} />
      {c ? (
        <Pressable
          onPress={onPerfil}
          accessibilityRole="button"
          accessibilityLabel={`${c.nombre}${esRifador && c.verificado ? ", rifador verificado" : ""}. Ver perfil`}
          style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: espacio[2], minHeight: 48 }}
        >
          <AvatarF3 iniciales={iniciales(c.nombre)} tamano={32} empresa={esRifador} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <Texto nivel="cuerpoFuerte" numberOfLines={1} style={{ flexShrink: 1 }} accessibilityRole="header">
                {c.nombre}
              </Texto>
              {esRifador && c.verificado ? <Insignia tamano={16} etiqueta="" /> : null}
              {silenciada ? <Texto nivel="pie" tono="2">· silenciada</Texto> : null}
            </View>
            {esRifador && c.verificado ? (
              <Texto nivel="pie" tono="2">
                Rifador verificado
              </Texto>
            ) : null}
          </View>
        </Pressable>
      ) : (
        <View style={{ flex: 1 }} />
      )}
      {onMenu ? <BotonIcono icono="mas-opciones" etiqueta="Más opciones" onPress={onMenu} /> : null}
    </View>
  );
}

function TarjetaFija({ rifa, tuBoleto, compacta }: { rifa: Rifa; tuBoleto: string | null; compacta: boolean }) {
  const tema = useTema();
  if (compacta) {
    return (
      <Pressable
        onPress={() => router.push(`/rifa/${rifa.id}`)}
        accessibilityRole="button"
        style={{ paddingHorizontal: margen, paddingVertical: espacio[3], borderBottomWidth: 1, borderBottomColor: tema.linea, backgroundColor: tema.fondo }}
      >
        <Texto nivel="pieFuerte" numberOfLines={1}>
          {`${rifa.nombre}${tuBoleto ? ` · Tu boleto ${tuBoleto}` : ""}`}
        </Texto>
      </Pressable>
    );
  }
  return (
    <View style={{ paddingHorizontal: margen, paddingVertical: espacio[2], borderBottomWidth: 1, borderBottomColor: tema.linea }}>
      <View style={{ borderWidth: 1, borderColor: tema.linea, padding: espacio[3], gap: espacio[2], backgroundColor: tema.fondo, ...esquina.m }}>
        <Pressable onPress={() => router.push(`/rifa/${rifa.id}`)} accessibilityRole="button" accessibilityLabel={`${rifa.nombre}. Ver la rifa`} style={{ flexDirection: "row", gap: espacio[3] }}>
          <MarcadorPremio tamano={48} />
          <View style={{ flex: 1, gap: 2 }}>
            <Texto nivel="cuerpoFuerte">{rifa.nombre}</Texto>
            <Texto nivel="datoPie" tono="2">{`${pesos(rifa.precioBoleto)} · ${miles(rifa.cantidadBoletos)} boletos · Sorteo ${fecha(rifa.fechaSorteo)}`}</Texto>
            <Progreso fina valor={(rifa.vendidos / rifa.cantidadBoletos) * 100} izquierda={vendidosTexto(rifa)} />
          </View>
        </Pressable>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: tema.linea, paddingTop: espacio[1] }}>
          <Texto nivel="dato">{tuBoleto ? `Tu boleto: ${tuBoleto}` : " "}</Texto>
          <Boton variante="texto" onPress={() => router.push(`/rifa/${rifa.id}`)} style={{ marginRight: -espacio[3] }}>
            Ver la rifa
          </Boton>
        </View>
      </View>
    </View>
  );
}

function AvisoSeguridad() {
  return (
    <View style={{ paddingHorizontal: espacio[4], paddingVertical: espacio[3] }}>
      <Nota centrada>Por tu seguridad, aquí no se comparten teléfonos ni enlaces de pago. Los boletos se compran solo en Clover.</Nota>
    </View>
  );
}
