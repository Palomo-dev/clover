/**
 * Bloques de contenido: tarjeta, foto de marcador, rifa, sello, etiqueta, progreso, pasos,
 * lista, resumen, avatar, verificado, QR y boleto vertical (página 23 del manual).
 * Medidas de `diseno/clover/clover.css`.
 */
import { type ReactNode } from "react";
import { Pressable, View, type StyleProp, type ViewStyle } from "react-native";
import { SvgXml } from "react-native-svg";
import { color, esquina, espacio, fuente, medida, radio, sombra } from "../tema";
import { Icono, type NombreIcono } from "./Icono";
import { Logo } from "./Logo";
import { QR_MARCADOR } from "./qr-datos";
import { ProveedorTema, Texto, useTema } from "./Texto";
import { negativo } from "../tema";
import { InsigniaVerificado } from "@clover/ui-movil";

/* ---------- Tarjeta y foto ---------- */

export function Tarjeta({ children, gris, style, onPress, etiqueta }: { children: ReactNode; gris?: boolean; style?: StyleProp<ViewStyle>; onPress?: () => void; etiqueta?: string }) {
  const tema = useTema();
  const estilo: StyleProp<ViewStyle> = [
    { backgroundColor: gris ? tema.superficie : tema.fondo, borderWidth: 1, borderColor: gris ? "transparent" : tema.linea, padding: espacio[4], ...esquina.m },
    style,
  ];
  if (onPress) {
    return (
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={etiqueta} style={({ pressed }) => [estilo, pressed ? { opacity: 0.85 } : null]}>
        {children}
      </Pressable>
    );
  }
  return <View style={estilo}>{children}</View>;
}

