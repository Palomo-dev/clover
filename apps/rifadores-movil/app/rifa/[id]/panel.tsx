/**
 * R14 · Panel de la rifa: lo que más se abre. Arriba, la rifa y su recaudo en vivo (arrastrar para actualizar y cada
 * 30 segundos); debajo, cuatro pestañas: Resumen (reservados, disponibles, lo que viene con la cuenta para el cierre y
 * garantías), Números (por tramos, con buscador y detalle), Compradores y Compartir (enlace y piezas).
 * Variantes (`?variante=`): en-vivo · cargando · sin-ventas · error · copiado · bloque · cerradas · solo-lectura.
 * `?seccion=garantias|mapa|compradores|compartir` abre esa pestaña (garantías baja hasta ellas en Resumen).
 *
 * La fecha de cierre la da la rifa (Coljuegos 2025, A-01). «Sello de tus boletos» lleva a TR3 (`/rifa/[id]/sello`)
 * cuando el repositorio tiene el sello; con número aleatorio, «Sorteo» lleva a TR2 (`/rifa/[id]/sorteo`).
 */
import {
  calcularAdelanto,
  formatearBoleto,
  formatearCantidad,
  formatearFecha,
  formatearHora,
  formatearPesos,
  loteria,
  tamanoDe,
  type BloqueNumeros,
  type EstadoRifa,
  type Rifa,
  type Venta,
} from "@clover/datos-rifadores";
import { FRASE_SIN_AUTORIZACION } from "@clover/ui-movil";
import * as Clipboard from "expo-clipboard";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Share, StyleSheet, View, type ScrollViewInstance, type ScrollViewProps } from "react-native";
import {
  Avatar,
  AvisoSinRed,
  Bloque,
  Boton,
  BotonIcono,
  Buscador,
  Chip,
  CifraMonumental,
  Enlace,
  ErrorCarga,
  Etiqueta,
  Fila,
  FilaChips,
  Grupo,
  Hoja,
  Lista,
  Pantalla,
  Progreso,
  Seccion,
  Tarjeta,
  Texto,
  Vacio,
  type NombreIcono,
} from "@/locales";
import { claro, espacio, temas } from "@/tema";
import { COMPRADORES, ENLACES, ESCENA, type CompradorPanel } from "@/flujos/f6/complementos";
import { HojaComoSeElige } from "@/flujos/f6/ganador";
import {
  cierreDeVentas,
  detalleCierre,
  elegirVariante,
  formatearCuenta,
  mensajeCompartir,
  porcentajeVendido,
  reglaCorta,
  reglaCortaAleatorio,
  textoCierre,
  type CierreVentas,
} from "@/flujos/f6/logica";
import { BuscarNumero, PantallaTramo, PestanaNumeros, rutaDeNumero, type DatosNumeros, type Nivel } from "@/flujos/f6/numeros";
import { EncabezadoRifa, FilasDato, Nota, PastillaEnlace, PestanasRifa, Silueta, useAtras, useAviso, useCargaViva, useCuentaRegresiva } from "@/flujos/f6/partes";
import { Pieza, PIEZAS, type DatosPieza, type TipoPieza } from "@/flujos/f6/piezas";
import { textoDemorados, textoSellados } from "@/flujos/f6/sello";

const ESTADOS_CERRADA: readonly EstadoRifa[] = ["Ventas cerradas", "Sorteada", "Ganador no vendido"];
const ESTADOS_TERMINADA: readonly EstadoRifa[] = ["Premio entregado", "Liquidada"];
const VARIANTES = ["en-vivo", "cargando", "sin-ventas", "error", "copiado", "bloque", "cerradas", "solo-lectura"] as const;
type Variante = (typeof VARIANTES)[number];

const PESTANAS = [
  { valor: "resumen", texto: "Resumen" },
  { valor: "numeros", texto: "Números" },
  { valor: "compradores", texto: "Compradores" },
  { valor: "compartir", texto: "Compartir" },
] as const;
type Pestana = (typeof PESTANAS)[number]["valor"];

const PESTANA_DE: Record<string, Pestana> = { garantias: "resumen", mapa: "numeros", compradores: "compradores", compartir: "compartir" };

/** Lo que se abre encima del panel sin cambiar de ruta. */
type Vista = { tipo: "buscar" } | { tipo: "tramo"; ruta: Nivel[]; marcado?: number } | { tipo: "compradores" };

const NOMBRE_ALEATORIO = "Número al azar en vivo";
const boletosTexto = (n: number) => `${formatearCantidad(n)} ${n === 1 ? "boleto" : "boletos"}`;

