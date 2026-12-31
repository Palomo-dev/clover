/**
 * R26 · Preguntas de tus rifas. Pendientes y respondidas, son públicas; responder abre su propia pantalla, con una
 * propuesta del asistente que solo llena el campo. `?variante=` respondiendo · sugerencia · sugerencia-cargando ·
 * confirmar · promesa · telefono · vacia · respondidas · ocultas · opciones · filtro · vacio · ocultar · cargando · error.
 */
import { AreaTexto, Campo } from "@clover/ui-movil";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { formatearHora, type Pregunta, type PreguntaOculta, type Rifa } from "@clover/datos-rifadores";
import { useAlVolver } from "@/datos/alVolver";
import { mensajeServidor } from "@/datos/errores";
import { horaBogota } from "@/datos/reloj";
import { useCarga, useRepositorio, useUltimos } from "@/datos/repositorio";
import { Boton, BotonIcono, Dialogo, ErrorCarga, Esqueleto, Fila, Hoja, Icono, Lista, MiniaturaDePremio, MiniaturaPremio, Pantalla, Segmentado, Tarjeta, Texto, TituloGrande } from "@/locales";
import { claro, color, espacio, esquina, estiloFamilia } from "@/tema";
import { AvisoAbajo, FilaRadio, FirmaAsistente, LineaSugerido, TarjetaAsistente, useAviso } from "@/flujos/f7/chat";
import { MAX_NOVEDAD, PREGUNTAS_F7, RESPONDIDAS_F7, RESPONDIDAS_TOTAL, type PreguntaF7 } from "@/flujos/f7/guion";
import { DialogoPublicar } from "@/flujos/f7/menus";
import { errorContacto, promesaEn, sinMarcas } from "@/flujos/f7/ocultos";
import { hoyDe } from "@/pantallas/mensajes/hilo";
import { diaDe, plural } from "@/pantallas/mensajes/logica";
import { HojaReporte } from "@/pantallas/mensajes/reporte";

type Pestana = "pendientes" | "respondidas" | "ocultas";
/** `rifaId` y `oculta` solo los trae el servidor; `cuandoRespuesta`, lo que acabas de publicar. */
type PreguntaVista = PreguntaF7 & { cuandoRespuesta?: string; rifaId?: string; automatica?: boolean; oculta?: { motivo?: string; puedesMostrarla: boolean } };

const deApi = (p: Pregunta, hoy: string): PreguntaVista => ({
  id: p.id,
  repoId: p.id,
  rifaId: p.rifaId,
  alias: p.alias,
  cuando: `${diaDe(p.instante.slice(0, 10), hoy)}, ${formatearHora(p.instante)}`,
  texto: sinMarcas(p.texto),
  sugerencia: "",
  ...(p.respuesta ? { respuesta: p.respuesta } : {}),
  ...(p.automatica ? { automatica: true } : {}),
});
const ocultaDeApi = (p: PreguntaOculta, hoy: string): PreguntaVista => ({ ...deApi(p, hoy), oculta: { puedesMostrarla: p.puedesMostrarla, ...(p.motivo ? { motivo: p.motivo } : {}) } });

const RIFA = "RF-00142";
const DE_RESPONDER = ["respondiendo", "sugerencia", "sugerencia-cargando", "confirmar", "promesa", "telefono", "vacia"];
const PROMESA = "Compra varios boletos y seguro te la ganas.";

