/**
 * C2 · Ficha de la rifa. Qué premio, cuánto cuesta y cuántos quedan (en vivo), cuándo se sortea, cómo sale el
 * ganador, garantías, premio, reglas y preguntas. La compra va en el dock. Variantes: ventas cerradas y sorteada.
 */
import {
  anchoAvance,
  conConteos,
  cuantosPremios,
  ErrorDatos,
  esCombo,
  diaMes,
  faltan,
  fecha,
  hora,
  miles,
  frenoDe,
  minimoDe,
  nivelDe,
  nombreLoteria,
  pesos,
  porcentaje,
  seCompraDesde,
  textoPorcentaje,
  ventasAbiertas,
  type Boleto,
  type Pregunta,
  type Rifa,
  type Rifador,
  type VideoFicha,
  videoDeFicha,
  boletoPrincipal,
} from "@clover/datos-compradores";
import { Bloque, BloqueCombo, FRASE_SIN_AUTORIZACION, FotoPremio, InsigniaVerificado, partirMoneda, Vidrio, VisorMedios, type MedioVisor } from "@clover/ui-movil";
import { router, useIsFocused, useLocalSearchParams } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { VideoRifa } from "@/adaptadores/video";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { useLugar } from "@/estado/ciudad";
import {
  Aviso,
  Avatar,
  Boton,
  BotonIcono,
  Cabecera,
  CajaIcono,
  Datos,
  Dock,
  Enlace,
  Esqueleto,
  Estado,
  Etiqueta,
  Fila,
  Grupo,
  Hoja,
  Icono,
  LineaResponsable,
  Pantalla,
  Seccion,
  Tarjeta,
  Texto,
  useHuecoInferior,
  useTema,
} from "@/locales";
import { useControl } from "@/estado/control";
import { SinTraducir, Traducida, useIdioma } from "@/idiomas";
import { volverAtras } from "@/navegacion/volver";
import { color, espacio, margen, mono } from "@/tema";
import { CambioDeFecha } from "../comun/cambio-fecha";
import { AsiSaleElGanador, autorizacionDe, dibujoCategoria } from "../comun/rifa";
import { pegarPesos } from "../cuenta/textos";
import { TarjetaPremios } from "../compra2026/combo";
import { dibujoDe, DibujoPremio, FotoDePremio, MosaicoCombo } from "../compra2026/dibujos";
import { IconoLugar } from "../compra2026/iconos";
import { DockFuera, FilaLugar, LineaLugar } from "../compra2026/lugar";
import { FilaMinimo } from "../compra2026/minimo";
import { RegalosDeLaRifa } from "../cuenta/regalo-entradas";
import { DockPausa, RifaOculta } from "../control/enCompra";
import { DockOtroPais, useVendeEnSuPais } from "../cuenta/region";
import { EntradaEnVivo } from "../vivo/lista";
import { garantiasDe } from "./comun/garantias";
import { compartirRifa, disponiblesDe, duracion } from "./comun/piezas";

const ALTO_GALERIA = 316;

interface DatosFicha {
  rifa: Rifa;
  rifador: Rifador;
  siguiendo: boolean;
  guardada: boolean;
  boleto: Boleto | null;
  /** Cuántos tiene en esta rifa: con varios, `boleto` es el ganador o el primero. */
  cuantos: number;
  video: VideoFicha | null;
  preguntas: Pregunta[];
}

export default function C2Ficha() {
  return (
    <Traducida>
      <Ficha />
    </Traducida>
  );
}