export default function PanelRifa() {
  const params = useLocalSearchParams<{ id: string; variante?: string; seccion?: string }>();
  const id = params.id ?? "RF-00142";
  const variante: Variante = elegirVariante(params.variante, VARIANTES, "en-vivo");

  const datos = useCargaViva(
    async (repo) => {
      const [rifa, rifador, reglas, ventas, bloques, resultado, sello] = await Promise.all([
        repo.obtenerRifa(id),
        repo.obtenerRifador(),
        repo.obtenerReglas(),
        repo.obtenerVentas(id),
        repo.obtenerBloques(id),
        repo.obtenerResultado(id),
        // TR3: sin sello (o si la API aún no lo tiene) la fila no se muestra.
        repo.obtenerSello(id).catch(() => null),
      ]);
      const fin = variante === "solo-lectura" || ESTADOS_TERMINADA.includes(rifa.estado);
      const [entrega, liquidacion] = fin ? await Promise.all([repo.obtenerEntrega(id).catch(() => null), repo.obtenerLiquidacion(id).catch(() => null)]) : [null, null];
      // Con la API, quienes compraron de verdad; en el ejemplo sigue la lista del diseño.
      const recientes = repo.origen === "api" ? porComprador(await repo.listarVentasRecientes(id, 100)) : null;
      return { rifa, rifador, reglas, ventas, bloques, resultado, sello, entrega, liquidacion, recientes };
    },
    [id, variante],
  );

  // Actualización sola cada 30 segundos (supuesto), sin mover la pantalla.
  const [tirando, setTirando] = useState(false);
  const { recargar } = datos;
  const enVivo = variante === "en-vivo" || variante === "copiado" || variante === "bloque";
  useEffect(() => {
    if (!enVivo) return;
    const t = setInterval(() => {
      setTirando(false);
      recargar();
    }, 30_000);
    return () => clearInterval(t);
  }, [enVivo, recargar]);

  const { aviso, avisar, avisarDescarga } = useAviso();
  const [ahora] = useState(() => new Date(Date.now() - 5 * 3600_000).toISOString().replace("Z", "-05:00"));
  const [elegida, setPestana] = useState<Pestana>(PESTANA_DE[params.seccion ?? ""] ?? (variante === "bloque" ? "numeros" : "resumen"));
  const [vista, setVista] = useState<Vista | null>(null);
  const [hoja, setHoja] = useState<"menu" | "comprobantes" | "reporte" | "como" | null>(null);
  const [pieza, setPieza] = useState<TipoPieza>("historia");
  const listo = datos.estado === "listo";
  useEffect(() => {
    if (variante === "copiado" && listo) avisar("Enlace copiado.");
  }, [variante, avisar, listo]);

  // La variante «bloque» abre el tramo del 0427 apenas hay datos (para revisar la mesa).
  const boletosRifa = listo ? datos.datos.datos.rifa.boletos : 0;
  const [abierto, setAbierto] = useState(false);
  if (variante === "bloque" && boletosRifa > 0 && !abierto) {
    setAbierto(true);
    const n = 427 % boletosRifa;
    setVista({ tipo: "tramo", ruta: rutaDeNumero(n, boletosRifa), marcado: n });
  }

  const scroll = useRef<ScrollViewInstance>(null);
  const bajarA = (y: number) => {
    if (params.seccion === "garantias") setTimeout(() => scroll.current?.scrollTo({ y: Math.max(0, y - espacio[2]), animated: false }), 50);
  };

  const cabecera = {
    atras: () => (router.canGoBack() ? router.back() : router.replace("/mis-rifas")),
    acciones: <BotonIcono icono="mas-opciones" etiqueta="Más opciones" relleno onPress={() => setHoja("menu")} />,
  };

  if (datos.estado === "error") {
    return (
      <Pantalla cabecera={{ atras: cabecera.atras }}>
        <ErrorCarga titulo="No pudimos abrir tu rifa" mensaje="La venta sigue andando. Revisa tu conexión e intenta de nuevo." onReintentar={datos.reintentar} />
      </Pantalla>
    );
  }

  if (datos.estado === "cargando" || variante === "cargando") {
    return (
      <Pantalla cabecera={{ atras: cabecera.atras }}>
        <Silueta etiqueta="Cargando tu rifa" />
      </Pantalla>
    );
  }

  const { rifa, rifador, reglas, ventas, resultado, sello, entrega, liquidacion, recientes } = datos.datos.datos;
  const aleatorio = rifa.tipoSorteo === "aleatorio";
  const tamano = tamanoDe(rifa.boletos, reglas.tamanos);
  const sinVentas = variante === "sin-ventas";
  // Manda el estado de la rifa; `?variante=` solo lo adelanta para ver el ejemplo.
  const terminada = variante === "solo-lectura" || ESTADOS_TERMINADA.includes(rifa.estado);
  const cerradas = !terminada && (variante === "cerradas" || ESTADOS_CERRADA.includes(rifa.estado));
  const cerrado = cerradas || terminada;
  const pestana: Pestana = cerrado && elegida === "compartir" ? "resumen" : elegida;
  // La actualización falló: se ven los últimos datos buenos, con su aviso.
  const conError = variante === "error" || datos.datos.viejos !== null;
  const escena = recientes ? ahora : sinVentas ? ESCENA.sinVentas : ESCENA.hoy;
  const horaEscena = formatearHora(escena);
  const nombreLoteria = aleatorio ? NOMBRE_ALEATORIO : loteria(rifa.loteria).nombre;
  // A-01: la fecha de cierre la da la rifa; solo con la regla vieja («horas_antes») se calcula.
  const cierre = cierreDeVentas(rifa, reglas, resultado);
  const enlace = (recientes ? undefined : ENLACES[rifa.id]) ?? rifa.enlace;

  const vendidos = sinVentas ? 0 : cerrado ? (resultado?.vendidosAlCierre ?? ventas.vendidos) : ventas.vendidos;
  const reservados = sinVentas || cerrado ? 0 : ventas.reservados;
  const disponibles = rifa.boletos - vendidos - reservados;
  const recaudo = vendidos * rifa.precio;
  const compradores = sinVentas ? [] : (recientes ?? COMPRADORES[rifa.id] ?? []);
  const numCompradores = sinVentas ? 0 : ventas.compradoresDistintos;
  const bloques: BloqueNumeros[] = sinVentas ? datos.datos.datos.bloques.map((b) => ({ ...b, vendidos: 0, reservados: 0, disponibles: b.hasta - b.desde + 1 })) : datos.datos.datos.bloques;

  const numeros: DatosNumeros = {
    rifaId: rifa.id,
    boletos: rifa.boletos,
    cifras: tamano.cifras,
    vacio: sinVentas,
    cerrado,
    ganador: terminada && resultado?.vendido ? resultado.boletoGanador : undefined,
    horaEscena,
    fechaEscena: escena,
    minutosReserva: reglas.reservaMinutos,
    compradores,
    onCompartir: cerrado ? undefined : () => (setVista(null), setPestana("compartir")),
  };
  const cerrarVista = () => setVista(null);

  if (vista?.tipo === "buscar") return <BuscarNumero d={numeros} atras={cerrarVista} onEncontrado={(n) => setVista({ tipo: "tramo", ruta: rutaDeNumero(n, rifa.boletos), marcado: n })} />;
  if (vista?.tipo === "tramo") return <PantallaTramo d={numeros} inicio={vista.ruta} marcado={vista.marcado} atras={cerrarVista} />;
  if (vista?.tipo === "compradores") return <TodosLosCompradores compradores={compradores} total={numCompradores} atras={cerrarVista} />;

  const garantias = garantiasDe(rifa, rifador, calcularAdelanto({ boletos: rifa.boletos, precio: rifa.precio, valorPremio: rifa.premio.valor, porcentajes: reglas.porcentajes, polizaPropia: rifa.poliza?.modo === "propia" }).derechos);

  const datosPieza: DatosPieza = {
    premio: rifa.premio.nombre,
    categoria: rifa.premio.categoria,
    precio: rifa.precio,
    fechaSorteo: rifa.fechaSorteo,
    horaSorteo: rifa.horaSorteo,
    loteria: nombreLoteria,
    reglaCorta: aleatorio ? reglaCortaAleatorio(tamano) : reglaCorta(tamano),
    autorizacion: rifa.autorizacion,
    rifador: rifador.nombre,
    enlace,
    mensaje: mensajeCompartir({
      rifador: rifador.nombre,
      premio: rifa.premio.nombre,
      boletos: rifa.boletos,
      precio: rifa.precio,
      fechaSorteo: rifa.fechaSorteo,
      horaSorteo: rifa.horaSorteo,
      loteria: nombreLoteria,
      ...(aleatorio ? { tipoSorteo: "aleatorio" as const } : {}),
      autorizacion: rifa.autorizacion,
      enlace,
    }),
  };
  const piezaElegida = PIEZAS.find((x) => x.tipo === pieza);

  const copiar = async () => {
    await Clipboard.setStringAsync(`https://${enlace}`);
    avisar("Enlace copiado.");
  };
  const ir = (ruta: string) => {
    setHoja(null);
    router.push(ruta as Href);
  };
  const reintentar = () => {
    setTirando(true);
    recargar();
  };
  const rutaSorteo = aleatorio ? `/rifa/${rifa.id}/sorteo` : rifa.estado === "Ventas cerradas" || variante === "cerradas" ? `/rifa/${rifa.id}/sorteo?variante=cerradas` : variante === "solo-lectura" ? `/rifa/${rifa.id}/sorteo?variante=verificado` : `/rifa/${rifa.id}/sorteo`;

  const sinCompradores = pestana === "compradores" && numCompradores === 0;
  const accion = terminada || sinCompradores ? undefined : cerradas ? (
    <Boton texto="Ver el sorteo" bloque onPress={() => ir(rutaSorteo)} />
  ) : pestana === "compartir" ? (
    <Boton texto={piezaElegida?.compartir ?? "Compartir"} icono="compartir" variante="compra" bloque onPress={() => void Share.share({ message: datosPieza.mensaje, title: `${rifa.premio.nombre} · ${piezaElegida?.nombre ?? ""}` })} />
  ) : (
    <Boton texto="Compartir" icono="compartir" variante="compra" bloque onPress={() => setPestana("compartir")} />
  );

  const pct = porcentajeVendido(vendidos, rifa.boletos);
  const vendidosDe = `${formatearCantidad(vendidos)} de ${formatearCantidad(rifa.boletos)} vendidos`;

  return (
    <Pantalla
      cabecera={cabecera}
      accion={accion}
      encima={aviso}
      onActualizar={enVivo || conError ? reintentar : undefined}
      actualizando={tirando && datos.actualizando}
      scrollProps={{ ref: scroll } as ScrollViewProps}
      contenidoStyle={{ gap: 14 }}
    >
      <EncabezadoRifa rifa={rifa} tono={terminada ? "trebol" : "pino"} estado={terminada ? "Terminada" : variante === "cerradas" ? "Ventas cerradas" : rifa.estado} />

      {pestana !== "resumen" ? null : sinVentas ? (
        <Bloque tono="menta" style={{ gap: espacio[2] }}>
          <Texto nivel="h1" tono="verde" style={{ fontSize: 32, lineHeight: 36 }}>
            Tu rifa ya está en venta
          </Texto>
          <Texto nivel="cuerpoFuerte" tono="verde">
            Comparte el enlace para que lleguen los primeros compradores.
          </Texto>
          <View style={{ marginTop: espacio[2] }}>
            <PastillaEnlace enlace={enlace} onCopiar={copiar} />
          </View>
        </Bloque>
      ) : (
        <>
          {conError ? <AvisoSinRed texto={`No pudimos actualizar. Estos son los datos de las ${horaEscena}.`} onReintentar={reintentar} /> : null}
          <Bloque tono="pino" style={{ gap: 0 }}>
            <View style={estilos.entre}>
              <Texto nivel="pieFuerte" tono="verde">
                {cerrado ? "Recaudo final" : "Recaudo"}
              </Texto>
              <Texto nivel="pieFuerte" tono="verde" accessibilityLiveRegion="polite" style={{ fontSize: 13 }}>
                {terminada ? "Final" : cerrado ? (cierre ? `Cerró el ${formatearFecha(cierre.fecha)} · ${cierre.hora}` : "") : datos.actualizando ? "Actualizando…" : horaEscena}
              </Texto>
            </View>
            <CifraMonumental valor={formatearPesos(recaudo)} style={{ marginTop: 6 }} />
            <View style={{ marginTop: espacio[3] }}>
              <Progreso valor={pct} fina sobreTinta etiqueta={`${pct} % vendido: ${vendidosDe}`} />
            </View>
            <View style={[estilos.entre, { marginTop: 10 }]}>
              <Texto nivel="pieFuerte">{vendidosDe}</Texto>
              <Texto nivel="dato">{pct} %</Texto>
            </View>
            <View style={estilos.pieBloque}>
              <Texto nivel="pieFuerte" tono="verde">
                {terminada
                  ? entrega?.fecha
                    ? `Premio entregado el ${formatearFecha(entrega.fecha)}`
                    : "Premio entregado"
                  : cerrado
                    ? disponibles > 0
                      ? `${boletosTexto(disponibles)} sin vender no participan`
                      : "Vendiste todos los boletos"
                    : `Hoy: ${boletosTexto(ventas.hoy.boletos)} · ${formatearPesos(ventas.hoy.recaudo)}`}
              </Texto>
            </View>
          </Bloque>
        </>
      )}

      {/* Con las ventas cerradas ya no se comparte para vender. */}
      <PestanasRifa etiqueta="Secciones de la rifa" opciones={cerrado ? PESTANAS.filter((p) => p.valor !== "compartir") : PESTANAS} valor={pestana} onCambiar={setPestana} />

      {pestana === "resumen" ? (
        <>
          {cerrado ? null : (
            <View style={{ gap: 10 }}>
              <View style={{ flexDirection: "row", gap: espacio[3] }}>
                <Cuenta nombre="Reservados" valor={reservados} />
                <Cuenta nombre="Disponibles" valor={disponibles} />
              </View>
              <Texto nivel="pie" tono="secundario">
                {reglas.reservaMinutos
                  ? `Un reservado vuelve a quedar disponible si no se paga en ${reglas.reservaMinutos} minutos.`
                  : "Un reservado vuelve a quedar disponible si no se paga a tiempo."}
              </Texto>
            </View>
          )}

          {terminada ? (
            <Grupo>
              <Fila icono="boleto" titulo="Sorteo" detalle={resultado ? `Ganó el ${formatearBoleto(resultado.boletoGanador, tamano.cifras).replace("N.º ", "")}` : nombreLoteria} onPress={() => ir(rutaSorteo)} />
              <Fila
                icono="premio"
                titulo="Entrega"
                detalle={[entrega?.fecha ? formatearFecha(entrega.fecha) : undefined, resultado?.ganador?.nombre].filter(Boolean).join(" · ") || "Premio entregado"}
                onPress={() => ir(`/rifa/${rifa.id}/entrega?variante=validada`)}
              />
              <Fila icono="banco" titulo="Liquidación" detalle={liquidacion ? `Te desembolsamos ${formatearPesos(liquidacion.desembolso).replace(" ", "\u00a0")}` : "Mira tu liquidación"} onPress={() => ir(`/rifa/${rifa.id}/liquidacion`)} />
            </Grupo>
          ) : (
            <Seccion titulo={cerrado ? undefined : "Lo que viene"} style={{ marginTop: cerrado ? 0 : espacio[3] }}>
              <Grupo>
                {!cerrado && cierre ? <FilaCierre desde={escena} cierre={cierre} /> : null}
                <Fila
                  icono={aleatorio ? "azar" : "boleto"}
                  titulo={cerrado ? "El sorteo" : "Sorteo"}
                  detalle={`${formatearFecha(rifa.fechaSorteo)} · ${rifa.horaSorteo} · ${nombreLoteria}`}
                  etiqueta={`Sorteo: ${formatearFecha(rifa.fechaSorteo)} · ${rifa.horaSorteo}, ${nombreLoteria}`}
                  onPress={() => (cerrado || aleatorio ? ir(rutaSorteo) : setHoja("como"))}
                />
                {sello ? (
                  <Fila
                    icono="candado"
                    titulo="Sello de tus boletos"
                    detalle={sinVentas ? "Se sellan solos cuando empieces a vender" : sello.demorados > 0 ? `${textoSellados(sello)}. ${textoDemorados(sello.demorados)}: Clover los reintenta solo.` : textoSellados(sello)}
                    etiqueta={sinVentas ? undefined : `Sello de tus boletos: ${textoSellados(sello)}${sello.demorados > 0 ? `. ${textoDemorados(sello.demorados)}` : ""}`}
                    onPress={() => ir(`/rifa/${rifa.id}/sello`)}
                  />
                ) : null}
              </Grupo>
            </Seccion>
          )}

          <View onLayout={(e) => bajarA(e.nativeEvent.layout.y)}>
            <Seccion titulo="Garantías" accion={<Enlace onPress={() => setHoja("comprobantes")}>Ver los comprobantes</Enlace>} style={{ marginTop: espacio[3] }}>
              <Grupo>
                {garantias.map((g) => (
                  <Fila
                    key={g.nombre}
                    icono={g.icono}
                    titulo={g.nombre}
                    detalle={g.detalle}
                    etiqueta={`${g.nombre}: ${g.detalle}. ${g.ok ? "Listo" : "Pendiente"}`}
                    derecha={g.ok ? undefined : <Etiqueta texto="Pendiente" tipo="pendiente" />}
                    onPress={() => setHoja("comprobantes")}
                  />
                ))}
                <View style={{ paddingVertical: 14, gap: espacio[1] }}>
                  {rifa.autorizacion ? null : <Texto nivel="pie">{FRASE_SIN_AUTORIZACION}</Texto>}
                  <Texto nivel="pie" tono="secundario">
                    Tus compradores ven este mismo sello en la ficha y en su boleto.
                  </Texto>
                </View>
              </Grupo>
            </Seccion>
          </View>
        </>
      ) : null}

      {pestana === "numeros" ? (
        <PestanaNumeros d={numeros} conteo={{ vendidos, reservados, disponibles }} bloques={bloques} onBuscar={() => setVista({ tipo: "buscar" })} onAbrir={(n) => setVista({ tipo: "tramo", ruta: [n] })} />
      ) : null}

      {pestana === "compradores" ? <Compradores compradores={compradores} total={numCompradores} onCopiar={copiar} onTodos={() => setVista({ tipo: "compradores" })} /> : null}

      {pestana === "compartir" ? (
        <>
          <Seccion titulo="Enlace de tu rifa" style={{ marginTop: espacio[2] }}>
            <PastillaEnlace enlace={enlace} onCopiar={copiar} />
          </Seccion>
          <Seccion titulo="Piezas listas" style={{ marginTop: espacio[3] }}>
            <FilaChips corrida>
              {PIEZAS.map((x) => (
                <Chip key={x.tipo} texto={x.nombre} activo={pieza === x.tipo} onPress={() => setPieza(x.tipo)} />
              ))}
            </FilaChips>
            <View style={{ marginTop: 2 }}>
              <Pieza tipo={pieza} d={datosPieza} />
            </View>
            {pieza === "qr" ? <Boton texto="Descargar el código" variante="secundario" icono="descargar" bloque onPress={() => avisarDescarga("Código QR descargado en tus archivos.")} /> : null}
            <Texto nivel="pie" tono="secundario" centrado>
              {piezaElegida?.medida ? `Sale en ${piezaElegida.medida}. ` : ""}La línea de juego responsable no se puede quitar.
            </Texto>
          </Seccion>
        </>
      ) : null}

      <Hoja visible={hoja === "menu"} onCerrar={() => setHoja(null)} titulo="Esta rifa">
        <Lista suelta>
          <Fila titulo="Ver la ficha pública" icono="ojo" onPress={() => ir("/cuenta/perfil-publico")} />
          <Fila titulo="Canal de la rifa" icono="canal" onPress={() => ir(`/mensajes/canal/${rifa.id}`)} />
          <Fila titulo="Preguntas" icono="mensajes" onPress={() => ir("/mensajes/preguntas")} />
          <Fila titulo="Reporte de ventas" icono="descargar" onPress={() => setHoja("reporte")} />
          <Fila titulo="Ayuda con esta rifa" icono="info" onPress={() => ir("/cuenta/historial?segmento=soporte")} />
        </Lista>
      </Hoja>

      <Hoja
        visible={hoja === "reporte"}
        onCerrar={() => setHoja(null)}
        titulo="Reporte de ventas"
        accion={<Boton texto="Descargar PDF" icono="descargar" bloque onPress={() => (setHoja(null), avisarDescarga("Reporte descargado en tus archivos."))} />}
      >
        <FilasDato
          filas={[
            { concepto: "Rifa", valor: rifa.id },
            { concepto: "Boletos vendidos", valor: `${formatearCantidad(vendidos)} de ${formatearCantidad(rifa.boletos)}` },
            { concepto: "Recaudo", valor: formatearPesos(recaudo) },
            { concepto: "Corte", valor: cerrado && cierre ? `${formatearFecha(cierre.fecha)} · ${cierre.hora}` : `${formatearFecha(escena)} · ${horaEscena}` },
          ]}
        />
        <Texto nivel="pie" tono="secundario">
          Lleva alias y cantidad de boletos. No trae nombres ni documentos.
        </Texto>
      </Hoja>

      <Hoja visible={hoja === "comprobantes"} onCerrar={() => setHoja(null)} titulo="Comprobantes">
        <Lista suelta>
          {garantias.map((g) => (
            <Fila
              key={g.nombre}
              icono={g.icono}
              titulo={g.nombre}
              detalle={g.detalle}
              derecha={g.ok ? <BotonIcono icono="descargar" etiqueta={`Descargar el comprobante: ${g.nombre}`} relleno onPress={() => (setHoja(null), avisarDescarga(`Comprobante descargado: ${g.nombre}.`))} /> : <Etiqueta texto="Pendiente" tipo="pendiente" />}
            />
          ))}
        </Lista>
        {rifa.autorizacion ? null : <Nota>{FRASE_SIN_AUTORIZACION}</Nota>}
      </Hoja>

      {aleatorio ? null : <HojaComoSeElige visible={hoja === "como"} onCerrar={() => setHoja(null)} tamano={tamano} loteria={rifa.loteria} fecha={formatearFecha(rifa.fechaSorteo)} operador={Boolean(rifa.autorizacion)} />}
    </Pantalla>
  );
}

