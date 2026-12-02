/**
 * R14 · Panel de la rifa: ventas en vivo (arrastrar para actualizar y cada 30 segundos), cuenta
 * regresiva al cierre (la fecha de cierre la da la rifa: Coljuegos 2025, A-01), sello de garantías, mapa de números por bloques, compradores, enlace y
 * piezas para compartir.
 * Variantes (`?variante=`): en-vivo · cargando · sin-ventas · error · copiado · bloque ·
 * cerradas · solo-lectura. `?seccion=garantias|mapa|compradores|compartir` baja hasta esa parte.
 *
 * Transparencia del sorteo (`diseno/sorteo/`): la tarjeta «Sello de tus boletos» («N de M sellados») lleva a TR3
 * (`/rifa/[id]/sello`) cuando el repositorio tiene el sello de la rifa; en las rifas con número aleatorio, la tarjeta
 * «Día del sorteo» lleva a TR2 (`/rifa/[id]/sorteo`) y la lotería se cambia por «Número aleatorio en vivo».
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
} from "@clover/datos-rifadores";
import * as Clipboard from "expo-clipboard";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ScrollView, Share, StyleSheet, View, type ScrollViewInstance, type ScrollViewProps } from "react-native";
import { useCarga } from "@/datos/repositorio";
import { Aviso, Boton, BotonIcono, ErrorCarga, Fila, Hoja, Icono, Lista, Pantalla, Progreso, Segmentado, Tarjeta, Texto, Campo, type NombreIcono } from "@/locales";
import { claro, color, esquina, espacio } from "@/tema";
import { COMPRADORES, ENLACES, ESCENA, type CompradorPanel } from "@/flujos/f6/complementos";
import { CajaIcono, ChipEstado, Esqueleto, FilaDato, Hueso, HuesosFilas, Marcador, Toast, useCuentaRegresiva, useToast } from "@/flujos/f6/componentes";
import {
  cierreDeVentas,
  elegirVariante,
  formatearCuenta,
  fraseCierre,
  mensajeCompartir,
  porcentajeVendido,
  reglaCorta,
  reglaCortaAleatorio,
  textoCierre,
  type CierreVentas,
} from "@/flujos/f6/logica";
import { IconoSorteo, type NombreIconoSorteo } from "@/flujos/f6/iconos-sorteo";
import { MapaNumeros } from "@/flujos/f6/mapa";
import { textoDemorados, textoSellados } from "@/flujos/f6/sello";
import { Miniatura, PIEZAS, type DatosPieza, type TipoPieza } from "@/flujos/f6/piezas";
import { InsigniaVerificado } from "@clover/ui-movil";

const VARIANTES = ["en-vivo", "cargando", "sin-ventas", "error", "copiado", "bloque", "cerradas", "solo-lectura"] as const;
type Variante = (typeof VARIANTES)[number];
type Seccion = "garantias" | "mapa" | "compradores" | "compartir";

export default function PanelRifa() {
  const params = useLocalSearchParams<{ id: string; variante?: string; seccion?: string }>();
  const id = params.id ?? "RF-00142";
  const variante: Variante = elegirVariante(params.variante, VARIANTES, "en-vivo");
  const seccion = params.seccion as Seccion | undefined;

  const datos = useCarga(
    async (repo) => {
      const [rifa, rifador, reglas, ventas, bloques, resultado, sello] = await Promise.all([
        repo.obtenerRifa(id),
        repo.obtenerRifador(),
        repo.obtenerReglas(),
        repo.obtenerVentas(id),
        repo.obtenerBloques(id),
        repo.obtenerResultado(id),
        // TR3: sin sello (o si la API aún no lo tiene) la tarjeta no se muestra.
        repo.obtenerSello(id).catch(() => null),
      ]);
      return { rifa, rifador, reglas, ventas, bloques, resultado, sello };
    },
    [id],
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

  const toast = useToast();
  const [menu, setMenu] = useState(false);
  const [pieza, setPieza] = useState<TipoPieza>("historia");
  const { mostrar } = toast;
  const listo = datos.estado === "listo";
  useEffect(() => {
    if (variante === "copiado" && listo) mostrar("Enlace copiado");
  }, [variante, mostrar, listo]);

  // Bajar a una sección (para revisar las mesas «desplazadas»).
  const scroll = useRef<ScrollViewInstance>(null);
  const bajar = (s: Seccion) => (y: number) => {
    if (seccion === s) setTimeout(() => scroll.current?.scrollTo({ y: Math.max(0, y - espacio[2]), animated: false }), 50);
  };

  const titulo = datos.estado === "listo" ? datos.datos.rifa.titulo : undefined;
  const cabecera = {
    titulo,
    atras: () => (router.canGoBack() ? router.back() : router.replace("/mis-rifas")),
    acciones: <BotonIcono icono="mas-opciones" etiqueta="Más opciones" onPress={() => setMenu(true)} />,
  };

  if (datos.estado === "error") {
    return (
      <Pantalla cabecera={cabecera}>
        <ErrorCarga mensaje={datos.error} onReintentar={datos.reintentar} />
      </Pantalla>
    );
  }

  if (datos.estado === "cargando" || variante === "cargando") {
    return (
      <Pantalla cabecera={cabecera} accion={<Boton texto="Compartir" icono="compartir" bloque deshabilitado />}>
        <Esqueleto>
          <View style={{ flexDirection: "row", gap: espacio[3] }}>
            <Hueso ancho={64} alto={64} />
            <View style={{ flex: 1, gap: espacio[2] }}>
              <Hueso ancho="40%" />
              <Hueso ancho="80%" />
              <Hueso ancho="60%" />
            </View>
          </View>
          <Tarjeta>
            <Hueso ancho="50%" alto={40} />
            <Hueso alto={8} />
          </Tarjeta>
          <HuesosFilas n={10} alto={32} />
          <HuesosFilas n={5} alto={48} />
        </Esqueleto>
      </Pantalla>
    );
  }

  const { rifa, rifador, reglas, ventas, resultado, sello } = datos.datos;
  const aleatorio = rifa.tipoSorteo === "aleatorio";
  const tamano = tamanoDe(rifa.boletos, reglas.tamanos);
  const cifras = tamano.cifras;
  const sinVentas = variante === "sin-ventas";
  const cerrado = variante === "cerradas" || variante === "solo-lectura";
  const conError = variante === "error";
  const escena = sinVentas ? ESCENA.sinVentas : ESCENA.hoy;
  const horaEscena = formatearHora(escena);
  const nombreLoteria = aleatorio ? NOMBRE_ALEATORIO : loteria(rifa.loteria).nombre;
  // A-01: la fecha de cierre la da la rifa; solo con la regla vieja («horas_antes») se calcula.
  const cierre = cierreDeVentas(rifa, reglas, resultado);
  const cuandoCierre = cierre ? `el ${formatearFecha(cierre.fecha)} a las ${cierre.hora}` : undefined;
  const enlace = ENLACES[rifa.id] ?? rifa.enlace;

  const vendidos = sinVentas ? 0 : cerrado ? (resultado?.vendidosAlCierre ?? ventas.vendidos) : ventas.vendidos;
  const reservados = sinVentas || cerrado ? 0 : ventas.reservados;
  const disponibles = rifa.boletos - vendidos - reservados;
  const pct = porcentajeVendido(vendidos, rifa.boletos);
  const recaudo = vendidos * rifa.precio;
  const hoy = sinVentas ? { boletos: 0, recaudo: 0 } : ventas.hoy;
  const compradores = sinVentas ? [] : (COMPRADORES[rifa.id] ?? []);
  const numCompradores = sinVentas ? 0 : ventas.compradoresDistintos;

  const bloques: BloqueNumeros[] = sinVentas
    ? datos.datos.bloques.map((b) => ({ ...b, vendidos: 0, reservados: 0, disponibles: b.hasta - b.desde + 1 }))
    : datos.datos.bloques;

  const adelanto = calcularAdelanto({ boletos: rifa.boletos, precio: rifa.precio, valorPremio: rifa.premio.valor, porcentajes: reglas.porcentajes, polizaPropia: rifa.poliza?.modo === "propia" });
  const autorizada = rifa.linea.find((h) => h.estado === "Autorizada");

  const mensaje = mensajeCompartir({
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
  });
  const datosPieza: DatosPieza = {
    premio: rifa.premio.nombre,
    valorPremio: rifa.premio.valor,
    precio: rifa.precio,
    boletos: rifa.boletos,
    fechaSorteo: rifa.fechaSorteo,
    horaSorteo: rifa.horaSorteo,
    loteria: nombreLoteria,
    reglaCorta: aleatorio ? reglaCortaAleatorio(tamano) : reglaCorta(tamano),
    autorizacion: rifa.autorizacion,
    rifador: rifador.nombre,
    enlace,
    mensaje,
  };

  const copiar = async () => {
    await Clipboard.setStringAsync(`https://${enlace}`);
    toast.mostrar("Enlace copiado");
  };
  const compartir = () => {
    const nombre = PIEZAS.find((x) => x.tipo === pieza)?.nombre ?? "";
    void Share.share({ message: mensaje, title: `${rifa.premio.nombre} · ${nombre}` });
  };

  const accion = cerrado ? (
    variante === "solo-lectura" ? (
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Boton texto="Sorteo y resultado" variante="texto" onPress={() => router.push(`/rifa/${rifa.id}/sorteo?variante=verificado`)} />
        <Boton texto="Entrega" variante="texto" onPress={() => router.push(`/rifa/${rifa.id}/entrega?variante=validada`)} />
        <Boton texto="Liquidación" variante="texto" onPress={() => router.push(`/rifa/${rifa.id}/liquidacion`)} />
      </View>
    ) : undefined
  ) : (
    <>
      <Toast texto={toast.texto} />
      <Boton texto="Compartir" icono="compartir" bloque onPress={compartir} />
    </>
  );

  const scrollProps = { ref: scroll } as ScrollViewProps;

  return (
    <Pantalla
      cabecera={cabecera}
      accion={accion}
      onActualizar={enVivo || conError ? () => (setTirando(true), recargar()) : undefined}
      actualizando={tirando && datos.actualizando}
      scrollProps={scrollProps}
    >
      {/* Encabezado de la rifa */}
      <View style={estilos.encabezado}>
        <Marcador icono="premio" style={{ width: 64, height: 64 }} />
        <View style={{ flex: 1, gap: 4, alignItems: "flex-start" }}>
          <ChipEstado texto={variante === "solo-lectura" ? "Liquidada" : variante === "cerradas" ? "Ventas cerradas" : rifa.estado} />
          <View style={estilos.linea}>
            <Icono nombre="fecha" tamano={16} />
            <Texto nivel="dato">
              Sorteo {formatearFecha(rifa.fechaSorteo)} · {rifa.horaSorteo}
            </Texto>
          </View>
          <Texto>{nombreLoteria}</Texto>
          <Texto>
            Boleto <Texto mono>{formatearPesos(rifa.precio)}</Texto> · <Texto mono>{formatearCantidad(rifa.boletos)}</Texto> boletos
          </Texto>
          {rifa.autorizacion ? (
            <Texto nivel="dato" tono="secundario">
              {rifa.autorizacion}
            </Texto>
          ) : null}
        </View>
      </View>

      {conError ? (
        <Aviso icono="alerta" texto={`No pudimos actualizar las ventas. Lo que ves es de las ${horaEscena}.`} accion={<Boton texto="Reintentar" variante="texto" onPress={() => (setTirando(true), recargar())} style={{ alignSelf: "flex-start", marginLeft: -espacio[2] }} />} />
      ) : null}

      {/* Ventas */}
      <Tarjeta>
        <View style={estilos.cabeza}>
          <Texto nivel="pie">{cerrado ? (cuandoCierre ? `Ventas cerradas ${cuandoCierre}` : "Ventas cerradas") : "Ventas en vivo"}</Texto>
          {!cerrado ? (
            <Texto nivel="pie" mono tono="secundario" accessibilityLiveRegion="polite">
              {datos.actualizando ? "Actualizando…" : `Actualizado ${horaEscena}`}
            </Texto>
          ) : null}
        </View>
        <View>
          <Texto nivel="h1" mono tono={conError ? "secundario" : "primario"}>
            {formatearCantidad(vendidos)}
          </Texto>
          <Texto tono="secundario">
            de <Texto mono tono="secundario">{formatearCantidad(rifa.boletos)}</Texto> boletos vendidos
          </Texto>
        </View>
        <View style={estilos.progreso} accessible accessibilityRole="progressbar" accessibilityLabel={`${pct} % vendido: ${formatearCantidad(vendidos)} de ${formatearCantidad(rifa.boletos)} boletos`}>
          <View style={{ flex: 1 }}>
            <Progreso valor={pct} />
          </View>
          <Texto nivel="dato" style={{ minWidth: 40, textAlign: "right" }}>
            {pct} %
          </Texto>
        </View>
        <View>
          <FilaDato etiqueta="Recaudo" valor={formatearPesos(recaudo)} gris={conError} />
          {cerrado ? (
            <FilaDato etiqueta="Sin vender" valor={`${formatearCantidad(rifa.boletos - vendidos)} boletos`} linea={false} />
          ) : (
            <>
              <FilaDato etiqueta="Vendidos hoy" valor={`${formatearCantidad(hoy.boletos)} ${hoy.boletos === 1 ? "boleto" : "boletos"} · ${formatearPesos(hoy.recaudo)}`} gris={conError} />
              <FilaDato etiqueta="Reservados ahora" valor={formatearCantidad(reservados)} gris={conError} />
              <FilaDato etiqueta="Disponibles" valor={formatearCantidad(disponibles)} gris={conError} linea={false} />
            </>
          )}
        </View>
        {!cerrado ? (
          <Texto nivel="pie" tono="secundario">
            {reglas.reservaMinutos
              ? `Un número reservado vuelve a estar disponible si no se paga en ${reglas.reservaMinutos} minutos.`
              : "Un número reservado vuelve a estar disponible si no se paga a tiempo."}
          </Texto>
        ) : null}
      </Tarjeta>

      {/* Cierre de ventas */}
      {variante === "cerradas" ? (
        <Aviso
          icono="reloj"
          texto={`${cuandoCierre ? `Las ventas se cerraron ${cuandoCierre}.` : "Las ventas se cerraron."} Vendiste ${formatearCantidad(vendidos)} de ${formatearCantidad(rifa.boletos)} boletos.`}
          accion={
            <Boton
              texto="Ver el sorteo"
              onPress={() => router.push(aleatorio ? `/rifa/${rifa.id}/sorteo` : `/rifa/${rifa.id}/sorteo?variante=cerradas`)}
              style={{ alignSelf: "flex-start", marginTop: espacio[2] }}
            />
          }
        />
      ) : !cerrado && cierre ? (
        <CuentaCierre desde={escena} cierre={cierre} />
      ) : null}

      {/* TR2 · Día del sorteo con número aleatorio */}
      {aleatorio && variante !== "solo-lectura" ? (
        <TarjetaEntrada
          icono="en-vivo"
          titulo="Día del sorteo"
          detalle={`${formatearFecha(rifa.fechaSorteo)} · ${rifa.horaSorteo}`}
          texto="Número aleatorio en vivo. Clover conduce y transmite el sorteo; tú compartes el enlace."
          onPress={() => router.push(`/rifa/${rifa.id}/sorteo`)}
        />
      ) : null}

      {/* Garantías */}
      {!sinVentas ? (
        <View onLayout={(e) => bajar("garantias")(e.nativeEvent.layout.y)}>
          <Garantias
            filas={[
              { nombre: "Rifador verificado", icono: "insignia", detalle: `${rifador.nombre}${rifador.nit ? ` · NIT ${rifador.nit}` : ""}`, ok: rifador.verificado },
              { nombre: "Premio verificado", icono: "premio", detalle: "Factura y serial revisados por Clover", ok: rifa.evidencias.every((e) => e.estado === "Aprobada") },
              ...(rifa.autorizacion
                ? [{ nombre: `Autorización ${rifa.autorizacion}`, icono: "autorizacion" as const, detalle: autorizada ? `Autorizada el ${formatearFecha(autorizada.fecha)}` : "Autorizada", ok: true }]
                : []),
              ...(rifa.poliza
                ? [{ nombre: "Póliza vigente", icono: "poliza" as const, detalle: `${rifa.poliza.numero ?? "Póliza"} · ${rifa.poliza.modo === "aliada" ? "Aseguradora aliada" : "Póliza propia"}`, ok: rifa.poliza.vigente }]
                : []),
              { nombre: "Derechos pagados", icono: "derechos-pagados", detalle: `${formatearPesos(adelanto.derechos)}${rifa.comprobanteDerechos ? ` · ${rifa.comprobanteDerechos}` : ""}`, ok: Boolean(rifa.comprobanteDerechos) },
            ]}
            onDescargar={(n) => toast.mostrar(`Descargamos: ${n}`)}
          />
        </View>
      ) : null}

      {/* TR3 · Sello de los boletos */}
      {sello && !sinVentas ? (
        <TarjetaEntrada
          icono="huella"
          titulo="Sello de tus boletos"
          detalle={textoSellados(sello)}
          texto={sello.demorados > 0 ? `${textoDemorados(sello.demorados)}. Clover los reintenta solo.` : "Cada boleto vendido queda con un sello público."}
          onPress={() => router.push(`/rifa/${rifa.id}/sello`)}
        />
      ) : null}

      {/* Mapa de números */}
      <View onLayout={(e) => bajar("mapa")(e.nativeEvent.layout.y)}>
        <MapaNumeros
          rifaId={rifa.id}
          boletos={rifa.boletos}
          cifras={cifras}
          conteo={{ vendidos, reservados, disponibles }}
          bloques={bloques}
          vacio={sinVentas}
          horaEscena={horaEscena}
          fechaEscena={escena}
          compradores={compradores}
          inicial={variante === "bloque" ? 427 % rifa.boletos : undefined}
        />
      </View>

      {/* Compradores */}
      <View onLayout={(e) => bajar("compradores")(e.nativeEvent.layout.y)}>
        <Compradores compradores={compradores} total={numCompradores} onCopiar={copiar} />
      </View>

      {/* Comparte tu rifa */}
      {!cerrado ? (
        <View onLayout={(e) => bajar("compartir")(e.nativeEvent.layout.y)} style={{ gap: espacio[4] }}>
          <Texto nivel="h3">Comparte tu rifa</Texto>
          <View style={estilos.enlace}>
            <Icono nombre="enlace" tamano={20} />
            <Texto nivel="dato" numberOfLines={1} style={{ flex: 1 }}>
              {enlace}
            </Texto>
            <Boton texto="Copiar" variante="secundario" onPress={copiar} etiqueta={`Copiar el enlace ${enlace}`} style={{ paddingHorizontal: espacio[4] }} />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: espacio[3], paddingVertical: 4, paddingRight: espacio[4] }} style={{ marginRight: -espacio[4] }}>
            {PIEZAS.map((x) => (
              <Miniatura key={x.tipo} tipo={x.tipo} nombre={x.nombre} medida={x.medida} d={datosPieza} elegida={pieza === x.tipo} onPress={() => setPieza(x.tipo)} />
            ))}
          </ScrollView>
          <Boton texto="Descargar el código QR de la rifa" variante="texto" icono="qr" onPress={() => toast.mostrar("Descargamos el código QR de la rifa")} style={{ alignSelf: "flex-start", marginLeft: -espacio[2] }} />
          <Texto nivel="pie" tono="secundario">
            Las piezas se generan con los datos de tu rifa. El texto legal no se puede quitar.
          </Texto>
        </View>
      ) : null}

      {cerrado ? <Toast texto={toast.texto} flotante={false} /> : null}

      <Hoja visible={menu} onCerrar={() => setMenu(false)} accion={<Boton texto="Cancelar" variante="texto" onPress={() => setMenu(false)} />}>
        <Lista>
          <Fila titulo="Ver la ficha pública" icono="ojo" onPress={() => (setMenu(false), router.push("/cuenta/perfil-publico"))} />
          <Fila titulo="Descargar el reporte de ventas (PDF)" icono="descargar" onPress={() => (setMenu(false), toast.mostrar("Descargamos el reporte de ventas"))} />
          <Fila titulo="Ir al canal de la rifa" icono="canal" onPress={() => (setMenu(false), router.push(`/mensajes/canal/${rifa.id}`))} />
          <Fila titulo="Ver las preguntas de la rifa" icono="preguntar" onPress={() => (setMenu(false), router.push("/mensajes/preguntas"))} />
          <Fila titulo="Ayuda con esta rifa" icono="info" onPress={() => (setMenu(false), router.push("/cuenta/historial?segmento=soporte"))} />
        </Lista>
      </Hoja>
    </Pantalla>
  );
}

