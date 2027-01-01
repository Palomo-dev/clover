/**
 * C30 · Asistente y C31 · Compra guiada en el chat (mismo hilo).
 * El asistente se identifica siempre como inteligencia artificial: en la presentación, en el
 * encabezado y en la línea fija bajo la barra. Responde con
 * `repo.preguntarAsistente` (guion). Comprar pide dos toques de Laura: «Sí, reservar» (`repo.reservar`)
 * y el botón del formulario de la pasarela (`repo.pagar`). El número de la tarjeta nunca llega a Clover, y un
 * mensaje que parece un número de tarjeta no se envía.
 */
import {
  AVISO_TARJETA,
  ErrorDatos,
  frenoDe,
  MEDIOS_PAGO,
  hora,
  lugaresDeError,
  numeroBoleto,
  pareceTarjeta,
  pesos,
  pideUbicacion,
  segundosRestantes,
  type AccionAsistente,
  type BoletoConRifa,
  type Boleto,
  type CamposCobro,
  type FormularioCobro,
  type FrenoDeCompra,
  type MedioPago,
  type Mensaje,
  type Reserva,
  type ResultadoPago,
  type RespuestaAsistente,
  type Rifa,
  type Rifador,
} from "@clover/datos-compradores";
import { GrupoOpciones } from "@clover/ui-movil";
import { router, type Href } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FlatList, Pressable, ScrollView, Share, View } from "react-native";
import { useComoSePaga, usePasoCodigo } from "@/adaptadores/cobro";
import { codigoError, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { useControl } from "@/estado/control";
import { Aviso, Boton, BotonIcono, Cabecera, Campo, Esqueleto, Fila, Grupo, Hoja, LineaResponsable, Pantalla, Texto, useAtrasAndroid } from "@/locales";
import { BotonesPorLugar, PropuestaVarios } from "@/pantallas/compra2026/asistente-extra";
import { ubicacionConLimite } from "@/pantallas/compra2026/ubicacion";
import { AyudaDelAsistente } from "@/pantallas/control/asistente";
import { pegarPesos } from "@/pantallas/cuenta/textos";
import { TemporizadorReserva } from "@/pantallas/f1/comun/piezas";
import { FichaNumero } from "@/pantallas/f2/comun/componentes";
import { espacio, margen } from "@/tema";
import { BoletoAprobado, FranjaPasarela, PasarelaChat, Pensando, Respuesta, ResumenCompra, textoAprobado } from "./comun/asistente";
import { AvisoBloqueoChat, BarraEscritura, Burbuja, MarcoHilo, SeparadorFecha, copiarTexto, textoSeparador } from "./comun/chat";
import { AvatarAsistente, BoletoCompacto, BotonOpcion, ChipSugerencia, FilaSugerencias, MenuHoja, Nota } from "./comun/piezas";
import { SelloCompleto, TarjetaRespuesta } from "./comun/tarjetas";

const PRESENTACION = "Soy el Asistente de Clover, una inteligencia artificial. Busco rifas, te explico sus garantías y reviso tus boletos. Puedo equivocarme: antes de comprar, mira los datos en la ficha de la rifa.";
const SUGERENCIAS = ["Rifas de tecnología", "Menos de $ 50.000", "¿Cómo se elige al ganador?", "Mis boletos"];
const SUGERENCIAS_INICIO = ["Rifas de motos por menos de $ 100.000", "¿Cómo sé que una rifa es confiable?", "¿Cuándo juegan mis boletos?", "¿Cómo reclamo un premio?"];
const MOTIVOS_REPORTE = ["Tiene datos equivocados", "No respondió lo que pregunté", "Me empujó a comprar", "Otro motivo"];
const CUENTA_INCOMPLETA = "Para comprar necesito que completes tu cuenta: nombre, documento y declaración de mayoría de edad.";

type Item =
  | { tipo: "yo"; id: string; texto: string; fecha: string }
  | { tipo: "asistente"; id: string; fecha: string; r: RespuestaAsistente; primera?: boolean; historial?: boolean }
  | { tipo: "franja"; id: string; texto: string }
  | { tipo: "reserva"; id: string; compraId: string }
  | { tipo: "aprobado"; id: string; compraId: string }
  | { tipo: "vencida"; id: string; compraId: string; rechazo: boolean }
  | { tipo: "cuenta"; id: string }
  /** Lo que contestó el servidor al reservar o pagar: mínimo, lugar, ventas en pausa, registro… */
  | { tipo: "razon"; id: string; texto: string; ir?: { texto: string; ruta: string }; otra?: { texto: string; compra: Compra } }
  | { tipo: "pensando"; id: string }
  | { tipo: "error"; id: string; pregunta?: string; reserva?: { compra: Compra; eco: string } };

/** `sin_confirmar`: falló la conexión al pagar y la reserva sigue. `rechazada` y `vencida`: los números quedaron libres. */
type Fase = "propuesta" | "reservando" | "reservada" | "pagando" | "sin_confirmar" | "rechazada" | "aprobada" | "vencida";
interface Compra {
  id: string;
  resumenId: string;
  rifaId: string;
  numeros: string[];
  fase: Fase;
  medio: MedioPago;
  reserva?: Reserva;
  boletos?: Boleto[];
  aprobadoEn?: Date;
  referencia?: string;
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
  const { recargar: recargarControl } = useControl();
  const [estado, setEstado] = useState<"cargando" | "listo">("cargando");
  const [items, setItems] = useState<Item[]>([]);
  const [fichas, setFichas] = useState<Record<string, { rifa: Rifa; rifador: Rifador }>>({});
  const [boletos, setBoletos] = useState<BoletoConRifa[]>([]);
  const [compra, setCompra] = useState<Compra | null>(null);
  const como = useComoSePaga(compra?.reserva?.id, compra?.medio);
  const [errorCobro, setErrorCobro] = useState<string | null>(null);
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

  /** Se acabó el tiempo o la pasarela rechazó el pago: los números quedaron libres y se ofrece volver a reservar. */
  const marcarVencida = useCallback((c: Compra, rechazo = false) => {
    setCompra((x) => (x && x.id === c.id ? { ...x, fase: rechazo ? "rechazada" : "vencida" } : x));
    setItems((l) => (l.some((i) => i.tipo === "vencida" && i.compraId === c.id) ? l : [...l, { tipo: "vencida", id: nuevoId("vencida"), compraId: c.id, rechazo }]));
  }, []);

  const vence = compra?.reserva?.vence;
  const reservaActiva = compra !== null && (compra.fase === "reservada" || compra.fase === "sin_confirmar" || compra.fase === "pagando");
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
      // La respuesta llena la misma burbuja que decía «pensando»: si fuera otra, el chat daría un salto.
      const id = nuevoId("as");
      setPensando(true);
      setItems((l) => [...l.filter((i) => i.tipo !== "pensando"), { tipo: "pensando", id }]);
      try {
        const r = await repo.preguntarAsistente(pregunta);
        if (mio !== turno.current) return;
        const sesion = r.confirmacion ? await repo.sesion().catch(() => null) : app.sesion;
        if (mio !== turno.current) return;
        if (r.confirmacion && (!sesion || !sesion.mayorDeEdad)) {
          setItems((l) => [...l.filter((i) => i.tipo !== "pensando"), { tipo: "cuenta", id }]);
        } else {
          setItems((l) => [...l.filter((i) => i.tipo !== "pensando"), { tipo: "asistente", id, fecha: ahoraIso(), r }]);
          const conf = r.confirmacion;
          if (conf && conf.numeros.length > 0) setCompra({ id: nuevoId("compra"), resumenId: id, rifaId: conf.rifaId, numeros: conf.numeros, fase: "propuesta", medio: "tarjeta" });
        }
      } catch {
        if (mio !== turno.current) return;
        setItems((l) => [...l.filter((i) => i.tipo !== "pensando"), { tipo: "error", id, pregunta }]);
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

  const decir = (razon: string, ir?: { texto: string; ruta: string }, otra?: { texto: string; compra: Compra }) => setItems((l) => [...l, { tipo: "razon", id: nuevoId("razon"), texto: razon, ir, otra }]);

  /** Su límite o su pausa no dejan: se dice cuánto sí alcanza y dónde verlo. */
  const porControl = (f: FrenoDeCompra, c: Compra) => {
    void recargarControl();
    if (f.tipo !== "limite") return decir(f.mensaje, { texto: f.tipo === "falta_limite" ? "Poner un límite" : "Ver tu control", ruta: f.tipo === "falta_limite" ? "/perfil/control/limite" : "/perfil/control" });
    const otra = f.alcanzan > 0 && f.alcanzan < c.numeros.length ? { texto: `Reservar ${f.alcanzan} · ${pesos(f.alcanzan * f.precio, f.moneda)}`, compra: { ...c, id: nuevoId("compra"), numeros: c.numeros.slice(0, f.alcanzan), fase: "propuesta" as const } } : undefined;
    decir(otra ? `${f.mensaje} Te alcanza para ${f.alcanzan}.` : f.mensaje, { texto: "Ver mi límite", ruta: "/perfil/control" }, otra);
  };

  const reservar = async (c: Compra, eco: string) => {
    setItems((l) => [...l, { tipo: "yo", id: nuevoId("yo"), texto: eco, fecha: ahoraIso() }]);
    setCompra({ ...c, fase: "reservando" });
    try {
      /* La ubicación acompaña la compra solo si ya dio el permiso: aquí no se pide. */
      const ubicacion = await ubicacionConLimite(3000);
      const reserva = await (ubicacion ? repo.reservar(c.rifaId, c.numeros, { ubicacion }) : repo.reservar(c.rifaId, c.numeros));
      setReloj(ahoraMs());
      setCompra({ ...c, fase: "reservada", reserva });
      setItems((l) => [...l, { tipo: "reserva", id: nuevoId("reserva"), compraId: c.id }]);
    } catch (e) {
      setCompra(null);
      const codigo = codigoError(e);
      const freno = frenoDe(e);
      if (freno) porControl(freno, c);
      else if (codigo === "sin_sesion") setItems((l) => [...l, { tipo: "cuenta", id: nuevoId("cuenta") }]);
      else if (codigo === "no_disponible") void preguntar(`¿Está libre el ${c.numeros[0]}?`);
      else if (pideUbicacion(e)) decir((e as ErrorDatos).message, { texto: "Seguir en la rifa", ruta: `/numeros/${c.rifaId}` });
      else if (e instanceof ErrorDatos && codigo !== "sin_conexion" && e.message) decir(e.message);
      else setItems((l) => [...l, { tipo: "error", id: nuevoId("error"), reserva: { compra: c, eco } }]);
    }
  };

  /** El pago ya tiene respuesta: el boleto en el hilo, o los números libres. */
  const acabar = async (c: Compra, r: Exclude<ResultadoPago, { estado: "codigo" }>) => {
    if (r.estado === "aprobado") {
      setCompra({ ...c, fase: "aprobada", boletos: r.boletos, aprobadoEn: new Date(), referencia: r.referencia });
      setItems((l) => [...l, { tipo: "aprobado", id: nuevoId("aprobado"), compraId: c.id }]);
      void cargarBoletos();
    } else {
      /* Aquí se vuelve a reservar: los números de antes se sueltan. */
      if (r.estado === "rechazado" && c.reserva) await repo.liberarReserva(c.reserva.id).catch(() => undefined);
      marcarVencida(c, r.estado === "rechazado");
    }
  };

  const codigo = usePasoCodigo(compra?.reserva?.id ?? "", {
    esperaMs: 0,
    alEsperar: () => setCompra((c) => c && { ...c, fase: "pagando" }),
    alVolver: () => setCompra((c) => c && { ...c, fase: "reservada" }),
    alTerminar: (r) => {
      if (compra) void acabar(compra, r);
    },
  });

  const pagar = async ({ rechaza, cobro, formulario }: { rechaza?: boolean; cobro?: CamposCobro; formulario?: FormularioCobro }) => {
    if (!compra?.reserva) return;
    setErrorCobro(null);
    const c = compra;
    const reserva = compra.reserva;
    setCompra({ ...c, fase: "pagando" });
    try {
      const ubicacion = await ubicacionConLimite(3000);
      const r = await repo.pagar(reserva.id, c.medio, { ...(ubicacion ? { ubicacion } : {}), ...(rechaza ? { simularRechazo: true } : {}), ...(cobro && formulario ? { cobro: { formulario, campos: cobro } } : {}) });
      if (r.estado === "codigo") {
        setCompra({ ...c, fase: "reservada" });
        codigo.abrir();
      } else await acabar(c, r);
    } catch (e) {
      const freno = frenoDe(e);
      if (freno) {
        setCompra(null);
        await repo.liberarReserva(reserva.id).catch(() => undefined);
        porControl(freno, c);
      } else if (lugaresDeError(e)) {
        /* No se vende donde está: se sueltan los números y no se cobra. */
        setCompra(null);
        await repo.liberarReserva(reserva.id).catch(() => undefined);
        decir((e as ErrorDatos).message);
      } else if (pideUbicacion(e)) {
        setCompra({ ...c, fase: "reservada" });
        decir((e as ErrorDatos).message, { texto: "Seguir en el pago", ruta: `/compra/${reserva.id}` });
      } else if (codigoError(e) === "reserva_vencida") {
        marcarVencida(c);
      } else if (cobro && e instanceof ErrorDatos && e.codigo === "datos_invalidos") {
        setCompra({ ...c, fase: "reservada" });
        setErrorCobro(e.message);
      } else if (e instanceof ErrorDatos && e.codigo !== "sin_conexion" && e.message) {
        setCompra({ ...c, fase: "reservada" });
        decir(e.message);
      } else {
        setCompra({ ...c, fase: "sin_confirmar" });
      }
    }
  };

  const volverAReservar = (c: Compra) => {
    const nueva: Compra = { id: nuevoId("compra"), resumenId: c.resumenId, rifaId: c.rifaId, numeros: c.numeros, fase: "propuesta", medio: c.medio };
    void reservar(nueva, "Volver a reservar");
  };

  const accion = (a: AccionAsistente) => {
    if (a.destino === "rifa" && a.id) router.push(`/rifa/${a.id}`);
    else if (a.destino === "comprobantes" && a.id) router.push(`/rifa/${a.id}/garantias`);
    else if (a.destino === "boletos") router.push("/boletos");
    else if (a.destino === "boleto" && a.id) router.push(`/boleto/${a.id}`);
    else if (a.destino === "premio" && a.id) router.push(`/premio/${a.id}`);
    else if (a.destino === "control") router.push("/perfil/control");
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
          <Respuesta>
            <Pensando />
          </Respuesta>
        );
      case "error":
        return (
          <Respuesta>
            <Texto>No pude responder ahora. Intenta de nuevo.</Texto>
            <Boton
              compacto
              variante="secundario"
              style={{ alignSelf: "flex-start" }}
              onPress={() => {
                setItems((l) => l.filter((i) => i.id !== item.id));
                if (item.pregunta) void preguntar(item.pregunta);
                else if (item.reserva) void reservar(item.reserva.compra, item.reserva.eco);
              }}
            >
              Reintentar
            </Boton>
          </Respuesta>
        );
      case "cuenta":
        return (
          <Respuesta>
            <Texto>{CUENTA_INCOMPLETA}</Texto>
            <Boton bloque onPress={completarCuenta}>
              Completar mi cuenta
            </Boton>
          </Respuesta>
        );
      case "razon": {
        const { ir, otra } = item;
        return (
          <Respuesta>
            <Texto>{pegarPesos(item.texto)}</Texto>
            {otra ? (
              <Boton
                bloque
                variante="compra"
                onPress={() => {
                  setItems((l) => l.map((i) => (i.id === item.id ? { ...item, otra: undefined } : i)));
                  void reservar(otra.compra, otra.texto);
                }}
              >
                {otra.texto}
              </Boton>
            ) : null}
            {ir ? (
              <Boton compacto variante="secundario" style={{ alignSelf: "flex-start" }} onPress={() => router.push(ir.ruta as Href)}>
                {ir.texto}
              </Boton>
            ) : null}
          </Respuesta>
        );
      }
      case "franja":
        return <FranjaPasarela texto={item.texto} />;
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
            onCopiar={() => void copiarTexto(item.r.texto).then((ok) => app.avisar(ok ? "Copiamos la respuesta." : "No pudimos copiar la respuesta.", "falla"))}
            onReportar={() => setReportarDe(item.id)}
            onReservar={(c) => void reservar(c, c.numeros.length > 1 ? `Sí, reservar los ${c.numeros.length}` : "Sí, reservar")}
            sesion={app.sesion}
          />
        );
      case "reserva": {
        const c = compra?.id === item.compraId ? compra : null;
        const ficha = c ? fichas[c.rifaId] : undefined;
        const numeros = (c?.numeros ?? []).map((n) => (ficha ? numeroBoleto(n, ficha.rifa.cifras) : n));
        const varios = numeros.length > 1;
        return (
          <Respuesta>
            <Texto>{`Listo, ${varios ? `los ${numeros.length} números están reservados` : `el ${numeros[0] ?? "número"} está reservado`} a tu nombre. Paga en el formulario de la pasarela: yo no veo los datos de tu tarjeta.`}</Texto>
            {c && (c.fase === "reservada" || c.fase === "pagando" || c.fase === "sin_confirmar") ? <TemporizadorReserva numeros={numeros} segundos={segundos} /> : null}
            {c && ficha && c.reserva ? (
              c.fase === "aprobada" && c.aprobadoEn ? (
                <FranjaPasarela texto={textoAprobado(c.reserva.total, c.aprobadoEn, c.reserva.moneda, c.referencia)} />
              ) : c.fase === "rechazada" ? (
                <FranjaPasarela texto="La pasarela rechazó el pago. No se hizo ningún cobro." />
              ) : c.fase === "vencida" ? (
                <FranjaPasarela texto={`Tu reserva venció y ${varios ? "los números quedaron libres" : `el ${numeros[0]} quedó libre`}. No se cobró nada.`} />
              ) : (
                <>
                  <PasarelaChat
                    total={c.reserva.total}
                    moneda={c.reserva.moneda}
                    medio={c.medio}
                    pagando={c.fase === "pagando"}
                    sinConfirmar={c.fase === "sin_confirmar"}
                    onCambiarMedio={() => setMedios(true)}
                    como={como}
                    error={errorCobro}
                    paso={codigo.paso}
                    onPagar={(pago) => void pagar(pago)}
                  />
                  <LineaResponsable />
                </>
              )
            ) : null}
          </Respuesta>
        );
      }
      case "aprobado": {
        const c = compra?.id === item.compraId ? compra : null;
        const ficha = c ? fichas[c.rifaId] : undefined;
        const b = c?.boletos?.[0];
        if (!c || !ficha || !b) return null;
        const total = c.boletos?.length ?? 1;
        if (total > 1)
          return (
            <Respuesta>
              <Texto>{`Pago aprobado. Tus ${total} boletos ya están a tu nombre.`}</Texto>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espacio[2] }}>
                {c.boletos?.map((x) => (
                  <FichaNumero key={x.id} numero={numeroBoleto(x.numero, ficha.rifa.cifras)} onPress={() => router.push(`/boleto/${x.id}`)} />
                ))}
              </View>
              <Boton bloque onPress={() => c.reserva && router.push(`/compra/${c.reserva.id}/boleto`)}>
                Ver mis boletos
              </Boton>
              <Nota>Te uniste al canal de la rifa.</Nota>
              <LineaResponsable />
            </Respuesta>
          );
        return (
          <Respuesta>
            <Texto>{`Pago aprobado. El ${numeroBoleto(b.numero, ficha.rifa.cifras)} es tuyo.`}</Texto>
            <BoletoAprobado rifa={ficha.rifa} numero={b.numero} titular={b.titular} codigo={b.codigo} rifador={ficha.rifador.nombre} alCopiar={() => void copiarTexto(b.codigo).then((ok) => ok && app.avisar("Copiamos el código."))} />
            <Boton bloque onPress={() => c.reserva && router.push(`/compra/${c.reserva.id}/boleto`)}>
              Ver mi boleto
            </Boton>
            <Boton
              bloque
              variante="secundario"
              icono="compartir"
              onPress={() => void Share.share({ message: `Mi boleto ${numeroBoleto(b.numero, ficha.rifa.cifras)} de la rifa ${ficha.rifa.nombre} en Clover.` }).catch(() => undefined)}
            >
              Compartir
            </Boton>
            <Nota>Te uniste al canal de la rifa.</Nota>
            <LineaResponsable />
          </Respuesta>
        );
      }
      case "vencida": {
        const c = compra?.id === item.compraId ? compra : null;
        return (
          <Respuesta>
            <Texto>{`${item.rechazo ? "El pago no pasó" : "Se acabó el tiempo"} y ${(c?.numeros.length ?? 1) > 1 ? "los números quedaron libres" : `el ${c?.numeros[0] ?? "número"} quedó libre`}. No se cobró nada.`}</Texto>
            <Boton bloque deshabilitado={!c || (c.fase !== "vencida" && c.fase !== "rechazada")} onPress={() => c && volverAReservar(c)}>
              Volver a reservar
            </Boton>
            <Boton bloque variante="secundario" onPress={() => c && router.push(`/numeros/${c.rifaId}`)}>
              {(c?.numeros.length ?? 1) > 1 ? "Elegir otros números" : "Elegir otro número"}
            </Boton>
          </Respuesta>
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
      <Cabecera
        onAtras={volver}
        titulo="Asistente de Clover"
        subtitulo="Inteligencia artificial"
        inicio={<AvatarAsistente tamano={40} />}
        acciones={<BotonIcono variante="relleno" icono="mas-opciones" etiqueta="Más opciones" onPress={() => setMenu(true)} />}
      />

      <MarcoHilo
        pie={
          <BarraEscritura
            valor={texto}
            onCambio={(t) => {
              setTexto(t);
              setAvisoTarjeta(false);
            }}
            onEnviar={() => enviar()}
            marcador="Pregunta lo que quieras"
            onDetener={pensando ? detener : undefined}
            arriba={
              avisoTarjeta ? (
                <View style={{ paddingHorizontal: margen, paddingTop: espacio[2] }}>
                  <AvisoBloqueoChat texto={AVISO_TARJETA} />
                </View>
              ) : !inicio && !reservaActiva ? (
                <FilaSugerencias sugerencias={SUGERENCIAS} onElegir={(s) => enviar(s)} />
              ) : null
            }
            abajo="Es una inteligencia artificial y puede equivocarse"
          />
        }
      >
        {(hueco) =>
          estado === "cargando" ? (
            <View style={{ flex: 1, padding: margen, gap: espacio[4] }} accessibilityRole="progressbar" accessibilityLabel="Cargando la conversación">
              <Esqueleto alto={96} ancho="85%" />
              <Esqueleto alto={48} ancho="60%" style={{ alignSelf: "flex-end" }} />
              <Esqueleto alto={160} ancho="85%" />
              <Esqueleto alto={48} ancho="55%" style={{ alignSelf: "flex-end" }} />
            </View>
          ) : inicio ? (
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: margen, paddingTop: espacio[4], paddingBottom: hueco + espacio[4], gap: espacio[5] }}>
              <View style={{ gap: espacio[3] }}>
                <Texto nivel="h1">{app.sesion ? `Hola, ${app.sesion.nombre.split(" ")[0]}. ¿Qué buscas hoy?` : "Hola. ¿Qué buscas hoy?"}</Texto>
                <Texto tono="2">{PRESENTACION}</Texto>
              </View>
              <Grupo>
                {SUGERENCIAS_INICIO.map((s, i) => (
                  <Fila key={s} titulo={s} onPress={() => enviar(s)} linea={i < SUGERENCIAS_INICIO.length - 1} />
                ))}
              </Grupo>
            </ScrollView>
          ) : (
            <FlatList
              inverted
              initialNumToRender={60}
              data={filas}
              keyExtractor={(i) => i.id}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingHorizontal: margen, paddingTop: hueco, paddingBottom: espacio[3], gap: espacio[5] }}
              renderItem={renderItem}
            />
          )
        }
      </MarcoHilo>

      <MenuHoja
        visible={menu}
        onCerrar={() => setMenu(false)}
        titulo="Tu asistente"
        opciones={[
          { texto: "Conversación nueva", icono: "crear", onPress: conversacionNueva },
          { texto: "Reportar una respuesta", icono: "reportar", onPress: () => setReportarDe(ultimaRespuesta?.id ?? "presentacion") },
          { texto: "Cómo funciona el asistente", icono: "info", onPress: () => setComoFunciona(true) },
        ]}
      />
      <MenuHoja
        visible={opcionesDe !== null}
        onCerrar={() => setOpcionesDe(null)}
        titulo="Respuesta"
        opciones={
          opcionesDe
            ? [
                { texto: "Copiar", icono: "copiar", onPress: () => void copiarTexto(opcionesDe.r.texto).then((ok) => app.avisar(ok ? "Copiamos la respuesta." : "No pudimos copiar la respuesta.", "falla")) },
                { texto: "Reportar esta respuesta", icono: "reportar", onPress: () => setReportarDe(opcionesDe.id) },
              ]
            : []
        }
      />
      <Hoja
        visible={comoFunciona}
        onCerrar={() => setComoFunciona(false)}
        titulo="Cómo funciona"
        acciones={
          <Boton bloque onPress={() => setComoFunciona(false)}>
            Entendido
          </Boton>
        }
      >
        <Grupo>
          <Fila icono="buscar" titulo="Busca rifas y números libres" />
          <Fila icono="autorizacion" titulo="Explica garantías y resultados" />
          <Fila icono="boleto" titulo="Te acompaña a comprar" detalle="Tú confirmas cada paso" linea={false} />
        </Grupo>
        <Texto nivel="h3" accessibilityRole="header">
          Lo que no hace
        </Texto>
        <Texto>Ver ni guardar los datos de tu tarjeta.</Texto>
        <Texto>Recomendar números por suerte ni predecir resultados.</Texto>
        <Texto>Reservar o pagar sin tu confirmación.</Texto>
        <Nota>Es una inteligencia artificial y puede equivocarse: antes de comprar, mira los datos en la ficha de la rifa.</Nota>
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
            codigo.cerrar();
            setCompra((c) => (c ? { ...c, medio: m, fase: c.fase === "sin_confirmar" ? "reservada" : c.fase } : c));
          }}
        />
      </Hoja>
    </Pantalla>
  );
}