// ---------------------------------------------------------------- Resumen

function Cuenta({ nombre, valor }: { nombre: string; valor: number }) {
  return (
    <View style={{ flex: 1 }} accessible accessibilityLabel={`${nombre}: ${formatearCantidad(valor)}`}>
      <Tarjeta style={{ gap: espacio[1] }}>
        <Texto nivel="pieFuerte">{nombre}</Texto>
        <Texto nivel="h1" accessibilityRole="text" numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 30, lineHeight: 34 }}>
          {formatearCantidad(valor)}
        </Texto>
      </Tarjeta>
    </View>
  );
}

/** «Cierran las ventas» con la cuenta corriendo. */
function FilaCierre({ desde, cierre }: { desde: string; cierre: CierreVentas }) {
  const cuenta = formatearCuenta(useCuentaRegresiva(desde, cierre.instante));
  return (
    <View accessible accessibilityLabel={`Cierran las ventas en ${cuenta}. ${textoCierre(cierre)}`}>
      <Fila
        icono="reloj"
        titulo="Cierran las ventas en"
        detalle={
          <>
            <Texto nivel="h2" accessibilityRole="text" style={{ color: claro.texto }}>
              {cuenta}
            </Texto>
            {"\n"}
            {detalleCierre(cierre)}
          </>
        }
      />
    </View>
  );
}

