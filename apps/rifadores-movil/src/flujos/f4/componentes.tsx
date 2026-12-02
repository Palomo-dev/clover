/**
 * Componentes locales del Flujo 4 (alta). Variantes propias de piezas que `@/locales` no trae
 * como pide f4.md: enlace subrayado negro, avance del alta, tarjeta de opción, campo de código,
 * carga de archivo, hojas de origen / documento / videollamada, línea de tiempo, esqueleto,
 * lista con íconos e ilustración de cédula.
 */
import { forwardRef, type ReactNode } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputInstance,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { Boton, Fila, Hoja, Icono, Lista, Texto, type NombreIcono } from "@/locales";
import { claro, color, esquina, espacio, estilosTexto, medida, mono, radio } from "@/tema";

// ---------------------------------------------------------------- Enlaces

const estiloEnlace: TextStyle = {
  ...estilosTexto.cuerpoFuerte,
  color: color.tinta,
  textDecorationLine: "underline",
};

/** Enlace suelto (Geist 600 negro subrayado), con 48 px de área táctil. */
export function Enlace({
  texto,
  onPress,
  etiqueta,
  centrado,
  style,
}: {
  texto: string;
  onPress: () => void;
  etiqueta?: string;
  centrado?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={etiqueta ?? texto}
      hitSlop={4}
      style={({ pressed }) => [estilos.enlace, centrado && { alignSelf: "center" }, pressed && { opacity: 0.6 }, style]}
    >
      <Text style={estiloEnlace}>{texto}</Text>
    </Pressable>
  );
}

/** Enlace dentro de un párrafo. */
export function EnlaceEnLinea({ children, onPress }: { children: string; onPress: () => void }) {
  return (
    <Text accessibilityRole="link" onPress={onPress} style={estiloEnlace}>
      {children}
    </Text>
  );
}

/** «¿Ya tienes cuenta? Ingresar» centrado bajo el botón de la franja. */
export function PieConEnlace({ antes, enlace, onPress }: { antes?: string; enlace: string; onPress: () => void }) {
  return (
    <View style={estilos.pieEnlace}>
      {antes ? <Texto>{antes}</Texto> : null}
      <Enlace texto={enlace} onPress={onPress} />
    </View>
  );
}

// ---------------------------------------------------------------- Avance del alta

const NOMBRES_PASO = { 1: "Tu cuenta", 2: "Tu identidad", 3: "Tu cuenta bancaria" } as const;

/** Barra fina de 4 px (Verde Trébol sobre gris 200) + «Paso 2 de 3 · Tu identidad». */
export function Avance({ paso }: { paso: 1 | 2 | 3 }) {
  const valor = (paso / 3) * 100;
  return (
    <View
      style={{ gap: espacio[2] }}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`Paso ${paso} de 3: ${NOMBRES_PASO[paso]}`}
      accessibilityValue={{ min: 0, max: 3, now: paso }}
    >
      <View style={estilos.avanceRiel}>
        <View style={{ width: `${valor}%`, height: "100%", backgroundColor: color.verdeTrebol, borderRadius: 2 }} />
      </View>
      <Texto nivel="pie" tono="secundario">
        Paso <Texto nivel="pie" mono tono="secundario">{paso}</Texto> de <Texto nivel="pie" mono tono="secundario">3</Texto> · {NOMBRES_PASO[paso]}
      </Texto>
    </View>
  );
}

// ---------------------------------------------------------------- Íconos en caja y listas

export function CajaIcono({
  icono,
  tamano = 40,
  tamanoIcono = 24,
  fondo = claro.superficie2,
  colorIcono = color.tinta,
}: {
  icono: NombreIcono;
  tamano?: number;
  tamanoIcono?: 16 | 20 | 24 | 32 | 48;
  fondo?: string;
  colorIcono?: string;
}) {
  const r = tamano >= 64 ? 16 : tamano >= 40 ? 12 : 8;
  return (
    <View
      style={{
        width: tamano,
        height: tamano,
        backgroundColor: fondo,
        alignItems: "center",
        justifyContent: "center",
        borderTopLeftRadius: r,
        borderBottomLeftRadius: r,
        borderBottomRightRadius: r,
      }}
    >
      <Icono nombre={icono} tamano={tamanoIcono} color={colorIcono} />
    </View>
  );
}

export interface ItemIcono {
  icono: NombreIcono;
  texto: ReactNode;
  /** Reemplaza al ícono (p. ej. la insignia de rifador verificado). */
  nodo?: ReactNode;
}