/** «08:14» es de hoy; «29/11/2026», de ayer. */
const cuando = (t: string) => (/^\d\d:\d\d$/.test(t) ? `Hoy, ${t}` : t.startsWith("30/11/2026 ") ? `Hoy, ${t.slice(11)}` : t === "29/11/2026" ? "Ayer" : t);
const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export default function Preguntas() {
  const { variante = "" } = useLocalSearchParams<{ variante?: string }>();
  const repo = useRepositorio();
  /** Con la API las preguntas son las del servidor; el guion solo existe en el ejemplo. */
  const api = repo.origen === "api";
  const carga = useCarga(async (r) => {
    const deVerdad = r.origen === "api";
    const [rifas, preguntas, ocultas] = await Promise.all([r.listarRifas(), deVerdad ? r.listarPreguntas() : [], deVerdad ? r.listarPreguntasOcultas().catch((): PreguntaOculta[] => []) : []]);
    const hoy = hoyDe(r.origen);
    return { rifas, preguntas: preguntas.map((p) => deApi(p, hoy)), ocultas: ocultas.map((p) => ocultaDeApi(p, hoy)) };
  });
  const datos = useUltimos(carga.datos);
  useAlVolver(carga.recargar);
  const [pestana, setPestana] = useState<Pestana>(variante === "respondidas" || variante === "opciones" ? "respondidas" : "pendientes");
  const [pendientes, setPendientes] = useState<PreguntaVista[]>(api || variante === "vacio" ? [] : PREGUNTAS_F7);
  const [respondidas, setRespondidas] = useState<PreguntaVista[]>(api ? [] : RESPONDIDAS_F7);
  const [ocultas, setOcultas] = useState<PreguntaVista[]>([]);
  const [activa, setActiva] = useState<PreguntaVista | null>(DE_RESPONDER.includes(variante) && !api ? (PREGUNTAS_F7[3] ?? null) : null);
  const [opciones, setOpciones] = useState<PreguntaVista | null>(variante === "opciones" ? (respondidas[0] ?? null) : null);
  const [ocultar, setOcultar] = useState<PreguntaVista | null>(variante === "ocultar" && !api ? (PREGUNTAS_F7[0] ?? null) : null);
  const [reporte, setReporte] = useState<PreguntaVista | null>(null);
  const [moviendo, setMoviendo] = useState(false);
  const [hojaRifa, setHojaRifa] = useState(variante === "filtro");
  const [rifaId, setRifaId] = useState<string | null>(api ? null : RIFA);
  const [publicadas, setPublicadas] = useState(0);
  const { aviso, mostrar, cerrar } = useAviso();
  // Cada carga nueva del servidor reemplaza las tres listas.
  const [cargadas, setCargadas] = useState<typeof datos>(undefined);
  if (api && datos && datos !== cargadas) {
    setCargadas(datos);
    setPendientes(datos.preguntas.filter((p) => !p.respuesta));
    setRespondidas(datos.preguntas.filter((p) => p.respuesta));
    setOcultas(datos.ocultas);
  }

  if (variante === "error" || (!datos && carga.estado === "error")) {
    return (
      <Pantalla>
        <ErrorCarga titulo="No pudimos cargar las preguntas" mensaje="Siguen guardadas. Vuelve a intentar." onReintentar={carga.reintentar} />
      </Pantalla>
    );
  }
  const cargando = variante === "cargando" || !datos;
  const todas = [...pendientes, ...respondidas, ...ocultas];
  // Con el servidor, las rifas que tienen preguntas: también se contesta con las ventas cerradas.
  const rifas = (datos?.rifas ?? []).filter((r) => (api ? todas.some((p) => p.rifaId === r.id) : r.estado === "En venta"));
  const rifa = rifas.find((r) => r.id === rifaId) ?? (api && rifas.length === 1 ? rifas[0] : undefined);
  // Todas las preguntas del ejemplo son de la moto.
  const deEsta = api || rifaId === null || rifaId === RIFA;
  const deRifa = (ps: PreguntaVista[]) => (api && rifaId ? ps.filter((p) => p.rifaId === rifaId) : ps);
  const lista: PreguntaVista[] = !deEsta ? [] : deRifa(pestana === "pendientes" ? pendientes : pestana === "respondidas" ? respondidas : ocultas);
  const totalRespondidas = api ? deRifa(respondidas).length : deEsta ? RESPONDIDAS_TOTAL + publicadas + (variante === "vacio" ? PREGUNTAS_F7.length : 0) : 0;

  /** Con tres pestañas no caben las cuentas de todas: queda la que pide algo. */
  const conOcultas = ocultas.length > 0 || pestana === "ocultas";

  const verFicha = (p: PreguntaVista) => router.push({ pathname: "/rifa/[id]/panel", params: { id: p.rifaId ?? RIFA } });
  /** Ocultar y volver a mostrar: queda registrado en el servidor. */
  const mover = async (p: PreguntaVista, accion: "ocultar" | "mostrar") => {
    setMoviendo(true);
    try {
      await (accion === "ocultar" ? repo.ocultarPregunta(p.repoId) : repo.mostrarPregunta(p.repoId)).catch((e: unknown) => {
        // Las preguntas del guion no están en el repositorio de ejemplo.
        if (api) throw e;
      });
      const sin = (ps: PreguntaVista[]) => ps.filter((x) => x.id !== p.id);
      setPendientes((ps) => (accion === "mostrar" && !p.respuesta ? [{ ...p, oculta: undefined }, ...sin(ps)] : sin(ps)));
      setRespondidas((ps) => (accion === "mostrar" && p.respuesta ? [{ ...p, oculta: undefined }, ...sin(ps)] : sin(ps)));
      setOcultas((ps) => (accion === "ocultar" ? [{ ...p, oculta: { puedesMostrarla: true } }, ...sin(ps)] : sin(ps)));
      setActiva(null);
      if (accion === "ocultar") mostrar("Ocultaste la pregunta.", { icono: "ojo-tachado", deshacer: () => void mover(p, "mostrar") });
      else {
        setPestana(p.respuesta ? "respondidas" : "pendientes");
        mostrar("La pregunta volvió a la ficha.", { icono: "ojo" });
      }
      if (api) carga.recargar();
    } catch (e) {
      mostrar(mensajeServidor(e) ?? "No pudimos guardar el cambio. Inténtalo de nuevo.", { icono: "alerta" });
    }
    setMoviendo(false);
    setOcultar(null);
  };
  const dialogoOcultar = (
    <Dialogo
      visible={Boolean(ocultar)}
      titulo="¿Ocultar esta pregunta?"
      texto="Deja de verse en la ficha. Queda registrado que la ocultaste y Clover puede revisarlo."
      confirmar={{
        texto: "Ocultar",
        peligro: true,
        onPress: () => ocultar && !moviendo && void mover(ocultar, "ocultar"),
      }}
      cancelar={{ texto: "Cancelar", onPress: () => setOcultar(null) }}
    />
  );
  const hojaReporte = reporte ? (
    <HojaReporte
      key={reporte.id}
      visible
      pregunta
      id={reporte.repoId}
      alias={reporte.alias}
      onCerrar={() => setReporte(null)}
      onListo={() => {
        setReporte(null);
        mostrar("Recibimos tu reporte. Clover lo revisa.");
      }}
      onFallo={(e) => {
        setReporte(null);
        mostrar(mensajeServidor(e) ?? "No pudimos enviar tu reporte. Inténtalo de nuevo.", { icono: "alerta" });
      }}
    />
  ) : null;

  if (activa && !cargando) {
    return (
      <>
        <Responder
          key={activa.id}
          pregunta={activa}
          variante={variante}
          onCerrar={() => setActiva(null)}
          onOcultar={() => setOcultar(activa)}
          onReportar={() => setReporte(activa)}
          rifaTitulo={rifas.length > 1 ? rifas.find((r) => r.id === activa.rifaId)?.titulo : undefined}
          avisoFuera={<AvisoAbajo aviso={aviso} onCerrar={cerrar} />}
          onPublicar={async (texto) => {
            await repo.responderPregunta(activa.repoId, texto);
            const editada = !pendientes.some((p) => p.id === activa.id);
            setPendientes((ps) => ps.filter((p) => p.id !== activa.id));
            setRespondidas((rs) => [{ ...activa, respuesta: texto, cuandoRespuesta: `Hoy, ${api ? horaBogota() : "09:43"}`, automatica: false }, ...rs.filter((r) => r.id !== activa.id)]);
            if (!editada) setPublicadas((n) => n + 1);
            setActiva(null);
            setPestana("respondidas");
            mostrar("Tu respuesta ya está en la ficha.");
            if (api) carga.recargar();
          }}
        />
        {dialogoOcultar}
        {hojaReporte}
      </>
    );
  }

  const deOpciones = (accion: (p: PreguntaVista) => void) => () => {
    const p = opciones;
    setOpciones(null);
    if (p) accion(p);
  };

  return (
    <Pantalla contenidoStyle={{ gap: espacio[4] }} onActualizar={carga.recargar} actualizando={carga.actualizando} encima={<AvisoAbajo aviso={aviso} onCerrar={cerrar} />}>
      <TituloGrande>Preguntas</TituloGrande>
      <Segmentado<Pestana>
        etiqueta="Preguntas"
        opciones={[
          { valor: "pendientes", texto: `Pendientes ${deEsta ? deRifa(pendientes).length : 0}` },
          { valor: "respondidas", texto: conOcultas ? "Respondidas" : `Respondidas ${totalRespondidas}` },
          ...(conOcultas ? [{ valor: "ocultas" as const, texto: "Ocultas" }] : []),
        ]}
        valor={pestana}
        onCambiar={setPestana}
      />
      <Tarjeta onPress={() => setHojaRifa(true)} etiqueta={`Rifa: ${rifa?.titulo ?? "todas"}. Cambiar`} style={{ flexDirection: "row", alignItems: "center", padding: 8, paddingRight: 14 }}>
        {rifa ? <MiniaturaDePremio premio={rifa.premio} tono="pino" lado={36} /> : <MiniaturaPremio lado={36} />}
        <Texto nivel="cuerpoFuerte" numberOfLines={1} style={{ flex: 1, fontSize: 15, lineHeight: 20 }}>
          {rifa?.titulo ?? "Todas tus rifas"}
        </Texto>
        <Icono nombre="abajo" tamano={20} color={claro.textoTerciario} />
      </Tarjeta>
      <Texto nivel="pie" tono="secundario">
        {pestana === "ocultas" ? "No se ven en la ficha de la rifa." : "Las ve cualquiera en la ficha de la rifa, con tu respuesta."}
      </Texto>

      {cargando ? (
        <View accessibilityLabel="Cargando las preguntas" accessibilityRole="progressbar">
          <Lista>
            {[0, 1, 2, 3].map((i) => (
              <View key={i} style={{ gap: 10, paddingVertical: 16 }}>
                <Esqueleto ancho="35%" alto={12} />
                <Esqueleto ancho="80%" alto={18} />
              </View>
            ))}
          </Lista>
        </View>
      ) : lista.length ? (
        <Lista>
          {lista.map((p) => (
            <FilaPregunta
              key={p.id}
              pregunta={p}
              respuesta={pestana === "pendientes" ? undefined : p.respuesta}
              onPress={() => (pestana === "pendientes" ? setActiva(p) : setOpciones(p))}
            />
          ))}
        </Lista>
      ) : pestana === "pendientes" ? (
        <View style={{ paddingTop: 56, gap: espacio[4] }}>
          <View style={[esquina.bloque, { width: 72, height: 72, alignItems: "center", justifyContent: "center", backgroundColor: color.protagonista }]}>
            <Icono nombre="check" tamano={32} color={color.sobreProtagonista} />
          </View>
          <View style={{ gap: espacio[2] }}>
            <Texto nivel="h1">{deEsta ? "Respondiste todo" : "Sin preguntas"}</Texto>
            <Texto tono="secundario">Cuando alguien pregunte algo nuevo, te avisamos.</Texto>
          </View>
          {deEsta ? <Boton bloque variante="secundario" texto="Ver las respondidas" onPress={() => setPestana("respondidas")} /> : null}
        </View>
      ) : (
        <Texto tono="secundario">{pestana === "ocultas" ? "No tienes preguntas ocultas." : `Todavía no has respondido preguntas${rifa ? " de esta rifa" : ""}.`}</Texto>
      )}

      <Hoja visible={Boolean(opciones)} onCerrar={() => setOpciones(null)} titulo="Esta pregunta">
        {opciones?.oculta ? (
          <>
            <Texto tono="secundario">
              {opciones.oculta.puedesMostrarla ? "La ocultaste tú. No se ve en la ficha y Clover puede revisarlo." : "La ocultó Clover. Si crees que es un error, escríbele a Soporte."}
              {opciones.oculta.motivo ? ` Motivo: ${opciones.oculta.motivo}` : ""}
            </Texto>
            <Lista suelta>
              {opciones.oculta.puedesMostrarla ? (
                <Fila icono="ojo" titulo="Volver a mostrarla" onPress={deOpciones((p) => void mover(p, "mostrar"))} />
              ) : (
                <Fila icono="mensajes" titulo="Escribir a Soporte" onPress={deOpciones(() => router.push({ pathname: "/cuenta/historial", params: { vista: "escribir" } }))} />
              )}
            </Lista>
          </>
        ) : (
          <Lista suelta>
            <Fila icono="editar" titulo="Editar la respuesta" detalle={opciones?.automatica ? "La contestó el asistente" : undefined} onPress={deOpciones(setActiva)} />
            <Fila icono="ojo" titulo="Ver en la ficha" onPress={deOpciones(verFicha)} />
            <Fila icono="ojo-tachado" titulo="Ocultar la pregunta" detalle="Queda registrado" onPress={deOpciones(setOcultar)} />
            <Fila icono="reportar" titulo="Reportar" onPress={deOpciones(setReporte)} />
          </Lista>
        )}
      </Hoja>
      {dialogoOcultar}
      {hojaReporte}
      <HojaRifa visible={hojaRifa} rifas={rifas} elegida={rifaId} pendientes={(id) => (api ? pendientes.filter((p) => p.rifaId === id).length : id === RIFA ? pendientes.length : 0)} total={api ? pendientes.length + respondidas.length : RESPONDIDAS_TOTAL + PREGUNTAS_F7.length} onElegir={setRifaId} onCerrar={() => setHojaRifa(false)} />
    </Pantalla>
  );
}

