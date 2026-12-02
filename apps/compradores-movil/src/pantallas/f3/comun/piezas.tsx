/**
 * Piezas del flujo 3 que la base no tiene: avatar de cualquier tamaño, insignia de verificado,
 * pestañas de sección, botón de opción, menú en hoja, pie sobre la barra de pestañas, chip de sugerencia,
 * contador de no leídos, marcador de premio y boleto compacto.
 */
import { fecha, numeroBoleto, type EstadoBoleto, type Rifa } from "@clover/datos-compradores";
import { type ReactNode } from "react";
import { Image, Pressable, ScrollView, View, type StyleProp, type ViewStyle } from "react-native";
import { Boton, Etiqueta, Hoja, Icono, Logo, Texto, useTema, type NombreIcono } from "@/locales";
import { color, esquina, espacio, fuente, margen } from "@/tema";
import { InsigniaVerificado } from "@clover/ui-movil";

/* ---------- Avatar ---------- */

export function AvatarF3({
  iniciales,
  tamano = 40,
  empresa,
  icono,
  foto,
  gris,
  cargando,
}: {
  iniciales?: string;
  tamano?: number;
  empresa?: boolean;
  icono?: NombreIcono;
  foto?: string | null;
  /** Atenuado (perfil bloqueado). */
  gris?: boolean;
  cargando?: boolean;
}) {
  const forma: ViewStyle = empresa
    ? { borderTopLeftRadius: tamano / 4, borderBottomLeftRadius: tamano / 4, borderBottomRightRadius: tamano / 4, borderTopRightRadius: 0 }
    : { borderRadius: tamano / 2 };
  const nivel = tamano >= 64 ? "h2" : tamano >= 40 ? "cuerpoFuerte" : "pieFuerte";
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      style={[{ width: tamano, height: tamano, backgroundColor: color.neutro[200], alignItems: "center", justifyContent: "center", overflow: "hidden", opacity: gris ? 0.5 : 1 }, forma]}
    >
      {foto ? (
        <Image source={{ uri: foto }} style={{ width: tamano, height: tamano }} />
      ) : icono ? (
        <Icono nombre={icono} tamano={tamano >= 64 ? 32 : tamano >= 40 ? 20 : 16} color={color.tinta} />
      ) : (
        <Texto nivel={nivel} style={{ color: color.tinta, fontSize: tamano <= 24 ? 10 : undefined, lineHeight: tamano <= 24 ? 12 : undefined }}>
          {iniciales ?? ""}
        </Texto>
      )}
      {cargando ? <View style={{ position: "absolute", inset: 0, backgroundColor: "rgba(255,255,255,0.6)", alignItems: "center", justifyContent: "center" }} /> : null}
    </View>
  );
}