/** Lista simple con ícono de 20 o 24 px y texto 16/24. */
export function ListaIconos({ items, tamano = 24 }: { items: ItemIcono[]; tamano?: 20 | 24 }) {
  return (
    <View style={{ gap: espacio[3] }}>
      {items.map((it, i) => (
        <View key={i} style={estilos.itemIcono}>
          <View style={{ paddingTop: tamano === 20 ? 2 : 0 }}>
            {it.nodo ?? <Icono nombre={it.icono} tamano={tamano} />}
          </View>
          <View style={{ flex: 1 }}>{typeof it.texto === "string" ? <Texto>{it.texto}</Texto> : it.texto}</View>
        </View>
      ))}
    </View>
  );
}

// ---------------------------------------------------------------- Tarjeta de opción (radio grande)

export function OpcionRadio({
  titulo,
  texto,
  elegida,
  error,
  onPress,
}: {
  titulo: string;
  texto: string;
  elegida: boolean;
  error?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: elegida }}
      accessibilityLabel={`${titulo}. ${texto}`}
      style={[
        estilos.opcion,
        { borderColor: error ? claro.error : elegida ? color.tinta : color.neutro[300], borderWidth: elegida ? 2 : 1, padding: elegida ? 15 : 16 },
      ]}
    >
      <View style={[estilos.radio, elegida && { backgroundColor: color.tinta, borderColor: color.tinta }]}>
        {elegida ? <View style={estilos.radioPunto} /> : null}
      </View>
      <View style={{ flex: 1 }}>
        <Texto nivel="cuerpoFuerte">{titulo}</Texto>
        <Texto tono="secundario">{texto}</Texto>
      </View>
    </Pressable>
  );
}

/** Texto de error de formulario (rojo, ícono error-circulo de 16 px). */
export function ErrorCampo({ children }: { children: ReactNode }) {
  return (
    <View style={estilos.error} accessibilityLiveRegion="polite" accessibilityRole="alert">
      <View style={{ paddingTop: 0 }}>
        <Icono nombre="error-circulo" tamano={16} color={claro.error} />
      </View>
      <Texto nivel="pie" tono="error" style={{ flex: 1 }}>
        {children}
      </Texto>
    </View>
  );
}

// ---------------------------------------------------------------- Campo de código

export interface PropsCampoCodigo {
  valor: string;
  onCambiar: (v: string) => void;
  error?: boolean;
  deshabilitado?: boolean;
  exito?: boolean;
  autoFocus?: boolean;
}

/**
 * Seis casillas de 48 × 56 (Mono 28/32) sobre un solo campo invisible, para que pegar los seis
 * dígitos y el autocompletado del SMS funcionen.
 */
export const CampoCodigo = forwardRef<TextInputInstance, PropsCampoCodigo>(function CampoCodigo(
  { valor, onCambiar, error, deshabilitado, exito, autoFocus },
  ref,
) {
  const foco = Math.min(valor.length, 5);
  return (
    <View style={{ width: 6 * 48 + 5 * 8, height: 56 }}>
      <View style={estilos.codigoFila} importantForAccessibility="no-hide-descendants">
        {Array.from({ length: 6 }, (_, i) => {
          const activa = !deshabilitado && !error && i === foco && valor.length < 6;
          return (
            <View
              key={i}
              style={[
                estilos.casillaCodigo,
                activa && { borderColor: color.tinta, borderWidth: 2 },
                error && { borderColor: claro.error, borderWidth: 2 },
                deshabilitado && { backgroundColor: claro.superficie, borderColor: claro.linea },
              ]}
            >
              {exito ? (
                <Icono nombre="check" tamano={24} color={claro.textoVerde} />
              ) : (
                <Text style={[estilosTexto.h2, mono, { fontSize: 28, lineHeight: 32, color: deshabilitado ? claro.texto3 : claro.texto }]}>
                  {valor[i] ?? ""}
                </Text>
              )}
            </View>
          );
        })}
      </View>
      <TextInput
        ref={ref}
        value={valor}
        onChangeText={(t) => onCambiar(t.replace(/\D/g, "").slice(0, 6))}
        keyboardType="number-pad"
        inputMode="numeric"
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        maxLength={6}
        autoFocus={autoFocus}
        editable={!deshabilitado}
        caretHidden
        accessibilityLabel="Código de verificación"
        accessibilityHint="Seis dígitos"
        aria-invalid={Boolean(error)}
        style={estilos.codigoOculto}
      />
    </View>
  );
});