function Ficha() {
  const { t } = useIdioma();
  const vendeEnSuPais = useVendeEnSuPais();
  const { control } = useControl();
  const { id } = useLocalSearchParams<{ id: string }>();
  const repo = useRepositorio();
  const { avisar } = useApp();
  const carga = useCarga<DatosFicha>(
    async (r) => {
      const { rifa, rifador } = await r.rifa(id);
      const sesion = await r.sesion();
      const boletos = sesion && rifa.estado !== "en_venta" ? await r.boletos().catch(() => []) : [];
      const [videos, preguntas, perfil, guardadas] = await Promise.all([
        // Con el video del premio no hacen falta los de Descubrir.
        rifa.videoPremio ? [] : r.videosDeRifador(rifador.id).catch(() => []),
        r.preguntas(id).catch(() => []),
        r.rifador(rifador.id).catch(() => null),
        r.rifasGuardadas().catch((): string[] => []),
      ]);
      return {
        rifa,
        rifador,
        siguiendo: perfil?.loSigo ?? false,
        guardada: guardadas.includes(rifa.id),
        boleto: boletoPrincipal(boletos.filter((b) => b.rifa.id === rifa.id))?.boleto ?? null,
        cuantos: boletos.filter((b) => b.rifa.id === rifa.id).length,
        video: videoDeFicha(rifa, videos),
        preguntas,
      };
    },
    [id],
  );

  /* Lo último que cargó: si una actualización en vivo falla, la ficha se conserva con un aviso. */
  const [ultimo, setUltimo] = useState<DatosFicha | null>(null);
  if (carga.estado === "listo" && carga.datos !== ultimo) setUltimo(carga.datos);

  /* Disponibles y porcentaje en vivo, con la ficha a la vista: solo los conteos. Si cambió de estado, se lee completa. */
  const { recargar, actualizar } = carga;
  const enFoco = useIsFocused();
  const [sinVivo, setSinVivo] = useState(false);
  const estado = ultimo?.rifa.estado;
  useEffect(() => {
    if (!enFoco || !estado) return;
    return repo.suscribirConteos(
      id,
      (c) => {
        setSinVivo(false);
        if (c.estado !== estado) void recargar();
        else actualizar((d) => ({ ...d, rifa: conConteos(d.rifa, c) }));
      },
      () => setSinVivo(true),
    );
  }, [repo, id, enFoco, estado, recargar, actualizar]);

  const [ahora] = useState(() => Date.now());
  const [scrollY, setScrollY] = useState(0);
  const [reglamento, setReglamento] = useState(false);
  const hueco = useHuecoInferior();
  const { ciudad } = useLugar();

  const datos = carga.estado === "listo" ? carga.datos : ultimo;
  const noExiste = carga.estado === "error" && carga.error instanceof ErrorDatos && carga.error.codigo === "no_encontrado";

  if (carga.estado === "error" && frenoDe(carga.error)) return <RifaOculta error={carga.error} />;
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
                error
                icono="alerta"
                titulo="No pudimos cargar esta rifa"
                texto="Revisa tu conexión e inténtalo de nuevo."
                accion={{ texto: "Reintentar", onPress: carga.reintentar }}
              />
            )}
          </>
        ) : (
          <FichaCargando />
        )}
      </Pantalla>
    );
  }

  const { rifa, rifador, siguiendo, guardada, boleto, cuantos, video, preguntas } = datos;
  const abiertas = rifa.estado === "en_venta" && ventasAbiertas(rifa.cierreVentas, new Date());
  const enCabecera = scrollY > ALTO_GALERIA - 72;

  const alternarGuardar = async () => {
    const nueva = !guardada;
    const poner = (si: boolean) => carga.actualizar((d) => ({ ...d, guardada: si }));
    poner(nueva);
    try {
      await repo.guardarRifa(rifa.id, nueva);
    } catch {
      poner(!nueva);
      avisar(t("No pudimos guardar el cambio. Inténtalo de nuevo."), "falla");
    }
  };

  const alternarSeguir = async () => {
    const nuevo = !siguiendo;
    carga.actualizar((d) => ({ ...d, siguiendo: nuevo }));
    try {
      await repo.seguir(rifador.id, nuevo);
    } catch {
      carga.actualizar((d) => ({ ...d, siguiendo: !nuevo }));
      avisar("No pudimos guardar el cambio. Inténtalo de nuevo.", "falla");
    }
  };

  const { vendidos } = rifa;
  const libres = disponiblesDe(rifa);
  const pct = porcentaje(vendidos, rifa.cantidadBoletos);
  const autorizacion = autorizacionDe(rifa);
  const sorteada = Date.parse(rifa.fechaSorteo) < ahora;
  /* Lo que ya se sabe de su boleto manda sobre la fecha. */
  const deTuBoleto =
    boleto?.estado === "ganador"
      ? "Este boleto ganó"
      : boleto?.estado === "no_ganador"
        ? cuantos > 1
          ? "Esta vez no ganaste"
          : "Este boleto no ganó"
        : sorteada
          ? "Confirmando el resultado"
          : "Sorteo pendiente";
  const combo = esCombo(rifa) ? cuantosPremios(rifa) : 0;
  /* Si quedan menos que el mínimo, se venden sueltos. */
  const minimo = minimoDe(rifa, libres);
  const local = abiertas && rifa.lugar !== undefined && rifa.lugar.tipo !== "pais";
  /* Desde la ciudad que está viendo no se puede comprar. Lo que vale es dónde está al pagar. */
  const fuera = local && rifa.lugar !== undefined && ciudad !== null && ciudad.origen !== "elegida" && seCompraDesde(rifa.lugar, ciudad.municipio) === false;
  const losas = abiertas ? (
    <View style={{ flexDirection: "row", gap: 10 }}>
      <Losa tono="negro" rotulo="Boleto" valor={pesos(rifa.precioBoleto, rifa.moneda)} detalle={`${miles(rifa.cantidadBoletos)} boletos`} />
      <Losa
        tono="menta"
        rotulo="Sortea el"
        valor={diaMes(rifa.fechaSorteo)}
        detalle={`${hora(rifa.fechaSorteo)} · faltan ${faltan(new Date(), rifa.fechaSorteo)}`}
        etiqueta={`Sortea el ${fecha(rifa.fechaSorteo)} a las ${hora(rifa.fechaSorteo)}. Faltan ${faltan(new Date(), rifa.fechaSorteo)}`}
      />
    </View>
  ) : null;
  const responder = preguntas.find((p) => p.respuesta) ?? preguntas[0];

  return (
    <Pantalla sinZonaInferior testID="c2">
      <View style={{ flex: 1 }}>
      <ScrollView
        onScroll={(e: NativeSyntheticEvent<NativeScrollEvent>) => setScrollY(e.nativeEvent.contentOffset.y)}
        scrollEventThrottle={32}
        refreshControl={<RefreshControl refreshing={carga.actualizando} onRefresh={() => void carga.recargar()} />}
        contentContainerStyle={{ paddingBottom: hueco + espacio[6] }}
      >
        <Galeria rifa={rifa} video={video} rifador={rifador} />

        <View style={{ paddingHorizontal: margen, paddingTop: espacio[5], gap: espacio[7] }}>
          <View style={{ gap: espacio[4] }}>
            <View style={{ gap: 6 }}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espacio[2], marginBottom: 4 }}>
                <Etiqueta tono={abiertas ? "activa" : "pendiente"}>{abiertas ? "En venta" : sorteada ? "Sorteada" : "Sorteo pendiente"}</Etiqueta>
                {combo ? (
                  <Etiqueta tono="exito" icono="regalo">
                    {`${combo} premios`}
                  </Etiqueta>
                ) : nivelDe(rifa) === "cinco" ? (
                  <Etiqueta tono="exito">5 garantías</Etiqueta>
                ) : null}
              </View>
              <Texto nivel="h1" style={{ fontSize: 30, lineHeight: 34 }}>
                {rifa.nombre}
              </Texto>
              <FilaRifador rifador={rifador} onPress={() => router.push(`/rifador/${rifador.id}`)} />
              {/* Una rifa local que no es combo lo dice en su fila, más abajo: no se repite. */}
              {rifa.lugar && abiertas && (!local || combo) ? <LineaLugar lugar={rifa.lugar} /> : null}
            </View>

            <EntradaEnVivo rifaId={rifa.id} />
            <CambioDeFecha rifa={rifa} />
            {combo ? (
              <>
                <BloqueCombo cantidad={combo} icono={<IconoLugar nombre="corona" tamano={24} tinta={color.protagonista} />} />
                <View style={{ gap: espacio[3], marginTop: espacio[4] }}>
                  <Texto nivel="h2" accessibilityRole="header">{`Los ${combo} premios`}</Texto>
                  <TarjetaPremios premios={rifa.premios ?? []} />
                </View>
              </>
            ) : null}

            {boleto ? (
              <Pressable onPress={() => router.push(`/boleto/${boleto.id}`)} accessibilityRole="button" accessibilityLabel={`Tu boleto ${boleto.numero}, ${deTuBoleto.toLowerCase()}. Ver boleto`}>
                <Bloque tono="negro" style={{ gap: 2 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                    <View style={{ gap: 2 }}>
                      <Texto nivel="pieFuerte">{cuantos > 1 ? `Tienes ${cuantos} boletos` : "Tu boleto"}</Texto>
                      <Texto style={{ ...mono, fontSize: 52, lineHeight: 56, letterSpacing: -2.3 }}>{boleto.numero}</Texto>
                      <Texto nivel="pieFuerte">{deTuBoleto}</Texto>
                    </View>
                    <Icono nombre="adelante" tamano={24} color={color.lienzo} />
                  </View>
                </Bloque>
              </Pressable>
            ) : null}

            {sinVivo || carga.estado === "error" ? <Aviso>Los boletos disponibles pueden no estar actualizados. Reconectando…</Aviso> : null}

            {combo ? null : losas}
            {(rifa.compraMinima ?? 1) > 1 && minimo > 1 && abiertas ? <FilaMinimo rifa={rifa} /> : null}
            {local && !combo && rifa.lugar ? <FilaLugar lugar={rifa.lugar} ciudad={ciudad} /> : null}
            <TarjetaValor rifa={rifa} libres={libres} pct={pct} rotulo={combo ? "Suman" : "Valor del premio"} abiertas={abiertas} />
            {combo ? losas : null}
          </View>

          <AsiSaleElGanador rifa={rifa} cierre={abiertas} />

          <RegalosDeLaRifa rifaId={rifa.id} />

          <Seccion titulo={nivelDe(rifa) === "cinco" ? "5 garantías" : "Garantías"} accion={{ texto: "Ver comprobantes", onPress: () => router.push(`/rifa/${rifa.id}/garantias`) }}>
            <Grupo>
              {garantiasDe(rifa, rifador)
                .filter((g) => g.cumplida)
                .map((g, i, todas) => {
                  /* El respaldo de Clover tiene su página: qué cubre y su número. */
                  const respaldo = g.tipo === "poliza" ? rifa.garantias.respaldo : undefined;
                  return (
                    <Fila
                      key={g.tipo}
                      izquierda={<CajaIcono icono={g.icono} />}
                      titulo={g.titulo}
                      detalle={g.corto}
                      linea={i < todas.length - 1}
                      derecha={respaldo ? undefined : <Icono nombre="check" tamano={24} color={color.protagonista} />}
                      sinFlecha={!respaldo}
                      onPress={() => router.push(respaldo ? `/respaldo/${respaldo}` : `/rifa/${rifa.id}/garantias`)}
                    />
                  );
                })}
            </Grupo>
            {autorizacion ? null : <Aviso>{FRASE_SIN_AUTORIZACION}</Aviso>}
          </Seccion>

          {combo ? null : (
            <Seccion titulo="El premio">
              <SinTraducir>
                <Texto tono="2">{rifa.descripcion}</Texto>
              </SinTraducir>
              <Datos
                pares={[
                  rifa.loteria ? { rotulo: "Lotería", valor: rifa.loteria } : { rotulo: "Sorteo", valor: "Número aleatorio" },
                  { rotulo: "Fecha", valor: `${fecha(rifa.fechaSorteo)} · ${hora(rifa.fechaSorteo)}` },
                ]}
              />
            </Seccion>
          )}

          <TarjetaRifador rifador={rifador} siguiendo={siguiendo} onSeguir={() => void alternarSeguir()} />

          <Seccion titulo="Reglas" accion={{ texto: "Reglamento", onPress: () => setReglamento(true) }}>
            <Grupo>
              {rifa.reglasTituladas?.map((r) => (
                <Desplegable key={r.titulo} titulo={r.titulo} abiertoInicial>
                  {r.texto}
                </Desplegable>
              ))}
              {minimo > 1 ? (
                <>
                  <Desplegable titulo="Cuántos boletos puedo comprar" abiertoInicial>
                    {pegarPesos(`Desde ${minimo} en cada compra. Todos cuestan ${pesos(rifa.precioBoleto, rifa.moneda)}, compres los que compres.`)}
                  </Desplegable>
                  <Desplegable titulo="Qué opciones tengo de ganar" abiertoInicial>
                    {`Con ${minimo} boletos juegas con ${minimo} números de ${miles(rifa.cantidadBoletos)}. Todos los números tienen la misma opción.`}
                  </Desplegable>
                </>
              ) : null}
              <Desplegable titulo="Cómo se elige al ganador" abiertoInicial={!combo && minimo === 1}>
                {rifa.loteria
                  ? `Con el premio mayor de la ${nombreLoteria(rifa.loteria)} del ${fecha(rifa.fechaSorteo)}. El resultado se publica en la app con su evidencia oficial.`
                  : `Con un número al azar que se pide en vivo el ${fecha(rifa.fechaSorteo)}. El resultado se publica en la app.`}
              </Desplegable>
              {/* En un combo ya lo dicen sus reglas. */}
              {rifa.reglasTituladas?.length ? null : (
                <>
                  <Desplegable titulo="Si el número ganador no se vendió">Se sortea de nuevo entre los vendidos, con el siguiente sorteo de la misma lotería.</Desplegable>
                  <Desplegable titulo="Cómo se entrega el premio" ultimo>
                    Si ganas, verificamos tu identidad y coordinamos la entrega con el rifador. Al recibirlo firmas un acta.
                  </Desplegable>
                </>
              )}
            </Grupo>
          </Seccion>

          <Seccion
            titulo="Preguntas"
            accion={preguntas.length > 0 ? { texto: preguntas.length === 1 ? "Ver la pregunta" : `Ver las ${miles(preguntas.length)}`, onPress: () => router.push(`/rifa/${rifa.id}/preguntas`) } : undefined}
          >
            {responder ? (
              <SinTraducir>
                <Tarjeta style={{ gap: espacio[2] }}>
                  <Texto nivel="cuerpoFuerte">{responder.texto}</Texto>
                  {responder.respuesta ? (
                    <Texto nivel="pie" tono="2">
                      {responder.respuesta.texto}
                    </Texto>
                  ) : null}
                </Tarjeta>
              </SinTraducir>
            ) : (
              <Texto tono="2">Todavía no hay preguntas. Puedes hacer la primera.</Texto>
            )}
            <Boton variante="secundario" icono="preguntar" bloque onPress={() => router.push(`/rifa/${rifa.id}/preguntas`)}>
              Hacer una pregunta
            </Boton>
            <Grupo>
              <Fila icono="asistente" titulo="Asistente de Clover" detalle="Inteligencia artificial. Te explica las reglas." onPress={() => router.push("/asistente")} linea={false} />
            </Grupo>
          </Seccion>

          <Enlace centrado onPress={() => router.push(`/reportar?tipo=rifa&id=${rifa.id}`)}>
            Reportar esta rifa
          </Enlace>
          <LineaResponsable />
        </View>
      </ScrollView>

      {/* Los botones van sobre la foto; al pasarla, la cabecera de vidrio con el nombre. */}
      <View pointerEvents="box-none" style={{ position: "absolute", top: 0, left: 0, right: 0 }}>
        {enCabecera ? (
          <Vidrio modo="claro" forma="barra">
            <Cabecera
              titulo={rifa.nombre}
              onAtras={() => volverAtras()}
              transparente={false}
              acciones={<AccionesFicha rifa={rifa} guardada={guardada} onGuardar={() => void alternarGuardar()} />}
            />
          </Vidrio>
        ) : (
          <Cabecera transparente onAtras={() => volverAtras()} acciones={<AccionesFicha sobreFoto rifa={rifa} guardada={guardada} onGuardar={() => void alternarGuardar()} />} />
        )}
      </View>
      </View>

      {abiertas && control?.pausa ? (
        <DockPausa hasta={control.pausa.hasta} />
      ) : abiertas && control?.estado === "autoexclusion" ? (
        <DockPausa excluida />
      ) : abiertas && !vendeEnSuPais ? (
        <DockOtroPais />
      ) : fuera && rifa.lugar && ciudad ? (
        <DockFuera lugar={rifa.lugar} ciudad={ciudad} />
      ) : abiertas ? (
        <Dock total={minimo > 1 ? `Desde ${pesos(rifa.pagoMinimo ?? minimo * rifa.precioBoleto, rifa.moneda)}` : `${miles(libres)} disponibles`} detalle={minimo > 1 ? `${minimo} boletos de ${pesos(rifa.precioBoleto, rifa.moneda)}` : `${textoPorcentaje(vendidos, rifa.cantidadBoletos)} vendido`}>
          <Boton variante="compra" iconoFinal={minimo > 1 ? undefined : "adelante"} onPress={() => router.push(`/numeros/${rifa.id}`)}>
            {combo && rifa.cantidadBoletos > 1000 ? "Elegir número" : "Elegir números"}
          </Boton>
        </Dock>
      ) : (
        <Dock>
          {boleto ? (
            <Boton onPress={() => router.push(`/boleto/${boleto.id}`)}>Ver mi boleto</Boton>
          ) : (
            <Boton onPress={() => router.navigate(`/rifas?categoria=${encodeURIComponent(rifa.categoria)}`)}>Ver rifas parecidas</Boton>
          )}
        </Dock>
      )}

      <Hoja visible={reglamento} onCerrar={() => setReglamento(false)} titulo="Reglamento completo" acciones={<Boton bloque onPress={() => setReglamento(false)}>Entendido</Boton>}>
        {rifa.reglas.map((r, i) => (
          <View key={i} style={{ flexDirection: "row", gap: espacio[3] }}>
            <Texto nivel="dato" tono="2">{`${i + 1}.`}</Texto>
            <SinTraducir>
              <Texto style={{ flex: 1 }}>{r}</Texto>
            </SinTraducir>
          </View>
        ))}
      </Hoja>
    </Pantalla>
  );
}

