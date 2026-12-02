/**
 * C2 · Ficha de la rifa. Qué premio, cuánto vale, cuánto cuesta y cuántos quedan (en vivo), cuándo y con
 * qué lotería, garantías, rifador, reglas y preguntas. Barra de compra fija abajo. Variante de ventas cerradas.
 */
import {
  ErrorDatos,
  faltan,
  fecha,
  fechaHora,
  hora,
  miles,
  nombreLoteria,
  pesos,
  textoVendidos,
  ventasAbiertas,
  type Boleto,
  type Rifa,
  type Rifador,
  type Video,
} from "@clover/datos-compradores";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { Modal, Pressable, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { VideoRifa } from "@/adaptadores/video";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import {
  Aviso,
  Avatar,
  Boton,
  BotonIcono,
  Cabecera,
  Esqueleto,
  Estado,
  Etiqueta,
  Fila,
  Hoja,
  Icono,
  LineaResponsable,
  Pantalla,
  Texto,
  useTema,
  type NombreIcono,
} from "@/locales";
import { color, esquina, espacio, fuente, margen } from "@/tema";
import { alfa, BarraVentas, compartirRifa, disponiblesDe, duracion, ejemploSorteo, IconoEnContenedor, IndicadorVivo } from "./comun/piezas";
import { volverAtras } from "@/navegacion/volver";
import { InsigniaVerificado } from "@clover/ui-movil";

const ALTO_GALERIA = 292;
const NIT_MARCADOR = "NIT 000.000.000-0";
const FACTURA_MARCADOR = "Factura N.º 000000";

interface DatosFicha {
  rifa: Rifa;
  rifador: Rifador;
  siguiendo: boolean;
  boleto: Boleto | null;
  video: Video | null;
}

export default function C2Ficha() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const repo = useRepositorio();
  const { avisar } = useApp();
  const carga = useCarga<DatosFicha>(
    async (r) => {
      const { rifa, rifador } = await r.rifa(id);
      const sesion = await r.sesion();
      const boletos = sesion && rifa.estado !== "en_venta" ? await r.boletos().catch(() => []) : [];
      const videos = await r.videosDeRifador(rifador.id).catch(() => []);
      return {
        rifa,
        rifador,
        siguiendo: sesion?.siguiendo.includes(rifador.id) ?? false,
        boleto: boletos.find((b) => b.rifa.id === rifa.id)?.boleto ?? null,
        video: videos.find((v) => v.rifaId === rifa.id) ?? null,
      };
    },
    [id],
  );

  /* Lo último que cargó: si una actualización en vivo falla, la ficha se conserva con un aviso. */
  const [ultimo, setUltimo] = useState<DatosFicha | null>(null);
  if (carga.estado === "listo" && carga.datos !== ultimo) setUltimo(carga.datos);

  /* Disponibles y porcentaje en vivo: se vuelven a pedir cada 20 s. */
  const { recargar } = carga;
  useEffect(() => {
    const t = setInterval(() => void recargar(), 20000);
    return () => clearInterval(t);
  }, [recargar]);

  const [guardada, setGuardada] = useState(false);
  const [scrollY, setScrollY] = useState(0);
  const [videoAbierto, setVideoAbierto] = useState(false);
  const [reglamento, setReglamento] = useState(false);

  const datos = carga.estado === "listo" ? carga.datos : ultimo;
  const sinVivo = carga.estado === "error" && ultimo !== null;
  const noExiste = carga.estado === "error" && carga.error instanceof ErrorDatos && carga.error.codigo === "no_encontrado";

  if (!datos) {
    return (
      <Pantalla sinZonaInferior testID="c2">
        {carga.estado === "error" ? (
          <>
            <Cabecera onAtras={() => volverAtras()} />
            {noExiste ? (
              <Estado
                icono="rifas"
                titulo="Esta rifa ya no está disponible"
                texto="Si compraste un boleto, lo encuentras en Boletos con su estado."
                accion={{ texto: "Ver rifas", onPress: () => router.navigate("/rifas"), variante: "secundario" }}
              />
            ) : (
              <Estado
                icono="alerta"
                titulo="No pudimos cargar esta rifa"
                texto="Revisa tu conexión e inténtalo de nuevo."
                accion={{ texto: "Reintentar", onPress: carga.reintentar, variante: "secundario" }}
              />
            )}
          </>
        ) : (
          <FichaCargando />
        )}
      </Pantalla>
    );
  }

  const { rifa, rifador, siguiendo, boleto, video } = datos;
  const abiertas = rifa.estado === "en_venta" && ventasAbiertas(rifa.cierreVentas, new Date());
  const enCabecera = scrollY > ALTO_GALERIA - 56;

  const alternarGuardar = async () => {
    const nueva = !guardada;
    setGuardada(nueva);
    try {
      await repo.guardarRifa(rifa.id, nueva);
    } catch {
      setGuardada(!nueva);
      avisar("No pudimos guardar el cambio. Inténtalo de nuevo.");
    }
  };

  const alternarSeguir = async () => {
    const nuevo = !siguiendo;
    carga.actualizar((d) => ({ ...d, siguiendo: nuevo }));
    try {
      await repo.seguir(rifador.id, nuevo);
    } catch {
      carga.actualizar((d) => ({ ...d, siguiendo: !nuevo }));
      avisar("No pudimos guardar el cambio. Inténtalo de nuevo.");
    }
  };

  const alDesplazar = (e: NativeSyntheticEvent<NativeScrollEvent>) => setScrollY(e.nativeEvent.contentOffset.y);

  return (
    <Pantalla sinZonaInferior testID="c2">
      <View style={{ flex: 1 }}>
        <ScrollView
          onScroll={alDesplazar}
          scrollEventThrottle={32}
          refreshControl={<RefreshControl refreshing={carga.actualizando} onRefresh={() => void carga.recargar()} />}
          contentContainerStyle={{ paddingBottom: espacio[6] }}
        >
          <Galeria video={video} onVerVideo={() => setVideoAbierto(true)} />

          <View style={{ paddingHorizontal: margen, paddingTop: espacio[5], gap: espacio[7] }}>
            {/* Qué premio y cuánto vale */}
            <View style={{ gap: espacio[5] }}>
              <View style={{ gap: espacio[2] }}>
                <Etiqueta tono={abiertas ? "activa" : "pendiente"}>{abiertas ? "En venta" : "Sorteo pendiente"}</Etiqueta>
                <Texto nivel="h2">{rifa.nombre}</Texto>
                <FilaRifador rifador={rifador} onPress={() => router.push(`/rifador/${rifador.id}`)} />
              </View>
              {boleto ? (
                <Pressable
                  onPress={() => router.push(`/boleto/${boleto.id}`)}
                  accessibilityRole="button"
                  accessibilityLabel={`Tu boleto ${boleto.numero}, sorteo pendiente. Ver boleto`}
                  style={{ flexDirection: "row", alignItems: "center", gap: espacio[3], padding: espacio[3], backgroundColor: color.tinta, ...esquina.m }}
                >
                  <Icono nombre="boleto" tamano={20} color={color.papel} />
                  <Texto nivel="dato" style={{ color: color.papel, flex: 1 }}>{`Tu boleto · ${boleto.numero} · Sorteo pendiente`}</Texto>
                  <Icono nombre="adelante" tamano={20} color={color.papel} />
                </Pressable>
              ) : null}
              <View style={{ gap: 2 }}>
                <Texto nivel="pie" tono="2">
                  Valor del premio
                </Texto>
                <TextoMono20>{pesos(rifa.valorPremio)}</TextoMono20>
              </View>

              {/* Cuánto cuesta y cuántos quedan */}
              <View style={{ gap: espacio[3] }}>
                {sinVivo ? <Aviso>Los boletos disponibles pueden no estar actualizados. Reconectando…</Aviso> : null}
                <BloquePrecio rifa={rifa} abiertas={abiertas} />
              </View>
            </View>

            {/* Cuándo y con qué lotería */}
            <SeccionFicha titulo="Sorteo">
              <View style={{ gap: espacio[3] }}>
                <FilaIcono icono="fecha" etiqueta={`${fechaHora(rifa.fechaSorteo)}. Faltan ${faltan(new Date(), rifa.fechaSorteo)}`}>
                  <Texto nivel="dato">{fechaHora(rifa.fechaSorteo)}</Texto>
                  <Texto nivel="pie" tono="2">{`Faltan ${faltan(new Date(), rifa.fechaSorteo)}`}</Texto>
                </FilaIcono>
                <FilaIcono icono="sorteo" etiqueta={nombreLoteria(rifa.loteria)}>
                  <Texto>{nombreLoteria(rifa.loteria)}</Texto>
                </FilaIcono>
              </View>
              <Texto nivel="pie" tono="2">{`Las ventas cierran el ${fecha(rifa.cierreVentas)} a las ${hora(rifa.cierreVentas)}.`}</Texto>
              <Texto>{`El ganador sale de las últimas cifras del premio mayor de la ${nombreLoteria(rifa.loteria)}. ${ejemploSorteo(rifa)}`}</Texto>
            </SeccionFicha>

            {/* Por qué confiar */}
            <SeccionFicha titulo="Garantías">
              <SelloCompleto rifa={rifa} rifador={rifador} />
              <View style={{ flexDirection: "row" }}>
                <Boton variante="texto" onPress={() => router.push(`/rifa/${rifa.id}/garantias`)} style={{ paddingHorizontal: 0 }}>
                  Ver comprobantes
                </Boton>
              </View>
            </SeccionFicha>

            {/* Rifador */}
            <TarjetaRifador rifador={rifador} siguiendo={siguiendo} onSeguir={() => void alternarSeguir()} />

            <SeccionFicha titulo="Sobre el premio">
              <Texto>{rifa.descripcion}</Texto>
            </SeccionFicha>

            <SeccionFicha titulo="Reglas">
              <View>
                <Desplegable titulo="Cómo se elige al ganador" abiertoInicial>
                  {`El ganador sale de las últimas cifras del premio mayor de la ${nombreLoteria(rifa.loteria)} del ${fecha(rifa.fechaSorteo)}. El resultado se publica en la app y puedes ver la evidencia oficial.`}
                </Desplegable>
                <Desplegable titulo="Si el número ganador no se vendió">Texto legal por validar.</Desplegable>
                <Desplegable titulo="Cómo se entrega el premio">
                  Si ganas, verificamos tu identidad y coordinamos la entrega con el rifador. Al recibirlo firmas un acta.
                </Desplegable>
                <Fila titulo="Reglamento completo" derecha={<Icono nombre="documento" tamano={20} />} onPress={() => setReglamento(true)} />
              </View>
            </SeccionFicha>

            <View>
              <Fila icono="preguntar" titulo="Preguntas sobre esta rifa" onPress={() => router.push(`/rifa/${rifa.id}/preguntas`)} />
              <Fila
                icono="asistente"
                titulo="Pregúntale al Asistente de Clover"
                etiqueta="Pregúntale al Asistente de Clover. Inteligencia artificial"
                derecha={<Etiqueta>Inteligencia artificial</Etiqueta>}
                onPress={() => router.push("/asistente")}
                linea={false}
              />
            </View>
          </View>
        </ScrollView>

        {/* Encabezado transparente sobre la galería; al pasarla, blanco con borde y título. */}
        <View pointerEvents="box-none" style={{ position: "absolute", top: 0, left: 0, right: 0 }}>
          {enCabecera ? (
            <Cabecera
              linea
              titulo={rifa.nombre}
              onAtras={() => volverAtras()}
              acciones={
                <>
                  <BotonIcono icono="guardar" etiqueta={guardada ? "Guardada. Quitar de guardadas" : "Guardar"} activo={guardada} onPress={() => void alternarGuardar()} />
                  <BotonIcono icono="compartir" etiqueta="Compartir" onPress={() => void compartirRifa(rifa)} />
                </>
              }
            />
          ) : null}
          {enCabecera ? null : (
            <View pointerEvents="box-none" style={{ position: "absolute", top: 8, left: margen, right: margen, flexDirection: "row", alignItems: "center", gap: espacio[2] }}>
              <BotonBlanco icono="atras" etiqueta="Volver" onPress={() => volverAtras()} />
              <View style={{ flex: 1 }} />
              <BotonBlanco icono="guardar" etiqueta={guardada ? "Guardada. Quitar de guardadas" : "Guardar"} onPress={() => void alternarGuardar()} activo={guardada} />
              <BotonBlanco icono="compartir" etiqueta="Compartir" onPress={() => void compartirRifa(rifa)} />
            </View>
          )}
        </View>
      </View>

      <BarraCompra rifa={rifa} abiertas={abiertas} />

      <Modal visible={videoAbierto} animationType="fade" onRequestClose={() => setVideoAbierto(false)} statusBarTranslucent>
        <VideoCompleto video={video} rifa={rifa} rifador={rifador} onCerrar={() => setVideoAbierto(false)} />
      </Modal>

      <Hoja visible={reglamento} onCerrar={() => setReglamento(false)} titulo="Reglamento completo">
        {rifa.reglas.map((r, i) => (
          <View key={i} style={{ flexDirection: "row", gap: espacio[3] }}>
            <Texto nivel="dato" tono="2">{`${i + 1}.`}</Texto>
            <Texto style={{ flex: 1 }}>{r}</Texto>
          </View>
        ))}
      </Hoja>
    </Pantalla>
  );
}

