/**
 * C7 · Boleto. Confirmación mesurada y el boleto vertical (pág. 23) con el número con todas sus cifras.
 * Guardar (captura con react-native-view-shot + expo-media-library, con permiso) y Compartir (hoja del sistema).
 * Tras la primera compra, el Permiso previo de notificaciones. Sin gesto de volver: se sale con cerrar.
 */
import {
  fecha,
  fechaHora,
  MEDIOS_PAGO,
  nombreLoteria,
  pesos,
  type BoletoConRifa,
  type Comprador,
  type Reserva,
} from "@clover/datos-compradores";
import * as Linking from "expo-linking";
import * as MediaLibrary from "expo-media-library";
import { router, useLocalSearchParams } from "expo-router";
import * as Sharing from "expo-sharing";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { Platform, Pressable, ScrollView, Share, useWindowDimensions, View } from "react-native";
import { captureRef } from "react-native-view-shot";
import { configuracion, TEXTOS } from "@/config";
import { useCarga } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Boleto, Boton, Cabecera, Esqueleto, Estado, Fila, Hoja, LineaResponsable, Pantalla, Texto, useAtrasAndroid } from "@/locales";
import { PermisoNegado, usePermiso } from "@/permisos/permisos";
import { color, espacio, margen } from "@/tema";
import { compra } from "./comun/compra";
import { IconoEnContenedor, listaConY, SimboloGirando } from "./comun/piezas";

interface DatosBoleto {
  reserva: Reserva;
  boletos: BoletoConRifa[];
  sesion: Comprador | null;
}

