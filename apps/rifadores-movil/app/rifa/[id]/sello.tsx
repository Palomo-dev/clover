/**
 * TR3 · Sello de tus boletos (amplía R14, `diseno/sorteo/p/TR3a.html` y `TR3b.html`). Lee `repo.obtenerSello(id)`:
 * cuántos boletos vendidos ya tienen sello público, cuántos van en camino y cuáles están demorados (con su intento y
 * el próximo). Un solo registro público (decisión del usuario): no se muestran dos anclas.
 * - Normal (TR3a): título con los vendidos, barra de sellados, filas, «Para tus compradores» con el verificador y el
 *   reporte de sellos en CSV (en web se descarga el archivo; en el teléfono se comparte el texto).
 * - Con demorados (TR3b): aviso negro arriba, filas y la lista «Demorados». El plazo de revisión sale de
 *   `horasRevision`.
 * Variantes (`?variante=`): demorados (datos de ejemplo del paquete) · cargando · error.
 */
import { formatearCantidad, formatearFecha, formatearHora, type SelloBoletos } from "@clover/datos-rifadores";
import { SELLO_MOTO_DEMORADOS } from "@clover/datos-rifadores/ejemplo";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Platform, Share, StyleSheet, View } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { Aviso, Boton, ErrorCarga, Pantalla, Progreso, Texto } from "@/locales";
import { claro, color, esquina, espacio } from "@/tema";
import { Esqueleto, Hueso, HuesosFilas, Rotulo, Toast, useToast } from "@/flujos/f6/componentes";
import { elegirVariante, porcentajeVendido } from "@/flujos/f6/logica";
import { textoDemorados } from "@/flujos/f6/sello";
import { Datos, SeccionTR } from "@/flujos/f6/transparencia";

const VARIANTES = ["datos", "demorados", "cargando", "error"] as const;

/** Descarga un texto como archivo en web (en el teléfono se comparte). */
function descargarEnWeb(nombre: string, texto: string) {
  const doc = (globalThis as { document?: { createElement: (t: string) => { href: string; download: string; click: () => void } } }).document;
  const url = (globalThis as { URL?: { createObjectURL: (b: Blob) => string; revokeObjectURL: (u: string) => void } }).URL;
  if (!doc || !url) return false;
  const enlace = doc.createElement("a");
  const direccion = url.createObjectURL(new Blob([texto], { type: "text/csv;charset=utf-8", lastModified: Date.now() }));
  enlace.href = direccion;
  enlace.download = nombre;
  enlace.click();
  setTimeout(() => url.revokeObjectURL(direccion), 1000);
  return true;
}