/* ---------- Piezas ---------- */

function TextoMono20({ children }: { children: string }) {
  return <Texto style={{ fontFamily: fuente.mono, fontWeight: "500", fontSize: 20, lineHeight: 25 }}>{children}</Texto>;
}

function FilaRifador({ rifador, onPress }: { rifador: Rifador; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={12} accessibilityRole="button" accessibilityLabel={`${rifador.nombre}${rifador.verificado ? ", verificado" : ""}. Ver perfil`} style={{ flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start" }}>
      <Texto nivel="pie" tono="2">
        {rifador.nombre}
      </Texto>
      {rifador.verificado ? <InsigniaVerificado tamano={16} /> : null}
    </Pressable>
  );
}

/** Galería de medios (nuevo): 4:3, portada del video y cuatro marcadores, con contador «1 / 5». */
function Galeria({ video, onVerVideo }: { video: Video | null; onVerVideo: () => void }) {
  const tema = useTema();
  const ventana = useWindowDimensions();
  const [anchoMedido, setAncho] = useState(0);
  const width = anchoMedido || ventana.width;
  const [pagina, setPagina] = useState(0);
  const total = 5;
  return (
    <View style={{ height: ALTO_GALERIA, backgroundColor: tema.superficie2 }} onLayout={(e) => setAncho(Math.round(e.nativeEvent.layout.width))}>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setPagina(Math.round(e.nativeEvent.contentOffset.x / Math.max(1, width)))}
      >
        {Array.from({ length: total }, (_, i) => (
          <View key={i} style={{ width, height: ALTO_GALERIA, alignItems: "center", justifyContent: "center" }} accessible accessibilityRole="image" accessibilityLabel={i === 0 && video ? "Portada del video del premio" : `Foto ${i + 1} de ${total} del premio`}>
            <Icono nombre="premio" tamano={48} color={tema.texto2} />
          </View>
        ))}
      </ScrollView>
      {video && pagina === 0 ? (
        <Pressable
          onPress={onVerVideo}
          accessibilityRole="button"
          accessibilityLabel={`Ver video, ${duracion(video.duracion)}`}
          style={{ position: "absolute", left: margen, bottom: 12, flexDirection: "row", alignItems: "center", gap: 6, minHeight: 32, paddingHorizontal: 12, borderRadius: 999, backgroundColor: alfa(color.tinta, 0.6) }}
        >
          <Icono nombre="reproducir" tamano={16} color={color.papel} />
          <Texto nivel="pie" style={{ color: color.papel }}>{`Ver video · ${duracion(video.duracion)}`}</Texto>
        </Pressable>
      ) : null}
      <View style={{ position: "absolute", right: margen, bottom: 12, minHeight: 28, justifyContent: "center", paddingHorizontal: 12, borderRadius: 999, backgroundColor: alfa(color.tinta, 0.6) }} accessible accessibilityLabel={`Foto ${pagina + 1} de ${total}`}>
        <Texto nivel="datoPie" style={{ color: color.papel }}>{`${pagina + 1} / ${total}`}</Texto>
      </View>
    </View>
  );
}

function BotonBlanco({ icono, etiqueta, onPress, activo }: { icono: NombreIcono; etiqueta: string; onPress: () => void; activo?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityState={activo === undefined ? undefined : { selected: activo }}
      style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: color.papel, alignItems: "center", justifyContent: "center" }}
    >
      <Icono nombre={icono} tamano={20} color={activo ? color.textoVerde : color.tinta} />
    </Pressable>
  );
}

