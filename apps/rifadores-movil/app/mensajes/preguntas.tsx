/**
 * R26 · Preguntas de sus rifas. Pendientes y respondidas; responder en público con ayuda
 * opcional del asistente (la sugerencia solo llena el compositor). `?variante=` respondiendo ·
 * sugerencia · sugerencia-cargando · confirmar · promesa · respondidas · vacio · ocultar ·
 * cargando · error.
 */
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { Boton, BotonIcono, ErrorCarga, Hoja, Icono, Pantalla, Segmentado, Texto, Vacio } from "@/locales";
import { claro, color, esquina, espacio, margen } from "@/tema";
import { BurbujaAsistente, ChipSugerido, Compositor, LineaSugerido } from "@/flujos/f7/chat";
import { AvisoBreve, BloqueGris, Enlace, Esqueleto, FilaAccion, HojaAntesDespues, LineasEsqueleto, useAvisoBreve } from "@/flujos/f7/comun";
import { MAX_NOVEDAD, PREGUNTAS_F7, RESPONDIDAS_TOTAL, type PreguntaF7 } from "@/flujos/f7/guion";
import { errorContacto, promesaEn } from "@/flujos/f7/ocultos";

type Pestana = "pendientes" | "respondidas";

export default function Preguntas() {
  const { variante = "" } = useLocalSearchParams<{ variante?: string }>();
  const repo = useRepositorio();
  const zona = useSafeAreaInsets();
  const carga = useCarga(async (r) => ({ preguntas: await r.listarPreguntas(), rifas: await r.listarRifas() }));
  const respondiendoInicial = ["respondiendo", "sugerencia", "sugerencia-cargando", "confirmar", "promesa"].includes(variante) ? "q4" : null;
  const [pestana, setPestana] = useState<Pestana>(variante === "respondidas" ? "respondidas" : "pendientes");
  const [pendientes, setPendientes] = useState<PreguntaF7[]>(variante === "vacio" ? [] : PREGUNTAS_F7);
  const [respondidas, setRespondidas] = useState<(PreguntaF7 & { cuandoRespuesta?: string })[]>(
    PREGUNTAS_F7.map((p, i) => ({ ...p, respuesta: p.sugerencia, cuandoRespuesta: i === 0 ? "30/11/2026 09:22" : undefined })),
  );
  const [activa, setActiva] = useState<string | null>(respondiendoInicial);
  const [sugerencia, setSugerencia] = useState<"no" | "cargando" | "lista">(variante === "respondiendo" ? "lista" : variante === "sugerencia-cargando" ? "cargando" : "no");
  const actual = pendientes.find((p) => p.id === activa);
  const [texto, setTexto] = useState(
    variante === "sugerencia" || variante === "confirmar" ? (actual?.sugerencia ?? "") : variante === "promesa" ? "Tranquila, ganar es fácil: compra varios boletos." : "",
  );
  const [deSugerencia, setDeSugerencia] = useState(variante === "sugerencia" || variante === "confirmar");
  const [intento, setIntento] = useState(false);
  const [confirmar, setConfirmar] = useState(variante === "confirmar");
  const [ignorada, setIgnorada] = useState(false);
  const [hojaCambio, setHojaCambio] = useState(false);
  const [opciones, setOpciones] = useState<PreguntaF7 | null>(null);
  const [ocultar, setOcultar] = useState<PreguntaF7 | null>(variante === "ocultar" ? (PREGUNTAS_F7[0] ?? null) : null);
  const [hojaRifa, setHojaRifa] = useState(false);
  const [publicadas, setPublicadas] = useState(0);
  const toast = useAvisoBreve();

  useEffect(() => {
    if (sugerencia !== "cargando" || variante === "sugerencia-cargando") return;
    const t = setTimeout(() => setSugerencia("lista"), 1200);
    return () => clearTimeout(t);
  }, [sugerencia, variante]);

  if (variante === "error" || carga.estado === "error") {
    return (
      <Pantalla cabecera={{ titulo: "Preguntas" }}>
        <ErrorCarga mensaje="No pudimos cargar las preguntas." onReintentar={carga.reintentar} />
      </Pantalla>
    );
  }
  const cargando = variante === "cargando" || carga.estado === "cargando";
  const rifa = carga.estado === "listo" ? carga.datos.rifas.find((r) => r.estado === "En venta") : undefined;
  const tituloRifa = rifa?.titulo ?? "Moto Yamaha MT-03 2027";

  const errorRespuesta =
    intento && !texto.trim()
      ? "Escribe tu respuesta."
      : errorContacto(texto, {
          telefono: "Quita el número de teléfono. Las respuestas públicas no pueden tener datos de contacto.",
          "enlace-pago": "Quita el enlace. Las respuestas públicas no pueden tener enlaces.",
        });
  const promesa = !ignorada ? promesaEn(texto) : null;

  const empezar = (p: PreguntaF7, sugerir: boolean) => {
    setActiva(p.id);
    setTexto("");
    setDeSugerencia(false);
    setIntento(false);
    setSugerencia(sugerir ? "cargando" : "no");
  };
  const cerrarRespuesta = () => {
    setActiva(null);
    setTexto("");
    setSugerencia("no");
  };
  const publicar = async () => {
    if (!actual) return;
    setConfirmar(false);
    await repo.responderPregunta(actual.repoId, texto).catch(() => undefined);
    setPendientes((ps) => ps.filter((p) => p.id !== actual.id));
    setRespondidas((rs) => [{ ...actual, respuesta: texto, cuandoRespuesta: "30/11/2026 09:41" }, ...rs.filter((r) => r.id !== actual.id)]);
    setPublicadas((n) => n + 1);
    cerrarRespuesta();
    toast.mostrar("Publicamos tu respuesta.");
  };

  const tarjeta = (p: PreguntaF7, resaltada = false) => (
    <View key={p.id} style={[estilos.tarjeta, resaltada && { borderColor: color.tinta }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[2] }}>
        <Texto nivel="pie" style={{ fontWeight: "600", flex: 1 }}>
          {p.alias}
        </Texto>
        <Texto nivel="pie" mono tono="secundario">
          {p.cuando}
        </Texto>
        {!resaltada ? <BotonIcono icono="mas-opciones" etiqueta={`Opciones de la pregunta de ${p.alias}`} onPress={() => setOpciones(p)} /> : null}
      </View>
      <Texto>{p.texto}</Texto>
      {!resaltada ? (
        <View style={{ flexDirection: "row", gap: espacio[2], alignItems: "center", flexWrap: "wrap" }}>
          <Boton texto="Responder" variante="secundario" onPress={() => empezar(p, false)} />
          <Boton texto="Sugerir respuesta" variante="texto" icono="asistente" onPress={() => empezar(p, true)} />
        </View>
      ) : null}
    </View>
  );

  const encima = actual ? (
    <>
      {promesa ? (
        <View style={{ paddingHorizontal: margen }}>
          <BurbujaAsistente>
            <Texto>“{promesa.charAt(0).toUpperCase() + promesa.slice(1)}” es una promesa. Te sugiero explicar cómo se elige al ganador.</Texto>
            <View style={{ flexDirection: "row", gap: espacio[2] }}>
              <Boton texto="Usar sugerencia" variante="secundario" onPress={() => setHojaCambio(true)} />
              <Boton texto="Ignorar" variante="texto" onPress={() => setIgnorada(true)} />
            </View>
          </BurbujaAsistente>
        </View>
      ) : null}
      <Texto nivel="pie" tono="secundario" numberOfLines={1} style={{ paddingHorizontal: margen }}>
        Respuesta pública a {actual.alias}
      </Texto>
      {deSugerencia && texto ? <LineaSugerido onQuitar={() => (setTexto(""), setDeSugerencia(false))} /> : null}
    </>
  ) : null;

  return (
    <Pantalla fija cabecera={{ titulo: "Preguntas", atras: actual ? cerrarRespuesta : true }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: margen, gap: espacio[4] }} keyboardShouldPersistTaps="handled">
        {actual ? (
          <>
            {tarjeta(actual, true)}
            {sugerencia === "cargando" ? (
              <BurbujaAsistente pie="Estoy escribiendo una propuesta…">
                <LineasEsqueleto lineas={3} />
              </BurbujaAsistente>
            ) : null}
            {sugerencia === "lista" ? (
              <BurbujaAsistente ancha pie="Revísala antes de publicar. Puede equivocarse.">
                <Texto>Te propongo esta respuesta con las reglas de tu rifa:</Texto>
                <ChipSugerido bloque texto={actual.sugerencia} onPress={() => (setTexto(actual.sugerencia), setDeSugerencia(true), setSugerencia("no"))} />
              </BurbujaAsistente>
            ) : null}
          </>
        ) : (
          <>
            <Segmentado<Pestana>
              etiqueta="Preguntas"
              opciones={[
                { valor: "pendientes", texto: `Pendientes ${pendientes.length}` },
                { valor: "respondidas", texto: `Respondidas ${RESPONDIDAS_TOTAL + publicadas}` },
              ]}
              valor={pestana}
              onCambiar={setPestana}
            />
            <Pressable onPress={() => setHojaRifa(true)} accessibilityRole="button" accessibilityLabel={`Rifa: ${tituloRifa}. Cambiar`} style={estilos.chipRifa}>
              <Texto nivel="pie">{tituloRifa}</Texto>
              <Icono nombre="abajo" tamano={16} />
            </Pressable>
            <BloqueGris texto="Las preguntas y tus respuestas son públicas: las ve cualquiera en la ficha de la rifa." />
            {cargando ? (
              [0, 1, 2].map((i) => <Esqueleto key={i} alto={140} />)
            ) : pestana === "pendientes" ? (
              pendientes.length === 0 ? (
                <Vacio icono="preguntar" titulo="No tienes preguntas pendientes" texto="Las preguntas nuevas de tus rifas aparecen aquí." />
              ) : (
                pendientes.map((p) => tarjeta(p))
              )
            ) : (
              respondidas.map((p) => (
                <View key={p.id} style={estilos.tarjeta}>
                  <View style={{ flexDirection: "row", gap: espacio[2] }}>
                    <Texto nivel="pie" style={{ fontWeight: "600", flex: 1 }}>
                      {p.alias}
                    </Texto>
                    <Texto nivel="pie" mono tono="secundario">
                      {p.cuando}
                    </Texto>
                  </View>
                  <Texto>{p.texto}</Texto>
                  <View style={estilos.respuesta}>
                    <Texto>{p.respuesta}</Texto>
                    {p.cuandoRespuesta ? (
                      <Texto nivel="pie" mono tono="secundario">
                        Respondida por ti · {p.cuandoRespuesta}
                      </Texto>
                    ) : null}
                  </View>
                  <View style={{ flexDirection: "row", gap: espacio[4] }}>
                    <Enlace texto="Editar" onPress={() => (setPendientes((ps) => [p, ...ps.filter((x) => x.id !== p.id)]), setActiva(p.id), setTexto(p.respuesta ?? ""))} pequeno />
                    <Enlace texto="Ver en la ficha" onPress={() => router.push({ pathname: "/rifa/[id]/panel", params: { id: "RF-00142" } })} pequeno />
                  </View>
                </View>
              ))
            )}
          </>
        )}
      </ScrollView>

      {actual ? (
        <View>
          <Compositor
            valor={texto}
            onCambiar={(v) => (setTexto(v), setIgnorada(false), !v && setDeSugerencia(false))}
            onEnviar={() => {
              setIntento(true);
              if (texto.trim() && !errorRespuesta) setConfirmar(true);
            }}
            placeholder="Escribe tu respuesta"
            textoBoton="Responder"
            max={MAX_NOVEDAD}
            bloqueado={Boolean(errorRespuesta)}
            error={errorRespuesta}
            encima={encima}
            autoFocus={variante === ""}
          />
          <Texto nivel="pie" tono="secundario" style={{ paddingHorizontal: margen, paddingBottom: espacio[2] + zona.bottom, backgroundColor: color.papel }}>
            Se publica en la ficha de la rifa con tu nombre.
          </Texto>
        </View>
      ) : null}

      <AvisoBreve texto={toast.aviso?.texto ?? ""} visible={Boolean(toast.aviso)} onCerrar={toast.cerrar} abajo={espacio[4] + zona.bottom} />

      <Hoja
        visible={confirmar}
        onCerrar={() => setConfirmar(false)}
        titulo="¿Publicar tu respuesta?"
        accion={
          <>
            <Boton texto="Publicar" onPress={() => void publicar()} bloque />
            <Boton texto="Seguir editando" variante="secundario" onPress={() => setConfirmar(false)} bloque />
          </>
        }
      >
        <Texto>
          Se verá en la ficha de {tituloRifa} y le avisamos a {actual?.alias}.
        </Texto>
      </Hoja>

      <HojaAntesDespues
        visible={hojaCambio}
        titulo="¿Cambiar tu respuesta?"
        antes={texto}
        despues={PREGUNTAS_F7[3]?.sugerencia ?? ""}
        onConfirmar={() => (setTexto(PREGUNTAS_F7[3]?.sugerencia ?? ""), setDeSugerencia(true), setHojaCambio(false), setIgnorada(true))}
        onCancelar={() => setHojaCambio(false)}
      />

      <Hoja visible={Boolean(opciones)} onCerrar={() => setOpciones(null)} accion={<Boton texto="Cancelar" variante="secundario" onPress={() => setOpciones(null)} bloque />}>
        <FilaAccion icono="ojo-tachado" texto="Ocultar pregunta" onPress={() => (setOcultar(opciones), setOpciones(null))} />
        <FilaAccion icono="reportar" texto="Reportar" onPress={() => (setOpciones(null), toast.mostrar("Recibimos tu reporte. El equipo de Clover lo revisa."))} />
      </Hoja>
      <Hoja
        visible={Boolean(ocultar)}
        onCerrar={() => setOcultar(null)}
        titulo="¿Ocultar esta pregunta?"
        accion={
          <>
            <Boton
              texto="Ocultar"
              onPress={() => {
                setPendientes((ps) => ps.filter((p) => p.id !== ocultar?.id));
                setOcultar(null);
                toast.mostrar("Ocultamos la pregunta.");
              }}
              bloque
            />
            <Boton texto="Cancelar" variante="secundario" onPress={() => setOcultar(null)} bloque />
          </>
        }
      >
        <Texto>Deja de verse en la ficha. Úsalo solo si es ofensiva o no tiene que ver con la rifa. Queda registrado.</Texto>
      </Hoja>
      <Hoja visible={hojaRifa} onCerrar={() => setHojaRifa(false)} titulo="Elige la rifa" accion={<Boton texto="Listo" onPress={() => setHojaRifa(false)} bloque />}>
        <Texto>{tituloRifa}</Texto>
        <Texto nivel="pie" tono="secundario">
          Solo aparecen tus rifas con preguntas.
        </Texto>
      </Hoja>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  tarjeta: { ...esquina.m, borderWidth: 1, borderColor: claro.linea, padding: espacio[4], gap: espacio[2] },
  chipRifa: { flexDirection: "row", alignItems: "center", gap: espacio[1], alignSelf: "flex-start", minHeight: 40, borderRadius: 20, borderWidth: 1, borderColor: claro.lineaControl, paddingHorizontal: espacio[4] },
  respuesta: { ...esquina.s, backgroundColor: claro.superficie, padding: espacio[3], gap: espacio[1] },
});
