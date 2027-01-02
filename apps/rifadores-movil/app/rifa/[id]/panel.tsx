/**
 * R14 · Panel de la rifa: lo que más se abre. Arriba, la rifa y su recaudo en vivo (arrastrar para actualizar y cada
 * 30 segundos); debajo, cuatro pestañas: Resumen (reservados, disponibles, lo que viene y garantías), Números (por
 * tramos, con buscador y detalle), Compradores y Compartir (enlace y piezas). Con compra mínima dice cuántas compras van
 * y desde cuántos boletos; en un combo, qué premio atrae más.
 * Variantes (`?variante=`): en-vivo · cargando · sin-ventas · error · copiado · bloque · cerradas · solo-lectura ·
 * minimo-cambiar · minimo-confirmar · minimo-quitar.
 * `?seccion=garantias|mapa|compradores|compartir|donde` abre esa pestaña (garantías baja hasta ellas en Resumen).
 *
 * La fecha de cierre la da la rifa (Coljuegos 2025, A-01). «Sello de tus boletos» lleva a TR3 (`/rifa/[id]/sello`)
 * cuando el repositorio tiene el sello; con número aleatorio, «Sorteo» lleva a TR2 (`/rifa/[id]/sorteo`).
 */
import {
  formatearBoleto,
  formatearCantidad,
  formatearFecha,
  formatearHora,
  formatearPesos,
  loteria,
  tamanoDe,
  textoLugar,
  type BloqueNumeros,
  type CompraMinima,
  type EstadoRifa,
} from "@clover/datos-rifadores";
import { FRASE_SIN_AUTORIZACION, textoPorcentaje } from "@clover/ui-movil";
import * as Clipboard from "expo-clipboard";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Platform, Share, StyleSheet, View, type ScrollViewInstance, type ScrollViewProps } from "react-native";
import {
  Avatar,
  AvisoSinRed,
  Bloque,
  Boton,
  BotonIcono,
  Buscador,
  Chip,
  Enlace,
  ErrorCarga,
  Esqueleto,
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
} from "@/locales";
import { compartirImagen } from "@/datos/documentos";
import { useCarga, useRepositorio, useUltimos } from "@/datos/repositorio";
import { Traducida } from "@/idiomas";
import { CifraPlata } from "@/idiomas/CifraPlata";
import { espacio, temas } from "@/tema";
import { COMPRADORES, ENLACES, ESCENA, type CompradorPanel } from "@/flujos/f6/complementos";
import { HojaComoSeElige } from "@/flujos/f6/ganador";
import { garantiasDe } from "@/flujos/f6/garantias";
import {
  cierreDeVentas,
  elegirVariante,
  mensajeCompartir,
} from "@/flujos/f6/logica";
import { BuscarNumero, PantallaTramo, PestanaNumeros, rutaDeNumero, type DatosNumeros, type Nivel } from "@/flujos/f6/numeros";
import { EncabezadoRifa, FilasDato, Nota, PastillaEnlace, PestanasRifa, Silueta, useAtras, useAviso, useCargaViva } from "@/flujos/f6/partes";
import { MinimaPanel, PantallaDonde, QuePremioAtrae, estadoMinima, promedioCompra } from "@/flujos/f6/PanelPartes";
import { useFotoPremio } from "@/datos/fotos";
import { imagenDe, Pieza, PIEZAS, type DatosPieza, type TipoPieza } from "@/flujos/f6/piezas";
import { textoDemorados, textoSellados } from "@/flujos/f6/sello";
import { useSondeo } from "@/pantallas/regalos/comun";
import type Svg from "react-native-svg";

const ESTADOS_CERRADA: readonly EstadoRifa[] = ["Ventas cerradas", "Sorteada", "Ganador no vendido"];
const ESTADOS_TERMINADA: readonly EstadoRifa[] = ["Premio entregado", "Liquidada"];
const VARIANTES = ["en-vivo", "cargando", "sin-ventas", "error", "copiado", "bloque", "cerradas", "solo-lectura", "minimo-cambiar", "minimo-confirmar", "minimo-quitar"] as const;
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
type Vista = { tipo: "buscar" } | { tipo: "tramo"; ruta: Nivel[]; marcado?: number } | { tipo: "compradores" } | { tipo: "donde" };

