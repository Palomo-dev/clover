/**
 * R6 · Inicio: ventas de hoy, cupo del mes, rifas activas y pendientes; arrastrar para actualizar.
 * `?variante=` hoy (por defecto: los datos de ejemplo) · vacio · sin-cupo · sin-ventas ·
 * notificaciones · verificacion-pendiente · verificacion-rechazada · sin-conexion · cargando · error
 */
import { router, useLocalSearchParams, useNavigation } from "expo-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, View, type ScrollViewInstance } from "react-native";
import {
  calcularCupo,
  diasEntre,
  formatearCantidad,
  formatearFecha,
  formatearPesos,
  loteria,
  mesEnPalabras,
  type Rifa,
} from "@clover/datos-rifadores";
import { useCarga } from "@/datos/repositorio";
import { Aviso, Boton, BotonIcono, Cifra, Etiqueta, Icono, Logo, Pantalla, Separador, Tarjeta, Texto, type NombreIcono } from "@/locales";
import { usePermiso } from "@/permisos";
import { claro, color, esquina, espacio, margen, medida, radio } from "@/tema";
import { CajaIcono, Enlace, EnlaceEnLinea, Esqueleto, FilaPaso } from "@/flujos/f4/componentes";
import { cambiarAlta, useAlta } from "@/flujos/f4/estado";
import { HOY_ALTA, LINEA_VERIFICACION, RIFA_EN_REVISION } from "@/flujos/f4/historia";
import { fechaSaludo, textoCupo } from "@/flujos/f4/inicio";
import { nombreCorto } from "@/flujos/f4/perfil";

const VARIANTES = [
  "hoy",
  "vacio",
  "sin-cupo",
  "sin-ventas",
  "notificaciones",
  "verificacion-pendiente",
  "verificacion-rechazada",
  "sin-conexion",
  "cargando",
  "error",
] as const;
type Variante = (typeof VARIANTES)[number];

interface Tarea {
  icono: NombreIcono;
  texto: ReactNode;
  etiqueta: string;
  detalle?: ReactNode;
  ruta: string;
}

