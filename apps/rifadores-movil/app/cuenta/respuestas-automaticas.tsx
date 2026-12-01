/**
 * R28 · Respuestas automáticas. Interruptor por rifa, cuándo contesta, temas con ejemplo, lo que
 * nunca contesta y el registro (cada respuesta marcada «Respuesta automática · Inteligencia
 * artificial»). `obtenerAutomaticas` / `guardarAutomaticas`. `?variante=` cambios · primera-vez ·
 * desactivado · sin-temas · sin-rifas · registro-vacio · guardado · salir · reportar · cargando · error.
 */
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { formatearCantidad, formatearFecha, formatearHora, type ConfiguracionAutomatica, type RegistroAutomatico, type Rifa, type TemaAutomatico } from "@clover/datos-rifadores";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { Boton, ErrorCarga, Etiqueta, Hoja, Icono, Interruptor, Pantalla, Separador, Seccion, Tarjeta, Texto, Vacio } from "@/locales";
import { claro, color, esquina, espacio } from "@/tema";
import { AvisoBreve, CampoTexto, Dialogo, ETIQUETA_AUTOMATICA, Enlace, Esqueleto, EtiquetaIA, FilaAccion, Radio, useAvisoBreve } from "@/flujos/f7/comun";
import { NUNCA_CONTESTA, REGISTRO_F7, RESUMEN_REGISTRO, TEMAS_F7, type FilaRegistro, type TemaF7 } from "@/flujos/f7/guion";

/** Temas del diseño ↔ temas del paquete («ganador» se guarda como `premio`). */
const A_REPO: Record<TemaF7, TemaAutomatico> = { fecha: "fecha", precio: "precio", ganador: "premio", autorizacion: "autorizacion", entrega: "entrega" };
type Cuando = "10" | "instante";

export default function RespuestasAutomaticas() {
  const { variante = "" } = useLocalSearchParams<{ variante?: string }>();
  const carga = useCarga(async (r) => {
    const rifas = await r.listarRifas();
    const rifa = rifas.find((x) => x.estado === "En venta");
    return { rifa, config: rifa ? await r.obtenerAutomaticas(rifa.id) : null };
  });
  const cabecera = { titulo: "Respuestas automáticas" };
  if (variante === "error" || carga.estado === "error") {
    return (
      <Pantalla cabecera={cabecera}>
        <ErrorCarga mensaje="No pudimos cargar tus respuestas automáticas." onReintentar={carga.reintentar} />
      </Pantalla>
    );
  }
  if (variante === "cargando" || carga.estado === "cargando") {
    return (
      <Pantalla cabecera={cabecera}>
        {[72, 120, 240, 160].map((a, i) => (
          <Esqueleto key={i} alto={a} />
        ))}
      </Pantalla>
    );
  }
  const { rifa, config } = carga.datos;
  if (variante === "sin-rifas" || !rifa || !config) {
    return (
      <Pantalla cabecera={cabecera}>
        <Vacio
          icono="automatica"
          titulo="Las respuestas automáticas funcionan con rifas en venta"
          texto="Ahora no tienes ninguna. Cuando una rifa esté en venta, podrás activarlas aquí."
          accion={<Boton texto="Ir a Mis rifas" variante="secundario" onPress={() => router.push("/mis-rifas")} />}
        />
      </Pantalla>
    );
  }
  return <Formulario rifa={rifa} config={config} variante={variante} />;
}

