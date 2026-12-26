/**
 * R15 · Sorteo y resultado: cierre de ventas, reporte previo, resultado oficial con evidencia
 * y verificación del ganador. Lee la rifa, las reglas (tamaño y regla del sorteo) y el
 * resultado del repositorio; con regla «número y serie» muestra la serie y cómo sale el número.
 * Coljuegos 2025: la fecha de cierre la da la rifa (A-01); el plazo para reclamar sale de las reglas (A-02); si el
 * número ganador no se vendió, la rifa queda «Próximo a reprogramar» y se pide al operador otra fecha (A-20).
 * Variantes (`?variante=`): cerradas · esperando · resultado · verificado · rechazada ·
 * sin-vender · cargando · error. `?seccion=reporte|evidencia|verificacion` baja hasta esa parte.
 *
 * TR2 (`diseno/sorteo/p/TR2*.html`): si la rifa es con número aleatorio (`tipoSorteo === "aleatorio"`), esta ruta
 * muestra el día del sorteo (`DiaSorteoAleatorio`, variante A: transmite Clover) con sus propias variantes:
 * preparacion · en-vivo · ganador · sin-vender · sin-vender-enviada · cargando · error. Las rifas con lotería siguen
 * con R15 como antes.
 */
import {
  explicarGanador,
  formatearCantidad,
  formatearFecha,
  formatearPesos,
  loteria,
  numeroBoleto,
  tamanoDe,
} from "@clover/datos-rifadores";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useRef, useState } from "react";
import { StyleSheet, View, type ScrollViewInstance, type ScrollViewProps } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import {
  Bloque,
  Boton,
  ChipOrigen,
  CifraMonumental,
  ErrorCarga,
  Fila,
  Grupo,
  Hoja,
  Icono,
  Lista,
  MiniaturaPremio,
  Pantalla,
  Pasos,
  Seccion,
  Tarjeta,
  Texto,
  Vacio,
} from "@/locales";
import { claro, espacio, esquina, temas } from "@/tema";
import { ESCENA, GANADOR_EXTRA, PUBLICACION, REPORTE_PREVIO } from "@/flujos/f6/complementos";
import { DiaSorteoAleatorio } from "@/flujos/f6/DiaSorteo";
import { BloqueGanador, CifrasPremio, FormaNumero, HojaComoSeElige, NumeroSuelto } from "@/flujos/f6/ganador";
import {
  cierreDeVentas,
  elegirVariante,
  formatearCuenta,
  instante,
  nombreParcial,
  partirPremioMayor,
  sumarMinutos,
  textoCuentan,
  textoPlazoReclamo,
} from "@/flujos/f6/logica";
import { FilasDato, Silueta, useAviso, useCuentaRegresiva, type Paso } from "@/flujos/f6/partes";

const VARIANTES = ["cerradas", "esperando", "resultado", "verificado", "rechazada", "sin-vender", "cargando", "error"] as const;
type Variante = (typeof VARIANTES)[number];

export default function Sorteo() {
  const params = useLocalSearchParams<{ id: string; variante?: string }>();
  const id = params.id ?? "RF-00142";
  const tipo = useCarga(async (repo) => (await repo.obtenerRifa(id)).tipoSorteo ?? "loteria", [id]);
  // TR2: con número aleatorio, el día del sorteo; con lotería (o mientras se sabe), R15.
  if (tipo.estado === "listo" && tipo.datos === "aleatorio") return <DiaSorteoAleatorio id={id} variante={params.variante} />;
  return <SorteoResultado />;
}

