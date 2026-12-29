/**
 * R6 · Inicio: lo vendido hoy, el siguiente paso, las rifas activas, los pendientes y el cupo del mes.
 * Arrastrar actualiza; si falla, se quedan los últimos datos con su hora.
 * `?variante=` hoy (por defecto: los datos de ejemplo) · vacio · sin-cupo · sin-ventas · notificaciones ·
 * verificacion-pendiente · verificacion-en-revision · verificacion-rechazada · sin-conexion · cargando · error
 */
import {
  calcularCupo,
  diasEntre,
  faltaEnEntrega,
  formatearCantidad,
  formatearFecha,
  formatearPesos,
  loteria,
  mesEnPalabras,
  type ResumenInicio,
  type Rifa,
} from "@clover/datos-rifadores";
import { router, useLocalSearchParams, useNavigation, type Href } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { View, type ScrollViewInstance } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import {
  AvisoSinRed,
  Bloque,
  Boton,
  BotonIcono,
  CajaIcono,
  dibujoCategoria,
  Enlace,
  ErrorCarga,
  Esqueleto,
  Etiqueta,
  Fila,
  FotoPremio,
  Grupo,
  Icono,
  MiniaturaPremio,
  Pantalla,
  Progreso,
  Seccion,
  SelloGarantias,
  Tarjeta,
  Texto,
  type NombreIcono,
} from "@/locales";
import { Traducida } from "@/idiomas";
import { CifraPlata } from "@/idiomas/CifraPlata";
import { Campana } from "@/pantallas/avisos/Campana";
import { usePermiso } from "@/permisos";
import { claro, color, espacio, esquina, radio } from "@/tema";
import { cambiarAlta, useAlta } from "@/flujos/f4/estado";
import { HOY_ALTA, LINEA_VERIFICACION, MOTIVOS, motivoDe, RIFA_EN_REVISION } from "@/flujos/f4/historia";
import { EN_CURSO, fechaSaludo, nombreSaludo, pasosDeRifas, textoCupo } from "@/flujos/f4/inicio";
import { PedirNotificaciones } from "@/flujos/f4/notificaciones";
import { porcentajeVendido, rutaDeRifa } from "@/flujos/f6/logica";

const VARIANTES = [
  "hoy",
  "vacio",
  "sin-cupo",
  "sin-ventas",
  "notificaciones",
  "verificacion-pendiente",
  "verificacion-en-revision",
  "verificacion-rechazada",
  "sin-conexion",
  "cargando",
  "error",
] as const;
type Variante = (typeof VARIANTES)[number];

interface Tarea {
  icono: NombreIcono;
  titulo: string;
  detalle?: string;
  ruta: Href;
}

interface Paso extends Tarea {
  boton: string;
  /** Lo que falta para poder rifar va en Trébol; lo del día a día, en negro. */
  avanza?: boolean;
}

const CUENTA: Tarea = { icono: "banco", titulo: "Registra tu cuenta bancaria", ruta: "/cuenta/datos-bancarios?desde=inicio" };
const BORRADOR: Tarea = { icono: "regalo", titulo: "Prepara el borrador de tu rifa", ruta: "/crear-rifa/premio" };
const PERFIL: Tarea = { icono: "perfil", titulo: "Completa tu perfil público", ruta: "/cuenta/perfil-publico" };

