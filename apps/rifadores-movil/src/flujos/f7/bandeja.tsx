/**
 * Bandeja de Mensajes: tarjeta con filas de conversación, las acciones al deslizar y la fila del asistente.
 * El deslizamiento usa PanResponder (sin gesture-handler); las mismas acciones están en «mantener presionado» y en las
 * acciones de accesibilidad.
 */
import { Avatar } from "@clover/ui-movil";
import { Children, useEffect, useState, type ReactNode } from "react";
import { Animated, Image, PanResponder, StyleSheet, View } from "react-native";
import { Pressable } from "@clover/ui-movil";
import { useFoto } from "@/datos/fotos";
import { Icono, Insignia, Tarjeta, Texto, useTema, type NombreIcono } from "@/locales";
import { claro, color, espacio, esquina, sombra } from "@/tema";
import { iniciales, LogoAsistente, Resaltado } from "./chat";

export { iniciales };

export interface AccionDeslizar {
  texto: string;
  icono: NombreIcono;
  oscura?: boolean;
  onPress: () => void;
}

const ANCHO_ACCION = 88;

/** Fila que se desliza: a la izquierda muestra `derecha` (silenciar, archivar); a la derecha, `izquierda`. */
export function FilaDeslizable({ children, derecha = [], izquierda, abierta }: { children: ReactNode; derecha?: AccionDeslizar[]; izquierda?: AccionDeslizar; abierta?: boolean }) {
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

  const todas = [...derecha, ...(izquierda ? [izquierda] : [])];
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
        style={{ transform: [{ translateX: fila.x }], backgroundColor: claro.superficieElevada }}
        {...fila.handlers}
        accessibilityActions={todas.map((a) => ({ name: a.texto, label: a.texto }))}
        onAccessibilityAction={(e) => todas.find((a) => a.texto === e.nativeEvent.actionName)?.onPress()}
      >
        {children}
      </Animated.View>
    </View>
  );
}

function BotonDeslizar({ accion, onPress }: { accion: AccionDeslizar; onPress: () => void }) {
  const tinta = accion.oscura ? color.lienzo : color.sobreEnergia;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accion.texto} style={[estilos.accion, { backgroundColor: accion.oscura ? color.estructura : color.energia }]}>
      <Icono nombre={accion.icono} tamano={20} color={tinta} />
      <Texto nivel="rotulo" centrado style={{ color: tinta }}>
        {accion.texto}
      </Texto>
    </Pressable>
  );
}

// ---------------------------------------------------------------- Tarjeta y fila de conversación

/** Tarjeta blanca con filas de borde a borde (las acciones al deslizar llegan a la orilla) y una línea entre ellas. */
export function TarjetaFilas({ children }: { children: ReactNode }) {
  const tema = useTema();
  return (
    <View style={[esquina.tarjeta, sombra.tarjeta, { backgroundColor: tema.superficieElevada }]}>
      <View style={[esquina.tarjeta, { overflow: "hidden", paddingVertical: 5 }]}>
        {Children.toArray(children).map((h, i) => (
          <View key={i}>
            {i > 0 ? <View style={{ height: 1, marginHorizontal: espacio[4], backgroundColor: tema.borde }} /> : null}
            {h}
          </View>
        ))}
      </View>
    </View>
  );
}

export interface DatosFila {
  titulo: string;
  /** Una línea chica debajo del título («Creado por ti»). */
  segunda?: ReactNode;
  vista: ReactNode;
  cuando: string;
  sinLeer?: number;
  silenciada?: boolean;
  /** Lo buscado, para resaltarlo en el título. */
  termino?: string;
  avatar: { tipo: "persona"; nombre: string; foto?: string | undefined } | { tipo: "grupo"; id: string; foto: string } | { tipo: "icono"; icono: NombreIcono };
  etiqueta: string;
}

/** La foto de un grupo se baja con sesión: mientras llega, su ícono. */
function FotoGrupo({ id, foto, lado }: { id: string; foto: string; lado: 44 | 48 }) {
  const { uri } = useFoto(`grupo:${id}:${foto}`, (r) => r.leerFotoGrupo(id, foto));
  if (!uri) return <AvatarConversacion lado={lado} avatar={{ tipo: "icono", icono: "usuarios" }} />;
  return <Image source={{ uri }} style={[esquina.celda, { width: lado, height: lado }]} accessibilityIgnoresInvertColors />;
}

