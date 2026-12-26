/**
 * R26 · Preguntas de tus rifas. Pendientes y respondidas, son públicas; responder abre su propia pantalla, con una
 * propuesta del asistente que solo llena el campo. `?variante=` respondiendo · sugerencia · sugerencia-cargando ·
 * confirmar · promesa · telefono · vacia · respondidas · opciones · filtro · vacio · ocultar · cargando · error.
 */
import { AreaTexto, Campo } from "@clover/ui-movil";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { formatearFecha, formatearHora, type Pregunta, type Rifa } from "@clover/datos-rifadores";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { Boton, BotonIcono, Dialogo, ErrorCarga, Esqueleto, Fila, Hoja, Icono, Lista, MiniaturaPremio, Pantalla, Segmentado, Tarjeta, Texto, TituloGrande } from "@/locales";
import { claro, color, espacio, esquina, estiloFamilia } from "@/tema";
import { AvisoAbajo, FilaRadio, FirmaAsistente, LineaSugerido, TarjetaAsistente, useAviso } from "@/flujos/f7/chat";
import { MAX_NOVEDAD, PREGUNTAS_F7, RESPONDIDAS_F7, RESPONDIDAS_TOTAL, type PreguntaF7 } from "@/flujos/f7/guion";
import { DialogoPublicar } from "@/flujos/f7/menus";
import { errorContacto, promesaEn } from "@/flujos/f7/ocultos";

type Pestana = "pendientes" | "respondidas";
type Respondida = PreguntaF7 & { cuandoRespuesta?: string; rifaId?: string };

const deApi = (p: Pregunta): Respondida => ({ id: p.id, repoId: p.id, rifaId: p.rifaId, alias: p.alias, cuando: `${formatearFecha(p.instante)}, ${formatearHora(p.instante)}`, texto: p.texto, sugerencia: "", ...(p.respuesta ? { respuesta: p.respuesta } : {}) });

const RIFA = "RF-00142";
const DE_RESPONDER = ["respondiendo", "sugerencia", "sugerencia-cargando", "confirmar", "promesa", "telefono", "vacia"];
const PROMESA = "Compra varios boletos y seguro te la ganas.";

