/**
 * C7 · Boleto. Confirmación mesurada y el boleto vertical (pág. 23) con el número con todas sus cifras.
 * Guardar (captura con react-native-view-shot + expo-media-library, con permiso) y Compartir (hoja del sistema).
 * Tras la primera compra, el Permiso previo de notificaciones. Sin gesto de volver: se sale con cerrar.
 */
import {
  cuantosPremios,
  esCombo,
  faltan,
  fecha,
  MEDIOS_PAGO,
  nivelDe,
  nombreLoteria,
  pesos,
  type BoletoConRifa,
  type Comprador,
  type Reserva,
} from "@clover/datos-compradores";
import { Boleto, CeldaNumero, useReducirMovimiento } from "@clover/ui-movil";
import * as Linking from "expo-linking";
import * as MediaLibrary from "expo-media-library";
import { router, useLocalSearchParams } from "expo-router";
import * as Sharing from "expo-sharing";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { Platform, Pressable, ScrollView, Share, useWindowDimensions, View } from "react-native";
import { captureRef } from "react-native-view-shot";
import { useDocumento } from "@/datos/documentos";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Boton, BotonIcono, Cabecera, CajaIcono, Desplazable, Dock, Enlace, Esqueleto, Estado, Fila, Grupo, Hoja, LineaResponsable, Pantalla, Texto, TituloGrande, useAtrasAndroid } from "@/locales";
import { PermisoNegado, usePermiso } from "@/permisos/permisos";
import { claro, color, espacio, margen } from "@/tema";
import { enlaceBoleto, QrEnlace } from "../compra2026/caso-piezas";
import { TarjetaPremios } from "../compra2026/combo";
import { copiarTexto } from "../f2/comun/componentes";
import { compra } from "./comun/compra";
import { listaConY, SimboloGirando } from "./comun/piezas";

interface DatosBoleto {
  reserva: Reserva;
  boletos: BoletoConRifa[];
  sesion: Comprador | null;
  /** Quién organiza la rifa. */
  rifador: string;
}

