/** Bloques de contenido de `@clover/ui-movil` con los nombres de propiedades que usan las pantallas de esta app. */
import {
  Avatar as AvatarBase,
  BarraPasos as BarraPasosBase,
  CajaIcono as CajaIconoBase,
  Etiqueta as EtiquetaBase,
  FotoPremio,
  Icono,
  QrMarcador,
  Resumen as ResumenBase,
  SelloGarantias as SelloBase,
  Verificado as VerificadoBase,
  useReducirMovimiento,
  useTraduccion,
  type EstadoPaso,
  type NivelGarantias,
  type TamanoAvatar,
  type TonoEtiqueta,
} from "@clover/ui-movil";
import { useContext, createContext, type ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { Pressable, VistaConEtiqueta } from "@clover/ui-movil";
import { color, espacio, esquina, medida, radio, sombra } from "../tema";
import type { NombreIcono } from "./Icono";
import { Texto, useTema } from "./Texto";

export type { NivelGarantias, TonoEtiqueta };
export { FotoPremio };

/* ---------- Tarjeta ---------- */

/** Tarjeta blanca con aro y Esquina Ganadora. `gris`: hundida, para lo que ya pasó o lo secundario. */
export function Tarjeta({
  children,
  gris,
  style,
  onPress,
  onLongPress,
  etiqueta,
  testID,
}: {
  children: ReactNode;
  gris?: boolean;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  onLongPress?: () => void;
  etiqueta?: string;
  testID?: string;
}) {
  const tema = useTema();
  const reducir = useReducirMovimiento();
  const estilo: StyleProp<ViewStyle> = [
    { padding: espacio[4], backgroundColor: gris ? tema.superficieHundida : tema.superficieElevada },
    esquina.tarjeta,
    gris ? null : sombra.tarjeta,
    style,
  ];
  if (!onPress) return <View testID={testID} style={estilo}>{children}</View>;
  return (
    <Pressable
      testID={testID}
      onPress={onPress} onLongPress={onLongPress}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      style={({ pressed }) => [estilo, pressed && !reducir ? { transform: [{ scale: 0.985 }] } : null]}
    >
      {children}
    </Pressable>
  );
}

const EnGrupo = createContext(false);
const igual = (texto: string) => texto;

/** Tarjeta que agrupa filas: las separa una línea y la última va sin ella. */
export function Grupo({ children, style, testID }: { children: ReactNode; style?: StyleProp<ViewStyle>; testID?: string }) {
  const tema = useTema();
  return (
    <EnGrupo.Provider value>
      <View testID={testID} style={[{ backgroundColor: tema.superficieElevada }, esquina.tarjeta, sombra.tarjeta, style]}>
        <View style={[esquina.tarjeta, { overflow: "hidden" }]}>
          <View style={{ paddingHorizontal: espacio[4], paddingVertical: espacio[1], marginBottom: -1 }}>{children}</View>
        </View>
      </View>
    </EnGrupo.Provider>
  );
}

/* ---------- Rótulo, etiqueta, sello, verificado ---------- */

export function Rotulo({ children, style }: { children: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={style}>
      <Texto nivel="rotulo" tono="2">
        {children}
      </Texto>
    </View>
  );
}

export function Etiqueta({ children, tono = "neutra", icono, style }: { children: string; tono?: TonoEtiqueta; icono?: NombreIcono; style?: StyleProp<ViewStyle> }) {
  return (
    <EtiquetaBase tono={tono} icono={icono} style={[{ alignSelf: "flex-start" }, style]}>
      {children}
    </EtiquetaBase>
  );
}

/** El sello dice el nivel, nunca una cuenta. Con `onPress` abre las garantías. */
export function SelloGarantias({ nivel, resolucion, onPress, transparente }: { nivel: NivelGarantias; resolucion?: string; onPress?: () => void; transparente?: boolean }) {
  const sello = <SelloBase nivel={nivel} resolucion={resolucion} transparente={transparente} />;
  if (!onPress) return <View style={{ alignSelf: "flex-start" }}>{sello}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${nivel === "cinco" ? "5 garantías" : "Verificada por Clover"}. Ver garantías`}
      hitSlop={12}
      style={{ alignSelf: "flex-start" }}
    >
      {sello}
    </Pressable>
  );
}

export function Verificado({ texto = "Verificado" }: { texto?: string }) {
  return <VerificadoBase etiqueta={texto} />;
}

/* ---------- Progreso y pasos ---------- */

/** Barra de avance con textos debajo. */
export function Progreso({ valor, izquierda, derecha, fina, etiqueta }: { valor: number; izquierda?: string; derecha?: string; fina?: boolean; etiqueta?: string }) {
  const tema = useTema();
  const v = Math.max(0, Math.min(100, valor));
  return (
    <VistaConEtiqueta
      style={{ gap: 6 }}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={etiqueta ?? [izquierda, derecha].filter(Boolean).join(", ")}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(v) }}
    >
      <View style={{ height: fina ? 6 : 8, borderRadius: radio.pildora, backgroundColor: tema.superficieHundida, overflow: "hidden" }}>
        <View style={{ width: `${v}%`, height: "100%", borderRadius: radio.pildora, backgroundColor: color.protagonista }} />
      </View>
      {izquierda || derecha ? (
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: espacio[2] }}>
          <Texto nivel="rotulo">{izquierda ?? ""}</Texto>
          {derecha ? (
            <Texto nivel="rotulo" tono="2">
              {derecha}
            </Texto>
          ) : null}
        </View>
      ) : null}
    </VistaConEtiqueta>
  );
}

export function BarraPasos({ total, actual, titulo }: { total: number; actual: number; titulo?: string }) {
  return <BarraPasosBase actual={actual} total={total} titulo={titulo} />;
}

export type EstadoPasoVisual = EstadoPaso;

export interface PasoVisual {
  titulo: string;
  estado: EstadoPasoVisual;
  fecha?: string;
  texto?: string;
  accion?: ReactNode;
}

const ESTADO_HABLADO: Record<EstadoPasoVisual, string> = { hecho: "hecho", actual: "en curso", observacion: "con observaciones", pendiente: "pendiente" };

/** Línea de tiempo: hecho en Trébol con chulo, actual en negro, pendiente con aro. */
export function Pasos({ pasos }: { pasos: PasoVisual[] }) {
  const tema = useTema();
  return (
    <View>
      {pasos.map((p, i) => {
        const ultimo = i === pasos.length - 1;
        const fondo =
          p.estado === "hecho" ? color.protagonista : p.estado === "actual" ? tema.accion : p.estado === "observacion" ? tema.alertaSuave : "transparent";
        return (
          <VistaConEtiqueta
            key={i}
            style={{ flexDirection: "row", gap: 14, paddingBottom: ultimo ? 0 : espacio[5] }}
            accessible={!p.accion}
            accessibilityLabel={`${p.titulo}, ${ESTADO_HABLADO[p.estado]}${p.fecha ? `, ${p.fecha}` : ""}${p.texto ? `. ${p.texto}` : ""}`}
          >
            {ultimo ? null : (
              <View
                style={{ position: "absolute", left: 11, top: 24, bottom: 0, width: 2, backgroundColor: p.estado === "hecho" ? color.protagonista : tema.borde }}
              />
            )}
            <View
              style={{
                width: 24,
                height: 24,
                borderRadius: 12,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: fondo,
                borderWidth: p.estado === "pendiente" ? 2 : 0,
                borderColor: tema.bordeControl,
              }}
            >
              {p.estado === "hecho" ? <Icono nombre="check" tamano={16} color={color.sobreProtagonista} /> : null}
              {p.estado === "observacion" ? <Icono nombre="alerta" tamano={16} color={tema.alertaTexto} /> : null}
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Texto nivel="cuerpoFuerte" tono={p.estado === "pendiente" ? "2" : "1"}>
                {p.titulo}
              </Texto>
              {p.fecha ? (
                <Texto nivel="datoPie" tono="2">
                  {p.fecha}
                </Texto>
              ) : null}
              {p.texto ? (
                <Texto nivel="pie" tono="2">
                  {p.texto}
                </Texto>
              ) : null}
              {p.accion}
            </View>
          </VistaConEtiqueta>
        );
      })}
    </View>
  );
}

/* ---------- Lista y resumen ---------- */

export interface PropsFila {
  titulo: string;
  detalle?: string;
  icono?: NombreIcono;
  /** Va en lugar del ícono: una foto, un avatar. */
  izquierda?: ReactNode;
  derecha?: ReactNode;
  /** Muestra la flecha si hay onPress y no hay nada a la derecha que la reemplace. */
  onPress?: () => void;
  sinFlecha?: boolean;
  linea?: boolean;
  etiqueta?: string;
  testID?: string;
}

/** Fila de lista con ícono en caja Menta, textos y flecha. Va dentro de un `Grupo` o suelta. */
export function Fila({ titulo, detalle, icono, izquierda, derecha, onPress, sinFlecha, linea = true, etiqueta, testID }: PropsFila) {
  const tema = useTema();
  const traducir = useTraduccion() ?? igual;
  const enGrupo = useContext(EnGrupo);
  const contenido = (
    <>
      {izquierda ?? (icono ? <CajaIconoBase icono={icono} tamanoIcono={20} /> : null)}
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <Texto nivel="cuerpoFuerte">{titulo}</Texto>
        {detalle ? (
          <Texto nivel="pie" tono="2">
            {detalle}
          </Texto>
        ) : null}
      </View>
      {derecha ? <View style={{ alignSelf: "center", flexShrink: 0 }}>{derecha}</View> : null}
      {onPress && !sinFlecha ? <Icono nombre="adelante" tamano={20} color={tema.textoTerciario} /> : null}
    </>
  );
  const estilo: ViewStyle = {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: 60,
    paddingVertical: 10,
    borderBottomWidth: linea ? 1 : 0,
    borderBottomColor: tema.borde,
  };
  if (!onPress) return <View testID={testID} style={estilo}>{contenido}</View>;
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={etiqueta ?? (detalle ? `${traducir(titulo)}, ${traducir(detalle)}` : traducir(titulo))}
      style={({ pressed }) => [
        estilo,
        pressed ? { backgroundColor: tema.superficieHundida } : null,
        // En la tarjeta, lo pulsado llega a los bordes.
        enGrupo ? { marginHorizontal: -espacio[4], paddingHorizontal: espacio[4] } : null,
      ]}
    >
      {contenido}
    </Pressable>
  );
}

export function Resumen({ filas, total }: { filas: { rotulo: string; valor: string }[]; total?: { rotulo: string; valor: string } }) {
  return (
    <ResumenBase
      filas={filas.map((f) => ({ etiqueta: f.rotulo, valor: f.valor }))}
      total={total ? { etiqueta: total.rotulo, valor: total.valor } : undefined}
    />
  );
}

/** Pares etiqueta y dato, en dos columnas si caben. */
export function Datos({ pares, columnas = 2 }: { pares: { rotulo: string; valor: string }[]; columnas?: 1 | 2 }) {
  return (
    <View style={{ flexDirection: columnas === 2 ? "row" : "column", flexWrap: "wrap", rowGap: 14, columnGap: espacio[4] }}>
      {pares.map((p) => (
        <VistaConEtiqueta key={p.rotulo} style={{ width: columnas === 2 ? "46%" : "100%", flexGrow: 1 }} accessible accessibilityLabel={`${p.rotulo}: ${p.valor}`}>
          <Texto nivel="rotulo" tono="2">
            {p.rotulo}
          </Texto>
          <Texto nivel="h3">{p.valor}</Texto>
        </VistaConEtiqueta>
      ))}
    </View>
  );
}

/* ---------- Avatar, QR, ícono en caja ---------- */

const TAMANOS_AVATAR: TamanoAvatar[] = [32, 40, 48, 64, 72];

/** Personas en círculo Menta; rifadores y empresas con Esquina Ganadora en Pino. */
export function Avatar({ iniciales, foto, tamano = 40, empresa }: { iniciales: string; foto?: string | null; tamano?: number; empresa?: boolean }) {
  const cercano = TAMANOS_AVATAR.reduce((a, b) => (Math.abs(b - tamano) < Math.abs(a - tamano) ? b : a));
  const avatar = <AvatarBase nombre={iniciales} iniciales={iniciales} imagen={foto ?? undefined} tamano={cercano} rifador={empresa} decorativo />;
  if (cercano === tamano) return avatar;
  return (
    <View style={{ width: tamano, height: tamano, alignItems: "center", justifyContent: "center" }}>
      <View style={{ transform: [{ scale: tamano / cercano }] }}>{avatar}</View>
    </View>
  );
}

/** QR sobre blanco, con su nombre para el lector de pantalla. */
export function Qr({ tamano = 112, etiqueta }: { tamano?: number; etiqueta: string }) {
  return (
    <VistaConEtiqueta accessible accessibilityRole="image" accessibilityLabel={etiqueta} style={{ width: tamano, height: tamano }}>
      <QrMarcador tamano={tamano} />
    </VistaConEtiqueta>
  );
}

export function CajaIcono({ icono, grande, tono }: { icono: NombreIcono; grande?: boolean; tono?: "gris" | "tinta" | "verde" }) {
  return <CajaIconoBase icono={icono} tamano={grande ? "l" : "m"} tono={tono} tamanoIcono={grande ? 32 : 20} />;
}

/* ---------- Sección ---------- */

/** Título de sección con su enlace a la derecha. */
export function Seccion({
  titulo,
  detalle,
  accion,
  children,
  style,
}: {
  titulo?: string;
  /** Una frase bajo el título. */
  detalle?: string;
  /** Un nodo, o el texto y la acción del enlace. */
  accion?: ReactNode | { texto: string; onPress: () => void };
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const enlace =
    accion && typeof accion === "object" && "onPress" in accion && "texto" in accion ? (
      <Enlace onPress={accion.onPress}>{accion.texto}</Enlace>
    ) : (
      (accion as ReactNode)
    );
  return (
    <View style={[{ gap: espacio[3] }, style]}>
      {titulo ? (
        <View style={{ gap: 2 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: espacio[3], minHeight: 28 }}>
            <Texto nivel="h2" style={{ flexShrink: 1 }}>
              {titulo}
            </Texto>
            {enlace}
          </View>
          {detalle ? (
            <Texto nivel="pie" tono="2">
              {detalle}
            </Texto>
          ) : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** Enlace subrayado en Pino de 14, con 48 de área táctil. `enFila`: a la derecha de una fila, centrado con ella. */
export function Enlace({ children, onPress, etiqueta, centrado, enFila, peligro, testID }: { /** En rojo: quita o borra algo. */ peligro?: boolean; children: string; onPress: () => void; etiqueta?: string; centrado?: boolean; enFila?: boolean; testID?: string }) {
  const tema = useTema();
  const traducir = useTraduccion() ?? igual;
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={traducir(etiqueta ?? children)}
      hitSlop={{ top: 14, bottom: 14, left: 8, right: 8 }}
      style={({ pressed }) => [
        { alignSelf: centrado || enFila ? "center" : "flex-start", borderBottomWidth: 1.5, borderBottomColor: peligro ? tema.alertaTexto : tema.textoSecundario, opacity: pressed ? 0.6 : 1 },
      ]}
    >
      <Texto nivel="pieFuerte" tono={peligro ? "error" : "verde"}>
        {children}
      </Texto>
    </Pressable>
  );
}

export function Separador() {
  const tema = useTema();
  return <View style={{ height: 1, backgroundColor: tema.borde }} />;
}

export const AREA_TACTIL = medida.areaTactil;
