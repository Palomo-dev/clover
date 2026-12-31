/**
 * R12 · Resumen y pagos. Revisa la rifa (con «Editar» por bloque), desglose de lo que se paga
 * ahora (porcentajes de las reglas con su origen), medio de pago, casillas y pago en la hoja de
 * la pasarela SIMULADA: la app nunca ve datos de banco ni de tarjeta. Al aprobarse, llama a
 * `repo.pagarYEnviar` y muestra «Tu rifa está en revisión». El cierre de ventas es el que da la API
 * para la fecha elegida (A-01) y el desglose suma gastos de administración y timbre si las reglas los traen (A-21).
 *
 * TR1: el bloque «Sorteo» dice cómo se elige al ganador. Con número aleatorio muestra fecha, hora y «Número aleatorio
 * en vivo» (sin lotería) y valida el día y la hora con las mismas reglas que R9.
 *
 * Si falta algo del borrador, el resumen lo dice arriba y el botón lleva a completarlo. El pago pendiente, el rechazado
 * y el que quedó sin respuesta tienen su propia pantalla; en este último se revisa el estado antes de volver a pagar.
 *
 * Variantes: listo, hoja-pago, pasarela, pagando, enviado, pendiente, rechazado, sin-respuesta, sin-cupo,
 * fecha-invalida, faltan, detalle, reglamento, poliza-propia, sin-marcar, aleatorio.
 */
import { router } from "expo-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ModalCapa } from "@clover/ui-movil";
import { Animated, Easing, Share, StyleSheet, View, type ScrollViewInstance } from "react-native";
import {
  ErrorRepositorio,
  buscarTamano,
  conArticulo,
  deEse,
  errorMinimo,
  faltaEnPremio,
  maximoMinimo,
  nombreCorto,
  papelesListos,
  plazosDe,
  porCompra,
  quienesCompran,
  textoLugar,
  topesCombo,
  topesMinima,
  unir,
  capitalizar,
  cifrasEnPalabras,
  cifrasGanadoras,
  formatearBoleto,
  formatearCantidad,
  formatearFecha,
  formatearFechaConDia,
  formatearPesos,
  formatearPorcentaje,
  loteria as datosLoteria,
  mesEnPalabras,
  primeraFechaPosible,
  type BorradorRifa,
  type ReglasRifa,
  type Rifa,
  type TamanoRifa,
} from "@clover/datos-rifadores";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useBorrador } from "@/estado/borrador";
import {
  Bloque,
  Boton,
  CajaIcono,
  Cargando,
  Casilla,
  DockConCifra,
  Enlace,
  Fila,
  Hoja,
  Icono,
  Lista,
  Logo,
  MiniaturaDePremio,
  MiniaturaPremio,
  Pantalla,
  ProveedorTema,
  Segmentado,
  Tarjeta,
  Texto,
  TituloGrande,
  type NombreIcono,
} from "@/locales";
import { claro, color, espacio, margen } from "@/tema";
import { reiniciarF5, useDatosF5, cambiarF5 } from "@/flujos/f5/almacen";
import {
  Encabezado,
  ErrorCampo,
  FilaDesglose,
  FilaPago,
  HojaOpciones,
  MarcoPaso,
  Nota,
  sinCortar,
  useAvisoBreve,
  useIrAError,
  useSalirAsistente,
} from "@/flujos/f5/componentes";
import { diasAntesDelSorteo, textoCierreVentas, useCierreBorrador } from "@/flujos/f5/coljuegos";
import { SIN_PAGO_PREVIO, filasPagoR12 } from "@/flujos/f5/cuentas";
import { COMPROBANTE, MEDIOS_PAGO, MESES_VIGENCIA_POLIZA, horaLocal, soloNumero, sumarMeses, type MedioPago } from "@/flujos/f5/datos";
import { diaHoraValidos } from "@/flujos/f5/tipo-sorteo";
import { pasosDe, rutaPaso, type ClavePaso } from "@/flujos/f5/pasos";
import { comboEjemplo } from "@/flujos/combo/ejemplo";
import { MosaicoCombo } from "@/flujos/combo/piezas";
import { useBajar } from "@/datos/documentos";
import { useParametrosF5, useSembrar } from "@/flujos/f5/variante";

type Fase = "resumen" | "pasarela" | "pagando" | "enviado" | "pendiente" | "rechazado" | "sin-respuesta";
type Simulado = "aprobado" | "pendiente" | "rechazado";

const ICONO_MEDIO: Record<MedioPago, NombreIcono> = { PSE: "banco", "Tarjeta débito o crédito": "tarjeta", Nequi: "celular", Daviplata: "celular" };

interface Falta {
  titulo: string;
  paso: ClavePaso | "gastos";
  icono: NombreIcono;
}

/** Lo que falta en el borrador para poder enviarlo, en el orden de los pasos. Sin pago previo no se pide póliza. */
function loQueFalta(b: BorradorRifa, reglas: ReglasRifa): Falta[] {
  const faltan: Falta[] = [];
  const falta = (paso: Falta["paso"], icono: NombreIcono, titulo: string) => faltan.push({ paso, icono, titulo });
  const plan = b.combo;
  if (plan) {
    const { minimo } = topesCombo(reglas, plan);
    if (plan.premios.length < minimo) falta("premio", "premio", `Agrega al menos ${minimo} premios`);
    for (const p of plan.premios) {
      const que = faltaEnPremio(p);
      if (que) falta("premio", "premio", `Completa ${conArticulo(p)}: ${que}`);
    }
    if (!plan.gastos?.quienPaga) falta("gastos", "finanzas", "Elige quién paga los gastos");
  } else {
    if (!b.premio.nombre) falta("premio", "premio", "Escribe el nombre del premio");
    if (!b.premio.valor) falta("premio", "premio", "Escribe el valor del premio");
  }
  if (!b.boletos) falta("numeros", "boleto", "Elige cuántos boletos");
  if (!b.precio) falta("numeros", "boleto", "Escribe el precio del boleto");
  const minimo = b.compraMinima?.cantidad ?? 1;
  const topes = topesMinima(reglas);
  if (minimo > 1 && b.precio && maximoMinimo(b.precio, topes) >= 2 && errorMinimo(minimo, b.precio, topes)) falta("numeros", "boleto", "Cambia la compra mínima");
  if (!b.lugar) falta("donde", "ubicacion", "Elige dónde se vende");
  if (b.tipoSorteo !== "aleatorio" && !b.loteria) falta("sorteo", "fecha", "Elige la lotería");
  if (!b.fechaSorteo) falta("sorteo", "fecha", "Elige la fecha del sorteo");
  if (b.tipoSorteo === "aleatorio" && b.fechaSorteo && !b.horaSorteo) falta("sorteo", "fecha", "Escribe la hora del sorteo");
  if (plan) {
    for (const p of plan.premios) if (!papelesListos(p)) falta("evidencias", "documento", `Sube los papeles ${deEse(p)}`);
  } else {
    const pruebas = [
      ["factura", "factura", "Sube la factura"],
      ["serial", "documento", "Sube la foto del serial"],
      ["propiedad", "documento", "Sube la prueba de propiedad"],
    ] as const;
    for (const [id, icono, titulo] of pruebas) {
      const e = b.evidencias.find((x) => x.id === id);
      if (!e || e.estado === "Pendiente") falta("evidencias", icono, titulo);
    }
  }
  if (!b.poliza && !reglas.porcentajes.sinPagoPrevio) falta("garantia", "poliza", "Elige la póliza");
  return faltan;
}