export default function C7Boleto() {
  const { reserva: reservaId } = useLocalSearchParams<{ reserva: string }>();
  const app = useApp();
  const carga = useCarga<DatosBoleto>(
    async (r) => {
      const reserva = await r.reserva(reservaId);
      const [todos, sesion, ficha] = await Promise.all([r.boletos(), r.sesion(), r.rifa(reserva.rifaId)]);
      const boletos = todos.filter((b) => b.rifa.id === reserva.rifaId && reserva.numeros.includes(b.boleto.numero));
      if (boletos.length === 0) throw new Error("Boleto sin generar");
      boletos.sort((a, b) => a.boleto.numero.localeCompare(b.boleto.numero));
      return { reserva, boletos, sesion, rifador: ficha.rifador.nombre };
    },
    [reservaId],
  );
  const ventana = useWindowDimensions();
  /* Ancho real del carrusel (en web la ventana incluye la barra de desplazamiento). */
  const [anchoMedido, setAncho] = useState(0);
  const width = anchoMedido || ventana.width;
  const [pagina, setPagina] = useState(0);
  const repo = useRepositorio();
  const abrirDocumento = useDocumento();
  const [hojaGuardar, setHojaGuardar] = useState(false);
  const [negado, setNegado] = useState(false);
  const [avisoNotificaciones, setAvisoNotificaciones] = useState(false);
  const carrusel = useRef<ComponentRef<typeof ScrollView>>(null);
  const reducir = useReducirMovimiento();
  const capturas = useRef<(ComponentRef<typeof View> | null)[]>([]);
  const fotos = usePermiso("guardarFotos");
  const notificaciones = usePermiso("notificaciones");

  /* La compra terminó: ya no hay reserva en curso. */
  useEffect(() => {
    if (carga.estado === "listo") compra.setEnCurso(null);
  }, [carga.estado]);

  /* Un segundo después del boleto, solo la primera vez y si los avisos no están activos. */
  useEffect(() => {
    if (carga.estado !== "listo" || app.notificacionesPreguntadas) return;
    if (notificaciones.estado === "desconocido" || notificaciones.estado === "concedido") return;
    const t = setTimeout(() => setAvisoNotificaciones(true), 1000);
    return () => clearTimeout(t);
  }, [carga.estado, app.notificacionesPreguntadas, notificaciones.estado]);

  const cerrar = () => {
    if (router.canDismiss()) router.dismissAll();
    else router.replace("/descubrir");
  };
  useAtrasAndroid(() => {
    cerrar();
    return true;
  });

  const datos = carga.estado === "listo" ? carga.datos : null;
  const actual = datos?.boletos[Math.min(pagina, datos.boletos.length - 1)];

  const capturar = async (): Promise<string> => {
    const vista = capturas.current[pagina];
    if (!vista) throw new Error("Sin boleto para capturar");
    return captureRef(vista as unknown as Parameters<typeof captureRef>[0], { format: "png", quality: 1, result: "tmpfile" });
  };

  const guardarImagen = async () => {
    setHojaGuardar(false);
    let estado = fotos.estado;
    if (estado !== "concedido" && Platform.OS !== "web") estado = await fotos.solicitar();
    if (estado === "negado" || estado === "bloqueado") {
      setNegado(true);
      return;
    }
    try {
      const uri = await capturar();
      await MediaLibrary.Asset.create(uri);
      app.avisar("Guardamos tu boleto.");
    } catch {
      app.avisar("No pudimos guardar el boleto. Inténtalo de nuevo.", "falla");
    }
  };

  const guardarArchivo = async (todos = false) => {
    setHojaGuardar(false);
    if (repo.modo === "api") {
      const referencia = compra.pago(reservaId)?.referencia;
      if (todos && referencia) return abrirDocumento(`/pagos/${encodeURIComponent(referencia)}/boletos.pdf`);
      return abrirDocumento(actual ? `/boletos/${encodeURIComponent(actual.boleto.id)}/comprobante.pdf` : undefined);
    }
    try {
      const uri = await capturar();
      if (!(await Sharing.isAvailableAsync())) throw new Error("Compartir no disponible");
      await Sharing.shareAsync(uri, { mimeType: "image/png", dialogTitle: "Guardar boleto", UTI: "public.png" });
    } catch {
      app.avisar("No pudimos guardar el boleto. Inténtalo de nuevo.", "falla");
    }
  };

  const compartir = async () => {
    if (!datos || !actual) return;
    const { rifa } = actual;
    const numeros = datos.boletos.map((b) => b.boleto.numero);
    const enlace = Linking.createURL(`/verificar/${actual.boleto.codigo}`);
    const texto =
      numeros.length === 1
        ? `Tengo el boleto ${numeros[0] ?? ""} de la rifa ${rifa.nombre}. Sorteo: ${fecha(rifa.fechaSorteo)}, ${nombreLoteria(rifa.loteria)}.`
        : `Tengo los boletos ${listaConY(numeros)} de la rifa ${rifa.nombre}. Sorteo: ${fecha(rifa.fechaSorteo)}, ${nombreLoteria(rifa.loteria)}.`;
    let imagen: string | undefined;
    try {
      imagen = await capturar();
    } catch {
      imagen = undefined;
    }
    try {
      await Share.share({ message: `${texto} ${enlace}`, url: imagen ?? enlace, title: rifa.nombre });
    } catch {
      /* La persona cerró la hoja. */
    }
  };

  const copiarCodigo = async (codigo: string) => {
    if (await copiarTexto(codigo)) app.avisar("Copiamos el código.");
  };

  const activarNotificaciones = async () => {
    app.marcarNotificacionesPreguntadas();
    setAvisoNotificaciones(false);
    await notificaciones.solicitar();
  };

  const irABoletos = () => {
    cerrar();
    router.navigate("/boletos");
  };
  const varios = (datos?.boletos.length ?? 1) > 1;

  return (
    <Pantalla sinZonaInferior testID="c7">
      <Cabecera
        iconoAtras="cerrar"
        etiquetaAtras="Cerrar"
        onAtras={cerrar}
        acciones={actual ? <BotonIcono variante="relleno" icono="descargar" etiqueta="Guardar boleto" onPress={() => setHojaGuardar(true)} /> : undefined}
      />
      {carga.estado === "cargando" ? (
        <View style={{ paddingHorizontal: margen, gap: espacio[5], paddingTop: espacio[4] }} accessible accessibilityRole="progressbar" accessibilityLabel="Generando tu boleto…">
          <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }}>
            <SimboloGirando tamano={32} />
            <Texto tono="2">Generando tu boleto…</Texto>
          </View>
          <Esqueleto alto={440} />
        </View>
      ) : carga.estado === "error" || !datos || !actual ? (
        <Desplazable>
          <TituloGrande detalle="Ya está a tu nombre.">Tu pago se aprobó</TituloGrande>
          <Estado icono="boleto" titulo="No pudimos mostrar el boleto" texto="Lo encuentras en Boletos." accion={{ texto: "Ir a Boletos", onPress: irABoletos }} />
        </Desplazable>
      ) : (
        <Desplazable contentContainerStyle={{ gap: espacio[5] }}>
          <View accessibilityLiveRegion="polite">
            <TituloGrande
              detalle={`${varios ? `Tus ${datos.boletos.length} boletos quedaron a tu nombre.` : "Tu boleto quedó a tu nombre."} Faltan ${faltan(new Date(), actual.rifa.fechaSorteo)}.`}
            >
              {esCombo(actual.rifa) ? `Ya juegas por los ${cuantosPremios(actual.rifa)}` : varios ? `Ya juegas con ${datos.boletos.length}` : "Ya estás jugando"}
            </TituloGrande>
          </View>

          <View style={{ marginHorizontal: -margen }} onLayout={(e) => setAncho(Math.round(e.nativeEvent.layout.width))}>
            <ScrollView
              ref={carrusel}
              horizontal
              pagingEnabled
              scrollEnabled={varios}
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={(e) => setPagina(Math.round(e.nativeEvent.contentOffset.x / Math.max(1, width)))}
            >
              {datos.boletos.map((b, i) => (
                <View key={b.boleto.id} style={{ width, paddingHorizontal: margen, paddingBottom: espacio[6] }}>
                  <Pressable onLongPress={() => setHojaGuardar(true)} delayLongPress={400} accessible={false}>
                    <View
                      ref={(v) => {
                        capturas.current[i] = v;
                      }}
                      collapsable={false}
                      style={{ backgroundColor: claro.pagina }}
                    >
                      <Boleto
                        rifa={b.rifa.nombre}
                        numero={b.boleto.numero}
                        codigo={b.boleto.codigo}
                        rifador={datos.rifador}
                        nivel={nivelDe(b.rifa)}
                        sorteo={fecha(b.rifa.fechaSorteo)}
                        loteria={nombreLoteria(b.rifa.loteria)}
                        valor={pesos(b.boleto.valor, b.boleto.moneda)}
                        titular={b.boleto.titular}
                        qr={<QrEnlace enlace={enlaceBoleto(b.boleto)} lado={96} blanco={0} etiqueta={`Código QR del boleto ${b.boleto.numero}`} />}
                        alCopiar={() => void copiarCodigo(b.boleto.codigo)}
                      />
                    </View>
                  </Pressable>
                </View>
              ))}
            </ScrollView>
            {varios ? (
              <View style={{ alignItems: "center", gap: espacio[2] }} accessible accessibilityLabel={`Boleto ${pagina + 1} de ${datos.boletos.length}`}>
                <View style={{ flexDirection: "row", gap: 6 }}>
                  {datos.boletos.map((b, i) => (
                    <View key={b.boleto.id} style={{ width: i === pagina ? 22 : 7, height: 7, borderRadius: 4, backgroundColor: i === pagina ? color.estructura : claro.bordeControl }} />
                  ))}
                </View>
              </View>
            ) : null}
            <Texto nivel="pie" tono="2" alineacion="center">
              {[varios ? `Boleto ${pagina + 1} de ${datos.boletos.length}` : null, actual.boleto.titular, pesos(actual.boleto.valor, actual.boleto.moneda)].filter(Boolean).join(" · ")}
            </Texto>
          </View>

          {esCombo(actual.rifa) ? (
            <View style={{ gap: espacio[3] }}>
              <Texto nivel="h2" accessibilityRole="header">
                Lo que te llevas si sale
              </Texto>
              <TarjetaPremios premios={actual.rifa.premios ?? []} />
            </View>
          ) : null}
          {varios ? (
            <View style={{ gap: espacio[3] }}>
              <Texto nivel="h2" accessibilityRole="header">
                {datos.boletos.length === 2 ? "El otro" : `Los otros ${datos.boletos.length - 1}`}
              </Texto>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 9 }}>
                {datos.boletos.map((b, i) =>
                  b === actual ? null : (
                    <View key={b.boleto.id} style={{ flexBasis: "47%", flexGrow: 1, maxWidth: "50%" }}>
                      <CeldaNumero
                        reducir={reducir}
                        numero={b.boleto.numero}
                        estado="tuyo"
                        etiqueta={`Ver el boleto ${b.boleto.numero}`}
                        onPress={() => {
                          setPagina(i);
                          carrusel.current?.scrollTo({ x: i * width, animated: !reducir });
                        }}
                      />
                    </View>
                  ),
                )}
              </View>
            </View>
          ) : null}

          <Texto nivel="pie" tono="2" alineacion="center">
            {textoPago(reservaId, datos)}
          </Texto>
          {notificaciones.estado !== "concedido" ? (
            <Enlace centrado onPress={() => setAvisoNotificaciones(true)}>
              Avísame el resultado
            </Enlace>
          ) : null}
          <LineaResponsable />
        </Desplazable>
      )}

      {actual ? (
        <Dock>
          <Boton icono="compartir" onPress={() => void compartir()}>
            Compartir
          </Boton>
          <Boton variante="secundario" etiqueta="Ver mis boletos" onPress={irABoletos}>
            Mis boletos
          </Boton>
        </Dock>
      ) : null}

      <Hoja visible={hojaGuardar} onCerrar={() => setHojaGuardar(false)} titulo="Guardar boleto">
        <Grupo>
          <Fila icono="imagen" titulo="Guardar imagen" onPress={() => void guardarImagen()} />
          <Fila icono="documento" titulo="Guardar PDF" onPress={() => void guardarArchivo()} linea={varios} />
          {varios && (repo.modo !== "api" || compra.pago(reservaId)?.referencia) ? <Fila icono="documento" titulo="Guardar todos en un PDF" onPress={() => void guardarArchivo(true)} linea={false} /> : null}
        </Grupo>
      </Hoja>

      <Hoja visible={negado} onCerrar={() => setNegado(false)} titulo="Permite el acceso a tus fotos">
        <PermisoNegado forma="fotos" texto="Para guardar tu boleto, permite el acceso a tus fotos en los ajustes del teléfono." />
      </Hoja>

      {/* Se pregunta aquí antes del diálogo del sistema, que solo sale una vez. */}
      <Hoja
        visible={avisoNotificaciones}
        onCerrar={() => {
          app.marcarNotificacionesPreguntadas();
          setAvisoNotificaciones(false);
        }}
        titulo="¿Te avisamos del sorteo?"
        acciones={
          <View style={{ gap: espacio[2] }}>
            <Boton bloque onPress={() => void activarNotificaciones()}>
              Activar notificaciones
            </Boton>
            <Boton
              variante="texto"
              bloque
              onPress={() => {
                app.marcarNotificacionesPreguntadas();
                setAvisoNotificaciones(false);
              }}
            >
              Ahora no
            </Boton>
          </View>
        }
      >
        <View style={{ flexDirection: "row", gap: 14, alignItems: "center" }}>
          <CajaIcono icono="notificaciones" />
          <Texto tono="2" style={{ flex: 1 }}>
            Cuando se acerque el sorteo, cuando salga el resultado y si hay novedades de tus rifas. Nada más.
          </Texto>
        </View>
      </Hoja>
    </Pantalla>
  );
}

/** «Pagaste $ 80.000 con PSE el 30/11/2026. Te enviamos el comprobante a laura@ejemplo.com.» */
function textoPago(reservaId: string, datos: DatosBoleto): string {
  const pago = compra.pago(reservaId);
  const total = pesos(datos.reserva.total, datos.reserva.moneda);
  const cuando = fecha(datos.boletos[0]?.boleto.compradoEn ?? new Date());
  const con = pago ? ` con ${MEDIOS_PAGO[pago.medio]}` : "";
  const correo = datos.sesion?.correo ? ` Te enviamos el comprobante a ${datos.sesion.correo}.` : "";
  return `Pagaste ${total}${con} el ${cuando}.${correo}`;
}