// ---------------------------------------------------------------- Archivos

/** Archivo cargado: ícono documento + nombre + fecha en Mono + «Cambiar». */
export function ArchivoFila({
  nombre,
  detalle,
  onCambiar,
  error,
}: {
  nombre: string;
  detalle: string;
  onCambiar: () => void;
  error?: boolean;
}) {
  return (
    <View style={[estilos.archivo, error && { borderColor: claro.error, borderWidth: 2 }]}>
      <CajaIcono icono="documento" />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Texto nivel="cuerpoFuerte" style={{ flexShrink: 1 }}>
          {nombre}
        </Texto>
        <Texto nivel="pie" mono tono="secundario">
          {detalle}
        </Texto>
      </View>
      <Enlace texto="Cambiar" etiqueta={`Cambiar ${nombre}`} onPress={onCambiar} />
    </View>
  );
}

/** Zona de carga vacía (R2: ícono subir + «Subir archivo»; R5: área punteada). */
export function ZonaCarga({
  titulo,
  detalle,
  boton,
  onPress,
  error,
}: {
  titulo?: string;
  detalle?: string;
  boton?: string;
  onPress: () => void;
  error?: boolean;
}) {
  if (boton) {
    return (
      <View style={[estilos.carga, error && { borderColor: claro.error, borderWidth: 2 }]}>
        <Icono nombre="subir" tamano={32} />
        <Boton texto={boton} variante="secundario" onPress={onPress} />
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[titulo, detalle].filter(Boolean).join(". ")}
      style={({ pressed }) => [estilos.carga, error && { borderColor: claro.error, borderWidth: 2 }, pressed && { backgroundColor: claro.superficie }]}
    >
      <Icono nombre="subir" tamano={32} />
      {titulo ? <Texto nivel="cuerpoFuerte">{titulo}</Texto> : null}
      {detalle ? (
        <Texto nivel="pie" tono="secundario">
          {detalle}
        </Texto>
      ) : null}
    </Pressable>
  );
}

export type OrigenArchivo = "archivo" | "fotos" | "camara";

/** Hoja inferior «Sube el certificado» / «Sube la certificación». */
export function HojaOrigen({
  visible,
  titulo,
  onCerrar,
  onElegir,
}: {
  visible: boolean;
  titulo: string;
  onCerrar: () => void;
  onElegir: (o: OrigenArchivo) => void;
}) {
  return (
    <Hoja visible={visible} onCerrar={onCerrar} titulo={titulo} accion={<Boton texto="Cancelar" variante="secundario" bloque onPress={onCerrar} />}>
      <Lista>
        <Fila icono="documento" titulo="Elegir archivo" chevron={false} onPress={() => onElegir("archivo")} />
        <Fila icono="imagen" titulo="Elegir de Fotos" chevron={false} onPress={() => onElegir("fotos")} />
        <Fila icono="camara" titulo="Tomar foto" chevron={false} onPress={() => onElegir("camara")} />
      </Lista>
    </Hoja>
  );
}

/**
 * Documento legal en «navegador dentro de la app» (hoja de pantalla completa con «Listo»).
 * En el ejemplo no hay URL de los documentos: se dice en pantalla.
 */
export function HojaDocumento({ titulo, visible, onCerrar }: { titulo: string; visible: boolean; onCerrar: () => void }) {
  return (
    <Hoja visible={visible} onCerrar={onCerrar} titulo={titulo} alta accion={<Boton texto="Listo" bloque onPress={onCerrar} />}>
      <Texto tono="secundario">
        Aquí se abre el documento completo en el navegador de la app. En este entorno de ensayo aún no está publicado.
      </Texto>
    </Hoja>
  );
}

/** Hoja de R3.3 «Verifícate sin la selfie» (también desde permiso negado y selfie fallida). */
export function HojaVideollamada({ visible, onCerrar, onPedir }: { visible: boolean; onCerrar: () => void; onPedir: () => void }) {
  return (
    <Hoja
      visible={visible}
      onCerrar={onCerrar}
      titulo="Verifícate sin la selfie"
      accion={
        <>
          <Boton texto="Pedir videollamada" bloque onPress={onPedir} />
          <Boton texto="Volver" variante="secundario" bloque onPress={onCerrar} />
        </>
      }
    >
      <Texto>
        Una persona del equipo de Clover revisa tu cédula contigo en una videollamada de <Texto mono>10</Texto> minutos. Te escribimos para
        agendarla. Tarda hasta <Texto mono>3</Texto> días hábiles.
      </Texto>
    </Hoja>
  );
}