/** Avatar del asistente: símbolo de Clover en negativo sobre círculo Tinta. */
export function AvatarAsistente({ tamano = 48 }: { tamano?: number }) {
  return (
    <View importantForAccessibility="no-hide-descendants" style={{ width: tamano, height: tamano, borderRadius: tamano / 2, backgroundColor: color.tinta, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
      <Logo nombre="simbolo_negativo_sinfondo" ancho={Math.round(tamano * 0.6)} />
    </View>
  );
}

/** Insignia de rifador verificado: el sello ondulado de `@clover/ui-movil` (reemplaza al escudo, 01/12/2026). */
export function Insignia({ tamano = 20, etiqueta = "Rifador verificado por Clover" }: { tamano?: 16 | 20; etiqueta?: string }) {
  return <InsigniaVerificado tamano={tamano} etiqueta={etiqueta} />;
}

/* ---------- Pestañas de sección ---------- */

export function PestanasSeccion<T extends string>({ opciones, valor, onCambio, etiqueta }: { opciones: readonly { valor: T; texto: string }[]; valor: T; onCambio: (v: T) => void; etiqueta: string }) {
  const tema = useTema();
  return (
    <View accessibilityRole="tablist" accessibilityLabel={etiqueta} style={{ flexDirection: "row", gap: espacio[5], paddingHorizontal: margen, borderBottomWidth: 1, borderBottomColor: tema.linea, backgroundColor: tema.fondo }}>
      {opciones.map((o) => {
        const activa = o.valor === valor;
        return (
          <Pressable
            key={o.valor}
            onPress={() => onCambio(o.valor)}
            accessibilityRole="tab"
            accessibilityState={{ selected: activa }}
            accessibilityLabel={o.texto}
            style={{ minHeight: 48, justifyContent: "center", borderBottomWidth: 2, borderBottomColor: activa ? tema.texto : "transparent" }}
          >
            <Texto nivel={activa ? "cuerpoFuerte" : "cuerpo"} tono={activa ? "1" : "2"}>
              {o.texto}
            </Texto>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ---------- Botón de opción ---------- */

export function BotonOpcion({ texto, elegido, onPress, detalle, deshabilitado }: { texto: string; elegido: boolean; onPress: () => void; detalle?: string; deshabilitado?: boolean }) {
  const tema = useTema();
  return (
    <Pressable
      onPress={onPress}
      disabled={deshabilitado}
      accessibilityRole="radio"
      accessibilityState={{ checked: elegido, disabled: Boolean(deshabilitado) }}
      accessibilityLabel={texto}
      style={{ flexDirection: "row", alignItems: "center", gap: espacio[3], minHeight: 48, paddingVertical: espacio[2] }}
    >
      <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: elegido ? tema.texto : color.neutro[500], alignItems: "center", justifyContent: "center" }}>
        {elegido ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: tema.texto }} /> : null}
      </View>
      <View style={{ flex: 1 }}>
        <Texto tono={deshabilitado ? "3" : "1"}>{texto}</Texto>
        {detalle ? <Texto nivel="pie" tono="2">{detalle}</Texto> : null}
      </View>
    </Pressable>
  );
}

/* ---------- Menú en hoja ---------- */

export interface OpcionMenu {
  texto: string;
  icono?: NombreIcono;
  onPress: () => void;
}

/** Menú «más» como Hoja inferior: opciones en filas de 56 y «Cancelar» al final. */
export function MenuHoja({ visible, onCerrar, opciones, titulo }: { visible: boolean; onCerrar: () => void; opciones: OpcionMenu[]; titulo?: string }) {
  const tema = useTema();
  return (
    <Hoja visible={visible} onCerrar={onCerrar} titulo={titulo}>
      <View>
        {opciones.map((o) => (
          <Pressable
            key={o.texto}
            accessibilityRole="button"
            accessibilityLabel={o.texto}
            onPress={() => {
              onCerrar();
              o.onPress();
            }}
            style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: espacio[3], minHeight: 56, borderBottomWidth: 1, borderBottomColor: tema.linea, backgroundColor: pressed ? tema.superficie : "transparent" })}
          >
            {o.icono ? <Icono nombre={o.icono} tamano={24} /> : null}
            <Texto style={{ flex: 1 }}>{o.texto}</Texto>
          </Pressable>
        ))}
      </View>
      <Boton variante="texto" bloque onPress={onCerrar}>
        Cancelar
      </Boton>
    </Hoja>
  );
}

/* ---------- Pie fijo sobre la barra de pestañas ---------- */

/** Como `PieFijo`, pero sin reservar la zona segura: la barra de pestañas ya la reserva. */
export function PieSobrePestanas({ children }: { children: ReactNode }) {
  const tema = useTema();
  return <View style={{ borderTopWidth: 1, borderTopColor: tema.linea, backgroundColor: tema.fondo, paddingHorizontal: margen, paddingVertical: espacio[3], gap: espacio[2] }}>{children}</View>;
}

/* ---------- Chip de sugerencia ---------- */

/** Chip que envía una pregunta lista (se distingue del Chip de filtro porque envía). */
export function ChipSugerencia({ texto, onPress, grande }: { texto: string; onPress: () => void; grande?: boolean }) {
  const tema = useTema();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={texto}
      accessibilityHint="Envía esta pregunta"
      hitSlop={{ top: 4, bottom: 4 }}
      style={({ pressed }) => ({
        minHeight: grande ? 56 : 40,
        paddingHorizontal: espacio[4],
        borderWidth: 1,
        borderColor: tema.linea,
        backgroundColor: pressed ? tema.superficie : tema.fondo,
        justifyContent: grande ? "space-between" : "center",
        alignItems: "center",
        flexDirection: "row",
        gap: espacio[2],
        ...(grande ? esquina.m : { borderRadius: 999 }),
      })}
    >
      <Texto numberOfLines={grande ? 2 : 1} style={grande ? { flex: 1 } : undefined}>
        {texto}
      </Texto>
      {grande ? <Icono nombre="adelante" tamano={20} /> : null}
    </Pressable>
  );
}

export function FilaSugerencias({ sugerencias, onElegir }: { sugerencias: string[]; onElegir: (s: string) => void }) {
  return (
    <ScrollView horizontal style={{ flexGrow: 0, flexShrink: 0 }} showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: espacio[2], paddingHorizontal: margen, paddingVertical: espacio[2] }}>
      {sugerencias.map((s) => (
        <ChipSugerencia key={s} texto={s} onPress={() => onElegir(s)} />
      ))}
    </ScrollView>
  );
}

/* ---------- Contador de no leídos ---------- */

export function ContadorNoLeidos({ n }: { n: number }) {
  if (n <= 0) return null;
  return (
    <View accessible accessibilityLabel={`${n} sin leer`} style={{ minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: color.tinta, alignItems: "center", justifyContent: "center" }}>
      <Texto nivel="datoPie" style={{ color: color.papel }}>
        {String(n)}
      </Texto>
    </View>
  );
}

/* ---------- Marcador de premio ---------- */

