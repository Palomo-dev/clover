/**
 * R9 · Sorteo. Lotería en hoja inferior y calendario de marca que solo habilita las fechas de
 * `fechasSorteoValidas` (día de sorteo de la lotería y a más de `reglas.diasMinimosSorteo`
 * días de hoy). Cada fecha apagada dice por qué en su etiqueta accesible y al tocarla.
 *
 * Variantes: elegida, sin-fecha, sin-loteria, hoja-loteria, cambio-loteria, error, toque-apagada, cargando.
 */
import { router } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import {
  LOTERIAS,
  buscarTamano,
  capitalizar,
  cifrasEnPalabras,
  fechasSorteoValidas,
  formatearBoleto,
  formatearFecha,
  formatearFechaConDia,
  horaCierreVentas,
  loteria as datosLoteria,
  primeraFechaPosible,
  sumarDias,
  textoAyudaSorteo,
  type FechaISO,
  type IdLoteria,
  type TamanoRifa,
} from "@clover/datos-rifadores";
import { useBorrador } from "@/estado/borrador";
import { Cargando, Icono, Separador, Tarjeta, Texto } from "@/locales";
import { claro, color, esquina, espacio } from "@/tema";
import { Calendario, LeyendaCalendario, compararMes, mesDe, type Mes } from "@/flujos/f5/Calendario";
import { CampoSeleccion, ChipOrigenF5, Encabezado, ErrorCampo, HojaOpciones, MarcoPaso, useAvisoBreve } from "@/flujos/f5/componentes";
import { diaPlural, diaSingular, juegaLos, siguienteSorteo } from "@/flujos/f5/datos";
import { useParametrosF5, useSembrar } from "@/flujos/f5/variante";

/** Hasta cuándo se ofrecen fechas (no está definido en el diseño: «Dudas abiertas» 2). */
const DIAS_CALENDARIO = 365;

