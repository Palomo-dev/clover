/**
 * Un regalo: programado, eligiendo, por entregar, esperando, atrasado, por aclarar, cumplido o cancelado.
 * Tableros: RegaloProgramado, RegaloListo, RegaloAdelantar, RegaloCancelar, RegaloEligiendo, RegaloGanadores, RegaloDatos,
 * RegaloSubir, RegaloLeyendo, RegaloLeida, RegaloNoCoincide, RegaloEspera, RegaloCompleto, RegaloVencido, RegaloNoLlego,
 * RegaloNoResponde, RegaloPrueba y RegaloCanal. En el ejemplo cada estado tiene su código (RG-00142-3 a RG-00142-11) y
 * `?variante=`: listo · adelantar · fecha · cancelar · datos · subir · leyendo · leida · no-coincide · prueba · canal · ver-prueba.
 */
import { formatearCantidad, type Conversacion, type DetalleRegalo, type GanadorRegalo, type InstanteISO, type LecturaPrueba, type RegalosDeRifa } from "@clover/datos-rifadores";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { AppState, View } from "react-native";
import type { Adjunto } from "@/datos/adjuntos";
import { codigoServidor, mensajeServidor } from "@/datos/errores";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { sinCorte, useAtras } from "@/flujos/f6/partes";
import { AvisoBreve, Dialogo, FilasEsqueleto, useAvisoBreve } from "@/flujos/f7/comun";
import { Avatar, Bloque, Boton, CajaIcono, ErrorCarga, Etiqueta, Fila, Grupo, Icono, Logo, Pantalla, Pasos, Seccion, Tarjeta, Texto } from "@/locales";
import { ahoraDe, BloqueAviso, DosCifras, NotaRegalo, rutaRegalos, useSondeo } from "@/pantallas/regalos/comun";
import { Eleccion } from "@/pantallas/regalos/eleccion";
import { HojaCanal, HojaDatos, HojaFecha, HojaResponder } from "@/pantallas/regalos/hojas";
import { bloqueDe, diaYHora, falta, filaDe, pasosDe, personas, vistaDe, type AccionGanador } from "@/pantallas/regalos/logica";
import { HojaSubir, HojaVerPrueba, TuPrueba } from "@/pantallas/regalos/prueba";
import { color, espacio } from "@/tema";

interface Datos {
  r: DetalleRegalo;
  de: RegalosDeRifa;
  conversaciones: Conversacion[];
  ahora: InstanteISO;
}

export default function Regalo() {
  const { id, codigo } = useLocalSearchParams<{ id: string; codigo: string }>();
  const carga = useCarga<Datos>(
    async (r) => {
      const [detalle, de, conversaciones, ahora] = await Promise.all([r.obtenerRegalo(codigo), r.obtenerRegalos(id), r.listarConversaciones().catch(() => []), ahoraDe(r)]);
      return { r: detalle, de, conversaciones, ahora };
    },
    [id, codigo],
  );
  if (carga.estado === "listo") return <Detalle key={codigo} rifaId={id} inicial={carga.datos} />;
  return (
    <Pantalla cabecera={{}}>
      {carga.estado === "cargando" ? <FilasEsqueleto bloque={230} filas={3} etiqueta="Cargando el regalo" /> : <ErrorCarga titulo="No pudimos cargar este regalo" mensaje="Lo que ya hiciste sigue en pie." onReintentar={carga.reintentar} />}
    </Pantalla>
  );
}

type Capa = { tipo: "adelantar" | "fecha" | "cancelar" | "eleccion" | "canal" } | { tipo: "datos" | "subir" | "ver" | "responder"; g: GanadorRegalo } | { tipo: "revisar"; g: GanadorRegalo; archivo: Adjunto; previa?: LecturaPrueba } | null;

/** Los tableros que son una capa sobre el detalle, con los datos de ejemplo. */
function capaDePrevia(variante: string, r: DetalleRegalo): Capa {
  if (variante === "adelantar" || variante === "fecha" || variante === "cancelar" || variante === "canal") return { tipo: variante };
  if (variante === "prueba") return { tipo: "eleccion" };
  const g = r.ganadores[0];
  if (!g) return null;
  if (variante === "datos" || variante === "subir") return { tipo: variante, g };
  if (variante === "ver-prueba") return { tipo: "ver", g };
  if (variante === "leida" || variante === "no-coincide") {
    const coincide = variante === "leida";
    return { tipo: "revisar", g, archivo: { uri: "", nombre: "comprobante.png", tipo: null, bytes: 1 }, previa: { coincide, valor: coincide ? r.valor : r.valor / 10, fecha: "2026-11-30T09:22:00-05:00", destino: "laura.ejemplo@correo.co", chequeos: [] } };
  }
  return null;
}

