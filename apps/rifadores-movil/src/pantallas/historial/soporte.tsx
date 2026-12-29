/** Historial · Soporte: asistente, tus casos, respuestas rápidas y textos legales; escribir y seguir un caso. */
import { Campo, Selector } from "@clover/ui-movil";
import { ErrorRepositorio, formatearFecha, formatearHora, MAX_ADJUNTOS_CASO, MIN_DESCRIPCION_CASO, type CasoSoporte, type DetalleCaso } from "@clover/datos-rifadores";
import { router, useLocalSearchParams } from "expo-router";
import { Fragment, useEffect, useRef, useState } from "react";
import { AppState, ScrollView, View } from "react-native";
import { ListaAdjuntos, useAdjuntos } from "@/datos/adjuntos";
import { useBajar } from "@/datos/documentos";
import { codigoServidor, mensajeServidor } from "@/datos/errores";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { contenidoParaSubir } from "@/datos/subir";
import { BarraEscritura, Burbuja, MarcoHilo, SeparadorFecha } from "@/flujos/f7/chat";
import { AvisoBreve, CampoTexto, Dialogo, FilaAccion, FilasEsqueleto, LogoAsistente, useAvisoBreve } from "@/flujos/f7/comun";
import { diaBogota } from "@/pantallas/avisos/rutas";
import { Boton, BotonIcono, Chip, ErrorCarga, Fila, FilaChips, Grupo, Hoja, Icono, Lista, Pantalla, Seccion, Tarjeta, Texto, TituloGrande, useTema, Vacio } from "@/locales";
import { color, espacio, margen } from "@/tema";
import { abrir, cambiar, conCapturas, HORARIO, leerHistorial, MAX_MENSAJE, RESPUESTAS, TEMAS, volverA, type DatosHistorial, type Respuesta } from "./datos";

const VISIBLES = 3;

export function SeccionSoporte({ d, alPreguntar }: { d: DatosHistorial; alPreguntar: (r: Respuesta) => void }) {
  const [todos, setTodos] = useState(false);
  const casos = todos ? d.casos : d.casos.slice(0, VISIBLES);
  return (
    <>
      <Texto>Te respondemos {HORARIO}, hora de Bogotá.</Texto>
      <Tarjeta onPress={() => router.push("/mensajes/asistente")} etiqueta="Asistente de Clover, inteligencia artificial. Responde al instante." style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <LogoAsistente tamano={48} />
        <View style={{ flex: 1 }}>
          <Texto nivel="h3" accessibilityRole="text">
            Asistente de Clover
          </Texto>
          <Texto nivel="pie" tono="secundario">
            Inteligencia artificial · responde al instante
          </Texto>
        </View>
        <Icono nombre="adelante" tamano={20} color={color.autoridad} />
      </Tarjeta>
      <Seccion titulo="Tus casos">
        {casos.length === 0 ? (
          <Texto nivel="pie" tono="secundario">
            Aquí quedan las conversaciones con Soporte.
          </Texto>
        ) : (
          <Grupo>
            {casos.map((c) => (
              <FilaCaso key={c.id} caso={c} />
            ))}
          </Grupo>
        )}
        {d.casos.length > casos.length ? <Boton texto="Ver todos los casos" variante="secundario" bloque onPress={() => setTodos(true)} /> : null}
      </Seccion>
      <Seccion titulo="Respuestas rápidas">
        <Grupo>
          {RESPUESTAS.map((r) => (
            <Fila key={r.pregunta} icono={r.icono} titulo={r.pregunta} onPress={() => alPreguntar(r)} />
          ))}
          <Fila icono="info" titulo="Preguntas frecuentes" onPress={() => router.push("/cuenta/preguntas-frecuentes")} />
        </Grupo>
      </Seccion>
      <Seccion titulo="Textos legales">
        <Grupo>
          <Fila icono="documento" titulo="Términos para rifadores" onPress={() => router.push("/cuenta/legal?clave=terminos-rifadores")} />
          <Fila icono="candado" titulo="Tratamiento de datos personales" onPress={() => router.push("/cuenta/legal?clave=politica-datos")} />
        </Grupo>
      </Seccion>
    </>
  );
}