// ---------------------------------------------------------------- Línea de tiempo

export type EstadoHito = "hecho" | "actual" | "pendiente" | "observacion";

export function LineaTiempo({ hitos }: { hitos: { titulo: string; fecha: string; estado: EstadoHito }[] }) {
  return (
    <View accessibilityRole="list">
      {hitos.map((h, i) => {
        const ultimo = i === hitos.length - 1;
        const marca =
          h.estado === "hecho" ? (
            <View style={[estilos.marca, { backgroundColor: color.verdeTrebol }]}>
              <Icono nombre="check" tamano={16} color={color.tinta} />
            </View>
          ) : h.estado === "actual" ? (
            <View style={[estilos.marca, { backgroundColor: color.tinta }]}>
              <Icono nombre="reloj" tamano={16} color={color.papel} />
            </View>
          ) : h.estado === "observacion" ? (
            <View style={[estilos.marca, { backgroundColor: color.papel, borderWidth: 2, borderColor: color.tinta }]}>
              <Icono nombre="alerta" tamano={16} color={color.tinta} />
            </View>
          ) : (
            <View style={[estilos.marca, { backgroundColor: color.papel, borderWidth: 1, borderColor: color.neutro[300] }]}>
              <Texto nivel="pie" mono tono="secundario">
                {i + 1}
              </Texto>
            </View>
          );
        const estadoLector = h.estado === "hecho" ? "hecho" : h.estado === "actual" ? "en curso" : h.estado === "observacion" ? "con observación" : "pendiente";
        return (
          <View key={h.titulo} style={{ flexDirection: "row", gap: espacio[3] }} accessible accessibilityLabel={`${h.titulo}, ${h.fecha}, ${estadoLector}`}>
            <View style={{ alignItems: "center" }}>
              {marca}
              {!ultimo ? <View style={[estilos.riel, h.estado === "hecho" && { backgroundColor: color.tinta }]} /> : null}
            </View>
            <View style={{ flex: 1, paddingBottom: ultimo ? 0 : espacio[4] }}>
              <Texto nivel="cuerpoFuerte" tono={h.estado === "pendiente" ? "secundario" : "primario"}>
                {h.titulo}
              </Texto>
              <Texto nivel="dato" tono="secundario">
                {h.fecha}
              </Texto>
            </View>
          </View>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------- Esqueleto

export function Esqueleto({ alto, ancho = "100%", style }: { alto: number; ancho?: number | `${number}%`; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ height: alto, width: ancho, backgroundColor: claro.superficie2, borderRadius: radio.s }, style]} />;
}

// ---------------------------------------------------------------- Ilustración de cédula

/** Cédula dibujada (retrato + líneas de datos). `borrosa` la difumina; `corte` marca la zona cortada. */
export function IlustracionCedula({
  ancho = 240,
  borrosa,
  corte,
  sobreTinta,
}: {
  ancho?: number;
  borrosa?: boolean;
  corte?: boolean;
  sobreTinta?: boolean;
}) {
  const alto = Math.round(ancho * 0.632);
  const s = ancho / 240;
  const fondo = sobreTinta ? color.neutro[200] : color.neutro[100];
  const tinta = sobreTinta ? color.neutro[400] : color.neutro[300];
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      style={{
        width: ancho,
        height: alto,
        backgroundColor: fondo,
        borderRadius: 12 * s,
        padding: 16 * s,
        flexDirection: "row",
        gap: 14 * s,
        opacity: borrosa ? 0.55 : 1,
        overflow: "hidden",
      }}
    >
      <View style={{ width: 64 * s, height: 80 * s, backgroundColor: tinta, borderRadius: 8 * s }} />
      <View style={{ flex: 1, gap: 10 * s, paddingTop: 6 * s }}>
        {[1, 0.8, 0.9, 0.6].map((w, i) => (
          <View key={i} style={{ width: `${w * 100}%`, height: 8 * s, backgroundColor: tinta, borderRadius: 4 * s }} />
        ))}
      </View>
      {corte ? (
        <View
          style={{
            position: "absolute",
            left: 4 * s,
            right: 4 * s,
            bottom: 4 * s,
            height: 36 * s,
            borderWidth: 1.5,
            borderStyle: "dashed",
            borderColor: claro.error,
            borderRadius: 4,
          }}
        />
      ) : null}
    </View>
  );
}

/** Esquinas guía de 32 px (blancas; Verde Trébol al detectar). */
export function EsquinasGuia({ detectada, colorBase = color.papel }: { detectada?: boolean; colorBase?: string }) {
  const c = detectada ? color.verdeTrebol : colorBase;
  const base: ViewStyle = { position: "absolute", width: 32, height: 32, borderColor: c };
  return (
    <>
      <View style={[base, { top: -6, left: -6, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 16 }]} />
      <View style={[base, { top: -6, right: -6, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 16 }]} />
      <View style={[base, { bottom: -6, left: -6, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 16 }]} />
      <View style={[base, { bottom: -6, right: -6, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 16 }]} />
    </>
  );
}

// ---------------------------------------------------------------- Tarea

/** Fila de tarea o de paso: ícono (o caja), texto 16/24, pie y lo de la derecha (flecha o check). */
export function FilaPaso({
  icono,
  caja,
  titulo,
  detalle,
  detalleTono = "secundario",
  derecha,
  onPress,
  deshabilitado,
  etiqueta,
}: {
  icono: NombreIcono;
  caja?: boolean;
  titulo: ReactNode;
  detalle?: ReactNode;
  detalleTono?: "secundario" | "error";
  derecha?: ReactNode;
  onPress?: () => void;
  deshabilitado?: boolean;
  etiqueta: string;
}) {
  const tinta = deshabilitado ? color.neutro[400] : color.tinta;
  return (
    <Pressable
      onPress={deshabilitado ? undefined : onPress}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityState={{ disabled: Boolean(deshabilitado) }}
      style={({ pressed }) => [estilos.filaPaso, pressed && !deshabilitado && { backgroundColor: claro.superficie }]}
    >
      {caja ? <CajaIcono icono={icono} colorIcono={tinta} /> : <Icono nombre={icono} tamano={24} color={tinta} />}
      <View style={{ flex: 1, gap: 2 }}>
        {typeof titulo === "string" ? (
          <Texto nivel={caja ? "cuerpoFuerte" : "cuerpo"} style={deshabilitado ? { color: color.neutro[400] } : undefined}>
            {titulo}
          </Texto>
        ) : (
          titulo
        )}
        {detalle ? (
          typeof detalle === "string" ? (
            <Texto nivel="pie" tono={deshabilitado ? "deshabilitado" : detalleTono}>
              {detalle}
            </Texto>
          ) : (
            detalle
          )
        ) : null}
      </View>
      {derecha ?? <Icono nombre="adelante" tamano={20} color={deshabilitado ? color.neutro[400] : claro.texto2} />}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  enlace: { minHeight: medida.areaTactil, justifyContent: "center", alignSelf: "flex-start" },
  pieEnlace: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: espacio[1], flexWrap: "wrap" },
  avanceRiel: { height: 4, borderRadius: 2, backgroundColor: claro.superficie2, overflow: "hidden" },
  itemIcono: { flexDirection: "row", gap: espacio[3], alignItems: "flex-start" },
  opcion: { ...esquina.m, flexDirection: "row", gap: espacio[3], alignItems: "flex-start", backgroundColor: color.papel },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: claro.lineaControl,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 0,
  },
  radioPunto: { width: 10, height: 10, borderRadius: 5, backgroundColor: color.papel },
  error: { flexDirection: "row", gap: espacio[1], alignItems: "flex-start" },
  codigoFila: { flexDirection: "row", gap: espacio[2] },
  casillaCodigo: {
    width: 48,
    height: 56,
    borderRadius: radio.s,
    borderWidth: 1,
    borderColor: claro.lineaControl,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: color.papel,
  },
  codigoOculto: { ...StyleSheet.absoluteFill, opacity: 0.011, color: "transparent", fontSize: 28 },
  archivo: {
    ...esquina.m,
    flexDirection: "row",
    alignItems: "center",
    gap: espacio[3],
    padding: espacio[3],
    borderWidth: 1,
    borderColor: claro.linea,
    backgroundColor: color.papel,
  },
  carga: {
    ...esquina.m,
    alignItems: "center",
    justifyContent: "center",
    gap: espacio[2],
    paddingVertical: espacio[5],
    paddingHorizontal: espacio[4],
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: claro.lineaControl,
  },
  marca: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  riel: { width: 2, flex: 1, minHeight: 16, backgroundColor: claro.linea, marginVertical: 2 },
  filaPaso: { flexDirection: "row", alignItems: "center", gap: espacio[3], minHeight: 64, paddingVertical: espacio[3] },
});
