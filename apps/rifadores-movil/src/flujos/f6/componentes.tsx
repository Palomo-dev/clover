/**
 * Piezas locales del flujo 6 que no están en `@/locales`: chip de estado con contorno, filas de
 * desglose con fórmula, línea de tiempo, pasos con avance, rayado de «reservado», toast,
 * esqueleto de carga, contenedor de ícono y diálogo de confirmación (nativo o, en web, propio).
 */
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Alert, Animated, Modal, Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Defs, Line, Pattern, Rect } from "react-native-svg";
import { Icono, Texto, type NombreIcono } from "@/locales";
import { claro, color, esquina, espacio, margen } from "@/tema";

// ---------------------------------------------------------------- Chip de estado

export type TipoChip = "contorno" | "verde" | "exito" | "alerta";

/**
 * Chip de estado con esquina ganadora. «contorno» (negro sobre blanco) para casi todo;
 * «verde» (Verde Trébol con texto negro) solo para «Premio entregado» y «Ganador»;
 * «exito» (Verde Texto con ✓) para «Transferido» y «Verificado»; «alerta» para «Por vencer».
 */
export function ChipEstado({ texto, tipo = "contorno", icono }: { texto: string; tipo?: TipoChip; icono?: NombreIcono }) {
  const c = {
    contorno: { fondo: color.papel, borde: color.tinta, tinta: color.tinta, icono: undefined },
    verde: { fondo: color.verdeTrebol, borde: color.verdeTrebol, tinta: color.tinta, icono: undefined },
    exito: { fondo: color.papel, borde: claro.textoVerde, tinta: claro.textoVerde, icono: "check" as NombreIcono },
    alerta: { fondo: color.papel, borde: color.tinta, tinta: color.tinta, icono: "alerta" as NombreIcono },
  }[tipo];
  const ic = icono ?? c.icono;
  return (
    <View style={[estilos.chip, { backgroundColor: c.fondo, borderColor: c.borde }]} accessible accessibilityLabel={`Estado: ${texto}`}>
      {ic ? <Icono nombre={ic} tamano={16} color={c.tinta} /> : null}
      <Texto nivel="pie" style={{ color: c.tinta }}>
        {texto}
      </Texto>
    </View>
  );
}

// ---------------------------------------------------------------- Encabezado de R15 a R17

export function EncabezadoCierre({ titulo, chip, linea }: { titulo: string; chip: ReactNode; linea?: ReactNode }) {
  return (
    <View style={{ gap: espacio[2] }}>
      <Texto nivel="h3">{titulo}</Texto>
      {chip}
      {linea}
    </View>
  );
}

// ---------------------------------------------------------------- Fila de desglose

export interface PropsFilaDato {
  etiqueta: string;
  valor: string;
  /** Fórmula o detalle en gris debajo de la etiqueta. */
  formula?: string;
  fuerte?: boolean;
  /** Cifra en gris (desactualizada). */
  gris?: boolean;
  /** Valor en Geist en lugar de Mono. */
  sans?: boolean;
  /** Valor debajo de la etiqueta en lugar de a la derecha. */
  apilado?: boolean;
  extra?: ReactNode;
  linea?: boolean;
}

/** Etiqueta a la izquierda, cifra en Mono a la derecha; fórmula en gris debajo. */
export function FilaDato({ etiqueta, valor, formula, fuerte, gris, sans, apilado, extra, linea = true }: PropsFilaDato) {
  const tono = gris ? "secundario" : "primario";
  return (
    <View
      style={[estilos.filaDato, linea && estilos.filaLinea]}
      accessible
      accessibilityLabel={`${etiqueta}: ${valor}${formula ? `. ${formula}` : ""}`}
    >
      <View style={apilado ? { gap: 2 } : estilos.filaDatoFila}>
        <Texto nivel={fuerte ? "cuerpoFuerte" : "cuerpo"} style={apilado ? undefined : { flexShrink: 1 }}>
          {etiqueta}
        </Texto>
        <Texto
          nivel={fuerte ? "cuerpoFuerte" : apilado || sans ? "cuerpo" : "dato"}
          mono={!sans}
          tono={tono}
          style={apilado ? undefined : { textAlign: "right", marginLeft: "auto" }}
        >
          {valor}
        </Texto>
      </View>
      {formula ? (
        <Texto nivel="pie" mono tono="secundario">
          {formula}
        </Texto>
      ) : null}
      {extra}
    </View>
  );
}

/** Rótulo en Mono gris en mayúsculas (FUENTE 1, DERECHOS DE EXPLOTACIÓN). */
export function Rotulo({ children, tono = "secundario" }: { children: ReactNode; tono?: "secundario" | "sobreTinta2" }) {
  return (
    <Texto nivel="rotulo" mono tono={tono}>
      {children}
    </Texto>
  );
}