/** «08:14» es de hoy; «29/11/2026», de ayer. */
const cuando = (t: string) => (t.includes(":") && !t.includes("/") ? `Hoy, ${t}` : t.startsWith("30/11/2026 ") ? `Hoy, ${t.slice(11)}` : t === "29/11/2026" ? "Ayer" : t);
const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export default function Preguntas() {
  const { variante = "" } = useLocalSearchParams<{ variante?: string }>();
  const repo = useRepositorio();
  /** Con la API las preguntas son las del servidor; el guion solo existe en el ejemplo. */
  const api = repo.origen === "api";
  const carga = useCarga(async (r) => ({ rifas: await r.listarRifas(), preguntas: r.origen === "api" ? (await r.listarPreguntas()).map(deApi) : [] }));
  const [pestana, setPestana] = useState<Pestana>(variante === "respondidas" || variante === "opciones" ? "respondidas" : "pendientes");
  const [pendientes, setPendientes] = useState<Respondida[]>(api || variante === "vacio" ? [] : PREGUNTAS_F7);
  const [respondidas, setRespondidas] = useState<Respondida[]>(api ? [] : RESPONDIDAS_F7);
  const [activa, setActiva] = useState<PreguntaF7 | null>(DE_RESPONDER.includes(variante) ? (PREGUNTAS_F7[3] ?? null) : null);
  const [opciones, setOpciones] = useState<Respondida | null>(variante === "opciones" ? (respondidas[0] ?? null) : null);
  const [ocultar, setOcultar] = useState<PreguntaF7 | null>(variante === "ocultar" ? (PREGUNTAS_F7[0] ?? null) : null);
  const [hojaRifa, setHojaRifa] = useState(variante === "filtro");
  const [rifaId, setRifaId] = useState<string | null>(api ? null : RIFA);
  const [publicadas, setPublicadas] = useState(0);
  const { aviso, mostrar, cerrar } = useAviso();
  const delServidor = api && carga.estado === "listo" ? carga.datos.preguntas : null;
  // Cada carga nueva del servidor reemplaza las dos listas.
  const [cargadas, setCargadas] = useState<Respondida[] | null>(null);
  if (delServidor && delServidor !== cargadas) {
    setCargadas(delServidor);
    setPendientes(delServidor.filter((p) => !p.respuesta));
    setRespondidas(delServidor.filter((p) => p.respuesta));
  }

  if (variante === "error" || carga.estado === "error") {
    return (
      <Pantalla>
        <ErrorCarga titulo="No pudimos cargar las preguntas" mensaje="Siguen guardadas. Vuelve a intentar." onReintentar={carga.reintentar} />
      </Pantalla>
    );
  }
  const cargando = variante === "cargando" || carga.estado !== "listo";
  const rifas = carga.estado === "listo" ? carga.datos.rifas.filter((r) => r.estado === "En venta") : [];
  const rifa = rifas.find((r) => r.id === rifaId);
  // Todas las preguntas del ejemplo son de la moto.
  const deEsta = api || rifaId === null || rifaId === RIFA;
  const deRifa = (ps: Respondida[]) => (api && rifaId ? ps.filter((p) => p.rifaId === rifaId) : ps);
  const lista: Respondida[] = !deEsta ? [] : deRifa(pestana === "pendientes" ? pendientes : respondidas);
  const totalRespondidas = api ? deRifa(respondidas).length : deEsta ? RESPONDIDAS_TOTAL + publicadas + (variante === "vacio" ? PREGUNTAS_F7.length : 0) : 0;

  const verFicha = (p: Respondida) => router.push({ pathname: "/rifa/[id]/panel", params: { id: p.rifaId ?? RIFA } });
  const reportar = () => mostrar("Recibimos tu reporte. Clover lo revisa.");
  const quitar = (p: PreguntaF7) => {
    setPendientes((ps) => ps.filter((x) => x.id !== p.id));
    setRespondidas((rs) => rs.filter((x) => x.id !== p.id));
  };
  const dialogoOcultar = (
    <Dialogo
      visible={Boolean(ocultar)}
      titulo="¿Ocultar esta pregunta?"
      texto="Deja de verse en la ficha. Queda registrado que la ocultaste y Clover puede revisarlo."
      confirmar={{
        texto: "Ocultar",
        peligro: true,
        onPress: () => {
          if (ocultar) quitar(ocultar);
          setOcultar(null);
          setActiva(null);
          mostrar("Ocultaste la pregunta.");
        },
      }}
      cancelar={{ texto: "Cancelar", onPress: () => setOcultar(null) }}
    />
  );

  if (activa && !cargando) {
    return (
      <>
        <Responder
          key={activa.id}
          pregunta={activa}
          variante={variante}
          onCerrar={() => setActiva(null)}
          onOcultar={() => setOcultar(activa)}
          onReportar={reportar}
          avisoFuera={<AvisoAbajo aviso={aviso} onCerrar={cerrar} />}
          onPublicar={async (texto) => {
            await repo.responderPregunta(activa.repoId, texto);
            const editada = !pendientes.some((p) => p.id === activa.id);
            setPendientes((ps) => ps.filter((p) => p.id !== activa.id));
            setRespondidas((rs) => [{ ...activa, respuesta: texto, cuandoRespuesta: api ? "Hoy" : "Hoy, 09:43" }, ...rs.filter((r) => r.id !== activa.id)]);
            if (!editada) setPublicadas((n) => n + 1);
            setActiva(null);
            setPestana("respondidas");
            mostrar("Tu respuesta ya está en la ficha.");
          }}
        />
        {dialogoOcultar}
      </>
    );
  }

  const deOpciones = (accion: (p: Respondida) => void) => () => {
    const p = opciones;
    setOpciones(null);
    if (p) accion(p);
  };

  return (
    <Pantalla contenidoStyle={{ gap: espacio[4] }} encima={<AvisoAbajo aviso={aviso} onCerrar={cerrar} />}>
      <TituloGrande>Preguntas</TituloGrande>
      <Segmentado<Pestana>
        etiqueta="Preguntas"
        opciones={[
          { valor: "pendientes", texto: `Pendientes ${deEsta ? deRifa(pendientes).length : 0}` },
          { valor: "respondidas", texto: `Respondidas ${totalRespondidas}` },
        ]}
        valor={pestana}
        onCambiar={setPestana}
      />
      <Tarjeta onPress={() => setHojaRifa(true)} etiqueta={`Rifa: ${rifa?.titulo ?? "todas"}. Cambiar`} style={{ flexDirection: "row", alignItems: "center", padding: 8, paddingRight: 14 }}>
        {rifa ? <MiniaturaPremio categoria={rifa.premio.categoria} tono="pino" lado={36} /> : <MiniaturaPremio lado={36} />}
        <Texto nivel="cuerpoFuerte" numberOfLines={1} style={{ flex: 1, fontSize: 15, lineHeight: 20 }}>
          {rifa?.titulo ?? "Todas tus rifas"}
        </Texto>
        <Icono nombre="abajo" tamano={20} color={claro.textoTerciario} />
      </Tarjeta>
      <Texto nivel="pie" tono="secundario">
        Las ve cualquiera en la ficha de la rifa, con tu respuesta.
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
              respuesta={pestana === "respondidas" ? p.respuesta : undefined}
              onPress={() => (pestana === "respondidas" ? setOpciones(p) : setActiva(p))}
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
        <Texto tono="secundario">Todavía no has respondido preguntas de esta rifa.</Texto>
      )}

      <Hoja visible={Boolean(opciones)} onCerrar={() => setOpciones(null)} titulo="Esta pregunta">
        <Lista suelta>
          <Fila icono="editar" titulo="Editar la respuesta" onPress={deOpciones(setActiva)} />
          <Fila icono="ojo" titulo="Ver en la ficha" onPress={deOpciones(verFicha)} />
          {/* Ocultar y reportar una pregunta todavía no salen del equipo: con la API no se ofrecen. */}
          {api ? null : <Fila icono="ojo-tachado" titulo="Ocultar la pregunta" detalle="Queda registrado" onPress={deOpciones(setOcultar)} />}
          {api ? null : <Fila icono="reportar" titulo="Reportar" onPress={deOpciones(reportar)} />}
        </Lista>
      </Hoja>
      {dialogoOcultar}
      <HojaRifa visible={hojaRifa} rifas={rifas} elegida={rifaId} pendientes={(id) => (api ? pendientes.filter((p) => p.rifaId === id).length : id === RIFA ? pendientes.length : 0)} total={api ? pendientes.length + respondidas.length : RESPONDIDAS_TOTAL + PREGUNTAS_F7.length} onElegir={setRifaId} onCerrar={() => setHojaRifa(false)} />
    </Pantalla>
  );
}

