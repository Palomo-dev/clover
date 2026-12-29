/**
 * R15 · Sorteo y resultado: cierre de ventas, reporte previo, resultado oficial con evidencia
 * y verificación del ganador. Lee la rifa, las reglas (tamaño y regla del sorteo) y el
 * resultado del repositorio; con regla «número y serie» muestra la serie y cómo sale el número.
 * La fecha de cierre la da la rifa y el plazo para reclamar sale de las reglas. Si el número ganador no se vendió, no
 * hubo ganador en este intento: con la API la fecha siguiente la pone el servidor; en el ejemplo se propone una.
 * Variantes (`?variante=`): abiertas · cerradas · esperando · resultado · verificando · verificado · rechazada ·
 * sin-vender · cargando · error. `?seccion=reporte|evidencia|verificacion` baja hasta esa parte.
 *
 * TR2 (`diseno/sorteo/p/TR2*.html`): si la rifa es con número aleatorio (`tipoSorteo === "aleatorio"`), esta ruta
 * muestra el día del sorteo (`DiaSorteoAleatorio`, variante A: transmite Clover) con sus propias variantes:
 * preparacion · en-vivo · ganador · sin-vender · sin-vender-enviada · cargando · error. Las rifas con lotería siguen
 * con R15 como antes.
 */
