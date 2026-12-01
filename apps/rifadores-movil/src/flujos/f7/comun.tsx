/**
 * Piezas comunes del Flujo 7 que no están en `src/locales`: aviso breve (toast), esqueletos,
 * diálogo con aspecto nativo, campo con contador, fila de acción de hoja, hoja de confirmación
 * con antes y después y la etiqueta de inteligencia artificial.
 */
import { useEffect, useState, type ReactNode } from "react";
import { Modal, Pressable, StyleSheet, TextInput, View, type StyleProp, type ViewStyle } from "react-native";
import { Boton, Hoja, Icono, Texto, type NombreIcono } from "@/locales";
import { claro, color, esquina, espacio, estilosTexto, margen, medida, radio } from "@/tema";

// ---------------------------------------------------------------- Etiqueta de IA

export const ETIQUETA_ASISTENTE = "Asistente de Clover · Inteligencia artificial";
export const ETIQUETA_SUGERIDA = "Sugerida por el asistente · Inteligencia artificial";
export const ETIQUETA_AUTOMATICA = "Respuesta automática · Inteligencia artificial";

export function EtiquetaIA({ texto, icono = "asistente", sobreTinta }: { texto: string; icono?: NombreIcono; sobreTinta?: boolean }) {
  return (
    <View style={estilos.etiquetaIA}>
      <Icono nombre={icono} tamano={16} color={sobreTinta ? color.papel : claro.texto2} />
      <Texto nivel="pie" tono={sobreTinta ? "sobreTinta2" : "secundario"} style={{ flexShrink: 1 }}>
        {texto}
      </Texto>
    </View>
  );
}

// ---------------------------------------------------------------- Aviso breve