function horaAhora(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** «2026-11-30», con la hora del celular. */
function fechaCelular(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function InicioPantalla() {
  return (
    <Traducida>
      <Inicio />
    </Traducida>
  );
}

function Inicio() {
  const p = useLocalSearchParams<{ variante?: string }>();
  const variante: Variante | undefined = VARIANTES.includes(p.variante as Variante) ? (p.variante as Variante) : undefined;
  const carga = useCarga(async (r) => {
    const [resumen, rifas, rifador, verificacion, preguntas, videos] = await Promise.all([
      // Si solo falla el resumen del día, lo demás se sigue viendo.
      r.obtenerInicio().catch(() => null),
      r.listarRifas(),
      r.obtenerRifador(),
      r.obtenerVerificacion(),
      // Las preguntas y los videos son de apoyo: si fallan, el inicio se ve igual.
      r.listarPreguntas().catch(() => []),
      r.listarVideos().catch(() => []),
    ]);
    // Con el servidor, el paso de una rifa sorteada depende de su entrega.
    const sorteadas = r.origen === "api" ? rifas.filter((x) => x.estado === "Sorteada") : [];
    const hoy = resumen?.hoy ?? fechaCelular();
    const entregas = new Map(await Promise.all(sorteadas.map(async (x) => [x.id, faltaEnEntrega(await r.obtenerEntrega(x.id).catch(() => null), hoy)] as const)));
    return { resumen, rifas, rifador, verificacion, preguntas, videos, entregas, hora: horaAhora() };
  });
  const enEjemplo = useRepositorio().origen === "ejemplo";
  const alta = useAlta();
  const notificaciones = usePermiso("notificaciones");
  const navigation = useNavigation();
  const scroll = useRef<ScrollViewInstance>(null);
  const [actualizado, setActualizado] = useState<string | null>(null);
  const [pidiendo, setPidiendo] = useState(variante === "notificaciones");
  const tirando = useRef(false);

  // Los últimos datos buenos: si al actualizar se cae la red, se siguen viendo.
  const [ultimo, setUltimo] = useState(carga.datos);
  if (carga.estado === "listo" && carga.datos !== ultimo) setUltimo(carga.datos);

  // Tocar «Inicio» estando en Inicio sube al principio.
  useEffect(() => {
    const nav = navigation as unknown as { addListener: (e: string, f: () => void) => () => void; isFocused: () => boolean };
    return nav.addListener("tabPress", () => {
      if (nav.isFocused()) scroll.current?.scrollTo({ y: 0, animated: true });
    });
  }, [navigation]);

  // «Actualizado 09:41» durante 3 s tras arrastrar para actualizar.
  useEffect(() => {
    if (carga.actualizando || !tirando.current) return;
    tirando.current = false;
    if (carga.estado !== "listo") return;
    const muestra = setTimeout(() => setActualizado(horaAhora()), 0);
    const oculta = setTimeout(() => setActualizado(null), 3000);
    return () => {
      clearTimeout(muestra);
      clearTimeout(oculta);
    };
  }, [carga.actualizando, carga.estado]);

  const cabecera = {
    marca: true,
    atras: false,
    acciones: <Campana />,
  };

  const datos = carga.estado === "error" ? ultimo : carga.datos;
  if (variante === "cargando" || (!datos && carga.estado === "cargando")) {
    return (
      <Pantalla cabecera={cabecera} contenidoStyle={{ gap: 18 }}>
        {datos ? (
          <Saludo nombre={nombreSaludo(datos.rifador)} hoy={datos.resumen?.hoy} />
        ) : (
          <View style={{ gap: espacio[2], paddingVertical: 6 }}>
            <Esqueleto alto={30} ancho="80%" />
            <Esqueleto alto={14} ancho="40%" />
          </View>
        )}
        <View accessible accessibilityLabel="Cargando tu inicio" accessibilityLiveRegion="polite" style={{ gap: 18 }}>
          <Esqueleto alto={190} style={esquina.bloque} />
          <Esqueleto alto={24} ancho="45%" style={{ marginTop: 10 }} />
          {[0, 1].map((i) => (
            <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
              <Esqueleto alto={52} ancho={52} />
              <View style={{ flex: 1, gap: 10 }}>
                <Esqueleto ancho="80%" />
                <Esqueleto ancho="50%" alto={12} />
              </View>
            </View>
          ))}
        </View>
      </Pantalla>
    );
  }
  if (!datos) {
    return (
      <Pantalla cabecera={cabecera}>
        <ErrorCarga titulo="No pudimos cargar tu inicio" onReintentar={carga.reintentar} />
      </Pantalla>
    );
  }

  const { rifador, verificacion, preguntas, videos } = datos;
  const resumen: ResumenInicio | null = variante === "error" ? null : datos.resumen;
  const sinCupoForzado = variante === "sin-cupo";

  /* ----- Verificación ----- */
  const verif =
    variante === "verificacion-pendiente"
      ? "a-medias"
      : variante === "verificacion-en-revision"
        ? "en-revision"
        : variante === "verificacion-rechazada"
          ? "rechazada"
          : variante
            ? null
            : (enEjemplo && alta.videollamada) || verificacion?.estado === "En revisión manual"
              ? "en-revision"
              : verificacion?.estado === "Rechazada"
                ? "rechazada"
                : enEjemplo
                  ? alta.verificacionAMedias
                    ? "a-medias"
                    : null
                  : // En el servidor, sin verificación enviada no se puede mandar ninguna rifa.
                    !verificacion && !rifador.verificado
                  ? "a-medias"
                  : null;
  // En las variantes de la verificación, la cuenta es nueva: todavía no hay rifas.
  const nueva = variante === "vacio" || variante === "verificacion-pendiente" || variante === "verificacion-en-revision" || variante === "verificacion-rechazada";

  /* ----- Rifas, ventas y cupo ----- */
  // El servidor cuenta como activas también las que están en revisión o por entregar: aquí solo las que venden.
  const activas = nueva ? [] : (resumen?.rifasActivas ?? datos.rifas).filter((r) => r.estado === "En venta");
  const enCurso = nueva ? [] : datos.rifas.filter((r) => EN_CURSO.includes(r.estado));
  const primera = activas[0];
  const enRevision: Rifa | null = sinCupoForzado && primera ? { ...primera, id: "RF-00151", titulo: RIFA_EN_REVISION.titulo, estado: "En revisión", enviada: RIFA_EN_REVISION.enviada } : null;
  // Sin el resumen del día, la fecha es la del celular.
  const hoy = nueva ? HOY_ALTA : (resumen?.hoy ?? fechaCelular());
  const ventas = variante === "sin-ventas" ? { boletos: 0, recaudo: 0 } : resumen?.ventasHoy;
  const sinRifas = nueva || (activas.length + enCurso.length === 0 && rifador.rifasRealizadas === 0 && datos.rifas.every((r) => r.estado === "Borrador"));

  const cupo = (() => {
    if (!resumen) return null;
    const { maximo, usadas, proximaFecha } = resumen.cupo;
    if (nueva) return { usadas: 0, maximo };
    if (sinCupoForzado) return calcularCupo(["2026-11-10", RIFA_EN_REVISION.enviada], resumen.hoy, maximo);
    return { usadas, maximo, proximaFecha };
  })();
  const lleno = cupo ? cupo.usadas >= cupo.maximo : false;

  /* ----- Qué sigue ----- */
  const sinResponder = nueva ? 0 : preguntas.filter((x) => !x.respuesta).length;
  const responder: Paso | null =
    sinResponder > 0
      ? {
          icono: "preguntar",
          titulo: `Responde ${sinResponder} ${sinResponder === 1 ? "pregunta" : "preguntas"}`,
          detalle: `${sinResponder === 1 ? "La" : "Las"} hicieron sobre ${primera?.premio.categoria === "Motos" ? "tu moto" : "tu rifa"}`,
          boton: "Responder",
          ruta: "/mensajes/preguntas",
        }
      : null;
  const hechos = variante === "verificacion-pendiente" && !alta.verificacionAMedias ? 2 : Object.values(alta.pasos).filter((e) => e === "lista").length;
  const deServidor = !variante && verificacion?.motivo ? motivoDe(verificacion.motivo) : "frente";
  const motivo = deServidor ? MOTIVOS[deServidor] : { corto: verificacion?.motivo ?? "", botonCorto: "Corregir" };

  const deRifas = pasosDeRifas(enCurso, datos.entregas).map(({ rifa, ...p }): Paso => ({ ...p, ruta: (rifa.estado === "Sorteada" ? `/rifa/${rifa.id}/entrega` : rutaDeRifa(rifa.id, rifa.estado)) as Href }));
  let paso: Paso | null = null;
  let otros: Paso[] = deRifas;
  if (verif === "rechazada") {
    paso = { icono: "alerta", titulo: "Corrige tu verificación", detalle: motivo.corto, boton: motivo.botonCorto, avanza: true, ruta: variante ? "/alta/estado?variante=rechazada" : "/alta/estado" };
  } else if (verif === "a-medias") {
    const faltan = 4 - hechos;
    paso = {
      icono: "perfil",
      titulo: "Termina tu verificación",
      detalle: faltan === 0 ? "Solo te falta enviarla" : `Te ${faltan === 1 ? "falta 1" : `faltan ${faltan}`} de 4 pasos`,
      boton: "Seguir",
      avanza: true,
      ruta: "/alta/verificacion",
    };
  } else if (verif === "en-revision") {
    const limite = verificacion?.respuestaEstimada?.en;
    paso = {
      icono: "reloj",
      titulo: "Estamos revisando tu identidad",
      detalle: limite && !variante ? `Respuesta a más tardar el ${formatearFecha(limite)}` : enEjemplo ? `Respuesta a más tardar el ${LINEA_VERIFICACION.revision.limiteDia}` : "Te avisamos apenas haya respuesta",
      boton: "Ver estado",
      ruta: "/alta/estado",
    };
  } else if (deRifas[0]) {
    [paso, ...otros] = [deRifas[0], ...deRifas.slice(1)];
  } else if (ventas && ventas.boletos === 0 && primera) {
    paso = { icono: "compartir", titulo: "Comparte tu rifa", detalle: "Es lo que más ayuda a vender", boton: "Compartir", ruta: `/rifa/${primera.id}/panel` as Href };
  } else if (resumen) {
    paso = responder;
  }

  /* ----- Pendientes ----- */
  const pendientes: Tarea[] = [];
  if (!nueva) {
    pendientes.push(...otros);
    if (responder && paso !== responder) pendientes.push(responder);
    if (rifador.cuentaBancaria?.devuelta) pendientes.push({ icono: "alerta", titulo: "Corrige tu cuenta bancaria", detalle: "Sin ella no podemos pagarte", ruta: "/cuenta/datos-bancarios" });
    else if ((alta.cuentaPendiente || (!enEjemplo && !rifador.cuentaBancaria)) && !verif) pendientes.push(CUENTA);
    const sinLeer = resumen?.mensajesSinLeer ?? 0;
    if (sinLeer > 0) pendientes.push({ icono: "mensajes", titulo: sinLeer === 1 ? "1 mensaje sin leer" : `${formatearCantidad(sinLeer)} mensajes sin leer`, ruta: "/mensajes" });
    videos
      .filter((v) => v.estado === "En revisión")
      .forEach((v) => pendientes.push({ icono: "video", titulo: "Tu video está en revisión", detalle: `«${v.titulo}», enviado el ${formatearFecha(v.enviado)}`, ruta: "/videos" }));
  }
  const ofrecerNotificaciones = !variante && notificaciones.estado === "sin-pedir" && !alta.notifOfrecidaEnInicio;
  const cerrarNotificaciones = () => {
    setPidiendo(false);
    cambiarAlta({ notifOfrecidaEnInicio: true });
  };

  const tarjetaCupo = cupo ? (
    <Cupo
      {...textoCupo(cupo.usadas, cupo.maximo, mesEnPalabras(hoy ?? HOY_ALTA), cupo.proximaFecha)}
      boton={sinRifas ? "Ver reglas" : lleno ? "Preparar borrador" : "Crear rifa"}
      onPress={() => router.push(sinRifas ? "/alta/bienvenida?modo=lectura" : "/crear-rifa/premio")}
    />
  ) : null;

  return (
    <Pantalla
      cabecera={cabecera}
      scrollProps={{ ref: scroll }}
      contenidoStyle={{ gap: 28 }}
      actualizando={carga.actualizando}
      onActualizar={() => {
        tirando.current = true;
        carga.recargar();
      }}
    >
      <View style={{ gap: espacio[3] }}>
        <View style={{ marginBottom: 6 }}>
          <Saludo nombre={nombreSaludo(rifador)} hoy={hoy} actualizado={actualizado} />
        </View>

        {variante === "sin-conexion" || carga.estado === "error" ? (
          <AvisoSinRed texto={`Sin conexión. Son los datos de las ${variante === "sin-conexion" ? "09:12" : datos.hora}.`} onReintentar={carga.recargar} />
        ) : null}

        {sinRifas ? null : !ventas ? (
          <Tarjeta style={{ padding: espacio[5], gap: 0, alignItems: "flex-start" }}>
            <Icono nombre="alerta" tamano={24} />
            <View accessibilityRole="alert" style={{ marginTop: espacio[2], marginBottom: 14 }}>
              <Texto nivel="h3" accessibilityRole="text">
                No pudimos cargar tus ventas de hoy
              </Texto>
              <Texto nivel="pie" tono="secundario">
                Lo demás sí está al día.
              </Texto>
            </View>
            <Boton texto="Reintentar" variante="secundario" compacto onPress={carga.recargar} />
          </Tarjeta>
        ) : primera || ventas.boletos > 0 ? (
          <Bloque tono="pino" style={{ padding: espacio[5] }}>
            <CifraPlata
              etiqueta="Hoy vendiste"
              valor={formatearPesos(ventas.recaudo)}
              detalle={
                ventas.boletos === 0
                  ? "Hoy aún no hay ventas"
                  : `${ventas.boletos === 1 ? "1 boleto" : `${formatearCantidad(ventas.boletos)} boletos`} en todas tus rifas en venta`
              }
            />
            <View style={{ position: "absolute", right: espacio[5], top: espacio[5] }}>
              <Texto nivel="pieFuerte" accessibilityLabel={`Datos de las ${datos.hora}`} style={{ color: color.energia }}>
                {variante === "sin-conexion" ? "09:12" : datos.hora}
              </Texto>
            </View>
          </Bloque>
        ) : null}

        {paso ? <SiguientePaso paso={paso} /> : null}

        {verif === "a-medias" || verif === "en-revision" ? (
          <Bloque tono="menta" style={{ padding: espacio[5], gap: 6 }}>
            <Texto nivel="h2" style={{ color: color.sobreEnergia }}>{verif === "a-medias" ? "Sin verificar no puedes enviar rifas" : "Mientras tanto, adelanta tu rifa"}</Texto>
            <Texto style={{ fontSize: 15, lineHeight: 22, color: color.sobreEnergia }}>
              {verif === "a-medias" ? "Sí puedes preparar el borrador y completar tu perfil." : "La envías a revisión cuando aprobemos tu identidad."}
            </Texto>
          </Bloque>
        ) : sinRifas && !verif ? (
          <Bloque tono="menta" style={{ padding: espacio[5], gap: 0 }}>
            <Texto nivel="h1" style={{ fontSize: 36, lineHeight: 39, color: color.sobreEnergia }}>
              {"Todo listo para\ntu primera rifa"}
            </Texto>
            <Texto nivel="cuerpoFuerte" style={{ marginTop: 6, marginBottom: 18, color: color.sobreEnergia }}>
              Ten a mano la factura, el serial y buenas fotos del premio.
            </Texto>
            <Boton texto="Crear mi primera rifa" variante="compra" bloque onPress={() => router.push("/crear-rifa/premio")} />
          </Bloque>
        ) : null}

        {ofrecerNotificaciones ? (
          <Grupo>
            <Fila
              icono="notificaciones"
              titulo="Entérate de cada venta"
              detalle="Ventas, preguntas y sorteos"
              derecha={
                <View style={{ flexDirection: "row", alignItems: "center", marginRight: -10 }}>
                  <Enlace enFila etiqueta="Activar las notificaciones" onPress={() => setPidiendo(true)}>
                    Activar
                  </Enlace>
                  <BotonIcono icono="cerrar" etiqueta="Ahora no" onPress={cerrarNotificaciones} />
                </View>
              }
            />
          </Grupo>
        ) : null}

        {lleno && !sinRifas ? tarjetaCupo : null}
      </View>

      {verif && sinRifas ? <Tareas titulo="Avanza en esto" tareas={verif === "rechazada" ? [CUENTA, BORRADOR] : [CUENTA, BORRADOR, PERFIL]} /> : null}

      {sinRifas && !verif ? (
        <View style={{ gap: espacio[3] }}>
          <Tareas
            titulo="Mientras tanto"
            tareas={[
              { ...PERFIL, detalle: "Es lo que ven quienes te compran" },
              ...(variante === "vacio" || alta.cuentaPendiente || !rifador.cuentaBancaria ? [{ ...CUENTA, detalle: "Ahí te desembolsamos" }] : []),
              { icono: "documento", titulo: "Repasa las reglas de una rifa", ruta: "/alta/bienvenida?modo=lectura" },
            ]}
          />
          {tarjetaCupo}
        </View>
      ) : null}

      {sinRifas ? null : (
        <Seccion titulo="Rifas activas" accion={<Enlace onPress={() => router.push("/mis-rifas")}>Ver todas</Enlace>}>
          {activas.map((r) => (
            <TarjetaRifa key={r.id} rifa={r} hoy={hoy} />
          ))}
          {enRevision ? (
            <Grupo>
              <Fila
                izquierda={<MiniaturaPremio categoria={enRevision.premio.categoria} tono="pino" />}
                marca
                titulo={enRevision.titulo}
                detalle={`En revisión, enviada el ${formatearFecha(enRevision.enviada ?? RIFA_EN_REVISION.enviada)}`}
                onPress={() => router.push(rutaDeRifa(enRevision.id, enRevision.estado) as Href)}
              />
            </Grupo>
          ) : null}
          {enCurso.length > 0 ? (
            <Grupo>
              {enCurso.map((r) => (
                <Fila
                  key={r.id}
                  izquierda={<MiniaturaPremio categoria={r.premio.categoria} tono="pino" />}
                  marca
                  titulo={r.titulo}
                  detalle={r.estado === "En revisión" && r.enviada ? `En revisión, enviada el ${formatearFecha(r.enviada)}` : r.estado}
                  onPress={() => router.push(rutaDeRifa(r.id, r.estado) as Href)}
                />
              ))}
            </Grupo>
          ) : null}
          {activas.length + enCurso.length === 0 ? <Texto tono="secundario">Ahora no tienes rifas en venta.</Texto> : null}
        </Seccion>
      )}

      {sinRifas ? null : (
        <View style={{ gap: espacio[3] }}>
          {pendientes.length > 0 ? <Tareas titulo="Pendientes" tareas={pendientes} /> : null}
          {lleno ? null : tarjetaCupo}
        </View>
      )}

      <PedirNotificaciones
        visible={pidiendo}
        onAhoraNo={cerrarNotificaciones}
        onContinuar={() =>
          void notificaciones.pedir().then((e) => {
            setPidiendo(false);
            cambiarAlta({ notifOfrecidaEnInicio: true, notifOfrecidaEnEstado: true, ...(e === "negado" ? { notifNegadas: true } : {}) });
          })
        }
        dialogo={notificaciones.dialogo}
      />
    </Pantalla>
  );
}

function Saludo({ nombre, hoy, actualizado }: { nombre: string; hoy?: string; actualizado?: string | null }) {
  return (
    <View>
      <Texto nivel="h1">Hola, {nombre}</Texto>
      {hoy || actualizado ? (
        <Texto nivel="pie" tono="secundario" accessibilityLiveRegion="polite">
          {[hoy ? fechaSaludo(hoy) : null, actualizado ? `Actualizado ${actualizado}` : null].filter(Boolean).join(" · ")}
        </Texto>
      ) : null}
    </View>
  );
}

/** Una sola cosa por hacer, la más importante. */
function SiguientePaso({ paso }: { paso: Paso }) {
  return (
    <Tarjeta style={{ padding: 18, gap: 0 }}>
      <Texto nivel="rotulo" tono="verde">
        Tu siguiente paso
      </Texto>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14, marginTop: 10, marginBottom: espacio[4] }}>
        <CajaIcono icono={paso.icono} tamanoIcono={20} />
        <View style={{ flex: 1 }}>
          <Texto nivel="h3" style={{ fontSize: 18, lineHeight: 23 }}>
            {paso.titulo}
          </Texto>
          {paso.detalle ? (
            <Texto nivel="pie" tono="secundario">
              {paso.detalle}
            </Texto>
          ) : null}
        </View>
      </View>
      <Boton texto={paso.boton} variante={paso.avanza ? "compra" : "primario"} bloque onPress={() => router.push(paso.ruta)} style={{ minHeight: 52 }} />
    </Tarjeta>
  );
}