const LUGAR_EJEMPLO: BorradorRifa["lugar"] = { tipo: "departamento", codigos: ["05"], lugares: [{ codigo: "05", nombre: "Antioquia", departamento: "Antioquia" }] };

export default function Resumen() {
  const { variante } = useParametrosF5();
  const repo = useRepositorio();
  const { borrador, reglas, hoy, guardar, guardando } = useBorrador();
  const cierreVentas = useCierreBorrador(borrador, guardando);
  const f5 = useDatosF5();
  const inicio = useCarga((r) => r.obtenerInicio(), []);
  const cuenta = useCarga((r) => r.obtenerRifador(), []);
  const aviso = useAvisoBreve();
  const descarga = useBajar();
  const { salir, dialogo } = useSalirAsistente();
  const scroll = useRef<ScrollViewInstance | null>(null);
  const { registrar, irA } = useIrAError(scroll);
  const [fase, setFase] = useState<Fase>("resumen");
  const [casillas, setCasillas] = useState({ veraz: false, reglamento: false });
  const [erroresCasillas, setErroresCasillas] = useState(false);
  const [detalle, setDetalle] = useState(variante === "detalle");
  const [hoja, setHoja] = useState<null | "medio" | "reglamento" | "terminos">(null);
  const [medioElegido, setMedioElegido] = useState<MedioPago>("PSE");
  const [revisando, setRevisando] = useState(false);
  const [sinCupoForzado, setSinCupoForzado] = useState(false);
  const [fechaInvalidaForzada, setFechaInvalidaForzada] = useState(false);
  const [enviado, setEnviado] = useState<{ rifa: Rifa | null; hora: string; medio: MedioPago; total: string; sinPago?: boolean } | null>(null);
  /** Envío sin pago que no pasó: el mensaje del servidor. */
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null);

  useSembrar(variante, ({ reglas: r, ejemplo }) => {
    ejemplo(variante?.startsWith("combo") ? { ...comboEjemplo("listo"), loteria: "medellin" } : { lugar: LUGAR_EJEMPLO });
    const marcar = () => setCasillas({ veraz: true, reglamento: true });
    switch (variante) {
      case "hoja-pago":
        marcar();
        return setHoja("medio");
      case "reglamento":
        marcar();
        return setHoja("reglamento");
      case "enviado":
        setEnviado({ rifa: null, hora: "11:07", medio: "PSE", total: filasPagoR12({ boletos: 1000, precio: 80_000, valorPremio: 32_000_000, polizaPropia: false, reglas: r }).total });
        return setFase("enviado");
      case "pasarela":
      case "pagando":
      case "pendiente":
      case "rechazado":
      case "sin-respuesta":
        marcar();
        return setFase(variante);
      case "sin-cupo":
        marcar();
        return setSinCupoForzado(true);
      case "fecha-invalida":
        marcar();
        return setFechaInvalidaForzada(true);
      case "faltan":
        return ejemplo({ fechaSorteo: undefined, evidencias: [], lugar: LUGAR_EJEMPLO });
      case "poliza-propia":
        ejemplo({ lugar: LUGAR_EJEMPLO, poliza: { modo: "propia", numero: "000000", valorAsegurado: 32_000_000, costo: 0, vigente: true } });
        cambiarF5({ polizaPropia: { aseguradora: "Aseguradora (marcador)", numero: "000000", vigenteHasta: "2027-05-15" }, cotizacionElegida: false });
        return marcar();
      case "sin-marcar":
        setCasillas({ veraz: true, reglamento: false });
        return setErroresCasillas(true);
      case "aleatorio":
        ejemplo({ lugar: LUGAR_EJEMPLO, tipoSorteo: "aleatorio", loteria: undefined, fechaSorteo: "2027-02-05", horaSorteo: "20:00" });
        return marcar();
      default:
        return marcar();
    }
  });

  // Va antes de la carga: al enviarse, el borrador ya no existe.
  if (fase === "enviado" && enviado) return <Enviado hoy={hoy} {...enviado} />;

  if (!borrador || !reglas) {
    return (
      <MarcoPaso paso="resumen" scrollRef={scroll}>
        <Cargando />
      </MarcoPaso>
    );
  }

  /** «Verificada por Clover»: se envía a revisión sin pagar nada y sin póliza. */
  const sinPago = reglas.porcentajes.sinPagoPrevio === true;
  const p = borrador.premio;
  const boletos = borrador.boletos ?? 0;
  const precio = borrador.precio ?? 0;
  const valor = p.valor ?? 0;
  const propia = borrador.poliza?.modo === "propia";
  const pago = filasPagoR12({ boletos, precio, valorPremio: valor, polizaPropia: propia, reglas });
  const tamano = buscarTamano(boletos, reglas.tamanos);
  const lot = borrador.loteria ? datosLoteria(borrador.loteria) : null;
  const fecha = borrador.fechaSorteo;
  // A-16: los días mínimos se cuentan desde la solicitud de autorización; se suma la revisión esperada, como en R9.
  const diasSorteo = diasAntesDelSorteo(reglas);
  const aleatorio = borrador.tipoSorteo === "aleatorio";
  const limitesAleatorio = {
    hoy,
    dias: diasSorteo,
    minimos: reglas.diasMinimosSorteo,
    desde: reglas.sorteoAleatorio?.horaDesde,
    hasta: reglas.sorteoAleatorio?.horaHasta,
  };
  const fechaValida =
    (aleatorio
      ? diaHoraValidos(borrador, limitesAleatorio)
      : Boolean(fecha && borrador.loteria && fecha >= primeraFechaPosible(hoy, diasSorteo))) && !fechaInvalidaForzada;
  // A-01: el cierre lo da la API para la fecha elegida; la app no lo calcula.
  const cierre = aleatorio
    ? textoCierreVentas(reglas, { cierre: borrador.cierreVentas ?? null, fechaSorteo: fecha, horaSorteo: borrador.horaSorteo })
    : textoCierreVentas(reglas, { cierre: cierreVentas, fechaSorteo: fecha, horaSorteo: lot?.hora });
  const evidenciasListas = borrador.evidencias.filter((e) => e.estado !== "Pendiente").length;
  const mes = mesEnPalabras(hoy);
  const cupo = inicio.datos?.cupo;
  const sinCupo = sinCupoForzado || Boolean(cupo && cupo.usadas >= cupo.maximo);
  const proxima = cupo?.proximaFecha ?? "2026-12-01";
  const nombreRifador = cuenta.datos?.nombre ?? "tu empresa";
  /** «… a nombre de Motos del Valle S.A.S.» sin doble punto final. */
  const conPunto = nombreRifador.endsWith(".") ? nombreRifador : `${nombreRifador}.`;
  const hastaPoliza = propia && f5.polizaPropia.vigenteHasta ? formatearFecha(f5.polizaPropia.vigenteHasta) : fecha ? formatearFecha(sumarMeses(fecha, MESES_VIGENCIA_POLIZA)) : null;
  const marcadas = casillas.veraz && casillas.reglamento;
  const faltan = loQueFalta(borrador, reglas);
  const cumpleMinimo = pago.r.cumplePremioMinimo;
  const minimo = formatearPorcentaje(reglas.porcentajes.premioMinimo.valor);
  /** Sin cupo o con la fecha vencida no se puede pagar: se deja solo lo que ayuda a resolverlo. */
  const estado = sinCupo ? "sin-cupo" : faltan.length > 0 ? "faltan" : !fechaValida ? "fecha" : !cumpleMinimo ? "minimo" : "listo";
  const corto = estado === "sin-cupo" || estado === "fecha";

  const plan = borrador.combo;
  const pasos = pasosDe({ combo: Boolean(plan), sinPago });
  /** «Paso 3 de 7 · Dónde se vende». Los gastos son parte del paso 2. */
  const nombrePaso = (paso: Falta["paso"]) => {
    const i = pasos.findIndex((x) => x.clave === (paso === "gastos" ? "numeros" : paso));
    return `Paso ${i + 1} · ${paso === "gastos" ? "Gastos" : paso === "premio" && plan ? "Combo" : (pasos[i]?.nombre ?? "")}`;
  };
  const editar = (paso: Falta["paso"]) => router.push({ pathname: paso === "gastos" ? "/crear-rifa/gastos" : rutaPaso(paso), params: { desde: "resumen" } });
  const conMinimo = (borrador.compraMinima?.cantidad ?? 1) > 1 && precio && maximoMinimo(precio, topesMinima(reglas)) >= 2 ? (borrador.compraMinima?.cantidad ?? 1) : 1;
  const largos = plan?.premios.filter((x) => x.tipo === "vivienda") ?? [];

  const pagar = () => {
    if (!marcadas) {
      setErroresCasillas(true);
      irA("casillas");
      return;
    }
    if (sinPago) void enviarSinPago();
    else setFase("pasarela");
  };

  const enviarSinPago = async () => {
    setRevisando(true);
    setErrorEnvio(null);
    try {
      await guardar();
      const r = await repo.pagarYEnviar(borrador.id);
      setEnviado({ rifa: r.rifa, hora: horaLocal(), medio: f5.medioPago, total: pago.total, sinPago: true });
      setFase("enviado");
    } catch (e) {
      if (e instanceof ErrorRepositorio && e.codigo === "sin-cupo") setSinCupoForzado(true);
      else setErrorEnvio(e instanceof ErrorRepositorio && e.codigo !== "red" ? e.message : "No pudimos enviarla. Tu rifa sigue guardada: revisa tu conexión e intenta de nuevo.");
    } finally {
      setRevisando(false);
    }
  };

  const confirmar = async (simulado: Simulado) => {
    setFase("pagando");
    if (simulado !== "aprobado") {
      setTimeout(() => setFase(simulado), 1500);
      return;
    }
    try {
      await guardar();
      const r = await repo.pagarYEnviar(borrador.id);
      setEnviado({ rifa: r.rifa, hora: horaLocal(), medio: f5.medioPago, total: pago.total });
      setFase("enviado");
    } catch (e) {
      if (e instanceof ErrorRepositorio && e.codigo === "sin-cupo") {
        setSinCupoForzado(true);
        setFase("resumen");
      } else {
        // Si se cayó la conexión, el pago pudo haber pasado: no se ofrece pagar otra vez sin revisar.
        setFase(e instanceof ErrorRepositorio && e.codigo === "red" ? "sin-respuesta" : "rechazado");
      }
    }
  };

  /** Pregunta por la rifa: si ya salió de borrador, el pago entró. */
  const revisarPago = async () => {
    setRevisando(true);
    try {
      const r = await repo.obtenerRifa(borrador.id);
      if (r.estado !== "Borrador") {
        setEnviado({ rifa: r, hora: horaLocal(), medio: f5.medioPago, total: pago.total });
        setFase("enviado");
        return;
      }
      aviso.mostrar("Tu banco aún no confirma el pago. Te avisamos apenas llegue.");
    } catch (e) {
      aviso.mostrar(e instanceof ErrorRepositorio && e.codigo === "red" ? "No pudimos revisar el pago. Revisa tu conexión e intenta de nuevo." : "Tu banco aún no confirma el pago. Te avisamos apenas llegue.");
    } finally {
      setRevisando(false);
    }
  };

  if (fase === "pendiente") {
    return (
      <PantallaPago
        onCerrar={() => void salir()}
        encima={
          <>
            {aviso.nodo}
            {dialogo}
          </>
        }
        accion={
          <>
            <Boton texto="Revisar el estado del pago" bloque cargando={revisando} onPress={() => void revisarPago()} />
            <Boton texto="Volver al inicio" variante="secundario" bloque onPress={() => void salir()} />
          </>
        }
        titulo="Tu banco está confirmando el pago"
        detalle="Puede tardar hasta 20 minutos. No tienes que pagar otra vez."
      >
        <TarjetaPago>
          <FilaPago etiqueta="Valor" valor={pago.total} grande />
          <FilaPago etiqueta="Estado" valor="Pendiente" />
          <FilaPago etiqueta="Medio" valor={f5.medioPago} linea={false} />
        </TarjetaPago>
        <Texto nivel="pie" tono="secundario">
          Apenas se confirme, enviamos tu rifa a revisión y te avisamos.
        </Texto>
      </PantallaPago>
    );
  }

  if (fase === "rechazado") {
    return (
      <PantallaPago
        onCerrar={() => setFase("resumen")}
        encima={aviso.nodo}
        accion={
          <>
            <Boton texto="Intentar de nuevo" variante="compra" bloque onPress={() => setFase("pasarela")} />
            <Boton
              texto="Cambiar medio de pago"
              variante="secundario"
              bloque
              onPress={() => {
                setMedioElegido(f5.medioPago);
                setFase("resumen");
                setHoja("medio");
              }}
            />
          </>
        }
        caja={
          <CajaIcono icono="alerta" tamano="l" style={{ backgroundColor: claro.alertaSuave }}>
            <Icono nombre="alerta" tamano={32} color={claro.alertaTexto} />
          </CajaIcono>
        }
        titulo="Tu pago no se aprobó"
        detalle="Tu banco lo rechazó y no se hizo ningún cobro. Tu rifa sigue guardada."
      >
        <TarjetaPago>
          <FilaPago etiqueta="Valor" valor={pago.total} />
          <FilaPago etiqueta="Medio" valor={f5.medioPago} linea={false} />
        </TarjetaPago>
      </PantallaPago>
    );
  }

  if (fase === "sin-respuesta") {
    return (
      <PantallaPago
        onCerrar={() => void salir()}
        encima={
          <>
            {aviso.nodo}
            {dialogo}
          </>
        }
        accion={
          <>
            <Boton texto="Revisar el estado del pago" bloque cargando={revisando} onPress={() => void revisarPago()} />
            <Boton texto="Escribir a soporte" variante="secundario" bloque onPress={() => router.push("/mensajes")} />
          </>
        }
        caja={<CajaIcono icono="sin-red" tamano="l" />}
        titulo={"No sabemos si tu\u00A0pago\u00A0pasó"}
        detalle="Revisa el estado antes de intentar de nuevo, para que no pagues dos veces."
      >
        <TarjetaPago>
          <FilaPago etiqueta="Valor" valor={pago.total} />
          <FilaPago etiqueta="Medio" valor={f5.medioPago} linea={false} />
        </TarjetaPago>
      </PantallaPago>
    );
  }

  const primera = faltan[0];
  const barra =
    estado === "sin-cupo" ? (
      <Boton texto="Guardar y salir" bloque onPress={() => void salir()} />
    ) : estado === "faltan" && primera ? (
      <Boton texto="Completar lo que falta" variante="compra" bloque onPress={() => editar(primera.paso)} />
    ) : estado === "fecha" ? (
      <Boton texto="Elegir otra fecha" variante="compra" bloque onPress={() => editar("sorteo")} />
    ) : estado === "minimo" ? (
      <Boton texto="Ajustar números y precio" variante="compra" bloque onPress={() => editar("numeros")} />
    ) : sinPago ? (
      <Boton texto="Enviar a revisión" variante="compra" bloque cargando={revisando} onPress={pagar} />
    ) : (
      <DockConCifra cifra={sinCortar(pago.total)} detalle="Total a pagar">
        <Boton texto="Pagar y enviar" variante="compra" onPress={pagar} />
      </DockConCifra>
    );

  const cifras = tamano ? cifrasEnPalabras(cifrasGanadoras(tamano)) : "";
  const ganador = tamano ? (aleatorio ? `Últimas ${cifras} cifras del número al azar` : ganadorCorto(tamano)) : null;
  const hora = aleatorio ? borrador.horaSorteo : lot?.hora;
  const diaSorteo = fecha ? `${capitalizar(formatearFechaConDia(fecha))}${hora ? ` · ${hora}` : ""}` : "Sin fecha";
  const textoSinVender = aleatorio
    ? "Si el número cae en un boleto sin vender, eliges una nueva fecha y Clover la aprueba."
    : "Si el número cae en un boleto sin vender, no hay ganador en ese intento: se sortea de nuevo entre los boletos vendidos.";

  return (
    <MarcoPaso
      paso="resumen"
      barra={barra}
      scrollRef={scroll}
      encima={
        <>
          {aviso.nodo}
          {dialogo}
        </>
      }
    >
      <Encabezado titulo={sinPago ? "Revisa y envía" : "Revisa y paga"} bajada={sinPago ? "El equipo de Clover la revisa y te avisa." : "Al pagar, la enviamos a revisión."} />

      {errorEnvio ? <TarjetaAviso icono="alerta" error titulo="No pudimos enviarla" texto={errorEnvio} /> : null}

      {estado === "sin-cupo" ? (
        <TarjetaAviso icono="fecha" titulo={`Ya creaste ${reglas.rifasPorMes} rifas en ${mes}`} texto={`Puedes enviarla desde el ${formatearFecha(proxima)}. Queda guardada, lista para ese día.`} />
      ) : null}
      {estado === "fecha" ? <TarjetaAviso icono="fecha" error titulo="La fecha del sorteo ya está muy cerca" texto="Necesitamos tiempo para revisar tu rifa. Elige otra." /> : null}
      {estado === "minimo" ? (
        <TarjetaAviso icono="alerta" error titulo={plan ? `Los premios no llegan al mínimo del ${minimo}` : `El premio no llega al mínimo del ${minimo}`} texto={plan ? "Baja el precio o la cantidad de boletos, o agrega otro premio." : "Baja el precio o la cantidad de boletos, o cambia el valor del premio."} />
      ) : null}
      {estado === "faltan" ? (
        <Tarjeta style={{ gap: espacio[1], padding: 18 }}>
          <Texto nivel="h2">{faltan.length === 1 ? "Te falta una cosa para enviarla" : `Te faltan ${faltan.length} cosas para enviarla`}</Texto>
          <Lista suelta>
            {faltan.map((f) => (
              <Fila key={f.titulo} icono={f.icono} titulo={f.titulo} detalle={nombrePaso(f.paso)} onPress={() => editar(f.paso)} />
            ))}
          </Lista>
        </Tarjeta>
      ) : null}

      {estado !== "sin-cupo" && sinPago ? (
        <Bloque tono="menta" style={{ padding: 20, gap: 6 }}>
          <Texto nivel="h2" tono="verde" accessibilityRole="header">
            No pagas nada por adelantado
          </Texto>
          <Texto nivel="pieFuerte" tono="verde">
            {SIN_PAGO_PREVIO.replace("No pagas nada por adelantado. ", "")}
          </Texto>
        </Bloque>
      ) : null}
      {estado !== "sin-cupo" && !sinPago ? (
        <Bloque tono="menta" style={{ padding: 20, gap: 6 }}>
          <Texto nivel="pieFuerte" tono="verde">
            Pagas ahora
          </Texto>
          <Texto nivel="display" tono="verde" numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 44, lineHeight: 48 }}>
            {sinCortar(pago.total)}
          </Texto>
          <Texto nivel="pieFuerte" tono="verde">
            {propia ? "Derechos y comisión de Clover" : "Derechos, comisión de Clover y póliza"}
          </Texto>
          <Enlace onPress={() => setDetalle((v) => !v)}>{detalle ? "Ocultar el detalle" : "Ver el detalle"}</Enlace>
          {detalle ? (
            <ProveedorTema nombre="claro">
              <Tarjeta style={{ marginTop: espacio[2] }}>
                <FilaDesglose fila={{ concepto: "Total emitido", base: `${formatearCantidad(boletos)} boletos × ${formatearPesos(precio)}`, valor: formatearPesos(pago.r.totalEmitido) }} />
                {pago.filas.map((f) => (
                  <FilaDesglose key={f.concepto} fila={f} conOrigen />
                ))}
                <FilaDesglose fila={{ concepto: "Total a pagar", valor: pago.total, total: true }} />
                <Texto nivel="rotulo" tono="secundario">
                  Porcentajes de ejemplo. Los valores finales los confirma Clover.
                </Texto>
              </Tarjeta>
            </ProveedorTema>
          ) : null}
        </Bloque>
      ) : null}

      <View style={{ gap: espacio[3] }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          {plan ? <MosaicoCombo premios={plan.premios} alto={72} style={{ width: 72 }} /> : f5.fotos[0]?.uri ? <MiniaturaPremio lado={72} categoria={p.categoria} imagen={f5.fotos[0].uri} /> : <MiniaturaDePremio lado={72} premio={p} />}
          <View style={{ flex: 1, gap: 2 }}>
            <Texto nivel="h3" accessibilityRole="text">
              {p.nombre ?? "Sin nombre"}
            </Texto>
            <Texto nivel="pie" tono="secundario">
              {sinCortar(plan ? `${plan.premios.length} ${plan.premios.length === 1 ? "premio" : "premios"} por ${formatearPesos(plan.suma)}` : `Premio de ${formatearPesos(valor)}`)}
            </Texto>
            {plan ? null : (
              <Texto nivel="pie" tono="secundario">
                {p.fotos ?? 0} {p.fotos === 1 ? "foto" : "fotos"}
                {p.tieneVideo ? " y 1 video" : ""}
              </Texto>
            )}
          </View>
          <Editar que="premio" onPress={() => editar("premio")} />
        </View>

        <Lista>
          <Dato etiqueta="Números y precio" valor={sinCortar(`${formatearCantidad(boletos)} boletos a ${formatearPesos(precio)}`)} onEditar={() => editar("numeros")}>
            <Linea>{sinCortar(`Total emitido ${formatearPesos(pago.r.totalEmitido)}`)}</Linea>
            {tamano ? <Linea>{`Del ${formatearBoleto(0, tamano.cifras)} al ${formatearBoleto(boletos - 1, tamano.cifras)}`}</Linea> : null}
            {conMinimo > 1 ? <Linea>{sinCortar(`Desde ${formatearCantidad(conMinimo)} boletos · ${porCompra(conMinimo, precio)}`)}</Linea> : null}
            {cumpleMinimo ? <Linea>{plan ? `Los premios cumplen el mínimo del ${minimo}` : `El premio cumple el mínimo del ${minimo}`}</Linea> : <ErrorCampo texto={plan ? `Los premios no cumplen el mínimo del ${minimo}.` : `El premio no cumple el mínimo del ${minimo}.`} />}
          </Dato>
          <Dato etiqueta="Dónde se vende" valor={borrador.lugar ? textoLugar(borrador.lugar) : "Sin elegir"} onEditar={() => editar("donde")} />
          <Dato etiqueta="Sorteo" valor={diaSorteo} onEditar={() => editar("sorteo")}>
            <Linea>{aleatorio ? "Número al azar en vivo" : (lot?.nombre ?? "Sin lotería")}</Linea>
            {ganador ? <Linea>{ganador}</Linea> : null}
            {fecha ? <Linea>{cierre.valor ? `Ventas hasta el ${cierre.valor}` : cierre.detalle}</Linea> : null}
          </Dato>
          {plan ? <Dato etiqueta="Gastos e impuesto" valor={plan.gastos?.quienPaga ? (plan.gastos.quienPaga === "rifador" ? "Los pagas tú" : "Los paga quien gane") : "Sin elegir"} onEditar={() => editar("gastos")} /> : null}
          {plan ? <Dato etiqueta="Papeles" valor={`${plan.premios.filter(papelesListos).length} de ${plan.premios.length} premios con todo listo`} onEditar={() => editar("evidencias")} /> : null}
          {plan?.premios.length ? (
            <Dato etiqueta="Entrega" valor={plazosDe(plan.premios)} onEditar={() => editar("garantia")}>
              {largos[0] ? <Linea>{`${largos.length > 1 ? "Las viviendas tardan" : `${conArticulo(largos[0]).replace(/^./, (c) => c.toUpperCase())} tarda`} más por la escritura`}</Linea> : null}
            </Dato>
          ) : null}
          {plan ? null : (
            <Dato etiqueta="Evidencias" valor={`${evidenciasListas} de 3 pruebas listas`} onEditar={() => editar("evidencias")} />
          )}
          {sinPago ? null : <Dato
            etiqueta="Póliza"
            valor={!borrador.poliza ? "Sin elegir" : propia ? `Póliza propia · ${f5.polizaPropia.aseguradora || "Aseguradora"}` : "Aseguradora aliada"}
            onEditar={() => editar("garantia")}
          >
            {borrador.poliza ? (
              <Linea>
                {sinCortar(`Cubre ${formatearPesos(borrador.poliza.valorAsegurado ?? valor)}${hastaPoliza ? ` hasta el ${hastaPoliza}` : ""}`)}
              </Linea>
            ) : null}
          </Dato>}
        </Lista>
      </View>

      {sinPago ? null : <View style={{ gap: espacio[3] }}>
        <Texto nivel="h2" accessibilityRole="header">
          Medio de pago
        </Texto>
        <Lista>
          <Fila
            icono={ICONO_MEDIO[f5.medioPago]}
            titulo={f5.medioPago}
            detalle={`A nombre de ${nombreRifador}`}
            etiqueta={`Medio de pago: ${f5.medioPago}. Cambiar`}
            onPress={() => {
              setMedioElegido(f5.medioPago);
              setHoja("medio");
            }}
          />
        </Lista>
        {corto ? null : (
          <>
            <Texto nivel="pie" tono="secundario">
              {pago.notaAjuste} Si Clover no aprueba la rifa, te devolvemos los derechos y la comisión.
            </Texto>
            {aleatorio ? (
              <Texto nivel="pie" tono="secundario">
                {textoSinVender}
              </Texto>
            ) : null}
          </>
        )}
      </View>}

      {corto ? null : (
        <>
          <Nota texto="Esta rifa no tiene todavía autorización de operador. Clover revisa tu identidad y los papeles del premio. Los compradores verán «Verificada por Clover»." />

          <Lista>
            <Fila icono="documento" titulo="Reglamento de tu rifa" onPress={() => setHoja("reglamento")} />
            <Fila icono="documento" titulo="Términos para rifadores" onPress={() => setHoja("terminos")} />
          </Lista>

          <View onLayout={registrar("casillas")} style={{ gap: espacio[1] }}>
            <Casilla marcada={casillas.veraz} onCambiar={(v) => setCasillas((c) => ({ ...c, veraz: v }))}>
              {plan
                ? `Los ${plan.premios.length} premios ${largos.length ? "" : "son nuevos, "}están a nombre de ${conPunto.replace(/\.$/, "")} y no cambiarán después de publicar.`
                : `Confirmo que la información y los documentos son verdaderos, y que el premio es nuevo y está a nombre de ${conPunto}`}
            </Casilla>
            <Casilla marcada={casillas.reglamento} onCambiar={(v) => setCasillas((c) => ({ ...c, reglamento: v }))}>
              Leí y acepto el reglamento y los términos.
            </Casilla>
            {erroresCasillas && !marcadas ? <ErrorCampo texto="Marca las dos casillas para seguir." /> : null}
            <Texto nivel="pie" tono="secundario" style={{ marginTop: espacio[2] }}>
              {`Al enviarla, usas 1 de tus ${reglas.rifasPorMes} rifas de ${mes}.`}
            </Texto>
          </View>
        </>
      )}

      <HojaOpciones
        visible={hoja === "medio"}
        onCerrar={() => setHoja(null)}
        titulo="¿Cómo quieres pagar?"
        opciones={MEDIOS_PAGO.map((m) => ({ valor: m.valor, texto: m.valor, detalle: m.detalle, izquierda: <CajaIcono icono={ICONO_MEDIO[m.valor]} tamanoIcono={20} /> }))}
        elegida={medioElegido}
        onElegir={(o) => setMedioElegido(o.valor)}
        pie={
          <Texto nivel="pie" tono="secundario">
            Paga desde una cuenta o tarjeta a nombre de {conPunto} Clover no ve ni guarda los datos de tu banco.
          </Texto>
        }
        accion={
          <Boton
            texto={medioElegido === "Tarjeta débito o crédito" ? "Usar tarjeta" : `Usar ${medioElegido}`}
            bloque
            onPress={() => {
              cambiarF5({ medioPago: medioElegido });
              setHoja(null);
            }}
          />
        }
      />

      <Hoja visible={hoja === "reglamento"} onCerrar={() => setHoja(null)} titulo="Reglamento de tu rifa" accion={<Boton texto="Entendido" bloque onPress={() => setHoja(null)} />}>
        <Regla titulo="Quién rifa">{cuenta.datos?.nit ? `${nombreRifador}, NIT ${cuenta.datos.nit}.` : conPunto}</Regla>
        <Regla titulo="Qué se rifa">{p.nombre ? sinCortar(plan ? `${p.nombre}: ${unir(plan.premios.map((x) => x.nombre || nombreCorto(x)))}, por ${formatearPesos(valor)}. Todo para una sola persona.` : `${p.nombre}, premio nuevo de ${formatearPesos(valor)}.`) : "El premio que registres."}</Regla>
        <Regla titulo="Cómo se gana">
          {ganador && fecha ? `${ganador}${aleatorio ? "" : `, ${lot?.nombre ?? "lotería"}`}, el ${formatearFecha(fecha)}.` : "Con el número del sorteo que elijas."}
        </Regla>
        <Regla titulo="Si cae en un boleto sin vender">No hay ganador en ese intento. Se propone una nueva fecha y Clover la aprueba.</Regla>
        <Regla titulo="Quién puede jugar">{borrador.lugar ? `${quienesCompran(borrador.lugar)}, desde los 18 años.` : "Mayores de 18 años."}</Regla>
        {conMinimo > 1 ? <Regla titulo="Compra mínima">{sinCortar(`Cada compra es desde ${formatearCantidad(conMinimo)} boletos. Si quedan menos, se pueden llevar los que queden.`)}</Regla> : null}
      </Hoja>

      <Hoja visible={hoja === "terminos"} onCerrar={() => setHoja(null)} titulo="Términos para rifadores" accion={<Boton texto="Entendido" bloque onPress={() => setHoja(null)} />}>
        <View style={{ gap: espacio[3] }}>
          <Texto>Son las reglas de Clover para quien rifa: lo que revisamos, lo que cobramos y lo que pasa si no entregas.</Texto>
          <Boton variante="secundario" icono="descargar" texto="Descargar en PDF" cargando={descarga.bajando !== null} onPress={() => void descarga.bajar("terminos", () => repo.descargarDocumento({ clave: "terminos_rifadores" }))} style={{ alignSelf: "flex-start" }} />
          {descarga.fallo ? <ErrorCampo texto={descarga.fallo} /> : null}
        </View>
      </Hoja>

      <HojaPasarela
        visible={fase === "pasarela"}
        total={pago.total}
        medio={f5.medioPago}
        onCerrar={() => {
          setFase("resumen");
          aviso.mostrar("No completaste el pago. Tu rifa sigue guardada como borrador.", "info");
        }}
        onResultado={(r) => void confirmar(r)}
      />
      <Pagando visible={fase === "pagando"} total={pago.total} medio={f5.medioPago} onAtras={() => aviso.mostrar("Espera a que confirmemos tu pago.")} />
    </MarcoPaso>
  );
}