// ---------------------------------------------------------------- Entradas a TR2 y TR3

const NOMBRE_ALEATORIO = "Número aleatorio en vivo";

function TarjetaEntrada({ icono, titulo, detalle, texto, onPress }: { icono: NombreIconoSorteo; titulo: string; detalle: string; texto: string; onPress: () => void }) {
  return (
    <Tarjeta onPress={onPress} etiqueta={`${titulo}: ${detalle}. ${texto}`}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }}>
        <View style={estilos.cajaSorteo}>
          <IconoSorteo nombre={icono} tamano={20} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Texto nivel="cuerpoFuerte">{titulo}</Texto>
          <Texto nivel="dato">{detalle}</Texto>
          <Texto nivel="pie" tono="secundario">
            {texto}
          </Texto>
        </View>
        <Icono nombre="adelante" tamano={20} />
      </View>
    </Tarjeta>
  );
}

// ---------------------------------------------------------------- Cuenta regresiva

function CuentaCierre({ desde, cierre }: { desde: string; cierre: CierreVentas }) {
  const s = useCuentaRegresiva(desde, cierre.instante);
  const frase = fraseCierre(cierre);
  return (
    <Tarjeta>
      <Texto nivel="pie">Cierre de ventas en</Texto>
      <Texto nivel="h2" mono accessibilityLabel={`Cierre de ventas en ${formatearCuenta(s)}`}>
        {formatearCuenta(s)}
      </Texto>
      <Texto nivel="pie" tono="secundario" accessibilityLabel={textoCierre(cierre)}>
        {frase.antes}
        <Texto nivel="pie" mono tono="secundario">
          {formatearFecha(cierre.fecha)}
        </Texto>{" "}
        a las{" "}
        <Texto nivel="pie" mono tono="secundario">
          {cierre.hora}
        </Texto>
        {frase.despues}
      </Texto>
    </Tarjeta>
  );
}

