/** Estados de pantalla: cargando (esqueleto o giro), vacío, error, sin conexión y aviso. */
import { useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, AccessibilityInfo, Animated, View, type StyleProp, type ViewStyle } from "react-native";
import { color, esquina, espacio, margen } from "../tema";
import { Boton } from "./controles";
import { Icono, type NombreIcono } from "./Icono";
import { Texto, useTema } from "./Texto";

/** Indicador de carga centrado con texto opcional. */
export function Cargando({ texto = "Cargando…" }: { texto?: string }) {
  const tema = useTema();
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={texto} style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: espacio[3], padding: margen }}>
      <ActivityIndicator color={tema.texto} size="large" />
      <Texto nivel="pie" tono="2">
        {texto}
      </Texto>
    </View>
  );
}

/** Bloque gris que late suavemente (esqueleto). Se apaga con «reducir movimiento». */
export function Esqueleto({ alto = 16, ancho = "100%", style }: { alto?: number; ancho?: number | `${number}%`; style?: StyleProp<ViewStyle> }) {
  const tema = useTema();
  const [opacidad] = useState(() => new Animated.Value(1));
  useEffect(() => {
    let animacion: Animated.CompositeAnimation | null = null;
    let vivo = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((reducido) => {
      if (!vivo || reducido) return;
      animacion = Animated.loop(
        Animated.sequence([
          Animated.timing(opacidad, { toValue: 0.5, duration: 700, useNativeDriver: true }),
          Animated.timing(opacidad, { toValue: 1, duration: 700, useNativeDriver: true }),
        ]),
      );
      animacion.start();
    });
    return () => {
      vivo = false;
      animacion?.stop();
    };
  }, [opacidad]);
  return <Animated.View importantForAccessibility="no" style={[{ height: alto, width: ancho, borderRadius: 4, backgroundColor: tema.superficie2, opacity: opacidad }, style]} />;
}

export interface PropsEstado {
  icono?: NombreIcono;
  titulo: string;
  texto?: string;
  /** Código técnico pequeño en mono (p. ej. «Error 503»). */
  codigo?: string;
  accion?: { texto: string; onPress: () => void; variante?: "principal" | "secundario" | "compra" };
  accionSecundaria?: { texto: string; onPress: () => void };
  children?: ReactNode;
}

/** Estado vacío, de error o de resultado: ícono en caja con esquina ganadora, título, texto y acción. */
export function Estado({ icono = "info", titulo, texto, codigo, accion, accionSecundaria, children }: PropsEstado) {
  const tema = useTema();
  return (
    <View style={{ alignItems: "center", gap: espacio[3], paddingHorizontal: margen, paddingVertical: espacio[7] }}>
      <View style={{ width: 64, height: 64, alignItems: "center", justifyContent: "center", backgroundColor: tema.superficie, ...esquina.m }}>
        <Icono nombre={icono} tamano={32} color={tema.texto} />
      </View>
      <Texto nivel="h3" alineacion="center" accessibilityRole="header">
        {titulo}
      </Texto>
      {texto ? (
        <Texto tono="2" alineacion="center">
          {texto}
        </Texto>
      ) : null}
      {codigo ? (
        <Texto nivel="datoPie" tono="2">
          {codigo}
        </Texto>
      ) : null}
      {children}
      {accion ? (
        <Boton variante={accion.variante ?? "principal"} onPress={accion.onPress} style={{ marginTop: espacio[2] }}>
          {accion.texto}
        </Boton>
      ) : null}
      {accionSecundaria ? (
        <Boton variante="texto" onPress={accionSecundaria.onPress}>
          {accionSecundaria.texto}
        </Boton>
      ) : null}
    </View>
  );
}

/** Error de carga con reintento. */
export function ErrorCarga({ onReintentar, texto }: { onReintentar: () => void; texto?: string }) {
  return (
    <Estado
      icono="error-circulo"
      titulo="No pudimos cargar esto"
      texto={texto ?? "Revisa tu conexión e inténtalo de nuevo."}
      accion={{ texto: "Reintentar", onPress: onReintentar, variante: "secundario" }}
    />
  );
}

export type TonoAviso = "neutro" | "exito" | "alerta" | "tinta";

/** Aviso en línea (cl-aviso): gris, borde (éxito con ícono verde), alerta con borde negro o tinta. */
export function Aviso({ tono = "neutro", icono, titulo, children, style }: { tono?: TonoAviso; icono?: NombreIcono; titulo?: string; children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  const tema = useTema();
  const fondo = tono === "neutro" ? tema.superficie : tono === "tinta" ? tema.accion : tema.fondo;
  const borde = tono === "exito" ? tema.linea : tono === "alerta" ? tema.texto : "transparent";
  const colorTexto = tono === "tinta" ? tema.sobreAccion : tema.texto;
  const colorIcono = tono === "exito" ? tema.textoVerde : tono === "tinta" ? color.verdeTrebol : colorTexto;
  const iconoFinal = icono ?? (tono === "exito" ? "check-circulo" : tono === "alerta" ? "alerta" : "info");
  return (
    <View
      accessibilityRole={tono === "alerta" ? "alert" : undefined}
      style={[{ flexDirection: "row", gap: espacio[3], alignItems: "flex-start", paddingVertical: espacio[3], paddingHorizontal: espacio[4], backgroundColor: fondo, borderWidth: 1, borderColor: borde, ...esquina.m }, style]}
    >
      <View style={{ paddingTop: 2 }}>
        <Icono nombre={iconoFinal} tamano={20} color={colorIcono} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        {titulo ? <Texto nivel="cuerpoFuerte" style={{ color: colorTexto }}>{titulo}</Texto> : null}
        {typeof children === "string" ? <Texto style={{ color: colorTexto }}>{children}</Texto> : children}
      </View>
    </View>
  );
}