function BloquePrecio({ rifa, abiertas }: { rifa: Rifa; abiertas: boolean }) {
  const tema = useTema();
  const vendidos = abiertas ? rifa.vendidos : Math.max(rifa.vendidos, rifa.cantidadBoletos - rifa.reservados);
  return (
    <View style={{ backgroundColor: tema.superficie, padding: espacio[4], gap: 12, ...esquina.m }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: espacio[2] }} accessible accessibilityLabel={`${pesos(rifa.precioBoleto)} por boleto`}>
        <TextoMono20>{pesos(rifa.precioBoleto)}</TextoMono20>
        <Texto tono="2">por boleto</Texto>
      </View>
      <BarraVentas rifa={{ ...rifa, vendidos }} alto={8} texto="" />
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: espacio[3] }}>
        <Texto nivel="dato">{textoVendidos(vendidos, rifa.cantidadBoletos)}</Texto>
        {abiertas ? <Texto nivel="dato">{`${miles(disponiblesDe(rifa))} disponibles`}</Texto> : null}
      </View>
      {abiertas ? (
        <IndicadorVivo texto={`En vivo · ${miles(rifa.reservados)} en reserva ahora`} />
      ) : (
        <Texto nivel="pie" tono="2">
          Ventas cerradas
        </Texto>
      )}
    </View>
  );
}