function FilaCaso({ caso: c }: { caso: CasoSoporte }) {
  return <Fila icono="mensajes" titulo={c.asunto} detalle={`${c.estado} · ${formatearFecha(c.fecha)}`} etiqueta={`Caso ${c.id}: ${c.asunto}. ${c.estado}, ${formatearFecha(c.fecha)}`} onPress={() => abrir("caso", { caso: c.id })} />;
}

export function HojaRespuesta({ respuesta, onCerrar }: { respuesta: Respuesta | null; onCerrar: () => void }) {
  return (
    <Hoja
      visible={respuesta !== null}
      onCerrar={onCerrar}
      titulo={respuesta?.titulo}
      accion={
        <View style={{ gap: 10 }}>
          <Boton texto="Entendido" onPress={onCerrar} bloque />
          <Boton texto="Escribir a Soporte" variante="secundario" onPress={() => (onCerrar(), abrir("escribir"))} bloque />
        </View>
      }
    >
      <Texto>{respuesta?.texto}</Texto>
      <Texto nivel="pie" tono="secundario">
        {respuesta?.nota}
      </Texto>
    </Hoja>
  );
}

// ---------------------------------------------------------------- Escribir

const NINGUNA = "Ninguna en especial";

export function EscribirASoporte() {
  const params = useLocalSearchParams<{ variante?: string; tema?: string; rifa?: string }>();
  const repo = useRepositorio();
  const datos = useCarga(leerHistorial);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [corto, setCorto] = useState(false);
  const [tema, setTema] = useState<string>(TEMAS.find((t) => t === params.tema) ?? (params.rifa ? "Una rifa" : "Mi plata"));
  const [rifa, setRifa] = useState<string | null>(null);
  const [texto, setTexto] = useState(params.variante === "lleno" ? "La comisión que aparece en la liquidación no coincide con lo que pagué." : "");
  const capturas = useAdjuntos("adjunto_reclamo", MAX_ADJUNTOS_CASO);

  const rifas = datos.estado === "listo" ? [...datos.datos.rifas.filter((r) => r.estado !== "Borrador"), ...datos.datos.anteriores] : [];
  const unicas = [...new Map(rifas.map((r) => [r.id, r.titulo])).entries()];
  const enVenta = datos.estado === "listo" ? datos.datos.rifas.find((r) => r.estado === "En venta")?.id : undefined;
  const elegida = rifa ?? (unicas.some(([id]) => id === params.rifa) ? params.rifa : enVenta) ?? NINGUNA;
  const largo = texto.trim().length;
  const sobra = texto.length - MAX_MENSAJE;

  const enviar = async () => {
    if (largo < MIN_DESCRIPCION_CASO) return setCorto(true);
    setEnviando(true);
    setError(null);
    try {
      const caso = await repo.abrirCasoConCapturas({ tema, texto: texto.trim(), capturas: await Promise.all(capturas.archivos.map(contenidoParaSubir)), ...(elegida !== NINGUNA ? { rifaId: elegida } : {}) });
      cambiar("enviado", { caso: caso.id, ...(caso.respuestaAntesDe ? { antes: caso.respuestaAntesDe } : {}) });
    } catch (e) {
      setError(mensajeServidor(e) ?? "No pudimos enviarlo. Lo que escribiste sigue aquí.");
      setEnviando(false);
    }
  };
  return (
    <Pantalla cabecera={{ atras: () => volverA("soporte") }} accion={<Boton texto="Enviar" onPress={() => void enviar()} cargando={enviando} deshabilitado={!largo || sobra > 0} bloque />}>
      <TituloGrande>Escríbele a Soporte</TituloGrande>
      <View style={{ gap: espacio[2] }}>
        <Texto nivel="pieFuerte">Sobre qué</Texto>
        <FilaChips>
          {TEMAS.map((t) => (
            <Chip key={t} texto={t} activo={tema === t} onPress={() => setTema(t)} />
          ))}
        </FilaChips>
      </View>
      <Campo etiqueta="Rifa">
        <Selector etiqueta="Rifa" opciones={[...unicas.map(([valor, etiqueta]) => ({ valor, etiqueta })), { valor: NINGUNA, etiqueta: NINGUNA }]} valor={elegida} marcador="Elige una rifa" alCambiar={setRifa} />
      </Campo>
      <CampoTexto
        etiqueta="Cuéntanos qué pasó"
        valor={texto}
        onCambiar={setTexto}
        max={MAX_MENSAJE}
        lineas={4}
        error={sobra > 0 ? `Te pasaste por ${sobra} letras.` : corto && largo < MIN_DESCRIPCION_CASO ? `Cuéntanos un poco más: mínimo ${MIN_DESCRIPCION_CASO} letras.` : null}
      />
      <ListaAdjuntos de={capturas} />
      {capturas.quedan > 0 ? (
        <Boton texto={capturas.archivos.length ? "Agregar otra captura" : "Agregar una captura"} icono="imagen" variante="secundario" compacto onPress={() => void capturas.elegir()} style={{ alignSelf: "flex-start" }} />
      ) : (
        <Texto nivel="pie" tono="secundario">
          Puedes enviar hasta {MAX_ADJUNTOS_CASO} capturas.
        </Texto>
      )}
      {error ? (
        <Texto nivel="pie" tono="error" accessibilityLiveRegion="polite">
          {error}
        </Texto>
      ) : null}
    </Pantalla>
  );
}

