/**
 * Bandeja (R22, R25): Fila de conversación, Fila fijada del asistente, Banda de acceso con
 * contador y Acciones al deslizar. El deslizamiento usa PanResponder (sin gesture-handler);
 * las mismas acciones están en «mantener presionado» y en las acciones de accesibilidad.
 */
import { useEffect, useState, type ReactNode } from "react";
import { Animated, PanResponder, Pressable, StyleSheet, View } from "react-native";
import { Icono, Insignia, Texto, type NombreIcono } from "@/locales";
import { claro, color, esquina, espacio, margen } from "@/tema";
import { AvatarAsistente, FragmentoOculto } from "./chat";

export interface AccionDeslizar {
  texto: string;
  icono: NombreIcono;
  oscura?: boolean;
  onPress: () => void;
}

const ANCHO_ACCION = 80;

/** Fila que se desliza: a la izquierda muestra `derecha` (silenciar, archivar); a la derecha, `izquierda`. */
export function FilaDeslizable({
  children,
  derecha = [],
  izquierda,
  abierta,
}: {
  children: ReactNode;
  derecha?: AccionDeslizar[];
  izquierda?: AccionDeslizar;
  abierta?: boolean;
}) {
  const maxIzq = -ANCHO_ACCION * derecha.length;
  const maxDer = izquierda ? ANCHO_ACCION : 0;
  // Valor animado, posición de reposo y gesto viven en un solo objeto creado una vez.
  const [fila] = useState(() => {
    const x = new Animated.Value(abierta ? maxIzq : 0);
    let base = abierta ? maxIzq : 0;
    const mover = (destino: number) => {
      base = destino;
      Animated.spring(x, { toValue: destino, useNativeDriver: false, bounciness: 0 }).start();
    };
    const fijar = (destino: number) => {
      base = destino;
      x.setValue(destino);
    };
    const gesto = PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderMove: (_, g) => x.setValue(Math.max(maxIzq, Math.min(maxDer, base + g.dx))),
      onPanResponderRelease: (_, g) => {
        const fin = base + g.dx;
        if (fin < maxIzq / 2) mover(maxIzq);
        else if (maxDer && fin > maxDer / 2) mover(maxDer);
        else mover(0);
      },
      onPanResponderTerminate: () => mover(base),
    });
    return { x, mover, fijar, handlers: gesto.panHandlers };
  });
  useEffect(() => {
    fila.fijar(abierta ? maxIzq : 0);
  }, [abierta, maxIzq, fila]);

  const cerrarY = (a: AccionDeslizar) => () => {
    fila.mover(0);
    a.onPress();
  };

  return (
    <View style={{ overflow: "hidden" }}>
      <View style={[StyleSheet.absoluteFill, { flexDirection: "row" }]}>
        {izquierda ? <BotonDeslizar accion={izquierda} onPress={cerrarY(izquierda)} /> : null}
        <View style={{ flex: 1 }} />
        {derecha.map((a) => (
          <BotonDeslizar key={a.texto} accion={a} onPress={cerrarY(a)} />
        ))}
      </View>
      <Animated.View
        style={{ transform: [{ translateX: fila.x }], backgroundColor: color.papel }}
        {...fila.handlers}
        accessibilityActions={[...derecha, ...(izquierda ? [izquierda] : [])].map((a) => ({ name: a.texto, label: a.texto }))}
        onAccessibilityAction={(e) => [...derecha, ...(izquierda ? [izquierda] : [])].find((a) => a.texto === e.nativeEvent.actionName)?.onPress()}
      >
        {children}
      </Animated.View>
    </View>
  );
}

function BotonDeslizar({ accion, onPress }: { accion: AccionDeslizar; onPress: () => void }) {
  const tinta = accion.oscura ? color.papel : color.tinta;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={[estilos.accion, { backgroundColor: accion.oscura ? color.tinta : accion.icono === "check" ? claro.superficie2 : claro.linea }]}
    >
      <Icono nombre={accion.icono} tamano={24} color={tinta} />
      <Texto nivel="pie" style={{ color: tinta }}>
        {accion.texto}
      </Texto>
    </Pressable>
  );
}

// ---------------------------------------------------------------- Fila de conversación

export interface DatosFila {
  titulo: string;
  segunda: ReactNode;
  vista: ReactNode;
  cuando: string;
  sinLeer?: number;
  avatar: { tipo: "persona"; nombre: string } | { tipo: "icono"; icono: NombreIcono };
  etiqueta: string;
}