function SeccionFicha({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <View style={{ gap: espacio[3] }}>
      <Texto nivel="h3" accessibilityRole="header">
        {titulo}
      </Texto>
      {children}
    </View>
  );
}

function FilaIcono({ icono, etiqueta, children }: { icono: NombreIcono; etiqueta: string; children: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }} accessible accessibilityLabel={etiqueta}>
      <IconoEnContenedor icono={icono} />
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}

/** Sello de garantías (completo): cinco filas en el orden fijo. */
function SelloCompleto({ rifa, rifador }: { rifa: Rifa; rifador: Rifador }) {
  const tema = useTema();
  const g = rifa.garantias;
  const filas: { icono: NombreIcono; titulo: string; detalle: string; ok: boolean }[] = [
    { icono: "verificado", titulo: "Rifador verificado", detalle: `${NIT_MARCADOR} · ${rifador.enCloverDesde}`, ok: g.rifadorVerificado },
    { icono: "premio", titulo: "Premio verificado", detalle: FACTURA_MARCADOR, ok: g.premioVerificado },
    { icono: "autorizacion", titulo: `Autorizada · ${g.autorizacion}`, detalle: "", ok: Boolean(g.autorizacion) },
    { icono: "poliza", titulo: "Póliza vigente", detalle: `${g.poliza} · ${pesos(rifa.valorPremio)}`, ok: g.polizaVigente },
    { icono: "derechos-pagados", titulo: "Derechos pagados", detalle: g.derechos, ok: g.derechosPagados },
  ];
  return (
    <View style={{ borderWidth: 1, borderColor: tema.linea, ...esquina.m }}>
      {filas.map((f, i) => (
        <View
          key={f.titulo}
          accessible
          accessibilityLabel={`${f.titulo}${f.detalle ? `. ${f.detalle}` : ""}. ${f.ok ? "Cumple" : "Pendiente"}`}
          style={{ flexDirection: "row", alignItems: "center", gap: espacio[3], padding: 12, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: tema.linea }}
        >
          <IconoEnContenedor icono={f.icono} insignia={f.titulo === "Rifador verificado"} />
          <View style={{ flex: 1, gap: 2 }}>
            <Texto nivel="cuerpoFuerte">{f.titulo}</Texto>
            {f.detalle ? (
              <Texto nivel="datoPie" tono="2">
                {f.detalle}
              </Texto>
            ) : null}
          </View>
          <Icono nombre={f.ok ? "check-circulo" : "reloj"} tamano={20} color={f.ok ? tema.textoVerde : tema.texto2} />
        </View>
      ))}
    </View>
  );
}