export default function C7Boleto() {
  const { reserva: reservaId } = useLocalSearchParams<{ reserva: string }>();
  const app = useApp();
  const carga = useCarga<DatosBoleto>(
    async (r) => {
      const reserva = await r.reserva(reservaId);
      const [todos, sesion] = await Promise.all([r.boletos(), r.sesion()]);
      const boletos = todos.filter((b) => b.rifa.id === reserva.rifaId && reserva.numeros.includes(b.boleto.numero));
      if (boletos.length === 0) throw new Error("Boleto sin generar");
      boletos.sort((a, b) => a.boleto.numero.localeCompare(b.boleto.numero));
      return { reserva, boletos, sesion };
    },
    [reservaId],
  );
  const ventana = useWindowDimensions();
  /* Ancho real del carrusel (en web la ventana incluye la barra de desplazamiento). */
  const [anchoMedido, setAncho] = useState(0);
  const width = anchoMedido || ventana.width;
  const [pagina, setPagina] = useState(0);
  const [hojaGuardar, setHojaGuardar] = useState(false);
  const [negado, setNegado] = useState(false);
  const [avisoNotificaciones, setAvisoNotificaciones] = useState(false);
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

  const ensayo = configuracion.ensayo;
  const datos = carga.estado === "listo" ? carga.datos : null;
  const actual = datos?.boletos[Math.min(pagina, datos.boletos.length - 1)];
  const codigoDe = (c: string) => (ensayo ? `ENSAYO-${c}` : c);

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
      app.avisar("No pudimos guardar el boleto. Inténtalo de nuevo.");
    }
  };

  const guardarArchivo = async () => {
    setHojaGuardar(false);
    try {
      const uri = await capturar();
      if (!(await Sharing.isAvailableAsync())) throw new Error("Compartir no disponible");
      await Sharing.shareAsync(uri, { mimeType: "image/png", dialogTitle: "Guardar boleto", UTI: "public.png" });
    } catch {
      app.avisar("No pudimos guardar el boleto. Inténtalo de nuevo.");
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

  const activarNotificaciones = async () => {
    app.marcarNotificacionesPreguntadas();
    setAvisoNotificaciones(false);
    await notificaciones.solicitar();
  };

  return (
    <Pantalla testID="c7">
      <Cabecera titulo="Tu boleto" iconoAtras="cerrar" etiquetaAtras="Cerrar" onAtras={cerrar} />
      {carga.estado === "cargando" ? (
        <View style={{ flex: 1, paddingHorizontal: margen, gap: espacio[5], paddingTop: espacio[4] }} accessible accessibilityRole="progressbar" accessibilityLabel="Generando tu boleto…">
          <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }}>
            <SimboloGirando tamano={32} />
            <Texto tono="2">Generando tu boleto…</Texto>
          </View>
          <View>
            <Esqueleto alto={320} style={{ backgroundColor: color.neutro[800], borderTopLeftRadius: 16, borderRadius: 0 }} />
            <Esqueleto alto={248} style={{ backgroundColor: color.neutro[50], borderBottomLeftRadius: 16, borderBottomRightRadius: 16, borderRadius: 0 }} />
          </View>
        </View>
      ) : carga.estado === "error" || !datos || !actual ? (
        <ScrollView contentContainerStyle={{ paddingHorizontal: margen, paddingTop: espacio[4], gap: espacio[3] }}>
          <IconoEnContenedor icono="verificado" tono="verde" />
          <Texto nivel="h3">{ensayo ? "Compra de ensayo confirmada" : "Compra confirmada"}</Texto>
          <Estado
            icono="alerta"
            titulo="Tu pago se aprobó, pero no pudimos mostrar el boleto."
            texto="Ya está a tu nombre y lo encuentras en Boletos."
            accion={{
              texto: "Ir a Boletos",
              onPress: () => {
                cerrar();
                router.navigate("/boletos");
              },
            }}
          />
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: espacio[6], gap: espacio[5] }}>
          {/* Confirmación mesurada */}
          <View style={{ paddingHorizontal: margen, gap: espacio[2] }} accessibilityLiveRegion="polite">
            <IconoEnContenedor icono="verificado" tono="verde" />
            <Texto nivel="h3" accessibilityRole="header" style={{ marginTop: espacio[2] }}>
              {ensayo ? "Compra de ensayo confirmada" : "Compra confirmada"}
            </Texto>
            <Texto>
              {datos.boletos.length === 1
                ? `Tu boleto ${actual.boleto.numero} ya está a tu nombre. El sorteo es el ${fecha(actual.rifa.fechaSorteo)} con la ${nombreLoteria(actual.rifa.loteria)}.`
                : `Tus ${datos.boletos.length} boletos ya están a tu nombre: ${listaConY(datos.boletos.map((b) => b.boleto.numero))}.`}
            </Texto>
            <Texto nivel="pie" tono="2">
              {ensayo ? "No se hizo ningún cobro." : textoPago(reservaId, datos)}
            </Texto>
          </View>

          {/* Boleto (o carrusel si son varios) */}
          <View onLayout={(e) => setAncho(Math.round(e.nativeEvent.layout.width))}>
            <ScrollView
              horizontal
              pagingEnabled
              scrollEnabled={datos.boletos.length > 1}
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={(e) => setPagina(Math.round(e.nativeEvent.contentOffset.x / Math.max(1, width)))}
            >
              {datos.boletos.map((b, i) => (
                <View key={b.boleto.id} style={{ width, paddingHorizontal: margen }}>
                  <Pressable onLongPress={() => setHojaGuardar(true)} delayLongPress={400} accessible={false}>
                    <View
                      ref={(v) => {
                        capturas.current[i] = v;
                      }}
                      collapsable={false}
                      style={{ backgroundColor: color.papel, paddingVertical: espacio[1] }}
                    >
                      <Boleto
                        rifa={b.rifa.nombre}
                        numero={b.boleto.numero}
                        codigo={codigoDe(b.boleto.codigo)}
                        rotulo={ensayo ? "BOLETO DE ENSAYO" : "BOLETO DIGITAL"}
                        legal={TEXTOS.responsable}
                        datos={[
                          { rotulo: "SORTEO", valor: fechaHora(b.rifa.fechaSorteo) },
                          { rotulo: "LOTERÍA", valor: b.rifa.loteria },
                          { rotulo: "VALOR", valor: pesos(b.boleto.valor) },
                          { rotulo: "TITULAR", valor: b.boleto.titular },
                        ]}
                      />
                    </View>
                  </Pressable>
                </View>
              ))}
            </ScrollView>
            {datos.boletos.length > 1 ? (
              <View style={{ alignItems: "center", gap: espacio[2], paddingTop: espacio[3] }} accessible accessibilityLabel={`Boleto ${pagina + 1} de ${datos.boletos.length}`}>
                <Texto nivel="dato">{`${pagina + 1} de ${datos.boletos.length}`}</Texto>
                <View style={{ flexDirection: "row", gap: 6 }}>
                  {datos.boletos.map((b, i) => (
                    <View key={b.boleto.id} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: i === pagina ? color.tinta : color.neutro[200] }} />
                  ))}
                </View>
              </View>
            ) : null}
          </View>

          <View style={{ paddingHorizontal: margen, gap: espacio[3] }}>
            <View style={{ flexDirection: "row", gap: espacio[4] }}>
              <Boton icono="descargar" style={{ flex: 1 }} onPress={() => setHojaGuardar(true)}>
                Guardar
              </Boton>
              <Boton variante="secundario" icono="compartir" style={{ flex: 1 }} onPress={() => void compartir()}>
                Compartir
              </Boton>
            </View>
            <Boton
              variante="texto"
              onPress={() => {
                cerrar();
                router.navigate("/boletos");
              }}
            >
              Ver mis boletos
            </Boton>
            <LineaResponsable />
          </View>
        </ScrollView>
      )}

      <Hoja visible={hojaGuardar} onCerrar={() => setHojaGuardar(false)} titulo="Guardar boleto">
        <View>
          <Fila icono="imagen" titulo="Guardar imagen" onPress={() => void guardarImagen()} />
          <Fila icono="documento" titulo="Guardar PDF" onPress={() => void guardarArchivo()} linea={(datos?.boletos.length ?? 1) > 1} />
          {(datos?.boletos.length ?? 1) > 1 ? <Fila icono="documento" titulo="Guardar todos en un PDF" onPress={() => void guardarArchivo()} linea={false} /> : null}
        </View>
      </Hoja>

      <Hoja visible={negado} onCerrar={() => setNegado(false)}>
        <PermisoNegado forma="fotos" texto="Para guardar tu boleto, permite el acceso a tus fotos en los ajustes del teléfono." />
      </Hoja>

      {/* Permiso previo (nuevo) de notificaciones, antes del diálogo del sistema. */}
      <Hoja
        visible={avisoNotificaciones}
        onCerrar={() => {
          app.marcarNotificacionesPreguntadas();
          setAvisoNotificaciones(false);
        }}
      >
        <View style={{ gap: espacio[3] }}>
          <IconoEnContenedor icono="fecha" />
          <Texto nivel="h3" accessibilityRole="header">
            ¿Te avisamos del sorteo?
          </Texto>
          <Texto tono="2">Te escribimos cuando se acerque el sorteo, cuando salga el resultado y si hay novedades de tus rifas. Nada más.</Texto>
          <View style={{ gap: espacio[2], marginTop: espacio[2] }}>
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
        </View>
      </Hoja>
    </Pantalla>
  );
}

/** «Pagaste $ 80.000 con PSE el 30/11/2026. Te enviamos el comprobante a laura@ejemplo.com.» */
function textoPago(reservaId: string, datos: DatosBoleto): string {
  const pago = compra.pago(reservaId);
  const total = pesos(datos.reserva.total);
  const cuando = fecha(datos.boletos[0]?.boleto.compradoEn ?? new Date());
  const con = pago ? ` con ${MEDIOS_PAGO[pago.medio]}` : "";
  const correo = datos.sesion?.correo ? ` Te enviamos el comprobante a ${datos.sesion.correo}.` : "";
  return `Pagaste ${total}${con} el ${cuando}.${correo}`;
}
