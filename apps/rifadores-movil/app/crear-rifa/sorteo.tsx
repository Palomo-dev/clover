/**
 * R9 · Sorteo, ampliada con TR1 · Tipo de sorteo (`diseno/sorteo/p/TR1a…c.html`).
 *
 * Primero «¿Cómo se elige al ganador?»: con una lotería tradicional o con número aleatorio en vivo. Lo que se puede
 * elegir sale de `tiposPermitidos(borrador.boletos)` (lotería solo hasta el tope del premio mayor) y de
 * `reglas.sorteoAleatorio` (apagado con «Pronto» mientras no esté disponible). La elección se guarda en el borrador
 * (`tipoSorteo`, y con aleatorio `fechaSorteo` y `horaSorteo`, sin lotería). El costo del aleatorio no se muestra
 * mientras `sorteoAleatorio.costo` no venga.
 *
 * Con lotería: la lotería en hoja inferior y el calendario, que solo habilita las fechas de `fechasSorteoValidas`
 * (día de sorteo de la lotería y a más de `reglas.diasMinimosSorteo` días, más `reglas.diasRevisionEsperados` si
 * vienen: A-16). Cada fecha apagada dice por qué en su etiqueta accesible. Al azar: calendario con cualquier día a
 * más de esos días y la hora dentro de `horaDesde`–`horaHasta`. El cierre de ventas lo da la API (A-01).
 *
 * Variantes: elegida, sin-fecha, sin-loteria, hoja-loteria, cambio-loteria, error, toque-apagada, cargando;
 * TR1: tipo-loteria (TR1a), tipo-aleatorio (TR1b, 100.000 boletos), tipo-aleatorio-mil, aleatorio-no-disponible
 * (TR1c), aleatorio-no-disponible-grande.
 */