export function MensajeEnviado() {
  const { caso = "", antes } = useLocalSearchParams<{ caso?: string; antes?: string }>();
  const volver = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/cuenta/historial", params: { segmento: "soporte" } }));
  return (
    <Pantalla cabecera={{ atras: volver }}>
      <Vacio
        icono="check"
        titulo="Recibimos tu mensaje"
        texto={`Caso ${caso}. Te respondemos aquí y por correo, ${antes ? `máximo el ${formatearFecha(antes)} a las ${formatearHora(antes)}` : HORARIO}.`}
        accion={
          <View style={{ gap: 10 }}>
            <Boton texto="Ver el caso" onPress={() => cambiar("caso", { caso })} bloque />
            <Boton texto="Volver" variante="secundario" onPress={volver} bloque />
          </View>
        }
      />
    </Pantalla>
  );
}

// ---------------------------------------------------------------- Un caso

const CADA_MS = 20_000;

export function CasoDeSoporte() {
  const { caso: id = "" } = useLocalSearchParams<{ caso?: string }>();
  const carga = useCarga((r): Promise<DetalleCaso | null> => r.obtenerCaso(id).catch((e: unknown) => (e instanceof ErrorRepositorio && e.codigo === "no-encontrado" ? null : Promise.reject(e))), [id]);
  if (carga.estado === "listo" && carga.datos) return <Conversacion inicial={carga.datos} />;
  return (
    <Pantalla cabecera={{ atras: () => volverA("soporte") }}>
      {carga.estado === "cargando" ? (
        <FilasEsqueleto filas={2} etiqueta="Cargando el caso" />
      ) : carga.estado === "error" ? (
        <ErrorCarga titulo="No pudimos cargar el caso" mensaje="Revisa tu conexión y vuelve a intentar." onReintentar={carga.reintentar} />
      ) : (
        <Vacio icono="mensajes" titulo="No encontramos ese caso" texto="Tus casos están en Soporte." accion={<Boton texto="Ver mis casos" onPress={() => volverA("soporte")} bloque />} />
      )}
    </Pantalla>
  );
}

