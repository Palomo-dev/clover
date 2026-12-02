/**
 * R9 · Sorteo, ampliada con TR1 · Tipo de sorteo (`diseno/sorteo/p/TR1a…c.html`).
 *
 * Primero «¿Cómo se elige al ganador?»: con una lotería tradicional o con número aleatorio en vivo. Lo que se puede
 * elegir sale de `tiposPermitidos(borrador.boletos)` (lotería solo hasta el tope del premio mayor) y de
 * `reglas.sorteoAleatorio` (apagado con «Pronto» mientras no esté disponible). La elección se guarda en el borrador
 * (`tipoSorteo`, y con aleatorio `fechaSorteo` y `horaSorteo`, sin lotería). El costo del aleatorio no se muestra
 * mientras `sorteoAleatorio.costo` no venga.
 *
 * Con lotería, «Lotería y fecha»: lotería en hoja inferior y calendario de marca que solo habilita las fechas de
 * `fechasSorteoValidas` (día de sorteo de la lotería y a más de `reglas.diasMinimosSorteo` días, que se cuentan desde
 * la solicitud de autorización, más `reglas.diasRevisionEsperados` si vienen: A-16). Cada fecha apagada dice por qué
 * en su etiqueta accesible y al tocarla. Con aleatorio, «Día y hora del sorteo» (fecha a más de esos días y hora dentro
 * de `horaDesde`–`horaHasta`) y «Lo que implica». El cierre de ventas lo da la API (A-01); la app no lo calcula.
 *
 * Variantes: elegida, sin-fecha, sin-loteria, hoja-loteria, cambio-loteria, error, toque-apagada, cargando;
 * TR1: tipo-loteria (TR1a), tipo-aleatorio (TR1b, 100.000 boletos), tipo-aleatorio-mil, aleatorio-no-disponible
 * (TR1c), aleatorio-no-disponible-grande.
 */
import { router, useIsFocused } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import {
  LOTERIAS,
  aplicarPorcentaje,
  buscarTamano,
  capitalizar,
  fechasSorteoValidas,
  formatearBoleto,
  formatearCantidad,
  formatearFecha,
  formatearFechaConDia,
  formatearPesos,
  loteria as datosLoteria,
  primeraFechaPosible,
  sumarDias,
  textoAyudaSorteo,
  type BorradorRifa,
  type FechaISO,
  type IdLoteria,
  type OrigenParametro,
  type TamanoRifa,
  type TipoSorteo,
} from "@clover/datos-rifadores";
import { configuracion, useRepositorio } from "@/datos/repositorio";
import { useBorrador } from "@/estado/borrador";
import { Aviso, Boton, Cargando, Icono, Separador, Tarjeta, Texto } from "@/locales";
import { claro, color, esquina, espacio } from "@/tema";
import { Calendario, LeyendaCalendario, compararMes, mesDe, type Mes } from "@/flujos/f5/Calendario";
import { diasAntesDelSorteo, textoCierreVentas, useCierreBorrador } from "@/flujos/f5/coljuegos";
import { CampoSeleccion, ChipOrigenF5, Enlace, ErrorCampo, HojaOpciones, LineaIcono, MarcoPaso, useAvisoBreve } from "@/flujos/f5/componentes";
import { diaPlural, diaSingular, juegaLos } from "@/flujos/f5/datos";
import { DiaHoraAleatorio, LoQueImplica, OpcionTipo, Puntos } from "@/flujos/f5/TipoSorteo";
import {
  cifrasPremioMayor,
  leerFechaTexto,
  leerHoraTexto,
  listaCantidades,
  opcionesTipoSorteo,
  tamanosConLoteria,
  tamanosSoloAleatorio,
  tipoVigente,
  validarDiaHora,
  type ErroresDiaHora,
} from "@/flujos/f5/tipo-sorteo";
import { useParametrosF5, useSembrar } from "@/flujos/f5/variante";
import { SeccionTR } from "@/flujos/f6/transparencia";

/** Hasta cuándo se ofrecen fechas (no está definido en el diseño: «Dudas abiertas» 2). */
const DIAS_CALENDARIO = 365;

/** Rifa de ejemplo con número aleatorio del diseño (diseno/sorteo/ENTREGA.md, decisión 4). */
const EJEMPLO_ALEATORIO = { fechaSorteo: "2027-02-05", horaSorteo: "20:00", nombre: "Yamaha Tracer 9 GT 2027", valor: 82_000_000, precio: 2_000 } as const;