const NOMBRE_ALEATORIO = "Número al azar en vivo";
const boletosTexto = (n: number) => `${formatearCantidad(n)} ${n === 1 ? "boleto" : "boletos"}`;

export default function PanelPantalla() {
  return (
    <Traducida>
      <PanelRifa />
    </Traducida>
  );
}

function PanelRifa() {
  const params = useLocalSearchParams<{ id: string; variante?: string; seccion?: string }>();
  const id = params.id ?? "RF-00142";
  const variante: Variante = elegirVariante(params.variante, VARIANTES, "en-vivo");
  const enServidor = useRepositorio().origen === "api";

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
      return { rifa, rifador, reglas, ventas, bloques, resultado, sello, entrega, liquidacion };
    },
    [id, variante],
  );

  // Actualización sola cada 30 segundos (supuesto), sin mover la pantalla.
  const [tirando, setTirando] = useState(false);
  const { recargar } = datos;
  const enVivo = variante === "en-vivo" || variante === "copiado" || variante === "bloque";
  useSondeo(enVivo, 30_000, () => {
    setTirando(false);
    recargar();
  });

  const { aviso, avisar, descargar, bajando } = useAviso();
  const dibujoPieza = useRef<Svg>(null);
  // La imagen que se comparte sale de 1080 de ancho.
  const portada = useFotoPremio(datos.datos?.datos?.rifa.premio, 360);
  const [creando, setCreando] = useState(false);
  /** El mínimo recién bajado, mientras el panel se vuelve a cargar. */
  const [minima, setMinima] = useState<{ valor: CompraMinima | undefined } | null>(null);
  const [ahora] = useState(() => new Date(Date.now() - 5 * 3600_000).toISOString().replace("Z", "-05:00"));
  const [elegida, setPestana] = useState<Pestana>(PESTANA_DE[params.seccion ?? ""] ?? (variante === "bloque" ? "numeros" : "resumen"));
  const [vista, setVista] = useState<Vista | null>(params.seccion === "donde" ? { tipo: "donde" } : null);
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

  const { rifador, reglas, ventas, resultado, sello, entrega, liquidacion } = datos.datos.datos;
  const rifa = minima ? { ...datos.datos.datos.rifa, compraMinima: minima.valor } : datos.datos.datos.rifa;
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
  const escena = enServidor ? ahora : sinVentas ? ESCENA.sinVentas : ESCENA.hoy;
  const horaEscena = formatearHora(escena);
  const nombreLoteria = aleatorio ? NOMBRE_ALEATORIO : loteria(rifa.loteria).nombre;
  // A-01: la fecha de cierre la da la rifa; solo con la regla vieja («horas_antes») se calcula.
  const cierre = cierreDeVentas(rifa, reglas, resultado);
  // Se muestra sin «https://», como en las piezas; al copiarlo va completo.
  const enlace = ((enServidor ? undefined : ENLACES[rifa.id]) ?? rifa.enlace).replace(/^https?:\/\//, "");

  const vendidos = sinVentas ? 0 : cerrado ? (resultado?.vendidosAlCierre ?? ventas.vendidos) : ventas.vendidos;
  const reservados = sinVentas || cerrado ? 0 : ventas.reservados;
  const disponibles = sinVentas || cerrado ? rifa.boletos - vendidos : ventas.disponibles;
  const recaudo = vendidos * rifa.precio;
  // Con el servidor, la lista la da él (una fila por persona); en el ejemplo sigue la del diseño.
  const compradores = sinVentas || enServidor ? [] : (COMPRADORES[rifa.id] ?? []);
  const numCompradores = sinVentas ? 0 : ventas.compradoresDistintos;
  const personas: Personas = { rifaId: rifa.id, total: numCompradores, vendidos, ejemplo: enServidor ? null : compradores };
  const bloques: BloqueNumeros[] = sinVentas ? datos.datos.datos.bloques.map((b) => ({ ...b, vendidos: 0, reservados: 0, disponibles: b.hasta - b.desde + 1 })) : datos.datos.datos.bloques;

  const numeros: DatosNumeros = {
    rifaId: rifa.id,
    boletos: rifa.boletos,
    cifras: tamano.cifras,
    vacio: sinVentas,
    cerrado,
    ganador: terminada && resultado?.vendido ? resultado.boletoGanador : undefined,
    fechaEscena: escena,
    minutosReserva: reglas.reservaMinutos,
    compradores,
    onCompartir: cerrado ? undefined : () => (setVista(null), setPestana("compartir")),
  };
  const cerrarVista = () => setVista(null);

  if (vista?.tipo === "buscar") return <BuscarNumero d={numeros} atras={cerrarVista} onEncontrado={(n) => setVista({ tipo: "tramo", ruta: rutaDeNumero(n, rifa.boletos), marcado: n })} />;
  if (vista?.tipo === "tramo") return <PantallaTramo d={numeros} inicio={vista.ruta} marcado={vista.marcado} atras={cerrarVista} />;
  if (vista?.tipo === "compradores") return <TodosLosCompradores personas={personas} atras={cerrarVista} />;

  const garantias = garantiasDe(rifa, rifador, reglas);

  const datosPieza: DatosPieza = {
    premio: rifa.titulo,
    categoria: rifa.premio.categoria,
    ...(portada.uri ? { foto: portada.uri } : {}),
    precio: rifa.precio,
    fechaSorteo: rifa.fechaSorteo,
    loteria: nombreLoteria,
    autorizacion: rifa.autorizacion,
    enlace,
    mensaje: mensajeCompartir({ premio: rifa.titulo, precio: rifa.precio, fechaSorteo: rifa.fechaSorteo, loteria: nombreLoteria, tipoSorteo: rifa.tipoSorteo, autorizacion: rifa.autorizacion, enlace }),
  };
  const piezaElegida = PIEZAS.find((x) => x.tipo === pieza);

  const copiar = async () => {
    await Clipboard.setStringAsync(`https://${enlace}`);
    avisar("Enlace copiado.");
  };
  const compartirPieza = async () => {
    if (pieza === "mensaje") {
      try {
        await Share.share({ message: datosPieza.mensaje, title: rifa.titulo });
      } catch {
        // Sin hoja para compartir (algunos navegadores), el mensaje queda copiado.
        await Clipboard.setStringAsync(datosPieza.mensaje);
        avisar("Mensaje copiado.");
      }
      return;
    }
    if (creando) return;
    setCreando(true);
    try {
      await compartirImagen(await imagenDe(dibujoPieza, pieza), `${pieza}-${rifa.id}.png`);
      if (Platform.OS === "web") avisar("Imagen descargada.", "descargar");
    } catch {
      avisar("No pudimos crear la imagen. Intenta de nuevo.", "alerta");
    } finally {
      setCreando(false);
    }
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
    <Boton texto="Ver el sorteo" icono="boleto" bloque onPress={() => ir(rutaSorteo)} />
  ) : pestana === "compartir" ? (
    <Boton texto={piezaElegida?.compartir ?? "Compartir"} icono="compartir" variante="compra" bloque cargando={creando || (portada.cargando && pieza !== "mensaje" && pieza !== "qr")} onPress={() => void compartirPieza()} />
  ) : (
    <Boton texto="Compartir" icono="compartir" variante="compra" bloque onPress={() => setPestana("compartir")} />
  );

  const avance = textoPorcentaje(vendidos, rifa.boletos);
  const vendidosDe = `${formatearCantidad(vendidos)} de ${formatearCantidad(rifa.boletos)} vendidos`;

  const lugar = textoLugar(rifa.lugar);
  const conMinima = !cerrado && Boolean(rifa.compraMinima);
  const estadoVisible = terminada ? "Terminada" : variante === "cerradas" ? "Ventas cerradas" : rifa.estado;
  const masEstado = cerrado ? null : rifa.combo ? `${rifa.combo.premios.length} premios` : estadoMinima(rifa.compraMinima, disponibles);

  if (vista?.tipo === "donde") return <PantallaDonde rifa={rifa} porDepartamento={sinVentas ? undefined : ventas.porDepartamento} atras={cerrarVista} accion={cerrado ? undefined : <Boton texto="Compartir" icono="compartir" variante="compra" bloque onPress={() => (setVista(null), setPestana("compartir"))} />} />;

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
      <EncabezadoRifa rifa={rifa} tono={terminada ? "trebol" : "pino"} estado={[estadoVisible, masEstado].filter(Boolean).join(" · ")} />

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
                {terminada ? "Final" : cerrado ? (cierre ? `${formatearFecha(cierre.fecha).slice(0, 5)} · ${cierre.hora}` : "") : datos.actualizando ? "Actualizando…" : horaEscena}
              </Texto>
            </View>
            <CifraPlata valor={formatearPesos(recaudo)} style={{ marginTop: 6 }} />
            <View style={{ marginTop: espacio[3] }}>
              <Progreso valor={(vendidos * 100) / rifa.boletos} fina sobreTinta etiqueta={`${avance} vendido: ${vendidosDe}`} />
            </View>
            <View style={[estilos.entre, { marginTop: 10 }]}>
              <Texto nivel="pieFuerte">{vendidosDe}</Texto>
              <Texto nivel="dato">{avance}</Texto>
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
              {conMinima && !sinVentas && ventas.compras !== undefined ? (
                <View style={{ flexDirection: "row", gap: espacio[3] }}>
                  <Cuenta nombre="Compras" valor={formatearCantidad(ventas.compras)} />
                  <Cuenta nombre="Boletos por compra" valor={promedioCompra(vendidos, ventas.compras)} />
                </View>
              ) : (
                <>
                  <View style={{ flexDirection: "row", gap: espacio[3] }}>
                    <Cuenta nombre="Reservados" valor={formatearCantidad(reservados)} />
                    <Cuenta nombre="Disponibles" valor={formatearCantidad(disponibles)} />
                  </View>
                  <Texto nivel="pie" tono="secundario">
                    {reglas.reservaMinutos
                      ? `Un reservado vuelve a quedar disponible si no se paga en ${reglas.reservaMinutos} minutos.`
                      : "Un reservado vuelve a quedar disponible si no se paga a tiempo."}
                  </Texto>
                </>
              )}
            </View>
          )}

          {conMinima ? (
            <MinimaPanel
              rifa={rifa}
              disponibles={disponibles}
              vista={variante === "minimo-cambiar" ? "cambiar" : variante === "minimo-confirmar" ? "confirmar" : variante === "minimo-quitar" ? "quitar" : undefined}
              onAviso={avisar}
              onCambio={(valor) => setMinima({ valor })}
            />
          ) : null}

          {cerrado || sinVentas ? null : <QuePremioAtrae rifa={rifa} porPremio={ventas.porPremio} video={rifa.premio.tieneVideo ? <Enlace onPress={() => ir("/videos")}>Ver el video</Enlace> : undefined} />}

          {terminada ? (
            <Grupo>
              <Fila icono="boleto" titulo="Sorteo" detalle={resultado ? `Ganó el ${formatearBoleto(resultado.boletoGanador, tamano.cifras).replace("N.º ", "")}` : nombreLoteria} onPress={() => ir(rutaSorteo)} />
              <Fila
                icono="premio"
                titulo="Entrega"
                detalle={[entrega?.fecha ? formatearFecha(entrega.fecha) : undefined, resultado?.ganador?.nombre].filter(Boolean).join(" · ") || "Premio entregado"}
                onPress={() => ir(variante === "solo-lectura" ? `/rifa/${rifa.id}/entrega?variante=validada` : `/rifa/${rifa.id}/entrega`)}
              />
              <Fila icono="banco" titulo="Liquidación" detalle={liquidacion ? `Te desembolsamos ${formatearPesos(liquidacion.desembolso).replace(" ", "\u00a0")}` : "Mira tu liquidación"} onPress={() => ir(`/rifa/${rifa.id}/liquidacion`)} />
            </Grupo>
          ) : (
            <Seccion titulo={cerrado ? undefined : "Lo que viene"} style={{ marginTop: cerrado ? 0 : espacio[3] }}>
              <Grupo>
                {cerrado ? null : <Fila icono="ubicacion" titulo="Dónde se vende" detalle={lugar} onPress={() => setVista({ tipo: "donde" })} />}
                {!cerrado && cierre ? <Fila icono="reloj" titulo="Cierran las ventas" detalle={`${formatearFecha(cierre.fecha)} · ${cierre.hora}${cierre.regla === "dia_habil_anterior" ? ", el día hábil anterior al sorteo" : ""}`} /> : null}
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
            <Seccion titulo={garantias.length === 5 ? "5 garantías" : "Garantías"} accion={<Enlace onPress={() => setHoja("comprobantes")}>Ver los comprobantes</Enlace>} style={{ marginTop: espacio[3] }}>
              <Grupo>
                {garantias.map((g) => (
                  <Fila
                    key={g.nombre}
                    icono={g.icono}
                    titulo={g.nombre}
                    detalle={g.detalle}
                    etiqueta={`${g.nombre}: ${g.detalle}`}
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

      {pestana === "compradores" ? <Compradores personas={personas} onCopiar={copiar} onTodos={() => setVista({ tipo: "compradores" })} /> : null}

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
              <Pieza tipo={pieza} d={datosPieza} dibujo={dibujoPieza} />
            </View>
            <Texto nivel="pie" tono="secundario" centrado>
              La línea de juego responsable no se puede quitar.
            </Texto>
          </Seccion>
        </>
      ) : null}

      <Hoja visible={hoja === "menu"} onCerrar={() => setHoja(null)} titulo="Esta rifa">
        <Lista suelta>
          <Fila titulo="Ver la ficha pública" icono="ojo" onPress={() => ir("/cuenta/perfil-publico")} />
          <Fila titulo="Canal de la rifa" icono="canal" onPress={() => ir(`/mensajes/canal/${rifa.id}`)} />
          <Fila titulo="Preguntas" icono="mensajes" onPress={() => ir("/mensajes/preguntas")} />
          <Fila titulo="Regalos" detalle="Para quienes ya compraron" icono="regalo" onPress={() => ir(`/rifa/${rifa.id}/regalos`)} />
          <Fila titulo="Dónde se vende" detalle={lugar} icono="ubicacion" onPress={() => (setHoja(null), setVista({ tipo: "donde" }))} />
          <Fila titulo="Reporte de ventas" icono="descargar" onPress={() => setHoja("reporte")} />
          <Fila titulo="Ayuda con esta rifa" icono="info" onPress={() => ir("/cuenta/historial?segmento=soporte")} />
        </Lista>
      </Hoja>

      <Hoja
        visible={hoja === "reporte"}
        onCerrar={() => setHoja(null)}
        titulo="Reporte de ventas"
        accion={<Boton texto="Descargar PDF" icono="descargar" bloque cargando={bajando === "reporte_ventas"} onPress={() => void descargar({ clave: "reporte_ventas", rifaId: rifa.id }, "Reporte descargado en tus archivos.").then(() => setHoja(null))} />}
      >
        <FilasDato
          filas={[
            { concepto: "Rifa", valor: rifa.id },
            { concepto: "Boletos vendidos", valor: `${formatearCantidad(vendidos)} de ${formatearCantidad(rifa.boletos)}` },
            { concepto: "Recaudo", valor: formatearPesos(recaudo) },
            { concepto: "Se vende en", valor: lugar },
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
              derecha={g.comprobante ? <BotonIcono icono="descargar" etiqueta={`Descargar el comprobante: ${g.nombre}`} relleno onPress={() => (setHoja(null), void descargar({ clave: "comprobante_publicacion", rifaId: rifa.id }, `Comprobante descargado: ${g.nombre}.`))} /> : undefined}
            />
          ))}
        </Lista>
        {rifa.autorizacion ? null : <Nota>{FRASE_SIN_AUTORIZACION}</Nota>}
      </Hoja>

      {aleatorio ? null : <HojaComoSeElige visible={hoja === "como"} onCerrar={() => setHoja(null)} tamano={tamano} loteria={rifa.loteria} fecha={formatearFecha(rifa.fechaSorteo)} />}
    </Pantalla>
  );
}