function HojaRifa({ visible, rifas, elegida, pendientes, total, onElegir, onCerrar }: { visible: boolean; rifas: Rifa[]; elegida: string | null; pendientes: (id: string) => number; total: number; onElegir: (id: string | null) => void; onCerrar: () => void }) {
  return (
    <Hoja visible={visible} onCerrar={onCerrar} titulo="¿De qué rifa?" accion={<Boton bloque texto="Listo" onPress={onCerrar} />}>
      <View accessibilityRole="radiogroup" accessibilityLabel="Rifa">
        <Lista suelta>
          <FilaRadio marcada={elegida === null} titulo="Todas" detalle={`${total} preguntas`} onPress={() => onElegir(null)} />
          {rifas.map((r) => (
            <FilaRadio
              key={r.id}
              marcada={elegida === r.id}
              titulo={r.titulo}
              detalle={`${r.autorizacion ? "5 garantías" : "Verificada por Clover"} · ${pendientes(r.id) ? `${pendientes(r.id)} pendientes` : "Sin pendientes"}`}
              onPress={() => onElegir(r.id)}
            />
          ))}
        </Lista>
      </View>
    </Hoja>
  );
}

/** «karen.h · Hoy, 08:14», la pregunta y, si ya la tiene, su respuesta. */
function FilaPregunta({ pregunta, respuesta, onPress }: { pregunta: Respondida; respuesta?: string; onPress: () => void }) {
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
}: {
  pregunta: PreguntaF7;
  variante: string;
  onCerrar: () => void;
  onOcultar: () => void;
  onReportar: () => void;
  onPublicar: (texto: string) => Promise<void>;
  avisoFuera: ReactNode;
}) {
  const propuesta = pregunta.sugerencia;
  /** El servidor no propone respuestas a preguntas: sin propuesta no hay tarjeta del asistente. */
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
  const { aviso, mostrar, cerrar } = useAviso();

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
  const promesa = ignorada || contacto || sinPropuesta ? null : promesaEn(texto);
  const usar = () => {
    setTexto(propuesta);
    setDeSugerencia(true);
    setIgnorada(false);
    setBorrada(false);
  };

  return (
    <Pantalla
      cabecera={{ titulo: "Responder", cerrar: onCerrar, acciones: sinPropuesta ? undefined : <BotonIcono relleno icono="mas-opciones" etiqueta="Opciones de la pregunta" onPress={() => setOpciones(true)} /> }}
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
          <Texto style={estiloFamilia(500)}>«{mayuscula(promesa)}» es una promesa y nadie puede asegurarla. Prueba con esto:</Texto>
          <Texto style={estiloFamilia(700)}>«{propuesta}»</Texto>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            <Boton compacto texto="Usar este texto" onPress={usar} />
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
      ) : sinPropuesta ? null : vacia && cargando ? (
        <Tarjeta style={{ padding: 18 }}>
          <FirmaAsistente tamano={26} texto="Escribiendo una propuesta…" />
          <View style={{ gap: 10 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Esqueleto alto={14} />
            <Esqueleto alto={14} ancho="92%" />
            <Esqueleto alto={14} ancho="60%" />
          </View>
        </Tarjeta>
      ) : vacia ? (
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
          onPublicar(texto.trim()).catch(() => mostrar("No pudimos publicar. Tu texto sigue aquí.", { icono: "alerta" }));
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
