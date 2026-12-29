/**
 * Un regalo, en el paso en que va (tableros Regalo*). El paso sale de `etapaRegalo`: lo decide el servidor con sus
 * plazos y aquí solo se pinta. Hojas: cómo se elige, reglas, la prueba del envío, confirmar y «No me ha llegado».
 */
import { PLAZOS_REGALO, arreglarHasta, confirmarHasta, etapaRegalo, fecha, fechaHora, hora, miles, pasaAPersonaEn, pesos, sumarDias, type Regalo as TipoRegalo } from "@clover/datos-compradores";
import { Bloque, Icono as IconoBase, ProveedorTema, useReducirMovimiento } from "@clover/ui-movil";
import { StatusBar } from "expo-status-bar";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Pressable, Share, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRepositorio } from "@/datos/repositorio";
import { Boton, BotonIcono, Desplazable, Enlace, Fila, Grupo, LineaResponsable, Pantalla, Pasos, PieFijo, Tarjeta, Texto, type PasoVisual } from "@/locales";
import { volverAtras } from "@/navegacion/volver";
import { color, espacio, esquina, margen } from "@/tema";
import { Aparte, BloqueRegalo, Centrado, ConSesion, MarcoCuenta, NotaIcono, useAvisoPropio, type AccionCentrado } from "./piezas";
import { useAlVolver } from "./gustos-comun";
import { EsperaRegalo, HojaAzar, HojaReglas, TarjetaRifaRegalo, abrirBoleto, useEscribirA, useRegalo, useRifaDelRegalo, useSondeo } from "./regalo-comun";
import { FotoPrivada, HojaConfirmar, HojaInformacion, HojaNoLlego, HojaPrueba, PapelPrueba } from "./regalo-hojas";
import { cuando, diaHora, diaSemana, dondeMirar, enFrase, mensajeError, nombreCorto, pegarPesos, tituloMio } from "./textos";

type Capa = "azar" | "reglas" | "prueba" | "confirmar" | "no-llego" | "informacion" | null;
const CELDAS = 56;

/** Mientras se elige: una luz distinta cada segundo, sin decir nada de quién va ganando. */
function Rejilla() {
  const quieto = useReducirMovimiento();
  const [luz, setLuz] = useState<[number, number]>([17, 38]);
  useEffect(() => {
    if (quieto) return;
    const i = setInterval(() => setLuz(([a, b]) => [(a * 5 + 17) % CELDAS, (b * 3 + 41) % CELDAS]), 900);
    return () => clearInterval(i);
  }, [quieto]);
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ gap: 5, marginTop: espacio[3] }}>
      {[0, 1, 2, 3].map((f) => (
        <View key={f} style={{ flexDirection: "row", gap: 5 }}>
          {Array.from({ length: 14 }, (_, c) => (
            <View key={c} style={{ flex: 1, height: 14, borderTopLeftRadius: 4, borderBottomLeftRadius: 4, borderBottomRightRadius: 4, backgroundColor: luz.includes(f * 14 + c) ? color.protagonista : "rgba(255,255,255,.18)" }} />
          ))}
        </View>
      ))}
    </View>
  );
}