/** Quién es: círculo Menta para una persona; caja Menta para un grupo y Pino para el canal. */
export function AvatarConversacion({ avatar, lado = 48 }: { avatar: DatosFila["avatar"]; lado?: 44 | 48 }) {
  if (avatar.tipo === "persona") return <Avatar nombre={avatar.nombre} iniciales={iniciales(avatar.nombre)} imagen={avatar.foto} tamano={48} decorativo style={{ width: lado, height: lado, borderRadius: lado / 2 }} />;
  if (avatar.tipo === "grupo") return <FotoGrupo id={avatar.id} foto={avatar.foto} lado={lado} />;
  const canal = avatar.icono === "canal";
  return (
    <View style={[esquina.celda, { width: lado, height: lado, alignItems: "center", justifyContent: "center", backgroundColor: canal ? color.autoridad : color.energia }]}>
      <Icono nombre={avatar.icono} tamano={20} color={canal ? color.energia : color.sobreEnergia} />
    </View>
  );
}

export function FilaConversacion({ datos, onPress, onLargo }: { datos: DatosFila; onPress: () => void; onLargo?: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLargo}
      delayLongPress={350}
      accessibilityRole="button"
      accessibilityLabel={datos.etiqueta}
      accessibilityHint={onLargo ? "Mantén presionado para más acciones" : undefined}
      style={({ pressed }) => [estilos.fila, pressed ? { backgroundColor: claro.superficieHundida } : null]}
    >
      <AvatarConversacion avatar={datos.avatar} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Texto nivel="cuerpoFuerte" numberOfLines={1}>
          <Resaltado texto={datos.titulo} termino={datos.termino} />
        </Texto>
        {datos.segunda}
        {datos.vista}
      </View>
      <View style={estilos.derecha}>
        <Texto nivel="datoPie" tono="secundario">
          {datos.cuando}
        </Texto>
        {datos.sinLeer ? <Insignia valor={datos.sinLeer} /> : datos.silenciada ? <Icono nombre="silencio" tamano={16} color={claro.textoTerciario} etiqueta="Silenciada" /> : null}
      </View>
    </Pressable>
  );
}

/** Lo último que se dijo, en una línea: en negro si está sin leer. */
export function VistaPrevia({ texto, sinLeer, termino }: { texto: string; sinLeer?: boolean; termino?: string }) {
  return (
    <Texto nivel={sinLeer ? "pieFuerte" : "pie"} tono={sinLeer ? "primario" : "secundario"} numberOfLines={1}>
      <Resaltado texto={texto} termino={termino} />
    </Texto>
  );
}

// ---------------------------------------------------------------- Asistente y preguntas

export function FilaAsistente({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Asistente de Clover, inteligencia artificial. ¿En qué te ayudo con tu rifa?"
      style={({ pressed }) => [estilos.fila, pressed ? { backgroundColor: claro.superficieHundida } : null]}
    >
      <LogoAsistente tamano={48} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Texto nivel="cuerpoFuerte">Asistente de Clover</Texto>
        <Texto nivel="datoPie" tono="secundario">
          Inteligencia artificial
        </Texto>
        <Texto nivel="pie" tono="secundario" numberOfLines={1}>
          ¿En qué te ayudo con tu rifa?
        </Texto>
      </View>
    </Pressable>
  );
}

export function BandaPreguntas({ cuenta, onPress }: { cuenta: number; onPress: () => void }) {
  const titulo = cuenta === 1 ? "1 pregunta sin responder" : `${cuenta} preguntas sin responder`;
  return (
    <Tarjeta onPress={onPress} etiqueta={`${titulo}. Son públicas, en la ficha de tu rifa`} style={estilos.banda}>
      <Icono nombre="info" tamano={24} color={claro.textoSecundario} />
      <View style={{ flex: 1 }}>
        <Texto nivel="cuerpoFuerte">{titulo}</Texto>
        <Texto nivel="pie" tono="secundario">
          Son públicas, en la ficha de tu rifa
        </Texto>
      </View>
      <Icono nombre="adelante" tamano={20} color={claro.textoTerciario} />
    </Tarjeta>
  );
}

const estilos = StyleSheet.create({
  accion: { width: ANCHO_ACCION, alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 4 },
  fila: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 68, paddingHorizontal: espacio[4], paddingVertical: 10 },
  derecha: { alignSelf: "flex-start", alignItems: "flex-end", gap: 5, minWidth: 34, paddingTop: 3 },
  banda: { flexDirection: "row", alignItems: "center", paddingVertical: 14 },
});