/* ---------- Piezas ---------- */

function AccionesFicha({ rifa, guardada, onGuardar, sobreFoto }: { rifa: Rifa; guardada: boolean; onGuardar: () => void; sobreFoto?: boolean }) {
  const variante = sobreFoto ? "sobre-video" : "relleno";
  return (
    <>
      <BotonIcono variante={variante} icono="compartir" etiqueta="Compartir" onPress={() => void compartirRifa(rifa)} />
      <BotonIcono variante={variante} icono="guardar" etiqueta={guardada ? "Guardada. Quitar de guardadas" : "Guardar"} activo={guardada} onPress={onGuardar} />
    </>
  );
}

function FilaRifador({ rifador, onPress }: { rifador: Rifador; onPress: () => void }) {
  const { t } = useIdioma();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={14}
      accessibilityRole="button"
      accessibilityLabel={`${rifador.nombre}${rifador.verificado ? `, ${t("verificado")}` : ""}. ${t("Ver perfil")}`}
      style={{ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" }}
    >
      {rifador.verificado ? <InsigniaVerificado tamano={20} decorativo /> : null}
      <Texto nivel="pieFuerte" tono="verde" style={{ fontSize: 15, flexShrink: 1 }}>
        {rifador.nombre}
      </Texto>
    </Pressable>
  );
}

/** Cuánto vale lo que se rifa y cómo va la venta. */
function TarjetaValor({ rifa, libres, pct, rotulo, abiertas }: { rifa: Rifa; libres: number; pct: number; rotulo: string; abiertas: boolean }) {
  const tema = useTema();
  const { t } = useIdioma();
  const izquierda = `${miles(rifa.vendidos)} vendidos${abiertas && rifa.reservados > 0 ? ` · ${miles(rifa.reservados)} en reserva` : ""}`;
  const derecha = abiertas ? `${miles(libres)} disponibles` : "Ventas cerradas";
  const vendido = textoPorcentaje(rifa.vendidos, rifa.cantidadBoletos);
  return (
    <Tarjeta style={{ gap: espacio[3] }}>
      <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: espacio[3] }}>
        <View accessible accessibilityLabel={`${t(rotulo)} ${t(pesos(rifa.valorPremio, rifa.moneda))}`} style={{ flexShrink: 1 }}>
          <Texto nivel="rotulo" tono="2">
            {rotulo}
          </Texto>
          <Texto nivel="h3">{pesos(rifa.valorPremio, rifa.moneda)}</Texto>
        </View>
        <Texto importantForAccessibility="no" style={{ ...mono, ...(pct === 0 && rifa.vendidos > 0 ? { fontSize: 17, lineHeight: 22, letterSpacing: -0.3 } : { fontSize: 24, lineHeight: 28, letterSpacing: -0.7 }) }}>
          {vendido}
        </Texto>
      </View>
      <View accessible accessibilityRole="progressbar" accessibilityLabel={`${t(`${vendido} vendido`)}. ${t(izquierda)}, ${t(derecha)}`} accessibilityValue={{ min: 0, max: 100, now: pct }} style={{ gap: espacio[2] }}>
        <View style={{ height: 6, borderRadius: 3, backgroundColor: tema.borde }}>
          <View testID="avance" style={{ height: 6, borderRadius: 3, backgroundColor: color.protagonista, width: `${anchoAvance(rifa.vendidos, rifa.cantidadBoletos)}%` }} />
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: espacio[3] }}>
          <Texto nivel="datoPie">{izquierda}</Texto>
          <Texto nivel="datoPie">{derecha}</Texto>
        </View>
      </View>
    </Tarjeta>
  );
}