// ---------------------------------------------------------------- Resumen

function Cuenta({ nombre, valor }: { nombre: string; valor: string }) {
  return (
    <View style={{ flex: 1 }} accessible accessibilityLabel={`${nombre}: ${valor}`}>
      <Tarjeta style={{ gap: espacio[1] }}>
        <Texto nivel="pieFuerte">{nombre}</Texto>
        <Texto nivel="h1" accessibilityRole="text" numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 30, lineHeight: 34 }}>
          {valor}
        </Texto>
      </Tarjeta>
    </View>
  );
}

// ---------------------------------------------------------------- Compradores

type Orden = "recientes" | "boletos";

const EN_LA_PESTANA = 5;
const TANDA = 50;

interface Personas {
  rifaId: string;
  /** Cuántas personas compraron en total. */
  total: number;
  vendidos: number;
  /** La lista del diseño; null con el servidor. */
  ejemplo: CompradorPanel[] | null;
}

/** Las personas que compraron, ya ordenadas y filtradas. Con el servidor se vuelve a pedir cuando cambian las ventas. */
function usePersonas({ rifaId, total, vendidos, ejemplo }: Personas, orden: Orden, alias: string, cuantos: number) {
  const carga = useCarga(async (repo) => {
    if (ejemplo) return null;
    const r = await repo.listarCompradores(rifaId, { orden, alias, cuantos });
    return {
      total: r.total,
      lista: r.items.map<CompradorPanel>((c) => ({
        clave: c.clave,
        alias: c.alias,
        ...(c.foto ? { foto: c.foto } : {}),
        boletos: c.boletos,
        hora: formatearHora(c.ultimaCompra),
        cuando: `${formatearFecha(c.ultimaCompra)} · ${formatearHora(c.ultimaCompra)}`,
        ...(c.numero !== undefined ? { numero: c.numero } : {}),
      })),
    };
  }, [rifaId, total, vendidos, orden, alias, cuantos]);
  const ultimos = useUltimos(carga.datos);
  if (ejemplo) {
    const lista = ejemplo.filter((c) => c.alias.includes(alias.trim().toLowerCase()));
    return { lista: orden === "boletos" ? [...lista].sort((a, b) => b.boletos - a.boletos) : lista, total: alias.trim() ? lista.length : total, error: false, reintentar: carga.reintentar };
  }
  return { lista: ultimos?.lista ?? null, total: ultimos?.total ?? total, error: carga.estado === "error", reintentar: carga.reintentar };
}