const ACCION: Record<AccionGanador, string> = { entregar: "Entregar", "ver-prueba": "Ver la prueba", "subir-otra": "Subir otra prueba", escribir: "Escribirle" };

function Detalle({ rifaId, inicial }: { rifaId: string; inicial: Datos }) {
  const repo = useRepositorio();
  const { variante = "", nuevo } = useLocalSearchParams<{ variante?: string; nuevo?: string }>();
  const [r, setR] = useState(inicial.r);
  const [ahora, setAhora] = useState(inicial.ahora);
  const [capa, setCapa] = useState<Capa>(() => (repo.origen === "ejemplo" ? capaDePrevia(variante, inicial.r) : null));
  const [haciendo, setHaciendo] = useState(false);
  const [releyendo, setReleyendo] = useState(false);
  const { aviso, mostrar, cerrar: cerrarAviso } = useAvisoBreve();
  const vista = vistaDe(r);
  const { conversaciones, de } = inicial;
  const canal = conversaciones.find((c) => c.tipo === "canal" && c.rifaId === rifaId);
  const cerrar = () => setCapa(null);
  useAtras(capa?.tipo === "eleccion" || capa?.tipo === "revisar", cerrar);

  const releer = async () => {
    try {
      const [d, t] = await Promise.all([repo.obtenerRegalo(r.codigo), ahoraDe(repo)]);
      setR(d);
      setAhora(t);
    } catch {
      /* Se vuelve a mirar en el próximo turno. */
    }
  };
  const abierto = vista !== "completo" && vista !== "cancelado";
  // Eligiendo: cada poco. Abierto: quien ganó deja sus datos y confirma desde su app, así que se mira de nuevo.
  useSondeo(vista === "eligiendo", 2500, () => void releer());
  useSondeo(repo.origen === "api" && abierto && vista !== "eligiendo", 30_000, () => void releer());
  useEffect(() => {
    if (repo.origen !== "api") return;
    const s = AppState.addEventListener("change", (e) => {
      if (e === "active") void releer();
    });
    return () => s.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `releer` usa solo el repositorio y el código, que no cambian aquí.
  }, [repo, r.codigo]);
  useEffect(() => {
    if ((nuevo === "1" || variante === "listo") && inicial.r.estado === "programado") mostrar(`Listo. Ya les avisamos a ${personas(inicial.r.participan ?? inicial.de.participan)}.`);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al llegar de crearlo.
  }, []);

  const escribirle = (g: GanadorRegalo) => {
    const c = conversaciones.find((x) => x.tipo === "comprador" && x.titulo === g.alias);
    if (c) router.push(`/mensajes/${encodeURIComponent(c.id)}`);
    else router.push("/mensajes");
  };
  const actuar = (g: GanadorRegalo, a: AccionGanador) => (a === "escribir" ? escribirle(g) : setCapa({ tipo: a === "entregar" ? "datos" : a === "ver-prueba" ? "ver" : "subir", g }));
  /** Elegir ya o cancelar: si el servidor dice que no (ya se eligió), se muestra tal cual y se vuelve a leer. */
  const hacer = async (accion: () => Promise<DetalleRegalo>, listo: string, fallo: string) => {
    if (haciendo) return;
    setHaciendo(true);
    cerrarAviso();
    try {
      setR(await accion());
      if (listo) mostrar(listo);
    } catch (e) {
      mostrar(mensajeServidor(e) ?? fallo);
      if (codigoServidor(e)) void releer();
    } finally {
      setHaciendo(false);
      cerrar();
    }
  };

  if (capa?.tipo === "eleccion") return <Eleccion r={r} onSalir={cerrar} />;
  if (capa?.tipo === "revisar") {
    const { g } = capa;
    return (
      <TuPrueba
        key={capa.archivo.uri}
        r={r}
        g={g}
        archivo={capa.archivo}
        previa={capa.previa}
        onSalir={cerrar}
        onSubirOtra={() => setCapa({ tipo: "subir", g })}
        onGuardada={(d, coincide) => {
          setR(d);
          cerrar();
          mostrar(coincide ? `Guardamos la prueba. ${g.alias} ya puede confirmar.` : "Guardamos la prueba. La revisa una persona de Clover.");
        }}
      />
    );
  }

  const quien = capa && "g" in capa ? capa.g : null;
  const capas = (
    <>
      <Dialogo
        visible={capa?.tipo === "adelantar"}
        titulo="¿Elegir ahora?"
        texto={`El sistema elige ${personas(r.cantidad)} entre las ${formatearCantidad(r.participan ?? 0)} que ya compraron. No se puede repetir ni cambiar.`}
        botones={[
          { texto: haciendo ? "Eligiendo…" : "Elegir ahora", principal: true, onPress: () => void hacer(() => repo.elegirRegaloAhora(r.codigo), "", "No pudimos elegir. Intenta de nuevo.") },
          { texto: "Esperar", onPress: cerrar },
        ]}
        onCerrar={cerrar}
      />
      <Dialogo
        visible={capa?.tipo === "cancelar"}
        titulo="¿Cancelar el regalo?"
        texto={`Les avisamos a las ${personas(r.participan ?? 0)} que ya no se hará. Solo puedes hacerlo antes de que se elija.`}
        botones={[
          { texto: haciendo ? "Cancelando…" : "Cancelar el regalo", peligro: true, onPress: () => void hacer(() => repo.cancelarRegalo(r.codigo), "Cancelaste el regalo. Ya les avisamos.", "No pudimos cancelarlo. Intenta de nuevo.") },
          { texto: "Mantenerlo", onPress: cerrar },
        ]}
        onCerrar={cerrar}
      />
      {capa?.tipo === "fecha" ? (
        <HojaFecha
          r={r}
          ahora={ahora}
          antesDe={de.antesDe}
          onCerrar={cerrar}
          onGuardar={async (f) => {
            const d = await repo.cambiarFechaRegalo(r.codigo, f);
            setR(d);
            cerrar();
            mostrar(`Listo. Se elige el ${diaYHora(d.elegirEn).toLowerCase()}.`);
          }}
        />
      ) : null}
      {capa?.tipo === "datos" && quien ? <HojaDatos r={r} g={quien} onCerrar={cerrar} onSeguir={() => setCapa({ tipo: "subir", g: quien })} /> : null}
      {quien ? <HojaSubir visible={capa?.tipo === "subir"} onCerrar={cerrar} onElegir={(archivo) => setCapa({ tipo: "revisar", g: quien, archivo })} /> : null}
      {capa?.tipo === "ver" && quien ? <HojaVerPrueba r={r} g={quien} onCerrar={cerrar} onSubir={() => setCapa({ tipo: "subir", g: quien })} /> : null}
      {capa?.tipo === "responder" && quien ? (
        <HojaResponder
          g={quien}
          onCerrar={cerrar}
          onEnviar={async (t) => {
            setR(await repo.responderReclamoRegalo(r.codigo, quien.id, t));
            cerrar();
            mostrar("Listo. Lo lee una persona de Clover.");
          }}
        />
      ) : null}
      {capa?.tipo === "canal" && canal ? (
        <HojaCanal
          r={r}
          onCerrar={cerrar}
          onPublicar={async (t) => {
            await repo.enviarMensaje(canal.id, t);
            cerrar();
            mostrar("Lo publicaste en el canal.");
          }}
        />
      ) : null}
      <AvisoBreve visible={aviso !== null} texto={aviso?.texto ?? ""} icono="check" onCerrar={cerrarAviso} />
    </>
  );

  if (vista === "eligiendo") {
    return (
      <Pantalla sobreTinta cabecera={{ atras: () => router.replace(rutaRegalos(rifaId)) }} encima={capas} contenidoStyle={{ alignItems: "center", justifyContent: "center", gap: espacio[3] }}>
        <Logo variante="simbolo" negativo ancho={48} />
        <View accessibilityLiveRegion="polite" style={{ gap: espacio[2], paddingVertical: espacio[4] }}>
          <Texto nivel="h1" centrado>
            {r.participan ? `Eligiendo entre ${personas(r.participan)}` : "Eligiendo"}
          </Texto>
          <Texto nivel="cuerpoFuerte" tono="verde" centrado>
            {r.listaCerrada ? `La lista quedó cerrada a las ${r.listaCerrada.slice(11, 16)}. Nadie la puede cambiar.` : "La lista se está cerrando."}
          </Texto>
        </View>
        <Celdas />
        <Texto nivel="pie" tono="sobreTinta2" centrado>
          Puede tardar un par de minutos. Puedes salir y volver.
        </Texto>
      </Pantalla>
    );
  }

  const programado = vista === "programado";
  const bloque = programado || vista === "cancelado" ? null : bloqueDe(r);
  const urgente = r.ganadores.find((g) => g.estado === "atrasado") ?? r.ganadores.find((g) => g.estado === "en_revision");
  const cuerpoBloque = bloque ? (
    <>
      <Etiqueta tipo="activa" icono={bloque.icono} texto={bloque.etiqueta} />
      <Texto nivel="h1" style={{ paddingTop: espacio[2] }}>
        {bloque.titulo}
      </Texto>
      <Texto nivel="cuerpoFuerte">{sinCorte(bloque.texto)}</Texto>
      {vista === "vencido" && urgente ? <Boton bloque texto="Entregar ahora" onPress={() => setCapa({ tipo: "datos", g: urgente })} style={{ marginTop: espacio[2] }} /> : null}
      {vista === "reclamo" && urgente ? (
        <View style={{ gap: 10, paddingTop: espacio[2] }}>
          {urgente.reclamo ? <Boton bloque icono="mensajes" texto={`Escribirle a ${urgente.alias}`} onPress={() => escribirle(urgente)} /> : null}
          <Boton bloque variante={urgente.reclamo ? "secundario" : "primario"} texto="Subir otra prueba" onPress={() => setCapa({ tipo: "subir", g: urgente })} />
        </View>
      ) : null}
    </>
  ) : null;
  const orden = [...r.ganadores].sort((a, b) => Number(filaDe(b, ahora).accion !== undefined) - Number(filaDe(a, ahora).accion !== undefined));

  return (
    <Pantalla
      cabecera={{ atras: () => (nuevo === "1" || !router.canGoBack() ? router.replace(rutaRegalos(rifaId)) : router.back()) }}
      onActualizar={() => (setReleyendo(true), void releer().finally(() => setReleyendo(false)))}
      actualizando={releyendo}
      encima={capas}
      accion={
        programado && r.puede.elegirAhora ? (
          <Boton bloque texto="Elegir ahora" onPress={() => setCapa({ tipo: "adelantar" })} />
        ) : vista === "completo" && canal ? (
          <Boton bloque icono="canal" texto="Contarlo en el canal" onPress={() => setCapa({ tipo: "canal" })} />
        ) : undefined
      }
    >
      {programado || vista === "cancelado" ? (
        <View style={{ gap: 10 }}>
          <Bloque tono="pino" style={{ gap: espacio[1] }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingBottom: espacio[3] }}>
              <CajaIcono icono="regalo" style={{ width: 52, height: 52, backgroundColor: color.protagonista }}>
                <Icono nombre="regalo" tamano={24} color={color.sobreProtagonista} />
              </CajaIcono>
              <Etiqueta tipo={programado ? "exito" : "pendiente"} icono={programado ? "check" : undefined} texto={programado ? "Programado" : "Cancelado"} />
            </View>
            {programado ? (
              <>
                <Texto nivel="pieFuerte" tono="verde">
                  Falta
                </Texto>
                <Texto nivel="display" accessibilityRole="text" style={{ fontSize: 40, lineHeight: 46 }}>
                  {falta(r.elegirEn, ahora)}
                </Texto>
              </>
            ) : (
              <Texto nivel="h1">Este regalo no se hizo</Texto>
            )}
            <Texto nivel="cuerpoFuerte">{r.que}</Texto>
            <Texto nivel="cuerpoFuerte">{programado ? diaYHora(r.elegirEn) : "Lo cancelaste antes de que se eligiera. Ya les avisamos a quienes participaban."}</Texto>
          </Bloque>
          {programado ? (
            <DosCifras
              pares={[
                { rotulo: "Participan", valor: formatearCantidad(r.participan ?? de.participan) },
                { rotulo: "Ganadores", valor: String(r.cantidad) },
              ]}
            />
          ) : null}
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          {bloque?.tono === "aviso" ? <BloqueAviso>{cuerpoBloque}</BloqueAviso> : <Bloque tono={bloque?.tono ?? "menta"} style={{ gap: espacio[1] }}>{cuerpoBloque}</Bloque>}
          {orden
            .filter((g) => !(vista === "vencido" && g === urgente))
            .map((g) => {
              const f = filaDe(g, ahora);
              const accion = f.accion === "subir-otra" ? undefined : f.accion;
              return (
                <Tarjeta key={g.id} style={{ gap: espacio[3] }}>
                  <View accessible accessibilityLabel={`${g.alias}, ${f.estado}. ${f.apoyo}${g.suplente ? ". Entró en lugar de otra persona" : ""}`} style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }}>
                    <Avatar nombre={g.alias} imagen={g.foto} tamano={48} persona />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Texto nivel="h3" accessibilityRole="text">
                        {g.alias}
                      </Texto>
                      <Texto nivel="pie" tono="secundario">
                        {f.apoyo}
                      </Texto>
                      {g.suplente ? (
                        <Texto nivel="pie" tono="secundario">
                          Entró en lugar de otra persona
                        </Texto>
                      ) : null}
                    </View>
                    <Etiqueta tipo={f.tipo} texto={f.estado} />
                  </View>
                  {accion ? <Boton bloque compacto variante={accion === "entregar" || vista === "sin-datos" ? "primario" : "secundario"} texto={ACCION[accion]} etiqueta={`${ACCION[accion]}: ${g.alias}`} onPress={() => actuar(g, accion)} /> : null}
                </Tarjeta>
              );
            })}
          {r.conPrueba && vista !== "vencido" && vista !== "reclamo" && vista !== "sin-datos" ? (
            <Grupo>
              <Fila icono="azar" titulo="Cómo se eligió" detalle={`Prueba ${r.codigo}`} onPress={() => setCapa({ tipo: "eleccion" })} />
            </Grupo>
          ) : null}
          {vista === "completo" ? (
            <Grupo>
              <Fila icono="video" titulo="Hacer un video" detalle="Cuéntalo en Descubrir" onPress={() => router.push("/videos/subir")} />
            </Grupo>
          ) : null}
          {vista === "vencido" ? <NotaRegalo>Si sigue así, lo revisa una persona de Clover.</NotaRegalo> : null}
          {vista === "sin-datos" ? <NotaRegalo>No cuenta como atraso tuyo.</NotaRegalo> : null}
          {vista === "reclamo" && urgente?.reclamo ? (
            <Tarjeta style={{ gap: espacio[2] }}>
              <Texto nivel="cuerpoFuerte">{`«${urgente.reclamo.motivo}»`}</Texto>
              {urgente.reclamo.detalle ? <Texto nivel="pie">{urgente.reclamo.detalle}</Texto> : null}
              {urgente.reclamo.respuesta ? <Texto nivel="pie" tono="secundario">{`Respondiste: ${urgente.reclamo.respuesta}`}</Texto> : null}
              {urgente.puede.responder && !urgente.reclamo.respuesta ? <Boton compacto bloque variante="secundario" texto="Contarle a Clover qué pasó" onPress={() => setCapa({ tipo: "responder", g: urgente })} /> : null}
            </Tarjeta>
          ) : null}
        </View>
      )}
      {programado || vista === "ganadores" || vista === "espera" ? (
        <Seccion titulo="Cómo va">
          <Tarjeta>
            <Pasos pasos={pasosDe(r)} />
          </Tarjeta>
          {programado && (r.puede.cambiarFecha || r.puede.cancelar) ? (
            <Grupo>
              {r.puede.cambiarFecha ? <Fila icono="fecha" titulo="Cambiar la fecha" onPress={() => setCapa({ tipo: "fecha" })} /> : null}
              {r.puede.cancelar ? <Fila icono="cerrar" titulo="Cancelar el regalo" onPress={() => setCapa({ tipo: "cancelar" })} /> : null}
            </Grupo>
          ) : null}
        </Seccion>
      ) : null}
      {vista === "ganadores" || programado ? <NotaRegalo /> : null}
    </Pantalla>
  );
}

/** Dos celdas Trébol entre muchas: la imagen de una elección al azar. Decorativa y quieta. */
function Celdas() {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden style={{ alignSelf: "stretch", gap: 10, paddingTop: espacio[4] }}>
      {Array.from({ length: 6 }, (_, y) => (
        <View key={y} style={{ flexDirection: "row", justifyContent: "space-between" }}>
          {Array.from({ length: 14 }, (_, x) => (
            <View key={x} style={{ width: 18, height: 16, borderRadius: 5, borderTopRightRadius: 0, backgroundColor: (y === 1 && x === 9) || (y === 4 && x === 5) ? color.protagonista : "rgba(255,255,255,.14)" }} />
          ))}
        </View>
      ))}
    </View>
  );
}
