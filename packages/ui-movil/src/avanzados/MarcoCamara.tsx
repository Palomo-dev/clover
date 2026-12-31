import { useEffect, useState, type ReactNode } from "react";
import { Animated, Easing, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from "react-native";
import { VistaConEtiqueta, Text } from "../base/nativo";
import { color, espacio, esquina } from "@clover/tokens";
import type { NombreIcono } from "@clover/tokens/iconos";
import { Boton, CajaIcono, Negativo, useReducirMovimiento, useTema } from "../base";
import { usarControladorNativo } from "../base/movimiento";
import { sans, titular } from "./_comun";

export type ModoCamara = "qr" | "documento" | "rostro";
export type EstadoCamara = "pidiendo-permiso" | "denegado" | "listo" | "leyendo" | "error";

export interface MarcoCamaraProps {
  /** qr (cuadrado), documento (proporción de la cédula) o rostro (óvalo vertical). */
  modo: ModoCamara;
  estado: EstadoCamara;
  /** Qué hacer, en una frase: «Apunta al QR del talón del boleto». Se anuncia al cambiar. */
  instruccion: string;
  /** La vista de la cámara que pone la app (por ejemplo `CameraView` de expo-camera). Se ve en listo y leyendo. */
  children?: ReactNode;
  /** Botón «Permitir la cámara» en `pidiendo-permiso`. */
  alPermitir?: () => void;
  /** Botón «Intentar de nuevo» en `denegado` y `error`. */
  alReintentar?: () => void;
  /** Solo móvil: botón «Abrir ajustes» en `denegado` (por ejemplo `Linking.openSettings()`). */
  alAbrirAjustes?: () => void;
  /** Alternativa sin cámara, visible en todos los estados: «Subir un archivo». La app abre el selector. */
  alUsarArchivo?: () => void;
  /** Detalle del error, por ejemplo «El QR está borroso». */
  mensajeError?: string;
  /** Acción extra junto a «Subir un archivo», por ejemplo «Escribir el código». */
  accionAlterna?: ReactNode;
  /** Solo móvil: alto del visor. Por defecto 360. */
  alto?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const NOMBRE_MODO: Record<ModoCamara, string> = { qr: "el QR", documento: "el documento", rostro: "tu cara" };
const ICONO_MODO: Record<ModoCamara, NombreIcono> = { qr: "escanear", documento: "cedula", rostro: "prueba-vida" };
const PARA_QUE: Record<ModoCamara, string> = {
  qr: "La usamos solo para leer el QR del boleto. No guardamos video.",
  documento: "La usamos para tomar la foto de tu documento. Solo la ven quienes verifican tu identidad.",
  rostro: "La usamos para comprobar que eres tú. No publicamos tu foto.",
};

/** Tamaño de la guía según el modo y el visor. */
export const tamanoGuia = (modo: ModoCamara, ancho: number, alto: number): { w: number; h: number } => {
  if (modo === "qr") {
    const lado = Math.round(Math.min(ancho * 0.64, alto * 0.64));
    return { w: lado, h: lado };
  }
  if (modo === "documento") {
    const w = Math.round(Math.min(ancho * 0.86, alto * 0.9 * 1.586));
    return { w, h: Math.round(w / 1.586) }; // ID-1: 85,6 × 54 mm
  }
  const h = Math.round(Math.min(alto * 0.78, ancho * 0.6 * 1.3));
  return { w: Math.round(h / 1.3), h };
};

const LARGO = 32;
const GROSOR = 4;

/** Las cuatro esquinas de la guía: tres redondeadas y la superior derecha recta (esquina ganadora). */
function Esquinas({ colorTrazo }: { colorTrazo: string }) {
  const r = 20;
  const base = { position: "absolute" as const, width: LARGO, height: LARGO, borderColor: colorTrazo };
  return (
    <>
      <View style={[base, { top: 0, left: 0, borderTopWidth: GROSOR, borderLeftWidth: GROSOR, borderTopLeftRadius: r }]} />
      <View
        testID="marco-esquina-ganadora"
        style={[base, { top: 0, right: 0, borderTopWidth: GROSOR, borderRightWidth: GROSOR, borderTopRightRadius: 0 }]}
      />
      <View style={[base, { bottom: 0, right: 0, borderBottomWidth: GROSOR, borderRightWidth: GROSOR, borderBottomRightRadius: r }]} />
      <View style={[base, { bottom: 0, left: 0, borderBottomWidth: GROSOR, borderLeftWidth: GROSOR, borderBottomLeftRadius: r }]} />
    </>
  );
}

/** Barrido que recorre la guía mientras lee. Con «reducir movimiento» queda quieto en el centro. */
function Barrido({ h, w, reducir }: { h: number; w: number; reducir: boolean }) {
  const [avance] = useState(() => new Animated.Value(0.5));
  useEffect(() => {
    if (reducir) {
      avance.setValue(0.5);
      return undefined;
    }
    avance.setValue(0);
    const ciclo = Animated.loop(
      Animated.sequence([
        Animated.timing(avance, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.quad), useNativeDriver: usarControladorNativo }),
        Animated.timing(avance, { toValue: 0, duration: 1600, easing: Easing.inOut(Easing.quad), useNativeDriver: usarControladorNativo }),
      ]),
    );
    ciclo.start();
    return () => ciclo.stop();
  }, [avance, reducir]);
  return (
    <Animated.View
      testID={reducir ? "marco-barrido-quieto" : "marco-barrido-animado"}
      pointerEvents="none"
      style={{
        position: "absolute",
        left: w * 0.06,
        width: w * 0.88,
        height: 3,
        borderRadius: 2,
        top: 0,
        backgroundColor: color.protagonista,
        transform: [{ translateY: avance.interpolate({ inputRange: [0, 1], outputRange: [h * 0.08, h * 0.92] }) }],
      }}
    />
  );
}

