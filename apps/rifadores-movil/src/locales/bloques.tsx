/** Bloques de contenido de `@clover/ui-movil` con los nombres de propiedades que usan las pantallas de esta app. */
import type { OrigenPorcentaje } from "@clover/datos-rifadores";
import {
  Aviso as AvisoBase,
  Avatar as AvatarBase,
  Bloque,
  CajaIcono,
  CifraMonumental,
  Etiqueta as EtiquetaBase,
  FotoPremio,
  Icono,
  SelloGarantias,
  useReducirMovimiento,
  useTraduccion,
  type EstadoPaso,
  type TamanoAvatar,
  type TonoEtiqueta,
} from "@clover/ui-movil";
import { Children, createContext, useContext, type ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { Pressable, VistaConEtiqueta } from "@clover/ui-movil";
import { color, espacio, esquina, radio, sombra } from "../tema";
import type { NombreIcono } from "./Icono";
import { ProveedorTema, Texto, useTema } from "./Texto";

export { Bloque, CajaIcono, CifraMonumental, FotoPremio, SelloGarantias };

/* ---------- Tarjeta y secciones ---------- */

export interface PropsTarjeta {
  children: ReactNode;
  /** `borde`: blanca con aro. `gris`: hundida, para lo que ya pasó. `tinta`: negra. `menta`: lo que se arma o viene. */
  variante?: "borde" | "gris" | "tinta" | "menta";
  onPress?: () => void;
  etiqueta?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Tarjeta con Esquina Ganadora. Si es tocable, se encoge un poco al pulsarla. */
export function Tarjeta({ children, variante = "borde", onPress, etiqueta, style, testID }: PropsTarjeta) {
  const tema = useTema();
  const reducir = useReducirMovimiento();
  const traducir = useTraduccion();
  const fondo = { borde: tema.superficieElevada, gris: tema.superficieHundida, tinta: color.estructura, menta: color.energia }[variante];
  const estilo: StyleProp<ViewStyle> = [
    { padding: espacio[4], gap: espacio[3], backgroundColor: fondo },
    esquina.tarjeta,
    variante === "borde" ? sombra.tarjeta : null,
    style,
  ];
  const cuerpo = onPress ? (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={etiqueta && traducir ? traducir(etiqueta) : etiqueta}
      style={({ pressed }) => [estilo, pressed && !reducir ? { transform: [{ scale: 0.985 }] } : null]}
    >
      {children}
    </Pressable>
  ) : (
    <View testID={testID} style={estilo}>
      {children}
    </View>
  );
  if (variante === "tinta") return <ProveedorTema nombre="negativo">{cuerpo}</ProveedorTema>;
  if (variante === "menta") return <ProveedorTema nombre="menta">{cuerpo}</ProveedorTema>;
  return cuerpo;
}

const EnGrupo = createContext(false);

/** Tarjeta que agrupa filas: las separa una línea y la última va sin ella. */
export function Grupo({ children, style, testID }: { children: ReactNode; style?: StyleProp<ViewStyle>; testID?: string }) {
  const tema = useTema();
  return (
    <EnGrupo.Provider value>
      <View testID={testID} style={[{ backgroundColor: tema.superficieElevada }, esquina.tarjeta, sombra.tarjeta, style]}>
        <View style={[esquina.tarjeta, { overflow: "hidden" }]}>
          <View style={{ paddingVertical: espacio[1] }}>
            {/* La línea de la última fila queda fuera del recorte. */}
            <View style={{ overflow: "hidden" }}>
              <View style={{ paddingHorizontal: espacio[4], marginBottom: -1 }}>{children}</View>
            </View>
          </View>
        </View>
      </View>
    </EnGrupo.Provider>
  );
}

/** Título de sección con lo que va a su derecha (un `Enlace`, una cuenta) y una frase opcional debajo. */
export function Seccion({ titulo, detalle, accion, children, style }: { titulo?: string; detalle?: string; accion?: ReactNode; children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ gap: espacio[3] }, style]}>
      {titulo ? (
        <View style={{ gap: 2 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: espacio[3], minHeight: 28 }}>
            <Texto nivel="h2" style={{ flexShrink: 1 }}>
              {titulo}
            </Texto>
            {accion ? <View>{accion}</View> : null}
          </View>
          {detalle ? (
            <Texto nivel="pie" tono="secundario">
              {detalle}
            </Texto>
          ) : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}

export function Separador({ sobreTinta }: { sobreTinta?: boolean }) {
  const tema = useTema();
  return <View style={{ height: 1, backgroundColor: sobreTinta ? "rgba(255,255,255,.16)" : tema.borde }} />;
}

/** Enlace subrayado en Pino de 14, con 48 de área táctil. `enFila`: a la derecha de una fila, centrado con ella. */
export function Enlace({ children, onPress, etiqueta, centrado, enFila, testID }: { children: string; onPress: () => void; etiqueta?: string; centrado?: boolean; enFila?: boolean; testID?: string }) {
  const tema = useTema();
  const traducir = useTraduccion();
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={traducir ? traducir(etiqueta ?? children) : (etiqueta ?? children)}
      hitSlop={{ top: 14, bottom: 14, left: 8, right: 8 }}
      style={({ pressed }) => [
        { alignSelf: centrado || enFila ? "center" : "flex-start", borderBottomWidth: 1.5, borderBottomColor: tema.textoSecundario, opacity: pressed ? 0.6 : 1 },
      ]}
    >
      <Texto nivel="pieFuerte" tono="verde">
        {children}
      </Texto>
    </Pressable>
  );
}

/* ---------- Filas de lista ---------- */

export interface PropsFila {
  titulo: string;
  /** Una frase, o varios `Texto` si la primera línea va en negro. */
  detalle?: ReactNode;
  /** El título en la familia de marca: el nombre de un premio. */
  marca?: boolean;
  icono?: NombreIcono;
  /** Va en lugar del ícono: una foto, un avatar. */
  izquierda?: ReactNode;
  /** Contenido a la derecha (cifra, etiqueta). */
  derecha?: ReactNode;
  onPress?: () => void;
  /** La flecha sale sola si la fila es tocable. */
  chevron?: boolean;
  /** Línea de abajo dentro de un `Grupo`; la última la tapa el grupo. En una `Lista` no hace falta. */
  linea?: boolean;
  etiqueta?: string;
  insignia?: number;
  testID?: string;
}

/** Fila de lista con ícono en caja Menta, textos y flecha. Va dentro de un `Grupo`, de una `Lista` o suelta. */
export function Fila({ titulo, detalle, icono, izquierda, derecha, onPress, chevron = Boolean(onPress), linea, marca, etiqueta, insignia, testID }: PropsFila) {
  const tema = useTema();
  const enGrupo = useContext(EnGrupo);
  const t = useTraduccion() ?? ((x: string) => x);
  const conLinea = linea ?? enGrupo;
  const contenido = (
    <>
      {izquierda ?? (icono ? <CajaIcono icono={icono} tamanoIcono={20} /> : null)}
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <Texto nivel={marca ? "h3" : "cuerpoFuerte"} accessibilityRole="text">
          {titulo}
        </Texto>
        {detalle ? (
          <Texto nivel="pie" tono="secundario">
            {detalle}
          </Texto>
        ) : null}
      </View>
      {insignia ? <Insignia valor={insignia} /> : null}
      {derecha}
      {chevron ? <Icono nombre="adelante" tamano={20} color={tema.textoTerciario} /> : null}
      {conLinea ? <View style={{ position: "absolute", left: enGrupo && onPress ? espacio[4] : 0, right: enGrupo && onPress ? espacio[4] : 0, bottom: 0, height: 1, backgroundColor: tema.borde }} /> : null}
    </>
  );
  const estilo: ViewStyle = {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: 64,
    paddingVertical: 10,
  };
  if (!onPress) return <View testID={testID} style={estilo}>{contenido}</View>;
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={etiqueta ? t(etiqueta) : [titulo, typeof detalle === "string" ? detalle : undefined, insignia ? `${insignia} sin leer` : undefined].filter((x) => x !== undefined && x !== "").map((x) => t(x as string)).join(", ")}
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

/** Tarjeta blanca con filas separadas por una línea. `suelta`: sin tarjeta (dentro de una hoja). */
export function Lista({ children, style, suelta }: { children: ReactNode; style?: StyleProp<ViewStyle>; suelta?: boolean }) {
  const hijos = Children.toArray(children);
  const filas = hijos.map((h, i) => (
    <View key={i}>
      {i > 0 ? <Separador /> : null}
      {h}
    </View>
  ));
  if (suelta) return <View style={style}>{filas}</View>;
  return (
    <View style={[{ backgroundColor: color.lienzo, paddingHorizontal: espacio[4], paddingVertical: espacio[1] }, esquina.tarjeta, sombra.tarjeta, style]}>{filas}</View>
  );
}

/** Cuenta de no leídos: Trébol con cifra negra. */
export function Insignia({ valor }: { valor: number }) {
  return (
    <VistaConEtiqueta
      style={{ minWidth: 24, height: 24, paddingHorizontal: 7, borderRadius: 12, backgroundColor: color.protagonista, alignItems: "center", justifyContent: "center" }}
      accessibilityLabel={`${valor} sin leer`}
    >
      <Texto nivel="rotulo" mono style={{ color: color.sobreProtagonista }}>
        {valor}
      </Texto>
    </VistaConEtiqueta>
  );
}

/* ---------- Etiquetas ---------- */

export type TipoEtiqueta = TonoEtiqueta;

/** Etiqueta de estado: siempre con palabra, y con ícono si es alerta. */
export function Etiqueta({ texto, tipo = "neutra", icono, style }: { texto: string; tipo?: TipoEtiqueta; icono?: NombreIcono; style?: StyleProp<ViewStyle> }) {
  return (
    <EtiquetaBase tono={tipo} icono={icono} style={[{ alignSelf: "flex-start" }, style]}>
      {texto}
    </EtiquetaBase>
  );
}

/** De dónde sale un porcentaje: «Regla legal» o «Supuesto». */
export function ChipOrigen({ origen }: { origen: OrigenPorcentaje; sobreTinta?: boolean }) {
  const ley = origen === "ley";
  return <Etiqueta tipo={ley ? "exito" : "pendiente"} texto={ley ? "Regla legal" : "Supuesto"} />;
}

/* ---------- Aviso ---------- */

export type TipoAviso = "info" | "exito" | "alerta" | "tinta" | "error";

export function Aviso({ titulo, texto, tipo = "info", icono, accion, children, style }: { titulo?: string; texto?: string; tipo?: TipoAviso; icono?: NombreIcono; accion?: ReactNode; children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <AvisoBase
      tono={tipo === "error" ? "alerta" : tipo}
      icono={icono}
      titulo={titulo}
      style={style}
      accion={
        children || accion ? (
          <View style={{ gap: espacio[2] }}>
            {children}
            {accion}
          </View>
        ) : undefined
      }
    >
      {texto ?? null}
    </AvisoBase>
  );
}

/* ---------- Progreso y pasos ---------- */

/** Barra de avance en Trébol, con un texto debajo. */
export function Progreso({ valor, texto, fina, sobreTinta, etiqueta }: { valor: number; texto?: string; fina?: boolean; sobreTinta?: boolean; etiqueta?: string }) {
  const tema = useTema();
  const v = Math.max(0, Math.min(100, valor));
  return (
    <VistaConEtiqueta style={{ gap: 6 }} accessible accessibilityRole="progressbar" accessibilityLabel={etiqueta ?? texto} accessibilityValue={{ min: 0, max: 100, now: Math.floor(v) }}>
      <View style={{ height: fina ? 6 : 8, borderRadius: radio.pildora, backgroundColor: sobreTinta ? "rgba(255,255,255,.16)" : tema.superficieHundida, overflow: "hidden" }}>
        {/* Lo poco también se alcanza a ver. */}
        <View style={{ width: `${v > 0 ? Math.max(2, v) : 0}%`, height: "100%", borderRadius: radio.pildora, backgroundColor: color.protagonista }} />
      </View>
      {texto ? (
        <Texto nivel="pie" tono={sobreTinta ? "sobreTinta2" : "secundario"}>
          {texto}
        </Texto>
      ) : null}
    </VistaConEtiqueta>
  );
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

/** Línea de tiempo: hecho en Trébol con chulo, actual en negro con punto Trébol, pendiente con aro. */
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
              {p.estado === "actual" ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color.protagonista }} /> : null}
              {p.estado === "observacion" ? <Icono nombre="alerta" tamano={16} color={tema.alertaTexto} /> : null}
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Texto nivel="cuerpoFuerte" tono={p.estado === "pendiente" ? "secundario" : "primario"}>
                {p.titulo}
              </Texto>
              {p.fecha ? (
                <Texto nivel="datoPie" tono="secundario">
                  {p.fecha}
                </Texto>
              ) : null}
              {p.texto ? (
                <Texto nivel="pie" tono="secundario">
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

/* ---------- Resumen de cifras ---------- */

export interface FilaResumen {
  concepto: string;
  valor: string;
  detalle?: string;
  origen?: OrigenPorcentaje;
  fuerte?: boolean;
}

/** Desglose de cifras: concepto a la izquierda, cifra a la derecha, y el total aparte. */
export function Resumen({ filas, total, sobreTinta }: { filas: FilaResumen[]; total?: FilaResumen; sobreTinta?: boolean }) {
  const tono = sobreTinta ? "sobreTinta" : "primario";
  const apoyo = sobreTinta ? "sobreTinta2" : "secundario";
  return (
    <View style={{ gap: espacio[3] }}>
      {filas.map((f) => (
        <VistaConEtiqueta key={f.concepto} style={{ gap: espacio[1] }} accessible accessibilityLabel={`${f.concepto}: ${f.valor}`}>
          <View style={{ flexDirection: "row", alignItems: "baseline", gap: espacio[3] }}>
            <Texto nivel={f.fuerte ? "cuerpoFuerte" : "cuerpo"} tono={f.fuerte ? tono : apoyo} style={{ flex: 1 }}>
              {f.concepto}
            </Texto>
            <Texto nivel="dato" tono={tono}>
              {f.valor}
            </Texto>
          </View>
          {f.detalle || f.origen ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[2], flexWrap: "wrap" }}>
              {f.origen ? <ChipOrigen origen={f.origen} /> : null}
              {f.detalle ? (
                <Texto nivel="pie" tono={apoyo} style={{ flexShrink: 1 }}>
                  {f.detalle}
                </Texto>
              ) : null}
            </View>
          ) : null}
        </VistaConEtiqueta>
      ))}
      {total ? (
        <>
          <Separador sobreTinta={sobreTinta} />
          <VistaConEtiqueta style={{ flexDirection: "row", alignItems: "baseline", gap: espacio[3] }} accessible accessibilityLabel={`${total.concepto}: ${total.valor}`}>
            <Texto nivel="cuerpoFuerte" tono={tono} style={{ flex: 1 }}>
              {total.concepto}
            </Texto>
            <Texto nivel="h2" accessibilityRole="text" tono={tono}>
              {total.valor}
            </Texto>
          </VistaConEtiqueta>
          {total.detalle ? (
            <Texto nivel="pie" tono={apoyo}>
              {total.detalle}
            </Texto>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

/** Pares etiqueta y dato, en dos columnas si caben. */
export function Datos({ pares, columnas = 2 }: { pares: { rotulo: string; valor: string }[]; columnas?: 1 | 2 }) {
  return (
    <View style={{ flexDirection: columnas === 2 ? "row" : "column", flexWrap: "wrap", rowGap: 14, columnGap: espacio[4] }}>
      {pares.map((p) => (
        <VistaConEtiqueta key={p.rotulo} style={{ width: columnas === 2 ? "46%" : "100%", flexGrow: 1 }} accessible accessibilityLabel={`${p.rotulo}: ${p.valor}`}>
          <Texto nivel="rotulo" tono="secundario">
            {p.rotulo}
          </Texto>
          <Texto nivel="h3">{p.valor}</Texto>
        </VistaConEtiqueta>
      ))}
    </View>
  );
}

/* ---------- Avatar ---------- */

const TAMANOS_AVATAR: TamanoAvatar[] = [32, 40, 48, 64, 72];

/** Rifador o empresa: Esquina Ganadora en Pino. `persona`: círculo Menta. */
export function Avatar({ nombre, tamano = 48, persona, imagen }: { nombre: string; tamano?: number; persona?: boolean; imagen?: string }) {
  const cercano = TAMANOS_AVATAR.reduce((a, x) => (Math.abs(x - tamano) < Math.abs(a - tamano) ? x : a));
  const avatar = <AvatarBase nombre={nombre} tamano={cercano} rifador={!persona} imagen={imagen} decorativo />;
  if (cercano === tamano) return avatar;
  return (
    <View style={{ width: tamano, height: tamano, alignItems: "center", justifyContent: "center" }}>
      <View style={{ transform: [{ scale: tamano / cercano }] }}>{avatar}</View>
    </View>
  );
}