import {
  explicarGanador,
  faltaEnEntrega,
  formatearCantidad,
  formatearFecha,
  formatearHora,
  formatearPesos,
  loteria,
  numeroBoleto,
  tamanoDe,
  type DiaSorteo,
} from "@clover/datos-rifadores";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useRef, useState } from "react";
import { StyleSheet, View, type ScrollViewInstance, type ScrollViewProps } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import {
  Bloque,
  Boton,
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
import { ESCENA, GANADOR_EXTRA, PUBLICACION } from "@/flujos/f6/complementos";
import { DiaSorteoAleatorio, SinVender } from "@/flujos/f6/DiaSorteo";
import { BloqueGanador, CifrasPremio, FormaNumero, HojaComoSeElige, NumeroSuelto } from "@/flujos/f6/ganador";
import { cierreDeVentas, elegirVariante, formatearCuenta, instante, nombreParcial, partirPremioMayor, textoCuentan, hoyEnBogota } from "@/flujos/f6/logica";
import { faseSorteo, fechaYHora, pasosGanador, pasosReporte, plazoParaReclamar, type FaseSorteo } from "@/flujos/f6/faseSorteo";
import { FilasDato, Silueta, useAviso, useCuentaRegresiva } from "@/flujos/f6/partes";

const VARIANTES = ["abiertas", "cerradas", "esperando", "resultado", "verificando", "verificado", "rechazada", "sin-vender", "cargando", "error"] as const;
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
      const [rifa, reglas, resultado, sello] = await Promise.all([repo.obtenerRifa(id), repo.obtenerReglas(), repo.obtenerResultado(id), repo.obtenerSello(id).catch(() => null)]);
      const entrega = repo.origen === "api" && resultado?.ganador ? await repo.obtenerEntrega(id).catch(() => null) : null;
      return { rifa, reglas, resultado, sello, entrega };
    },
    [id],
  );
  /** Con la API no se inventan horas, códigos ni documentos que el servidor no entrega. */
  const api = useRepositorio().origen === "api";
  const [ahora] = useState(() => Date.now());
  const porDefecto: Variante = datos.estado !== "listo" ? "cerradas" : faseSorteo(datos.datos.rifa, datos.datos.resultado, api ? ahora : 0);
  const variante = elegirVariante(params.variante, VARIANTES, porDefecto);
  const { aviso, avisar, descargar, bajando } = useAviso();
  const [proponiendo, setProponiendo] = useState<DiaSorteo | null>(null);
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

  const { rifa, reglas, resultado, sello, entrega } = datos.datos;
  const porCoordinar = !entrega || faltaEnEntrega(entrega, hoyEnBogota()) === "coordinar";
  const tamano = tamanoDe(rifa.boletos, reglas.tamanos);
  const nombreLoteria = loteria(rifa.loteria).nombre;
  const operador = Boolean(rifa.autorizacion);
  // El cierre lo da la rifa o el resultado: la app no lo calcula.
  const cierre = resultado?.ventasCerradas ?? cierreDeVentas(rifa, reglas, resultado)?.instante;
  const fechaSorteo = formatearFecha(rifa.fechaSorteo);
  const vendidos = resultado?.vendidosAlCierre ?? rifa.vendidos;
  const sinVender = rifa.boletos - vendidos;
  const cerradas = variante === "cerradas" || variante === "esperando";
  const ganador = resultado?.ganador;
  const ge = resultado?.ganadorEntrega;
  const verificado = variante === "verificado";
  const rechazada = variante === "rechazada";
  const sinVenderGanador = variante === "sin-vender" || (resultado ? !resultado.vendido : false);
  const avisado = !ge || Boolean(ge.notificado);
  const codigo = !api && cierre ? `R-${rifa.id.replace(/\D/g, "")}-${cierre.slice(5, 7)}${cierre.slice(8, 10)}` : undefined;
  const pasosLista = pasosReporte({ cierre, vendidos, sinVender, sello, ejemplo: !api, codigo });

  /** El intento sin ganador, con la forma que usa la pantalla para proponer otra fecha. */
  const diaDe = (): DiaSorteo => ({
    rifaId: rifa.id,
    titulo: rifa.titulo,
    tipo: "aleatorio",
    conduce: "clover",
    estado: "sin_vender",
    fecha: rifa.fechaSorteo,
    hora: rifa.horaSorteo,
    instante: instante(rifa.fechaSorteo, rifa.horaSorteo),
    enlace: rifa.enlace,
    redes: [],
    avisados: 0,
    preparacion: [],
    resultado: { numero: "0315", numeroAlAzar: "", registrado: instante(rifa.fechaSorteo, rifa.horaSorteo), prueba: "", vendido: false },
    reprogramacion: { fechaPropuesta: "", horaPropuesta: rifa.horaSorteo, motivo: "Boleto sin vender", soporte: "", boletosQueSiguen: vendidos },
  });
  const irAlCanal = () => router.push(`/mensajes/canal/${rifa.id}` as Href);
  // La variante «sin-vender» del ejemplo muestra el premio mayor de su tablero, no el de quien ganó.
  const premio = resultado ? { numero: sinVenderGanador && resultado.vendido && !api ? "5315" : resultado.numeroPremioMayor, serie: resultado.seriePremioMayor } : null;
  const partes = premio ? partirPremioMayor(premio.numero, premio.serie, tamano) : null;
  const plazo = plazoParaReclamar(rifa, reglas);
  const conSerie = Boolean(partes?.serie);
  const explicacion =
    resultado && partes
      ? tamano.regla.tipo === "ultimas-cifras"
        ? `${textoCuentan(tamano, partes.cuentan)}.${sinVenderGanador || !avisado ? "" : " Clover ya le avisó a quien ganó."}`
        : explicarGanador({ numero: resultado.numeroPremioMayor, serie: resultado.seriePremioMayor }, tamano)
      : "";
  const boleto = resultado && premio ? (premio.numero === resultado.numeroPremioMayor ? numeroBoleto(resultado.boletoGanador, tamano.cifras) : "0315") : "";
  const parcial = ge?.nombrePublico || (ganador ? nombreParcial(ganador.nombre) : "");
  const nombre = verificado ? ge?.nombreCompleto || ganador?.nombre || "" : parcial ? `Lo tiene ${parcial}` : "Ya tiene dueño";
  const ciudad = ge?.ciudad || ganador?.ciudad;

  // Sin número ganador vendido no hay entrega que coordinar; tampoco mientras Clover verifica.
  const accion =
    cerradas || !resultado ? undefined : sinVenderGanador ? (
      api ? undefined : <Boton texto="Proponer una fecha" variante="compra" bloque onPress={() => setProponiendo(diaDe())} />
    ) : verificado ? (
      <Boton texto={porCoordinar ? "Coordinar la entrega" : "Ver la entrega"} bloque onPress={() => router.push(`/rifa/${rifa.id}/entrega${api ? "" : "?variante=pendiente"}` as Href)} />
    ) : rechazada ? (
      <Boton texto="Escribir en el canal" variante="secundario" bloque onPress={irAlCanal} />
    ) : undefined;

  const filaComo = <Fila icono="info" titulo="Cómo se elige al ganador" onPress={() => setHoja("como")} />;
  const filaCanal = <Fila icono="canal" titulo={sinVenderGanador ? "Cuéntales a tus compradores" : "Escribir en el canal"} detalle="Les llega a todos tus compradores" onPress={irAlCanal} />;

  if (proponiendo) {
    return (
      <SinVender
        dia={proponiendo}
        rifa={rifa}
        volver={() => setProponiendo(null)}
        aviso={aviso}
        avisar={avisar}
        reglas={reglas}
        enviando={false}
        onEnviar={async (p) => setProponiendo({ ...proponiendo, reprogramacion: { motivo: "Boleto sin vender", soporte: "", boletosQueSiguen: vendidos, fechaPropuesta: p.fecha, horaPropuesta: p.hora, enviada: `${rifa.fechaSorteo}T23:40:00-05:00` } })}
      />
    );
  }

  if (variante === "abiertas") {
    return (
      <Pantalla cabecera={{ titulo: rifa.titulo, inicio: <MiniaturaPremio categoria={rifa.premio.categoria} tono="pino" lado={40} /> }}>
        <Vacio
          icono="reloj"
          titulo="Las ventas siguen abiertas"
          texto={`${cierre ? `Cierran el ${formatearFecha(cierre)} a las ${formatearHora(cierre)}. ` : ""}El sorteo es el ${fechaSorteo} a las ${rifa.horaSorteo} con la ${nombreLoteria}. Ese día lo sigues aquí.`}
          accion={<Boton texto="Ver la rifa" bloque onPress={() => router.replace(`/rifa/${rifa.id}/panel` as Href)} />}
        />
      </Pantalla>
    );
  }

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
              <CuentaSorteo hasta={instante(rifa.fechaSorteo, rifa.horaSorteo)} ayuda={`${!api || new Date(ahora - 5 * 3600_000).toISOString().slice(0, 10) === rifa.fechaSorteo ? "Hoy, " : ""}${fechaSorteo} · ${rifa.horaSorteo} · ${nombreLoteria}`} />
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
                  La lotería ya jugó. Lo revisamos en dos fuentes de la lotería antes de publicarlo.
                </Texto>
              </Bloque>
              <Grupo>
                {/* El servidor no dice cuáles son las dos fuentes ni cuál va lista. */}
                <Fila icono="documento" titulo={api ? "Primera fuente" : `Sitio web de la ${nombreLoteria}`} detalle={api ? "La registra una persona de Clover" : "Consultando…"} />
                <Fila icono={api ? "documento" : "reproducir"} titulo={api ? "Segunda fuente" : `Transmisión de la ${nombreLoteria}`} detalle={api ? "La registra otra persona" : "Consultando…"} />
              </Grupo>
            </>
          )}
          <Texto nivel="pie" tono="secundario">
            {sinVender === 1 ? "El boleto sin vender no participa en el sorteo." : sinVender > 0 ? `Los ${formatearCantidad(sinVender)} boletos sin vender no participan en el sorteo.` : "Todos los boletos participan en el sorteo."}
          </Texto>
          <Seccion titulo="Reporte antes del sorteo" style={{ marginTop: espacio[2] }}>
            <Tarjeta>
              <Pasos pasos={pasosLista} />
            </Tarjeta>
            <Grupo>
              <Fila icono="documento" titulo="Ver el reporte" detalle={`PDF · ${formatearCantidad(vendidos)} boletos`} onPress={() => setHoja("reporte")} />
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
              {`No hay ganador en este intento. Tu rifa sigue y ${vendidos === 1 ? "el boleto vendido vuelve" : `los ${formatearCantidad(vendidos)} boletos vendidos vuelven`} a participar.`}
            </NumeroSuelto>
          ) : rechazada ? (
            <NumeroSuelto rotulo="Boleto ganador" numero={boleto} titulo="Todavía no pudimos verificar al ganador">
              El documento no coincide con la compra. Clover habla con esa persona. No le entregues el premio hasta que te avisemos.
            </NumeroSuelto>
          ) : (
            <>
              <BloqueGanador
                boleto={boleto}
                definitivo={verificado}
                nombre={nombre}
                detalle={
                  verificado
                    ? [ciudad, api ? null : `C.C. terminada en ${GANADOR_EXTRA.cedulaTerminaEn} · 6 boletos`].filter(Boolean).join(" · ")
                    : variante === "verificando"
                      ? "Podrás coordinar la entrega cuando Clover verifique su identidad"
                      : "Verás su nombre completo cuando Clover verifique su identidad"
                }
              />
              {verificado ? (
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <Icono nombre="check" tamano={20} color={claro.textoVerde} />
                  <Texto nivel="cuerpoFuerte" style={{ flex: 1 }}>
                    {porCoordinar ? "Identidad verificada. Ya puedes coordinar la entrega." : "Identidad verificada."}
                  </Texto>
                </View>
              ) : null}
            </>
          )}

          {sinVenderGanador ? (
            <>
              {api ? (
                <Texto nivel="pie" tono="secundario">
                  {resultado.siguienteSorteo
                    ? `Se sortea de nuevo el ${formatearFecha(resultado.siguienteSorteo)} con la ${nombreLoteria}, entre los boletos vendidos. No tienes que hacer nada.`
                    : "Clover está definiendo qué sigue. Te avisamos apenas haya una fecha."}
                </Texto>
              ) : null}
              <Grupo>{filaCanal}</Grupo>
            </>
          ) : null}

          {!sinVenderGanador ? (
            <View onLayout={(e) => bajar("verificacion")(e.nativeEvent.layout.y)}>
              <Seccion titulo="Verificación del ganador" style={{ marginTop: espacio[2] }}>
                <Tarjeta>
                  <Pasos pasos={pasosGanador(rifa, resultado, variante as FaseSorteo, !api)} />
                </Tarjeta>
              </Seccion>
            </View>
          ) : null}

          <Seccion titulo={conSerie ? "Así se formó el número" : "Resultado"} style={{ marginTop: espacio[2] }}>
            <Tarjeta style={{ gap: espacio[3] }}>
              <Texto nivel="pie" tono="secundario">
                Premio mayor · {nombreLoteria}
              </Texto>
              {conSerie ? <FormaNumero numero={resultado.numeroPremioMayor} serie={resultado.seriePremioMayor ?? ""} partes={partes} /> : <CifrasPremio numero={premio?.numero ?? ""} partes={partes} />}
              <Texto nivel="pie" tono="secundario">
                {explicacion}
              </Texto>
            </Tarjeta>
            <Grupo>
              <Fila icono="imagen" titulo="Evidencia del resultado" detalle="Captura y dos fuentes de la lotería" onPress={() => setHoja("evidencia")} />
              {filaComo}
            </Grupo>
          </Seccion>
          {!sinVenderGanador && !verificado && !rechazada && plazo ? (
            <Texto nivel="pie" tono="secundario">
              {plazo}
            </Texto>
          ) : null}
        </>
      ) : (
        <Vacio icono="reloj" titulo="Aún no hay resultado" texto="Cuando la lotería juegue y lo confirmemos, lo ves aquí." />
      )}

      <Hoja
        visible={hoja === "reporte"}
        onCerrar={() => setHoja(null)}
        titulo="Reporte antes del sorteo"
        accion={<Boton texto="Descargar PDF" icono="descargar" bloque cargando={bajando === "reporte_previo"} onPress={() => void descargar({ clave: "reporte_previo", rifaId: rifa.id }, "Reporte descargado en tus archivos.").then(() => setHoja(null))} />}
      >
        <FilasDato
          filas={[
            ...(codigo ? [{ concepto: "Código", valor: codigo }] : []),
            { concepto: "Boletos vendidos", valor: formatearCantidad(vendidos) },
            { concepto: "Sin vender", valor: formatearCantidad(sinVender) },
            ...(cierre ? [{ concepto: "Cierre", valor: fechaYHora(cierre) }] : []),
          ]}
        />
        <Texto nivel="pie" tono="secundario">
          Tú ves el alias y el boleto. {operador ? "Clover y el operador reciben" : "Clover recibe"} además el nombre y el documento de cada comprador.
        </Texto>
      </Hoja>

      {resultado ? (
        <Hoja
          visible={hoja === "evidencia"}
          onCerrar={() => setHoja(null)}
          titulo="Evidencia del resultado"
          accion={<Boton texto="Descargar" icono="descargar" bloque cargando={bajando === "acta_resultado"} onPress={() => void descargar({ clave: "acta_resultado", rifaId: rifa.id }, "Evidencia descargada en tus archivos.").then(() => setHoja(null))} />}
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
            {api ? (
              <Fila icono="documento" titulo="Dos fuentes de la lotería" detalle="Las registraron dos personas de Clover" />
            ) : (
              <>
                <Fila icono="documento" titulo={`Sitio web de la ${nombreLoteria}`} detalle="Fuente 1" />
                <Fila icono="reproducir" titulo="Transmisión de la lotería" detalle="Fuente 2" />
              </>
            )}
            <Fila icono="verificado" titulo="Confirmado por Clover" detalle={resultado.resultadoPublicado ? fechaYHora(resultado.resultadoPublicado) : api ? formatearFecha(resultado.fecha) : `${formatearFecha(resultado.fecha)} · ${PUBLICACION.confirmado}`} />
          </Lista>
        </Hoja>
      ) : null}

      <HojaComoSeElige
        visible={hoja === "como"}
        onCerrar={() => setHoja(null)}
        tamano={tamano}
        loteria={rifa.loteria}
        fecha={fechaSorteo}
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
