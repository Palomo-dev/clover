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
  formatearBoleto,
  formatearCantidad,
  formatearFecha,
  formatearPesos,
  loteria,
  tamanoDe,
  textoAyudaSorteo,
} from "@clover/datos-rifadores";
import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { StyleSheet, View, type ScrollViewInstance, type ScrollViewProps } from "react-native";
import { useCarga } from "@/datos/repositorio";
import { Aviso, Boton, ChipOrigen, Hoja, Pantalla, Progreso, Tarjeta, Texto } from "@/locales";
import { espacio } from "@/tema";
import { ESCENA, GANADOR_EXTRA, PUBLICACION, REPORTE_PREVIO } from "@/flujos/f6/complementos";
import {
  BloqueGris,
  ChipEstado,
  EncabezadoCierre,
  Esqueleto,
  FilaDato,
  Hueso,
  LineaTiempo,
  Marcador,
  Rotulo,
  Toast,
  useCuentaRegresiva,
  useToast,
  type PasoLinea,
} from "@/flujos/f6/componentes";
import { DiaSorteoAleatorio } from "@/flujos/f6/DiaSorteo";
import { PremioMayor, TarjetaGanador } from "@/flujos/f6/ganador";
import {
  cierreDeVentas,
  elegirVariante,
  formatearCuenta,
  instante,
  nombreParcial,
  partirPremioMayor,
  porcentajeVendido,
  sumarMinutos,
  textoCuentan,
  textoPlazoReclamo,
} from "@/flujos/f6/logica";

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
    datos.estado !== "listo" || !datos.datos.resultado ? "cerradas" : datos.datos.resultado.ganador?.verificado ? "verificado" : "resultado";
  const variante = elegirVariante(params.variante, VARIANTES, porDefecto);
  const toast = useToast();
  const [visor, setVisor] = useState(false);

  const scroll = useRef<ScrollViewInstance>(null);
  const bajar = (s: string) => (y: number) => {
    if (params.seccion === s) setTimeout(() => scroll.current?.scrollTo({ y: Math.max(0, y - espacio[2]), animated: false }), 50);
  };
  const cabecera = { titulo: "Sorteo y resultado" };

  if (variante === "error" || datos.estado === "error") {
    return (
      <Pantalla cabecera={cabecera}>
        <Aviso
          icono="alerta"
          texto="No pudimos cargar el resultado. Revisa tu conexión."
          accion={<Boton texto="Reintentar" variante="texto" onPress={datos.reintentar} style={{ alignSelf: "flex-start", marginLeft: -espacio[2] }} />}
        />
      </Pantalla>
    );
  }
  if (variante === "cargando" || datos.estado === "cargando") {
    return (
      <Pantalla cabecera={cabecera}>
        <Esqueleto>
          <Hueso ancho="70%" alto={24} />
          <Hueso ancho="30%" alto={24} />
          <Hueso alto={160} />
          <View style={{ gap: espacio[4] }}>
            {Array.from({ length: 5 }, (_, i) => (
              <View key={i} style={{ flexDirection: "row", gap: espacio[3], alignItems: "center" }}>
                <Hueso ancho={24} alto={24} style={{ borderRadius: 12 }} />
                <Hueso ancho="60%" />
              </View>
            ))}
          </View>
        </Esqueleto>
      </Pantalla>
    );
  }

  const { rifa, reglas, resultado } = datos.datos;
  const tamano = tamanoDe(rifa.boletos, reglas.tamanos);
  const nombreLoteria = loteria(rifa.loteria).nombre;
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
  const sinVenderGanador = variante === "sin-vender" || (resultado ? !resultado.vendido : false);

  const despuesDelCierre = (minutos: number) => (cierre ? `${fechaCierre} · ${sumarMinutos(cierre.hora, minutos)}` : undefined);
  const pasosReporte: PasoLinea[] = [
    { titulo: "Ventas cerradas", detalle: cierre ? `${fechaCierre} · ${cierre.hora}` : undefined, estado: "hecho" },
    { titulo: "Lista enviada a Clover", detalle: despuesDelCierre(REPORTE_PREVIO.minutosListaClover), estado: "hecho" },
    { titulo: "Lista enviada al operador", detalle: despuesDelCierre(REPORTE_PREVIO.minutosListaOperador), estado: "hecho" },
    { titulo: `Sorteo de la ${nombreLoteria}`, detalle: `${fechaSorteo} · ${rifa.horaSorteo}`, estado: variante === "cerradas" ? "pendiente" : "hecho" },
    { titulo: "Resultado publicado en Clover", estado: cerradas ? "pendiente" : "hecho" },
  ];

  const fechaVerificado = ganador ? formatearFecha(ganador.verificado) : "";
  const pasosVerificacion: PasoLinea[] = [
    { titulo: "Resultado publicado", detalle: `${fechaSorteo} · ${PUBLICACION.confirmado}`, estado: "hecho" },
    { titulo: "Ganador notificado", detalle: `${fechaSorteo} · ${PUBLICACION.notificado}`, estado: "hecho" },
    { titulo: "Verificando identidad", detalle: verificado ? undefined : variante === "rechazada" ? "En revisión" : "En curso", estado: verificado ? "hecho" : "actual" },
    { titulo: "Identidad verificada", detalle: verificado ? fechaVerificado : undefined, estado: verificado ? "hecho" : "pendiente" },
  ];

  const ayudaEntrega = verificado ? undefined : "Podrás coordinar la entrega cuando Clover verifique al ganador.";
  // A-20: sin número ganador vendido no hay entrega que coordinar.
  const accion = sinVenderGanador && !cerradas ? (
    <Toast texto={toast.texto} />
  ) : (
    <>
      <Toast texto={toast.texto} />
      {ayudaEntrega ? (
        <Texto nivel="pie" tono="secundario" centrado>
          {ayudaEntrega}
        </Texto>
      ) : null}
      <Boton texto="Coordinar la entrega" bloque deshabilitado={!verificado} onPress={() => router.push(`/rifa/${rifa.id}/entrega?variante=pendiente`)} />
    </>
  );

  const partes = resultado ? partirPremioMayor(resultado.numeroPremioMayor, resultado.seriePremioMayor, tamano) : null;
  const explicacion =
    resultado && partes
      ? tamano.regla.tipo === "ultimas-cifras"
        ? textoCuentan(tamano, partes.cuentan)
        : explicarGanador({ numero: resultado.numeroPremioMayor, serie: resultado.seriePremioMayor }, tamano)
      : "";
  const boleto = resultado ? formatearBoleto(resultado.boletoGanador, tamano.cifras) : "";

  return (
    <Pantalla cabecera={cabecera} accion={accion} scrollProps={{ ref: scroll } as ScrollViewProps}>
      <EncabezadoCierre
        titulo={rifa.titulo}
        chip={<ChipEstado texto={cerradas ? "Ventas cerradas" : sinVenderGanador ? "Próximo a reprogramar" : "Sorteada"} />}
        linea={
          <Texto tono="secundario">
            {nombreLoteria} · <Texto mono tono="secundario">{fechaSorteo} · {rifa.horaSorteo}</Texto>
          </Texto>
        }
      />

      {cerradas ? (
        <>
          <Tarjeta>
            <Texto nivel="pie">{cierre ? `Ventas cerradas el ${fechaCierre} a las ${cierre.hora}` : "Ventas cerradas"}</Texto>
            <View>
              <Texto nivel="h1" mono>
                {formatearCantidad(vendidos)}
              </Texto>
              <Texto tono="secundario">
                de <Texto mono tono="secundario">{formatearCantidad(rifa.boletos)}</Texto> boletos vendidos
              </Texto>
            </View>
            <View style={estilos.progreso} accessible accessibilityRole="progressbar" accessibilityLabel={`${porcentajeVendido(vendidos, rifa.boletos)} % vendido`}>
              <View style={{ flex: 1 }}>
                <Progreso valor={porcentajeVendido(vendidos, rifa.boletos)} />
              </View>
              <Texto nivel="dato">{porcentajeVendido(vendidos, rifa.boletos)} %</Texto>
            </View>
            <View>
              <FilaDato etiqueta="Recaudo" valor={formatearPesos(vendidos * rifa.precio)} />
              <FilaDato etiqueta="Sin vender" valor={`${formatearCantidad(sinVender)} boletos`} linea={false} />
            </View>
            <Texto nivel="pie" tono="secundario">
              Los {formatearCantidad(sinVender)} boletos sin vender no participan en el sorteo.
            </Texto>
          </Tarjeta>
          {variante === "cerradas" ? (
            <CuentaSorteo hasta={instante(rifa.fechaSorteo, rifa.horaSorteo)} ayuda={`Hoy, ${fechaSorteo}, a las ${rifa.horaSorteo} · ${nombreLoteria}`} />
          ) : (
            <Aviso icono="reloj" texto="La lotería ya jugó. Estamos confirmando el resultado en dos fuentes oficiales. Te avisamos apenas esté confirmado." />
          )}
          <View onLayout={(e) => bajar("reporte")(e.nativeEvent.layout.y)}>
            <Tarjeta>
              <Texto nivel="h3">Reporte previo al sorteo</Texto>
              <Texto>
                Es la lista de los <Texto mono>{formatearCantidad(vendidos)}</Texto> boletos vendidos. Se envía antes del sorteo para que nadie pueda cambiarla después.
              </Texto>
              <LineaTiempo pasos={pasosReporte} />
              <FilaDato etiqueta="Código del reporte" valor={REPORTE_PREVIO.codigo} linea={false} />
              <Boton texto="Ver el reporte (PDF)" variante="secundario" icono="documento" bloque onPress={() => toast.mostrar("Abrimos el reporte previo en PDF")} />
              <Texto nivel="pie" tono="secundario">
                Tu copia muestra el número y el alias de cada boleto. Clover y el operador reciben además el nombre y el documento de cada comprador.
              </Texto>
            </Tarjeta>
          </View>
        </>
      ) : resultado && partes ? (
        <>
          <Tarjeta>
            <Texto nivel="pie">
              Resultado oficial · {nombreLoteria} ·{"\n"}Sorteo del {formatearFecha(resultado.fecha)}
            </Texto>
            <PremioMayor numero={resultado.numeroPremioMayor} serie={resultado.seriePremioMayor} partes={partes} explicacion={explicacion} />
          </Tarjeta>
          {sinVenderGanador ? (
            <Tarjeta>
              <Texto>
                El número {partes.ganador} no se vendió. La rifa queda próxima a reprogramar: Clover le pide al operador una nueva fecha de sorteo para los{" "}
                <Texto mono>{formatearCantidad(vendidos)}</Texto> boletos vendidos. Te avisamos en esta pantalla cuando la tengamos.
              </Texto>
            </Tarjeta>
          ) : (
            <>
              <TarjetaGanador
                boleto={boleto}
                nombre={verificado && ganador ? ganador.nombre : ganador ? `${ganador.alias} · ${nombreParcial(ganador.nombre)}` : ""}
                detalle={verificado && ganador ? `${ganador.alias} · C.C. terminada en ${GANADOR_EXTRA.cedulaTerminaEn}` : undefined}
              />
              <Texto>
                El boleto <Texto mono>{boleto}</Texto> ganó la {rifa.premio.nombre}. Clover ya le avisó al ganador.
              </Texto>
            </>
          )}
          <View onLayout={(e) => bajar("evidencia")(e.nativeEvent.layout.y)}>
            <Tarjeta>
              <Texto nivel="h3">Evidencia oficial</Texto>
              <Marcador icono="documento" texto="Captura del resultado oficial" style={{ aspectRatio: 16 / 9 }} />
              <Evidencia loteria={nombreLoteria} confirmado={`${formatearFecha(resultado.fecha)} · ${PUBLICACION.confirmado}`} />
              <Boton texto="Ver la evidencia" variante="secundario" icono="imagen" bloque onPress={() => setVisor(true)} />
            </Tarjeta>
          </View>
          {!sinVenderGanador ? (
            <View style={{ gap: espacio[4] }} onLayout={(e) => bajar("verificacion")(e.nativeEvent.layout.y)}>
              <Texto nivel="h3">Verificación del ganador</Texto>
              <LineaTiempo pasos={pasosVerificacion} />
              {plazoReclamo ? (
                <View style={{ gap: espacio[2], alignItems: "flex-start" }}>
                  <Texto nivel="pie" tono="secundario">
                    El ganador tiene {plazoReclamo.texto} desde el sorteo para reclamar el premio.
                  </Texto>
                  <ChipOrigen origen={plazoReclamo.origen} />
                </View>
              ) : null}
              {verificado ? (
                <Aviso tipo="exito" icono="verificado" texto={`Clover verificó la identidad del ganador el ${fechaVerificado}. Ya puedes coordinar la entrega.`} />
              ) : variante === "rechazada" ? (
                <Aviso icono="alerta" texto="Clover no pudo verificar la identidad del ganador. Lo estamos revisando con él. Te contamos el resultado en esta pantalla." />
              ) : (
                <Aviso icono="reloj" texto="Clover está verificando la identidad del ganador con su cédula y una selfie. No necesitas hacer nada por ahora. Te avisamos cuando termine." />
              )}
            </View>
          ) : null}
        </>
      ) : (
        <Aviso icono="reloj" texto="Aún no hay resultado de este sorteo." />
      )}

      <BloqueGris icono="sorteo" titulo="Cómo se elige al ganador">
        <Texto>{textoAyudaSorteo(tamano, rifa.loteria, fechaSorteo)}</Texto>
        <Texto>Si el número ganador no se vendió, la rifa queda «Próximo a reprogramar»: Clover le pide al operador una nueva fecha de sorteo para los boletos vendidos.</Texto>
      </BloqueGris>

      {!cerradas ? (
        <Boton
          texto="Escribir en el canal de la rifa"
          variante="texto"
          icono="canal"
          onPress={() => router.push(`/mensajes/canal/${rifa.id}`)}
          style={{ alignSelf: "flex-start", marginLeft: -espacio[2] }}
        />
      ) : null}

      <Hoja
        visible={visor}
        onCerrar={() => setVisor(false)}
        titulo="Evidencia oficial"
        alta
        accion={<Boton texto="Descargar" icono="descargar" bloque onPress={() => (setVisor(false), toast.mostrar("Descargamos la evidencia oficial"))} />}
      >
        <Marcador icono="documento" texto="Captura del resultado oficial" style={{ aspectRatio: 3 / 4 }} />
        {resultado ? <Evidencia loteria={nombreLoteria} confirmado={`${formatearFecha(resultado.fecha)} · ${PUBLICACION.confirmado}`} /> : null}
      </Hoja>
    </Pantalla>
  );
}