/** Marcador de imagen cuadrado con el ícono de premio (Tarjeta de rifa compacta). */
export function MarcadorPremio({ tamano = 56, icono = "premio" }: { tamano?: number; icono?: NombreIcono }) {
  const tema = useTema();
  return (
    <View importantForAccessibility="no-hide-descendants" style={{ width: tamano, height: tamano, backgroundColor: tema.superficie2, alignItems: "center", justifyContent: "center", ...esquina.s }}>
      <Icono nombre={icono} tamano={tamano >= 56 ? 24 : 20} color={tema.texto2} />
    </View>
  );
}

/* ---------- Caja gris con esquina ganadora ---------- */

export function CajaGris({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ backgroundColor: color.neutro[50], padding: espacio[4], gap: espacio[2], ...esquina.m }, style]}>{children}</View>;
}

/** Nota pequeña con ícono (candado, info…). */
export function Nota({ icono = "candado", children, centrada }: { icono?: NombreIcono; children: string; centrada?: boolean }) {
  const tema = useTema();
  return (
    <View style={{ flexDirection: "row", gap: espacio[2], alignItems: "flex-start", justifyContent: centrada ? "center" : "flex-start" }}>
      <View style={{ paddingTop: 1 }}>
        <Icono nombre={icono} tamano={16} color={tema.texto2} />
      </View>
      <Texto nivel="pie" tono="2" style={centrada ? { textAlign: "center", flexShrink: 1 } : { flex: 1 }}>
        {children}
      </Texto>
    </View>
  );
}

/* ---------- Boleto compacto ---------- */

const ESTADO_BOLETO: Record<EstadoBoleto, { texto: string; tono: "activa" | "pendiente" | "ganador" | "neutra"; icono?: NombreIcono }> = {
  en_venta: { texto: "En venta", tono: "activa" },
  sorteo_pendiente: { texto: "Sorteo pendiente", tono: "pendiente", icono: "reloj" },
  ganador: { texto: "Ganador", tono: "ganador", icono: "ganador" },
  no_ganador: { texto: "No ganador", tono: "neutra" },
};

export function textoEstadoBoleto(e: EstadoBoleto): string {
  return ESTADO_BOLETO[e].texto;
}

/** Boleto compacto: número en mono, rifa, sorteo y Etiqueta de estado. */
export function BoletoCompacto({ numero, rifa, estado, onPress, grande, extra }: { numero: string; rifa: Rifa; estado: EstadoBoleto; onPress?: () => void; grande?: boolean; extra?: ReactNode }) {
  const tema = useTema();
  const e = ESTADO_BOLETO[estado];
  const num = numeroBoleto(numero, rifa.cifras);
  const contenido = (
    <>
      <View style={{ minWidth: 64, paddingHorizontal: espacio[2], height: grande ? 64 : 48, alignItems: "center", justifyContent: "center", backgroundColor: tema.superficie, ...esquina.s }}>
        <Texto style={{ fontFamily: fuente.mono, fontWeight: "500", fontSize: grande ? 28 : 16, lineHeight: grande ? 32 : 24, color: tema.texto }}>{num}</Texto>
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <Texto nivel="cuerpoFuerte" numberOfLines={2}>
          {rifa.nombre}
        </Texto>
        <Texto nivel="datoPie" tono="2">{`Sorteo ${fecha(rifa.fechaSorteo)}`}</Texto>
        <Etiqueta tono={e.tono} icono={e.icono}>
          {e.texto}
        </Etiqueta>
        {extra}
      </View>
    </>
  );
  const estilo: ViewStyle = { flexDirection: "row", gap: espacio[3], alignItems: "center", padding: espacio[3], borderWidth: 1, borderColor: tema.linea, ...esquina.m, backgroundColor: tema.fondo };
  const etiqueta = `Boleto ${num}, ${rifa.nombre}, sorteo ${fecha(rifa.fechaSorteo)}, ${e.texto}`;
  if (!onPress) {
    return (
      <View style={estilo} accessible accessibilityLabel={etiqueta}>
        {contenido}
      </View>
    );
  }
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={etiqueta} style={({ pressed }) => [estilo, pressed ? { opacity: 0.85 } : null]}>
      {contenido}
    </Pressable>
  );
}

/* ---------- Cifra (C19, C21) ---------- */

export function Cifra({ valor, texto, onPress, borde }: { valor: string; texto: string; onPress?: () => void; borde?: boolean }) {
  const tema = useTema();
  const contenido = (
    <>
      <Texto style={{ fontFamily: fuente.mono, fontWeight: "500", fontSize: 20, lineHeight: 25, color: tema.texto }}>{valor}</Texto>
      <Texto nivel="pie" tono="2">
        {texto}
      </Texto>
    </>
  );
  const estilo: ViewStyle = { flex: 1, gap: 2, paddingHorizontal: espacio[3], borderLeftWidth: borde ? 1 : 0, borderLeftColor: tema.linea, minHeight: 48, justifyContent: "center" };
  if (!onPress) {
    return (
      <View style={estilo} accessible accessibilityLabel={`${valor} ${texto}`}>
        {contenido}
      </View>
    );
  }
  return (
    <Pressable style={estilo} onPress={onPress} accessibilityRole="button" accessibilityLabel={`${valor} ${texto}`}>
      {contenido}
    </Pressable>
  );
}