/* ---------- Piezas de la pantalla ---------- */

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
  const numerosConf = (esCompraActiva ? compra.numeros : conf?.numeros) ?? [];
  const numeroConf = numerosConf[0];
  const activo = esCompraActiva && !item.historial && (compra.fase === "propuesta" || compra.fase === "reservando");
  const libres = /libres: ([\d, ]+)\./.exec(r.texto)?.[1]?.split(", ") ?? [];
  const algunaEnVenta = rifas.some((f) => f.rifa.estado === "en_venta");

  return (
    <Pressable onLongPress={onLargo} delayLongPress={350} accessibilityHint="Mantén presionado para copiar o reportar">
      <Respuesta>
        <Texto>{r.texto}</Texto>
        {rifas.map(({ rifa }) => (
          <TarjetaRespuesta
            key={rifa.id}
            rifa={rifa}
            acciones={
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espacio[2] }}>
                <Boton compacto variante="secundario" onPress={() => router.push(`/rifa/${rifa.id}`)}>
                  Ver la rifa
                </Boton>
                {rifa.estado === "en_venta" ? (
                  <Boton compacto etiqueta={`Elegir números: ${rifa.nombre}`} onPress={() => onEnviar(`Quiero elegir números para ${rifa.nombre}`)}>
                    Elegir números
                  </Boton>
                ) : null}
              </View>
            }
          />
        ))}
        {algunaEnVenta ? <LineaResponsable /> : null}
        {garantias ? <SelloCompleto rifa={garantias.rifa} rifador={garantias.rifador} /> : null}
        {susBoletos.map((b) => (
          <BoletoCompacto key={b.boleto.id} numero={b.boleto.numero} rifa={b.rifa} estado={b.boleto.estado} onPress={() => router.push(`/boleto/${b.boleto.id}`)} />
        ))}
        {conf && fichaConf && numerosConf.length > 1 ? (
          <PropuestaVarios
            rifa={fichaConf.rifa}
            numeros={numerosConf}
            activo={activo}
            reservando={esCompraActiva && compra.fase === "reservando"}
            onReservar={() => esCompraActiva && onReservar(compra)}
            onCambiar={() => router.push(`/numeros/${conf.rifaId}`)}
          />
        ) : conf && fichaConf && numeroConf ? (
          <ResumenCompra
            rifa={fichaConf.rifa}
            rifador={fichaConf.rifador}
            numero={numeroConf}
            comprador={sesion}
            activo={activo}
            reservando={esCompraActiva && compra.fase === "reservando"}
            pregunta={conf.pregunta}
            onReservar={() => esCompraActiva && onReservar(compra)}
            onCambiar={() => router.push(`/numeros/${conf.rifaId}`)}
          />
        ) : null}
        {r.porLugar ? <BotonesPorLugar ciudad={r.porLugar.ciudad} /> : null}
        {libres.length > 0 ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espacio[2] }}>
            {libres.map((n) => (
              <FichaNumero key={n} numero={n} onPress={() => onEnviar(`¿Está libre el ${n}?`)} etiqueta={`Número ${n}, disponible`} />
            ))}
          </View>
        ) : null}
        {r.ayudaJuego ? <AyudaDelAsistente linea={r.ayudaJuego.linea} vieja={item.historial} /> : null}
        {r.textoFinal ? <Texto>{r.textoFinal}</Texto> : null}
        {r.acciones && r.acciones.length > 0 ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espacio[2] }}>
            {r.acciones.map((a) => (
              <Boton key={a.texto} compacto variante="secundario" onPress={() => onAccion(a)}>
                {a.texto}
              </Boton>
            ))}
          </View>
        ) : null}
        {r.sugerencias && r.sugerencias.length > 0 ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espacio[2] }}>
            {r.sugerencias.map((s) =>
              s === "Uno al azar" ? (
                <ChipSugerencia key={s} texto={s} icono="azar" onPress={() => onEnviar(s)} />
              ) : (
                <ChipSugerencia key={s} texto={s} onPress={() => onEnviar(s)} />
              ),
            )}
          </View>
        ) : null}
        <View style={{ flexDirection: "row", marginLeft: -espacio[3], marginTop: -espacio[2] }}>
          <BotonIcono icono="copiar" etiqueta="Copiar la respuesta" onPress={onCopiar} />
          <BotonIcono icono="reportar" etiqueta="Reportar la respuesta" onPress={onReportar} />
        </View>
      </Respuesta>
    </Pressable>
  );
}