interface FilaGarantia {
  nombre: string;
  icono: NombreIcono;
  detalle: string;
  ok: boolean;
}

/** Las garantías de la rifa. Sin autorización de operador no se listan la autorización ni los derechos. */
function garantiasDe(rifa: Rifa, rifador: { nombre: string; nit?: string; verificado: boolean }, derechos: number): FilaGarantia[] {
  const autorizada = rifa.linea.find((h) => h.estado === "Autorizada");
  const filas: FilaGarantia[] = [
    { nombre: "Rifador verificado", icono: "perfil", detalle: `${rifador.nombre}${rifador.nit ? ` · NIT ${rifador.nit}` : ""}`, ok: rifador.verificado },
    { nombre: "Premio verificado", icono: "premio", detalle: "Clover revisó la factura y el serial", ok: rifa.evidencias.every((e) => e.estado === "Aprobada") },
  ];
  if (rifa.autorizacion) filas.push({ nombre: `Autorización ${rifa.autorizacion}`, icono: "autorizacion", detalle: autorizada ? `Autorizada el ${formatearFecha(autorizada.fecha)}` : "Autorizada", ok: true });
  if (rifa.poliza) filas.push({ nombre: "Póliza vigente", icono: "poliza", detalle: `${rifa.poliza.numero ?? "Póliza"} · ${rifa.poliza.modo === "aliada" ? "Aseguradora aliada" : "Póliza propia"}`, ok: rifa.poliza.vigente });
  if (rifa.autorizacion || rifa.comprobanteDerechos) {
    filas.push({ nombre: "Derechos pagados", icono: "derechos-pagados", detalle: `${formatearPesos(derechos)}${rifa.comprobanteDerechos ? ` · ${rifa.comprobanteDerechos}` : ""}`, ok: Boolean(rifa.comprobanteDerechos) });
  }
  return filas;
}