function FilaComprador({ c }: { c: CompradorPanel }) {
  const boletos = boletosTexto(c.boletos);
  return (
    <View accessible accessibilityLabel={`${c.alias}. ${boletos}, ${c.cuando ?? `hoy a las ${c.hora}`}${c.numero !== undefined ? `. Boleto ${formatearBoleto(c.numero)}` : ""}`}>
      <Fila izquierda={<Avatar nombre={c.alias} imagen={c.foto} persona tamano={44} />} titulo={c.alias} detalle={c.cuando ?? `Hoy, ${c.hora}`} derecha={<Texto nivel="dato">{boletos}</Texto>} />
    </View>
  );
}

function ListaPersonas({ lista, error, reintentar }: { lista: CompradorPanel[] | null; error: boolean; reintentar: () => void }) {
  if (error && !lista) return <ErrorCarga titulo="No pudimos cargar tus compradores" mensaje="Revisa tu conexión e intenta de nuevo." onReintentar={reintentar} />;
  if (!lista) {
    return (
      <View accessible accessibilityLabel="Cargando tus compradores" style={{ gap: espacio[3] }}>
        {[0, 1, 2].map((i) => (
          <Esqueleto key={i} alto={52} />
        ))}
      </View>
    );
  }
  return (
    <Grupo>
      {lista.map((c) => (
        <FilaComprador key={c.clave} c={c} />
      ))}
    </Grupo>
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

function Compradores({ personas, onCopiar, onTodos }: { personas: Personas; onCopiar: () => void; onTodos: () => void }) {
  const [orden, setOrden] = useState<Orden>("recientes");
  const { total } = personas;
  const { lista, error, reintentar } = usePersonas(personas, orden, "", EN_LA_PESTANA);
  if (total === 0) {
    return <Vacio icono="usuarios" titulo="Aún no tienes compradores" texto="Cuando alguien compre, lo ves aquí al instante." accion={<Boton texto="Copiar el enlace" icono="copiar" bloque onPress={onCopiar} />} />;
  }
  return (
    <View style={{ gap: espacio[3] }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 10, marginTop: espacio[1] }} accessible accessibilityLabel={`${formatearCantidad(total)} ${total === 1 ? "comprador" : "compradores"}`}>
        <Texto nivel="display" accessibilityRole="text" style={{ fontSize: 44, lineHeight: 48 }}>
          {formatearCantidad(total)}
        </Texto>
        <Texto nivel="pieFuerte" style={{ fontSize: 15 }}>
          {total === 1 ? "comprador" : "compradores"}
        </Texto>
      </View>
      <Texto nivel="pie" tono="secundario">
        Ves su alias, no su nombre ni su teléfono. Solo conocerás los datos completos de quien gane, para entregarle el premio.
      </Texto>
      {lista?.length === 0 ? null : (
        <>
          <ChipsOrden orden={orden} onCambiar={setOrden} />
          <ListaPersonas lista={lista} error={error} reintentar={reintentar} />
        </>
      )}
      <Boton texto={`Ver los ${formatearCantidad(total)}`} etiqueta={`Ver los ${formatearCantidad(total)} compradores`} variante="secundario" bloque onPress={onTodos} />
    </View>
  );
}

function TodosLosCompradores({ personas, atras }: { personas: Personas; atras: () => void }) {
  const [filtro, setFiltro] = useState("");
  const [buscado, setBuscado] = useState("");
  const [orden, setOrden] = useState<Orden>("recientes");
  const [cuantos, setCuantos] = useState(TANDA);
  useAtras(true, atras);
  // Se busca al dejar de escribir.
  useEffect(() => {
    const t = setTimeout(() => {
      setBuscado(filtro.trim());
      setCuantos(TANDA);
    }, 300);
    return () => clearTimeout(t);
  }, [filtro]);
  const { lista, total, error, reintentar } = usePersonas(personas, orden, buscado, cuantos);
  return (
    <Pantalla cabecera={{ titulo: "Compradores", atras }} contenidoStyle={{ gap: 14 }}>
      <Buscador valor={filtro} alCambiar={setFiltro} etiqueta="Buscar por alias" />
      <ChipsOrden orden={orden} onCambiar={setOrden} />
      {lista ? (
        <Texto nivel="pie" tono="secundario" accessibilityLiveRegion="polite">
          {formatearCantidad(lista.length)} de {formatearCantidad(total)}
        </Texto>
      ) : null}
      {lista?.length === 0 ? <Texto>No encontramos a nadie con ese alias.</Texto> : <ListaPersonas lista={lista} error={error} reintentar={reintentar} />}
      {lista && !personas.ejemplo && lista.length < total ? <Boton texto="Ver más" variante="secundario" bloque onPress={() => setCuantos((n) => n + TANDA)} /> : null}
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  entre: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: espacio[3] },
  pieBloque: { marginTop: espacio[3], paddingTop: espacio[3], borderTopWidth: 1, borderTopColor: temas.pino.borde },
});