function Tareas({ titulo, tareas }: { titulo: string; tareas: Tarea[] }) {
  return (
    <Seccion titulo={titulo}>
      <Grupo>
        {tareas.map((t) => (
          <Fila key={t.titulo + (t.detalle ?? "")} icono={t.icono} titulo={t.titulo} detalle={t.detalle} onPress={() => router.push(t.ruta)} />
        ))}
      </Grupo>
    </Seccion>
  );
}

function Cupo({ titulo, detalle, boton, onPress }: { titulo: string; detalle: string; boton: string; onPress: () => void }) {
  return (
    <Tarjeta style={{ flexDirection: "row", alignItems: "center", gap: espacio[2] }}>
      <View style={{ flex: 1 }}>
        <Texto nivel="h3" accessibilityRole="text">
          {titulo}
        </Texto>
        <Texto nivel="pie" tono="secundario">
          {detalle}
        </Texto>
      </View>
      <View>
        <Boton texto={boton} variante="secundario" compacto onPress={onPress} />
      </View>
    </Tarjeta>
  );
}

function TarjetaRifa({ rifa, hoy }: { rifa: Rifa; hoy?: string }) {
  const pct = porcentajeVendido(rifa.vendidos, rifa.boletos);
  const recaudo = formatearPesos(rifa.vendidos * rifa.precio);
  const vendidos = `${formatearCantidad(rifa.vendidos)} de ${formatearCantidad(rifa.boletos)} vendidos`;
  const disponibles = `${formatearCantidad(Math.max(0, rifa.boletos - rifa.vendidos - rifa.reservados))} disponibles`;
  const como = rifa.tipoSorteo === "aleatorio" ? `En vivo, ${rifa.horaSorteo}` : loteria(rifa.loteria).nombre;
  const faltan = hoy ? diasEntre(hoy, rifa.fechaSorteo) : null;
  return (
    <Tarjeta
      onPress={() => router.push(rutaDeRifa(rifa.id, rifa.estado) as Href)}
      etiqueta={`${rifa.titulo}, ${rifa.estado}. Sorteo ${formatearFecha(rifa.fechaSorteo)} a las ${rifa.horaSorteo}, ${como}${faltan !== null && faltan > 0 ? `, ${faltan === 1 ? "falta 1 día" : `faltan ${faltan} días`}` : ""}. ${recaudo}. ${vendidos}, ${disponibles}.`}
      style={{ padding: 0, gap: 0 }}
    >
      <View>
        <FotoPremio
          categoria={dibujoCategoria(rifa.premio.categoria)}
          style={{ height: 168, aspectRatio: undefined, borderTopLeftRadius: radio.tarjeta, borderTopRightRadius: 0, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 }}
        />
        <View style={{ position: "absolute", left: 14, right: 14, top: 14, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: espacio[2] }}>
          <Etiqueta texto={rifa.estado} tipo="activa" />
          <SelloGarantias nivel={rifa.autorizacion ? "cinco" : "verificada"} resolucion={rifa.autorizacion} />
        </View>
      </View>
      <View style={{ padding: espacio[4] }}>
        <Texto nivel="h2" accessibilityRole="text">
          {rifa.titulo}
        </Texto>
        <Texto nivel="pie" tono="secundario">
          Sortea el {formatearFecha(rifa.fechaSorteo)} · {como}
        </Texto>
        <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: espacio[3], marginTop: espacio[3] }}>
          <Texto nivel="h1" accessibilityRole="text" numberOfLines={1} adjustsFontSizeToFit style={{ flexShrink: 1, fontSize: 30, lineHeight: 34 }}>
            {recaudo}
          </Texto>
          <Texto nivel="h3" accessibilityRole="text">
            {pct} %
          </Texto>
        </View>
        <View style={{ marginTop: espacio[2] }}>
          <Progreso valor={pct} />
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: espacio[3], marginTop: espacio[2] }}>
          <Texto nivel="pieFuerte" style={{ color: claro.texto }}>
            {vendidos}
          </Texto>
          <Texto nivel="pieFuerte" style={{ color: claro.texto }}>
            {disponibles}
          </Texto>
        </View>
      </View>
    </Tarjeta>
  );
}