function CuentaSorteo({ hasta, ayuda }: { hasta: string; ayuda: string }) {
  const s = useCuentaRegresiva(ESCENA.cierre, hasta);
  return (
    <Tarjeta>
      <Texto nivel="pie">El sorteo empieza en</Texto>
      <Texto nivel="h2" mono accessibilityLabel={`El sorteo empieza en ${formatearCuenta(s)}`}>
        {formatearCuenta(s)}
      </Texto>
      <Texto nivel="pie" mono tono="secundario">
        {ayuda}
      </Texto>
    </Tarjeta>
  );
}

function Evidencia({ loteria: l, confirmado }: { loteria: string; confirmado: string }) {
  const filas = [
    ["FUENTE 1", `Sitio oficial de la ${l}`, false],
    ["FUENTE 2", "Acta del sorteo publicada por la lotería", false],
    ["CONFIRMADO POR CLOVER", confirmado, true],
  ] as const;
  return (
    <View style={{ gap: espacio[3] }}>
      {filas.map(([r, v, esMono]) => (
        <View key={r} style={{ gap: 2 }} accessible accessibilityLabel={`${r.toLowerCase()}: ${v}`}>
          <Rotulo>{r}</Rotulo>
          <Texto mono={esMono}>{v}</Texto>
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  progreso: { flexDirection: "row", alignItems: "center", gap: espacio[3] },
});