function HojaRifa({ visible, rifas, elegida, pendientes, total, onElegir, onCerrar }: { visible: boolean; rifas: Rifa[]; elegida: string | null; pendientes: (id: string) => number; total: number; onElegir: (id: string | null) => void; onCerrar: () => void }) {
  return (
    <Hoja visible={visible} onCerrar={onCerrar} titulo="¿De qué rifa?" accion={<Boton bloque texto="Listo" onPress={onCerrar} />}>
      <View accessibilityRole="radiogroup" accessibilityLabel="Rifa">
        <Lista suelta>
          <FilaRadio marcada={elegida === null} titulo="Todas" detalle={plural(total, "pregunta", "preguntas")} onPress={() => onElegir(null)} />
          {rifas.map((r) => (
            <FilaRadio
              key={r.id}
              marcada={elegida === r.id}
              titulo={r.titulo}
              detalle={`${r.autorizacion ? "5 garantías" : "Verificada por Clover"} · ${pendientes(r.id) ? plural(pendientes(r.id), "pendiente", "pendientes") : "Sin pendientes"}`}
              onPress={() => onElegir(r.id)}
            />
          ))}
        </Lista>
      </View>
    </Hoja>
  );
}

/** «karen.h · Hoy, 08:14», la pregunta y, si ya la tiene, su respuesta. */
function FilaPregunta({ pregunta, respuesta, onPress }: { pregunta: PreguntaVista; respuesta?: string; onPress: () => void }) {
  const fecha = pregunta.cuandoRespuesta ?? cuando(pregunta.cuando);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${pregunta.alias}, ${fecha}: ${pregunta.texto}${respuesta ? ` Tu respuesta: ${respuesta}` : ""}`}
      accessibilityHint={respuesta ? "Abre las opciones" : "Abre para responder"}
      style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 12 }, pressed ? { opacity: 0.6 } : null]}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Texto nivel="datoPie" tono="secundario">
          {pregunta.alias} · {fecha}
        </Texto>
        <Texto style={[estiloFamilia(700), { fontSize: 17, lineHeight: 23 }]}>{pregunta.texto}</Texto>
        {respuesta ? <Texto style={[estiloFamilia(500), { fontSize: 15, lineHeight: 21, marginTop: 2 }]}>{respuesta}</Texto> : null}
      </View>
      <Icono nombre="adelante" tamano={20} color={claro.textoTerciario} />
    </Pressable>
  );
}

function Responder({
  pregunta,
  variante,
  onCerrar,
  onOcultar,
  onReportar,
  onPublicar,
  avisoFuera,
  rifaTitulo,
}: {
  pregunta: PreguntaF7;
  variante: string;
  onCerrar: () => void;
  onOcultar: () => void;
  onReportar: () => void;
  onPublicar: (texto: string) => Promise<void>;
  avisoFuera: ReactNode;
  /** Con preguntas de varias rifas, de cuál es esta. */
  rifaTitulo?: string;
}) {
  const repo = useRepositorio();
  const api = repo.origen === "api";
  /** La del servidor: `undefined` mientras la escribe, vacía si no sabe qué proponer. */
  const [delServidor, setDelServidor] = useState<string | undefined>(undefined);
  const propuesta = api ? (delServidor ?? "") : pregunta.sugerencia;
  const escribiendo = api && delServidor === undefined;
  /** Sin propuesta no hay tarjeta del asistente. */
  const sinPropuesta = !propuesta;
  const yaDecia = pregunta.respuesta ?? "";
  const conPropuesta = variante === "sugerencia" || variante === "confirmar";
  const [texto, setTexto] = useState(yaDecia || (conPropuesta ? propuesta : variante === "promesa" ? PROMESA : variante === "telefono" ? "Llámanos al 300 000 0000 y te explicamos." : ""));
  const [deSugerencia, setDeSugerencia] = useState(conPropuesta);
  const [cargando, setCargando] = useState(variante === "sugerencia-cargando" || !DE_RESPONDER.includes(variante));
  const [borrada, setBorrada] = useState(variante === "vacia");
  const [ignorada, setIgnorada] = useState(false);
  const [confirmar, setConfirmar] = useState(variante === "confirmar");
  const [opciones, setOpciones] = useState(false);
  const [publicando, setPublicando] = useState(false);
  const { aviso, mostrar, cerrar } = useAviso();

  useEffect(() => {
    if (!api) return;
    let vivo = true;
    repo
      .sugerenciasAsistente("pregunta", pregunta.repoId)
      .then(([s]) => s?.texto ?? "")
      .catch(() => "")
      .then((t) => vivo && setDelServidor(t));
    return () => {
      vivo = false;
    };
  }, [api, repo, pregunta.repoId]);
  useEffect(() => {
    if (!cargando || variante === "sugerencia-cargando") return;
    const t = setTimeout(() => setCargando(false), 1200);
    return () => clearTimeout(t);
  }, [cargando, variante]);

  const contacto = errorContacto(texto, {
    telefono: "Quita el teléfono. Tus compradores te escriben por Clover.",
    "enlace-pago": "Quita el enlace. Los boletos solo se pagan dentro de Clover.",
  });
  const vacia = !texto.trim();
  const error = contacto ?? (borrada && vacia ? "Escribe tu respuesta." : null);
  const promesa = ignorada || contacto ? null : promesaEn(texto);
  const usar = () => {
    setTexto(propuesta);
    setDeSugerencia(true);
    setIgnorada(false);
    setBorrada(false);
  };

  return (
    <Pantalla
      cabecera={{ titulo: "Responder", cerrar: onCerrar, acciones: <BotonIcono relleno icono="mas-opciones" etiqueta="Opciones de la pregunta" onPress={() => setOpciones(true)} /> }}
      contenidoStyle={{ gap: espacio[4] }}
      accion={
        <>
          <Texto nivel="datoPie" tono="secundario" centrado>
            Se publica en la ficha de la rifa con tu nombre.
          </Texto>
          <Boton
            bloque
            variante="compra"
            texto="Publicar respuesta"
            cargando={publicando}
            deshabilitado={Boolean(contacto) || vacia}
            onPress={() => setConfirmar(true)}
          />
        </>
      }
      encima={
        <>
          {avisoFuera}
          <AvisoAbajo aviso={aviso} onCerrar={cerrar} />
        </>
      }
    >
      <View style={{ gap: 6 }}>
        <Texto nivel="datoPie" tono="secundario">
          {pregunta.alias} · {cuando(pregunta.cuando)}
          {rifaTitulo ? ` · ${rifaTitulo}` : ""}
        </Texto>
        <Texto nivel="h1" style={{ fontSize: 28, lineHeight: 33 }}>
          {pregunta.texto}
        </Texto>
      </View>
      <Campo etiqueta="Tu respuesta" ayuda={`${texto.length} de ${MAX_NOVEDAD}`} error={error ?? undefined}>
        <AreaTexto
          valor={texto}
          onChangeText={(v) => {
            setTexto(v);
            setIgnorada(false);
            // Si se borró todo, el campo pide la respuesta.
            setBorrada(!v.trim());
            if (!v) setDeSugerencia(false);
          }}
          filas={5}
          maxLength={MAX_NOVEDAD}
          marcador="Escribe tu respuesta"
        />
      </Campo>
      {promesa ? (
        <TarjetaAsistente>
          <Texto style={estiloFamilia(500)}>
            «{mayuscula(promesa)}» es una promesa y nadie puede asegurarla. {sinPropuesta ? "Cuenta mejor cómo se elige al ganador." : "Prueba con esto:"}
          </Texto>
          {sinPropuesta ? null : <Texto style={estiloFamilia(700)}>«{propuesta}»</Texto>}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {sinPropuesta ? null : <Boton compacto texto="Usar este texto" onPress={usar} />}
            <Boton compacto variante="secundario" texto="Dejar el mío" onPress={() => setIgnorada(true)} />
          </View>
        </TarjetaAsistente>
      ) : deSugerencia && !vacia ? (
        <LineaSugerido
          para="publicar"
          onQuitar={() => {
            setTexto(yaDecia);
            setDeSugerencia(false);
          }}
        />
      ) : vacia && (escribiendo || (cargando && !sinPropuesta)) ? (
        <Tarjeta style={{ padding: 18 }}>
          <FirmaAsistente tamano={26} texto="Escribiendo una propuesta…" />
          <View style={{ gap: 10 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Esqueleto alto={14} />
            <Esqueleto alto={14} ancho="92%" />
            <Esqueleto alto={14} ancho="60%" />
          </View>
        </Tarjeta>
      ) : vacia && !sinPropuesta ? (
        <TarjetaAsistente titulo="Propuesta del asistente · Inteligencia artificial">
          <Texto style={estiloFamilia(500)}>{propuesta}</Texto>
          <Texto nivel="pie" tono="secundario">
            Revísala antes de publicar. Puede equivocarse.
          </Texto>
          <Boton compacto texto="Usar esta respuesta" onPress={usar} style={{ alignSelf: "flex-start" }} />
        </TarjetaAsistente>
      ) : null}

      <DialogoPublicar
        visible={confirmar}
        titulo="¿Publicar tu respuesta?"
        texto="La ve cualquiera en la ficha de la rifa. Puedes editarla después."
        onCerrar={() => setConfirmar(false)}
        onPublicar={() => {
          setConfirmar(false);
          setPublicando(true);
          onPublicar(texto.trim()).catch((e: unknown) => {
            setPublicando(false);
            mostrar(mensajeServidor(e) ?? "No pudimos publicar. Tu texto sigue aquí.", { icono: "alerta" });
          });
        }}
      />
      <Hoja visible={opciones} onCerrar={() => setOpciones(false)} titulo="Esta pregunta">
        <Lista suelta>
          <Fila
            icono="ojo-tachado"
            titulo="Ocultar la pregunta"
            detalle="Queda registrado"
            onPress={() => {
              setOpciones(false);
              onOcultar();
            }}
          />
          <Fila
            icono="reportar"
            titulo="Reportar"
            onPress={() => {
              setOpciones(false);
              onReportar();
            }}
          />
        </Lista>
      </Hoja>
    </Pantalla>
  );
}