function TarjetaRifador({ rifador, siguiendo, onSeguir }: { rifador: Rifador; siguiendo: boolean; onSeguir: () => void }) {
  const tema = useTema();
  const datos = [
    { valor: miles(rifador.rifasRealizadas), rotulo: "rifas realizadas" },
    { valor: miles(rifador.premiosEntregados), rotulo: "premios entregados" },
    { valor: miles(rifador.seguidores), rotulo: "seguidores" },
  ];
  return (
    <View style={{ borderWidth: 1, borderColor: tema.linea, padding: espacio[4], gap: espacio[4], ...esquina.m }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }}>
        <Avatar iniciales={rifador.iniciales} tamano={48} empresa />
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Texto nivel="cuerpoFuerte">{rifador.nombre}</Texto>
            {rifador.verificado ? <InsigniaVerificado tamano={16} /> : null}
          </View>
          <Texto nivel="pie" tono="2">{`${rifador.ciudad} · En Clover desde ${rifador.enCloverDesde}`}</Texto>
        </View>
      </View>
      <View style={{ flexDirection: "row", borderTopWidth: 1, borderTopColor: tema.linea, paddingTop: espacio[3] }}>
        {datos.map((d, i) => (
          <View key={d.rotulo} style={{ flex: 1, gap: 2, paddingLeft: i === 0 ? 0 : espacio[3], borderLeftWidth: i === 0 ? 0 : 1, borderLeftColor: tema.linea }} accessible accessibilityLabel={`${d.valor} ${d.rotulo}`}>
            <TextoMono20>{d.valor}</TextoMono20>
            <Texto nivel="pie" tono="2">
              {d.rotulo}
            </Texto>
          </View>
        ))}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }}>
        <Boton variante="secundario" icono={siguiendo ? "siguiendo" : "seguir"} onPress={onSeguir} etiqueta={siguiendo ? `Siguiendo a ${rifador.nombre}. Dejar de seguir` : `Seguir a ${rifador.nombre}`}>
          {siguiendo ? "Siguiendo" : "Seguir"}
        </Boton>
        <Boton variante="texto" onPress={() => router.push(`/rifador/${rifador.id}`)}>
          Ver perfil
        </Boton>
      </View>
    </View>
  );
}