function HojaMedios({ medio, onUsar }: { medio: MedioPago; onUsar: (m: MedioPago) => void }) {
  const [elegido, setElegido] = useState<MedioPago>(medio);
  const orden: MedioPago[] = ["pse", "tarjeta", "nequi", "daviplata"];
  return (
    <>
      <GrupoOpciones etiqueta="Elige un medio">
        {orden.map((m) => (
          <BotonOpcion key={m} texto={MEDIOS_PAGO[m]} elegido={elegido === m} onPress={() => setElegido(m)} />
        ))}
      </GrupoOpciones>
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
      <GrupoOpciones etiqueta="Elige un motivo">
        {MOTIVOS_REPORTE.map((m) => (
          <BotonOpcion key={m} texto={m} elegido={motivo === m} onPress={() => setMotivo(m)} />
        ))}
      </GrupoOpciones>
      <Campo etiqueta="Cuéntanos más (opcional)" multilinea maxLength={500} value={detalle} onChangeText={setDetalle} />
      {error ? <Aviso tono="alerta">No pudimos enviar el reporte. Intenta de nuevo.</Aviso> : null}
      <Boton bloque deshabilitado={!motivo} cargando={enviando} onPress={() => void enviar()}>
        {enviando ? "Enviando…" : "Enviar reporte"}
      </Boton>
    </Hoja>
  );
}
