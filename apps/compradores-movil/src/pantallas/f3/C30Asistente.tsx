/**
 * C30 · Asistente y C31 · Compra guiada en el chat (mismo hilo).
 * El asistente se identifica siempre como inteligencia artificial: «Asistente de Clover · IA» en la
 * primera burbuja, la etiqueta del encabezado y la línea fija bajo la barra. Responde con
 * `repo.preguntarAsistente` (guion). Comprar pide dos toques de Laura: «Sí, reservar» (`repo.reservar`)
 * y el botón del formulario de la pasarela (`repo.pagar`). La app nunca ve datos de tarjeta, y un
 * mensaje que parece un número de tarjeta no se envía.
 */
import {
  AVISO_TARJETA,
  MEDIOS_PAGO,
  hora,
  numeroBoleto,
  pareceTarjeta,
  segundosRestantes,
  type AccionAsistente,
  type BoletoConRifa,
  type Boleto,
  type MedioPago,
  type Mensaje,
  type Reserva,
  type RespuestaAsistente,
  type Rifa,
  type Rifador,
} from "@clover/datos-compradores";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, Share, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { codigoError, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Boton, BotonIcono, Campo, Esqueleto, Etiqueta, Hoja, LineaResponsable, Pantalla, Texto, useAtrasAndroid, useTema } from "@/locales";
import { color, esquina, espacio, margen } from "@/tema";
import { AutoriaAsistente, BoletoAprobado, FranjaPasarela, PasarelaChat, Pensando, ResumenCompra, Temporizador, textoAprobado } from "./comun/asistente";
import { AvisoBloqueoChat, BarraEscritura, Burbuja, SeparadorFecha, copiarTexto, textoSeparador } from "./comun/chat";
import { AvatarAsistente, BoletoCompacto, BotonOpcion, ChipSugerencia, FilaSugerencias, MenuHoja } from "./comun/piezas";
import { SelloCompleto, TarjetaRifa } from "./comun/tarjetas";

const PRESENTACION =
  "Hola, Laura. Soy el Asistente de Clover, una inteligencia artificial. Te ayudo a buscar rifas, entender sus garantías y revisar tus boletos. Puedo equivocarme: antes de comprar, revisa los datos en la ficha de la rifa.";
const SUGERENCIAS = ["Rifas de tecnología", "Menos de $ 50.000", "¿Cómo se elige al ganador?", "Mis boletos"];
const SUGERENCIAS_INICIO = ["Busca rifas por premio o presupuesto", "¿Cómo sé que una rifa es legal?", "¿Cómo van mis boletos?", "¿Cómo se elige al ganador?"];
const MOTIVOS_REPORTE = ["Tiene datos equivocados", "No respondió lo que pregunté", "Me empujó a comprar", "Otro motivo"];
const CUENTA_INCOMPLETA = "Para comprar necesito que completes tu cuenta: nombre, documento y declaración de mayoría de edad.";

type Item =
  | { tipo: "yo"; id: string; texto: string; fecha: string }
  | { tipo: "asistente"; id: string; fecha: string; r: RespuestaAsistente; primera?: boolean; historial?: boolean }
  | { tipo: "franja"; id: string; texto: string }
  | { tipo: "reserva"; id: string; compraId: string }
  | { tipo: "aprobado"; id: string; compraId: string }
  | { tipo: "vencida"; id: string; compraId: string }
  | { tipo: "cuenta"; id: string }
  | { tipo: "pensando"; id: string }
  | { tipo: "error"; id: string; pregunta?: string; reserva?: { compra: Compra; eco: string } };

type Fase = "propuesta" | "reservando" | "reservada" | "pagando" | "rechazada" | "aprobada" | "vencida";
interface Compra {
  id: string;
  resumenId: string;
  rifaId: string;
  numero: string;
  fase: Fase;
  medio: MedioPago;
  reserva?: Reserva;
  boleto?: Boleto;
  aprobadoEn?: Date;
}

let contador = 0;
const nuevoId = (p: string) => `${p}-${Date.now()}-${++contador}`;
const ahoraIso = () => new Date().toISOString();
const ahoraMs = () => Date.now();