/** Aviso breve sobre la barra inferior: fondo negro, ícono de éxito en Verde Trébol, «Deshacer» opcional. */
export function AvisoBreve({
  texto,
  visible,
  onCerrar,
  accion,
  onAccion,
  abajo = espacio[4],
  icono = "check-circulo",
}: {
  texto: string;
  visible: boolean;
  onCerrar: () => void;
  accion?: string;
  onAccion?: () => void;
  abajo?: number;
  icono?: NombreIcono;
}) {
  useEffect(() => {
    if (!visible) return;
    const t = setTimeout(onCerrar, 5000);
    return () => clearTimeout(t);
  }, [visible, onCerrar]);
  if (!visible) return null;
  return (
    <View style={[estilos.toast, { bottom: abajo }]} accessibilityLiveRegion="polite" accessibilityRole="alert">
      <Icono nombre={icono} tamano={20} color={icono === "check-circulo" ? color.verdeTrebol : color.papel} />
      <Texto tono="sobreTinta" style={{ flex: 1 }}>
        {texto}
      </Texto>
      {accion ? (
        <Pressable onPress={onAccion} accessibilityRole="button" style={estilos.toastAccion} hitSlop={4}>
          <Texto nivel="cuerpoFuerte" tono="sobreTinta" style={{ textDecorationLine: "underline" }}>
            {accion}
          </Texto>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Estado de un aviso breve: `mostrar(texto, deshacer?)`. */
export function useAvisoBreve() {
  const [aviso, setAviso] = useState<{ texto: string; deshacer?: () => void } | null>(null);
  return {
    aviso,
    mostrar: (texto: string, deshacer?: () => void) => setAviso({ texto, deshacer }),
    cerrar: () => setAviso(null),
  };
}

// ---------------------------------------------------------------- Esqueletos

export function Esqueleto({ ancho = "100%", alto = 16, redondo, style }: { ancho?: number | `${number}%`; alto?: number; redondo?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      style={[{ width: ancho, height: alto, backgroundColor: claro.superficie2, borderRadius: redondo ? alto / 2 : 4 }, style]}
    />
  );
}

export function LineasEsqueleto({ lineas = 3 }: { lineas?: number }) {
  return (
    <View style={{ gap: espacio[2] }} accessibilityLabel="Cargando" accessibilityRole="progressbar">
      {Array.from({ length: lineas }, (_, i) => (
        <Esqueleto key={i} ancho={i === lineas - 1 ? "60%" : "100%"} alto={12} />
      ))}
    </View>
  );
}

// ---------------------------------------------------------------- Diálogo nativo

export interface BotonDialogo {
  texto: string;
  onPress: () => void;
  principal?: boolean;
}

/** Diálogo con aspecto del sistema (iOS); en Android tomaría la forma de Material con los mismos textos. */
export function Dialogo({ visible, titulo, texto, botones, onCerrar }: { visible: boolean; titulo: string; texto: string; botones: BotonDialogo[]; onCerrar: () => void }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCerrar}>
      <View style={estilos.dialogoVelo}>
        <View style={estilos.dialogo} accessibilityViewIsModal accessibilityRole="alert">
          <View style={{ padding: espacio[4], gap: espacio[1] }}>
            <Texto nivel="cuerpoFuerte" centrado>
              {titulo}
            </Texto>
            <Texto nivel="pie" centrado>
              {texto}
            </Texto>
          </View>
          <View style={[estilos.dialogoBotones, botones.length > 2 && { flexDirection: "column" }]}>
            {botones.map((b, i) => (
              <Pressable
                key={b.texto}
                onPress={b.onPress}
                accessibilityRole="button"
                style={[estilos.dialogoBoton, i > 0 && (botones.length > 2 ? estilos.lineaArriba : estilos.lineaIzquierda)]}
              >
                <Texto nivel={b.principal ? "cuerpoFuerte" : "cuerpo"} style={{ color: "#0A60D6" }} centrado>
                  {b.texto}
                </Texto>
              </Pressable>
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
}

// ---------------------------------------------------------------- Campo con contador

export interface PropsCampoTexto {
  etiqueta: string;
  valor: string;
  onCambiar: (v: string) => void;
  max?: number;
  ayuda?: string;
  error?: string | null;
  placeholder?: string;
  lineas?: number;
  deshabilitado?: boolean;
  autoFocus?: boolean;
}

/** Campo con etiqueta y contador en mono a la derecha («22 / 40»); el contador pasa a rojo si se pasa. */
export function CampoTexto({ etiqueta, valor, onCambiar, max, ayuda, error, placeholder, lineas = 1, deshabilitado, autoFocus }: PropsCampoTexto) {
  const pasado = max !== undefined && valor.length > max;
  const conError = Boolean(error);
  return (
    <View style={{ gap: espacio[2] }}>
      <View style={estilos.campoCabeza}>
        <Texto nivel="pie" style={{ flex: 1 }}>
          {etiqueta}
        </Texto>
        {max !== undefined ? (
          <Texto nivel="pie" mono tono={pasado ? "error" : "secundario"} accessibilityLabel={`${valor.length} de ${max} caracteres`}>
            {valor.length} / {max}
          </Texto>
        ) : null}
      </View>
      <View
        style={[
          estilos.entrada,
          lineas > 1 && { minHeight: 24 * lineas + 24, alignItems: "flex-start", paddingVertical: espacio[3] },
          { borderColor: conError ? claro.error : claro.lineaControl, borderWidth: conError ? 2 : 1 },
          deshabilitado && { backgroundColor: claro.superficie, borderColor: claro.linea },
        ]}
      >
        <TextInput
          value={valor}
          onChangeText={onCambiar}
          editable={!deshabilitado}
          placeholder={placeholder}
          placeholderTextColor={claro.texto2}
          multiline={lineas > 1}
          autoFocus={autoFocus}
          accessibilityLabel={etiqueta}
          accessibilityHint={error ?? ayuda}
          aria-invalid={conError}
          style={[estilosTexto.cuerpo, { flex: 1, color: claro.texto, paddingVertical: 0, minHeight: 24 }, lineas > 1 && { textAlignVertical: "top", minHeight: 24 * lineas }]}
        />
      </View>
      {conError ? (
        <View style={{ flexDirection: "row", gap: espacio[1] }} accessibilityLiveRegion="polite">
          <Icono nombre="error-circulo" tamano={16} color={claro.error} />
          <Texto nivel="pie" tono="error" style={{ flex: 1 }}>
            {error}
          </Texto>
        </View>
      ) : ayuda ? (
        <Texto nivel="pie" tono="secundario">
          {ayuda}
        </Texto>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------- Filas de hoja y radios

export function FilaAccion({ icono, texto, onPress }: { icono?: NombreIcono; texto: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [estilos.filaAccion, pressed && { backgroundColor: claro.superficie }]}>
      {icono ? <Icono nombre={icono} tamano={24} /> : null}
      <Texto style={{ flex: 1 }}>{texto}</Texto>
    </Pressable>
  );
}

export function Radio({ marcado, texto, detalle, onPress }: { marcado: boolean; texto: string; detalle?: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ checked: marcado }} style={estilos.radioFila}>
      <View style={[estilos.radio, marcado && { borderColor: color.tinta, borderWidth: 2 }]}>{marcado ? <View style={estilos.radioPunto} /> : null}</View>
      <View style={{ flex: 1, gap: 2 }}>
        <Texto>{texto}</Texto>
        {detalle ? (
          <Texto nivel="pie" mono tono="secundario">
            {detalle}
          </Texto>
        ) : null}
      </View>
    </Pressable>
  );
}

// ---------------------------------------------------------------- Hoja de confirmación con antes y después

/** Parte el «después» en lo que ya estaba (prefijo común por palabras) y lo nuevo, que va subrayado. */
export function partirCambio(antes: string, despues: string): { igual: string; nuevo: string } {
  const a = antes.split(" ");
  const d = despues.split(" ");
  let i = 0;
  while (i < a.length && i < d.length && a[i] === d[i]) i++;
  const igual = d.slice(0, i).join(" ");
  return { igual: igual ? `${igual} ` : "", nuevo: d.slice(i).join(" ") };
}

export function HojaAntesDespues({
  visible,
  titulo,
  donde,
  antes,
  despues,
  pie,
  confirmar = "Sí, cambiar",
  onConfirmar,
  onCancelar,
}: {
  visible: boolean;
  titulo: string;
  donde?: string;
  antes: string;
  despues: string;
  pie?: string;
  confirmar?: string;
  onConfirmar: () => void;
  onCancelar: () => void;
}) {
  const { igual, nuevo } = partirCambio(antes, despues);
  return (
    <Hoja
      visible={visible}
      onCerrar={onCancelar}
      titulo={titulo}
      accion={
        <>
          <Boton texto={confirmar} onPress={onConfirmar} bloque />
          <Boton texto="Cancelar" variante="secundario" onPress={onCancelar} bloque />
        </>
      }
    >
      {donde ? (
        <View style={{ gap: espacio[1] }}>
          <Texto nivel="pie" tono="secundario">
            Dónde cambia
          </Texto>
          <Texto>{donde}</Texto>
        </View>
      ) : null}
      <View style={estilos.antes}>
        <Texto nivel="pie" tono="secundario">
          Antes
        </Texto>
        <Texto tono="secundario">{antes || "(vacío)"}</Texto>
      </View>
      <View style={estilos.despues}>
        <Texto nivel="pie" tono="secundario">
          Después
        </Texto>
        <Texto>
          {igual}
          <Texto style={{ textDecorationLine: "underline" }}>{nuevo}</Texto>
        </Texto>
      </View>
      {pie ? (
        <Texto nivel="pie" tono="secundario">
          {pie}
        </Texto>
      ) : null}
    </Hoja>
  );
}

// ---------------------------------------------------------------- Bloque gris con ícono (avisos del flujo)

export function BloqueGris({ icono = "info", texto, children, centrado }: { icono?: NombreIcono; texto?: string; children?: ReactNode; centrado?: boolean }) {
  return (
    <View style={[estilos.bloqueGris, centrado && { alignSelf: "center" }]}>
      <Icono nombre={icono} tamano={20} color={claro.texto2} />
      <View style={{ flex: 1, gap: espacio[2] }}>
        {texto ? (
          <Texto nivel="pie" tono="secundario">
            {texto}
          </Texto>
        ) : null}
        {children}
      </View>
    </View>
  );
}

/** Botón de texto subrayado (enlaces y acciones pequeñas). `verde` para los enlaces en Verde Texto. */
export function Enlace({ texto, onPress, verde, pequeno, icono }: { texto: string; onPress: () => void; verde?: boolean; pequeno?: boolean; icono?: NombreIcono }) {
  const tinta = verde ? claro.textoVerde : color.tinta;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" hitSlop={8} style={estilos.enlace}>
      {icono ? <Icono nombre={icono} tamano={16} color={tinta} /> : null}
      <Texto nivel={pequeno ? "pie" : "cuerpoFuerte"} style={{ color: tinta, textDecorationLine: "underline" }}>
        {texto}
      </Texto>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  etiquetaIA: { flexDirection: "row", alignItems: "center", gap: espacio[1] },
  toast: {
    position: "absolute",
    left: margen,
    right: margen,
    backgroundColor: color.tinta,
    borderRadius: radio.m,
    paddingHorizontal: espacio[4],
    minHeight: medida.controlAlto + 8,
    flexDirection: "row",
    alignItems: "center",
    gap: espacio[3],
  },
  toastAccion: { minHeight: medida.areaTactil, justifyContent: "center" },
  dialogoVelo: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", alignItems: "center", justifyContent: "center" },
  dialogo: { width: 290, borderRadius: 14, backgroundColor: "#F2F2F2", overflow: "hidden" },
  dialogoBotones: { flexDirection: "row", borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: claro.lineaControl },
  dialogoBoton: { flex: 1, minHeight: 48, alignItems: "center", justifyContent: "center", paddingHorizontal: espacio[2] },
  lineaIzquierda: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: claro.lineaControl },
  lineaArriba: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: claro.lineaControl },
  campoCabeza: { flexDirection: "row", alignItems: "center", gap: espacio[2] },
  entrada: {
    minHeight: medida.controlAlto,
    borderRadius: radio.s,
    paddingHorizontal: espacio[4],
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: color.papel,
  },
  filaAccion: { flexDirection: "row", alignItems: "center", gap: espacio[3], minHeight: 56 },
  radioFila: { flexDirection: "row", alignItems: "center", gap: espacio[3], minHeight: 56, paddingVertical: espacio[2] },
  radio: { width: 24, height: 24, borderRadius: 12, borderWidth: 1, borderColor: claro.lineaControl, alignItems: "center", justifyContent: "center" },
  radioPunto: { width: 12, height: 12, borderRadius: 6, backgroundColor: color.tinta },
  antes: { ...esquina.m, backgroundColor: claro.superficie, padding: espacio[4], gap: espacio[1] },
  despues: { ...esquina.m, borderWidth: 1, borderColor: color.tinta, padding: espacio[4], gap: espacio[1] },
  bloqueGris: { ...esquina.m, backgroundColor: claro.superficie, padding: espacio[4], flexDirection: "row", gap: espacio[3] },
  enlace: { flexDirection: "row", alignItems: "center", gap: espacio[1], minHeight: 40, alignSelf: "flex-start" },
});