import { router, useIsFocused } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, View, type ScrollViewInstance } from "react-native";
import {
  LOTERIAS,
  aplicarPorcentaje,
  buscarTamano,
  capitalizar,
  diasEntre,
  fechasSorteoValidas,
  formatearCantidad,
  formatearFecha,
  formatearPesos,
  loteria as datosLoteria,
  primeraFechaPosible,
  sumarDias,
  tamanosDisponibles,
  type BorradorRifa,
  type FechaISO,
  type IdLoteria,
  type TipoSorteo,
} from "@clover/datos-rifadores";
import { Calendario } from "@clover/ui-movil";
import { configuracion, useRepositorio } from "@/datos/repositorio";
import { useBorrador } from "@/estado/borrador";
import { Boton, Campo, Cargando, Enlace, Esqueleto, Icono, Tarjeta, Texto } from "@/locales";
import { claro, color, espacio } from "@/tema";
import { diasAntesDelSorteo, textoCierreVentas, useCierreBorrador, type TextoCierre } from "@/flujos/f5/coljuegos";
import { Encabezado, ErrorCampo, HojaOpciones, MarcoPaso, useAvisoBreve, useIrAError } from "@/flujos/f5/componentes";
import { diaPlural, diaSingular, juegaLos } from "@/flujos/f5/datos";
import { AsiSaleElGanador, HojaDosFormas, OpcionTipo, TuSorteo } from "@/flujos/f5/TipoSorteo";
import {
  cifrasPremioMayor,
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

/** Hasta cuándo se ofrecen fechas (no está definido en el diseño: «Dudas abiertas» 2). */
const DIAS_CALENDARIO = 365;

/** Rifa de ejemplo con número aleatorio del diseño (diseno/sorteo/ENTREGA.md, decisión 4). */
const EJEMPLO_ALEATORIO = { fechaSorteo: "2027-02-05", horaSorteo: "20:00", nombre: "Yamaha Tracer 9 GT 2027", valor: 82_000_000, precio: 2_000 } as const;

const CAMBIO = "Cambiaste de lotería. Elige la fecha otra vez.";

export default function Sorteo() {
  const { variante, desde } = useParametrosF5();
  const repo = useRepositorio();
  const { borrador, reglas, hoy, cambiar, guardar, guardando } = useBorrador();
  const cierreVentas = useCierreBorrador(borrador, guardando);
  const aviso = useAvisoBreve();
  const scroll = useRef<ScrollViewInstance | null>(null);
  const { registrar, irA } = useIrAError(scroll);
  const [hoja, setHoja] = useState(false);
  const [formas, setFormas] = useState(false);
  /** Mes en que abre el calendario («AAAA-MM»); al cambiar, el calendario se vuelve a montar ahí. */
  const [mes, setMes] = useState<string | null>(null);
  const [cambio, setCambio] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const [errores, setErrores] = useState<{ loteria?: string; fecha?: string }>({});
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  // TR1
  const noDisponibleForzado = variante === "aleatorio-no-disponible" || variante === "aleatorio-no-disponible-grande";
  const [horaTexto, setHoraTexto] = useState("");
  const [erroresDia, setErroresDia] = useState<ErroresDiaHora>({});
  const [avisado, setAvisado] = useState(false);
  /** Lotería y fecha que había antes de pasar a número aleatorio, para devolverlas si se vuelve a la lotería. */
  const conLoteria = useRef<{ loteria?: IdLoteria; fechaSorteo?: FechaISO }>({});
  /** Última hora que escribió la persona (no se pisa el campo mientras escribe). */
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
        return setMes("2027-01");
      case "tipo-aleatorio":
        return aleatorio(grande());
      case "tipo-aleatorio-mil":
        return aleatorio();
      case "aleatorio-no-disponible-grande":
        return ejemplo({ ...grande(), tipoSorteo: undefined, loteria: undefined, fechaSorteo: undefined });
      case "sin-fecha":
        ejemplo({ fechaSorteo: undefined });
        return setMes("2026-12");
      case "sin-loteria":
        ejemplo({ loteria: undefined, fechaSorteo: undefined });
        return setMes(null);
      case "hoja-loteria":
        ejemplo();
        return setHoja(true);
      case "cambio-loteria":
        ejemplo({ loteria: "bogota", fechaSorteo: undefined });
        setMes("2026-12");
        return setCambio(CAMBIO);
      case "error":
        ejemplo({ fechaSorteo: undefined });
        setMes("2026-12");
        return setErrores({ fecha: "Elige la fecha del sorteo." });
      case "toque-apagada":
        ejemplo({ fechaSorteo: undefined });
        setMes("2026-12");
        return aviso.mostrar("El 04/12 está muy cerca. La primera fecha posible es el 11/12/2026.", "info");
      case "cargando":
        ejemplo({ fechaSorteo: undefined });
        setMes("2026-12");
        return setCargando(true);
      default:
        ejemplo();
        return setMes("2027-01");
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

  // La hora sigue al borrador, salvo lo que la persona acaba de escribir.
  const horaGuardada = tipoGuardado === "aleatorio" ? (borrador?.horaSorteo ?? "") : null;
  useEffect(() => {
    if (horaGuardada === null || horaGuardada === escrito.current) return;
    setHoraTexto(horaGuardada);
  }, [horaGuardada]);

  if (!borrador || !reglas || !opciones) {
    return (
      <MarcoPaso paso="sorteo" scrollRef={scroll}>
        <Cargando />
      </MarcoPaso>
    );
  }

  const primeraPosible = primeraFechaPosible(hoy, dias);
  const datos = lot ? datosLoteria(lot) : null;
  const tamano = buscarTamano(boletos, reglas.tamanos);
  const sorteoAleatorio = reglas.sorteoAleatorio;
  const ventana = { desde: sorteoAleatorio?.horaDesde, hasta: sorteoAleatorio?.horaHasta };
  const limitesDia = { hoy, dias, minimos, ...ventana };
  const conLoteriaTamanos = tamanosConLoteria(reglas, configuracion.ensayo);
  const soloAleatorio = tamanosSoloAleatorio(reglas, configuracion.ensayo);
  const topeAzar = Math.max(0, ...tamanosDisponibles(reglas.tamanos, configuracion.ensayo).map((t) => t.boletos));

  /** Por qué un día no se puede elegir; `null` si sí. */
  const motivoLoteria = (f: FechaISO): string | null => {
    if (!datos || conjunto.has(f)) return null;
    const [a, m, d] = f.split("-").map(Number) as [number, number, number];
    const dia = new Date(Date.UTC(a, m - 1, d)).getUTCDay();
    return dia !== datos.diaSemana ? `no juega la ${datos.nombre}, elige un ${diaSingular(datos.diaSemana)}` : `a menos de ${dias} días de hoy`;
  };
  const motivoAzar = (f: FechaISO): string | null => (diasEntre(hoy, f) <= dias ? `a menos de ${dias} días de hoy` : null);

  const elegirLoteria = (id: IdLoteria) => {
    setHoja(false);
    setErrores((e) => ({ ...e, loteria: undefined }));
    if (id === lot) return;
    setCambio(fecha ? CAMBIO : null);
    cambiar({ loteria: id, fechaSorteo: undefined });
    const primera = fechasSorteoValidas(id, hoy, dias, hasta)[0];
    setMes((primera ?? primeraPosible).slice(0, 7));
    setCargando(true);
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = setTimeout(() => setCargando(false), 300);
  };

  const elegirFecha = (f: FechaISO) => {
    cambiar({ fechaSorteo: f });
    setCambio(null);
    setErrores((e) => ({ ...e, fecha: undefined }));
    setErroresDia((e) => ({ ...e, fecha: undefined }));
  };

  // ---- TR1
  const elegirTipo = (t: TipoSorteo) => {
    setErrores({});
    setErroresDia({});
    if (t === tipo) return;
    if (t === "aleatorio") {
      conLoteria.current = { loteria: borrador.loteria, fechaSorteo: borrador.fechaSorteo };
      const h = leerHoraTexto(horaTexto) ?? undefined;
      escrito.current = h ?? "";
      // La fecha que ya había elegido sirve igual: al azar se puede cualquier día.
      cambiar({ tipoSorteo: "aleatorio", loteria: undefined, horaSorteo: h, cierreVentas: undefined });
    } else {
      const previo = conLoteria.current;
      cambiar({ tipoSorteo: "loteria", loteria: previo.loteria, fechaSorteo: previo.fechaSorteo, horaSorteo: undefined, cierreVentas: undefined });
    }
  };

  const cambiarHora = (texto: string) => {
    setHoraTexto(texto);
    setErroresDia((e) => ({ ...e, hora: undefined }));
    const h = leerHoraTexto(texto) ?? undefined;
    if (h === borrador.horaSorteo) return;
    escrito.current = h ?? "";
    cambiar({ horaSorteo: h });
  };

  const avisarme = async () => {
    try {
      await repo.avisarSorteoAleatorio();
      setAvisado(true);
      aviso.mostrar("Listo. Te avisamos cuando esté.", "check");
    } catch {
      aviso.mostrar("No pudimos guardar tu aviso. Intenta de nuevo.");
    }
  };

  const siguiente = () => {
    if (tipo === "aleatorio") {
      const e = validarDiaHora({ fecha: fecha ? formatearFecha(fecha) : "", hora: horaTexto }, limitesDia);
      setErroresDia(e);
      if (e.fecha || e.hora) return irA(e.fecha ? "fecha" : "hora");
    } else {
      const e: { loteria?: string; fecha?: string } = {};
      if (!lot) e.loteria = "Elige una lotería.";
      else if (!fecha || !conjunto.has(fecha)) {
        e.fecha = "Elige la fecha del sorteo.";
        // La que había guardada pudo quedar muy cerca mientras el borrador esperaba.
        if (fecha && validas[0]) aviso.mostrar(`El ${formatearFecha(fecha).slice(0, 5)} está muy cerca. La primera fecha posible es el ${formatearFecha(validas[0])}.`, "info");
      }
      setErrores(e);
      if (e.loteria || e.fecha) return irA(e.loteria ? "loteria" : "fecha");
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
  const cambiarCantidad = () => {
    if (!desde && router.canGoBack()) router.back();
    else router.replace("/crear-rifa/numeros");
  };
  const verFormas = <Enlace onPress={() => setFormas(true)}>Ver qué implica</Enlace>;
  const revisar = revision ? ` después de la revisión, que toma unos ${revision}` : " desde hoy";
  const calendario = (motivo: (f: FechaISO) => string | null, primera: FechaISO, error?: string) => (
    <View style={{ gap: espacio[2] }}>
      <Calendario
        key={`${tipo}-${lot ?? ""}-${mes ?? ""}`}
        valor={fecha ?? undefined}
        minimo={hoy}
        maximo={hasta}
        mesInicial={mes ?? primera}
        motivoNoDisponible={motivo}
        alElegir={elegirFecha}
        style={{ maxWidth: undefined, ...(error ? { boxShadow: `0 0 0 2px ${color.alerta}` } : null) }}
      />
      {error ? <ErrorCampo texto={error} /> : null}
    </View>
  );

  return (
    <MarcoPaso
      paso="sorteo"
      scrollRef={scroll}
      siguiente={tipo ? { texto: desde === "resumen" ? "Volver al resumen" : "Siguiente", onPress: siguiente } : { texto: "Cambiar la cantidad", onPress: cambiarCantidad }}
      encima={aviso.nodo}
    >
      <Encabezado titulo="El sorteo" bajada="Elige cómo y cuándo. El tipo no se puede cambiar después de aprobada." />

      <View style={{ gap: espacio[3] }}>
        <Texto nivel="h3">¿Cómo se elige al ganador?</Texto>
        <View style={{ gap: espacio[3] }} accessibilityRole="radiogroup" accessibilityLabel="¿Cómo se elige al ganador?">
          <OpcionTipo
            icono="boleto"
            titulo="Con una lotería"
            elegida={tipo === "loteria"}
            apagada={!opciones.loteria}
            onPress={() => elegirTipo("loteria")}
            puntos={["Gana el que coincide con las últimas cifras", "La lotería lo juega y lo transmite", "Clover registra el número desde dos fuentes"]}
            motivo={opciones.loteria ? undefined : `No disponible para ${formatearCantidad(boletos)} boletos: el premio mayor tiene ${cifrasPremioMayor(reglas)} cifras.`}
          >
            {opciones.loteria && tipo !== "loteria" ? verFormas : null}
          </OpcionTipo>
          {opciones.aleatorio || opciones.aleatorioPronto ? (
            <OpcionTipo
              icono="azar"
              titulo="Con número al azar en vivo"
              elegida={tipo === "aleatorio"}
              apagada={!opciones.aleatorio}
              pronto={opciones.aleatorioPronto}
              onPress={() => elegirTipo("aleatorio")}
              puntos={[
                "Clover pide un número que cualquiera puede comprobar",
                "Se transmite en vivo a la hora que elegiste",
                "Sirve para cualquier cantidad de boletos",
                ...(costo !== undefined ? [`Tiene un costo por sorteo: ${formatearPesos(costo)}`] : []),
              ]}
              motivo={opciones.aleatorioPronto ? "Lo activamos cuando el generador esté aprobado." : undefined}
            >
              {opciones.aleatorioPronto ? (
                <Boton
                  variante="secundario"
                  compacto
                  texto={avisado ? "Te avisamos cuando esté" : "Avisarme cuando esté"}
                  deshabilitado={avisado}
                  onPress={() => void avisarme()}
                  style={{ alignSelf: "flex-start" }}
                />
              ) : tipo !== "aleatorio" ? (
                verFormas
              ) : null}
            </OpcionTipo>
          ) : null}
        </View>
        <Texto nivel="pie" tono="secundario">
          {`Si el número cae en un boleto sin vender, no hay ganador en ese intento: ${tipo === "aleatorio" ? "eliges una nueva fecha y Clover la aprueba." : "se sortea de nuevo entre los boletos vendidos."}`}
        </Texto>
      </View>

      {!tipo ? (
        <Tarjeta style={{ gap: espacio[2] }}>
          <Icono nombre="alerta" tamano={24} color={claro.alertaTexto} />
          <Texto nivel="h3" style={{ marginTop: espacio[2] }}>
            Por ahora no puedes crear rifas de {listaCantidades(soloAleatorio.length ? soloAleatorio : [boletos])} boletos
          </Texto>
          {conLoteriaTamanos.length ? (
            <Texto nivel="pie" tono="secundario">
              Elige {formatearCantidad(Math.max(...conLoteriaTamanos))} o menos para usar una lotería.
            </Texto>
          ) : null}
        </Tarjeta>
      ) : null}

      {tipo === "loteria" ? (
        <>
          <View onLayout={registrar("loteria")} style={{ gap: espacio[3] }}>
            <Texto nivel="h3">Lotería</Texto>
            <Pressable
              onPress={() => setHoja(true)}
              accessibilityRole="button"
              accessibilityLabel={datos ? `Lotería: ${datos.nombre}. ${juegaLos(datos.diaSemana)}, ${datos.hora}` : "Lotería: elige una lotería"}
            >
              <Tarjeta style={{ flexDirection: "row", alignItems: "center", ...(errores.loteria ? { boxShadow: `0 0 0 2px ${color.alerta}` } : null) }}>
                <View style={{ flex: 1 }}>
                  <Texto nivel={datos ? "cuerpoFuerte" : "cuerpo"} tono={datos ? "primario" : "secundario"}>
                    {datos?.nombre ?? "Elige una lotería"}
                  </Texto>
                  {datos ? (
                    <Texto nivel="pie" tono="secundario">
                      {juegaLos(datos.diaSemana)} · {datos.hora}
                    </Texto>
                  ) : null}
                </View>
                <Icono nombre="abajo" tamano={24} />
              </Tarjeta>
            </Pressable>
            {errores.loteria ? <ErrorCampo texto={errores.loteria} /> : null}
            {cambio ? (
              <Tarjeta style={{ flexDirection: "row", alignItems: "center", paddingVertical: espacio[3] }}>
                <Icono nombre="fecha" tamano={20} color={claro.textoSecundario} />
                <Texto nivel="pieFuerte" style={{ flex: 1 }} accessibilityLiveRegion="polite">
                  {cambio}
                </Texto>
              </Tarjeta>
            ) : null}
            {!datos ? (
              <Tarjeta style={{ alignItems: "center", gap: 2, paddingVertical: espacio[5] }}>
                <Icono nombre="fecha" tamano={24} color={claro.textoSecundario} />
                <Texto nivel="h3" centrado style={{ marginTop: espacio[2] }}>
                  Primero elige una lotería
                </Texto>
                <Texto nivel="pie" tono="secundario" centrado>
                  Así te mostramos las fechas en que juega.
                </Texto>
              </Tarjeta>
            ) : null}
          </View>

          {datos ? (
            <View onLayout={registrar("fecha")} style={{ gap: espacio[3] }}>
              {cambio ? null : (
                <View>
                  <Texto nivel="h3">Fecha</Texto>
                  {fecha || cargando || errores.fecha ? null : (
                    <Texto nivel="pie" tono="secundario">
                      Más de {minimos} días{revisar}. La primera posible es el {validas[0] ? formatearFecha(validas[0]) : "—"}.
                    </Texto>
                  )}
                </View>
              )}
              {cargando ? <CalendarioCargando /> : calendario(motivoLoteria, validas[0] ?? primeraPosible, errores.fecha)}
            </View>
          ) : null}

          {datos && fecha && conjunto.has(fecha) && !cargando ? (
            <TuSorteo fecha={fecha} detalle={`${capitalizar(diaSingular(datos.diaSemana))} · ${datos.hora} · ${datos.nombre}`} cierre={fraseCierre(cierre)} />
          ) : null}
          {datos && tamano && !cargando ? <AsiSaleElGanador tamano={tamano} loteria={lot ?? null} /> : null}
        </>
      ) : null}

      {tipo === "aleatorio" ? (
        <>
          <View onLayout={registrar("fecha")} style={{ gap: espacio[3] }}>
            <View>
              <Texto nivel="h3">Fecha</Texto>
              {fecha ? null : (
                <Texto nivel="pie" tono="secundario">
                  Más de {minimos} días{revisar}. La primera posible es el {formatearFecha(primeraPosible)}.
                </Texto>
              )}
            </View>
            {calendario(motivoAzar, primeraPosible, erroresDia.fecha)}
          </View>
          <View onLayout={registrar("hora")} style={{ flexDirection: "row", gap: espacio[3], alignItems: "flex-start" }}>
            <Campo
              etiqueta="Hora"
              value={horaTexto}
              onChangeText={cambiarHora}
              placeholder="20:00"
              keyboardType="numbers-and-punctuation"
              maxLength={5}
              error={erroresDia.hora}
              ayuda={ventana.desde && ventana.hasta ? `Entre las ${ventana.desde} y las ${ventana.hasta}` : undefined}
              accesorio={<Icono nombre="reloj" tamano={20} />}
              style={{ flex: 1 }}
            />
            <Campo etiqueta="Transmite" value="Clover" deshabilitado ayuda="Y al menos dos redes" accesorio={<Icono nombre="candado" tamano={16} color={claro.textoTerciario} />} style={{ flex: 1 }} />
          </View>
          {fecha && borrador.horaSorteo && !motivoAzar(fecha) ? (
            <TuSorteo fecha={fecha} detalle={`${capitalizar(diaSingular(new Date(`${fecha}T00:00:00Z`).getUTCDay()))} · ${borrador.horaSorteo} · En vivo en Clover`} cierre={fraseCierre(cierreAleatorio)} />
          ) : null}
        </>
      ) : null}

      <HojaDosFormas
        visible={formas}
        onCerrar={() => setFormas(false)}
        topeLoteria={conLoteriaTamanos.length ? Math.max(...conLoteriaTamanos) : undefined}
        topeAzar={topeAzar || undefined}
        minimos={minimos}
        costo={costo}
      />

      <HojaOpciones
        visible={hoja}
        onCerrar={() => setHoja(false)}
        titulo="Elige la lotería"
        elegida={lot ?? null}
        opciones={LOTERIAS.map((l) => {
          const primera = fechasSorteoValidas(l.id, hoy, dias, hasta)[0];
          return { valor: l.id, texto: l.nombre, detalle: `${capitalizar(diaPlural(l.diaSemana))} · ${l.hora}${primera ? ` · desde el ${formatearFecha(primera)}` : ""}` };
        })}
        onElegir={(o) => elegirLoteria(o.valor)}
      />
    </MarcoPaso>
  );
}

/** «Las ventas cierran el 14/01/2027 a las 23:00, el día hábil anterior.», o la regla si la API aún no da la fecha. */
function fraseCierre(c: TextoCierre): string {
  if (!c.valor) return c.detalle;
  const [dia, hora] = c.valor.split(" · ");
  return `Las ventas cierran el ${dia} a las ${hora}${/día hábil anterior/.test(c.detalle) ? ", el día hábil anterior" : ""}.`;
}

function CalendarioCargando() {
  return (
    <Tarjeta style={{ gap: espacio[2] }}>
      <Esqueleto alto={20} ancho="60%" />
      {[0, 1, 2, 3].map((s) => (
        <View key={s} style={{ flexDirection: "row", gap: espacio[2] }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {[0, 1, 2, 3, 4, 5, 6].map((d) => (
            <View key={d} style={{ flex: 1 }}>
              <Esqueleto alto={38} />
            </View>
          ))}
        </View>
      ))}
    </Tarjeta>
  );
}