export default function Sorteo() {
  const { variante, desde } = useParametrosF5();
  const { borrador, reglas, hoy, cambiar, guardar } = useBorrador();
  const aviso = useAvisoBreve();
  const [hoja, setHoja] = useState(false);
  const [mes, setMes] = useState<Mes | null>(null);
  const [cambio, setCambio] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const [errores, setErrores] = useState<{ loteria?: string; fecha?: string }>({});
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);

  useSembrar(variante, ({ ejemplo }) => {
    switch (variante) {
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

  const dias = reglas?.diasMinimosSorteo ?? 30;
  const hasta = sumarDias(hoy, DIAS_CALENDARIO);
  const lot = borrador?.loteria;
  const fecha = borrador?.fechaSorteo ?? null;
  const validas = useMemo(() => (lot ? fechasSorteoValidas(lot, hoy, dias, hasta) : []), [lot, hoy, dias, hasta]);
  const conjunto = useMemo(() => new Set(validas), [validas]);

  if (!borrador || !reglas) {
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
  const tamano = buscarTamano(borrador.boletos ?? 1000, reglas.tamanos);

  const estadoDia = (f: FechaISO) => {
    if (!datos) return { disponible: false, motivo: "elige primero una lotería" };
    if (conjunto.has(f)) return { disponible: true };
    const [a, m, d] = f.split("-").map(Number) as [number, number, number];
    const dia = new Date(Date.UTC(a, m - 1, d)).getUTCDay();
    if (dia !== datos.diaSemana) return { disponible: false, motivo: `no juega la ${datos.nombre}` };
    return { disponible: false, motivo: `a menos de ${dias} días` };
  };

  const tocarApagada = (f: FechaISO) => {
    if (!datos) return aviso.mostrar("Elige primero una lotería para ver las fechas disponibles.");
    const e = estadoDia(f);
    if (e.motivo?.startsWith("no juega")) {
      return aviso.mostrar(`El ${formatearFecha(f)} no juega la ${datos.nombre}. Elige un ${diaSingular(datos.diaSemana)}.`);
    }
    aviso.mostrar(`El ${formatearFecha(f)} está a menos de ${dias} días. La primera fecha posible es el ${validas[0] ? formatearFecha(validas[0]) : "—"}.`);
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

  const siguiente = () => {
    const e: { loteria?: string; fecha?: string } = {};
    if (!lot) e.loteria = "Elige una lotería.";
    else if (!fecha || !conjunto.has(fecha)) e.fecha = "Elige la fecha del sorteo.";
    setErrores(e);
    if (e.loteria || e.fecha) return;
    cambiar({ paso: Math.max(borrador.paso, 4) });
    void guardar();
    if (desde) router.back();
    else router.push("/crear-rifa/evidencias");
  };

  const fechaTxt = fecha ? formatearFecha(fecha) : null;
  const cierre = datos ? horaCierreVentas(datos.hora, reglas.horasCierreAntesDelSorteo) : "";

  return (
    <MarcoPaso
      paso={3}
      siguiente={{ texto: desde === "resumen" ? "Volver al resumen" : "Siguiente", onPress: siguiente }}
      encima={aviso.nodo}
    >
      <Encabezado titulo="¿Cuándo es el sorteo?" bajada="Tu sorteo usa el resultado de una lotería tradicional. Elige cuál y en qué fecha." />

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
            Solo puedes elegir {diaPlural(datos.diaSemana)}, cuando juega la {datos.nombre}, a más de <Texto mono tono="secundario">{dias}</Texto> días de hoy (
            <Texto mono tono="secundario">{formatearFecha(hoy)}</Texto>). Por eso las demás fechas están apagadas.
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
          {fecha ? (
            <>
              <Separador />
              <FilaSorteo etiqueta="Hora del sorteo" valor={datos.hora} detalle="La fija la lotería." icono="candado" />
              <FilaSorteo
                etiqueta="Cierre de ventas"
                valor={`${fechaTxt} · ${cierre}`}
                detalle={`${capitalizar(cifrasEnPalabras(reglas.horasCierreAntesDelSorteo))} horas antes del sorteo.`}
                supuesto
              />
              <FilaSorteo etiqueta="Ventas" detalle="Desde que publiques la rifa autorizada hasta el cierre." />
            </>
          ) : null}
        </Tarjeta>
      ) : null}

      {tamano ? <TarjetaGanador tamano={tamano} loteria={lot ?? null} fecha={fecha} /> : null}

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
            La fecha debe estar a más de <Texto nivel="pie" mono tono="secundario">{dias}</Texto> días de hoy.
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

function FilaSorteo({ etiqueta, valor, detalle, icono, supuesto }: { etiqueta: string; valor?: string; detalle: string; icono?: "candado"; supuesto?: boolean }) {
  return (
    <View style={{ gap: 4 }} accessible accessibilityLabel={`${etiqueta}${valor ? `: ${valor}` : ""}. ${detalle}${supuesto ? " Supuesto." : ""}`}>
      <View style={{ flexDirection: "row", gap: espacio[3], alignItems: "flex-start" }}>
        <Texto style={{ flex: 1 }}>{etiqueta}</Texto>
        {valor ? <Texto mono>{valor}</Texto> : null}
      </View>
      <View style={{ flexDirection: "row", gap: espacio[2], alignItems: "center", flexWrap: "wrap" }}>
        {icono ? <Icono nombre={icono} tamano={16} color={claro.texto2} /> : null}
        {supuesto ? <ChipOrigenF5 origen="supuesto" /> : null}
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
          {loteria && fecha ? (
            <>
              <Separador />
              <View style={{ gap: espacio[2] }}>
                <ChipOrigenF5 origen="supuesto" />
                <Texto>
                  Si ese boleto no se vendió, el premio se sortea de nuevo entre los boletos vendidos con el siguiente sorteo de la{" "}
                  {datosLoteria(loteria).nombre}, el <Texto mono>{formatearFecha(siguienteSorteo(fecha))}</Texto>.
                </Texto>
              </View>
            </>
          ) : null}
        </View>
      </View>
    </Tarjeta>
  );
}

const estilos = StyleSheet.create({
  avisoGris: { ...esquina.s, flexDirection: "row", gap: espacio[2], padding: espacio[3], backgroundColor: claro.superficie },
  cajaIcono: { ...esquina.s, width: 40, height: 40, backgroundColor: claro.superficie, alignItems: "center", justifyContent: "center" },
});