// ---------------------------------------------------------------- Sello de garantías

interface FilaGarantia {
  nombre: string;
  /** Ícono de línea de la garantía; la del rifador lleva la insignia de verificado. */
  icono: NombreIcono | "insignia";
  detalle: string;
  ok: boolean;
}

function Garantias({ filas, onDescargar }: { filas: FilaGarantia[]; onDescargar: (n: string) => void }) {
  const [abierta, setAbierta] = useState(false);
  const ok = filas.filter((f) => f.ok).length;
  return (
    <View style={{ gap: espacio[3] }}>
      <Tarjeta style={{ padding: 0, gap: 0 }}>
        <View style={[estilos.cabeza, { padding: espacio[4], alignItems: "center" }]}>
          <Texto nivel="h3">Garantías de esta rifa</Texto>
          <ChipEstado texto={`${ok} de ${filas.length}`} tipo="exito" />
        </View>
        {filas.map((f) => (
          <View key={f.nombre} style={estilos.garantia} accessible accessibilityLabel={`${f.nombre}: ${f.detalle}. ${f.ok ? "Verificado" : "Pendiente"}`}>
            {f.icono === "insignia" ? (
              <View style={estilos.cajaInsignia}>
                <InsigniaVerificado tamano={24} decorativo />
              </View>
            ) : (
              <CajaIcono icono={f.icono} />
            )}
            <View style={{ flex: 1, gap: 2 }}>
              <Texto nivel="cuerpoFuerte">{f.nombre}</Texto>
              <Texto nivel="pie" mono tono="secundario">
                {f.detalle}
              </Texto>
            </View>
            <Icono nombre={f.ok ? "check-circulo" : "reloj"} tamano={20} color={f.ok ? claro.textoVerde : claro.texto2} />
          </View>
        ))}
      </Tarjeta>
      <Boton texto="Ver los comprobantes" variante="texto" onPress={() => setAbierta(true)} style={{ alignSelf: "flex-start", marginLeft: -espacio[2] }} />
      <Texto nivel="pie" tono="secundario">
        Tus compradores ven este mismo sello en la ficha de la rifa y en su boleto.
      </Texto>
      <Hoja visible={abierta} onCerrar={() => setAbierta(false)} titulo="Garantías de esta rifa" alta>
        <Lista>
          {filas.map((f) => (
            <View key={f.nombre} style={estilos.garantia}>
              <CajaIcono icono="documento" />
              <View style={{ flex: 1, gap: 2 }}>
                <Texto nivel="cuerpoFuerte">{f.nombre}</Texto>
                <Texto nivel="pie" mono tono="secundario">
                  {f.detalle}
                </Texto>
              </View>
              <Boton texto="Descargar" variante="secundario" etiqueta={`Descargar el comprobante: ${f.nombre}`} onPress={() => onDescargar(f.nombre)} style={{ paddingHorizontal: espacio[3] }} />
            </View>
          ))}
        </Lista>
      </Hoja>
    </View>
  );
}

