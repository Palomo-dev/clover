/**
 * Piezas de conversación del Flujo 7: Burbuja de mensaje (propia, ajena, automática y del
 * asistente), Fragmento oculto, Aviso de bloqueo en chat, Separador de fecha, Tarjeta de rifa en
 * chat (variante fija), Chip de respuesta sugerida y Barra de escritura (compositor).
 * Todas las burbujas usan la esquina ganadora.
 */
import { type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { formatearCantidad, formatearPesos, loteria, formatearFecha, type AvisoOcultado, type Rifa } from "@clover/datos-rifadores";
import { BotonIcono, Icono, Progreso, Texto } from "@/locales";
import { claro, color, esquina, espacio, estilosTexto, margen, medida, radio } from "@/tema";
import { ETIQUETA_ASISTENTE, ETIQUETA_AUTOMATICA, ETIQUETA_SUGERIDA, EtiquetaIA, Esqueleto } from "./comun";
import { AVISOS_CHAT, TEXTO_OCULTO, textoPlano, type Parte } from "./ocultos";

// ---------------------------------------------------------------- Fragmento oculto y avisos

export function FragmentoOculto({ aviso, sobreTinta }: { aviso: AvisoOcultado; sobreTinta?: boolean }) {
  return (
    <View style={[estilos.oculto, { backgroundColor: sobreTinta ? color.neutro[800] : color.papel }]} accessibilityLabel={TEXTO_OCULTO[aviso]}>
      <Icono nombre="ojo-tachado" tamano={16} color={sobreTinta ? color.papel : claro.texto2} />
      <Texto nivel="pie" tono={sobreTinta ? "sobreTinta" : "secundario"}>
        {TEXTO_OCULTO[aviso]}
      </Texto>
    </View>
  );
}

/** Aviso en el chat, centrado, visible para las dos personas. */
export function AvisoChat({ texto, icono = "candado" }: { texto: string; icono?: "candado" | "info" | "automatica" }) {
  return (
    <View style={estilos.avisoChat} accessibilityLiveRegion="polite">
      <Icono nombre={icono} tamano={20} color={claro.texto2} />
      <Texto nivel="pie" tono="secundario" style={{ flex: 1 }}>
        {texto}
      </Texto>
    </View>
  );
}

export function AvisoBloqueo({ aviso }: { aviso: AvisoOcultado }) {
  return <AvisoChat texto={AVISOS_CHAT[aviso]} />;
}

export function SeparadorFecha({ texto }: { texto: string }) {
  return (
    <Texto nivel="pie" mono tono="secundario" centrado style={{ paddingVertical: espacio[2] }}>
      {texto}
    </Texto>
  );
}

// ---------------------------------------------------------------- Burbujas

export type TipoBurbuja = "propia" | "ajena" | "automatica";

function Contenido({ partes, sobreTinta }: { partes: readonly Parte[]; sobreTinta: boolean }) {
  return (
    <View style={estilos.contenido}>
      {partes.map((p, i) =>
        p.tipo === "texto" ? (
          <Texto key={i} tono={sobreTinta ? "sobreTinta" : "primario"}>
            {p.texto.trim()}
          </Texto>
        ) : (
          <FragmentoOculto key={i} aviso={p.aviso} sobreTinta={sobreTinta} />
        ),
      )}
    </View>
  );
}

export function Burbuja({
  tipo,
  partes,
  hora,
  leido,
  error,
  onReintentar,
}: {
  tipo: TipoBurbuja;
  partes: readonly Parte[];
  hora?: string;
  leido?: boolean;
  error?: boolean;
  onReintentar?: () => void;
}) {
  const propia = tipo === "propia";
  const derecha = tipo !== "ajena";
  const quien = tipo === "propia" ? "Tú" : tipo === "automatica" ? "Respuesta automática" : "Comprador";
  return (
    <View style={{ alignItems: derecha ? "flex-end" : "flex-start", gap: espacio[1] }}>
      <View
        accessible
        accessibilityLabel={`${quien}${hora ? `, ${hora}` : ""}: ${textoPlano(partes)}`}
        style={[
          estilos.burbuja,
          tipo === "propia" && { backgroundColor: color.tinta },
          tipo === "ajena" && { backgroundColor: claro.superficie2 },
          tipo === "automatica" && { backgroundColor: color.papel, borderWidth: 1, borderColor: color.neutro[400] },
        ]}
      >
        {tipo === "automatica" ? <EtiquetaIA texto={ETIQUETA_AUTOMATICA} icono="automatica" /> : null}
        <Contenido partes={partes} sobreTinta={propia} />
        {hora ? (
          <Texto nivel="pie" mono tono={propia ? "sobreTinta2" : "secundario"} style={{ alignSelf: "flex-end" }}>
            {hora}
          </Texto>
        ) : null}
      </View>
      {leido ? (
        <Texto nivel="pie" tono="secundario">
          Leído
        </Texto>
      ) : null}
      {error ? (
        <Pressable onPress={onReintentar} accessibilityRole="button" style={estilos.errorEnvio}>
          <Icono nombre="alerta" tamano={16} color={claro.texto2} />
          <Texto nivel="pie" tono="secundario">
            No se envió. Toca para reintentar.
          </Texto>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Burbuja del asistente: a la izquierda, gris 50 con borde, avatar con la chispa y la etiqueta de IA. */
export function BurbujaAsistente({ children, hora, ancha, pie }: { children: ReactNode; hora?: string; ancha?: boolean; pie?: string }) {
  return (
    <View style={estilos.filaAsistente}>
      <AvatarAsistente />
      <View style={[estilos.burbujaAsistente, ancha && { flex: 1, maxWidth: undefined }]}>
        <EtiquetaIA texto={ETIQUETA_ASISTENTE} />
        {children}
        {pie ? (
          <Texto nivel="pie" tono="secundario">
            {pie}
          </Texto>
        ) : null}
        {hora ? (
          <Texto nivel="pie" mono tono="secundario" style={{ alignSelf: "flex-end" }}>
            {hora}
          </Texto>
        ) : null}
      </View>
    </View>
  );
}

export function AvatarAsistente({ tamano = 32 }: { tamano?: 32 | 48 }) {
  return (
    <View style={[estilos.avatarAsistente, { width: tamano, height: tamano }]} accessibilityLabel="Asistente de Clover">
      <Icono nombre="asistente" tamano={tamano === 48 ? 24 : 20} />
    </View>
  );
}

/** Tres burbujas esqueleto alternadas (conversación cargando). */
export function BurbujasEsqueleto() {
  return (
    <View style={{ gap: espacio[3] }} accessibilityLabel="Cargando la conversación" accessibilityRole="progressbar">
      <Esqueleto ancho="60%" alto={56} style={{ alignSelf: "flex-start", ...esquina.m }} />
      <Esqueleto ancho="70%" alto={72} style={{ alignSelf: "flex-end", ...esquina.m }} />
      <Esqueleto ancho="50%" alto={48} style={{ alignSelf: "flex-start", ...esquina.m }} />
    </View>
  );
}

// ---------------------------------------------------------------- Tarjeta de rifa en chat (fija)

export function TarjetaRifaChat({ rifa, onPress }: { rifa: Rifa; onPress?: () => void }) {
  const porcentaje = Math.round((rifa.vendidos / rifa.boletos) * 100);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${rifa.titulo}. ${formatearPesos(rifa.precio)}. ${formatearCantidad(rifa.vendidos)} de ${formatearCantidad(rifa.boletos)} vendidos. Abrir el panel de la rifa`}
      style={estilos.tarjetaRifa}
    >
      <View style={estilos.marcador}>
        <Icono nombre="premio" tamano={24} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Texto nivel="cuerpoFuerte" numberOfLines={1}>
          {rifa.titulo}
        </Texto>
        <Texto nivel="pie" mono tono="secundario" numberOfLines={1}>
          {formatearPesos(rifa.precio)} · {formatearCantidad(rifa.vendidos)} de {formatearCantidad(rifa.boletos)} vendidos
        </Texto>
        <Progreso valor={porcentaje} fina />
        <Texto nivel="pie" mono tono="secundario" numberOfLines={2}>
          Sorteo {formatearFecha(rifa.fechaSorteo)} · {rifa.horaSorteo} · {loteria(rifa.loteria).nombre}
        </Texto>
      </View>
      <Icono nombre="adelante" tamano={20} color={claro.texto2} />
    </Pressable>
  );
}

// ---------------------------------------------------------------- Respuestas sugeridas

/** Chip de respuesta sugerida: borde discontinuo gris 600, chispa de 16 px, nunca con forma de burbuja. */
export function ChipSugerido({ texto, onPress, bloque }: { texto: string; onPress: () => void; bloque?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Respuesta sugerida por el asistente: ${texto}`}
      accessibilityHint="La pone en el campo de escritura. No envía nada."
      style={({ pressed }) => [estilos.chip, bloque && estilos.chipBloque, pressed && { backgroundColor: claro.superficie }]}
    >
      <Icono nombre="asistente" tamano={16} />
      <Texto nivel={bloque ? "cuerpo" : "pie"} numberOfLines={bloque ? undefined : 2} style={{ flexShrink: 1 }}>
        {texto}
      </Texto>
    </Pressable>
  );
}

export function FilaSugerencias({
  sugerencias,
  cargando,
  onElegir,
  onOcultar,
}: {
  sugerencias: readonly { texto: string; etiqueta?: string }[];
  cargando?: boolean;
  onElegir: (texto: string) => void;
  onOcultar?: () => void;
}) {
  return (
    <View style={estilos.sugerencias}>
      <View style={estilos.sugerenciasCabeza}>
        <View style={{ flex: 1 }}>
          <EtiquetaIA texto={ETIQUETA_SUGERIDA} />
        </View>
        {onOcultar ? (
          <Pressable onPress={onOcultar} accessibilityRole="button" accessibilityLabel="Ocultar sugerencias" hitSlop={12}>
            <Texto nivel="pie" style={{ textDecorationLine: "underline", fontWeight: "600" }}>
              Ocultar
            </Texto>
          </Pressable>
        ) : null}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: espacio[2], paddingHorizontal: margen }} keyboardShouldPersistTaps="handled">
        {cargando
          ? [0, 1, 2].map((i) => <View key={i} style={[estilos.chip, { width: 160, borderColor: claro.lineaControl }]} accessibilityLabel="Cargando sugerencias" />)
          : sugerencias.map((s) => <ChipSugerido key={s.texto} texto={s.etiqueta ?? s.texto} onPress={() => onElegir(s.texto)} />)}
      </ScrollView>
    </View>
  );
}

/** Línea sobre el campo cuando el texto vino del asistente: hay que revisarlo antes de enviar. */
export function LineaSugerido({ onQuitar }: { onQuitar: () => void }) {
  return (
    <View style={estilos.lineaSugerido}>
      <Icono nombre="asistente" tamano={16} color={claro.texto2} />
      <Texto nivel="pie" tono="secundario" style={{ flex: 1 }}>
        Texto sugerido por el asistente. Revísalo y edítalo antes de enviar.
      </Texto>
      <Pressable onPress={onQuitar} accessibilityRole="button" accessibilityLabel="Quitar el texto sugerido" hitSlop={12}>
        <Texto nivel="pie" style={{ textDecorationLine: "underline", fontWeight: "600" }}>
          Quitar
        </Texto>
      </Pressable>
    </View>
  );
}

// ---------------------------------------------------------------- Compositor

export interface PropsCompositor {
  valor: string;
  onCambiar: (v: string) => void;
  onEnviar: () => void;
  placeholder: string;
  /** Botón con texto («Publicar», «Responder») en lugar del círculo de enviar. */
  textoBoton?: string;
  max?: number;
  onAdjuntar?: () => void;
  etiquetaAdjuntar?: string;
  bloqueado?: boolean;
  /** Lo que va encima del campo (avisos, línea de sugerido, etiqueta). */
  encima?: ReactNode;
  error?: string | null;
  inferior?: number;
  autoFocus?: boolean;
}

export function Compositor({
  valor,
  onCambiar,
  onEnviar,
  placeholder,
  textoBoton,
  max,
  onAdjuntar,
  etiquetaAdjuntar = "Adjuntar foto",
  bloqueado,
  encima,
  error,
  inferior = 0,
  autoFocus,
}: PropsCompositor) {
  const vacio = !valor.trim();
  const inactivo = vacio || bloqueado || (max !== undefined && valor.length > max);
  return (
    <View style={[estilos.compositor, { paddingBottom: espacio[2] + inferior }]}>
      {encima}
      <View style={estilos.compositorFila}>
        {onAdjuntar ? <BotonIcono icono="adjuntar" etiqueta={etiquetaAdjuntar} onPress={onAdjuntar} /> : null}
        <View style={[estilos.campo, error ? { borderColor: claro.error, borderWidth: 2 } : null]}>
          <TextInput
            value={valor}
            onChangeText={onCambiar}
            placeholder={placeholder}
            placeholderTextColor={claro.texto2}
            multiline
            autoFocus={autoFocus}
            accessibilityLabel={placeholder}
            aria-invalid={Boolean(error)}
            style={[estilosTexto.cuerpo, estilos.entrada]}
          />
          {max !== undefined && !textoBoton ? (
            <Texto nivel="pie" mono tono={valor.length > max ? "error" : "secundario"} accessibilityLabel={`${valor.length} de ${max} caracteres`}>
              {valor.length} / {max}
            </Texto>
          ) : null}
        </View>
        {textoBoton ? (
          <Pressable
            onPress={inactivo ? undefined : onEnviar}
            accessibilityRole="button"
            accessibilityState={{ disabled: Boolean(inactivo) }}
            style={[estilos.botonTexto, { backgroundColor: inactivo ? claro.linea : color.tinta }]}
          >
            <Texto nivel="cuerpoFuerte" style={{ color: inactivo ? claro.texto3 : color.papel }}>
              {textoBoton}
            </Texto>
          </Pressable>
        ) : (
          <Pressable
            onPress={inactivo ? undefined : onEnviar}
            accessibilityRole="button"
            accessibilityLabel="Enviar"
            accessibilityState={{ disabled: Boolean(inactivo) }}
            style={[estilos.enviar, { backgroundColor: inactivo ? claro.linea : color.tinta }]}
          >
            <Icono nombre="enviar" tamano={20} color={inactivo ? claro.texto3 : color.papel} />
          </Pressable>
        )}
      </View>
      {max !== undefined && textoBoton ? (
        <Texto nivel="pie" mono tono={valor.length > max ? "error" : "secundario"} style={{ alignSelf: "flex-end", paddingHorizontal: margen }} accessibilityLabel={`${valor.length} de ${max} caracteres`}>
          {valor.length} / {max}
        </Texto>
      ) : null}
      {error ? (
        <View style={{ flexDirection: "row", gap: espacio[1], paddingHorizontal: margen }} accessibilityLiveRegion="polite">
          <Icono nombre="error-circulo" tamano={16} color={claro.error} />
          <Texto nivel="pie" tono="error" style={{ flex: 1 }}>
            {error}
          </Texto>
        </View>
      ) : null}
    </View>
  );
}

/** Barra gris en lugar del compositor (bloqueado, canal cerrado). */
export function BarraSinEscritura({ texto, accion, onAccion, inferior = 0 }: { texto: string; accion?: string; onAccion?: () => void; inferior?: number }) {
  return (
    <View style={[estilos.sinEscritura, { paddingBottom: espacio[3] + inferior }]}>
      <Texto nivel="pie" tono="secundario" style={{ flex: 1 }}>
        {texto}
      </Texto>
      {accion ? (
        <Pressable onPress={onAccion} accessibilityRole="button" hitSlop={12} style={{ minHeight: medida.areaTactil, justifyContent: "center" }}>
          <Texto nivel="cuerpoFuerte" style={{ textDecorationLine: "underline" }}>
            {accion}
          </Texto>
        </Pressable>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  oculto: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: radio.pildora, paddingHorizontal: espacio[2], paddingVertical: 2, alignSelf: "flex-start" },
  avisoChat: { ...esquina.m, backgroundColor: claro.superficie, padding: espacio[3], flexDirection: "row", gap: espacio[2], marginHorizontal: espacio[3] },
  contenido: { gap: espacio[1] },
  burbuja: { ...esquina.m, maxWidth: "80%", paddingHorizontal: espacio[4], paddingVertical: espacio[3], gap: espacio[1] },
  errorEnvio: { flexDirection: "row", alignItems: "center", gap: espacio[1], minHeight: 32 },
  filaAsistente: { flexDirection: "row", alignItems: "flex-start", gap: espacio[2] },
  burbujaAsistente: { ...esquina.m, maxWidth: "88%", backgroundColor: claro.superficie, borderWidth: 1, borderColor: claro.linea, padding: espacio[4], gap: espacio[3] },
  avatarAsistente: { ...esquina.s, backgroundColor: claro.superficie2, alignItems: "center", justifyContent: "center" },
  tarjetaRifa: {
    ...esquina.m,
    marginHorizontal: margen,
    marginBottom: espacio[2],
    borderWidth: 1,
    borderColor: claro.linea,
    padding: espacio[3],
    flexDirection: "row",
    alignItems: "center",
    gap: espacio[3],
    backgroundColor: color.papel,
  },
  marcador: { ...esquina.s, width: 48, height: 48, backgroundColor: claro.superficie2, alignItems: "center", justifyContent: "center" },
  chip: {
    minHeight: 48,
    maxWidth: 280,
    borderRadius: radio.pildora,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: color.neutro[600],
    backgroundColor: color.papel,
    paddingHorizontal: espacio[4],
    paddingVertical: espacio[2],
    flexDirection: "row",
    alignItems: "center",
    gap: espacio[2],
  },
  chipBloque: { ...esquina.m, maxWidth: undefined, alignItems: "flex-start", padding: espacio[4] },
  sugerencias: { borderTopWidth: 1, borderTopColor: claro.linea, paddingVertical: espacio[2], gap: espacio[2], backgroundColor: color.papel },
  sugerenciasCabeza: { flexDirection: "row", alignItems: "center", paddingHorizontal: margen, gap: espacio[2] },
  lineaSugerido: { flexDirection: "row", alignItems: "center", gap: espacio[2], paddingHorizontal: margen },
  compositor: { borderTopWidth: 1, borderTopColor: claro.linea, backgroundColor: color.papel, paddingTop: espacio[2], gap: espacio[2] },
  compositorFila: { flexDirection: "row", alignItems: "flex-end", gap: espacio[2], paddingHorizontal: espacio[2] },
  campo: {
    flex: 1,
    minHeight: medida.controlAlto,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: claro.lineaControl,
    paddingHorizontal: espacio[4],
    paddingVertical: espacio[2],
    flexDirection: "row",
    alignItems: "center",
    gap: espacio[2],
  },
  entrada: { flex: 1, color: claro.texto, maxHeight: 120, paddingVertical: 2 },
  enviar: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  botonTexto: { minHeight: 48, borderRadius: radio.pildora, paddingHorizontal: espacio[4], alignItems: "center", justifyContent: "center" },
  sinEscritura: { backgroundColor: claro.superficie, paddingHorizontal: margen, paddingTop: espacio[3], flexDirection: "row", alignItems: "center", gap: espacio[3] },
});