function itemsDeHistorial(mensajes: Mensaje[]): Item[] {
  let primera = true;
  return mensajes.map((m): Item => {
    if (m.autor === "yo") return { tipo: "yo", id: m.id, texto: m.texto, fecha: m.fecha };
    if (m.autor === "sistema") return { tipo: "franja", id: m.id, texto: m.texto };
    const r: RespuestaAsistente = { texto: m.texto, ...m.datosAsistente };
    if (m.tipo === "rifa" && m.rifaId && !r.rifas) r.rifas = [m.rifaId];
    const item: Item = { tipo: "asistente", id: m.id, fecha: m.fecha, r, primera, historial: true };
    primera = false;
    return item;
  });
}

export default function C30Asistente() {
  const repo = useRepositorio();
  const app = useApp();
  const tema = useTema();
  const zonas = useSafeAreaInsets();
  const [estado, setEstado] = useState<"cargando" | "listo">("cargando");
  const [items, setItems] = useState<Item[]>([]);
  const [fichas, setFichas] = useState<Record<string, { rifa: Rifa; rifador: Rifador }>>({});
  const [boletos, setBoletos] = useState<BoletoConRifa[]>([]);
  const [compra, setCompra] = useState<Compra | null>(null);
  const [texto, setTexto] = useState("");
  const [avisoTarjeta, setAvisoTarjeta] = useState(false);
  const [pensando, setPensando] = useState(false);
  const [reloj, setReloj] = useState(() => Date.now());
  const [menu, setMenu] = useState(false);
  const [comoFunciona, setComoFunciona] = useState(false);
  const [opcionesDe, setOpcionesDe] = useState<Extract<Item, { tipo: "asistente" }> | null>(null);
  const [reportarDe, setReportarDe] = useState<string | null>(null);
  const [medios, setMedios] = useState(false);
  const turno = useRef(0);

  const pagando = compra?.fase === "pagando";

  /* ---------- Carga ---------- */

  const cargarBoletos = useCallback(() => repo.boletos().then(setBoletos).catch(() => undefined), [repo]);

  useEffect(() => {
    let vivo = true;
    void (async () => {
      const mensajes = await repo.mensajes("asistente").catch(() => [] as Mensaje[]);
      if (!vivo) return;
      const lista = itemsDeHistorial(mensajes);
      setItems(lista.length > 0 ? lista : [{ tipo: "asistente", id: "presentacion", fecha: ahoraIso(), r: { texto: PRESENTACION }, primera: true }]);
      setEstado("listo");
    })();
    void cargarBoletos();
    return () => {
      vivo = false;
    };
  }, [repo, cargarBoletos]);

  // Trae las rifas que aparecen en el hilo (tarjetas, garantías, resúmenes).
  useEffect(() => {
    const ids = new Set<string>();
    items.forEach((i) => {
      if (i.tipo !== "asistente") return;
      i.r.rifas?.forEach((x) => ids.add(x));
      if (i.r.garantiasDe) ids.add(i.r.garantiasDe);
      if (i.r.confirmacion) ids.add(i.r.confirmacion.rifaId);
    });
    if (compra) ids.add(compra.rifaId);
    const faltan = [...ids].filter((x) => !fichas[x]);
    if (faltan.length === 0) return;
    let vivo = true;
    void (async () => {
      const nuevas = await Promise.all(faltan.map((x) => repo.rifa(x).catch(() => null)));
      if (!vivo || nuevas.every((n) => n === null)) return;
      setFichas((f) => {
        const copia = { ...f };
        nuevas.forEach((n) => {
          if (n) copia[n.rifa.id] = n;
        });
        return copia;
      });
    })();
    return () => {
      vivo = false;
    };
  }, [items, compra, fichas, repo]);

  /* ---------- Temporizador de la reserva ---------- */

  const marcarVencida = useCallback((c: Compra) => {
    setCompra((x) => (x && x.id === c.id ? { ...x, fase: "vencida" } : x));
    setItems((l) => (l.some((i) => i.tipo === "vencida" && i.compraId === c.id) ? l : [...l, { tipo: "vencida", id: nuevoId("vencida"), compraId: c.id }]));
  }, []);

  const vence = compra?.reserva?.vence;
  const reservaActiva = compra !== null && (compra.fase === "reservada" || compra.fase === "rechazada" || compra.fase === "pagando");
  useEffect(() => {
    if (!vence || !reservaActiva || !compra) return;
    const c = compra;
    const t = setInterval(() => {
      const ahora = Date.now();
      setReloj(ahora);
      if (segundosRestantes(vence, new Date(ahora)) === 0 && c.fase !== "pagando") marcarVencida(c);
    }, 1000);
    return () => clearInterval(t);
  }, [vence, reservaActiva, compra, marcarVencida]);
  const segundos = vence ? segundosRestantes(vence, new Date(reloj)) : 0;

  /* ---------- Atrás de Android: bloqueado con el pago en proceso ---------- */

  useAtrasAndroid(() => {
    if (!pagando) return false;
    app.avisar("No cierres esta pantalla.");
    return true;
  });

  /* ---------- Preguntar ---------- */

  const preguntar = useCallback(
    async (pregunta: string) => {
      const mio = ++turno.current;
      setPensando(true);
      setItems((l) => [...l.filter((i) => i.tipo !== "pensando"), { tipo: "pensando", id: "pensando" }]);
      try {
        const r = await repo.preguntarAsistente(pregunta);
        if (mio !== turno.current) return;
        const id = nuevoId("as");
        const sesion = r.confirmacion ? await repo.sesion().catch(() => null) : app.sesion;
        if (mio !== turno.current) return;
        if (r.confirmacion && (!sesion || !sesion.mayorDeEdad)) {
          setItems((l) => [...l.filter((i) => i.tipo !== "pensando"), { tipo: "cuenta", id }]);
        } else {
          setItems((l) => [...l.filter((i) => i.tipo !== "pensando"), { tipo: "asistente", id, fecha: ahoraIso(), r }]);
          const conf = r.confirmacion;
          const numero = conf?.numeros[0];
          if (conf && numero) setCompra({ id: nuevoId("compra"), resumenId: id, rifaId: conf.rifaId, numero, fase: "propuesta", medio: "tarjeta" });
        }
      } catch {
        if (mio !== turno.current) return;
        setItems((l) => [...l.filter((i) => i.tipo !== "pensando"), { tipo: "error", id: nuevoId("error"), pregunta }]);
      } finally {
        if (mio === turno.current) setPensando(false);
      }
    },
    [repo, app.sesion],
  );

  const enviar = (t: string = texto) => {
    const limpio = t.trim();
    if (!limpio || pensando) return;
    if (pareceTarjeta(limpio)) {
      setAvisoTarjeta(true);
      return;
    }
    setAvisoTarjeta(false);
    setItems((l) => [...l.filter((i) => i.tipo !== "error"), { tipo: "yo", id: nuevoId("yo"), texto: limpio, fecha: ahoraIso() }]);
    if (t === texto) setTexto("");
    void preguntar(limpio);
  };

  const detener = () => {
    turno.current++;
    setPensando(false);
    setItems((l) => l.filter((i) => i.tipo !== "pensando"));
  };

  /* ---------- Reservar y pagar (siempre por un toque de Laura) ---------- */

  const reservar = async (c: Compra, eco: string) => {
    setItems((l) => [...l, { tipo: "yo", id: nuevoId("yo"), texto: eco, fecha: ahoraIso() }]);
    setCompra({ ...c, fase: "reservando" });
    try {
      const reserva = await repo.reservar(c.rifaId, [c.numero]);
      setReloj(ahoraMs());
      setCompra({ ...c, fase: "reservada", reserva });
      setItems((l) => [...l, { tipo: "reserva", id: nuevoId("reserva"), compraId: c.id }]);
    } catch (e) {
      setCompra(null);
      const codigo = codigoError(e);
      if (codigo === "sin_sesion") setItems((l) => [...l, { tipo: "cuenta", id: nuevoId("cuenta") }]);
      else if (codigo === "no_disponible") void preguntar(`¿Está libre el ${c.numero}?`);
      else setItems((l) => [...l, { tipo: "error", id: nuevoId("error"), reserva: { compra: c, eco } }]);
    }
  };

  const pagar = async () => {
    if (!compra?.reserva) return;
    const c = compra;
    const reserva = compra.reserva;
    setCompra({ ...c, fase: "pagando" });
    try {
      const r = await repo.pagar(reserva.id, c.medio);
      if (r.estado === "aprobado") {
        setCompra({ ...c, fase: "aprobada", boleto: r.boletos[0], aprobadoEn: new Date() });
        setItems((l) => [...l, { tipo: "aprobado", id: nuevoId("aprobado"), compraId: c.id }]);
        void cargarBoletos();
      } else if (r.estado === "rechazado") {
        setCompra({ ...c, fase: "rechazada" });
      } else {
        marcarVencida(c);
      }
    } catch {
      setCompra({ ...c, fase: "rechazada" });
    }
  };

  const volverAReservar = (c: Compra) => {
    const nueva: Compra = { id: nuevoId("compra"), resumenId: c.resumenId, rifaId: c.rifaId, numero: c.numero, fase: "propuesta", medio: c.medio };
    void reservar(nueva, "Volver a reservar");
  };

  const accion = (a: AccionAsistente) => {
    if (a.destino === "rifa" && a.id) router.push(`/rifa/${a.id}`);
    else if (a.destino === "comprobantes" && a.id) router.push(`/rifa/${a.id}/garantias`);
    else if (a.destino === "boletos") router.push("/boletos");
    else if (a.destino === "boleto" && a.id) router.push(`/boleto/${a.id}`);
    else if (a.destino === "premio" && a.id) router.push(`/premio/${a.id}`);
    else if (a.destino === "completar_cuenta") completarCuenta();
  };

  const completarCuenta = () => {
    app.setDespuesDeIngresar("/asistente");
    router.push("/ingreso");
  };

  const conversacionNueva = () => {
    turno.current++;
    setPensando(false);
    if (!pagando) setCompra(null);
    setItems([{ tipo: "asistente", id: nuevoId("presentacion"), fecha: ahoraIso(), r: { texto: PRESENTACION }, primera: true }]);
  };

  const ultimaRespuesta = [...items].reverse().find((i): i is Extract<Item, { tipo: "asistente" }> => i.tipo === "asistente" && !i.primera);

  /* ---------- Hilo ---------- */

  const filas = useMemo(() => {
    const conFecha: (Item | { tipo: "fecha"; id: string; texto: string })[] = [];
    items.forEach((i, n) => {
      conFecha.push(i);
      if (n === 0 && items.length > 1) {
        const siguiente = items[1];
        const f = siguiente && "fecha" in siguiente ? siguiente.fecha : ahoraIso();
        conFecha.push({ tipo: "fecha", id: "fecha", texto: textoSeparador(f) });
      }
    });
    return conFecha.reverse();
  }, [items]);
  const inicio = items.length === 1 && items[0]?.tipo === "asistente";

  const renderItem = ({ item }: { item: (typeof filas)[number] }) => {
    switch (item.tipo) {
      case "fecha":
        return <SeparadorFecha texto={item.texto} />;
      case "yo":
        return (
          <Burbuja propia hora={hora(item.fecha)} etiqueta={`Tú, ${hora(item.fecha)}: ${item.texto}`}>
            {item.texto}
          </Burbuja>
        );
      case "pensando":
        return (
          <BurbujaAsistente>
            <Pensando />
          </BurbujaAsistente>
        );
      case "error":
        return (
          <BurbujaAsistente conBorde>
            <Texto>No pude responder ahora. Intenta de nuevo.</Texto>
            <Boton
              variante="texto"
              style={{ alignSelf: "flex-start", marginLeft: -espacio[3] }}
              onPress={() => {
                setItems((l) => l.filter((i) => i.id !== item.id));
                if (item.pregunta) void preguntar(item.pregunta);
                else if (item.reserva) void reservar(item.reserva.compra, item.reserva.eco);
              }}
            >
              Reintentar
            </Boton>
          </BurbujaAsistente>
        );
      case "cuenta":
        return (
          <BurbujaAsistente>
            <Texto>{CUENTA_INCOMPLETA}</Texto>
            <Boton bloque onPress={completarCuenta}>
              Completar mi cuenta
            </Boton>
          </BurbujaAsistente>
        );
      case "franja":
        return <FranjaPasarela texto={item.texto.replace(/^Pago aprobado · /, "Pago aprobado · ")} />;
      case "asistente":
        return (
          <RespuestaVista
            item={item}
            fichas={fichas}
            boletos={boletos}
            compra={compra}
            onEnviar={enviar}
            onAccion={accion}
            onLargo={() => setOpcionesDe(item)}
            onCopiar={() => void copiarTexto(item.r.texto).then((ok) => app.avisar(ok ? "Copiamos la respuesta." : "No pudimos copiar la respuesta."))}
            onReportar={() => setReportarDe(item.id)}
            onReservar={(c) => void reservar(c, "Sí, reservar")}
            sesion={app.sesion}
          />
        );
      case "reserva": {
        const c = compra?.id === item.compraId ? compra : null;
        const ficha = c ? fichas[c.rifaId] : undefined;
        const numero = c && ficha ? numeroBoleto(c.numero, ficha.rifa.cifras) : (c?.numero ?? "");
        return (
          <View style={{ gap: espacio[3] }}>
            <BurbujaAsistente>
              <Texto>{`Listo, reservé el ${numero} a tu nombre. Paga en el formulario de la pasarela de pagos. Yo no veo los datos de tu tarjeta.`}</Texto>
              {c && (c.fase === "reservada" || c.fase === "pagando" || c.fase === "rechazada") ? <Temporizador segundos={segundos} /> : null}
            </BurbujaAsistente>
            {c && ficha && c.reserva ? (
              c.fase === "aprobada" && c.aprobadoEn ? (
                <FranjaPasarela texto={textoAprobado(c.reserva.total, c.aprobadoEn)} />
              ) : c.fase === "vencida" ? (
                <FranjaPasarela texto={`Tu reserva venció y el ${numero} quedó libre. No se cobró nada.`} />
              ) : (
                <>
                  <PasarelaChat
                    rifa={ficha.rifa}
                    numero={c.numero}
                    total={c.reserva.total}
                    medio={c.medio}
                    pagando={c.fase === "pagando"}
                    rechazado={c.fase === "rechazada"}
                    onCambiarMedio={() => setMedios(true)}
                    onPagar={() => void pagar()}
                  />
                  <LineaResponsable />
                </>
              )
            ) : null}
          </View>
        );
      }
      case "aprobado": {
        const c = compra?.id === item.compraId ? compra : null;
        const ficha = c ? fichas[c.rifaId] : undefined;
        if (!c || !ficha || !c.boleto) return null;
        const b = c.boleto;
        return (
          <BurbujaAsistente>
            <Texto>{`Pago aprobado. Tu boleto ${numeroBoleto(b.numero, ficha.rifa.cifras)} ya está a tu nombre.`}</Texto>
            <BoletoAprobado rifa={ficha.rifa} numero={b.numero} titular={b.titular} codigo={b.codigo} />
            <Boton bloque onPress={() => c.reserva && router.push(`/compra/${c.reserva.id}/boleto`)}>
              Ver mi boleto
            </Boton>
            <Boton
              bloque
              variante="texto"
              icono="compartir"
              onPress={() => void Share.share({ message: `Mi boleto ${numeroBoleto(b.numero, ficha.rifa.cifras)} de la rifa ${ficha.rifa.nombre} en Clover.` }).catch(() => undefined)}
            >
              Compartir
            </Boton>
            <Texto nivel="pie" tono="2">
              Te uniste al canal de la rifa.
            </Texto>
            <LineaResponsable />
          </BurbujaAsistente>
        );
      }
      case "vencida": {
        const c = compra?.id === item.compraId ? compra : null;
        return (
          <BurbujaAsistente>
            <Texto>¿Lo reservo otra vez?</Texto>
            <Boton bloque deshabilitado={!c || c.fase !== "vencida"} onPress={() => c && volverAReservar(c)}>
              Volver a reservar
            </Boton>
            <Boton bloque variante="texto" onPress={() => c && router.push(`/numeros/${c.rifaId}`)}>
              Elegir otro número
            </Boton>
          </BurbujaAsistente>
        );
      }
    }
  };

  const volver = () => {
    if (pagando) return app.avisar("No cierres esta pantalla.");
    if (router.canGoBack()) router.back();
    else router.replace("/mensajes");
  };

  return (
    <Pantalla sinZonaInferior>
      <View style={{ minHeight: 56, flexDirection: "row", alignItems: "center", gap: espacio[1], paddingHorizontal: espacio[1], borderBottomWidth: 1, borderBottomColor: tema.linea }}>
        <BotonIcono icono="atras" etiqueta="Volver" onPress={volver} deshabilitado={pagando} />
        <AvatarAsistente tamano={32} />
        <View style={{ flex: 1, gap: 2, marginLeft: espacio[1] }}>
          <Texto nivel="cuerpoFuerte" accessibilityRole="header">
            Asistente de Clover
          </Texto>
          <View style={{ alignSelf: "flex-start", height: 24, paddingHorizontal: 8, justifyContent: "center", backgroundColor: color.neutro[100], ...esquina.s }}>
            <Texto nivel="pieFuerte">Inteligencia artificial</Texto>
          </View>
        </View>
        <BotonIcono icono="mas-opciones" etiqueta="Más opciones" onPress={() => setMenu(true)} />
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        {estado === "cargando" ? (
          <View style={{ flex: 1, padding: margen, gap: espacio[4] }} accessibilityRole="progressbar" accessibilityLabel="Cargando la conversación">
            <Esqueleto alto={96} ancho="85%" />
            <Esqueleto alto={48} ancho="60%" style={{ alignSelf: "flex-end" }} />
            <Esqueleto alto={160} ancho="85%" />
            <Esqueleto alto={48} ancho="55%" style={{ alignSelf: "flex-end" }} />
          </View>
        ) : (
          <FlatList
            inverted
            initialNumToRender={60}
            data={filas}
            keyExtractor={(i) => i.id}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingHorizontal: margen, paddingVertical: espacio[3], gap: espacio[3] }}
            ListHeaderComponent={
              inicio ? (
                <View style={{ gap: espacio[2] }}>
                  {SUGERENCIAS_INICIO.map((s) => (
                    <ChipSugerencia key={s} texto={s} grande onPress={() => enviar(s)} />
                  ))}
                </View>
              ) : undefined
            }
            renderItem={renderItem}
          />
        )}
        <View style={{ paddingBottom: zonas.bottom }}>
          <BarraEscritura
            valor={texto}
            onCambio={(t) => {
              setTexto(t);
              setAvisoTarjeta(false);
            }}
            onEnviar={() => enviar()}
            marcador="Pregúntale al asistente"
            pensando={pensando}
            onDetener={detener}
            arriba={
              <>
                {avisoTarjeta ? (
                  <View style={{ paddingHorizontal: margen, paddingTop: espacio[2] }}>
                    <AvisoBloqueoChat texto={AVISO_TARJETA} />
                  </View>
                ) : null}
                {!inicio ? <FilaSugerencias sugerencias={SUGERENCIAS} onElegir={(s) => enviar(s)} /> : null}
              </>
            }
            abajo={
              <Texto nivel="pie" tono="2" alineacion="center" style={{ paddingHorizontal: margen, paddingBottom: espacio[2] }}>
                El asistente es una inteligencia artificial y puede equivocarse.
              </Texto>
            }
          />
        </View>
      </KeyboardAvoidingView>

      <MenuHoja
        visible={menu}
        onCerrar={() => setMenu(false)}
        opciones={[
          { texto: "Conversación nueva", icono: "crear", onPress: conversacionNueva },
          { texto: "Reportar una respuesta", icono: "reportar", onPress: () => setReportarDe(ultimaRespuesta?.id ?? "presentacion") },
          { texto: "Cómo funciona el asistente", icono: "info", onPress: () => setComoFunciona(true) },
        ]}
      />
      <MenuHoja
        visible={opcionesDe !== null}
        onCerrar={() => setOpcionesDe(null)}
        opciones={
          opcionesDe
            ? [
                { texto: "Copiar", icono: "copiar", onPress: () => void copiarTexto(opcionesDe.r.texto).then((ok) => app.avisar(ok ? "Copiamos la respuesta." : "No pudimos copiar la respuesta.")) },
                { texto: "Reportar esta respuesta", icono: "reportar", onPress: () => setReportarDe(opcionesDe.id) },
              ]
            : []
        }
      />
      <Hoja visible={comoFunciona} onCerrar={() => setComoFunciona(false)} titulo="Cómo funciona el asistente">
        <Texto>El Asistente de Clover es una inteligencia artificial. Busca rifas, explica sus garantías y revisa tus boletos con los datos de Clover.</Texto>
        <Texto>Puede equivocarse: antes de comprar, revisa los datos en la ficha de la rifa. No recomienda números por suerte ni predice resultados.</Texto>
        <Texto>Nunca reserva ni paga por ti: solo lo hace cuando tocas «Sí, reservar» y después el botón de pago de la pasarela. No ve ni guarda los datos de tu tarjeta.</Texto>
        <Boton bloque onPress={() => setComoFunciona(false)}>
          Entendido
        </Boton>
      </Hoja>
      <HojaReportarRespuesta
        respuestaId={reportarDe}
        onCerrar={() => setReportarDe(null)}
        onEnviado={() => {
          setReportarDe(null);
          app.avisar("Gracias. El equipo de Clover revisa esta respuesta.");
        }}
      />
      <Hoja visible={medios} onCerrar={() => setMedios(false)} titulo="Medio de pago">
        <HojaMedios
          medio={compra?.medio ?? "tarjeta"}
          onUsar={(m) => {
            setMedios(false);
            setCompra((c) => (c ? { ...c, medio: m, fase: c.fase === "rechazada" ? "reservada" : c.fase } : c));
          }}
        />
      </Hoja>
    </Pantalla>
  );
}