// ---------------------------------------------------------------- Compradores

type Orden = "recientes" | "boletos";

function FilaComprador({ c }: { c: CompradorPanel }) {
  const boletos = `${formatearCantidad(c.boletos)} ${c.boletos === 1 ? "boleto" : "boletos"}`;
  return (
    <View style={estilos.comprador} accessible accessibilityLabel={`${c.alias}, ${c.nombreParcial}. ${boletos}, hoy a las ${c.hora}${c.numero !== undefined ? `. Boleto ${formatearBoleto(c.numero)}` : ""}`}>
      <View style={estilos.inicial}>
        <Texto nivel="cuerpoFuerte">{c.alias.charAt(0).toUpperCase()}</Texto>
      </View>
      <View style={{ flex: 1 }}>
        <Texto nivel="cuerpoFuerte">{c.alias}</Texto>
        <Texto nivel="pie" tono="secundario">
          {c.nombreParcial}
        </Texto>
      </View>
      <View style={{ alignItems: "flex-end" }}>
        <Texto nivel="dato">{boletos}</Texto>
        <Texto nivel="pie" mono tono="secundario">
          Hoy, {c.hora}
        </Texto>
      </View>
    </View>
  );
}

function ordenar(lista: CompradorPanel[], orden: Orden) {
  return orden === "boletos" ? [...lista].sort((a, b) => b.boletos - a.boletos) : lista;
}