function horaAhora(): string {
  const d = new Date();
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export default function Inicio() {
  const p = useLocalSearchParams<{ variante?: string }>();
  const variante: Variante | undefined = VARIANTES.includes(p.variante as Variante) ? (p.variante as Variante) : undefined;
  const carga = useCarga(async (r) => {
    const [inicio, rifador, verificacion, preguntas, videos] = await Promise.all([
      r.obtenerInicio(),
      r.obtenerRifador(),
      r.obtenerVerificacion(),
      r.listarPreguntas(),
      r.listarVideos(),
    ]);
    return { inicio, rifador, verificacion, preguntas, videos };
  });
  const alta = useAlta();
  const notificaciones = usePermiso("notificaciones");
  const navigation = useNavigation();
  const scroll = useRef<ScrollViewInstance>(null);
  const [linea, setLinea] = useState(false);
  const [actualizado, setActualizado] = useState<string | null>(null);
  const tirando = useRef(false);

  // Tocar «Inicio» estando en Inicio sube al principio.
  useEffect(() => {
    const nav = navigation as unknown as { addListener: (e: string, f: () => void) => () => void; isFocused: () => boolean };
    return nav.addListener("tabPress", () => {
      if (nav.isFocused()) scroll.current?.scrollTo({ y: 0, animated: true });
    });
  }, [navigation]);

  // «Actualizado 9:41» durante 3 s tras arrastrar para actualizar.
  useEffect(() => {
    if (carga.actualizando || !tirando.current) return;
    tirando.current = false;
    setActualizado(horaAhora());
    const t = setTimeout(() => setActualizado(null), 3000);
    return () => clearTimeout(t);
  }, [carga.actualizando]);

  const cabecera = (
    <View style={[estilos.cabecera, linea && { borderBottomWidth: 1, borderBottomColor: claro.linea }]}>
      <Logo ancho={112} />
      <View>
        <BotonIcono icono="notificaciones" etiqueta={variante === "vacio" ? "Notificaciones" : "Notificaciones nuevas"} onPress={() => router.push("/cuenta/notificaciones")} />
        {variante !== "vacio" ? <View style={estilos.punto} importantForAccessibility="no" /> : null}
      </View>
    </View>
  );

  if (variante === "cargando" || (carga.estado === "cargando" && variante !== "error")) {
    return (
      <Pantalla cabecera={false} conPestanas fija>
        {cabecera}
        <View style={{ padding: margen, gap: espacio[5] }} accessibilityLabel="Cargando tu inicio" accessibilityLiveRegion="polite">
          <View style={{ gap: espacio[2] }}>
            <Esqueleto alto={32} ancho="70%" />
            <Esqueleto alto={14} ancho="35%" />
          </View>
          <Esqueleto alto={128} style={esquina.m} />
          <Esqueleto alto={160} style={esquina.m} />
          <Esqueleto alto={220} style={esquina.m} />
        </View>
      </Pantalla>
    );
  }

  if (variante === "error" || carga.estado !== "listo") {
    return (
      <Pantalla cabecera={false} conPestanas fija>
        {cabecera}
        <View style={estilos.vacio} accessibilityRole="alert">
          <CajaIcono icono="alerta" tamano={64} tamanoIcono={32} />
          <Texto nivel="h3" centrado>
            No pudimos cargar tu inicio.
          </Texto>
          <Texto tono="secundario" centrado>
            Revisa tu conexión e inténtalo de nuevo.
          </Texto>
          <Boton texto="Reintentar" variante="secundario" onPress={carga.reintentar} />
        </View>
      </Pantalla>
    );
  }

  const { inicio, rifador, verificacion, preguntas, videos } = carga.datos;
  const vacio = variante === "vacio";
  const sinCupo = variante === "sin-cupo";
  const hoy = vacio ? HOY_ALTA : inicio.hoy;
  const mes = mesEnPalabras(hoy);
  const maximo = inicio.cupo.maximo;
  const cupo = vacio
    ? { usadas: 0, maximo, proximaFecha: undefined as string | undefined }
    : sinCupo
      ? (() => {
          const c = calcularCupo(["2026-11-10", RIFA_EN_REVISION.enviada], hoy, maximo);
          return { usadas: c.usadas, maximo: c.maximo, proximaFecha: c.proximaFecha };
        })()
      : { usadas: inicio.cupo.usadas, maximo, proximaFecha: inicio.cupo.proximaFecha };
  const sinCupoReal = cupo.usadas >= cupo.maximo;
  const rifas = vacio ? [] : inicio.rifasActivas;
  const ventas = variante === "sin-ventas" ? { boletos: 0, recaudo: 0 } : inicio.ventasHoy;

  const estadoVerif =
    variante === "verificacion-pendiente"
      ? "pendiente"
      : variante === "verificacion-rechazada"
        ? "rechazada"
        : variante
          ? null
          : alta.videollamada || verificacion?.estado === "En revisión manual"
            ? "pendiente"
            : verificacion?.estado === "Rechazada"
              ? "rechazada"
              : null;
  const verNotificaciones =
    variante === "notificaciones" || (!variante && notificaciones.estado === "sin-pedir" && !alta.notifOfrecidaEnInicio);

  const tareas: Tarea[] = [];
  if (vacio) {
    tareas.push({ icono: "perfil", texto: "Completa tu perfil público", etiqueta: "Completa tu perfil público", ruta: "/cuenta/perfil-publico" });
    tareas.push({ icono: "banco", texto: "Registra tu cuenta bancaria", etiqueta: "Registra tu cuenta bancaria", ruta: "/cuenta/datos-bancarios?desde=inicio" });
  } else {
    if (!variante && alta.verificacionAMedias)
      tareas.push({ icono: "prueba-vida", texto: "Termina tu verificación", etiqueta: "Termina tu verificación", ruta: "/alta/verificacion" });
    if (!variante && alta.cuentaPendiente)
      tareas.push({ icono: "banco", texto: "Registra tu cuenta bancaria", etiqueta: "Registra tu cuenta bancaria", ruta: "/cuenta/datos-bancarios?desde=inicio" });
    const sinResponder = preguntas.filter((x) => !x.respuesta).length;
    if (sinResponder > 0) {
      const sobre = rifas[0]?.premio.categoria === "Motos" ? "la moto" : "tu rifa";
      tareas.push({
        icono: "preguntar",
        texto: (
          <Texto>
            Responde <Cifra>{sinResponder}</Cifra> {sinResponder === 1 ? "pregunta" : "preguntas"} sobre {sobre}
          </Texto>
        ),
        etiqueta: `Responde ${sinResponder} preguntas sobre ${sobre}`,
        ruta: "/mensajes/preguntas",
      });
    }
    if (inicio.mensajesSinLeer && inicio.mensajesSinLeer > 0)
      tareas.push({
        icono: "mensajes",
        texto: (
          <Texto>
            Tienes <Cifra>{inicio.mensajesSinLeer}</Cifra> mensajes sin leer
          </Texto>
        ),
        etiqueta: `Tienes ${inicio.mensajesSinLeer} mensajes sin leer`,
        ruta: "/mensajes",
      });
    videos
      .filter((v) => v.estado === "En revisión")
      .forEach((v) =>
        tareas.push({
          icono: "video",
          texto: `Tu video «${v.titulo}» está en revisión`,
          etiqueta: `Tu video «${v.titulo}» está en revisión, enviado ${formatearFecha(v.enviado)}`,
          detalle: (
            <Texto nivel="pie" mono tono="secundario">
              Enviado {formatearFecha(v.enviado)}
            </Texto>
          ),
          ruta: "/videos",
        }),
      );
  }

  const primera = rifas[0];
  const enRevision: Rifa | null =
    sinCupo && primera
    ? {
        ...primera,
        id: "RF-00151",
        titulo: RIFA_EN_REVISION.titulo,
        estado: "En revisión",
        enviada: RIFA_EN_REVISION.enviada,
      }
    : null;
  const listaRifas = enRevision ? [...rifas, enRevision] : rifas;

  return (
    <Pantalla cabecera={false} conPestanas fija>
      {cabecera}
      {variante === "sin-conexion" ? (
        <View style={estilos.banda} accessibilityLiveRegion="polite">
          <Texto nivel="pie">
            Sin conexión. Mostramos los datos de las <Cifra>9:41</Cifra>.
          </Texto>
        </View>
      ) : null}
      <ScrollView
        ref={scroll}
        style={{ flex: 1 }}
        contentContainerStyle={estilos.contenido}
        scrollEventThrottle={32}
        onScroll={(e) => setLinea(e.nativeEvent.contentOffset.y > 4)}
        refreshControl={
          <RefreshControl
            refreshing={carga.actualizando}
            onRefresh={() => {
              tirando.current = true;
              carga.recargar();
            }}
            tintColor={color.tinta}
          />
        }
      >
        <View style={{ gap: 2, paddingTop: espacio[2] }}>
          <Texto nivel="h2">Hola, {nombreCorto(rifador.nombre)}</Texto>
          <Texto nivel="pie" mono tono="secundario">
            {fechaSaludo(hoy)}
          </Texto>
          {actualizado ? (
            <Texto nivel="pie" tono="secundario" accessibilityLiveRegion="polite">
              Actualizado <Cifra>{actualizado}</Cifra>
            </Texto>
          ) : null}
        </View>

        {estadoVerif === "pendiente" ? (
          <Aviso tipo="info" icono="reloj">
            <Texto>
              Estamos revisando tu identidad. Respuesta a más tardar el <Cifra>{LINEA_VERIFICACION.revision.limiteDia}</Cifra>. Puedes
              preparar tu rifa como borrador. <EnlaceEnLinea onPress={() => router.push("/alta/estado")}>Ver estado</EnlaceEnLinea>
            </Texto>
          </Aviso>
        ) : estadoVerif === "rechazada" ? (
          <Aviso tipo="alerta">
            <Texto>
              Falta corregir una foto de tu verificación.{" "}
              <EnlaceEnLinea onPress={() => router.push("/alta/estado?variante=rechazada")}>Corregir</EnlaceEnLinea>
            </Texto>
          </Aviso>
        ) : null}

        {verNotificaciones ? (
          <Tarjeta>
            <View style={{ flexDirection: "row", gap: espacio[3], alignItems: "flex-start" }}>
              <View style={{ paddingTop: 2 }}>
                <Icono nombre="notificaciones" tamano={24} />
              </View>
              <View style={{ flex: 1, gap: espacio[1] }}>
                <Texto nivel="cuerpoFuerte">Entérate de cada venta</Texto>
                <Texto nivel="pie" tono="secundario">
                  Te avisamos de ventas, preguntas de compradores y del sorteo de tus rifas.
                </Texto>
              </View>
              <View style={{ marginTop: -12, marginRight: -12 }}>
                <BotonIcono icono="cerrar" etiqueta="Descartar" onPress={() => cambiarAlta({ notifOfrecidaEnInicio: true })} />
              </View>
            </View>
            <Boton
              texto="Activar notificaciones"
              variante="secundario"
              style={{ alignSelf: "flex-start" }}
              onPress={() => {
                cambiarAlta({ notifOfrecidaEnInicio: true, notifOfrecidaEnEstado: true });
                void notificaciones.pedir().then((e) => e === "negado" && cambiarAlta({ notifNegadas: true }));
              }}
            />
          </Tarjeta>
        ) : null}

        {!vacio ? (
          <Tarjeta style={{ gap: 2 }}>
            <Texto nivel="rotulo" style={{ marginBottom: espacio[1] }}>
              VENTAS DE HOY
            </Texto>
            <Texto nivel="h2" mono>
              {formatearCantidad(ventas.boletos)} boletos
            </Texto>
            {ventas.boletos > 0 ? (
              <>
                <Texto mono tono="secundario">
                  {formatearPesos(ventas.recaudo)}
                </Texto>
                <Texto nivel="pie" tono="secundario" style={{ marginTop: espacio[1] }}>
                  En todas tus rifas en venta.
                </Texto>
              </>
            ) : (
              <View style={{ marginTop: espacio[1] }}>
                <Texto nivel="pie" tono="secundario">
                  Hoy aún no hay ventas. Compartir tu rifa ayuda.
                </Texto>
                {primera ? <Enlace texto="Compartir" onPress={() => router.push(`/rifa/${primera.id}/panel`)} /> : null}
              </View>
            )}
          </Tarjeta>
        ) : null}

        <Tarjeta variante="gris" style={{ gap: espacio[2] }}>
          <View style={estilos.cupo} accessible accessibilityRole="image" accessibilityLabel={`${cupo.usadas} de ${cupo.maximo} rifas usadas`}>
            {Array.from({ length: cupo.maximo }, (_, i) => (
              <View key={i} style={[estilos.segmento, i < cupo.usadas && { backgroundColor: color.tinta, borderColor: color.tinta }]} />
            ))}
            <Texto nivel="pie" mono style={{ marginLeft: espacio[1] }}>
              {cupo.usadas} de {cupo.maximo}
            </Texto>
          </View>
          <Texto nivel="cuerpoFuerte">
            <ConCifras texto={textoCupo(cupo.usadas, cupo.maximo, mes, cupo.proximaFecha)} />
          </Texto>
          <Texto nivel="pie" tono="secundario">
            Cuentan por el mes en que envías la rifa a revisión.
          </Texto>
          {sinCupoReal ? (
            <Boton texto="Preparar un borrador" variante="secundario" bloque style={{ marginTop: espacio[2] }} onPress={() => router.push("/crear-rifa/premio")} />
          ) : (
            <Boton texto="Crear rifa" bloque style={{ marginTop: espacio[2] }} onPress={() => router.push("/crear-rifa/premio")} />
          )}
        </Tarjeta>

        {vacio ? (
          <View style={estilos.vacioCompacto}>
            <CajaIcono icono="premio" tamano={64} tamanoIcono={32} />
            <Texto nivel="h3" centrado>
              Aún no tienes rifas
            </Texto>
            <Texto tono="secundario" centrado>
              Te guiamos paso a paso: premio, boletos, sorteo, evidencias y póliza. La revisamos contigo antes de publicarla.
            </Texto>
          </View>
        ) : (
          <View style={{ gap: espacio[3] }}>
            <TituloConCuenta titulo="Rifas activas" cuenta={listaRifas.length} />
            {listaRifas.map((r) => (
              <TarjetaRifa key={r.id} rifa={r} hoy={hoy} />
            ))}
            <Enlace texto="Ver todas mis rifas" onPress={() => router.push("/mis-rifas")} />
          </View>
        )}

        {tareas.length > 0 ? (
          <View style={{ gap: espacio[1] }}>
            <TituloConCuenta titulo="Pendientes" cuenta={tareas.length} />
            <View>
              {tareas.map((t, i) => (
                <View key={t.etiqueta}>
                  {i > 0 ? <Separador /> : null}
                  <FilaPaso icono={t.icono} titulo={t.texto} detalle={t.detalle} etiqueta={t.etiqueta} onPress={() => router.push(t.ruta as never)} />
                </View>
              ))}
            </View>
            {vacio ? <Enlace texto="Repasa las seis reglas" onPress={() => router.push("/alta/bienvenida?modo=lectura")} /> : null}
          </View>
        ) : null}
      </ScrollView>
    </Pantalla>
  );
}

/** Pone en Mono las cifras y fechas de un texto. */
function ConCifras({ texto }: { texto: string }) {
  const partes = texto.split(/(\d[\d./]*\d|\d)/);
  return (
    <>
      {partes.map((p, i) => (i % 2 === 1 ? <Cifra key={i}>{p}</Cifra> : p))}
    </>
  );
}

function TituloConCuenta({ titulo, cuenta }: { titulo: string; cuenta: number }) {
  return (
    <Texto nivel="h3">
      {titulo}{" "}
      <Texto nivel="pie" mono tono="secundario">
        {cuenta}
      </Texto>
    </Texto>
  );
}

/** «Sorteo 15/01/2027 · 23:00»: la fecha y la hora no se parten; si no caben, bajan juntas. */
function SinPartir({ antes, dato }: { antes: string; dato: string }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap" }} accessible accessibilityLabel={`${antes}${dato}`}>
      <Texto nivel="dato" tono="secundario">
        {antes.trimEnd()}{" "}
      </Texto>
      <Texto nivel="dato" tono="secundario">
        {dato}
      </Texto>
    </View>
  );
}