/** Lista desplegable (nuevo): filas de 56 px que se abren para mostrar la regla. */
function Desplegable({ titulo, children, abiertoInicial }: { titulo: string; children: string; abiertoInicial?: boolean }) {
  const tema = useTema();
  const [abierto, setAbierto] = useState(Boolean(abiertoInicial));
  return (
    <View style={{ borderBottomWidth: 1, borderBottomColor: tema.linea }}>
      <Pressable
        onPress={() => setAbierto((a) => !a)}
        accessibilityRole="button"
        accessibilityLabel={titulo}
        accessibilityState={{ expanded: abierto }}
        style={{ minHeight: 56, flexDirection: "row", alignItems: "center", gap: espacio[3] }}
      >
        <Texto nivel="cuerpoFuerte" style={{ flex: 1 }}>
          {titulo}
        </Texto>
        <Icono nombre={abierto ? "arriba" : "abajo"} tamano={20} />
      </Pressable>
      {abierto ? (
        <Texto tono="2" style={{ paddingBottom: espacio[4] }}>
          {children}
        </Texto>
      ) : null}
    </View>
  );
}

/** Barra de compra fija (nuevo): precio, «Elegir números» y la línea de juego responsable. */
function BarraCompra({ rifa, abiertas, deshabilitada }: { rifa?: Rifa; abiertas: boolean; deshabilitada?: boolean }) {
  const tema = useTema();
  return (
    <View style={{ borderTopWidth: 1, borderTopColor: tema.linea, backgroundColor: tema.fondo, paddingHorizontal: margen, paddingTop: espacio[2], paddingBottom: espacio[2], gap: espacio[2] }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[4] }}>
        {abiertas ? (
          <View style={{ width: 128 }} accessible accessibilityLabel={rifa ? `${pesos(rifa.precioBoleto)} por boleto` : undefined}>
            {rifa ? <TextoMono20>{pesos(rifa.precioBoleto)}</TextoMono20> : <Esqueleto alto={20} ancho={100} />}
            <Texto nivel="pie" tono="2">
              por boleto
            </Texto>
          </View>
        ) : (
          <Texto nivel="cuerpoFuerte" style={{ width: 128 }}>
            Ventas cerradas
          </Texto>
        )}
        <View style={{ flex: 1 }}>
          {abiertas ? (
            <Boton variante="compra" bloque deshabilitado={deshabilitada || !rifa} onPress={() => rifa && router.push(`/numeros/${rifa.id}`)}>
              Elegir números
            </Boton>
          ) : (
            <Boton bloque onPress={() => rifa && router.navigate(`/rifas?categoria=${encodeURIComponent(rifa.categoria)}`)}>
              Ver rifas parecidas
            </Boton>
          )}
        </View>
      </View>
      <LineaResponsable />
    </View>
  );
}

