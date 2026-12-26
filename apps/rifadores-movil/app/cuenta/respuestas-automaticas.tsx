/**
 * R28 · Respuestas automáticas. Ajustes: en qué rifas, cuándo, qué puede contestar y qué nunca contesta. Registro:
 * cada pregunta con lo que respondió el asistente. Con la API, los ejemplos de cada tema y el registro son los del servidor.
 * `?segmento=registro`. `?variante=` cambios · primera-vez · desactivado · sin-temas · sin-rifas · registro-vacio ·
 * guardado · salir · opciones · reportar · reportada · cargando · error.
 */
import { TEXTO_NIVEL } from "@clover/ui-movil";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";
import {
  formatearCantidad,
  formatearFecha,
  formatearHora,
  formatearPesos,
  loteria,
  MOTIVOS_REPORTE_AUTOMATICA,
  sumarDias,
  type ConfiguracionAutomatica,
  type MotivoReporteAutomatica,
  type RegistroAutomatico,
  type Rifa,
  type TemaAutomatico,
} from "@clover/datos-rifadores";
import { mensajeServidor } from "@/datos/errores";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { sinCorte, useAtras } from "@/flujos/f6/partes";
import { Boton, BotonIcono, ErrorCarga, Etiqueta, Fila, Grupo, Hoja, InterruptorSolo, Lista, MiniaturaPremio, Pantalla, Seccion, Segmentado, Separador, Tarjeta, Texto, TituloGrande, Vacio } from "@/locales";
import { espacio } from "@/tema";
import { AvisoBreve, CampoTexto, Dialogo, FilaAccion, FilaMarca, FilasEsqueleto, LogoAsistente, NotaError, useAvisoBreve } from "@/flujos/f7/comun";
import { REGISTRO_F7, RESUMEN_REGISTRO, TEMAS_F7, type FilaRegistro } from "@/flujos/f7/guion";
import { sinMarcas } from "@/flujos/f7/ocultos";
import { FilaMetricas } from "@/flujos/f7/video";

type Cuando = "10" | "instante";
type Tema = Exclude<TemaAutomatico, "pago">;
type Temas = Record<Tema, boolean>;

const TEMAS: { id: Tema; titulo: string; ejemplo: (r: Rifa) => string }[] = [
  {
    id: "precio",
    titulo: "Precio y cómo comprar",
    ejemplo: (r) => `Cada boleto cuesta ${formatearPesos(r.precio)}. Quedan ${formatearCantidad(r.boletos - r.vendidos)} de ${formatearCantidad(r.boletos)}.`,
  },
  { id: "fecha", titulo: "Fecha y forma del sorteo", ejemplo: (r) => `Es el ${formatearFecha(r.fechaSorteo)} con la ${loteria(r.loteria).nombre}.` },
  { id: "premio", titulo: "El premio", ejemplo: (r) => `El premio es ${r.titulo}, con factura.` },
  { id: "entrega", titulo: "La entrega", ejemplo: () => TEMAS_F7.find((t) => t.id === "entrega")?.ejemplo ?? "" },
  {
    id: "autorizacion",
    titulo: "Garantías de la rifa",
    ejemplo: (r) =>
      r.autorizacion
        ? `Tiene las 5 garantías. La autorización es la ${r.autorizacion}.`
        : "No tiene todavía autorización de operador. Clover verificó al rifador, revisó el premio y respalda la entrega.",
  },
  { id: "ganador", titulo: "Cómo se elige a quien gana", ejemplo: () => "" },
];
/** «Cómo se elige» solo sale si el servidor lo trae entre sus temas. */
const temasDe = (c: ConfiguracionAutomatica | undefined) => TEMAS.filter((t) => (c?.temasDisponibles ? c.temasDisponibles.includes(t.id) : t.id !== "ganador"));
const NUNCA = ["Pagos por fuera de Clover", "Promesas de ganar", "Datos personales", "Quejas y devoluciones", "Cuándo tendrá autorización la rifa"];
const MOTIVOS = Object.entries(MOTIVOS_REPORTE_AUTOMATICA) as [MotivoReporteAutomatica, string][];