/** RegaloGanaste: el encabezado va a sangre, con cerrar y compartir. */
function Ganaste({ regalo, de, pie, capas }: { regalo: TipoRegalo; de: ReturnType<typeof useRifaDelRegalo>; pie: ReactNode; capas: ReactNode }) {
  const { top } = useSafeAreaInsets();
  const m = regalo.mio;
  const quien = nombreCorto(regalo.rifador);
  const que = regalo.tipo === "producto" ? tituloMio(m?.que ?? regalo.que) : pesos(regalo.valor);
  const compartir = () => void Share.share({ message: `Me salió un regalo en Clover: ${tituloMio(m?.que ?? regalo.que)}, de ${quien}.` }).catch(() => undefined);
  return (
    <Pantalla sinZonaInferior testID="regalo-ganaste" style={{ paddingTop: 0 }}>
      <Desplazable contentContainerStyle={{ paddingTop: 0, gap: espacio[4] }}>
        <Bloque tono="trebol" aSangre style={{ marginHorizontal: -margen, paddingHorizontal: margen, paddingTop: top + espacio[2], paddingBottom: 28, alignItems: "center", gap: espacio[1] }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignSelf: "stretch" }}>
            <ProveedorTema nombre="claro">
              <BotonIcono variante="relleno" icono="cerrar" etiqueta="Cerrar" onPress={() => volverAtras("/regalos")} />
              <BotonIcono variante="relleno" icono="compartir" etiqueta="Compartir" onPress={compartir} />
            </ProveedorTema>
          </View>
          <View style={[{ width: 76, height: 76, marginTop: espacio[3], marginBottom: espacio[4], alignItems: "center", justifyContent: "center", backgroundColor: color.estructura, transform: [{ rotate: "-6deg" }] }, esquina.tarjeta]}>
            <IconoBase nombre="regalo" tamano={32} color={color.protagonista} />
          </View>
          <Texto nivel="h1" alineacion="center">
            Te salió un regalo
          </Texto>
          <Texto nivel={regalo.tipo === "producto" ? "h1" : "display"} alineacion="center" adjustsFontSizeToFit numberOfLines={regalo.tipo === "producto" ? 3 : 1}>
            {pegarPesos(que)}
          </Texto>
          <Texto nivel="pieFuerte" alineacion="center">{`${regalo.nombre} de ${quien}`}</Texto>
        </Bloque>
        <Grupo>
          <Fila icono="boleto" titulo="Tu boleto sigue jugando" detalle={de.rifa ? `${regalo.rifa.nombre} se sortea el ${fecha(de.rifa.fechaSorteo)}` : undefined} linea={false} onPress={() => abrirBoleto(de)} />
        </Grupo>
        <Grupo>
          <Fila icono="perfil" titulo={regalo.tipo === "producto" ? "Dinos a dónde te lo llevan" : "Dinos a dónde te lo envían"} detalle={`Tienes hasta el ${fecha(m?.datosHasta ?? regalo.eligeEn)}`} />
          <Fila icono="banco" titulo={`${quien} te lo envía`} detalle={`Tiene ${PLAZOS_REGALO.entrega} días`} />
          <Fila icono="check" titulo="Confirmas que te llegó" linea={false} />
        </Grupo>
        <Aparte>Recibirlo no cuesta nada. Nadie de Clover te pide claves ni códigos.</Aparte>
      </Desplazable>
      <PieFijo>{pie}</PieFijo>
      {capas}
      <StatusBar style="dark" />
    </Pantalla>
  );
}

/** RegaloRecibido: toda la pantalla en Trébol. */
function Recibido({ regalo, de }: { regalo: TipoRegalo; de: ReturnType<typeof useRifaDelRegalo> }) {
  const zonas = useSafeAreaInsets();
  const m = regalo.mio;
  const que = enFrase(m?.que ?? regalo.que);
  const texto = `${m?.cerradoEn ? `Confirmaste tu ${que} el ${fecha(m.cerradoEn)}.` : `Ya recibiste tu ${que}.`}${m?.datosSeBorranEn ? ` Tus datos se borran el ${fecha(m.datosSeBorranEn)}.` : ""}`;
  return (
    <View testID="regalo-recibido" style={{ flex: 1, backgroundColor: color.protagonista, paddingTop: zonas.top, paddingBottom: zonas.bottom }}>
      <StatusBar style="dark" />
      <View style={{ paddingHorizontal: margen, paddingVertical: espacio[1] }}>
        <ProveedorTema nombre="claro">
          <BotonIcono variante="relleno" icono="atras" etiqueta="Volver" onPress={() => volverAtras("/regalos")} />
        </ProveedorTema>
      </View>
      <ProveedorTema nombre="trebol">
        <Desplazable contentContainerStyle={{ flexGrow: 1, justifyContent: "center" }}>
          <Centrado icono="regalo" tono="negro" titulo="Que lo disfrutes" texto={texto}>
            <ProveedorTema nombre="claro">
              <View style={{ gap: 10 }}>
                <Boton bloque onPress={() => router.replace("/regalos")}>
                  Ver mis regalos
                </Boton>
                <Boton bloque variante="secundario" onPress={() => abrirBoleto(de)}>
                  Ver mi boleto
                </Boton>
              </View>
            </ProveedorTema>
          </Centrado>
        </Desplazable>
      </ProveedorTema>
    </View>
  );
}