function VideoCompleto({ video, rifa, rifador, onCerrar }: { video: Video | null; rifa: Rifa; rifador: Rifador; onCerrar: () => void }) {
  const zonas = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: color.tinta }}>
      <VideoRifa fuente={video?.fuente} activo etiqueta={`Video de la rifa ${rifa.nombre}, de ${rifador.nombre}`} nota={video ? `VIDEO DEL PREMIO · ${duracion(video.duracion)}` : undefined} />
      <View style={[StyleSheet.absoluteFill, { paddingTop: zonas.top + espacio[2], paddingHorizontal: espacio[2] }]} pointerEvents="box-none">
        <BotonIcono icono="cerrar" etiqueta="Cerrar" color={color.papel} onPress={onCerrar} />
      </View>
    </View>
  );
}

function FichaCargando() {
  const tema = useTema();
  return (
    <View style={{ flex: 1 }} accessible accessibilityRole="progressbar" accessibilityLabel="Cargando la rifa">
      <View style={{ flex: 1 }}>
        <View style={{ height: ALTO_GALERIA, backgroundColor: tema.superficie2, alignItems: "center", justifyContent: "center" }}>
          <Icono nombre="premio" tamano={48} color={tema.texto2} />
        </View>
        <View style={{ padding: margen, gap: espacio[4] }}>
          <Esqueleto alto={24} ancho={88} />
          <Esqueleto alto={32} ancho="80%" />
          <Esqueleto alto={20} ancho="50%" />
          <Esqueleto alto={120} />
          <Esqueleto alto={20} ancho="60%" />
        </View>
        <View style={{ position: "absolute", top: 8, left: margen }}>
          <BotonBlanco icono="atras" etiqueta="Volver" onPress={() => volverAtras()} />
        </View>
      </View>
      <BarraCompra abiertas deshabilitada />
    </View>
  );
}