const deRepo = (c: ConfiguracionAutomatica): Temas => ({ precio: c.temas.precio, fecha: c.temas.fecha, premio: c.temas.premio, entrega: c.temas.entrega, autorizacion: c.temas.autorizacion, ganador: !!c.temas.ganador });
const abrirConversacion = (conversacion: string) => router.push({ pathname: "/mensajes/[conversacion]", params: { conversacion } });
const irse = () => (router.canGoBack() ? router.back() : router.replace("/mensajes"));

interface RifaConfig {
  rifa: Rifa;
  config: ConfiguracionAutomatica;
}

export default function RespuestasAutomaticas() {
  const { variante = "" } = useLocalSearchParams<{ variante?: string }>();
  const carga = useCarga(async (r) => {
    const enVenta = (await r.listarRifas()).filter((x) => x.estado === "En venta");
    return Promise.all(
      enVenta.map(async (rifa): Promise<RifaConfig> => {
        const config = await r.obtenerAutomaticas(rifa.id);
        // Una configuración de otra rifa sirve de punto de partida, pero apagada.
        return { rifa, config: config.rifaId === rifa.id ? config : { ...config, rifaId: rifa.id, activa: false } };
      }),
    );
  });
  const titulo = <TituloGrande>Respuestas automáticas</TituloGrande>;
  if (variante === "error" || carga.estado === "error") {
    return (
      <Pantalla cabecera={{}}>
        {titulo}
        <ErrorCarga titulo="No pudimos cargar tus respuestas" mensaje="Siguen funcionando como las dejaste. Revisa tu conexión y vuelve a intentar." onReintentar={carga.reintentar} />
      </Pantalla>
    );
  }
  if (variante === "cargando" || carga.estado === "cargando") {
    return (
      <Pantalla cabecera={{}}>
        {titulo}
        <FilasEsqueleto bloque={132} filas={5} etiqueta="Cargando tus respuestas automáticas" />
      </Pantalla>
    );
  }
  if (variante === "sin-rifas" || carga.datos.length === 0) {
    return (
      <Pantalla cabecera={{}}>
        {titulo}
        <Vacio
          icono="automatica"
          titulo="Todavía no hay nada que contestar"
          texto="Cuando tengas una rifa en venta, el asistente puede contestar las preguntas repetidas."
          accion={<Boton texto="Ver mis rifas" onPress={() => router.push("/mis-rifas")} bloque />}
        />
      </Pantalla>
    );
  }
  return <Formulario rifas={carga.datos} variante={variante} />;
}