function ganadorCorto(t: TamanoRifa): string {
  const r = t.regla;
  if (r.tipo === "ultimas-cifras") return r.cifras >= t.cifras ? `Las ${cifrasEnPalabras(r.cifras)} cifras del premio mayor` : `Últimas ${cifrasEnPalabras(r.cifras)} cifras del premio mayor`;
  return `Última cifra de la serie y ${cifrasEnPalabras(r.cifrasNumero)} cifras del número del premio mayor`;
}

function Linea({ children }: { children: string }) {
  return (
    <Texto nivel="pie" tono="secundario">
      {children}
    </Texto>
  );
}

function Editar({ que, onPress }: { que: string; onPress: () => void }) {
  return (
    <View style={{ alignSelf: "center" }}>
      <Enlace etiqueta={`Editar ${que}`} onPress={onPress}>
        Editar
      </Enlace>
    </View>
  );
}

/** Fila del resumen: rótulo, dato y su detalle, con «Editar» a la derecha. */
function Dato({ etiqueta, valor, onEditar, children }: { etiqueta: string; valor: string; onEditar: () => void; children?: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: espacio[3], paddingVertical: espacio[3] }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Texto nivel="rotulo" tono="secundario">
          {etiqueta}
        </Texto>
        <Texto nivel="cuerpoFuerte">{valor}</Texto>
        {children}
      </View>
      <Enlace etiqueta={`Editar ${etiqueta.toLowerCase()}`} onPress={onEditar}>
        Editar
      </Enlace>
    </View>
  );
}