const cualDia = (dia: string, ahora: number) => (dia === diaBogota(ahora) ? "Hoy" : dia === diaBogota(ahora - 86_400_000) ? "Ayer" : formatearFecha(dia));

function Conversacion({ inicial }: { inicial: DetalleCaso }) {
  const repo = useRepositorio();
  const [caso, setCaso] = useState(inicial);
  const [borrador, setBorrador] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [capa, setCapa] = useState<"menu" | "cerrar" | null>(null);
  const [ahora] = useState(() => Date.now());
  const capturas = useAdjuntos("adjunto_reclamo", MAX_ADJUNTOS_CASO);
  const { bajar } = useBajar();
  const toast = useAvisoBreve();
  const lista = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const tema = useTema();

  // Los casos no llegan con los mensajes al instante: abierto, se vuelve a leer cada tanto y al volver a la app.
  useEffect(() => {
    if (repo.origen !== "api" || !caso.abierto) return;
    let vivo = true;
    const mirar = () => void repo.obtenerCaso(caso.id).then((c) => vivo && setCaso((x) => (c.mensajes.length < x.mensajes.length ? x : c)), () => undefined);
    const reloj = setInterval(() => AppState.currentState !== "background" && mirar(), CADA_MS);
    const vuelta = AppState.addEventListener("change", (e) => e === "active" && mirar());
    return () => {
      vivo = false;
      clearInterval(reloj);
      vuelta.remove();
    };
  }, [repo, caso.id, caso.abierto]);

  const enviar = async () => {
    if (!borrador.trim() || ocupado) return;
    setOcupado(true);
    try {
      setCaso(await repo.responderCaso(caso.id, borrador.trim(), await Promise.all(capturas.archivos.map(contenidoParaSubir))));
      setBorrador("");
      capturas.vaciar();
    } catch (e) {
      toast.mostrar(mensajeServidor(e) ?? "No pudimos enviarlo. Lo que escribiste sigue aquí.");
      // Mientras escribía, alguien lo cerró: se vuelve a leer para mostrarlo cerrado.
      if (codigoServidor(e) === "CASO_CERRADO") await repo.obtenerCaso(caso.id).then(setCaso, () => undefined);
    }
    setOcupado(false);
  };
  const cerrarlo = async () => {
    setCapa(null);
    try {
      setCaso(await repo.cerrarCaso(caso.id));
      toast.mostrar("Cerraste el caso.");
    } catch (e) {
      toast.mostrar(mensajeServidor(e) ?? "No pudimos cerrar el caso. Inténtalo de nuevo.");
    }
  };
  const descargar = async () => {
    setCapa(null);
    const mal = await bajar("respuesta", () => repo.descargarDocumento({ clave: "respuesta_soporte", caso: caso.id }));
    if (mal) toast.mostrar(mal);
  };

  const ultimo = caso.mensajes.at(-1);
  const nota = !caso.abierto
    ? `Este caso está cerrado${caso.cerradoEn ? ` desde el ${formatearFecha(caso.cerradoEn)}` : ""}. Si necesitas algo más, escríbenos.`
    : caso.respuestaAntesDe && ultimo?.autor === "yo"
      ? `Te respondemos aquí y por correo, máximo el ${formatearFecha(caso.respuestaAntesDe)} a las ${formatearHora(caso.respuestaAntesDe)}.`
      : `Te respondemos aquí, ${HORARIO}.`;
  const hilo = (hueco: number) => (
    <ScrollView
      ref={lista}
      onContentSizeChange={() => lista.current?.scrollToEnd({ animated: false })}
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: tema.pagina }}
      contentContainerStyle={{ paddingHorizontal: margen, paddingBottom: hueco, gap: 10 }}
    >
      {caso.mensajes.map((m, i) => {
        const dia = m.instante.slice(0, 10);
        return (
          <Fragment key={m.id}>
            {i === 0 || caso.mensajes[i - 1]?.instante.slice(0, 10) !== dia ? <SeparadorFecha texto={cualDia(dia, ahora)} /> : null}
            {m.autor === "sistema" ? (
              <Texto nivel="pie" tono="secundario" centrado>
                {m.texto}
              </Texto>
            ) : (
              <View style={{ gap: 4 }}>
                <Burbuja tipo={m.autor === "yo" ? "propia" : "ajena"} hora={formatearHora(m.instante)} partes={[{ tipo: "texto", texto: m.texto }]} pie={m.adjuntos ? conCapturas(m.adjuntos) : undefined} />
              </View>
            )}
          </Fragment>
        );
      })}
      <Texto nivel="pie" tono="secundario" centrado style={{ marginTop: espacio[2] }}>
        {nota}
      </Texto>
    </ScrollView>
  );
  return (
    <Pantalla
      fija
      cabecera={{
        titulo: "Soporte de Clover",
        subtitulo: `Caso ${caso.id} · ${caso.estadoTexto.replace(" por ti", "")}`,
        atras: () => volverA("soporte"),
        inicio: (
          <View style={{ width: 44, height: 44, borderRadius: 14, borderTopRightRadius: 0, backgroundColor: color.autoridad, alignItems: "center", justifyContent: "center" }}>
            <Icono nombre="info" tamano={24} color={color.energia} />
          </View>
        ),
        acciones: <BotonIcono icono="mas-opciones" etiqueta="Opciones del caso" onPress={() => setCapa("menu")} />,
      }}
      accion={caso.abierto ? undefined : <Boton texto="Escribir a Soporte" onPress={() => cambiar("escribir")} bloque />}
      encima={<AvisoBreve texto={toast.aviso?.texto ?? ""} icono="info" visible={Boolean(toast.aviso)} onCerrar={toast.cerrar} abajo={caso.abierto ? 96 : undefined} />}
    >
      {caso.abierto ? (
        <MarcoHilo
          pie={
            <BarraEscritura
              valor={borrador}
              onCambio={setBorrador}
              onEnviar={() => void enviar()}
              deshabilitado={ocupado}
              {...(capturas.quedan > 0 ? { onAdjuntar: () => void capturas.elegir() } : {})}
              arriba={
                capturas.archivos.length || capturas.error ? (
                  <View style={{ paddingHorizontal: margen, paddingBottom: espacio[2], gap: espacio[2] }}>
                    <ListaAdjuntos de={capturas} />
                  </View>
                ) : null
              }
            />
          }
        >
          {hilo}
        </MarcoHilo>
      ) : (
        hilo(espacio[4])
      )}
      <Hoja visible={capa === "menu"} onCerrar={() => setCapa(null)} titulo={`Caso ${caso.id}`}>
        <Lista>
          {caso.respuesta && caso.cerradoEn ? <FilaAccion icono="descargar" texto="Descargar la respuesta" detalle="En PDF" onPress={() => void descargar()} /> : null}
          {caso.abierto ? <FilaAccion icono="check" texto="Cerrar el caso" detalle="Si ya lo resolviste" onPress={() => setCapa("cerrar")} /> : null}
          <FilaAccion icono="editar" texto="Escribir otro caso" onPress={() => (setCapa(null), cambiar("escribir"))} />
        </Lista>
      </Hoja>
      <Dialogo
        visible={capa === "cerrar"}
        titulo="¿Cerrar este caso?"
        texto="Ya no se puede escribir en él. Si vuelve a pasar, abres uno nuevo."
        onCerrar={() => setCapa(null)}
        botones={[
          { texto: "Cerrar el caso", principal: true, onPress: () => void cerrarlo() },
          { texto: "Cancelar", onPress: () => setCapa(null) },
        ]}
      />
    </Pantalla>
  );
}