function SorteoResultado() {
  const params = useLocalSearchParams<{ id: string; variante?: string; seccion?: string }>();
  const id = params.id ?? "RF-00142";
  const datos = useCarga(
    async (repo) => {
      const [rifa, reglas, resultado] = await Promise.all([repo.obtenerRifa(id), repo.obtenerReglas(), repo.obtenerResultado(id)]);
      return { rifa, reglas, resultado };
    },
    [id],
  );
  const porDefecto: Variante =
    datos.estado !== "listo" || !datos.datos.resultado ? "cerradas" : !datos.datos.resultado.vendido ? "sin-vender" : (datos.datos.resultado.ganadorEntrega ? datos.datos.resultado.ganadorEntrega.verificacionIdentidad === "verificada" : datos.datos.resultado.ganador?.verificado) ? "verificado" : "resultado";
  const variante = elegirVariante(params.variante, VARIANTES, porDefecto);
  const { aviso, avisarDescarga } = useAviso();
  /** Con la API no se inventan horas, códigos ni documentos que el servidor no entrega. */
  const api = useRepositorio().origen === "api";
  const [hoja, setHoja] = useState<"reporte" | "evidencia" | "como" | null>(params.seccion === "reporte" ? "reporte" : params.seccion === "evidencia" ? "evidencia" : null);

  const scroll = useRef<ScrollViewInstance>(null);
  const bajar = (s: string) => (y: number) => {
    if (params.seccion === s) setTimeout(() => scroll.current?.scrollTo({ y: Math.max(0, y - espacio[2]), animated: false }), 50);
  };

  if (variante === "error" || datos.estado === "error") {
    return (
      <Pantalla cabecera={{ titulo: "Sorteo" }}>
        <ErrorCarga titulo="No pudimos cargar el resultado" mensaje="Revisa tu conexión e intenta de nuevo." onReintentar={datos.reintentar} />
      </Pantalla>
    );
  }
  if (variante === "cargando" || datos.estado === "cargando") {
    return (
      <Pantalla cabecera={{ titulo: "Sorteo" }}>
        <Silueta etiqueta="Cargando el sorteo" bloque={240} />
      </Pantalla>
    );
  }

  const { rifa, reglas, resultado } = datos.datos;
  const tamano = tamanoDe(rifa.boletos, reglas.tamanos);
  const nombreLoteria = loteria(rifa.loteria).nombre;
  const operador = Boolean(rifa.autorizacion);
  // A-01: el cierre lo da la rifa (o el resultado); la app no lo calcula salvo con la regla vieja «horas_antes».
  const cierre = cierreDeVentas(rifa, reglas, resultado);
  const fechaCierre = cierre ? formatearFecha(cierre.fecha) : undefined;
  const fechaSorteo = formatearFecha(rifa.fechaSorteo);
  const plazoReclamo = textoPlazoReclamo(reglas.plazoReclamoPremio);
  const vendidos = resultado?.vendidosAlCierre ?? rifa.vendidos;
  const sinVender = rifa.boletos - vendidos;
  const cerradas = variante === "cerradas" || variante === "esperando";
  const ganador = resultado?.ganador;
  const verificado = variante === "verificado";
  const rechazada = variante === "rechazada";
  const sinVenderGanador = variante === "sin-vender" || (resultado ? !resultado.vendido : false);

  const despuesDelCierre = (minutos: number) => (cierre && !api ? `${fechaCierre} · ${sumarMinutos(cierre.hora, minutos)}` : undefined);
  const pasosReporte: Paso[] = [
    { titulo: "Se cerraron las ventas", fecha: cierre ? `${fechaCierre} · ${cierre.hora}` : undefined, estado: "hecho" },
    { titulo: "Clover recibió la lista", fecha: despuesDelCierre(REPORTE_PREVIO.minutosListaClover), texto: `${formatearCantidad(vendidos)} vendidos, ${formatearCantidad(sinVender)} sin vender`, estado: "hecho" },
    ...(operador ? [{ titulo: "El operador recibió la lista", fecha: despuesDelCierre(REPORTE_PREVIO.minutosListaOperador), estado: "hecho" } satisfies Paso] : []),
    { titulo: `Juega la ${nombreLoteria}`, fecha: `${fechaSorteo} · ${rifa.horaSorteo}`, estado: variante === "cerradas" ? "pendiente" : "hecho" },
    { titulo: "Publicamos el resultado", estado: variante === "esperando" ? "actual" : cerradas ? "pendiente" : "hecho" },
  ];

  const fechaVerificado = ganador?.verificado ? formatearFecha(ganador.verificado) : "";
  const pasosVerificacion: Paso[] = [
    { titulo: "Publicamos el resultado", fecha: api ? fechaSorteo : `${fechaSorteo} · ${PUBLICACION.confirmado}`, estado: "hecho" },
    { titulo: "Le avisamos a quien ganó", fecha: api ? undefined : `${fechaSorteo} · ${PUBLICACION.notificado}`, estado: "hecho" },
    rechazada
      ? { titulo: "El documento no coincide", texto: "Lo estamos revisando con esa persona", estado: "observacion" }
      : { titulo: "Revisamos su documento", texto: "Clover compara la cédula y una selfie", estado: verificado ? "hecho" : "actual" },
    { titulo: "Identidad verificada", fecha: verificado && fechaVerificado ? fechaVerificado : undefined, estado: verificado ? "hecho" : "pendiente" },
  ];

  const irAlCanal = () => router.push(`/mensajes/canal/${rifa.id}` as Href);
  const partes = resultado ? partirPremioMayor(resultado.numeroPremioMayor, resultado.seriePremioMayor, tamano) : null;
  const conSerie = Boolean(partes?.serie);
  const explicacion =
    resultado && partes
      ? tamano.regla.tipo === "ultimas-cifras"
        ? `${textoCuentan(tamano, partes.cuentan)}.`
        : explicarGanador({ numero: resultado.numeroPremioMayor, serie: resultado.seriePremioMayor }, tamano)
      : "";
  const boleto = resultado ? numeroBoleto(resultado.boletoGanador, tamano.cifras) : "";

  // A-20: sin número ganador vendido no hay entrega que coordinar; tampoco mientras Clover verifica.
  const accion =
    cerradas || !resultado || sinVenderGanador ? undefined : verificado ? (
      <Boton texto="Coordinar la entrega" bloque onPress={() => router.push(`/rifa/${rifa.id}/entrega?variante=pendiente` as Href)} />
    ) : rechazada ? (
      <Boton texto="Escribir en el canal" variante="secundario" bloque onPress={irAlCanal} />
    ) : undefined;

  const filaComo = <Fila icono="info" titulo="Cómo se elige al ganador" onPress={() => setHoja("como")} />;
  const filaCanal = <Fila icono="canal" titulo={sinVenderGanador ? "Cuéntales a tus compradores" : "Escribir en el canal"} detalle="Les llega a todos tus compradores" onPress={irAlCanal} />;

  return (
    <Pantalla
      cabecera={{ titulo: rifa.titulo, inicio: <MiniaturaPremio categoria={rifa.premio.categoria} tono={verificado ? "trebol" : cerradas ? "pino" : "menta"} lado={40} /> }}
      accion={accion}
      encima={aviso}
      scrollProps={{ ref: scroll } as ScrollViewProps}
      contenidoStyle={{ gap: 14 }}
    >
      {cerradas ? (
        <>
          {variante === "cerradas" ? (
            <Bloque tono="pino" style={{ gap: 0 }}>
              <CuentaSorteo hasta={instante(rifa.fechaSorteo, rifa.horaSorteo)} ayuda={`${api ? "" : "Hoy, "}${fechaSorteo} · ${rifa.horaSorteo} · ${nombreLoteria}`} />
              <View style={estilos.pieBloque}>
                <DatoBloque rotulo="Vendidos" valor={`${formatearCantidad(vendidos)} de ${formatearCantidad(rifa.boletos)}`} />
                <DatoBloque rotulo="Recaudo" valor={formatearPesos(vendidos * rifa.precio)} />
              </View>
            </Bloque>
          ) : (
            <>
              <Bloque tono="menta" style={{ gap: espacio[2] }}>
                <Texto nivel="h1" tono="verde">
                  Estamos confirmando el resultado
                </Texto>
                <Texto nivel="cuerpoFuerte" tono="verde">
                  La lotería ya jugó. Lo revisamos en dos fuentes oficiales antes de publicarlo. Te avisamos apenas esté.
                </Texto>
              </Bloque>
              <Grupo>
                <Fila icono="documento" titulo={`Sitio oficial de la ${nombreLoteria}`} detalle="Consultando…" />
                <Fila icono="documento" titulo="Acta del sorteo de la lotería" detalle="Consultando…" />
              </Grupo>
            </>
          )}
          <Texto nivel="pie" tono="secundario">
            {sinVender > 0 ? `Los ${formatearCantidad(sinVender)} boletos sin vender no participan en el sorteo.` : "Todos los boletos participan en el sorteo."}
          </Texto>
          <Seccion titulo="Reporte antes del sorteo" detalle="La lista de boletos vendidos sale antes del sorteo, para que nadie la pueda cambiar después." style={{ marginTop: espacio[2] }}>
            <Tarjeta>
              <Pasos pasos={pasosReporte} />
            </Tarjeta>
            <Grupo>
              <Fila icono="documento" titulo="Ver el reporte" detalle={`${api ? "" : `${REPORTE_PREVIO.codigo} · `}PDF · ${formatearCantidad(vendidos)} boletos`} onPress={() => setHoja("reporte")} />
            </Grupo>
          </Seccion>
          <Grupo>
            {filaComo}
            {filaCanal}
          </Grupo>
        </>
      ) : resultado && partes ? (
        <>
          {sinVenderGanador ? (
            <NumeroSuelto rotulo="Salió el número" numero={boleto} titulo="Nadie tenía ese boleto">
              {`La rifa queda «Próximo a reprogramar». ${operador ? "Clover le pide al operador una nueva fecha" : "Clover fija una nueva fecha"} de sorteo para los ${formatearCantidad(vendidos)} boletos vendidos, que vuelven a participar. Te avisamos aquí cuando la tengamos.`}
            </NumeroSuelto>
          ) : rechazada ? (
            <NumeroSuelto rotulo="Boleto ganador" numero={boleto} titulo="Todavía no pudimos verificar al ganador">
              Clover habla con esa persona. No le entregues el premio hasta que te avisemos en esta pantalla.
            </NumeroSuelto>
          ) : (
            <>
              <BloqueGanador
                boleto={boleto}
                definitivo={verificado}
                nombre={!ganador ? "" : verificado ? ganador.nombre : `Lo tiene ${nombreParcial(ganador.nombre)}`}
                detalle={
                  verificado && ganador
                    ? api
                      ? [ganador.alias, ganador.ciudad].filter(Boolean).join(" · ")
                      : `${ganador.alias} · C.C. terminada en ${GANADOR_EXTRA.cedulaTerminaEn}`
                    : "Verás su nombre completo y podrás coordinar la entrega cuando Clover verifique su identidad. No tienes que hacer nada."
                }
              />
              {verificado ? (
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <Icono nombre="check" tamano={20} color={claro.textoVerde} />
                  <Texto nivel="cuerpoFuerte" style={{ flex: 1 }}>
                    Identidad verificada. Ya puedes coordinar la entrega.
                  </Texto>
                </View>
              ) : null}
            </>
          )}

          {sinVenderGanador ? <Grupo>{filaCanal}</Grupo> : null}

          {!sinVenderGanador ? (
            <View onLayout={(e) => bajar("verificacion")(e.nativeEvent.layout.y)}>
              <Seccion titulo="Verificación del ganador" style={{ marginTop: espacio[2] }}>
                <Tarjeta>
                  <Pasos pasos={pasosVerificacion} />
                </Tarjeta>
                {plazoReclamo ? (
                  <View style={{ gap: espacio[2], alignItems: "flex-start" }}>
                    <Texto nivel="pie" tono="secundario">
                      Quien ganó tiene {plazoReclamo.texto} desde el sorteo para reclamar el premio.
                    </Texto>
                    <ChipOrigen origen={plazoReclamo.origen} />
                  </View>
                ) : null}
              </Seccion>
            </View>
          ) : null}

          <Seccion titulo={conSerie ? "Así se formó el número" : "Resultado"} style={{ marginTop: espacio[2] }}>
            <Tarjeta style={{ gap: espacio[3] }}>
              <Texto nivel="pie" tono="secundario">
                Premio mayor · {nombreLoteria} · {formatearFecha(resultado.fecha)}
              </Texto>
              {conSerie ? <FormaNumero numero={resultado.numeroPremioMayor} serie={resultado.seriePremioMayor ?? ""} partes={partes} /> : <CifrasPremio numero={resultado.numeroPremioMayor} partes={partes} />}
              <Texto nivel="pie" tono="secundario">
                {explicacion}
              </Texto>
            </Tarjeta>
            <Grupo>
              <Fila icono="imagen" titulo="Evidencia del resultado" detalle="Captura y dos fuentes de la lotería" onPress={() => setHoja("evidencia")} />
              {filaComo}
              {sinVenderGanador || rechazada ? null : filaCanal}
            </Grupo>
          </Seccion>
        </>
      ) : (
        <Vacio icono="reloj" titulo="Aún no hay resultado" texto="Cuando la lotería juegue y lo confirmemos, lo ves aquí." />
      )}

      <Hoja
        visible={hoja === "reporte"}
        onCerrar={() => setHoja(null)}
        titulo="Reporte antes del sorteo"
        accion={<Boton texto="Descargar PDF" icono="descargar" bloque onPress={() => (setHoja(null), avisarDescarga("Reporte descargado en tus archivos."))} />}
      >
        <FilasDato
          filas={[
            ...(api ? [] : [{ concepto: "Código", valor: REPORTE_PREVIO.codigo }]),
            { concepto: "Boletos vendidos", valor: formatearCantidad(vendidos) },
            { concepto: "Sin vender", valor: formatearCantidad(sinVender) },
            ...(cierre ? [{ concepto: "Cierre", valor: `${fechaCierre} · ${cierre.hora}` }] : []),
          ]}
        />
        <Texto nivel="pie" tono="secundario">
          Tu copia muestra el número y el alias de cada boleto. {operador ? "Clover y el operador reciben" : "Clover recibe"} además el nombre y el documento de cada comprador.
        </Texto>
      </Hoja>

      {resultado ? (
        <Hoja
          visible={hoja === "evidencia"}
          onCerrar={() => setHoja(null)}
          titulo="Evidencia del resultado"
          accion={<Boton texto="Descargar" icono="descargar" bloque onPress={() => (setHoja(null), avisarDescarga("Evidencia descargada en tus archivos."))} />}
        >
          <View style={[esquina.tarjeta, estilos.captura]} accessible accessibilityLabel={`Captura del resultado: ${resultado.numeroPremioMayor}. ${nombreLoteria}, ${formatearFecha(resultado.fecha)}`}>
            <Texto nivel="pie" tono="secundario">
              Captura del resultado
            </Texto>
            <Texto nivel="display" accessibilityRole="text" style={{ fontSize: 44, lineHeight: 50 }}>
              {resultado.numeroPremioMayor}
            </Texto>
            <Texto nivel="pie" tono="secundario" centrado>
              {resultado.seriePremioMayor ? `Serie ${resultado.seriePremioMayor} · ` : ""}
              {nombreLoteria} · {formatearFecha(resultado.fecha)}
            </Texto>
          </View>
          <Lista suelta>
            <Fila icono="documento" titulo={`Sitio oficial de la ${nombreLoteria}`} detalle="Fuente 1" />
            <Fila icono="documento" titulo="Acta del sorteo publicada por la lotería" detalle="Fuente 2" />
            <Fila icono="verificado" titulo="Confirmado por Clover" detalle={api ? formatearFecha(resultado.fecha) : `${formatearFecha(resultado.fecha)} · ${PUBLICACION.confirmado}`} />
          </Lista>
        </Hoja>
      ) : null}

      <HojaComoSeElige
        visible={hoja === "como"}
        onCerrar={() => setHoja(null)}
        tamano={tamano}
        loteria={rifa.loteria}
        fecha={fechaSorteo}
        operador={operador}
        resultado={!cerradas && resultado ? { numero: resultado.numeroPremioMayor, serie: resultado.seriePremioMayor } : undefined}
      />
    </Pantalla>
  );
}