// ---------------------------------------------------------------- Compradores

type Orden = "recientes" | "boletos";

/** Las ventas recientes, una fila por persona: su última compra y cuántos boletos lleva. */
function porComprador(ventas: Venta[]): CompradorPanel[] {
  const filas = new Map<string, CompradorPanel>();
  for (const v of ventas) {
    const { alias, nombre } = v.comprador;
    const ya = filas.get(alias);
    if (ya) {
      ya.boletos += v.boletos.length;
      delete ya.numero;
      continue;
    }
    const unico = v.boletos.length === 1 ? v.boletos[0] : undefined;
    filas.set(alias, { alias, nombreParcial: nombre === alias ? "" : nombre, boletos: v.boletos.length, hora: formatearHora(v.instante), cuando: `${formatearFecha(v.instante)} · ${formatearHora(v.instante)}`, ...(unico !== undefined ? { numero: unico } : {}) });
  }
  return [...filas.values()];
}

const ordenar = (lista: CompradorPanel[], orden: Orden) => (orden === "boletos" ? [...lista].sort((a, b) => b.boletos - a.boletos) : lista);

function FilaComprador({ c }: { c: CompradorPanel }) {
  const boletos = boletosTexto(c.boletos);
  return (
    <View accessible accessibilityLabel={`${c.alias}${c.nombreParcial ? `, ${c.nombreParcial}` : ""}. ${boletos}, ${c.cuando ?? `hoy a las ${c.hora}`}${c.numero !== undefined ? `. Boleto ${formatearBoleto(c.numero)}` : ""}`}>
      <Fila izquierda={<Avatar nombre={c.alias} persona tamano={44} />} titulo={c.alias} detalle={[c.nombreParcial, c.cuando ?? `Hoy, ${c.hora}`].filter(Boolean).join(" · ")} derecha={<Texto nivel="dato">{boletos}</Texto>} />
    </View>
  );
}