function TarjetaAviso({ icono, titulo, texto, error }: { icono: NombreIcono; titulo: string; texto: string; error?: boolean }) {
  return (
    <Tarjeta style={{ padding: 18, gap: espacio[3] }}>
      <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ gap: espacio[3] }}>
        <Icono nombre={icono} tamano={24} color={error ? claro.alertaTexto : claro.textoSecundario} />
        <View style={{ gap: 2 }}>
          <Texto nivel="h3">{titulo}</Texto>
          <Texto nivel="pie" tono="secundario">
            {texto}
          </Texto>
        </View>
      </View>
    </Tarjeta>
  );
}

function Regla({ titulo, children }: { titulo: string; children: string }) {
  return (
    <View style={{ gap: 2 }}>
      <Texto nivel="h3" accessibilityRole="text" style={{ fontSize: 16 }}>
        {titulo}
      </Texto>
      <Linea>{children}</Linea>
    </View>
  );
}

function TarjetaPago({ children }: { children: ReactNode }) {
  return <Tarjeta style={{ gap: 0, paddingTop: 2, paddingBottom: 6 }}>{children}</Tarjeta>;
}

/** Pantalla entera de un pago que no terminó: caja con ícono, título, frase, datos y dos salidas. */
function PantallaPago({ onCerrar, accion, encima, caja, titulo, detalle, children }: { onCerrar: () => void; accion: ReactNode; encima?: ReactNode; caja?: ReactNode; titulo: string; detalle: string; children: ReactNode }) {
  return (
    <Pantalla cabecera={{ titulo: "", cerrar: onCerrar }} accion={accion} encima={encima}>
      <View style={{ gap: 20 }} accessibilityLiveRegion="polite">
        {caja}
        <TituloGrande detalle={detalle}>{titulo}</TituloGrande>
      </View>
      {children}
    </Pantalla>
  );
}