/** Dato grande en su bloque de color: precio y fecha, lo primero que se busca. */
function Losa({ tono, rotulo, valor, detalle, etiqueta }: { tono: "negro" | "menta"; rotulo: string; valor: string; detalle: string; etiqueta?: string }) {
  const { t } = useIdioma();
  const { moneda, cifra } = partirMoneda(t(valor));
  return (
    <Bloque tono={tono} style={{ flex: 1, padding: espacio[4], gap: 2 }} accessible accessibilityLabel={etiqueta ? t(etiqueta) : `${t(rotulo)}, ${t(valor)}. ${t(detalle)}`}>
      <Texto nivel="pieFuerte">{rotulo}</Texto>
      <Texto numberOfLines={1} adjustsFontSizeToFit style={{ ...mono, fontSize: 28, lineHeight: 34, letterSpacing: -1, ...(tono === "negro" ? { color: color.protagonista } : null) }}>
        {moneda ? <Texto style={{ ...mono, fontSize: 14, letterSpacing: 0, ...(tono === "negro" ? { color: color.protagonista } : null) }}>{`${moneda} `}</Texto> : null}
        {cifra}
      </Texto>
      <Texto nivel="datoPie" tono="2">
        {detalle}
      </Texto>
    </Bloque>
  );
}

/** Fotos del rifador a sangre. Sin fotos, el marcador de Clover: nunca una foto de archivo. Al tocarlas se abren en grande. */
function Galeria({ rifa, video, rifador }: { rifa: Rifa; video: VideoFicha | null; rifador: Rifador }) {
  const ventana = useWindowDimensions();
  const zonas = useSafeAreaInsets();
  /** Con qué página está abierto el visor; `null` si está cerrado. */
  const [abierto, setAbierto] = useState<number | null>(null);
  const [anchoMedido, setAncho] = useState(0);
  const width = anchoMedido || ventana.width;
  const [pagina, setPagina] = useState(0);
  const combo = esCombo(rifa);
  /* En un combo, primero el mosaico y luego las fotos de cada premio. */
  const deLaRifa: (string | undefined)[] = rifa.fotos?.length ? rifa.fotos : [rifa.portada];
  const clave = deLaRifa[0] ? undefined : dibujoDe(rifa.nombre);
  const paginas: { clave: string; nodo: ReactNode; etiqueta: string; imagen?: string }[] = combo
    ? [
        { clave: "mosaico", nodo: <MosaicoCombo rifa={rifa} />, etiqueta: `Los premios de ${rifa.nombre}` },
        ...(rifa.premios ?? []).flatMap((p) => (p.fotos?.length ? p.fotos : p.portada ? [p.portada] : []).map((f) => ({ clave: f, imagen: f, etiqueta: `Foto de ${p.nombre}`, nodo: <FotoDePremio premio={{ nombre: p.nombre, portada: f }} alt={`Foto de ${p.nombre}`} /> }))),
      ]
    : clave
      ? [{ clave, nodo: <DibujoPremio clave={clave} />, etiqueta: rifa.nombre }]
      : deLaRifa.map((f, i, todas) => ({
          clave: `${i}`,
          etiqueta: f ? `Foto ${i + 1} de ${todas.length} de ${rifa.nombre}` : `${rifa.nombre}, sin fotos todavía`,
          ...(f ? { imagen: f } : {}),
          nodo: <FotoPremio imagen={f} alt={f ? `Foto ${i + 1} de ${todas.length} de ${rifa.nombre}` : `${rifa.nombre}, sin fotos todavía`} categoria={dibujoCategoria(rifa)} style={{ width, height: ALTO_GALERIA, aspectRatio: undefined, borderRadius: 0 }} />,
        }));
  const delVideo: MedioVisor[] = video
    ? [{ clave: "video", etiqueta: `Video de la rifa ${rifa.nombre}, de ${rifador.nombre}`, nodo: (visible) => <VideoEnGrande video={video} visible={visible} etiqueta={`Video de la rifa ${rifa.nombre}, de ${rifador.nombre}`} /> }]
    : [];
  const medios: MedioVisor[] = [
    ...delVideo,
    ...paginas.map((p) => ({
      clave: p.clave,
      etiqueta: p.etiqueta,
      ...(p.imagen
        ? { imagen: p.imagen }
        : {
            nodo: () => (
              <View style={{ flex: 1, justifyContent: "center" }}>
                <View style={{ width: "100%", height: ALTO_GALERIA, overflow: "hidden" }}>{p.nodo}</View>
              </View>
            ),
          }),
    })),
  ];
  return (
    <View style={{ height: ALTO_GALERIA }} onLayout={(e) => setAncho(Math.round(e.nativeEvent.layout.width))}>
      <ScrollView
        horizontal
        pagingEnabled
        scrollEnabled={paginas.length > 1}
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setPagina(Math.round(e.nativeEvent.contentOffset.x / Math.max(1, width)))}
      >
        {paginas.map((p, i) => (
          <Pressable
            key={p.clave}
            onPress={() => setAbierto(delVideo.length + i)}
            accessibilityRole="imagebutton"
            accessibilityLabel={`Ver en grande: ${p.etiqueta}`}
            style={{ width, height: ALTO_GALERIA, overflow: "hidden" }}
          >
            {p.nodo}
          </Pressable>
        ))}
      </ScrollView>
      <View pointerEvents="box-none" style={{ position: "absolute", left: margen, right: margen, bottom: espacio[4], flexDirection: "row", justifyContent: "space-between" }}>
        {video ? (
          <Pressable onPress={() => setAbierto(0)} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Ver video, ${duracion(video.duracion)}`}>
            <Vidrio modo="oscuro" forma="pildora" style={ESTILO_PILDORA}>
              <Icono nombre="reproducir" tamano={16} color={color.lienzo} />
              <Texto nivel="pieFuerte" style={{ color: color.lienzo }}>
                Ver video
              </Texto>
            </Vidrio>
          </Pressable>
        ) : (
          <View />
        )}
        {paginas.length > 1 ? (
          <Vidrio modo="oscuro" forma="pildora" style={ESTILO_PILDORA}>
            <Texto nivel="pieFuerte" style={{ color: color.lienzo }} accessibilityLabel={`Foto ${pagina + 1} de ${paginas.length}`}>{`${pagina + 1} / ${paginas.length}`}</Texto>
          </Vidrio>
        ) : null}
      </View>
      <VisorMedios visible={abierto !== null} medios={medios} inicial={abierto ?? 0} onCerrar={() => setAbierto(null)} margenSuperior={zonas.top} margenInferior={zonas.bottom} />
    </View>
  );
}

const ESTILO_PILDORA = { height: 36, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14 } as const;

function TarjetaRifador({ rifador, siguiendo, onSeguir }: { rifador: Rifador; siguiendo: boolean; onSeguir: () => void }) {
  return (
    <Seccion titulo="Quién rifa">
      <Tarjeta style={{ gap: espacio[4] }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }}>
          <Avatar iniciales={rifador.iniciales} foto={rifador.foto} tamano={48} empresa />
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Texto nivel="cuerpoFuerte" numberOfLines={2} style={{ flexShrink: 1 }}>
                {rifador.nombre}
              </Texto>
              {rifador.verificado ? <InsigniaVerificado tamano={20} /> : null}
            </View>
            <Texto nivel="pie" tono="2">{`${rifador.ciudad} · En Clover desde ${rifador.enCloverDesde}`}</Texto>
          </View>
        </View>
        <Texto nivel="pie" tono="2">{`${miles(rifador.rifasRealizadas)} rifas realizadas · ${miles(rifador.premiosEntregados)} premios entregados · ${miles(rifador.seguidores)} seguidores`}</Texto>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Boton variante="secundario" compacto style={{ flex: 1 }} icono={siguiendo ? "siguiendo" : "seguir"} onPress={onSeguir} etiqueta={siguiendo ? `Siguiendo a ${rifador.nombre}. Dejar de seguir` : `Seguir a ${rifador.nombre}`}>
            {siguiendo ? "Siguiendo" : "Seguir"}
          </Boton>
          <Boton variante="suave" compacto style={{ flex: 1 }} onPress={() => router.push(`/rifador/${rifador.id}`)}>
            Ver perfil
          </Boton>
        </View>
      </Tarjeta>
    </Seccion>
  );
}

/** Regla que se abre para leerla. */
function Desplegable({ titulo, children, abiertoInicial, ultimo }: { titulo: string; children: string; abiertoInicial?: boolean; ultimo?: boolean }) {
  const tema = useTema();
  const { t } = useIdioma();
  const [abierto, setAbierto] = useState(Boolean(abiertoInicial));
  return (
    <View style={{ borderBottomWidth: ultimo ? 0 : 1, borderBottomColor: tema.borde }}>
      <Pressable
        onPress={() => setAbierto((a) => !a)}
        accessibilityRole="button"
        accessibilityLabel={t(titulo)}
        accessibilityState={{ expanded: abierto }}
        style={{ minHeight: 56, flexDirection: "row", alignItems: "center", gap: espacio[3] }}
      >
        <Texto nivel="cuerpoFuerte" style={{ flex: 1 }}>
          {titulo}
        </Texto>
        <Icono nombre={abierto ? "arriba" : "abajo"} tamano={20} color={tema.textoTerciario} />
      </Pressable>
      {abierto ? (
        <Texto nivel="pie" tono="2" style={{ paddingBottom: espacio[4] }}>
          {children}
        </Texto>
      ) : null}
    </View>
  );
}

function VideoEnGrande({ video, visible, etiqueta }: { video: VideoFicha; visible: boolean; etiqueta: string }) {
  const [pausado, setPausado] = useState(false);
  return (
    <Pressable style={{ flex: 1 }} onPress={() => setPausado(!pausado)} accessibilityRole="button" accessibilityLabel={pausado ? "Reproducir" : "Pausar"}>
      <VideoRifa fuente={video.fuente} activo={visible} pausado={pausado} duracion={video.duracion} etiqueta={etiqueta} nota={`Video del premio · ${duracion(video.duracion)}`} />
      {pausado ? (
        <View style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }]} pointerEvents="none">
          <Icono nombre="reproducir" tamano={48} color={color.lienzo} />
        </View>
      ) : null}
    </Pressable>
  );
}

function FichaCargando() {
  return (
    <View style={{ flex: 1 }} accessible accessibilityRole="progressbar" accessibilityLabel="Cargando la rifa">
      <Esqueleto alto={ALTO_GALERIA} style={{ borderRadius: 0 }} />
      <View style={{ padding: margen, gap: espacio[4] }}>
        <Esqueleto alto={24} ancho={88} />
        <Esqueleto alto={34} ancho="80%" />
        <Esqueleto alto={20} ancho="50%" />
        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Esqueleto alto={112} />
          </View>
          <View style={{ flex: 1 }}>
            <Esqueleto alto={112} />
          </View>
        </View>
        <Esqueleto alto={110} />
      </View>
      <View style={{ position: "absolute", top: 0, left: 0, right: 0 }}>
        <Cabecera transparente onAtras={() => volverAtras()} />
      </View>
    </View>
  );
}