function TarjetaRifa({ rifa, hoy }: { rifa: Rifa; hoy: string }) {
  const enVenta = rifa.estado === "En venta";
  const pct = Math.round((rifa.vendidos / rifa.boletos) * 100);
  const disponibles = rifa.boletos - rifa.vendidos - rifa.reservados;
  const faltan = diasEntre(hoy, rifa.fechaSorteo);
  const lot = loteria(rifa.loteria).nombre;
  const etiqueta = enVenta
    ? `${rifa.titulo}, En venta. Sorteo ${formatearFecha(rifa.fechaSorteo)} a las ${rifa.horaSorteo}, ${lot}, faltan ${faltan} días. ${rifa.vendidos} de ${rifa.boletos} boletos vendidos.`
    : `${rifa.titulo}, En revisión. Enviada a revisión el ${rifa.enviada ? formatearFecha(rifa.enviada) : ""}.`;
  return (
    <Pressable
      onPress={() => router.push(enVenta ? `/rifa/${rifa.id}/panel` : `/rifa/${rifa.id}/revision`)}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      style={({ pressed }) => [estilos.rifa, pressed && { backgroundColor: claro.superficie }]}
    >
      <View style={{ flexDirection: "row", gap: espacio[3] }}>
        <View style={estilos.foto}>
          <Icono nombre="premio" tamano={32} color={color.neutro[600]} />
        </View>
        <View style={{ flex: 1, gap: 2, alignItems: "flex-start" }}>
          <Etiqueta texto={enVenta ? "En venta" : "En revisión"} tipo={enVenta ? "activa" : "pendiente"} />
          <Texto nivel="cuerpoFuerte">{rifa.titulo}</Texto>
          {enVenta ? (
            <>
              <SinPartir antes="Sorteo " dato={`${formatearFecha(rifa.fechaSorteo)} · ${rifa.horaSorteo}`} />
              <Texto nivel="pie">
                {lot} · Faltan <Cifra>{faltan}</Cifra> días
              </Texto>
            </>
          ) : (
            <SinPartir antes="Enviada a revisión el " dato={rifa.enviada ? formatearFecha(rifa.enviada) : ""} />
          )}
        </View>
      </View>
      {enVenta ? (
        <>
          <View style={{ gap: espacio[2] }}>
            <View style={estilos.riel}>
              <View style={{ width: `${pct}%`, height: "100%", backgroundColor: color.verdeTrebol, borderRadius: radio.pildora }} />
            </View>
            <Texto nivel="dato">
              {formatearCantidad(rifa.vendidos)} de {formatearCantidad(rifa.boletos)} boletos · {pct} %
            </Texto>
          </View>
          <View style={{ flexDirection: "row", gap: espacio[5] }}>
            <View style={{ gap: 2 }}>
              <Texto nivel="pie" tono="secundario">
                Recaudo
              </Texto>
              <Texto nivel="dato">{formatearPesos(rifa.vendidos * rifa.precio)}</Texto>
            </View>
            <View style={{ gap: 2 }}>
              <Texto nivel="pie" tono="secundario">
                Disponibles
              </Texto>
              <Texto nivel="dato">{formatearCantidad(disponibles)}</Texto>
            </View>
          </View>
          {rifa.autorizacion ? (
            <Texto nivel="pie" mono tono="secundario">
              {rifa.autorizacion}
            </Texto>
          ) : null}
        </>
      ) : null}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  cabecera: {
    height: medida.cabeceraAlto,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingLeft: margen,
    paddingRight: 4,
    backgroundColor: color.papel,
  },
  punto: { position: "absolute", top: 12, right: 12, width: 8, height: 8, borderRadius: 4, backgroundColor: color.tinta, borderWidth: 1.5, borderColor: color.papel },
  banda: { backgroundColor: claro.superficie2, paddingHorizontal: margen, paddingVertical: espacio[2] },
  contenido: { paddingHorizontal: margen, paddingBottom: espacio[6], gap: espacio[5] },
  vacio: { flex: 1, alignItems: "center", justifyContent: "center", gap: espacio[3], padding: espacio[5] },
  vacioCompacto: { alignItems: "center", gap: espacio[2], paddingVertical: espacio[2] },
  cupo: { flexDirection: "row", alignItems: "center", gap: espacio[1] },
  segmento: {
    width: 24,
    height: 8,
    borderWidth: 1,
    borderColor: color.neutro[400],
    borderTopLeftRadius: 4,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
  },
  rifa: { ...esquina.m, borderWidth: 1, borderColor: claro.linea, padding: espacio[4], gap: espacio[3] },
  foto: { ...esquina.m, width: 96, height: 96, backgroundColor: claro.superficie2, alignItems: "center", justifyContent: "center" },
  riel: { height: 8, borderRadius: radio.pildora, backgroundColor: claro.superficie2, overflow: "hidden" },
});