/** Hoja del pago. La pasarela es simulada: se elige el resultado antes de «ir» al banco. */
function HojaPasarela({ visible, total, medio, onCerrar, onResultado }: { visible: boolean; total: string; medio: MedioPago; onCerrar: () => void; onResultado: (r: Simulado) => void }) {
  const [resultado, setResultado] = useState<Simulado>("aprobado");
  const app = medio === "Nequi" || medio === "Daviplata";
  const texto = app
    ? `Apruebas el pago en tu app de ${medio} y vuelves aquí.`
    : medio === "PSE"
      ? "Vas a salir a la página segura de tu banco y vuelves aquí."
      : "Escribes los datos en la página segura de la pasarela y vuelves aquí.";
  return (
    <Hoja
      visible={visible}
      onCerrar={onCerrar}
      titulo={sinCortar(`Paga ${total}`)}
      accion={
        <>
          <Boton texto={app ? `Abrir ${medio}` : medio === "PSE" ? "Ir a mi banco" : "Ir a pagar"} variante="compra" bloque onPress={() => onResultado(resultado)} />
          <Boton texto="Cancelar" variante="secundario" bloque onPress={onCerrar} />
        </>
      }
    >
      <Tarjeta variante="gris">
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <Icono nombre="candado" tamano={24} color={claro.textoSecundario} />
          <View style={{ flex: 1 }}>
            <Texto nivel="cuerpoFuerte">{medio}</Texto>
            <Texto nivel="pie" tono="secundario">
              {texto} Clover no ve estos datos.
            </Texto>
          </View>
        </View>
      </Tarjeta>
      <View style={{ gap: espacio[2] }}>
        <Texto nivel="pieFuerte">Resultado del pago</Texto>
        <Segmentado
          etiqueta="Resultado del pago de prueba"
          opciones={[
            { valor: "aprobado", texto: "Aprobado" },
            { valor: "pendiente", texto: "Pendiente" },
            { valor: "rechazado", texto: "Rechazado" },
          ]}
          valor={resultado}
          onCambiar={setResultado}
        />
        <Texto nivel="pie" tono="secundario">
          Pasarela de prueba: no cobra. Elige cómo quieres que responda.
        </Texto>
      </View>
    </Hoja>
  );
}