function ChipsOrden({ orden, onCambiar }: { orden: Orden; onCambiar: (o: Orden) => void }) {
  return (
    <FilaChips>
      <Chip texto="Más recientes" activo={orden === "recientes"} onPress={() => onCambiar("recientes")} />
      <Chip texto="Más boletos" activo={orden === "boletos"} onPress={() => onCambiar("boletos")} />
    </FilaChips>
  );
}

function Compradores({ compradores, total, onCopiar, onTodos }: { compradores: CompradorPanel[]; total: number; onCopiar: () => void; onTodos: () => void }) {
  const [orden, setOrden] = useState<Orden>("recientes");
  if (total === 0) {
    return <Vacio icono="usuarios" titulo="Aún no tienes compradores" texto="Cuando alguien compre, lo ves aquí al instante." accion={<Boton texto="Copiar el enlace" icono="copiar" bloque onPress={onCopiar} />} />;
  }
  return (
    <View style={{ gap: espacio[3] }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 10, marginTop: espacio[1] }} accessible accessibilityLabel={`${formatearCantidad(total)} compradores`}>
        <Texto nivel="display" accessibilityRole="text" style={{ fontSize: 44, lineHeight: 48 }}>
          {formatearCantidad(total)}
        </Texto>
        <Texto nivel="pieFuerte" style={{ fontSize: 15 }}>
          {total === 1 ? "comprador" : "compradores"}
        </Texto>
      </View>
      <Texto nivel="pie" tono="secundario">
        Ves su alias y parte de su nombre, no su teléfono. Solo conocerás los datos completos de quien gane, para entregarle el premio.
      </Texto>
      {compradores.length > 0 ? (
        <>
          <ChipsOrden orden={orden} onCambiar={setOrden} />
          <Grupo>
            {ordenar(compradores, orden).map((c) => (
              <FilaComprador key={c.alias} c={c} />
            ))}
          </Grupo>
        </>
      ) : null}
      <Boton texto={`Ver los ${formatearCantidad(total)}`} etiqueta={`Ver los ${formatearCantidad(total)} compradores`} variante="secundario" bloque onPress={onTodos} />
    </View>
  );
}