function Contenido({ regalo, poner }: { regalo: TipoRegalo; poner: (r: TipoRegalo) => void }) {
  const repo = useRepositorio();
  const ahora = new Date();
  const etapa = etapaRegalo(regalo, ahora);
  const de = useRifaDelRegalo(regalo);
  const escribirA = useEscribirA();
  const { mostrar, nodo } = useAvisoPropio();
  const [capa, setCapa] = useState<Capa>(null);
  const [avisando, setAvisando] = useState(false);
  const cerrar = () => setCapa(null);
  const m = regalo.mio;
  const quien = nombreCorto(regalo.rifador);
  const base = `/regalos/${encodeURIComponent(regalo.id)}` as const;
  const dejarDatos = () => router.push(`${base}/datos`);
  const verPrueba = () => router.push(`${base}/prueba`);
  const escribir = () => void escribirA(de.rifadorId);

  // Mientras se elige, se vuelve a preguntar cada 5 segundos.
  useSondeo(etapa === "eligiendo", 5000, () => void repo.regalo(regalo.id).then(poner, () => undefined));

  /** «Avísame cuando elijan»: solo se dice cuando el servidor ya lo guardó. */
  const pedirAviso = async (si: boolean) => {
    setAvisando(true);
    try {
      poner(await repo.avisarmeRegalo(regalo.id, si));
      mostrar(si ? `Te avisamos el ${diaSemana(regalo.eligeEn)}, cuando elijan.` : "Listo. Ya no te avisamos de este regalo.");
    } catch (e) {
      mostrar(mensajeError(e, "No pudimos guardar el aviso. Intenta otra vez."), "falla");
    } finally {
      setAvisando(false);
    }
  };

  const listo = (r: TipoRegalo) => {
    cerrar();
    poner(r);
  };
  const capas = (
    <>
      <HojaAzar visible={capa === "azar"} onCerrar={cerrar} />
      <HojaReglas visible={capa === "reglas"} onCerrar={cerrar} />
      {m ? (
        <>
          <HojaPrueba regalo={regalo} visible={capa === "prueba"} onCerrar={cerrar} />
          <HojaConfirmar regalo={regalo} visible={capa === "confirmar"} onCerrar={cerrar} onListo={listo} />
          <HojaNoLlego regalo={regalo} visible={capa === "no-llego"} onCerrar={cerrar} onListo={listo} />
          <HojaInformacion
            regalo={regalo}
            visible={capa === "informacion"}
            onCerrar={cerrar}
            onListo={(r) => {
              listo(r);
              mostrar("Listo. Ya lo pueden ver.");
            }}
          />
        </>
      ) : null}
      {nodo}
    </>
  );

  /* Los que son una sola cosa, en el centro. */
  const verBoleto: AccionCentrado = { texto: "Ver mi boleto", onPress: () => abrirBoleto(de) };
  const juega = de.boleto && de.rifa ? `Tu boleto ${de.boleto.numero} sigue jugando por ${regalo.rifa.nombre} el ${fecha(de.rifa.fechaSorteo)}.` : "Tu boleto sigue jugando.";
  if (etapa === "recibido") return <Recibido regalo={regalo} de={de} />;
  if (etapa === "no_saliste" || etapa === "vencio" || etapa === "cancelado" || etapa === "sin_participar")
    return (
      <MarcoCuenta respaldo="/regalos" centrada capas={capas} testID={`regalo-${etapa}`}>
        {etapa === "no_saliste" ? (
          <Centrado
            icono="regalo"
            titulo="Esta vez no saliste"
            texto={`${regalo.cantidad === 1 ? "El regalo fue para otra persona." : `Los ${regalo.cantidad} ${regalo.tipo === "bono" ? "bonos" : "regalos"} fueron para otras personas.`} ${juega}`}
            acciones={[verBoleto, ...(regalo.conPrueba ? [{ texto: "Cómo se eligió", onPress: verPrueba }] : [])]}
          />
        ) : etapa === "vencio" ? (
          <Centrado
            icono="reloj"
            tono="blanca"
            titulo="Este regalo pasó a otra persona"
            texto={`Te avisamos 3 veces y no recibimos tus datos ${m?.datosHasta ? `antes del ${fecha(m.datosHasta)}` : "a tiempo"}. Tu boleto sigue jugando.`}
            acciones={[verBoleto, { texto: "Revisar mis avisos", onPress: () => router.push("/perfil/cuenta") }]}
          />
        ) : etapa === "cancelado" ? (
          <Centrado
            icono="regalo"
            tono="gris"
            titulo="Este regalo ya no se hace"
            texto={`${quien} lo canceló antes de elegir. Tu boleto y tus opciones de ganar ${regalo.rifa.nombre} no cambian.`}
            acciones={[verBoleto, { texto: "Escribirle al rifador", onPress: escribir }]}
          />
        ) : (
          <Centrado icono="regalo" titulo={regalo.que} texto={`Es para quienes ya compraron un boleto de ${regalo.rifa.nombre}.`} acciones={[{ texto: "Ver la rifa", onPress: () => router.push(`/rifa/${regalo.rifa.id}`) }]} />
        )}
      </MarcoCuenta>
    );

  const tarjetaRifa = <TarjetaRifaRegalo regalo={regalo} de={de} />;
  const enlaces = (conEscribir = true, primero: ReactNode = null) => (
    <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 20, rowGap: 28, paddingVertical: espacio[2] }}>
      {primero}
      {conEscribir ? (
        <Enlace enFila onPress={escribir}>
          Escribirle al rifador
        </Enlace>
      ) : null}
      {regalo.conPrueba ? (
        <Enlace enFila onPress={verPrueba}>
          Cómo se eligió
        </Enlace>
      ) : null}
    </View>
  );
  const historia: PasoVisual[] = m
    ? [
        { titulo: "Te salió el regalo", fecha: diaHora(m.elegidoEn), estado: "hecho" },
        { titulo: "Dejaste tus datos", estado: "hecho" },
      ]
    : [];

  let bloque: ReactNode = null;
  let resto: ReactNode = null;
  let pie: ReactNode = undefined;

  switch (etapa) {
    case "ganaste":
      return (
        <Ganaste
          regalo={regalo}
          de={de}
          capas={capas}
          pie={
            <Boton bloque iconoFinal="adelante" onPress={dejarDatos}>
              Dejar mis datos
            </Boton>
          }
        />
      );
    case "pronto": {
      bloque = (
        <BloqueRegalo
          tono="pino"
          etiqueta={{ texto: "Ya participas", icono: "check" }}
          sobre={regalo.nombre}
          titulo={regalo.que}
          texto={`${regalo.cantidad === 1 ? "Se elige" : "Se eligen"} el ${diaSemana(regalo.eligeEn)} ${fecha(regalo.eligeEn)} a las ${hora(regalo.eligeEn)} entre las ${miles(regalo.participan)} personas que ya compraron.`}
        />
      );
      resto = (
        <>
          <Tarjeta>
            <Texto nivel="h3">No tienes que hacer nada</Texto>
            <Texto nivel="pie" tono="2" style={{ marginTop: 4 }}>
              Participas por tener un boleto. Es una oportunidad por persona, compres uno o varios.
            </Texto>
          </Tarjeta>
          {tarjetaRifa}
          <Grupo>
            <Fila icono="azar" titulo="Cómo se elige" detalle="Al azar, con una lista que nadie puede cambiar" onPress={() => setCapa("azar")} />
            <Fila icono="perfil" titulo="Quién lo entrega" detalle={`${quien}, directo a ti`} onPress={de.rifadorId ? () => router.push(`/rifador/${de.rifadorId}`) : undefined} />
            <Fila icono="info" titulo="Reglas de los regalos" linea={false} onPress={() => setCapa("reglas")} />
          </Grupo>
          <Aparte>Es un regalo aparte. No es el premio de la rifa ni cambia tus opciones de ganarlo.</Aparte>
          <LineaResponsable />
        </>
      );
      if (regalo.avisame?.pedido)
        pie = (
          <>
            <Aparte centrado>Te avisamos cuando elijan.</Aparte>
            <Boton bloque variante="secundario" cargando={avisando} onPress={() => void pedirAviso(false)}>
              Ya no me avises
            </Boton>
          </>
        );
      else if (regalo.avisame?.disponible)
        pie = (
          <Boton bloque icono="notificaciones" cargando={avisando} onPress={() => void pedirAviso(true)}>
            Avísame cuando elijan
          </Boton>
        );
      break;
    }
    case "eligiendo":
      bloque = (
        <View accessibilityLiveRegion="polite">
          <BloqueRegalo
            tono="negro"
            etiqueta={{ texto: "Ahora", icono: "reloj" }}
            sobre={regalo.nombre}
            titulo={`Eligiendo entre ${miles(regalo.participan)} personas`}
            texto={`La lista quedó cerrada${regalo.listaCerradaEn ? ` a las ${hora(regalo.listaCerradaEn)}` : ""}. En unos segundos te decimos si saliste.`}
          >
            <Rejilla />
          </BloqueRegalo>
        </View>
      );
      resto = tarjetaRifa;
      break;
    case "falta":
      bloque = (
        <BloqueRegalo
          tono="ambar"
          etiqueta={{ texto: "Último aviso", icono: "notificaciones" }}
          sobre={regalo.nombre}
          titulo={`Tu ${regalo.tipo === "bono" ? "bono" : "regalo"} te está esperando`}
          texto={`Déjanos tus datos antes del ${fecha(m?.datosHasta ?? regalo.eligeEn)}. Después se elige a otra persona de la misma lista.`}
        />
      );
      resto = (
        <>
          {tarjetaRifa}
          {enlaces()}
          <Aparte>Recibirlo no cuesta nada. Nadie de Clover te pide claves ni códigos.</Aparte>
        </>
      );
      pie = (
        <Boton bloque onPress={dejarDatos}>
          Dejar mis datos
        </Boton>
      );
      break;
    case "espera":
    case "tarde": {
      const tarde = etapa === "tarde";
      const hasta = fecha(m?.entregarHasta ?? regalo.eligeEn);
      const pasa = tarde && m ? pasaAPersonaEn(m) : undefined;
      bloque = (
        <BloqueRegalo
          tono={tarde ? "ambar" : "menta"}
          etiqueta={{ texto: tarde ? "Atrasado" : "En camino", icono: "reloj" }}
          sobre={regalo.nombre}
          titulo={tarde ? "Se pasó del plazo" : tituloMio(m?.que ?? regalo.que)}
          texto={
            tarde
              ? `${quien} debía enviarte ${regalo.tipo === "bono" ? "el bono" : "el regalo"} antes del ${hasta}. Ya le avisamos y no puede crear regalos ni rifas nuevas hasta que cumpla.`
              : `${quien} ya tiene tus datos. Tiene hasta el ${hasta} para enviártelo.`
          }
        />
      );
      resto = (
        <>
          <Tarjeta>
            <Pasos
              pasos={[
                ...historia,
                { titulo: `${quien} te lo envía`, fecha: tarde ? `Venció el ${hasta}` : `Máximo el ${hasta}`, estado: "actual" },
                { titulo: "Confirmas que te llegó", fecha: "Te preguntamos aquí", estado: "pendiente" },
              ]}
            />
          </Tarjeta>
          {tarde ? <Aparte>{`Si no lo entrega, ${pasa ? `el ${fecha(pasa)} ` : ""}lo revisa una persona de Clover. No tienes que hacer nada.`}</Aparte> : null}
          {enlaces(!tarde)}
        </>
      );
      if (tarde)
        pie = (
          <Boton bloque icono="mensajes" onPress={escribir}>
            Escribirle al rifador
          </Boton>
        );
      else if (m?.puede.dejarDatos)
        pie = (
          <Boton bloque variante="secundario" onPress={dejarDatos}>
            Cambiar mis datos
          </Boton>
        );
      break;
    }
    case "llego": {
      const cierra = m && confirmarHasta(m);
      bloque = (
        <BloqueRegalo tono="trebol" etiqueta={{ texto: "Enviado", icono: "check" }} sobre={regalo.nombre} titulo="¿Ya te llegó?" texto={`${m?.enviadoEn ? `${quien} subió la prueba ${cuando(m.enviadoEn, ahora)}. ` : ""}${dondeMirar(regalo)}`} />
      );
      resto = (
        <>
          {m?.prueba ? (
            <Pressable onPress={() => setCapa("prueba")} accessibilityRole="button" accessibilityLabel="Ver la prueba del envío" style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
              <Tarjeta>
                <Texto nivel="h3" style={{ marginBottom: espacio[3] }}>
                  La prueba del envío
                </Texto>
                <PapelPrueba regalo={regalo} />
              </Tarjeta>
            </Pressable>
          ) : null}
          {cierra ? <NotaIcono icono="reloj">{`Responde antes del ${fecha(cierra)}. Si no lo haces y la prueba está bien, el regalo se cierra solo.`}</NotaIcono> : null}
          {enlaces()}
        </>
      );
      pie = (
        <>
          <Boton bloque onPress={() => setCapa("confirmar")}>
            Sí, lo recibí
          </Boton>
          {m?.puede.noLlego ? (
            <Boton bloque variante="secundario" onPress={() => setCapa("no-llego")}>
              No me ha llegado
            </Boton>
          ) : null}
        </>
      );
      break;
    }
    case "revision":
    case "persona": {
      const conClover = etapa === "persona";
      const reclamo = m?.reclamo;
      const hasta = m && arreglarHasta(m);
      const responde = m?.loVeClover?.respondeAntesDe ?? (hasta && sumarDias(hasta, PLAZOS_REGALO.persona));
      const puedeAgregar = m?.puede.agregarInformacion === true;
      bloque = conClover ? (
        <BloqueRegalo
          tono="negro"
          etiqueta={{ texto: "Con Clover", icono: "perfil" }}
          sobre={regalo.nombre}
          titulo="Lo tomamos nosotros"
          texto={`${reclamo ? `${quien} no lo resolvió a tiempo. ` : ""}Una persona de Clover revisa las pruebas y te responde${responde ? ` antes del ${fecha(responde)}` : ` en ${PLAZOS_REGALO.persona} días`}.`}
        />
      ) : (
        <BloqueRegalo
          tono="menta"
          etiqueta={{ texto: "En revisión", icono: "reloj" }}
          sobre={regalo.nombre}
          titulo="Ya le avisamos"
          texto={`${quien} tiene ${PLAZOS_REGALO.arreglo} días para arreglarlo contigo. Si no, entra una persona de Clover.`}
        />
      );
      const pasos: PasoVisual[] = !reclamo
        ? [...historia, { titulo: "Clover lo revisa", fecha: "Miramos la prueba del envío", estado: "actual" }]
        : conClover
          ? [
              { titulo: "Avisaste que no te llegó", fecha: diaHora(reclamo.cuando), estado: "hecho" },
              { titulo: `No se resolvió en ${PLAZOS_REGALO.arreglo} días`, fecha: hasta ? diaHora(hasta) : undefined, estado: "hecho" },
              { titulo: "Clover lo revisa", fecha: responde ? `Respuesta antes del ${fecha(responde)}` : undefined, estado: "actual" },
            ]
          : [
              { titulo: "Avisaste que no te llegó", fecha: diaHora(reclamo.cuando), estado: "hecho" },
              { titulo: `${quien} lo revisa`, fecha: hasta ? `Hasta el ${diaHora(hasta)}` : undefined, estado: "actual" },
              { titulo: "Una persona de Clover decide", fecha: "Solo si no se arregla", estado: "pendiente" },
            ];
      resto = (
        <>
          {conClover ? <NotaIcono icono="candado">{`Mientras tanto, ${quien} no puede crear regalos ni rifas nuevas.`}</NotaIcono> : null}
          <Tarjeta>
            <Pasos pasos={pasos} />
          </Tarjeta>
          {reclamo?.respuestaRifador ? (
            <Tarjeta>
              <Texto nivel="h3">{`Lo que respondió ${quien}`}</Texto>
              <Texto style={{ marginTop: espacio[2] }}>{reclamo.respuestaRifador}</Texto>
              {reclamo.respuestaEn ? (
                <Texto nivel="rotulo" tono="2" style={{ marginTop: espacio[2] }}>
                  {fechaHora(reclamo.respuestaEn)}
                </Texto>
              ) : null}
            </Tarjeta>
          ) : null}
          {m?.respuestaClover ? <NotaIcono>{m.respuestaClover}</NotaIcono> : null}
          {reclamo?.informacion?.length ? (
            <Tarjeta>
              <Texto nivel="h3">Lo que agregaste</Texto>
              {reclamo.informacion.map((x) => (
                <View key={x.id} style={{ marginTop: espacio[3], gap: espacio[2] }}>
                  {x.texto ? <Texto>{x.texto}</Texto> : null}
                  {x.foto ? <FotoPrivada ruta={x.foto} etiqueta="La foto que agregaste" /> : null}
                  <Texto nivel="rotulo" tono="2">
                    {fechaHora(x.cuando)}
                  </Texto>
                </View>
              ))}
            </Tarjeta>
          ) : null}
          {reclamo && m?.informacionQuedan === 0 ? <Aparte>Ya agregaste toda la información que se puede. Con eso resolvemos tu caso.</Aparte> : null}
          {enlaces(
            true,
            puedeAgregar && !conClover ? (
              <Enlace enFila onPress={() => setCapa("informacion")}>
                Agregar información
              </Enlace>
            ) : null,
          )}
        </>
      );
      const llego = m?.puede.confirmar ? (
        <Boton bloque={conClover} variante={conClover ? "secundario" : "principal"} style={conClover ? undefined : { flex: 1 }} onPress={() => setCapa("confirmar")}>
          Ya me llegó
        </Boton>
      ) : null;
      pie = conClover ? (
        <>
          {puedeAgregar ? (
            <Boton bloque onPress={() => setCapa("informacion")}>
              Agregar información
            </Boton>
          ) : null}
          {llego}
        </>
      ) : (
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Boton variante="secundario" style={{ flex: 1 }} onPress={escribir}>
            Escribirle
          </Boton>
          {llego}
        </View>
      );
      break;
    }
  }

  return (
    <MarcoCuenta respaldo="/regalos" pie={pie} capas={capas} testID={`regalo-${etapa}`}>
      <View style={{ gap: espacio[3] }}>
        {bloque}
        {resto}
      </View>
    </MarcoCuenta>
  );
}

function Carga({ id }: { id: string }) {
  const c = useRegalo(id);
  const { actualizar } = c;
  const poner = useCallback((r: TipoRegalo) => actualizar(() => r), [actualizar]);
  // Al volver de dejar los datos (o de la conversación), el regalo ya va en otro paso.
  useAlVolver(() => void c.refrescar());
  return c.estado === "listo" ? <Contenido regalo={c.datos} poner={poner} /> : <EsperaRegalo carga={c} />;
}

export default function Regalo() {
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  return (
    <ConSesion ruta={`/regalos/${encodeURIComponent(id)}`} texto="Este regalo está en la cuenta de quien compró.">
      <Carga id={id} />
    </ConSesion>
  );
}