function Formulario({ rifa, config, variante }: { rifa: Rifa; config: ConfiguracionAutomatica; variante: string }) {
  const repo = useRepositorio();
  const deRepo = (c: ConfiguracionAutomatica) => Object.fromEntries(TEMAS_F7.map((t) => [t.id, Boolean(c.temas[A_REPO[t.id]])])) as Record<TemaF7, boolean>;
  const baseActiva = variante === "primera-vez" || variante === "desactivado" ? false : config.activa;
  const [base, setBase] = useState(() => ({ activa: baseActiva, cuando: "10" as Cuando, temas: deRepo(config) }));
  const [activa, setActiva] = useState(variante === "primera-vez" ? true : baseActiva);
  const [cuando, setCuando] = useState<Cuando>("10");
  const [temas, setTemas] = useState<Record<TemaF7, boolean>>(() => {
    const t = deRepo(config);
    if (variante === "sin-temas") return Object.fromEntries(TEMAS_F7.map((x) => [x.id, false])) as Record<TemaF7, boolean>;
    if (variante === "cambios") return { ...t, entrega: true };
    return t;
  });
  const [registro, setRegistro] = useState<FilaRegistro[]>(variante === "registro-vacio" ? [] : REGISTRO_F7);
  const [verMas, setVerMas] = useState(false);
  const [activar, setActivar] = useState(variante === "primera-vez");
  const [salir, setSalir] = useState(variante === "salir");
  const [reportar, setReportar] = useState<FilaRegistro | null>(null);
  const [motivo, setMotivo] = useState<null | "reportar" | string>(variante === "reportar" ? "reportar" : null);
  const [detalles, setDetalles] = useState("");
  const [guardando, setGuardando] = useState(false);
  const toast = useAvisoBreve();

  useEffect(() => {
    if (variante === "guardado") toast.mostrar("Guardamos tus respuestas automáticas.");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variante]);

  const quedan = rifa.boletos - rifa.vendidos;
  const ejemplo = (t: (typeof TEMAS_F7)[number]) =>
    t.id === "precio" ? `Cada boleto cuesta $ ${formatearCantidad(rifa.precio)}. Quedan ${formatearCantidad(quedan)} de ${formatearCantidad(rifa.boletos)}.` : t.ejemplo;
  const ninguno = activa && !Object.values(temas).some(Boolean);
  const cambios =
    activa !== base.activa || cuando !== base.cuando || TEMAS_F7.some((t) => temas[t.id] !== base.temas[t.id]);
  const puedeGuardar = cambios && !ninguno;

  const guardar = async () => {
    setActivar(false);
    setGuardando(true);
    try {
      const temasRepo = { ...config.temas };
      for (const t of TEMAS_F7) temasRepo[A_REPO[t.id]] = temas[t.id];
      await repo.guardarAutomaticas({ rifaId: rifa.id, activa, temas: temasRepo });
      setBase({ activa, cuando, temas });
      toast.mostrar("Guardamos tus respuestas automáticas.");
    } finally {
      setGuardando(false);
    }
  };
  const alGuardar = () => (activa && !base.activa ? setActivar(true) : void guardar());
  const volver = () => (cambios ? setSalir(true) : router.canGoBack() ? router.back() : router.replace("/mensajes"));

  const masRegistro = async () => {
    setVerMas(true);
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

  const temasActivos = TEMAS_F7.filter((t) => temas[t.id]).map((t) => t.titulo.charAt(0).toLowerCase() + t.titulo.slice(1));

  return (
    <Pantalla
      cabecera={{ titulo: "Respuestas automáticas", atras: volver }}
      accion={
        <>
          {cambios ? (
            <Texto nivel="pie" tono="secundario" centrado accessibilityLiveRegion="polite">
              Tienes cambios sin guardar.
            </Texto>
          ) : null}
          <Boton texto="Guardar" onPress={alGuardar} deshabilitado={!puedeGuardar} cargando={guardando} bloque />
        </>
      }
    >
      <Texto tono="secundario">
        Cuando no alcanzas a responder, el Asistente de Clover contesta preguntas frecuentes con los datos de tu rifa. Cada respuesta llega marcada como “Respuesta automática” y como inteligencia artificial.
      </Texto>

      <Seccion titulo="Por rifa">
        <Interruptor activo={activa} onCambiar={setActiva} etiqueta={rifa.titulo} detalle={`En venta · Sorteo ${formatearFecha(rifa.fechaSorteo)}`} />
        <Texto nivel="pie" tono="secundario">
          Solo funciona en rifas en venta.
        </Texto>
      </Seccion>

      <Seccion titulo="Cuándo contesta">
        <View accessibilityRole="radiogroup" style={!activa && { opacity: 0.5 }} pointerEvents={activa ? "auto" : "none"}>
          <Radio marcado={cuando === "10"} texto="Si no respondo en 10 minutos" onPress={() => setCuando("10")} />
          <Radio marcado={cuando === "instante"} texto="Al instante" onPress={() => setCuando("instante")} />
        </View>
        <Texto nivel="pie" tono={activa ? "secundario" : "deshabilitado"}>
          Si contestas tú antes, el asistente no responde.
        </Texto>
      </Seccion>

      <Seccion titulo="Temas que puede contestar">
        <View>
          {TEMAS_F7.map((t) => (
            <Pressable
              key={t.id}
              onPress={activa ? () => setTemas((x) => ({ ...x, [t.id]: !x[t.id] })) : undefined}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: temas[t.id], disabled: !activa }}
              accessibilityLabel={`${t.titulo}. Ejemplo: ${ejemplo(t)}`}
              style={estilos.tema}
            >
              <View style={[estilos.casilla, temas[t.id] && activa && { backgroundColor: color.tinta, borderColor: color.tinta }, temas[t.id] && !activa && { backgroundColor: claro.texto3, borderColor: claro.texto3 }, !activa && { borderColor: claro.texto3 }]}>
                {temas[t.id] ? <Icono nombre="check" tamano={16} color={color.papel} /> : null}
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Texto tono={activa ? "primario" : "deshabilitado"}>{t.titulo}</Texto>
                <Texto nivel="pie" tono={activa ? "secundario" : "deshabilitado"}>
                  «{ejemplo(t)}»
                </Texto>
              </View>
            </Pressable>
          ))}
        </View>
        {ninguno ? (
          <View style={{ flexDirection: "row", gap: espacio[1] }} accessibilityLiveRegion="polite">
            <Icono nombre="error-circulo" tamano={16} color={claro.error} />
            <Texto nivel="pie" tono="error" style={{ flex: 1 }}>
              Elige al menos un tema o apaga las respuestas automáticas.
            </Texto>
          </View>
        ) : null}
        <Texto nivel="pie" tono="secundario">
          {activa ? "Usa solo los datos de la rifa y de tu descripción. Si algo no está ahí, no lo inventa." : "Activa el interruptor para elegir temas."}
        </Texto>
      </Seccion>

      <Tarjeta variante="gris">
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <Texto nivel="h3" style={{ flex: 1 }}>
            Nunca contesta
          </Texto>
          <Icono nombre="candado" tamano={20} etiqueta="No editable" />
        </View>
        {NUNCA_CONTESTA.map((n) => (
          <View key={n} style={{ flexDirection: "row", gap: espacio[2] }}>
            <Icono nombre="cerrar" tamano={16} />
            <Texto style={{ flex: 1 }}>{n}</Texto>
          </View>
        ))}
        <Texto nivel="pie" tono="secundario">
          Si le preguntan algo de esto o algo que no sabe, no contesta: le dice al comprador “Le pasé tu pregunta a Motos del Valle S.A.S. Te responderá por este chat.” y te avisa.
        </Texto>
      </Tarjeta>

      <Seccion titulo="Registro de lo respondido">
        <Texto nivel="pie" mono tono="secundario">
          {RESUMEN_REGISTRO}
        </Texto>
        {registro.length === 0 ? (
          <Texto tono="secundario">Aún no hay respuestas automáticas. Cuando el asistente conteste algo, lo verás aquí con la hora.</Texto>
        ) : (
          registro.map((r, i) => (
            <View key={r.id}>
              {i > 0 ? <Separador /> : null}
              <Pressable onLongPress={r.respuesta ? () => setReportar(r) : undefined} accessibilityHint={r.respuesta ? "Mantén presionado para reportar esta respuesta" : undefined} style={{ gap: espacio[2], paddingVertical: espacio[3] }}>
                <View style={{ flexDirection: "row", gap: espacio[2] }}>
                  <Texto nivel="pie" mono tono="secundario">
                    {r.cuando}
                  </Texto>
                  <Texto nivel="pie" style={{ fontWeight: "600" }}>
                    {r.alias}
                  </Texto>
                </View>
                <Texto>«{r.pregunta}»</Texto>
                {r.respuesta ? (
                  <View style={estilos.automatica}>
                    <EtiquetaIA texto={ETIQUETA_AUTOMATICA} icono="automatica" />
                    <Texto>{r.respuesta}</Texto>
                  </View>
                ) : (
                  <View style={{ flexDirection: "row", gap: espacio[2] }}>
                    <Icono nombre="alerta" tamano={20} />
                    <Texto style={{ flex: 1 }}>{r.pasada}</Texto>
                  </View>
                )}
                <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3], flexWrap: "wrap" }}>
                  {r.tema ? <Etiqueta texto={r.tema} /> : <Etiqueta texto="Pasada a ti" tipo="alerta" />}
                  <Enlace
                    texto={r.respuesta ? "Ver conversación" : "Responder"}
                    onPress={() => router.push({ pathname: "/mensajes/[conversacion]", params: { conversacion: r.conversacion } })}
                    pequeno
                  />
                </View>
              </Pressable>
            </View>
          ))
        )}
        {registro.length > 0 && !verMas ? <Boton texto="Ver más" variante="texto" onPress={() => void masRegistro()} /> : null}
        <Texto nivel="pie" tono="secundario">
          Si una respuesta automática está mal, escríbele al comprador desde la conversación. Puedes reportarla al equipo de Clover desde el menú de la respuesta.
        </Texto>
      </Seccion>

      <AvisoBreve texto={toast.aviso?.texto ?? ""} visible={Boolean(toast.aviso)} onCerrar={toast.cerrar} abajo={96} />

      <Hoja
        visible={activar}
        onCerrar={() => setActivar(false)}
        titulo="¿Activar respuestas automáticas?"
        accion={
          <>
            <Boton texto="Activar" onPress={() => void guardar()} bloque />
            <Boton texto="Cancelar" variante="secundario" onPress={() => setActivar(false)} bloque />
          </>
        }
      >
        <Texto>
          El asistente contestará por ti, en {rifa.titulo}, estos temas: {temasActivos.join(", ")}. Cada respuesta llevará la etiqueta “Respuesta automática”.
        </Texto>
      </Hoja>

      <Hoja visible={Boolean(reportar) && motivo === null} onCerrar={() => setReportar(null)} accion={<Boton texto="Cancelar" variante="secundario" onPress={() => setReportar(null)} bloque />}>
        <FilaAccion icono="reportar" texto="Reportar esta respuesta" onPress={() => setMotivo("reportar")} />
      </Hoja>
      <Hoja
        visible={motivo !== null}
        onCerrar={() => (setMotivo(null), setReportar(null))}
        titulo="¿Qué tiene de malo?"
        accion={
          <Boton
            texto="Enviar"
            deshabilitado={motivo === "reportar"}
            onPress={() => {
              setMotivo(null);
              setReportar(null);
              setDetalles("");
              toast.mostrar("Gracias. El equipo de Clover la revisa.");
            }}
            bloque
          />
        }
      >
        {["Dato equivocado", "No debía contestar esto", "Otro motivo"].map((m) => (
          <Radio key={m} marcado={motivo === m} texto={m} onPress={() => setMotivo(m)} />
        ))}
        <CampoTexto etiqueta="Detalles (opcional)" valor={detalles} onCambiar={setDetalles} lineas={3} />
      </Hoja>

      <Dialogo
        visible={salir}
        titulo="¿Salir sin guardar?"
        texto="Tus respuestas automáticas siguen como estaban."
        onCerrar={() => setSalir(false)}
        botones={[
          { texto: "Seguir editando", onPress: () => setSalir(false), principal: true },
          { texto: "Salir sin guardar", onPress: () => (setSalir(false), router.canGoBack() ? router.back() : router.replace("/mensajes")) },
        ]}
      />
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  tema: { flexDirection: "row", gap: espacio[3], alignItems: "flex-start", paddingVertical: espacio[3], minHeight: 48 },
  casilla: { width: 24, height: 24, borderRadius: 4, borderWidth: 1, borderColor: claro.lineaControl, alignItems: "center", justifyContent: "center" },
  automatica: { ...esquina.m, borderWidth: 1, borderColor: color.neutro[400], padding: espacio[3], gap: espacio[1] },
});
