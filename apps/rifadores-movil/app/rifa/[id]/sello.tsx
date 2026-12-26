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
import { Boton, CajaIcono, CifraMonumental, ErrorCarga, Fila, Grupo, Icono, Pantalla, Progreso, Seccion, Tarjeta, Texto, TituloGrande, Vacio } from "@/locales";
import { claro, espacio, esquina } from "@/tema";
import { elegirVariante, porcentajeVendido } from "@/flujos/f6/logica";
import { FilasDato, Silueta, useAtras, useAviso } from "@/flujos/f6/partes";
import { textoDemorados } from "@/flujos/f6/sello";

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
  const { aviso, avisar } = useAviso();
  const [descargando, setDescargando] = useState(false);
  const [tecnico, setTecnico] = useState(false);
  useAtras(tecnico, () => setTecnico(false));
  const cabecera = { atras: () => (router.canGoBack() ? router.back() : router.replace(`/rifa/${id}/panel`)) };

  if (variante === "error" || carga.estado === "error") {
    return (
      <Pantalla cabecera={cabecera}>
        <ErrorCarga titulo="No pudimos cargar el sello" mensaje="Tus boletos se siguen sellando solos. Revisa tu conexión e intenta de nuevo." onReintentar={carga.reintentar} />
      </Pantalla>
    );
  }
  if (variante === "cargando" || carga.estado === "cargando") {
    return (
      <Pantalla cabecera={cabecera}>
        <TituloGrande>Sello de tus boletos</TituloGrande>
        <Silueta etiqueta="Cargando el sello de tus boletos" bloque={120} filas={2} />
      </Pantalla>
    );
  }

  const sello: SelloBoletos | null = variante === "demorados" ? { ...SELLO_MOTO_DEMORADOS, rifaId: id } : carga.datos;
  if (!sello || sello.vendidos === 0) {
    return (
      <Pantalla cabecera={cabecera}>
        <TituloGrande>Sello de tus boletos</TituloGrande>
        <Vacio icono="candado" titulo="Aún no hay boletos" texto="Cuando vendas el primer boleto, su sello empieza solo." />
      </Pantalla>
    );
  }

  const conDemorados = sello.demorados > 0;
  const todos = sello.sellados >= sello.vendidos;
  const pct = porcentajeVendido(sello.sellados, sello.vendidos);
  const ultimo = sello.ultimoSello ? `${formatearFecha(sello.ultimoSello)} · ${formatearHora(sello.ultimoSello)}` : undefined;
  const intentos = sello.listaDemorados[0]?.intentos;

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
      if (Platform.OS === "web" && descargarEnWeb(nombre, csv)) avisar("Reporte de sellos descargado.");
      else await Share.share({ message: csv, title: nombre });
    } catch {
      avisar("No pudimos generar el reporte. Intenta de nuevo.", "alerta");
    } finally {
      setDescargando(false);
    }
  };

  if (tecnico) {
    return (
      <Pantalla key="tecnico" cabecera={{ titulo: "Detalle técnico", atras: () => setTecnico(false) }} encima={aviso}>
        <Tarjeta style={{ paddingVertical: espacio[1] }}>
          <FilasDato
            filas={[
              ...(ultimo ? [{ concepto: "Último sello", valor: ultimo }] : []),
              { concepto: "Sellados", valor: formatearCantidad(sello.sellados) },
              { concepto: "En camino", valor: formatearCantidad(sello.sellando) },
              { concepto: "Con sello demorado", valor: formatearCantidad(sello.demorados) },
              ...(intentos ? [{ concepto: "Intentos por boleto", valor: `Hasta ${intentos}` }] : []),
              { concepto: "Red", valor: "Registro público" },
            ]}
          />
        </Tarjeta>
        <Seccion titulo="Reporte" detalle="Trae número, huella, estado, registro y fecha de cada boleto.">
          <Boton texto="Descargar el reporte (CSV)" icono="descargar" bloque cargando={descargando} onPress={() => void descargarReporte()} />
        </Seccion>
      </Pantalla>
    );
  }

  return (
    <Pantalla cabecera={cabecera} encima={aviso}>
      <TituloGrande>Sello de tus boletos</TituloGrande>
      {todos ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[4] }}>
          <CajaIcono icono="check" tamano="l" tono="verde" />
          <View style={{ flex: 1 }}>
            <Texto nivel="h2">Todos tus boletos están sellados</Texto>
            <Texto nivel="pie" tono="secundario">
              {formatearCantidad(sello.sellados)} de {formatearCantidad(sello.vendidos)}
              {ultimo ? ` · ${ultimo}` : ""}
            </Texto>
          </View>
        </View>
      ) : (
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={`Boletos sellados: ${formatearCantidad(sello.sellados)} de ${formatearCantidad(sello.vendidos)}`}
          accessibilityValue={{ min: 0, max: 100, now: pct }}
        >
          <CifraMonumental valor={`${formatearCantidad(sello.sellados)} de ${formatearCantidad(sello.vendidos)}`} />
          <Texto nivel="cuerpoFuerte">boletos sellados</Texto>
          <View style={{ marginTop: espacio[3], marginBottom: espacio[2] }}>
            <Progreso valor={pct} />
          </View>
          <Texto nivel="pie" tono="secundario">
            {conDemorados
              ? `${formatearCantidad(sello.sellando)} en camino y ${formatearCantidad(sello.demorados)} ${sello.demorados === 1 ? "demorado" : "demorados"}.`
              : `${formatearCantidad(sello.sellando)} en camino. Es normal: tarda unas horas.`}
          </Texto>
        </View>
      )}

      {conDemorados ? (
        <Tarjeta style={{ gap: espacio[3] }}>
          <View style={{ flexDirection: "row", gap: espacio[3] }} accessibilityLiveRegion="polite">
            <Icono nombre="reloj" tamano={24} color={claro.textoVerde} />
            <View style={{ flex: 1, gap: 2 }}>
              <Texto nivel="h3">{textoDemorados(sello.demorados)}</Texto>
              <Texto nivel="pie" tono="secundario">
                El registro público no respondió. Clover los reintenta solo; tus compradores y sus boletos no se afectan.
              </Texto>
            </View>
          </View>
          <View style={[esquina.tarjeta, estilos.lista]}>
            {sello.listaDemorados.map((d, i) => (
              <View
                key={d.numero}
                style={[estilos.demorado, i > 0 && estilos.linea]}
                accessible
                accessibilityLabel={`Boleto ${d.numero}: intento ${d.intento} de ${d.intentos}. El próximo a las ${formatearHora(d.proximo)}.`}
              >
                <View style={{ flexDirection: "row", justifyContent: "space-between", gap: espacio[3] }}>
                  <Texto nivel="dato">{d.numero}</Texto>
                  <Texto nivel="dato">
                    Intento {d.intento} de {d.intentos}
                  </Texto>
                </View>
                <Texto nivel="pie" tono="secundario">
                  El próximo a las {formatearHora(d.proximo)}
                </Texto>
              </View>
            ))}
          </View>
          <Texto nivel="pie" tono="secundario">
            Si en {sello.horasRevision} horas siguen sin sello, los revisa el equipo de Clover y te avisamos. El sorteo no se mueve por esto.
          </Texto>
        </Tarjeta>
      ) : null}

      <Seccion titulo="Qué es el sello">
        <Texto>Cada boleto tiene una huella: un código que sale de sus datos. Si alguien cambia el boleto, la huella deja de coincidir. Guardamos esa huella en un registro público.</Texto>
        <Texto nivel="pie" tono="secundario">
          No tienes que hacer nada: Clover lo hace solo.
        </Texto>
      </Seccion>

      <View style={{ gap: 10 }}>
        <Boton texto="Compartir el verificador" variante="secundario" icono="compartir" bloque onPress={compartirVerificador} />
        <Texto nivel="pie" tono="secundario" centrado>
          Con ese enlace, cualquiera comprueba un boleto con el código, el QR o el PDF.
        </Texto>
      </View>

      <Grupo>
        <Fila icono="ajustes" titulo="Detalle técnico" detalle="Último sello, intentos y reporte" onPress={() => setTecnico(true)} />
      </Grupo>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  lista: { paddingHorizontal: espacio[4], borderWidth: 1, borderColor: claro.borde },
  demorado: { paddingVertical: espacio[3], gap: 2 },
  linea: { borderTopWidth: 1, borderTopColor: claro.borde },
});