export function FilaConversacion({ datos, onPress, onLargo }: { datos: DatosFila; onPress: () => void; onLargo?: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLargo}
      accessibilityRole="button"
      accessibilityLabel={datos.etiqueta}
      accessibilityHint="Mantén presionado para más acciones"
      style={({ pressed }) => [estilos.fila, pressed && { backgroundColor: claro.superficie }]}
    >
      {datos.avatar.tipo === "persona" ? (
        <View style={estilos.avatarPersona}>
          <Texto nivel="cuerpoFuerte">{iniciales(datos.avatar.nombre)}</Texto>
        </View>
      ) : (
        <View style={estilos.avatarIcono}>
          <Icono nombre={datos.avatar.icono} tamano={24} />
        </View>
      )}
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: "row", gap: espacio[2], alignItems: "baseline" }}>
          <Texto nivel="cuerpoFuerte" numberOfLines={1} style={{ flex: 1 }}>
            {datos.titulo}
          </Texto>
          <Texto nivel="pie" mono tono="secundario">
            {datos.cuando}
          </Texto>
        </View>
        {datos.segunda}
        <View style={{ flexDirection: "row", gap: espacio[2], alignItems: "center" }}>
          <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: espacio[1], overflow: "hidden" }}>{datos.vista}</View>
          {datos.sinLeer ? <Insignia valor={datos.sinLeer} /> : null}
        </View>
      </View>
    </Pressable>
  );
}

export const iniciales = (alias: string) =>
  alias
    .replace(/[^a-záéíóúñ.\s_]/gi, "")
    .split(/[.\s_]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");

/** Vista previa a una línea; «Enlace oculto» y «Teléfono oculto» se pintan como fragmento oculto. */
export function VistaPrevia({ texto, automatica }: { texto: string; automatica?: boolean }) {
  const oculto = /(Enlace oculto|Teléfono oculto)$/.exec(texto);
  const antes = oculto ? texto.slice(0, oculto.index).trim() : texto;
  return (
    <>
      {automatica ? <Icono nombre="automatica" tamano={16} color={claro.texto2} /> : null}
      <Texto tono="secundario" numberOfLines={1} style={{ flexShrink: 1 }}>
        {antes}
      </Texto>
      {oculto ? <FragmentoOculto aviso={oculto[1] === "Enlace oculto" ? "enlace-pago" : "telefono"} /> : null}
    </>
  );
}

// ---------------------------------------------------------------- Fila fijada y banda

export function FilaAsistente({ onPress }: { onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Asistente de Clover, inteligencia artificial. Fijado" style={estilos.asistente}>
      <AvatarAsistente tamano={48} />
      <View style={{ flex: 1, gap: 2 }}>
        <Texto nivel="cuerpoFuerte">Asistente de Clover</Texto>
        <Texto nivel="pie" tono="secundario">
          Inteligencia artificial
        </Texto>
        <Texto numberOfLines={1}>Te ayudo con tus rifas, tus videos y tus respuestas.</Texto>
      </View>
      <Icono nombre="fijar" tamano={16} etiqueta="Fijado" />
    </Pressable>
  );
}

export function BandaPreguntas({ cuenta, onPress }: { cuenta: number; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Tienes ${cuenta} preguntas sin responder. Son públicas.`} style={estilos.banda}>
      <View style={estilos.avatarIcono}>
        <Icono nombre="preguntar" tamano={24} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Texto nivel="cuerpoFuerte">
          Tienes <Texto nivel="cuerpoFuerte" mono>{cuenta}</Texto> preguntas sin responder
        </Texto>
        <Texto nivel="pie" tono="secundario">
          Son públicas: las ven todos en la ficha de la rifa.
        </Texto>
      </View>
      <Icono nombre="adelante" tamano={20} />
    </Pressable>
  );
}


const estilos = StyleSheet.create({
  accion: { width: ANCHO_ACCION, alignItems: "center", justifyContent: "center", gap: 4 },
  fila: { flexDirection: "row", gap: espacio[3], paddingHorizontal: margen, paddingVertical: espacio[3], borderBottomWidth: 1, borderBottomColor: claro.linea },
  avatarPersona: { width: 48, height: 48, borderRadius: 24, backgroundColor: claro.superficie2, alignItems: "center", justifyContent: "center" },
  avatarIcono: { ...esquina.s, width: 48, height: 48, backgroundColor: claro.superficie2, alignItems: "center", justifyContent: "center" },
  asistente: { flexDirection: "row", gap: espacio[3], alignItems: "center", backgroundColor: claro.superficie, paddingHorizontal: margen, paddingVertical: espacio[4] },
  banda: { ...esquina.m, flexDirection: "row", alignItems: "center", gap: espacio[3], borderWidth: 1, borderColor: claro.linea, padding: espacio[4], marginHorizontal: margen },
});