function Formulario({ rifas, variante }: { rifas: RifaConfig[]; variante: string }) {
  const { segmento } = useLocalSearchParams<{ segmento?: string }>();
  const repo = useRepositorio();
  const enRegistro = segmento === "registro" || ["registro-vacio", "opciones", "reportar", "reportada"].includes(variante);
  const [vista, setVista] = useState<"ajustes" | "registro">(enRegistro ? "registro" : "ajustes");
  const [base, setBase] = useState(() => {
    const apagadas = variante === "primera-vez" || variante === "desactivado";
    const principal = rifas.find((r) => r.config.activa) ?? rifas[0];
    return {
      activas: apagadas ? [] : rifas.filter((r) => r.config.activa).map((r) => r.rifa.id),
      cuando: (principal?.config.modo === "al_instante" ? "instante" : "10") as Cuando,
      temas: principal ? deRepo(principal.config) : ({} as Temas),
    };
  });
  const [activas, setActivas] = useState<readonly string[]>(variante === "primera-vez" ? rifas.slice(0, 1).map((r) => r.rifa.id) : base.activas);
  const [cuando, setCuando] = useState<Cuando>(variante === "cambios" || variante === "salir" ? "instante" : base.cuando);
  const [temas, setTemas] = useState<Temas>(() => {
    if (variante === "sin-temas") return { precio: false, fecha: false, premio: false, entrega: false, autorizacion: false, ganador: false };
    return variante === "cambios" ? { ...base.temas, entrega: true } : base.temas;
  });
  const [activar, setActivar] = useState(variante === "primera-vez");
  const [salir, setSalir] = useState(variante === "salir");
  const [guardando, setGuardando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const toast = useAvisoBreve();

  useEffect(() => {
    if (variante === "guardado") toast.mostrar("Guardamos los cambios.");
    // Solo al entrar con la variante.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variante]);

  const disponibles = temasDe(rifas[0]?.config);
  const elegidos = disponibles.filter((t) => temas[t.id]);
  const ninguno = activas.length > 0 && elegidos.length === 0;
  const rifasCambiaron = rifas.some((r) => activas.includes(r.rifa.id) !== base.activas.includes(r.rifa.id));
  const cambios = rifasCambiaron || cuando !== base.cuando || disponibles.some((t) => temas[t.id] !== base.temas[t.id]);
  const primeraVez = base.activas.length === 0 && activas.length > 0;
  const muestra = rifas.find((r) => activas.includes(r.rifa.id)) ?? rifas[0];
  /** Con la API, lo que de verdad contestaría. */
  const dice = (t: (typeof TEMAS)[number]) => {
    const frase = !muestra ? "" : repo.origen === "api" ? muestra.config.ejemplos?.[t.id] : t.ejemplo(muestra.rifa);
    return frase ? `«${sinCorte(frase)}»` : undefined;
  };

  const guardar = async (alTerminar?: () => void) => {
    setActivar(false);
    setSalir(false);
    setGuardando(true);
    setFallo(null);
    try {
      // Las que siguen apagadas no se tocan. De las demás, primero las que se apagan: la última queda encendida.
      const tocadas = rifas.filter(({ rifa: { id } }) => !activas.length || activas.includes(id) || base.activas.includes(id));
      const orden = tocadas.sort((a, b) => Number(activas.includes(a.rifa.id)) - Number(activas.includes(b.rifa.id)));
      for (const { rifa, config } of orden) {
        await repo.guardarAutomaticas({ rifaId: rifa.id, activa: activas.includes(rifa.id), modo: cuando === "instante" ? "al_instante" : "espera", temas: { ...config.temas, ...temas } });
      }
      setBase({ activas: [...activas], cuando, temas });
      if (alTerminar) alTerminar();
      else toast.mostrar("Guardamos los cambios.");
    } catch (e) {
      setFallo(mensajeServidor(e) ?? "No pudimos guardar. Tus respuestas siguen como estaban.");
    } finally {
      setGuardando(false);
    }
  };
  const volver = () => (cambios ? setSalir(true) : irse());
  useAtras(cambios, () => setSalir(true));

  const ajustes = (
    <>
      <Seccion titulo="En qué rifas">
        <Grupo>
          {rifas.map(({ rifa }) => (
            <Fila
              key={rifa.id}
              izquierda={<MiniaturaPremio categoria={rifa.premio.categoria} tono="pino" lado={44} />}
              titulo={rifa.titulo}
              detalle={rifa.autorizacion ? `${TEXTO_NIVEL.cinco} · ${rifa.autorizacion}` : TEXTO_NIVEL.verificada}
              derecha={
                <InterruptorSolo
                  activo={activas.includes(rifa.id)}
                  etiqueta={`Respuestas automáticas en ${rifa.titulo}`}
                  onCambiar={(v) => setActivas((a) => (v ? [...a, rifa.id] : a.filter((id) => id !== rifa.id)))}
                />
              }
            />
          ))}
        </Grupo>
      </Seccion>

      <Seccion titulo="Cuándo contesta">
        <View accessibilityRole="radiogroup" accessibilityLabel="Cuándo contesta">
          <Grupo>
            <FilaMarca tipo="radio" marcada={cuando === "10"} titulo="A los 10 minutos" detalle="Si contestas tú antes, el asistente no responde" onPress={() => setCuando("10")} />
            <FilaMarca tipo="radio" marcada={cuando === "instante"} titulo="Al instante" detalle="Contesta apenas preguntan" onPress={() => setCuando("instante")} />
          </Grupo>
        </View>
      </Seccion>

      <Seccion titulo="Qué puede contestar">
        {ninguno ? <NotaError>Elige al menos un tema.</NotaError> : null}
        <Grupo>
          {disponibles.map((t) => (
            <FilaMarca key={t.id} tipo="casilla" marcada={temas[t.id]} titulo={t.titulo} detalle={dice(t)} onPress={() => setTemas((x) => ({ ...x, [t.id]: !x[t.id] }))} />
          ))}
        </Grupo>
        <Texto nivel="pie" tono="secundario">
          Usa solo los datos de la rifa. Si no los tiene, te pasa la pregunta.
        </Texto>
      </Seccion>

      <Seccion titulo="Nunca contesta">
        <Grupo>
          {NUNCA.map((n) => (
            <Fila key={n} icono="ojo-tachado" titulo={n} />
          ))}
        </Grupo>
        <Texto nivel="pie" tono="secundario">
          Si le preguntan algo de esto, le dice al comprador que te pasó la pregunta y te avisa.
        </Texto>
      </Seccion>
    </>
  );

  return (
    <Pantalla
      cabecera={{ atras: volver }}
      accion={
        cambios && vista === "ajustes" ? (
          <>
            <Texto nivel="pieFuerte" centrado tono={fallo ? "error" : "primario"} accessibilityLiveRegion="polite">
              {ninguno ? "Elige al menos un tema para guardar." : (fallo ?? "Tienes cambios sin guardar.")}
            </Texto>
            <Boton texto={fallo ? "Reintentar" : "Guardar"} onPress={() => (primeraVez ? setActivar(true) : void guardar())} deshabilitado={ninguno} cargando={guardando} bloque />
          </>
        ) : undefined
      }
      encima={<AvisoBreve icono="check" texto={toast.aviso?.texto ?? ""} visible={Boolean(toast.aviso)} onCerrar={toast.cerrar} />}
    >
      <TituloGrande>Respuestas automáticas</TituloGrande>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <LogoAsistente tamano={28} />
        <Texto style={{ flex: 1, fontSize: 15, lineHeight: 22 }}>
          El asistente contesta por ti las preguntas repetidas. Cada una llega marcada como «Respuesta automática» y como inteligencia artificial.
        </Texto>
      </View>
      <Segmentado
        etiqueta="Ajustes o registro"
        opciones={[
          { valor: "ajustes", texto: "Ajustes" },
          { valor: "registro", texto: "Registro" },
        ]}
        valor={vista}
        onCambiar={setVista}
      />
      {vista === "ajustes" ? ajustes : repo.origen === "api" ? <RegistroServidor avisar={toast.mostrar} /> : <RegistroEjemplo rifa={rifas[0]?.rifa} variante={variante} avisar={toast.mostrar} />}

      <Hoja
        visible={activar}
        onCerrar={() => setActivar(false)}
        titulo="Antes de encenderlas"
        accion={
          <>
            <Boton texto="Encender" variante="compra" onPress={() => void guardar()} bloque />
            <Boton texto="Ahora no" variante="secundario" onPress={() => setActivar(false)} bloque />
          </>
        }
      >
        <Lista suelta>
          <Fila icono="mensajes" titulo="Tus compradores sabrán que es IA" detalle="Cada respuesta lo dice" />
          {cuando === "10" ? (
            <Fila icono="reloj" titulo="Tú tienes 10 minutos primero" detalle="Si contestas antes, no responde" />
          ) : (
            <Fila icono="reloj" titulo="Contesta al instante" detalle="Puedes seguir tú la conversación" />
          )}
          <Fila icono="ojo" titulo="Todo queda en el registro" detalle="Puedes corregir cualquier respuesta" />
        </Lista>
        <Texto nivel="pie" tono="secundario">
          Contesta en {rifas.filter((r) => activas.includes(r.rifa.id)).map((r) => r.rifa.titulo).join(" y ")}: {elegidos.map((t) => t.titulo.toLowerCase()).join(", ")}.
        </Texto>
      </Hoja>

      <Dialogo
        visible={salir}
        titulo="¿Salir sin guardar?"
        texto="Lo que cambiaste se pierde. Tus respuestas automáticas siguen como estaban."
        onCerrar={() => setSalir(false)}
        botones={[
          ninguno || primeraVez
            ? { texto: "Seguir editando", onPress: () => setSalir(false), principal: true }
            : { texto: "Guardar y salir", onPress: () => void guardar(irse), principal: true },
          { texto: "Salir sin guardar", onPress: () => (setSalir(false), irse()), peligro: true },
        ]}
      />
    </Pantalla>
  );
}

// ---------------------------------------------------------------- Registro

/** «09:12» es de hoy; con fecha, queda «29/11/2026, 21:40». */
const cuandoFue = (cuando: string) => (cuando.includes(" ") ? cuando.replace(" ", ", ") : `Hoy, ${cuando}`);

interface Linea {
  id: string;
  /** Quién preguntó, si se sabe, y cuándo. */
  quien: string;
  pregunta: string;
  respuesta?: string;
  /** Tema y rifa. */
  pie?: string;
  /** «Pasada a ti» y por qué. */
  estado?: string;
  porQue?: string;
  /** Vacía: ya no está, y se abre la bandeja. */
  conversacion: string;
  reportable: boolean;
  reportada: boolean;
}

const abrirChat = (l: Linea) => (l.conversacion ? abrirConversacion(l.conversacion) : router.push("/mensajes"));

/** Las últimas 100 de todas las rifas. El servidor no dice quién preguntó: eso se ve en la conversación. */
function RegistroServidor({ avisar }: { avisar: (texto: string) => void }) {
  const repo = useRepositorio();
  const carga = useCarga(async (r) => {
    const [filas, rifas, sesion] = await Promise.all([r.listarRespuestasAutomaticas(), r.listarRifas(), r.obtenerSesion()]);
    return { filas, titulos: new Map(rifas.map((x) => [x.id, x.titulo])), hoy: sesion?.hoy ?? "" };
  });
  if (carga.estado === "error") return <ErrorCarga titulo="No pudimos cargar el registro" mensaje="Revisa tu conexión y vuelve a intentar." onReintentar={carga.reintentar} />;
  if (carga.estado !== "listo") return <FilasEsqueleto filas={4} etiqueta="Cargando el registro" />;
  const { filas, titulos, hoy } = carga.datos;
  const desde = hoy ? sumarDias(hoy, -6) : "";
  const recientes = filas.filter((f) => f.instante.slice(0, 10) >= desde);
  const contesto = recientes.filter((f) => f.respuesta).length;
  return (
    <Registro
      resumen={{ contesto, paso: recientes.length - contesto, dias: 7 }}
      lineas={filas.map((f) => ({
        id: f.id,
        quien: cuandoFue(f.instante.startsWith(hoy) && hoy ? formatearHora(f.instante) : `${formatearFecha(f.instante)} ${formatearHora(f.instante)}`),
        pregunta: sinMarcas(f.pregunta),
        ...(f.respuesta ? { respuesta: f.respuesta } : { estado: f.estadoTexto, porQue: f.porQue }),
        pie: [f.tema, titulos.get(f.rifaId)].filter(Boolean).join(" · "),
        conversacion: f.conversacionId ?? "",
        reportable: f.puedesReportarla,
        reportada: f.reportada,
      }))}
      avisar={avisar}
      onReportar={(l, motivo, detalle) => repo.reportarRespuestaAutomatica(l.id, motivo, detalle)}
    />
  );
}

function RegistroEjemplo({ rifa, variante, avisar }: { rifa?: Rifa; variante: string; avisar: (texto: string) => void }) {
  const repo = useRepositorio();
  const [registro, setRegistro] = useState<FilaRegistro[]>(variante === "registro-vacio" ? [] : REGISTRO_F7);
  const [completo, setCompleto] = useState(false);
  const primera = REGISTRO_F7.find((r) => r.respuesta)?.id;
  const [dias = "7", contesto = "0", paso = "0"] = RESUMEN_REGISTRO.match(/\d+/g) ?? [];
  const verMas = async () => {
    if (!rifa) return;
    setCompleto(true);
    const extra: RegistroAutomatico[] = await repo.listarRegistroAutomatico(rifa.id).catch(() => []);
    setRegistro((rs) => [
      ...rs,
      ...extra.map((e) => ({
        id: e.id,
        cuando: e.instante.startsWith("2026-11-30") ? formatearHora(e.instante) : `${formatearFecha(e.instante)} ${formatearHora(e.instante)}`,
        alias: "comprador",
        conversacion: "CV-diana",
        pregunta: e.pregunta,
        respuesta: e.respuesta,
      })),
    ]);
  };
  return (
    <Registro
      resumen={{ contesto: Number(contesto), paso: Number(paso), dias: Number(dias) }}
      lineas={registro.map((r) => ({
        id: r.id,
        quien: `${r.alias} · ${cuandoFue(r.cuando)}`,
        pregunta: r.pregunta,
        ...(r.respuesta ? { respuesta: r.respuesta } : { estado: "Pasada a ti", porQue: r.pasada }),
        pie: r.tema && `${r.tema}${rifa ? ` · ${rifa.titulo}` : ""}`,
        conversacion: r.conversacion,
        reportable: Boolean(r.respuesta),
        reportada: variante === "reportada" && r.id === primera,
      }))}
      avisar={avisar}
      onReportar={() => Promise.resolve()}
      onVerMas={completo ? undefined : () => void verMas()}
      abre={variante === "opciones" || variante === "reportar" ? { que: variante, id: primera } : undefined}
    />
  );
}

const DE_ENTRADA = 10;

function Registro({
  resumen,
  lineas,
  avisar,
  onReportar,
  onVerMas,
  abre,
}: {
  resumen: { contesto: number; paso: number; dias: number };
  lineas: readonly Linea[];
  avisar: (texto: string) => void;
  onReportar: (l: Linea, motivo: MotivoReporteAutomatica, detalle: string) => Promise<void>;
  onVerMas?: () => void;
  /** Con qué hoja abre (variantes del ejemplo). */
  abre?: { que: "opciones" | "reportar"; id?: string };
}) {
  const deEntrada = (que: "opciones" | "reportar") => (abre?.que === que ? (lineas.find((l) => l.id === abre.id) ?? null) : null);
  const [opciones, setOpciones] = useState<Linea | null>(() => deEntrada("opciones"));
  const [reportar, setReportar] = useState<Linea | null>(() => deEntrada("reportar"));
  const [motivo, setMotivo] = useState<MotivoReporteAutomatica>("dato_equivocado");
  const [detalles, setDetalles] = useState("");
  const [reportadas, setReportadas] = useState<readonly string[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const [todas, setTodas] = useState(false);
  const yaReportada = (l: Linea) => l.reportada || reportadas.includes(l.id);

  const enviar = async (l: Linea) => {
    setEnviando(true);
    setFallo(null);
    try {
      await onReportar(l, motivo, detalles);
      setReportadas((x) => [...x, l.id]);
      setReportar(null);
      setDetalles("");
      setMotivo("dato_equivocado");
      avisar("Gracias. Revisamos esa respuesta.");
    } catch (e) {
      setFallo(mensajeServidor(e) ?? "No pudimos enviar el reporte. Inténtalo de nuevo.");
    }
    setEnviando(false);
  };

  if (lineas.length === 0) return <Vacio icono="mensajes" titulo="Aún no ha contestado nada" texto="Aquí verás cada pregunta y lo que respondió el asistente." />;
  return (
    <>
      <Tarjeta style={{ padding: 18 }}>
        <FilaMetricas
          arriba
          metricas={[
            { etiqueta: "Contestó", valor: resumen.contesto },
            { etiqueta: "Te pasó", valor: resumen.paso },
            { etiqueta: "Últimos", valor: `${resumen.dias} días` },
          ]}
        />
      </Tarjeta>
      <View>
        {(todas ? lineas : lineas.slice(0, DE_ENTRADA)).map((l, i) => (
          <View key={l.id}>
            {i > 0 ? <Separador /> : null}
            <View style={{ paddingVertical: espacio[4], gap: espacio[2] }}>
              <View style={{ marginTop: -espacio[2] }}>
                <View style={{ flexDirection: "row", alignItems: "center", marginRight: -espacio[2] }}>
                  <Texto nivel="datoPie" tono="secundario" style={{ flex: 1 }}>
                    {l.quien}
                  </Texto>
                  <BotonIcono icono="mas-opciones" etiqueta={`Opciones de «${l.pregunta}»`} onPress={() => setOpciones(l)} />
                </View>
                <Texto nivel="cuerpoFuerte" style={{ fontWeight: "700", marginTop: -espacio[1] }}>
                  {l.pregunta}
                </Texto>
              </View>
              {l.respuesta ? (
                <View style={{ flexDirection: "row", gap: espacio[2] }} accessible accessibilityLabel={`Respuesta automática, inteligencia artificial: ${l.respuesta}`}>
                  <LogoAsistente tamano={20} />
                  <Texto style={{ flex: 1, fontSize: 15, lineHeight: 21 }}>{sinCorte(l.respuesta)}</Texto>
                </View>
              ) : (
                <>
                  <Etiqueta texto={l.estado ?? "Pasada a ti"} tipo="exito" icono="perfil" />
                  {l.porQue ? (
                    <Texto nivel="pie" tono="secundario">
                      {l.porQue}
                    </Texto>
                  ) : null}
                  <Boton texto="Responder" compacto onPress={() => abrirChat(l)} style={{ alignSelf: "flex-start" }} />
                </>
              )}
              {l.respuesta && (yaReportada(l) || l.pie) ? (
                <Texto nivel="datoPie" tono="secundario">
                  {yaReportada(l) ? "Reportada · la revisa el equipo de Clover" : l.pie}
                </Texto>
              ) : null}
            </View>
          </View>
        ))}
      </View>
      {onVerMas || (!todas && lineas.length > DE_ENTRADA) ? <Boton texto="Ver más" variante="secundario" onPress={() => (setTodas(true), onVerMas?.())} bloque /> : null}

      <Hoja visible={opciones !== null} onCerrar={() => setOpciones(null)} titulo={opciones?.respuesta ? "Esta respuesta" : "Esta pregunta"}>
        <Lista suelta>
          <FilaAccion icono="mensajes" texto="Ver la conversación" onPress={() => (setOpciones(null), opciones && abrirChat(opciones))} />
          <FilaAccion icono="editar" texto="Responder yo" onPress={() => (setOpciones(null), opciones && abrirChat(opciones))} />
          {opciones?.reportable && !yaReportada(opciones) ? <FilaAccion icono="alerta" texto="Reportar esta respuesta" onPress={() => (setOpciones(null), setReportar(opciones))} /> : null}
        </Lista>
      </Hoja>
      <Hoja
        visible={reportar !== null}
        bloqueada={enviando}
        onCerrar={() => (setReportar(null), setFallo(null))}
        titulo="¿Qué estuvo mal?"
        accion={<Boton texto="Enviar el reporte" cargando={enviando} onPress={() => reportar && void enviar(reportar)} bloque />}
      >
        <View accessibilityRole="radiogroup" accessibilityLabel="¿Qué estuvo mal?">
          <Lista suelta>
            {MOTIVOS.map(([clave, texto]) => (
              <FilaMarca key={clave} tipo="radio" marcada={motivo === clave} titulo={texto} onPress={() => setMotivo(clave)} />
            ))}
          </Lista>
        </View>
        <CampoTexto etiqueta="Cuéntanos más, si quieres" valor={detalles} onCambiar={setDetalles} lineas={3} placeholder="Por ejemplo: el SOAT sí está incluido" />
        {fallo ? <NotaError>{fallo}</NotaError> : null}
      </Hoja>
    </>
  );
}