function TodosLosCompradores({ compradores, total, atras }: { compradores: CompradorPanel[]; total: number; atras: () => void }) {
  const [filtro, setFiltro] = useState("");
  const [orden, setOrden] = useState<Orden>("recientes");
  useAtras(true, atras);
  const lista = ordenar(compradores, orden).filter((c) => c.alias.includes(filtro.trim().toLowerCase()));
  return (
    <Pantalla cabecera={{ titulo: "Compradores", atras }} contenidoStyle={{ gap: 14 }}>
      <Buscador valor={filtro} alCambiar={setFiltro} etiqueta="Buscar por alias" />
      <ChipsOrden orden={orden} onCambiar={setOrden} />
      <Texto nivel="pie" tono="secundario" accessibilityLiveRegion="polite">
        {formatearCantidad(lista.length)} de {formatearCantidad(total)}
      </Texto>
      {lista.length > 0 ? (
        <Grupo>
          {lista.map((c) => (
            <FilaComprador key={c.alias} c={c} />
          ))}
        </Grupo>
      ) : (
        <Texto>No encontramos a nadie con ese alias.</Texto>
      )}
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  entre: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: espacio[3] },
  pieBloque: { marginTop: espacio[3], paddingTop: espacio[3], borderTopWidth: 1, borderTopColor: temas.pino.borde },
});