/** Marcador sobrio de foto (nunca fotos reales en el diseño): gris con nota en mono. */
export function FotoMarcador({
  nota,
  proporcion = 1,
  ancho,
  oscura,
  style,
  etiqueta,
}: {
  nota?: string;
  proporcion?: number;
  ancho?: number | `${number}%`;
  oscura?: boolean;
  style?: StyleProp<ViewStyle>;
  etiqueta?: string;
}) {
  const tema = useTema();
  return (
    <View
      accessible={Boolean(etiqueta)}
      accessibilityRole={etiqueta ? "image" : undefined}
      accessibilityLabel={etiqueta}
      style={[
        { width: ancho ?? "100%", aspectRatio: proporcion, backgroundColor: oscura ? color.neutro[800] : tema.superficie2, alignItems: "center", justifyContent: "center", overflow: "hidden", ...esquina.s },
        style,
      ]}
    >
      <Icono nombre="imagen" tamano={32} color={oscura ? color.neutro[400] : tema.texto2} />
      {nota ? (
        <Texto nivel="datoPie" style={{ position: "absolute", left: 8, bottom: 6, color: oscura ? color.neutro[400] : tema.texto2 }} numberOfLines={1}>
          {nota}
        </Texto>
      ) : null}
    </View>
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

export type TonoEtiqueta = "activa" | "ganador" | "exito" | "pendiente" | "neutra" | "alerta";

/** Etiqueta de estado de 24 px con esquina ganadora. «ganador» es la única verde de fondo. */
export function Etiqueta({ children, tono = "neutra", icono, mono }: { children: string; tono?: TonoEtiqueta; icono?: NombreIcono; mono?: boolean }) {
  const tema = useTema();
  const fondo = tono === "activa" ? tema.accion : tono === "ganador" ? color.verdeTrebol : tono === "pendiente" ? tema.superficie2 : tema.fondo;
  const borde = tono === "exito" || tono === "neutra" ? tema.linea : tono === "alerta" ? tema.texto : "transparent";
  const c = tono === "activa" ? tema.sobreAccion : tono === "ganador" ? color.sobreVerde : tono === "exito" ? tema.textoVerde : tono === "neutra" ? tema.texto2 : tema.texto;
  return (
    <View style={{ flexDirection: "row", alignSelf: "flex-start", alignItems: "center", gap: 4, height: 24, paddingHorizontal: 8, backgroundColor: fondo, borderWidth: 1, borderColor: borde, ...esquina.s }}>
      {icono ? <Icono nombre={icono} tamano={16} color={c} /> : null}
      <Texto
        nivel={mono ? "datoPie" : "pieFuerte"}
        style={[{ color: c }, mono ? { textTransform: "uppercase", letterSpacing: 0.72 } : null]}
        numberOfLines={1}
      >
        {children}
      </Texto>
    </View>
  );
}

/** Sello compacto «Garantías 5/5» con el ícono verificado en Verde Texto. */
export function SelloGarantias({ cumplidas, total = 5, onPress, transparente }: { cumplidas: number; total?: number; onPress?: () => void; transparente?: boolean }) {
  const tema = useTema();
  const contenido = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 24, paddingVertical: 3, paddingLeft: 6, paddingRight: 8, backgroundColor: transparente ? "transparent" : tema.superficie, ...esquina.s }}>
      <Icono nombre="verificado" tamano={16} color={tema.textoVerde} />
      <Texto nivel="pieFuerte">
        Garantías{" "}
        <Texto nivel="datoPie" style={{ color: tema.texto }}>
          {`${cumplidas}/${total}`}
        </Texto>
      </Texto>
    </View>
  );
  if (!onPress) return <View accessible accessibilityLabel={`Garantías ${cumplidas} de ${total}`} style={{ alignSelf: "flex-start" }}>{contenido}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Garantías ${cumplidas} de ${total}. Ver comprobantes`} hitSlop={12} style={{ alignSelf: "flex-start" }}>
      {contenido}
    </Pressable>
  );
}

/** «Verificado» en Verde Texto con la insignia de rifador verificado (sello ondulado, 01/12/2026). */
export function Verificado({ texto = "Verificado" }: { texto?: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }} accessible accessibilityLabel={texto}>
      <InsigniaVerificado tamano={16} decorativo />
      <Texto nivel="pieFuerte" tono="verde" style={{ fontFamily: fuente.seminegrita, fontWeight: "600" }}>
        {texto}
      </Texto>
    </View>
  );
}

/* ---------- Progreso ---------- */

/** Barra de vendidos (verde) con textos en mono debajo. */
export function Progreso({ valor, izquierda, derecha, fina, etiqueta }: { valor: number; izquierda?: string; derecha?: string; fina?: boolean; etiqueta?: string }) {
  const tema = useTema();
  const v = Math.max(0, Math.min(100, valor));
  return (
    <View
      style={{ gap: 6 }}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={etiqueta ?? [izquierda, derecha].filter(Boolean).join(", ")}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(v) }}
    >
      <View style={{ height: fina ? 4 : 8, borderRadius: radio.pildora, backgroundColor: tema.fondo === color.papel ? color.neutro[200] : color.neutro[700], overflow: "hidden" }}>
        <View style={{ width: `${v}%`, height: "100%", borderRadius: radio.pildora, backgroundColor: color.verdeTrebol }} />
      </View>
      {izquierda || derecha ? (
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: espacio[2] }}>
          {izquierda ? <Texto nivel="datoPie" style={{ color: tema.texto }}>{izquierda}</Texto> : <View />}
          {derecha ? <Texto nivel="datoPie" tono="2">{derecha}</Texto> : null}
        </View>
      ) : null}
    </View>
  );
}

/** Barra de pasos (segmentos): hechos en negro, actual en verde, pendientes en gris. */
export function BarraPasos({ total, actual, izquierda, derecha }: { total: number; actual: number; izquierda?: string; derecha?: string }) {
  const tema = useTema();
  return (
    <View style={{ gap: espacio[2] }} accessible accessibilityLabel={izquierda ?? `Paso ${actual} de ${total}`}>
      <View style={{ flexDirection: "row", gap: 4 }}>
        {Array.from({ length: total }, (_, i) => (
          <View
            key={i}
            style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i + 1 < actual ? color.tinta : i + 1 === actual ? color.verdeTrebol : tema.fondo === color.papel ? color.neutro[200] : color.neutro[700] }}
          />
        ))}
      </View>
      {izquierda || derecha ? (
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Texto nivel="datoPie" tono="2">{izquierda ?? ""}</Texto>
          <Texto nivel="datoPie" tono="2">{derecha ?? ""}</Texto>
        </View>
      ) : null}
    </View>
  );
}

/* ---------- Pasos verticales (línea de tiempo) ---------- */

export type EstadoPasoVisual = "hecho" | "actual" | "pendiente" | "observacion";

export interface PasoVisual {
  titulo: string;
  estado: EstadoPasoVisual;
  fecha?: string;
  texto?: string;
  accion?: ReactNode;
}

/** Pasos con marca de 24 px y línea de 2 px; hecho = verde con borde negro; actual = negro. */
export function Pasos({ pasos }: { pasos: PasoVisual[] }) {
  const tema = useTema();
  return (
    <View>
      {pasos.map((p, i) => {
        const ultimo = i === pasos.length - 1;
        const marcaFondo = p.estado === "hecho" ? color.verdeTrebol : p.estado === "actual" ? tema.accion : tema.fondo;
        const marcaBorde = p.estado === "hecho" ? color.tinta : p.estado === "actual" ? tema.accion : p.estado === "observacion" ? tema.texto : color.neutro[400];
        const estadoHablado = p.estado === "hecho" ? "hecho" : p.estado === "actual" ? "en curso" : p.estado === "observacion" ? "con observaciones" : "pendiente";
        return (
          <View key={i} style={{ flexDirection: "row", gap: espacio[3], paddingBottom: ultimo ? 0 : espacio[5] }} accessible accessibilityLabel={`${p.titulo}, ${estadoHablado}${p.fecha ? `, ${p.fecha}` : ""}${p.texto ? `. ${p.texto}` : ""}`}>
            {!ultimo ? <View style={{ position: "absolute", left: 11, top: 28, bottom: 4, width: 2, backgroundColor: p.estado === "hecho" ? color.tinta : tema.linea }} /> : null}
            <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: marcaBorde, backgroundColor: marcaFondo, alignItems: "center", justifyContent: "center" }}>
              {p.estado === "hecho" ? <Icono nombre="check" tamano={16} color={color.tinta} /> : null}
              {p.estado === "observacion" ? <Icono nombre="alerta" tamano={16} color={tema.texto} /> : null}
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Texto nivel={p.estado === "pendiente" ? "cuerpo" : "cuerpoFuerte"} tono={p.estado === "pendiente" ? "2" : "1"}>
                {p.titulo}
              </Texto>
              {p.fecha ? <Texto nivel="datoPie" tono="2">{p.fecha}</Texto> : null}
              {p.texto ? <Texto nivel="pieFuerte" tono="2">{p.texto}</Texto> : null}
              {p.accion}
            </View>
          </View>
        );
      })}
    </View>
  );
}

/* ---------- Lista y resumen ---------- */

export interface PropsFila {
  titulo: string;
  detalle?: string;
  /** Detalle en mono (fechas, montos, códigos). */
  detalleMono?: boolean;
  icono?: NombreIcono;
  izquierda?: ReactNode;
  derecha?: ReactNode;
  /** Muestra la flecha «adelante» si hay onPress. */
  onPress?: () => void;
  linea?: boolean;
  etiqueta?: string;
  testID?: string;
}

/** Fila de lista de 56+ px con ícono, textos y flecha. */
export function Fila({ titulo, detalle, detalleMono, icono, izquierda, derecha, onPress, linea = true, etiqueta, testID }: PropsFila) {
  const tema = useTema();
  const contenido = (
    <>
      {izquierda ?? (icono ? <Icono nombre={icono} tamano={24} color={tema.texto} /> : null)}
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Texto numberOfLines={2}>{titulo}</Texto>
        {detalle ? <Texto nivel={detalleMono ? "datoPie" : "pie"} tono="2">{detalle}</Texto> : null}
      </View>
      {derecha}
      {onPress ? <Icono nombre="adelante" tamano={20} color={tema.texto2} /> : null}
    </>
  );
  const estilo: ViewStyle = { flexDirection: "row", alignItems: "center", gap: espacio[3], minHeight: 56, paddingVertical: espacio[3], borderBottomWidth: linea ? 1 : 0, borderBottomColor: tema.linea };
  if (!onPress) return <View testID={testID} style={estilo}>{contenido}</View>;
  return (
    <Pressable testID={testID} onPress={onPress} accessibilityRole="button" accessibilityLabel={etiqueta ?? (detalle ? `${titulo}, ${detalle}` : titulo)} style={({ pressed }) => [estilo, pressed ? { backgroundColor: tema.superficie } : null]}>
      {contenido}
    </Pressable>
  );
}

/** Resumen de compra: filas rótulo/valor en mono y total en negrita. */
export function Resumen({ filas, total }: { filas: { rotulo: string; valor: string }[]; total?: { rotulo: string; valor: string } }) {
  const tema = useTema();
  return (
    <View style={{ gap: espacio[2] }}>
      {filas.map((f) => (
        <View key={f.rotulo} style={{ flexDirection: "row", justifyContent: "space-between", gap: espacio[3] }} accessible accessibilityLabel={`${f.rotulo}: ${f.valor}`}>
          <Texto tono="2" style={{ flex: 1 }}>{f.rotulo}</Texto>
          <Texto nivel="dato">{f.valor}</Texto>
        </View>
      ))}
      {total ? (
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", borderTopWidth: 1, borderTopColor: tema.linea, paddingTop: espacio[3], marginTop: espacio[1] }} accessible accessibilityLabel={`${total.rotulo}: ${total.valor}`}>
          <Texto nivel="cuerpoFuerte">{total.rotulo}</Texto>
          <Texto nivel="h3" style={{ fontFamily: fuente.mono, fontWeight: "500" }}>{total.valor}</Texto>
        </View>
      ) : null}
    </View>
  );
}

/** Pares rótulo / dato en mono (cl-datos). */
export function Datos({ pares, columnas = 1 }: { pares: { rotulo: string; valor: string }[]; columnas?: 1 | 2 }) {
  return (
    <View style={{ flexDirection: columnas === 2 ? "row" : "column", flexWrap: "wrap", rowGap: espacio[3], columnGap: espacio[4] }}>
      {pares.map((p) => (
        <View key={p.rotulo} style={{ width: columnas === 2 ? "46%" : "100%", gap: 2 }} accessible accessibilityLabel={`${p.rotulo}: ${p.valor}`}>
          <Texto nivel="rotulo" tono="2">{p.rotulo}</Texto>
          <Texto nivel="dato">{p.valor}</Texto>
        </View>
      ))}
    </View>
  );
}

/* ---------- Avatar ---------- */

/** Avatar: personas redondo; rifadores y empresas con esquina ganadora. */
export function Avatar({ iniciales, tamano = 40, empresa }: { iniciales: string; tamano?: number; empresa?: boolean }) {
  const forma: ViewStyle = empresa
    ? { borderTopLeftRadius: tamano / 4, borderBottomLeftRadius: tamano / 4, borderBottomRightRadius: tamano / 4, borderTopRightRadius: 0 }
    : { borderRadius: tamano / 2 };
  return (
    <View importantForAccessibility="no-hide-descendants" style={[{ width: tamano, height: tamano, backgroundColor: color.neutro[200], alignItems: "center", justifyContent: "center" }, forma]}>
      <Texto nivel={tamano >= 64 ? "h3" : tamano <= 32 ? "pieFuerte" : "cuerpoFuerte"} style={[{ color: color.tinta }, tamano <= 24 ? { fontSize: 10, lineHeight: 12 } : null]}>
        {iniciales}
      </Texto>
    </View>
  );
}

/* ---------- QR ---------- */

export function Qr({ tamano = 120, etiqueta }: { tamano?: number; etiqueta: string }) {
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={etiqueta} style={{ width: tamano, height: tamano }}>
      <SvgXml xml={QR_MARCADOR} width={tamano} height={tamano} />
    </View>
  );
}

/* ---------- Boleto vertical ---------- */

export interface PropsBoleto {
  rifa: string;
  /** Cuatro pares (Sorteo, Lotería, Valor, Titular). */
  datos: { rotulo: string; valor: string }[];
  /** Número con todas sus cifras. */
  numero: string;
  codigo: string;
  /** Color detrás del boleto (para la muesca). */
  fondo?: string;
  legal?: string;
  rotulo?: string;
}

/** Boleto vertical de la página 23 del manual: cuerpo negro arriba, talón blanco con QR y código abajo. */
export function Boleto({ rifa, datos, numero, codigo, fondo = color.papel, legal = "Sorteo con la Lotería oficial. Válido solo con el código de verificación.", rotulo = "BOLETO DE RIFA" }: PropsBoleto) {
  const largo = numero.length;
  const tamanoNumero = largo <= 4 ? 40 : largo === 5 ? 36 : 28;
  return (
    <View
      style={[{ width: "100%", maxWidth: 358, alignSelf: "center" }, sombra[1]]}
      accessible
      accessibilityLabel={`Boleto ${numero} de ${rifa}. ${datos.map((d) => `${d.rotulo}: ${d.valor}`).join(". ")}. Código de verificación ${codigo}`}
    >
      <ProveedorTema tema={negativo}>
        <View style={{ backgroundColor: "#000", padding: espacio[5], gap: espacio[5], borderTopLeftRadius: 16 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: espacio[3] }}>
            <View style={{ marginLeft: -8, marginVertical: -8 }}>
              <Logo nombre="horizontal_negativo_sinfondo" ancho={112} />
            </View>
            <Texto nivel="rotulo" style={{ color: color.textoSobreTintaSecundario }}>{rotulo}</Texto>
          </View>
          <Texto nivel="h2" style={{ color: "#fff" }}>{rifa}</Texto>
          <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: espacio[3], columnGap: espacio[6] }}>
            {datos.map((d) => (
              <View key={d.rotulo} style={{ gap: 2, minWidth: 120 }}>
                <Texto nivel="rotulo" style={{ color: color.textoSobreTintaSecundario }}>{d.rotulo}</Texto>
                <Texto nivel="dato" style={{ color: "#fff" }} numberOfLines={1}>{d.valor}</Texto>
              </View>
            ))}
          </View>
          <Texto nivel="datoPie" style={{ color: color.textoSobreTintaSecundario }}>{legal}</Texto>
        </View>
      </ProveedorTema>
      <View style={{ backgroundColor: "#fff", alignItems: "center", gap: espacio[3], padding: espacio[5], borderBottomLeftRadius: 16, borderBottomRightRadius: 16, borderTopWidth: 2, borderStyle: "dashed", borderColor: color.neutro[300], borderLeftWidth: 0, borderRightWidth: 0, borderBottomWidth: 0 }}>
        <View style={{ position: "absolute", top: -17, alignSelf: "center", width: 32, height: 32, borderRadius: 16, backgroundColor: fondo }} />
        <Texto style={{ fontFamily: fuente.mono, fontWeight: "500", fontSize: tamanoNumero, lineHeight: Math.round(tamanoNumero * 1.08), letterSpacing: tamanoNumero * 0.02, color: "#000" }}>{numero}</Texto>
        <Qr tamano={120} etiqueta={`Código QR del boleto ${numero}`} />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Icono nombre="verificado" tamano={16} color="#000" />
          <Texto nivel="rotulo" style={{ color: color.textoVerde }}>Código de verificación</Texto>
        </View>
        <Texto nivel="dato" style={{ color: "#000", letterSpacing: 0.84 }}>{codigo}</Texto>
      </View>
    </View>
  );
}

/* ---------- Sección ---------- */

export function Seccion({ titulo, accion, children, style }: { titulo?: string; accion?: ReactNode; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ gap: espacio[3] }, style]}>
      {titulo ? (
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 24 }}>
          <Texto nivel="h3" accessibilityRole="header">{titulo}</Texto>
          {accion}
        </View>
      ) : null}
      {children}
    </View>
  );
}

export function Separador() {
  const tema = useTema();
  return <View style={{ height: 1, backgroundColor: tema.linea }} />;
}

/** Caja de ícono con esquina ganadora (48 por defecto). */
export function CajaIcono({ icono, tamano = 48, tinta }: { icono: NombreIcono; tamano?: number; tinta?: boolean }) {
  const tema = useTema();
  return (
    <View style={{ width: tamano, height: tamano, alignItems: "center", justifyContent: "center", backgroundColor: tinta ? tema.accion : tema.superficie, ...esquina.s }}>
      <Icono nombre={icono} tamano={tamano >= 48 ? 24 : 20} color={tinta ? tema.sobreAccion : tema.texto} />
    </View>
  );
}

export const AREA_TACTIL = medida.areaTactil;