export default function Sorteo() {
  const { variante, desde } = useParametrosF5();
  const repo = useRepositorio();
  const { borrador, reglas, hoy, cambiar, guardar, guardando } = useBorrador();
  const cierreVentas = useCierreBorrador(borrador, guardando);
  const aviso = useAvisoBreve();
  const [hoja, setHoja] = useState(false);
  const [mes, setMes] = useState<Mes | null>(null);
  const [cambio, setCambio] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const [errores, setErrores] = useState<{ loteria?: string; fecha?: string; tipo?: string }>({});
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  // TR1
  const noDisponibleForzado = variante === "aleatorio-no-disponible" || variante === "aleatorio-no-disponible-grande";
  const [diaTexto, setDiaTexto] = useState("");
  const [horaTexto, setHoraTexto] = useState("");
  const [erroresDia, setErroresDia] = useState<ErroresDiaHora>({});
  const [avisado, setAvisado] = useState(false);
  /** Lotería y fecha que había antes de pasar a número aleatorio, para devolverlas si se vuelve a la lotería. */
  const conLoteria = useRef<{ loteria?: IdLoteria; fechaSorteo?: FechaISO }>({});
  /** Último día y hora que escribió la persona (no se pisan los campos mientras escribe). */
  const escrito = useRef<string | null>(null);

  useSembrar(variante, ({ ejemplo, reglas: r }) => {
    const aleatorio = (cambios: Partial<BorradorRifa> = {}) =>
      ejemplo({ tipoSorteo: "aleatorio", loteria: undefined, fechaSorteo: EJEMPLO_ALEATORIO.fechaSorteo, horaSorteo: EJEMPLO_ALEATORIO.horaSorteo, ...cambios });
    const grande = (): Partial<BorradorRifa> => ({
      boletos: 100_000,
      precio: EJEMPLO_ALEATORIO.precio,
      premio: { nombre: EJEMPLO_ALEATORIO.nombre, categoria: "Motos", descripcion: `${EJEMPLO_ALEATORIO.nombre}, 0 kilómetros.`, valor: EJEMPLO_ALEATORIO.valor, fotos: 4, tieneVideo: false },
      poliza: { modo: "aliada", valorAsegurado: EJEMPLO_ALEATORIO.valor, costo: aplicarPorcentaje(EJEMPLO_ALEATORIO.valor, r.porcentajes.poliza.valor), vigente: true },
    });
    switch (variante) {
      case "tipo-loteria":
      case "aleatorio-no-disponible":
        ejemplo({ tipoSorteo: "loteria" });
        return setMes({ anio: 2027, mes: 1 });
      case "tipo-aleatorio":
        return aleatorio(grande());
      case "tipo-aleatorio-mil":
        return aleatorio();
      case "aleatorio-no-disponible-grande":
        return ejemplo({ ...grande(), tipoSorteo: undefined, loteria: undefined, fechaSorteo: undefined });
      case "sin-fecha":
        ejemplo({ fechaSorteo: undefined });
        return setMes({ anio: 2026, mes: 12 });
      case "sin-loteria":
        ejemplo({ loteria: undefined, fechaSorteo: undefined });
        return setMes(null);
      case "hoja-loteria":
        ejemplo();
        return setHoja(true);
      case "cambio-loteria":
        ejemplo({ loteria: "bogota", fechaSorteo: undefined });
        setMes({ anio: 2026, mes: 12 });
        return setCambio("Cambiaste a la Lotería de Bogotá. Juega los jueves: elige una fecha de nuevo.");
      case "error":
        ejemplo({ fechaSorteo: undefined });
        setMes({ anio: 2026, mes: 12 });
        return setErrores({ fecha: "Elige la fecha del sorteo." });
      case "toque-apagada":
        ejemplo({ fechaSorteo: undefined });
        setMes({ anio: 2026, mes: 12 });
        return aviso.mostrar("El 14/12/2026 no juega la Lotería de Medellín. Elige un viernes.");
      case "cargando":
        ejemplo({ fechaSorteo: undefined });
        setMes({ anio: 2026, mes: 12 });
        return setCargando(true);
      default:
        ejemplo();
        return setMes({ anio: 2027, mes: 1 });
    }
  });

  useEffect(
    () => () => {
      if (temporizador.current) clearTimeout(temporizador.current);
    },
    [],
  );

  // A-16: los días mínimos se cuentan desde la solicitud de autorización (radicación); el calendario suma la
  // revisión esperada si la API la publica. Sin reglas no hay calendario (se muestra «Cargando»).
  const minimos = reglas?.diasMinimosSorteo ?? 0;
  const revision = reglas?.diasRevisionEsperados ?? 0;
  const dias = reglas ? diasAntesDelSorteo(reglas) : 0;
  const hasta = sumarDias(hoy, DIAS_CALENDARIO);
  const lot = borrador?.loteria;
  const fecha = borrador?.fechaSorteo ?? null;
  const validas = useMemo(() => (lot ? fechasSorteoValidas(lot, hoy, dias, hasta) : []), [lot, hoy, dias, hasta]);
  const conjunto = useMemo(() => new Set(validas), [validas]);

  // TR1: qué tipos se pueden elegir con este tamaño y si el número aleatorio está disponible.
  const boletos = borrador?.boletos ?? 1000;
  const opciones = reglas ? opcionesTipoSorteo(boletos, reglas, noDisponibleForzado) : null;
  const tipo: TipoSorteo | null = opciones ? tipoVigente(borrador?.tipoSorteo, opciones) : null;
  const tipoGuardado = borrador?.tipoSorteo;

  // Si el tamaño ya no admite el tipo guardado (p. ej. pasó a 100.000 boletos), se ajusta el borrador.
  // Solo con R9 en primer plano: una R9 que quedó debajo en la pila no debe cambiar el borrador de otro paso.
  const enfocada = useIsFocused();
  useEffect(() => {
    if (!enfocada || !borrador || !tipo || tipoGuardado === tipo) return;
    if (tipoGuardado === undefined && tipo === "loteria") return; // sin definir = lotería
    if (tipo === "aleatorio") {
      conLoteria.current = { loteria: borrador.loteria, fechaSorteo: borrador.fechaSorteo };
      cambiar({ tipoSorteo: "aleatorio", loteria: undefined, cierreVentas: undefined });
    } else cambiar({ tipoSorteo: "loteria", horaSorteo: undefined });
  }, [enfocada, borrador, tipo, tipoGuardado, cambiar]);

  // Los campos de día y hora siguen al borrador, salvo lo que la persona acaba de escribir.
  const claveDia = tipoGuardado === "aleatorio" ? `${borrador?.fechaSorteo ?? ""}|${borrador?.horaSorteo ?? ""}` : null;
  useEffect(() => {
    if (claveDia === null || claveDia === escrito.current) return;
    const [f, h] = claveDia.split("|");
    setDiaTexto(f ? formatearFecha(f) : "");
    setHoraTexto(h ?? "");
  }, [claveDia]);

  if (!borrador || !reglas || !opciones) {
    return (
      <MarcoPaso paso={3}>
        <Cargando />
      </MarcoPaso>
    );
  }

  const minimo = mesDe(primeraFechaPosible(hoy, dias));
  const maximo = mesDe(hasta);
  const mesVisible = mes ?? (fecha ? mesDe(fecha) : validas[0] ? mesDe(validas[0]) : minimo);
  const datos = lot ? datosLoteria(lot) : null;
  const tamano = buscarTamano(boletos, reglas.tamanos);
  const sorteoAleatorio = reglas.sorteoAleatorio;
  const ventana = { desde: sorteoAleatorio?.horaDesde, hasta: sorteoAleatorio?.horaHasta };
  const limitesDia = { hoy, dias, minimos, ...ventana };
  const ambos = opciones.loteria && opciones.aleatorio;
  const conLoteriaTamanos = tamanosConLoteria(reglas, configuracion.ensayo);
  const soloAleatorio = tamanosSoloAleatorio(reglas, configuracion.ensayo);

  const estadoDia = (f: FechaISO) => {
    if (!datos) return { disponible: false, motivo: "elige primero una lotería" };
    if (conjunto.has(f)) return { disponible: true };
    const [a, m, d] = f.split("-").map(Number) as [number, number, number];
    const dia = new Date(Date.UTC(a, m - 1, d)).getUTCDay();
    if (dia !== datos.diaSemana) return { disponible: false, motivo: `no juega la ${datos.nombre}` };
    return { disponible: false, motivo: `a menos de ${dias} días de hoy` };
  };

  const tocarApagada = (f: FechaISO) => {
    if (!datos) return aviso.mostrar("Elige primero una lotería para ver las fechas disponibles.");
    const e = estadoDia(f);
    if (e.motivo?.startsWith("no juega")) {
      return aviso.mostrar(`El ${formatearFecha(f)} no juega la ${datos.nombre}. Elige un ${diaSingular(datos.diaSemana)}.`);
    }
    aviso.mostrar(
      `El ${formatearFecha(f)} está muy cerca: los ${minimos} días se cuentan desde la solicitud de autorización${revision ? `, después de unos ${revision} días de revisión` : ""}. La primera fecha posible es el ${validas[0] ? formatearFecha(validas[0]) : "—"}.`,
    );
  };

  const elegirLoteria = (id: IdLoteria) => {
    setHoja(false);
    setErrores((e) => ({ ...e, loteria: undefined }));
    if (id === lot) return;
    const nueva = datosLoteria(id);
    if (fecha) setCambio(`Cambiaste a la ${nueva.nombre}. ${juegaLos(nueva.diaSemana)}: elige una fecha de nuevo.`);
    else setCambio(null);
    cambiar({ loteria: id, fechaSorteo: undefined });
    const primera = fechasSorteoValidas(id, hoy, dias, hasta)[0];
    setMes(primera ? mesDe(primera) : minimo);
    setCargando(true);
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = setTimeout(() => setCargando(false), 300);
  };

  const elegirFecha = (f: FechaISO) => {
    cambiar({ fechaSorteo: f });
    setCambio(null);
    setErrores((e) => ({ ...e, fecha: undefined }));
  };

  // ---- TR1
  const elegirTipo = (t: TipoSorteo) => {
    setErrores({});
    setErroresDia({});
    if (t === tipo) return;
    if (t === "aleatorio") {
      conLoteria.current = { loteria: borrador.loteria, fechaSorteo: borrador.fechaSorteo };
      const f = leerFechaTexto(diaTexto) ?? undefined;
      const h = leerHoraTexto(horaTexto) ?? undefined;
      escrito.current = `${f ?? ""}|${h ?? ""}`;
      cambiar({ tipoSorteo: "aleatorio", loteria: undefined, fechaSorteo: f, horaSorteo: h, cierreVentas: undefined });
    } else {
      const previo = conLoteria.current;
      cambiar({ tipoSorteo: "loteria", loteria: previo.loteria, fechaSorteo: previo.fechaSorteo, horaSorteo: undefined, cierreVentas: undefined });
    }
  };

  const cambiarDia = (texto: string, campo: "fecha" | "hora") => {
    const d = campo === "fecha" ? texto : diaTexto;
    const h = campo === "hora" ? texto : horaTexto;
    if (campo === "fecha") setDiaTexto(texto);
    else setHoraTexto(texto);
    setErroresDia((e) => ({ ...e, [campo]: undefined }));
    const f = leerFechaTexto(d) ?? undefined;
    const hh = leerHoraTexto(h) ?? undefined;
    if (f === borrador.fechaSorteo && hh === borrador.horaSorteo) return;
    escrito.current = `${f ?? ""}|${hh ?? ""}`;
    cambiar({ fechaSorteo: f, horaSorteo: hh });
  };

  const avisarme = async () => {
    try {
      await repo.avisarSorteoAleatorio();
      setAvisado(true);
      aviso.mostrar("Listo. Te avisamos cuando el sorteo con número aleatorio esté disponible.");
    } catch {
      aviso.mostrar("No pudimos guardar tu aviso. Intenta de nuevo.");
    }
  };

  const siguiente = () => {
    if (!tipo) {
      setErrores({ tipo: "Con esta cantidad de boletos todavía no hay una forma de sorteo disponible. Cambia la cantidad de boletos." });
      return;
    }
    if (tipo === "aleatorio") {
      const e = validarDiaHora({ fecha: diaTexto, hora: horaTexto }, limitesDia);
      setErroresDia(e);
      if (e.fecha || e.hora) return;
    } else {
      const e: { loteria?: string; fecha?: string } = {};
      if (!lot) e.loteria = "Elige una lotería.";
      else if (!fecha || !conjunto.has(fecha)) e.fecha = "Elige la fecha del sorteo.";
      setErrores(e);
      if (e.loteria || e.fecha) return;
    }
    cambiar({ paso: Math.max(borrador.paso, 4) });
    void guardar();
    if (desde) router.back();
    else router.push("/crear-rifa/evidencias");
  };

  const cierre = textoCierreVentas(reglas, { cierre: cierreVentas, fechaSorteo: fecha, horaSorteo: datos?.hora });
  // Con número aleatorio no hay lotería: el cierre se lee del borrador tal como lo devolvió el guardado (A-01).
  const cierreAleatorio = textoCierreVentas(reglas, { cierre: borrador.cierreVentas ?? null, fechaSorteo: fecha, horaSorteo: borrador.horaSorteo });
  const costo = sorteoAleatorio?.costo;
  const bajada = ambos
    ? "Elige una forma. No la puedes cambiar después de que la autoridad apruebe la rifa."
    : !opciones.loteria && opciones.aleatorio
      ? "solo-aleatorio"
      : null;

  return (
    <MarcoPaso
      paso={3}
      siguiente={{ texto: desde === "resumen" ? "Volver al resumen" : "Siguiente", onPress: siguiente }}
      encima={aviso.nodo}
    >
      <View style={{ gap: espacio[2] }}>
        <Texto nivel="h2">¿Cómo se elige al ganador?</Texto>
        {bajada === "solo-aleatorio" ? (
          <Texto tono="secundario">
            Tu rifa tiene <Texto mono tono="secundario">{formatearCantidad(boletos)}</Texto> boletos: solo se puede con número aleatorio.
          </Texto>
        ) : bajada ? (
          <Texto tono="secundario">{bajada}</Texto>
        ) : null}
      </View>

      <View style={{ gap: espacio[5] }} accessibilityRole="radiogroup" accessibilityLabel="¿Cómo se elige al ganador?">
        {/* Lotería tradicional */}
        {opciones.loteria ? (
          ambos ? (
            <OpcionTipo
              icono="sorteo"
              titulo="Con una lotería tradicional"
              elegida={tipo === "loteria"}
              onPress={() => elegirTipo("loteria")}
              leer="Gana el boleto que coincide con las últimas cifras del premio mayor de la lotería que elijas."
            >
              <Texto>Gana el boleto que coincide con las últimas cifras del premio mayor de la lotería que elijas.</Texto>
              <Puntos
                puntos={[
                  ...(conLoteriaTamanos.length ? [{ icono: "check" as const, texto: `Rifas de ${listaCantidades(conLoteriaTamanos)} boletos.` }] : []),
                  { icono: "check", texto: "El sorteo lo hace y lo transmite la lotería. No necesitas transmitir." },
                  { icono: "fecha", texto: `La fecha es la de un sorteo de esa lotería, a más de ${minimos} días.` },
                  { icono: "editar", texto: "Apenas sale el resultado, registras el número ganador y el enlace oficial." },
                ]}
              />
            </OpcionTipo>
          ) : (
            <OpcionTipo
              icono="sorteo"
              titulo="Con una lotería tradicional"
              elegida={tipo === "loteria"}
              onPress={() => elegirTipo("loteria")}
              leer={conLoteriaTamanos.length ? `Rifas de ${listaCantidades(conLoteriaTamanos)} boletos.` : ""}
            >
              {conLoteriaTamanos.length ? (
                <Texto nivel="pie" tono="secundario">
                  Rifas de {listaCantidades(conLoteriaTamanos)} boletos.
                </Texto>
              ) : null}
            </OpcionTipo>
          )
        ) : (
          <OpcionTipo
            icono="sorteo"
            titulo="Con una lotería tradicional"
            elegida={false}
            apagada
            onPress={() => undefined}
            leer={`No disponible para ${formatearCantidad(boletos)} boletos: el premio mayor tiene ${cifrasPremioMayor(reglas)} cifras.`}
          >
            <Texto nivel="pie" tono="secundario">
              No disponible para <Texto nivel="pie" mono tono="secundario">{formatearCantidad(boletos)}</Texto> boletos: el premio mayor tiene{" "}
              <Texto nivel="pie" mono tono="secundario">{cifrasPremioMayor(reglas)}</Texto> cifras.
            </Texto>
          </OpcionTipo>
        )}

        {/* Número aleatorio en vivo */}
        {opciones.aleatorio ? (
          <OpcionTipo
            icono="azar"
            titulo="Con número aleatorio en vivo"
            elegida={tipo === "aleatorio"}
            onPress={() => elegirTipo("aleatorio")}
            leer="Clover pide un número al azar que cualquiera puede comprobar, a la hora autorizada, y lo transmite en vivo."
          >
            <Texto>Clover pide un número al azar que cualquiera puede comprobar, a la hora autorizada, y lo transmite en vivo.</Texto>
            {ambos ? (
              <Puntos
                puntos={[
                  {
                    icono: "check",
                    texto: soloAleatorio.length ? `Cualquier tamaño del catálogo, también ${listaCantidades(soloAleatorio)} boletos.` : "Cualquier tamaño del catálogo.",
                  },
                  { icono: { sorteo: "en-vivo" }, texto: "La transmisión en vivo es obligatoria, en la fecha y hora de la autorización." },
                  { icono: "fecha", texto: `Tú eliges el día y la hora, a más de ${minimos} días.` },
                  ...(costo !== undefined ? [{ icono: "finanzas" as const, texto: `Tiene un costo por sorteo: ${formatearPesos(costo)}.` }] : []),
                ]}
              />
            ) : null}
          </OpcionTipo>
        ) : opciones.aleatorioPronto ? (
          <OpcionTipo
            icono="azar"
            titulo="Con número aleatorio en vivo"
            elegida={false}
            apagada
            pronto
            onPress={() => undefined}
            leer="Pronto. Todavía no está disponible. Lo activamos cuando el operador y la autoridad aprueben el generador."
          >
            <Texto nivel="pie">Todavía no está disponible. Lo activamos cuando el operador y la autoridad aprueben el generador.</Texto>
          </OpcionTipo>
        ) : null}
      </View>

      {opciones.aleatorioPronto ? (
        <View style={{ gap: espacio[2], marginTop: -espacio[2] }}>
          {avisado ? (
            <LineaIcono icono="check" texto="Te avisamos cuando esté disponible." tono="primario" />
          ) : (
            <Boton
              texto="Avisarme cuando esté"
              variante="texto"
              icono="notificaciones"
              onPress={() => void avisarme()}
              style={{ alignSelf: "flex-start", marginLeft: -espacio[2] }}
            />
          )}
          {soloAleatorio.length ? (
            <Texto nivel="pie" tono="secundario">
              Mientras tanto, las rifas de {listaCantidades(soloAleatorio)} boletos no se pueden crear.
            </Texto>
          ) : null}
        </View>
      ) : null}

      {errores.tipo ? (
        <View style={{ gap: espacio[2] }}>
          <ErrorCampo texto={errores.tipo} />
          <Enlace texto="Cambiar la cantidad de boletos" onPress={() => (router.canGoBack() ? router.back() : router.replace("/crear-rifa/numeros"))} />
        </View>
      ) : null}

      {ambos && tipo === "loteria" ? (
        <Aviso titulo="En los dos, si el número cae en un boleto sin vender" texto="No hay ganador en ese intento y debes pedir a la autoridad una nueva fecha. Clover te guía." />
      ) : null}

      {tipo === "aleatorio" ? (
        <>
          <DiaHoraAleatorio
            fecha={diaTexto}
            hora={horaTexto}
            onFecha={(t) => cambiarDia(t, "fecha")}
            onHora={(t) => cambiarDia(t, "hora")}
            errores={erroresDia}
            ventana={ventana}
            minimos={minimos}
            cierre={
              cierreAleatorio.valor ? (
                <>
                  Las ventas cierran el <Texto nivel="pie" mono tono="secundario">{cierreAleatorio.valor}</Texto>.
                </>
              ) : (
                cierreAleatorio.detalle
              )
            }
          />
          <LoQueImplica {...(costo !== undefined ? { costo } : {})} />
        </>
      ) : null}

      {tipo === "loteria" ? (
        <SeccionTR titulo="Lotería y fecha">
          <View style={{ gap: espacio[5] }}>
            <CampoSeleccion
              etiqueta="Lotería"
              valor={datos?.nombre ?? null}
              detalle={datos ? `${juegaLos(datos.diaSemana)} · ${datos.hora}` : undefined}
              vacio="Elige una lotería"
              error={errores.loteria}
              onPress={() => setHoja(true)}
            />

            <View style={{ gap: espacio[3] }}>
              {!datos ? <AvisoGris texto="Elige primero una lotería para ver las fechas disponibles." /> : null}
              {cambio ? <AvisoGris texto={cambio} /> : null}
              <Calendario
                mes={mesVisible}
                onCambiarMes={(m) => compararMes(m, minimo) >= 0 && compararMes(m, maximo) <= 0 && setMes(m)}
                estadoDia={estadoDia}
                elegida={fecha}
                onElegir={elegirFecha}
                onTocarApagada={tocarApagada}
                minimo={minimo}
                maximo={maximo}
                cargando={cargando}
              />
              {errores.fecha ? <ErrorCampo texto={errores.fecha} /> : null}
              <LeyendaCalendario />
              {datos ? (
                <Texto tono="secundario">
                  Solo puedes elegir {diaPlural(datos.diaSemana)}, cuando juega la {datos.nombre}. Los <Texto mono tono="secundario">{minimos}</Texto> días
                  se cuentan desde la solicitud de autorización (radicación)
                  {revision ? (
                    <>
                      , que hacemos después de unos <Texto mono tono="secundario">{revision}</Texto> días de revisión
                    </>
                  ) : null}
                  . Si envías tu rifa hoy (<Texto mono tono="secundario">{formatearFecha(hoy)}</Texto>), la primera fecha posible es el{" "}
                  <Texto mono tono="secundario">{validas[0] ? formatearFecha(validas[0]) : "—"}</Texto>. Por eso las demás fechas están apagadas.
                </Texto>
              ) : null}
            </View>

            {datos ? (
              <Tarjeta style={{ borderColor: color.tinta }}>
                <View style={{ flexDirection: "row", gap: espacio[3], alignItems: "center" }}>
                  <View style={estilos.cajaIcono}>
                    <Icono nombre="sorteo" tamano={24} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Texto nivel="cuerpoFuerte">{datos.nombre}</Texto>
                    {fecha ? (
                      <Texto nivel="h3" mono>
                        {capitalizar(formatearFechaConDia(fecha))} · {datos.hora}
                      </Texto>
                    ) : (
                      <Texto tono="secundario">Elige una fecha en el calendario.</Texto>
                    )}
                  </View>
                </View>
                <Separador />
                {fecha ? <FilaSorteo etiqueta="Hora del sorteo" valor={datos.hora} detalle="La fija la lotería." icono="candado" /> : null}
                <FilaSorteo etiqueta="Cierre de ventas" {...(cierre.valor ? { valor: cierre.valor } : {})} detalle={cierre.detalle} origen={cierre.origen} />
                {fecha ? <FilaSorteo etiqueta="Ventas" detalle="Desde que publiques la rifa autorizada hasta el cierre." /> : null}
              </Tarjeta>
            ) : null}

            {tamano ? <TarjetaGanador tamano={tamano} loteria={lot ?? null} fecha={fecha} /> : null}
          </View>
        </SeccionTR>
      ) : null}

      <HojaOpciones
        visible={hoja}
        onCerrar={() => setHoja(false)}
        titulo="Elige la lotería"
        elegida={lot ?? null}
        opciones={LOTERIAS.map((l) => {
          const primera = fechasSorteoValidas(l.id, hoy, dias, hasta)[0];
          return { valor: l.id, texto: l.nombre, detalle: `${juegaLos(l.diaSemana)} · Primera fecha posible: ${primera ? formatearFecha(primera) : "—"}` };
        })}
        onElegir={(o) => elegirLoteria(o.valor)}
        pie={
          <Texto nivel="pie" tono="secundario">
            {new Set(LOTERIAS.map((l) => l.hora)).size === 1 ? (
              <>
                Todas sortean a las <Texto nivel="pie" mono tono="secundario">{LOTERIAS[0]?.hora}</Texto>.{" "}
              </>
            ) : null}
            El sorteo debe quedar a más de <Texto nivel="pie" mono tono="secundario">{minimos}</Texto> días de la solicitud de autorización
            {revision ? (
              <>
                , más <Texto nivel="pie" mono tono="secundario">{revision}</Texto> días de revisión
              </>
            ) : null}
            .
          </Texto>
        }
      />
    </MarcoPaso>
  );
}