function Compradores({ compradores, total, onCopiar }: { compradores: CompradorPanel[]; total: number; onCopiar: () => void }) {
  const [orden, setOrden] = useState<Orden>("recientes");
  const [todos, setTodos] = useState(false);
  const [filtro, setFiltro] = useState("");
  const opciones = [
    { valor: "recientes" as const, texto: "Más recientes" },
    { valor: "boletos" as const, texto: "Más boletos" },
  ];
  return (
    <View style={{ gap: espacio[3] }}>
      <View style={[estilos.cabeza, { alignItems: "center" }]}>
        <Texto nivel="h3">Compradores</Texto>
        <Texto nivel="dato">{formatearCantidad(total)}</Texto>
      </View>
      {total === 0 ? (
        <View style={{ alignItems: "center", gap: espacio[3], paddingVertical: espacio[5] }}>
          <CajaIcono icono="boleto" tamano={64} />
          <Texto nivel="h3" centrado>
            Aún no hay ventas
          </Texto>
          <Texto tono="secundario" centrado>
            Tu rifa ya está en venta. Comparte el enlace para que lleguen los primeros compradores.
          </Texto>
          <Boton texto="Copiar el enlace" variante="secundario" icono="copiar" onPress={onCopiar} />
        </View>
      ) : (
        <>
          <Segmentado etiqueta="Ordenar compradores" opciones={opciones} valor={orden} onCambiar={setOrden} />
          <Texto nivel="pie" tono="secundario">
            Ves el alias y el nombre parcial de cada comprador. Los datos completos solo aparecen del ganador, cuando Clover verifique su identidad.
          </Texto>
          <Lista>
            {ordenar(compradores, orden).map((c) => (
              <FilaComprador key={c.alias} c={c} />
            ))}
          </Lista>
          <Boton texto={`Ver los ${formatearCantidad(total)} compradores`} variante="secundario" bloque onPress={() => setTodos(true)} />
          <Hoja visible={todos} onCerrar={() => setTodos(false)} titulo={`Compradores · ${formatearCantidad(total)}`} alta>
            <Campo etiqueta="Buscar por alias" value={filtro} onChangeText={setFiltro} autoCapitalize="none" accesorio={<Icono nombre="buscar" tamano={20} color={claro.texto2} />} />
            <Segmentado etiqueta="Ordenar compradores" opciones={opciones} valor={orden} onCambiar={setOrden} />
            <Lista>
              {ordenar(compradores, orden)
                .filter((c) => c.alias.includes(filtro.trim().toLowerCase()))
                .map((c) => (
                  <FilaComprador key={c.alias} c={c} />
                ))}
            </Lista>
          </Hoja>
        </>
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  cajaInsignia: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  cajaSorteo: { ...esquina.s, width: 40, height: 40, backgroundColor: claro.superficie, alignItems: "center", justifyContent: "center" },
  encabezado: { flexDirection: "row", gap: espacio[3], alignItems: "flex-start" },
  linea: { flexDirection: "row", alignItems: "center", gap: 6 },
  cabeza: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: espacio[3] },
  progreso: { flexDirection: "row", alignItems: "center", gap: espacio[3] },
  garantia: { flexDirection: "row", alignItems: "center", gap: espacio[3], paddingHorizontal: espacio[4], paddingVertical: espacio[3], borderTopWidth: 1, borderTopColor: claro.linea },
  comprador: { flexDirection: "row", alignItems: "center", gap: espacio[3], paddingVertical: espacio[3] },
  inicial: { width: 40, height: 40, borderRadius: 20, backgroundColor: color.neutro[100], alignItems: "center", justifyContent: "center" },
  enlace: {
    flexDirection: "row",
    alignItems: "center",
    gap: espacio[2],
    paddingVertical: 4,
    paddingRight: 4,
    paddingLeft: espacio[3],
    borderWidth: 1,
    borderColor: claro.linea,
    borderTopLeftRadius: 16,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
  },
});