/** «Estamos confirmando tu pago»: pantalla negra con el símbolo girando 12° en bucle suave. */
function Pagando({ visible, total, medio, onAtras }: { visible: boolean; total: string; medio: MedioPago; onAtras: () => void }) {
  const [giro] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!visible) return;
    const bucle = Animated.loop(
      Animated.sequence([
        Animated.timing(giro, { toValue: 1, duration: 600, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(giro, { toValue: 0, duration: 600, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    bucle.start();
    return () => bucle.stop();
  }, [visible, giro]);
  const rotate = giro.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "12deg"] });
  return (
    <ModalCapa visible={visible} animationType="fade" onRequestClose={onAtras}>
      <View style={estilos.pagando} accessibilityLiveRegion="polite">
        <Animated.View style={{ transform: [{ rotate }] }}>
          <Logo variante="simbolo" negativo ancho={88} />
        </Animated.View>
        <View style={{ gap: espacio[3], alignItems: "center", maxWidth: 290 }}>
          <Texto nivel="h1" tono="sobreTinta" centrado accessibilityRole="header">
            {"Estamos confirmando tu\u00A0pago"}
          </Texto>
          <Texto tono="sobreTinta2" centrado>
            No cierres la app. Puede tardar unos segundos.
          </Texto>
        </View>
        <View style={{ alignItems: "center" }}>
          <Texto nivel="h1" tono="sobreTinta" centrado accessibilityRole="text">
            {sinCortar(total)}
          </Texto>
          <Texto nivel="pieFuerte" tono="sobreTinta2" centrado>
            {medio}
          </Texto>
        </View>
      </View>
    </ModalCapa>
  );
}

/** Pantalla de éxito: «Tu rifa está en revisión» con el comprobante. */
function Enviado({ hoy, hora, medio, total, rifa, sinPago }: { hoy: string; hora: string; medio: MedioPago; total: string; rifa: Rifa | null; sinPago?: boolean }) {
  const fecha = `${formatearFecha(hoy)} · ${hora}`;
  // El comprobante real llega con la rifa (API); con datos de ejemplo, el marcador del diseño.
  const comprobante = soloNumero(rifa?.comprobanteDerechos ?? COMPROBANTE);
  const ir = () => {
    reiniciarF5();
    router.replace({ pathname: "/rifa/[id]/revision", params: rifa ? { id: rifa.id } : { id: "RF-00142", variante: "en-revision" } });
  };
  return (
    <Pantalla
      cabecera={{
        titulo: "",
        cerrar: () => {
          reiniciarF5();
          router.replace("/inicio");
        },
      }}
      accion={
        <>
          <Boton texto="Ver cómo va la revisión" bloque onPress={ir} />
          {sinPago ? null : <Boton
            texto="Descargar comprobante"
            icono="descargar"
            variante="secundario"
            bloque
            onPress={() => void Share.share({ message: `Comprobante ${comprobante} · Valor ${total} · Fecha ${fecha} · Medio ${medio}` }).catch(() => undefined)}
          />}
        </>
      }
    >
      <View style={{ gap: espacio[3] }}>
        <Bloque tono="menta" style={{ padding: 20, gap: 22 }} accessibilityLiveRegion="polite">
          <CajaIcono icono="check" tamano="l" style={{ width: 64, height: 64, backgroundColor: color.lienzo }} />
          <View style={{ gap: espacio[2] }}>
            <Texto nivel="h1" tono="verde" accessibilityRole="header">
              {"Tu rifa está en\u00A0revisión"}
            </Texto>
            <Texto nivel="cuerpoFuerte" tono="verde">
              {sinPago ? "Revisamos el premio y las evidencias, y te avisamos aquí y por correo." : "Recibimos tu pago. Revisamos el premio, las evidencias y la póliza, y te avisamos aquí y por correo."}
            </Texto>
          </View>
        </Bloque>
        {sinPago ? null : <TarjetaPago>
          <FilaPago etiqueta="Pagaste" valor={total} grande />
          <FilaPago etiqueta="Fecha" valor={fecha} />
          <FilaPago etiqueta="Medio" valor={medio} />
          <FilaPago etiqueta="Comprobante" valor={comprobante} linea={false} />
        </TarjetaPago>}
      </View>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  pagando: { flex: 1, backgroundColor: color.estructura, alignItems: "center", justifyContent: "center", gap: espacio[6], paddingHorizontal: margen },
});