export default function SelloDeBoletos() {
  const params = useLocalSearchParams<{ id: string; variante?: string }>();
  const id = params.id ?? "RF-00142";
  const variante = elegirVariante(params.variante, VARIANTES, "datos");
  const repo = useRepositorio();
  const carga = useCarga((r) => r.obtenerSello(id), [id]);
  const toast = useToast();
  const [descargando, setDescargando] = useState(false);
  const cabecera = { titulo: "Sello de tus boletos", atras: () => (router.canGoBack() ? router.back() : router.replace(`/rifa/${id}/panel`)) };

  if (variante === "error" || carga.estado === "error") {
    return (
      <Pantalla cabecera={cabecera}>
        <ErrorCarga mensaje={carga.estado === "error" ? carga.error : "No pudimos cargar el sello de tus boletos. Revisa tu conexión."} onReintentar={carga.reintentar} />
      </Pantalla>
    );
  }
  if (variante === "cargando" || carga.estado === "cargando") {
    return (
      <Pantalla cabecera={cabecera}>
        <Esqueleto>
          <Hueso ancho="40%" />
          <Hueso ancho="80%" alto={32} />
          <Hueso alto={8} />
          <HuesosFilas n={4} alto={40} />
        </Esqueleto>
      </Pantalla>
    );
  }

  const sello: SelloBoletos | null = variante === "demorados" ? { ...SELLO_MOTO_DEMORADOS, rifaId: id } : carga.datos;
  if (!sello) {
    return (
      <Pantalla cabecera={cabecera}>
        <Aviso icono="reloj" texto="Tus boletos se sellan apenas los vendes. Esta rifa aún no tiene boletos sellados." />
      </Pantalla>
    );
  }

  const conDemorados = sello.demorados > 0;
  const pct = porcentajeVendido(sello.sellados, sello.vendidos);

  const compartirVerificador = () =>
    void Share.share({
      message: `Comprueba tu boleto de la ${sello.titulo} en el verificador público de Clover, con el código, el QR o el PDF: https://${sello.verificador}`,
      title: "Verificador público de Clover",
    });

  const descargarReporte = async () => {
    setDescargando(true);
    try {
      const csv = await repo.reporteSellos(id);
      const nombre = `sellos-${id}.csv`;
      if (Platform.OS === "web" && descargarEnWeb(nombre, csv)) toast.mostrar("Descargamos el reporte de sellos");
      else await Share.share({ message: csv, title: nombre });
    } catch {
      toast.mostrar("No pudimos generar el reporte. Intenta de nuevo.");
    } finally {
      setDescargando(false);
    }
  };

  const filas = [
    { etiqueta: "Sellados", valor: formatearCantidad(sello.sellados), mono: true },
    { etiqueta: conDemorados ? "Sellando" : "Sellando (normal, unas horas)", valor: formatearCantidad(sello.sellando), mono: true },
    { etiqueta: "Con sello demorado", valor: formatearCantidad(sello.demorados), mono: true },
    ...(!conDemorados && sello.ultimoSello
      ? [{ etiqueta: "Último sello", valor: `${formatearFecha(sello.ultimoSello)} · ${formatearHora(sello.ultimoSello)}`, mono: true }]
      : []),
  ];

  return (
    <Pantalla cabecera={cabecera}>
      {conDemorados ? (
        <View accessibilityLiveRegion="polite">
          <Aviso
            tipo="tinta"
            icono="alerta"
            titulo={textoDemorados(sello.demorados)}
            texto="El registro público no respondió. Clover los reintenta solo; tus compradores y sus boletos no se afectan."
          />
        </View>
      ) : (
        <>
          <View style={{ gap: espacio[1] }}>
            <Rotulo>{sello.titulo}</Rotulo>
            <Texto nivel="h2">
              Tus {formatearCantidad(sello.vendidos)} boletos vendidos tienen huella
            </Texto>
          </View>
          <Texto>Cada boleto que vendes queda con un sello público que prueba que no se alteró. No tienes que hacer nada: Clover lo hace solo.</Texto>
          <View
            style={{ gap: espacio[2] }}
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel={`Boletos sellados: ${formatearCantidad(sello.sellados)} de ${formatearCantidad(sello.vendidos)}`}
            accessibilityValue={{ min: 0, max: 100, now: pct }}
          >
            <Progreso valor={pct} />
            <View style={estilos.progresoTexto}>
              <Texto nivel="pie" mono tono="secundario">
                <Texto nivel="pie" mono>
                  {formatearCantidad(sello.sellados)}
                </Texto>{" "}
                sellados
              </Texto>
              <Texto nivel="pie" mono tono="secundario">
                de {formatearCantidad(sello.vendidos)}
              </Texto>
            </View>
          </View>
        </>
      )}

      <Datos filas={filas} />

      {conDemorados ? (
        <>
          <SeccionTR titulo="Demorados">
            <View>
              {sello.listaDemorados.map((d, i) => (
                <View
                  key={d.numero}
                  style={[estilos.demorado, i < sello.listaDemorados.length - 1 && estilos.linea]}
                  accessible
                  accessibilityLabel={`Boleto ${d.numero}: intento ${d.intento} de ${d.intentos}. El próximo a las ${formatearHora(d.proximo)}.`}
                >
                  <View style={estilos.numero}>
                    <Texto nivel="dato">{d.numero}</Texto>
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Texto nivel="cuerpoFuerte">
                      Intento <Texto nivel="cuerpoFuerte" mono>{d.intento}</Texto> de <Texto nivel="cuerpoFuerte" mono>{d.intentos}</Texto>
                    </Texto>
                    <Texto nivel="pie" tono="secundario">
                      El próximo a las <Texto nivel="pie" mono tono="secundario">{formatearHora(d.proximo)}</Texto>
                    </Texto>
                  </View>
                </View>
              ))}
            </View>
          </SeccionTR>
          <Texto nivel="pie" tono="secundario">
            Si en <Texto nivel="pie" mono tono="secundario">{sello.horasRevision}</Texto> horas siguen sin sello, los revisa el equipo de Clover y te avisamos.
            El sorteo no se mueve por esto.
          </Texto>
        </>
      ) : null}

      <SeccionTR titulo="Para tus compradores">
        <Texto>Cualquiera puede comprobar un boleto en el verificador público, con el código, el QR o el PDF.</Texto>
        <Boton texto="Compartir el verificador" variante="secundario" icono="compartir" onPress={compartirVerificador} style={{ alignSelf: "flex-start" }} />
      </SeccionTR>

      <Boton
        texto="Descargar el reporte de sellos (CSV)"
        variante="texto"
        icono="descargar"
        cargando={descargando}
        onPress={() => void descargarReporte()}
        style={{ alignSelf: "flex-start", marginLeft: -espacio[2] }}
      />
      <Toast texto={toast.texto} flotante={false} />
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  progresoTexto: { flexDirection: "row", justifyContent: "space-between" },
  demorado: { flexDirection: "row", alignItems: "center", gap: espacio[3], paddingVertical: espacio[2] },
  linea: { borderBottomWidth: 1, borderBottomColor: claro.linea },
  numero: { ...esquina.s, width: 64, height: 48, borderWidth: 1, borderColor: color.neutro[500], alignItems: "center", justifyContent: "center" },
});