/* ---------- Piezas de la pantalla ---------- */

function BurbujaAsistente({ children, conBorde }: { children: ReactNode; conBorde?: boolean }) {
  const tema = useTema();
  return (
    <View style={{ alignSelf: "stretch", backgroundColor: tema.fondo, borderWidth: 1, borderColor: conBorde ? color.neutro[300] : tema.linea, padding: espacio[4], gap: espacio[3], borderRadius: 16, borderTopLeftRadius: 0 }}>
      {children}
    </View>
  );
}

function RespuestaVista({
  item,
  fichas,
  boletos,
  compra,
  sesion,
  onEnviar,
  onAccion,
  onLargo,
  onCopiar,
  onReportar,
  onReservar,
}: {
  item: Extract<Item, { tipo: "asistente" }>;
  fichas: Record<string, { rifa: Rifa; rifador: Rifador }>;
  boletos: BoletoConRifa[];
  compra: Compra | null;
  sesion: ReturnType<typeof useApp>["sesion"];
  onEnviar: (t: string) => void;
  onAccion: (a: AccionAsistente) => void;
  onLargo: () => void;
  onCopiar: () => void;
  onReportar: () => void;
  onReservar: (c: Compra) => void;
}) {
  const { r } = item;
  const rifas = (r.rifas ?? []).map((x) => fichas[x]).filter((f): f is { rifa: Rifa; rifador: Rifador } => Boolean(f));
  const garantias = r.garantiasDe ? fichas[r.garantiasDe] : undefined;
  const susBoletos = (r.boletos ?? []).map((x) => boletos.find((b) => b.boleto.id === x)).filter((b): b is BoletoConRifa => Boolean(b));
  const conf = r.confirmacion;
  const fichaConf = conf ? fichas[conf.rifaId] : undefined;
  const esCompraActiva = compra !== null && compra.resumenId === item.id;
  const numeroConf = esCompraActiva ? compra.numero : conf?.numeros[0];
  const libres = /libres: ([\d, ]+)\./.exec(r.texto)?.[1]?.split(", ") ?? [];
  const algunaEnVenta = rifas.some((f) => f.rifa.estado === "en_venta");

  return (
    <Pressable onLongPress={onLargo} delayLongPress={350} accessibilityHint="Mantén presionado para copiar o reportar">
      <BurbujaAsistente>
        {item.primera ? <AutoriaAsistente /> : null}
        <Texto>{r.texto}</Texto>
        {rifas.map(({ rifa, rifador }) => (
          <TarjetaRifa
            key={rifa.id}
            rifa={rifa}
            rifador={rifador}
            datosEnLineas
            acciones={
              <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[2], paddingTop: espacio[2] }}>
                <Boton variante="secundario" onPress={() => router.push(`/rifa/${rifa.id}`)}>
                  Ver la rifa
                </Boton>
                {rifa.estado === "en_venta" ? (
                  <Boton variante="texto" onPress={() => onEnviar(`Quiero elegir números de la ${rifa.nombre}`)}>
                    Elegir números
                  </Boton>
                ) : null}
              </View>
            }
          />
        ))}
        {algunaEnVenta ? <LineaResponsable /> : null}
        {garantias ? <SelloCompleto rifa={garantias.rifa} /> : null}
        {susBoletos.map((b) => (
          <BoletoCompacto key={b.boleto.id} numero={b.boleto.numero} rifa={b.rifa} estado={b.boleto.estado} onPress={() => router.push(`/boleto/${b.boleto.id}`)} />
        ))}
        {conf && fichaConf && numeroConf ? (
          <ResumenCompra
            rifa={fichaConf.rifa}
            rifador={fichaConf.rifador}
            numero={numeroConf}
            comprador={sesion}
            activo={esCompraActiva && !item.historial && (compra.fase === "propuesta" || compra.fase === "reservando")}
            reservando={esCompraActiva && compra.fase === "reservando"}
            pregunta={conf.pregunta}
            onReservar={() => esCompraActiva && onReservar(compra)}
            onCambiar={() => router.push(`/numeros/${conf.rifaId}`)}
          />
        ) : null}
        {libres.length > 0 ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espacio[2] }}>
            {libres.map((n) => (
              <Pressable
                key={n}
                onPress={() => onEnviar(`¿Está libre el ${n}?`)}
                accessibilityRole="button"
                accessibilityLabel={`Número ${n}, disponible`}
                style={{ minWidth: 64, height: 48, paddingHorizontal: espacio[3], borderWidth: 1, borderColor: color.neutro[300], alignItems: "center", justifyContent: "center", ...esquina.s }}
              >
                <Texto nivel="dato">{n}</Texto>
              </Pressable>
            ))}
          </View>
        ) : null}
        {r.textoFinal ? <Texto>{r.textoFinal}</Texto> : null}
        {r.acciones && r.acciones.length > 0 ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", marginLeft: -espacio[3] }}>
            {r.acciones.map((a) => (
              <Boton key={a.texto} variante="texto" onPress={() => onAccion(a)}>
                {a.texto}
              </Boton>
            ))}
          </View>
        ) : null}
        {r.sugerencias && r.sugerencias.length > 0 ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espacio[2] }}>
            {r.sugerencias.map((s) =>
              s === "Uno al azar" ? (
                <Boton key={s} variante="texto" icono="azar" onPress={() => onEnviar(s)}>
                  {s}
                </Boton>
              ) : (
                <ChipSugerencia key={s} texto={s} onPress={() => onEnviar(s)} />
              ),
            )}
          </View>
        ) : null}
        <View style={{ flexDirection: "row", marginLeft: -espacio[3], marginBottom: -espacio[3] }}>
          <BotonIcono icono="copiar" etiqueta="Copiar la respuesta" onPress={onCopiar} />
          <BotonIcono icono="reportar" etiqueta="Reportar la respuesta" onPress={onReportar} />
        </View>
      </BurbujaAsistente>
    </Pressable>
  );
}