/**
 * Marco de cámara para escanear un QR, fotografiar un documento o tomar una selfie (C13, C15, R3).
 * Componente nuevo: el diseño solo tenía el ícono y `cl-carga`. Es solo el marco (la app pone la cámara).
 * Va en negativo. Mientras lee, la guía pasa a Verde Trébol (progreso). Sin rojo: los errores van con
 * ícono y palabra. Siempre ofrece subir un archivo.
 */
export function MarcoCamara(props: MarcoCamaraProps) {
  return (
    <Negativo style={[esquina.bloque, { overflow: "hidden", backgroundImage: FONDO }, props.style]} testID={props.testID}>
      <Contenido {...props} />
    </Negativo>
  );
}

/** El visor apagado: verde casi negro, para que la guía blanca se lea. */
const FONDO = "linear-gradient(180deg, #26302C, #151B18)";

function Contenido({
  modo,
  estado,
  instruccion,
  children,
  alPermitir,
  alReintentar,
  alAbrirAjustes,
  alUsarArchivo,
  mensajeError,
  accionAlterna,
  alto = 360,
}: MarcoCamaraProps) {
  const tema = useTema();
  const reducir = useReducirMovimiento();
  const [ancho, setAncho] = useState(320);
  const conVista = estado === "listo" || estado === "leyendo";
  const leyendo = estado === "leyendo";
  const guia = tamanoGuia(modo, ancho, alto);
  const trazo = leyendo ? color.protagonista : color.lienzo;
  const medir = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w > 0 && w !== ancho) setAncho(w);
  };

  return (
    <VistaConEtiqueta
      accessibilityLabel={`Cámara para ${NOMBRE_MODO[modo]}`}
      accessibilityState={{ busy: leyendo }}
      style={{ padding: espacio[4], gap: espacio[4] }}
    >
      <View
        onLayout={medir}
        style={{
          minHeight: conVista ? alto : undefined,
          height: conVista ? alto : undefined,
          ...esquina.tarjeta,
          overflow: "hidden",
          backgroundColor: "rgba(0,0,0,.36)",
          alignItems: "center",
          justifyContent: "center",
          paddingVertical: conVista ? 0 : espacio[6],
          paddingHorizontal: conVista ? 0 : espacio[4],
        }}
      >
        {conVista && children ? (
          <View style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}>{children}</View>
        ) : null}

        {conVista ? (
          <View
            testID="marco-guia"
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{ width: guia.w, height: guia.h }}
          >
            {modo === "rostro" ? (
              <View
                testID="marco-ovalo"
                style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, borderWidth: GROSOR, borderColor: trazo, borderRadius: guia.w }}
              />
            ) : (
              <Esquinas colorTrazo={trazo} />
            )}
            {leyendo ? <Barrido w={guia.w} h={guia.h} reducir={reducir} /> : null}
          </View>
        ) : (
          <View style={{ alignItems: "center", gap: espacio[3] }}>
            <CajaIcono tamano="l" icono={estado === "error" ? "error-circulo" : estado === "denegado" ? "candado" : ICONO_MODO[modo]} />
            {estado === "pidiendo-permiso" ? (
              <>
                <Text accessibilityRole="header" style={[titular(800), { color: tema.texto, textAlign: "center" }]}>
                  Necesitamos tu cámara
                </Text>
                <Text style={[sans("cuerpo"), { color: tema.textoTerciario, textAlign: "center" }]}>{PARA_QUE[modo]}</Text>
                {alPermitir ? (
                  <Boton icono="camara" onPress={alPermitir} style={{ alignSelf: "center" }}>
                    Permitir la cámara
                  </Boton>
                ) : null}
              </>
            ) : null}
            {estado === "denegado" ? (
              <>
                <Text accessibilityRole="header" style={[titular(800), { color: tema.texto, textAlign: "center" }]}>
                  La cámara está bloqueada
                </Text>
                <Text style={[sans("cuerpo"), { color: tema.textoTerciario, textAlign: "center" }]}>
                  Actívala en los ajustes del teléfono y vuelve a intentarlo, o sube un archivo.
                </Text>
                {alAbrirAjustes ? (
                  <Boton icono="ajustes" onPress={alAbrirAjustes} style={{ alignSelf: "center" }}>
                    Abrir ajustes
                  </Boton>
                ) : null}
                {alReintentar ? (
                  <Boton variante={alAbrirAjustes ? "secundario" : "principal"} onPress={alReintentar} style={{ alignSelf: "center" }}>
                    Intentar de nuevo
                  </Boton>
                ) : null}
              </>
            ) : null}
            {estado === "error" ? (
              <>
                <View accessible accessibilityRole="alert" accessibilityLiveRegion="assertive" style={{ alignItems: "center", gap: espacio[3] }}>
                  <Text style={[titular(800), { color: tema.texto, textAlign: "center" }]}>{`No pudimos leer ${NOMBRE_MODO[modo]}`}</Text>
                  <Text style={[sans("cuerpo"), { color: tema.textoTerciario, textAlign: "center" }]}>
                    {mensajeError ?? "Revisa la luz y que no haya reflejos."}
                  </Text>
                </View>
                {alReintentar ? (
                  <Boton onPress={alReintentar} style={{ alignSelf: "center" }}>
                    Intentar de nuevo
                  </Boton>
                ) : null}
              </>
            ) : null}
          </View>
        )}
      </View>

      {/* Instrucción en texto: se anuncia al cambiar. Fuera del visor, solo para lectores de pantalla. */}
      <VistaConEtiqueta accessibilityLiveRegion="polite" accessible accessibilityLabel={leyendo ? `Leyendo… ${instruccion}` : instruccion}>
        {conVista ? (
          <Text testID="marco-instruccion" style={[sans("cuerpo", "seminegrita"), { color: tema.texto, textAlign: "center" }]}>
            {leyendo ? <Text style={[sans("cuerpo", "seminegrita"), { color: tema.textoSecundario }]}>Leyendo… </Text> : null}
            {instruccion}
          </Text>
        ) : null}
      </VistaConEtiqueta>

      {alUsarArchivo || accionAlterna ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: espacio[2] }}>
          {alUsarArchivo ? (
            <Boton variante="texto" icono="subir" onPress={alUsarArchivo}>
              Subir un archivo
            </Boton>
          ) : null}
          {accionAlterna}
        </View>
      ) : null}
    </VistaConEtiqueta>
  );
}