// ---------------------------------------------------------------- Línea de tiempo

export type EstadoPaso = "hecho" | "actual" | "pendiente";

export interface PasoLinea {
  titulo: string;
  detalle?: string;
  nota?: string;
  estado: EstadoPaso;
}

/** Línea de tiempo vertical: hecho (verde con ✓), en curso (negro con número), pendiente (gris). */
export function LineaTiempo({ pasos }: { pasos: PasoLinea[] }) {
  return (
    <View accessibilityRole="list">
      {pasos.map((p, i) => {
        const ultimo = i === pasos.length - 1;
        const siguienteHecho = pasos[i + 1]?.estado !== "pendiente";
        const estadoTexto = p.estado === "hecho" ? "hecho" : p.estado === "actual" ? "en curso" : "pendiente";
        return (
          <View
            key={`${p.titulo}-${i}`}
            style={estilos.paso}
            accessible
            accessibilityLabel={`Paso ${i + 1}, ${estadoTexto}: ${p.titulo}${p.detalle ? `, ${p.detalle}` : ""}${p.nota ? `. ${p.nota}` : ""}`}
          >
            <View style={estilos.pasoGuia}>
              <View
                style={[
                  estilos.punto,
                  p.estado === "hecho" && { backgroundColor: color.verdeTrebol, borderColor: color.tinta },
                  p.estado === "actual" && { backgroundColor: color.tinta, borderColor: color.tinta },
                ]}
              >
                {p.estado === "hecho" ? (
                  <Icono nombre="check" tamano={16} color={color.tinta} />
                ) : (
                  <Texto nivel="pie" mono style={{ color: p.estado === "actual" ? color.papel : claro.texto2, fontSize: 11, lineHeight: 14 }}>
                    {i + 1}
                  </Texto>
                )}
              </View>
              {!ultimo ? (
                <View style={[estilos.conector, { backgroundColor: p.estado === "hecho" && siguienteHecho ? color.tinta : claro.linea }]} />
              ) : null}
            </View>
            <View style={{ flex: 1, gap: 2, paddingBottom: ultimo ? 0 : espacio[4] }}>
              <Texto nivel={p.estado === "pendiente" ? "cuerpo" : "cuerpoFuerte"} tono={p.estado === "pendiente" ? "secundario" : "primario"}>
                {p.titulo}
              </Texto>
              {p.detalle ? (
                <Texto nivel="pie" mono tono="secundario">
                  {p.detalle}
                </Texto>
              ) : null}
              {p.nota ? (
                <Texto nivel="pie" tono="secundario">
                  {p.nota}
                </Texto>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------- Pasos con avance (R16)

export function PasosAvance({ pasos, actual }: { pasos: string[]; actual: number }) {
  return (
    <View style={estilos.avance} accessible accessibilityLabel={`Paso ${Math.min(actual + 1, pasos.length)} de ${pasos.length}: ${pasos[Math.min(actual, pasos.length - 1)]}`}>
      {pasos.map((p, i) => {
        const hecho = i < actual;
        const esActual = i === actual;
        return (
          <View key={p} style={estilos.avancePaso}>
            {i > 0 ? <View style={[estilos.avanceLinea, { backgroundColor: hecho || esActual ? color.tinta : claro.linea }]} /> : null}
            <View
              style={[
                estilos.avancePunto,
                hecho && { borderColor: color.tinta, backgroundColor: color.verdeTrebol },
                esActual && { borderColor: color.tinta, backgroundColor: color.tinta },
              ]}
            />
            <Texto nivel="pie" centrado tono={hecho || esActual ? "primario" : "secundario"} style={esActual ? { fontWeight: "600" } : undefined}>
              {p}
            </Texto>
          </View>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------- Rayado y muestras del mapa

/** Rayado diagonal gris 400 sobre blanco: patrón de «reservado». */
export function Rayado({ style }: { style?: StyleProp<ViewStyle> }) {
  const id = `rayado${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <View style={[StyleSheet.absoluteFill, style]} pointerEvents="none">
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id={id} patternUnits="userSpaceOnUse" width={5} height={5} patternTransform="rotate(45)">
            <Line x1={0} y1={0} x2={0} y2={5} stroke={color.neutro[400]} strokeWidth={1.5} />
          </Pattern>
        </Defs>
        <Rect x={0} y={0} width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

export type EstadoMuestra = "Vendido" | "Reservado" | "Disponible";

/** Muestra de 16 px del estado de un número (relleno, rayado o borde). */
export function Muestra({ estado, tamano = 16 }: { estado: EstadoMuestra; tamano?: number }) {
  return (
    <View
      style={[
        estilos.muestra,
        { width: tamano, height: tamano },
        estado === "Vendido" && { backgroundColor: color.tinta, borderColor: color.tinta },
        estado === "Reservado" && { borderColor: color.tinta, borderStyle: "dashed" },
      ]}
    >
      {estado === "Reservado" ? <Rayado /> : null}
    </View>
  );
}

// ---------------------------------------------------------------- Contenedor de ícono

export function CajaIcono({ icono, tamano = 40 }: { icono: NombreIcono; tamano?: number }) {
  return (
    <View style={[estilos.caja, { width: tamano, height: tamano }]}>
      <Icono nombre={icono} tamano={tamano >= 48 ? 24 : 20} />
    </View>
  );
}

/** Marcador de imagen gris con ícono (premio, captura, foto). */
export function Marcador({ icono, style, texto }: { icono: NombreIcono; style?: StyleProp<ViewStyle>; texto?: string }) {
  return (
    <View style={[estilos.marcador, style]} accessible={Boolean(texto)} accessibilityLabel={texto} accessibilityRole={texto ? "image" : undefined}>
      <Icono nombre={icono} tamano={24} color={claro.texto2} />
      {texto ? (
        <Texto nivel="pie" mono tono="secundario" style={{ position: "absolute", left: espacio[2], bottom: espacio[2] }}>
          {texto}
        </Texto>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------- Toast

/** Confirmación breve sin acción; se oculta sola a los 2 segundos. */
export function useToast() {
  const [texto, setTexto] = useState<string | null>(null);
  const reloj = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mostrar = useCallback((t: string) => {
    setTexto(t);
    if (reloj.current) clearTimeout(reloj.current);
    reloj.current = setTimeout(() => setTexto(null), 2000);
  }, []);
  useEffect(
    () => () => {
      if (reloj.current) clearTimeout(reloj.current);
    },
    [],
  );
  return { texto, mostrar };
}

/** Toast encima de la barra de acción (se monta dentro de `accion` o al final del contenido). */
export function Toast({ texto, flotante = true }: { texto: string | null; flotante?: boolean }) {
  const opacidad = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    if (texto) Animated.timing(opacidad, { toValue: 1, duration: 150, useNativeDriver: Platform.OS !== "web" }).start();
    else opacidad.setValue(0);
  }, [texto, opacidad]);
  if (!texto) return null;
  return (
    <Animated.View
      style={[estilos.toast, flotante && estilos.toastFlotante, { opacity: opacidad }]}
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
    >
      <Icono nombre="check-circulo" tamano={20} color={color.papel} />
      <Texto tono="sobreTinta" style={{ flex: 1 }}>
        {texto}
      </Texto>
    </Animated.View>
  );
}

// ---------------------------------------------------------------- Esqueleto de carga

export function Hueso({ ancho = "100%", alto = 16, style }: { ancho?: number | `${number}%`; alto?: number; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ width: ancho, height: alto, backgroundColor: color.neutro[100], borderRadius: 4 }, style]} />;
}

export function Esqueleto({ children }: { children: ReactNode }) {
  return (
    <View accessible accessibilityLabel="Cargando…" accessibilityLiveRegion="polite" style={{ gap: espacio[5] }}>
      {children}
    </View>
  );
}

/** Filas grises de un esqueleto. */
export function HuesosFilas({ n, alto = 40 }: { n: number; alto?: number }) {
  return (
    <View style={{ gap: espacio[2] }}>
      {Array.from({ length: n }, (_, i) => (
        <Hueso key={i} alto={alto} />
      ))}
    </View>
  );
}

// ---------------------------------------------------------------- Diálogo de confirmación

export interface OpcionesConfirmar {
  titulo: string;
  texto: string;
  confirmar: string;
  cancelar?: string;
  onConfirmar: () => void;
}

/**
 * Diálogo de confirmación nativo (`Alert`) en iOS y Android. En web `Alert` no muestra botones,
 * así que se dibuja uno propio con el mismo texto. Monta `dialogo` en la pantalla.
 */
export function useConfirmar() {
  const [abierto, setAbierto] = useState<OpcionesConfirmar | null>(null);
  const pedir = useCallback((o: OpcionesConfirmar) => {
    if (Platform.OS === "web") return setAbierto(o);
    Alert.alert(o.titulo, o.texto, [
      { text: o.cancelar ?? "Cancelar", style: "cancel" },
      { text: o.confirmar, style: "default", onPress: o.onConfirmar },
    ]);
  }, []);
  const dialogo = (
    <Modal visible={abierto !== null} transparent animationType="fade" onRequestClose={() => setAbierto(null)}>
      <View style={estilos.velo}>
        <View style={estilos.dialogo} accessibilityViewIsModal accessibilityRole="alert">
          <View style={{ padding: espacio[4], gap: espacio[1] }}>
            <Texto nivel="cuerpoFuerte" centrado>
              {abierto?.titulo}
            </Texto>
            <Texto nivel="pie" centrado>
              {abierto?.texto}
            </Texto>
          </View>
          <View style={estilos.dialogoBotones}>
            <Pressable style={estilos.dialogoBoton} onPress={() => setAbierto(null)} accessibilityRole="button">
              <Texto>{abierto?.cancelar ?? "Cancelar"}</Texto>
            </Pressable>
            <View style={{ width: StyleSheet.hairlineWidth, backgroundColor: claro.lineaControl }} />
            <Pressable
              style={estilos.dialogoBoton}
              accessibilityRole="button"
              onPress={() => {
                const o = abierto;
                setAbierto(null);
                o?.onConfirmar();
              }}
            >
              <Texto nivel="cuerpoFuerte">{abierto?.confirmar}</Texto>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
  return { pedir, dialogo };
}

// ---------------------------------------------------------------- Bloque gris de ayuda

export function BloqueGris({ children, icono, titulo }: { children: ReactNode; icono?: NombreIcono; titulo?: string }) {
  return (
    <View style={estilos.bloqueGris}>
      {titulo ? (
        <View style={{ flexDirection: "row", gap: espacio[2], alignItems: "center" }}>
          {icono ? <Icono nombre={icono} tamano={20} /> : null}
          <Texto nivel="cuerpoFuerte" accessibilityRole="header">
            {titulo}
          </Texto>
        </View>
      ) : null}
      {children}
    </View>
  );
}

const estilos = StyleSheet.create({
  chip: { ...esquina.s, borderWidth: 1, flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: espacio[2], paddingVertical: 2, alignSelf: "flex-start" },
  filaDato: { gap: 2, paddingVertical: espacio[3] },
  filaLinea: { borderBottomWidth: 1, borderBottomColor: claro.linea },
  filaDatoFila: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: espacio[3], flexWrap: "wrap" },
  paso: { flexDirection: "row", gap: espacio[3] },
  pasoGuia: { width: 24, alignItems: "center" },
  punto: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: color.neutro[400], backgroundColor: color.papel, alignItems: "center", justifyContent: "center" },
  conector: { width: 2, flex: 1, minHeight: 12 },
  avance: { flexDirection: "row", marginHorizontal: -4 },
  avancePaso: { flex: 1, alignItems: "center", gap: 6, paddingHorizontal: 2 },
  avanceLinea: { position: "absolute", top: 5, right: "50%", width: "100%", height: 2 },
  avancePunto: { width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: color.neutro[400], backgroundColor: color.papel },
  muestra: { borderWidth: 1, borderColor: color.neutro[500], backgroundColor: color.papel, borderTopLeftRadius: 4, borderBottomLeftRadius: 4, borderBottomRightRadius: 4, overflow: "hidden" },
  caja: { ...esquina.s, backgroundColor: color.neutro[100], alignItems: "center", justifyContent: "center" },
  marcador: { ...esquina.m, backgroundColor: color.neutro[100], alignItems: "center", justifyContent: "center" },
  toast: { ...esquina.m, flexDirection: "row", alignItems: "center", gap: espacio[3], backgroundColor: color.tinta, paddingHorizontal: espacio[4], paddingVertical: espacio[3] },
  toastFlotante: { position: "absolute", left: margen, right: margen, bottom: "100%", marginBottom: espacio[3] },
  velo: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", alignItems: "center", justifyContent: "center" },
  dialogo: { width: 270, borderRadius: 14, backgroundColor: "#F2F2F2", overflow: "hidden" },
  dialogoBotones: { flexDirection: "row", borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: claro.lineaControl },
  dialogoBoton: { flex: 1, height: 48, alignItems: "center", justifyContent: "center" },
  bloqueGris: { ...esquina.m, backgroundColor: claro.superficie, padding: espacio[4], gap: espacio[2] },
});

// ---------------------------------------------------------------- Cuenta regresiva

/**
 * Segundos que faltan desde la hora de la escena hasta `hasta`, corriendo con el reloj real
 * desde que se abre la pantalla (la escena empieza a las 09:41 aunque se revise a otra hora).
 */
export function useCuentaRegresiva(desde: string, hasta: string, activa = true): number {
  const total = Math.round((Date.parse(hasta) - Date.parse(desde)) / 1000);
  const [pasados, setPasados] = useState(0);
  useEffect(() => {
    if (!activa) return;
    const t = setInterval(() => setPasados((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [activa]);
  return Math.max(0, total - pasados);
}