function AvisoGris({ texto }: { texto: string }) {
  return (
    <View style={estilos.avisoGris} accessibilityLiveRegion="polite">
      <Icono nombre="info" tamano={20} />
      <Texto nivel="pie" style={{ flex: 1 }}>
        {texto}
      </Texto>
    </View>
  );
}

function FilaSorteo({ etiqueta, valor, detalle, icono, origen }: { etiqueta: string; valor?: string; detalle: string; icono?: "candado"; origen?: OrigenParametro | null }) {
  const nombreOrigen = origen === "ley" ? " Regla legal." : origen === "supuesto" ? " Supuesto." : "";
  return (
    <View style={{ gap: 4 }} accessible accessibilityLabel={`${etiqueta}${valor ? `: ${valor}` : ""}. ${detalle}${nombreOrigen}`}>
      <View style={{ flexDirection: "row", gap: espacio[3], alignItems: "flex-start" }}>
        <Texto style={{ flex: 1 }}>{etiqueta}</Texto>
        {valor ? <Texto mono>{valor}</Texto> : null}
      </View>
      <View style={{ flexDirection: "row", gap: espacio[2], alignItems: "center", flexWrap: "wrap" }}>
        {icono ? <Icono nombre={icono} tamano={16} color={claro.texto2} /> : null}
        {origen ? <ChipOrigenF5 origen={origen} /> : null}
        <Texto nivel="pie" tono="secundario" style={{ flexShrink: 1 }}>
          {detalle}
        </Texto>
      </View>
    </View>
  );
}