function HojaMedios({ medio, onUsar }: { medio: MedioPago; onUsar: (m: MedioPago) => void }) {
  const [elegido, setElegido] = useState<MedioPago>(medio);
  const orden: MedioPago[] = ["pse", "tarjeta", "nequi", "daviplata"];
  return (
    <>
      <View accessibilityRole="radiogroup" accessibilityLabel="Medio de pago">
        {orden.map((m) => (
          <BotonOpcion key={m} texto={MEDIOS_PAGO[m]} elegido={elegido === m} onPress={() => setElegido(m)} />
        ))}
      </View>
      <Boton bloque onPress={() => onUsar(elegido)}>
        Usar este medio
      </Boton>
    </>
  );
}

function HojaReportarRespuesta({ respuestaId, onCerrar, onEnviado }: { respuestaId: string | null; onCerrar: () => void; onEnviado: () => void }) {
  const repo = useRepositorio();
  const [motivo, setMotivo] = useState<string | null>(null);
  const [detalle, setDetalle] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState(false);
  const enviar = async () => {
    if (!motivo || !respuestaId) return;
    setEnviando(true);
    setError(false);
    try {
      await repo.reportar({ objeto: "mensaje", objetoId: respuestaId, motivo, detalle: detalle.trim() || undefined });
      setMotivo(null);
      setDetalle("");
      onEnviado();
    } catch {
      setError(true);
    } finally {
      setEnviando(false);
    }
  };
  return (
    <Hoja visible={respuestaId !== null} onCerrar={onCerrar} titulo="¿Qué está mal en esta respuesta?" bloqueada={enviando}>
      <View accessibilityRole="radiogroup" accessibilityLabel="Motivo">
        {MOTIVOS_REPORTE.map((m) => (
          <BotonOpcion key={m} texto={m} elegido={motivo === m} onPress={() => setMotivo(m)} />
        ))}
      </View>
      <Campo etiqueta="Cuéntanos más (opcional)" multilinea maxLength={500} value={detalle} onChangeText={setDetalle} />
      {error ? <Etiqueta tono="alerta">No pudimos enviar el reporte. Intenta de nuevo.</Etiqueta> : null}
      <Boton bloque deshabilitado={!motivo} cargando={enviando} onPress={() => void enviar()}>
        {enviando ? "Enviando…" : "Enviar el reporte"}
      </Boton>
    </Hoja>
  );
}