function CuentaSorteo({ hasta, ayuda }: { hasta: string; ayuda: string }) {
  const api = useRepositorio().origen === "api";
  const [desde] = useState(() => (api ? new Date().toISOString() : ESCENA.cierre));
  const cuenta = formatearCuenta(useCuentaRegresiva(desde, hasta));
  return (
    <View accessible accessibilityLabel={`El sorteo empieza en ${cuenta}. ${ayuda}`}>
      <Texto nivel="pieFuerte" tono="verde">
        El sorteo empieza en
      </Texto>
      <CifraMonumental valor={cuenta} />
      <Texto nivel="pieFuerte" tono="verde" style={{ fontSize: 15, lineHeight: 22 }}>
        {ayuda}
      </Texto>
    </View>
  );
}

function DatoBloque({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <View accessible accessibilityLabel={`${rotulo}: ${valor}`}>
      <Texto nivel="pieFuerte" tono="verde" style={{ fontSize: 13 }}>
        {rotulo}
      </Texto>
      <Texto nivel="h3" accessibilityRole="text">
        {valor}
      </Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  pieBloque: { flexDirection: "row", flexWrap: "wrap", gap: espacio[3], columnGap: 28, marginTop: espacio[4], paddingTop: 14, borderTopWidth: 1, borderTopColor: temas.pino.borde },
  captura: { backgroundColor: claro.superficieHundida, alignItems: "center", paddingVertical: espacio[5], paddingHorizontal: espacio[4] },
});