/** «Cómo se elige al ganador», con el ejemplo 5427 → N.º 0427 subrayando las cifras que cuentan. */
function TarjetaGanador({ tamano, loteria, fecha }: { tamano: TamanoRifa; loteria: IdLoteria | null; fecha: FechaISO | null }) {
  const MARCA = "@@";
  let texto = textoAyudaSorteo(tamano, loteria ?? "medellin", MARCA);
  if (!loteria) texto = texto.replace(/de la Lotería de [^@]+ del @@/, "de la lotería que elijas");
  else if (!fecha) texto = texto.replace(` del ${MARCA}`, " en la fecha que elijas");
  const partes = texto.split(MARCA);
  const r = tamano.regla;
  const ejemplo = "5427";
  const k = r.tipo === "ultimas-cifras" ? Math.min(r.cifras, ejemplo.length) : 0;
  const boleto = k ? formatearBoleto(Number(ejemplo.slice(-k)), tamano.cifras) : "";
  const subrayado = { textDecorationLine: "underline" as const };
  return (
    <Tarjeta variante="gris">
      <View style={{ flexDirection: "row", gap: espacio[3] }}>
        <Icono nombre="balota" tamano={24} />
        <View style={{ flex: 1, gap: espacio[3] }}>
          <Texto nivel="cuerpoFuerte">Cómo se elige al ganador</Texto>
          <Texto>
            {partes[0]}
            {partes.length > 1 && fecha ? <Texto mono>{formatearFecha(fecha)}</Texto> : null}
            {partes[1] ?? ""}
          </Texto>
          {k ? (
            <Texto accessibilityLabel={`Si el premio mayor es ${ejemplo}, gana el boleto ${boleto}.`}>
              Si el premio mayor es{" "}
              <Texto mono>
                {ejemplo.slice(0, ejemplo.length - k)}
                <Texto mono style={subrayado}>
                  {ejemplo.slice(-k)}
                </Texto>
              </Texto>
              , gana el boleto{" "}
              <Texto mono>
                {boleto.slice(0, boleto.length - k)}
                <Texto mono style={subrayado}>
                  {boleto.slice(-k)}
                </Texto>
              </Texto>
              .
            </Texto>
          ) : null}
          <Texto>
            Tus boletos van del <Texto mono>{formatearBoleto(0, tamano.cifras)}</Texto> al <Texto mono>{formatearBoleto(tamano.boletos - 1, tamano.cifras)}</Texto>.
          </Texto>
          {/* A-20 y TR1: si el boleto no se vendió, ya no «se sortea de nuevo» solo; lo dice el aviso de arriba. */}
        </View>
      </View>
    </Tarjeta>
  );
}

const estilos = StyleSheet.create({
  avisoGris: { ...esquina.s, flexDirection: "row", gap: espacio[2], padding: espacio[3], backgroundColor: claro.superficie },
  cajaIcono: { ...esquina.s, width: 40, height: 40, backgroundColor: claro.superficie, alignItems: "center", justifyContent: "center" },
});
