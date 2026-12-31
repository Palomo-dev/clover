/**
 * Piezas del alta que no existen en `@/locales` ni en `@clover/ui-movil`: la cámara a pantalla completa, la cédula y
 * el óvalo dibujados, la tarjeta del archivo, la opción con radio y el código con foco propio.
 */
import type { PropositoArchivo } from "@clover/datos-rifadores";
import type { AvisoVida } from "@clover/tokens/prueba-vida";
import { useAlEnfocar, type Rectangulo } from "@clover/ui-movil";
import { StatusBar } from "expo-status-bar";
import { forwardRef, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Image, Pressable, StyleSheet, TextInput, View, type StyleProp, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";
import { Boton, BotonIcono, CajaIcono, Enlace, Fila, Hoja, Icono, Lista, ProveedorTema, Tarjeta, Texto, type NombreIcono } from "@/locales";
import { claro, color, espacio, esquina, margen, negativo, radio, sombra } from "@/tema";
import { soloPdf, textoPermitidos } from "./archivos";

/* ---------- Cajas, notas y errores ---------- */

/** Caja de 44 con el estado de un paso o de un archivo: Trébol con chulo si está listo, rojo suave si hay que repetir. */
export function CajaEstado({ estado, icono }: { estado: "lista" | "error" | "sigue" | "pendiente"; icono: NombreIcono }) {
  if (estado === "lista") {
    return (
      <CajaIcono icono="check" style={{ backgroundColor: color.protagonista }}>
        <Icono nombre="check" tamano={20} color={color.sobreProtagonista} />
      </CajaIcono>
    );
  }
  if (estado === "error") {
    return (
      <CajaIcono icono="alerta" style={{ backgroundColor: claro.alertaSuave }}>
        <Icono nombre="alerta" tamano={20} color={claro.alertaTexto} />
      </CajaIcono>
    );
  }
  return <CajaIcono icono={icono} tamanoIcono={20} tono={estado === "sigue" ? "tinta" : "verde"} />;
}

/** Ícono en Pino y una frase, sin tarjeta. */
export function Nota({ icono = "info", children, style }: { icono?: NombreIcono; children: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ flexDirection: "row", gap: 10 }, style]}>
      <View style={{ paddingTop: 1 }}>
        <Icono nombre={icono} tamano={20} color={claro.textoSecundario} />
      </View>
      <Texto style={{ flex: 1, fontSize: 15, lineHeight: 22 }}>{children}</Texto>
    </View>
  );
}

/** Autorización de operador: lo que toda rifa nueva tiene que decir. */
export const NOTA_AUTORIZACION =
  "Las rifas que creas hoy no tienen todavía autorización de operador. Clover verifica tu identidad y el premio, y aprueba cada rifa a mano antes de publicarla.";

/** Frases con chulo de las pantallas de permiso. */
export function Chulos({ textos }: { textos: string[] }) {
  return (
    <View style={{ gap: 10, marginBottom: 14 }}>
      {textos.map((t) => (
        <Nota key={t} icono="check">
          {t}
        </Nota>
      ))}
    </View>
  );
}

/** Consejos con ícono de 22, uno debajo del otro. */
export function Consejos({ items }: { items: { icono: NombreIcono; texto: string }[] }) {
  return (
    <View style={{ gap: espacio[4] }}>
      {items.map((i) => (
        <View key={i.texto} style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <Icono nombre={i.icono} tamano={24} color={claro.textoSecundario} />
          <Texto style={{ flex: 1 }}>{i.texto}</Texto>
        </View>
      ))}
    </View>
  );
}

/** Error fuera de un campo: ícono y frase en rojo. */
export function ErrorLinea({ children }: { children: string }) {
  return (
    <View style={{ flexDirection: "row", gap: espacio[2] }} accessibilityRole="alert" accessibilityLiveRegion="assertive">
      <View style={{ paddingTop: 1 }}>
        <Icono nombre="alerta" tamano={20} color={claro.alertaTexto} />
      </View>
      <Texto nivel="pieFuerte" tono="error" style={{ flex: 1, fontSize: 15, lineHeight: 21 }}>
        {children}
      </Texto>
    </View>
  );
}

/** «No pudimos enviar…»: tarjeta blanca con el ícono de sin red; el botón del dock reintenta. */
export function AvisoRed({ children }: { children: string }) {
  return (
    <Tarjeta style={{ flexDirection: "row", alignItems: "center", gap: espacio[3], paddingVertical: espacio[3], paddingHorizontal: 14 }}>
      <Icono nombre="sin-red" tamano={20} color={claro.textoSecundario} />
      <View style={{ flex: 1 }} accessibilityRole="alert" accessibilityLiveRegion="polite">
        <Texto nivel="pieFuerte">{children}</Texto>
      </View>
    </Tarjeta>
  );
}

/* ---------- Opción con radio ---------- */

/** Fila de un `Grupo` que se elige: el radio va a la derecha. */
export function FilaRadio({ titulo, detalle, icono, elegida, onPress }: { titulo: string; detalle?: string; icono?: NombreIcono; elegida: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: elegida }}
      aria-checked={elegida}
      accessibilityLabel={[titulo, detalle].filter(Boolean).join(". ")}
    >
      <Fila
        icono={icono}
        titulo={titulo}
        detalle={detalle}
        derecha={<View style={[estilos.radio, elegida ? { borderWidth: 7, borderColor: claro.accion } : null]} />}
      />
    </Pressable>
  );
}

/* ---------- Archivos ---------- */

export interface PropsTarjetaArchivo {
  estado: "vacia" | "falta" | "lista" | "error" | "leyendo";
  titulo: string;
  detalle: string;
  /** «Subir» o «Cambiar». Vacía, se toca toda la tarjeta. */
  accion?: string;
  onAccion: () => void;
  /** 0 a 100 mientras sube. */
  progreso?: number;
}

/** El documento que se pide, en una tarjeta: vacía, subiendo, lista o con algo por corregir. */
export function TarjetaArchivo({ estado, titulo, detalle, accion, onAccion, progreso = 0 }: PropsTarjetaArchivo) {
  const caja = estado === "lista" ? "lista" : estado === "falta" || estado === "error" ? "error" : "pendiente";
  const cuerpo = (
    <>
      <CajaEstado estado={caja} icono={estado === "leyendo" ? "subir" : "mas"} />
      <View style={{ flex: 1, minWidth: 0 }} accessibilityRole={caja === "error" ? "alert" : undefined}>
        <Texto nivel="cuerpoFuerte">{titulo}</Texto>
        <Texto nivel="pie" tono="secundario">
          {detalle}
        </Texto>
        {estado === "leyendo" ? (
          <View style={estilos.riel} accessible accessibilityRole="progressbar" accessibilityLabel={detalle} accessibilityValue={{ min: 0, max: 100, now: progreso }}>
            <View style={[estilos.avance, { width: `${progreso}%` }]} />
          </View>
        ) : null}
      </View>
    </>
  );
  const estilo: ViewStyle = { flexDirection: "row", alignItems: "center", padding: 14 };
  if (estado === "vacia") {
    return (
      <Tarjeta onPress={onAccion} etiqueta={`${titulo}. ${detalle}`} style={estilo}>
        {cuerpo}
        <Icono nombre="adelante" tamano={20} color={claro.textoTerciario} />
      </Tarjeta>
    );
  }
  return (
    <Tarjeta style={estilo}>
      {cuerpo}
      {estado === "leyendo" ? (
        <BotonIcono icono="cerrar" etiqueta="Cancelar" onPress={onAccion} />
      ) : accion ? (
        <Enlace enFila onPress={onAccion} etiqueta={`${accion} ${titulo}`}>
          {accion}
        </Enlace>
      ) : null}
    </Tarjeta>
  );
}

export type OrigenArchivo = "archivo" | "fotos" | "camara";

/** De dónde sale el documento. Si solo se reciben PDF, no se ofrecen las fotos ni la cámara. */
export function HojaOrigen({
  visible,
  titulo,
  proposito,
  detalle,
  onCerrar,
  onElegir,
}: {
  visible: boolean;
  titulo: string;
  proposito: PropositoArchivo;
  detalle: string;
  onCerrar: () => void;
  onElegir: (o: OrigenArchivo) => void;
}) {
  return (
    <Hoja visible={visible} onCerrar={onCerrar} titulo={titulo}>
      <Texto nivel="pie" tono="secundario" style={{ marginBottom: espacio[3] }}>
        {`${detalle} ${textoPermitidos(proposito)}`}
      </Texto>
      <Lista suelta>
        {[
          <Fila key="archivo" icono="documento" titulo="Elegir un archivo" detalle="Desde tu celular o la nube" onPress={() => onElegir("archivo")} />,
          ...(soloPdf(proposito)
            ? []
            : [
                <Fila key="camara" icono="camara" titulo="Tomar una foto" onPress={() => onElegir("camara")} />,
                <Fila key="fotos" icono="imagen" titulo="Elegir de mis fotos" onPress={() => onElegir("fotos")} />,
              ]),
        ]}
      </Lista>
    </Hoja>
  );
}

/* ---------- Textos legales ---------- */

export type IdDocumento = "terminos" | "datos" | "biometria";

const DOCUMENTOS: Record<IdDocumento, { titulo: string; secciones: [string, string][] }> = {
  terminos: {
    titulo: "Términos para rifadores",
    secciones: [
      ["Quién puede rifar", "Personas mayores de 18 años y empresas con identidad verificada por Clover."],
      ["Qué revisamos", "Tu identidad, la factura, el serial y la prueba de propiedad de cada premio."],
      ["Cuándo recibes la plata", "Después de entregar el premio y de que Clover valide el acta."],
      ["Si incumples", "Pausamos las ventas y devolvemos la plata a quienes compraron."],
    ],
  },
  datos: {
    titulo: "Cómo cuidamos tus datos",
    secciones: [
      ["Qué te pedimos", "Correo o celular, tu cédula y, si rifas como empresa, el NIT y el certificado de Cámara."],
      ["Para qué", "Para confirmar quién eres, revisar tus rifas y desembolsarte."],
      ["Quién los ve", "Clover y su proveedor de verificación. Tus fotos viajan cifradas."],
      ["Tus derechos", "Puedes consultarlos, corregirlos o pedir que los borremos."],
    ],
  },
  biometria: {
    titulo: "Autorización biométrica",
    secciones: [
      ["Qué autorizas", "Que Clover trate tu imagen facial para verificar tu identidad y saber si ya está en otro perfil."],
      ["Quién la usa", "Clover y su proveedor de verificación, que no puede usarla para nada más."],
      ["Cuánto tiempo", "Borramos las imágenes y el patrón cifrado de tu cara a los 90 días, y guardamos solo el resultado."],
      ["Si cambias de idea", "Puedes consultar, corregir o retirar este permiso en Perfil, Privacidad."],
    ],
  },
};

/** El documento en lenguaje claro. `cual` en null la cierra. */
export function HojaDocumento({ cual, onCerrar }: { cual: IdDocumento | null; onCerrar: () => void }) {
  // Se guarda el último para que el texto no desaparezca mientras la hoja baja.
  const [ultimo, setUltimo] = useState<IdDocumento>(cual ?? "terminos");
  if (cual && cual !== ultimo) setUltimo(cual);
  const d = DOCUMENTOS[cual ?? ultimo];
  return (
    <Hoja visible={cual !== null} onCerrar={onCerrar} titulo={d.titulo} accion={<Boton texto="Entendido" bloque onPress={onCerrar} />}>
      <View style={{ gap: 14 }}>
        {d.secciones.map(([titulo, texto]) => (
          <View key={titulo} style={{ gap: 2 }}>
            <Texto nivel="h3">{titulo}</Texto>
            <Texto style={{ fontSize: 15, lineHeight: 22 }}>{texto}</Texto>
          </View>
        ))}
      </View>
    </Hoja>
  );
}

/* ---------- Código ---------- */

/**
 * Las casillas (seis, o las que pida el servidor) con un solo campo encima (pegar y autocompletar por SMS). La pieza compartida `CodigoVerificacion` no
 * deja abrir el teclado sola ni volver a enfocar al regresar del correo, y no tiene el estado correcto.
 */
export const CampoCodigo = forwardRef<
  ComponentRef<typeof TextInput>,
  { valor: string; onCambiar: (v: string) => void; cifras?: number; etiqueta?: string; error?: boolean; exito?: boolean; deshabilitado?: boolean }
>(function CampoCodigo({ valor, onCambiar, cifras = 6, etiqueta = "Código de verificación", error, exito, deshabilitado }, ref) {
  const [foco, setFoco] = useState(false);
  const alEnfocar = useAlEnfocar();
  return (
    <View>
      <View style={{ flexDirection: "row", gap: espacio[2] }} importantForAccessibility="no-hide-descendants" aria-hidden>
        {Array.from({ length: cifras }, (_, i) => (
          <View
            key={i}
            style={[
              estilos.casilla,
              foco && !error && !deshabilitado && i === valor.length ? { borderWidth: 2, borderColor: claro.accion } : null,
              error ? { borderWidth: 2, borderColor: color.alerta } : null,
              exito ? { backgroundColor: color.energia, borderColor: color.energia } : null,
            ]}
          >
            <Texto nivel="h1" accessibilityRole="text" maxFontSizeMultiplier={1.3} tono={deshabilitado && !exito ? "secundario" : "primario"} style={{ fontSize: 28 }}>
              {valor[i] ?? ""}
            </Texto>
          </View>
        ))}
      </View>
      <TextInput
        ref={ref}
        value={valor}
        onChangeText={(t) => onCambiar(t.replace(/\D/g, "").slice(0, cifras))}
        onFocus={() => {
          setFoco(true);
          alEnfocar(true);
        }}
        onBlur={() => {
          setFoco(false);
          alEnfocar(false);
        }}
        keyboardType="number-pad"
        inputMode="numeric"
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        maxLength={cifras}
        autoFocus
        editable={!deshabilitado}
        caretHidden
        accessibilityLabel={etiqueta}
        accessibilityHint={`${cifras} cifras`}
        aria-invalid={Boolean(error)}
        style={[StyleSheet.absoluteFill, { opacity: 0.011, color: "transparent" }]}
      />
    </View>
  );
});

/* ---------- Dibujos ---------- */

/** La cédula: retrato y líneas por el frente, líneas y código de barras por detrás. Mide 336 × 212 a escala 1. */
export function CedulaDibujada({ cara = "frente", ancho = 336, borrosa, apagada }: { cara?: "frente" | "reverso"; ancho?: number; borrosa?: boolean; apagada?: boolean }) {
  const s = ancho / 336;
  const lineas = (
    <View style={{ flex: 1, gap: 12 * s }}>
      {([90, 70, 80, 50] as const).map((w) => (
        <View key={w} style={{ width: `${w}%`, height: 9 * s, borderRadius: 5 * s, backgroundColor: color.neutro[400] }} />
      ))}
    </View>
  );
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      aria-hidden
      style={[
        esquina.tarjeta,
        {
          width: ancho,
          height: 212 * s,
          flexDirection: "row",
          alignItems: "center",
          gap: 16 * s,
          paddingHorizontal: 22 * s,
          backgroundColor: color.neutro[200],
          opacity: borrosa || apagada ? 0.75 : 1,
        },
        borrosa ? { filter: [{ blur: 3 }] } : null,
      ]}
    >
      {cara === "frente" ? (
        <View style={{ width: 84 * s, height: 106 * s, borderRadius: 10 * s, alignItems: "center", justifyContent: "center", backgroundColor: color.neutro[300] }}>
          <View style={{ transform: [{ scale: s }] }}>
            <Icono nombre="perfil" tamano={48} color={color.neutro[500]} />
          </View>
        </View>
      ) : null}
      {lineas}
      {cara === "reverso" ? (
        <View style={{ width: 92 * s, height: 92 * s, flexDirection: "row", justifyContent: "space-between" }}>
          {Array.from({ length: 16 }, (_, i) => (
            <View key={i} style={{ width: 3 * s, height: "100%", backgroundColor: color.neutro[500] }} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const CAPSULA = "M131 4 A127 127 0 0 1 258 131 V205 A127 127 0 0 1 4 205 V131 A127 127 0 0 1 131 4";
/** Largo del trazo: dos semicírculos de 127 y dos lados de 74. */
const LARGO_CAPSULA = Math.round(2 * Math.PI * 127 + 148);

const ICONO_HACIA = { izquierda: "atras", derecha: "adelante", cerca: "mas" } as const;

/** Sobre la cara: hacia dónde moverse, la cuenta 3, 2, 1 y el visto bueno de cada foto. */
function SenalSelfie({ aviso }: { aviso: AvisoVida }) {
  const icono = aviso.tono === "bien" ? "check" : aviso.hacia ? ICONO_HACIA[aviso.hacia] : null;
  const lado = aviso.cuenta || aviso.tono === "bien" || aviso.hacia === "cerca" ? "center" : aviso.hacia === "izquierda" ? "flex-start" : "flex-end";
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { justifyContent: "center", alignItems: lado, padding: 18 }]} importantForAccessibility="no-hide-descendants" aria-hidden>
      {aviso.cuenta ? (
        <Texto nivel="h1" style={{ fontSize: 132, lineHeight: 148, color: color.lienzo, textShadowColor: "rgba(0,0,0,.55)", textShadowRadius: 18 }}>
          {aviso.cuenta}
        </Texto>
      ) : icono ? (
        <View style={{ width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center", backgroundColor: color.protagonista }}>
          <Icono nombre={icono} tamano={32} color={color.sobreProtagonista} />
        </View>
      ) : null}
    </View>
  );
}

/** Óvalo de la selfie con el anillo que avanza por tramos (0 a 1). Adentro, la cámara, la foto o la silueta. */
export function OvaloSelfie({ avance, children, listo, aviso }: { avance: number; children?: ReactNode; listo?: boolean; aviso?: AvisoVida }) {
  return (
    <View style={{ width: 262, height: 336 }}>
      <View style={estilos.ovalo}>
        {listo ? <Palomita /> : <Silueta sobreOscuro />}
        {children ? <View style={StyleSheet.absoluteFill}>{children}</View> : null}
      </View>
      <Svg width={262} height={336} style={StyleSheet.absoluteFill} pointerEvents="none">
        <Path d={CAPSULA} fill="none" stroke={color.lienzo} strokeOpacity={0.24} strokeWidth={8} />
        {avance > 0 ? (
          <Path d={CAPSULA} fill="none" stroke={color.protagonista} strokeWidth={8} strokeLinecap="round" strokeDasharray={`${LARGO_CAPSULA * Math.min(1, avance)} ${LARGO_CAPSULA}`} />
        ) : null}
      </Svg>
      {aviso ? <SenalSelfie aviso={aviso} /> : null}
    </View>
  );
}

/** La silueta de «perfil» en grande. */
export function Silueta({ sobreOscuro, apagada }: { sobreOscuro?: boolean; apagada?: boolean }) {
  const tinta = sobreOscuro ? color.energia : apagada ? color.neutro[500] : color.sobreEnergia;
  return (
    <View importantForAccessibility="no-hide-descendants" aria-hidden>
      <Svg width={140} height={140} viewBox="0 0 24 24" fill="none" stroke={tinta} strokeWidth={1.1} strokeLinecap="round">
        <Circle cx={12} cy={8} r={4.2} />
        <Path d="M3.8 21.3a8.2 8.2 0 0 1 16.4 0" />
      </Svg>
    </View>
  );
}

/** La palomita grande de «Ya tenemos tu selfie»; el ícono compartido llega hasta 48. */
function Palomita() {
  return (
    <Svg width={96} height={96} viewBox="0 0 24 24" fill="none" stroke={color.protagonista} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <Path d="M4 12.8l4.8 4.7L20.2 6.4" />
    </Svg>
  );
}

/* ---------- Cámara a pantalla completa ---------- */

/** En negro, de borde a borde: la guía y lo que pasa en el centro; abajo, el obturador o un panel blanco si algo falló. */
export function PantallaCamara({
  titulo,
  onCerrar,
  derecha,
  fondo,
  guia,
  mensaje,
  detalle,
  pie,
  panel,
}: {
  titulo: string;
  onCerrar: () => void;
  derecha?: ReactNode;
  /** La vista de la cámara, detrás de todo. */
  fondo?: ReactNode;
  guia: ReactNode;
  mensaje?: string;
  detalle?: string;
  pie?: ReactNode;
  panel?: ReactNode;
}) {
  const zona = useSafeAreaInsets();
  return (
    <ProveedorTema nombre="negativo">
      <StatusBar style="light" />
      <View style={{ flex: 1, backgroundColor: negativo.fondo, backgroundImage: `linear-gradient(180deg, ${color.neutro[800]}, ${color.neutro[900]})` } as ViewStyle}>
        {fondo}
        <View style={[estilos.cabecera, { marginTop: zona.top }]}>
          <BotonIcono icono="cerrar" etiqueta="Cerrar" relleno sobreTinta onPress={onCerrar} />
          <Texto nivel="h3" centrado style={{ flex: 1 }}>
            {titulo}
          </Texto>
          <View style={{ width: 48 }}>{derecha}</View>
        </View>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: margen }}>
          {guia}
          {mensaje ? (
            <View accessibilityLiveRegion="polite" style={{ marginTop: 26, gap: 6 }}>
              <Texto nivel="h2" centrado accessibilityRole="text">
                {mensaje}
              </Texto>
              {detalle ? (
                <Texto centrado style={{ fontSize: 15, lineHeight: 21, color: color.energia }}>
                  {detalle}
                </Texto>
              ) : null}
            </View>
          ) : null}
        </View>
        {pie ? <View style={{ minHeight: 110, paddingHorizontal: margen, paddingBottom: 34 + zona.bottom, justifyContent: "center" }}>{pie}</View> : null}
        {panel ? (
          <ProveedorTema nombre="claro">
            <View style={[estilos.panel, { paddingBottom: 34 + zona.bottom }]}>{panel}</View>
          </ProveedorTema>
        ) : null}
      </View>
    </ProveedorTema>
  );
}

/** Lo que salió mal en la foto, con qué hacer y sus botones. */
export function PanelError({ titulo, texto, children }: { titulo: string; texto: string; children: ReactNode }) {
  return (
    <>
      <View style={{ flexDirection: "row", gap: espacio[3] }} accessibilityRole="alert" accessibilityLiveRegion="assertive">
        <Icono nombre="alerta" tamano={24} color={claro.alertaTexto} />
        <View style={{ flex: 1, gap: espacio[1] }}>
          <Texto nivel="h2">{titulo}</Texto>
          <Texto>{texto}</Texto>
        </View>
      </View>
      <View style={{ gap: 10, marginTop: espacio[5] }}>{children}</View>
    </>
  );
}

/** Marco de la cédula: aro blanco, o Trébol cuando se ven las cuatro esquinas. */
export function GuiaCedula({ detectada, onMedir, children }: { detectada?: boolean; /** Dónde quedó la guía en la pantalla. */ onMedir?: (r: Rectangulo) => void; children?: ReactNode }) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  return (
    <View ref={ref} onLayout={onMedir ? () => ref.current?.measureInWindow((x, y, ancho, alto) => onMedir({ x, y, ancho, alto })) : undefined} style={[esquina.tarjeta, estilos.guia, detectada ? { borderColor: color.protagonista } : null]} importantForAccessibility="no-hide-descendants">
      {children}
    </View>
  );
}

/** La foto tomada, del tamaño de la guía. */
export function FotoCedula({ uri }: { uri: string }) {
  return <Image source={{ uri }} resizeMode="cover" accessibilityLabel="Foto de tu cédula" style={[esquina.tarjeta, { width: 336, height: 212 }]} />;
}

/** En Trébol cuando ya es momento de tomar la foto. */
export function Obturador({ onPress, listo }: { onPress: () => void; listo?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Tomar foto" style={({ pressed }) => [estilos.obturador, pressed ? { opacity: 0.7 } : null]}>
      <View style={[estilos.obturadorCentro, listo ? { backgroundColor: color.protagonista } : null]} />
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  radio: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: claro.bordeCampo, backgroundColor: claro.superficieElevada },
  riel: { height: 6, borderRadius: radio.pildora, marginTop: espacio[2], backgroundColor: claro.superficieHundida, overflow: "hidden" },
  avance: { height: 6, borderRadius: radio.pildora, backgroundColor: color.protagonista },
  casilla: {
    flex: 1,
    height: 64,
    ...esquina.chica,
    borderWidth: 1,
    borderColor: claro.borde,
    backgroundColor: claro.superficieElevada,
    alignItems: "center",
    justifyContent: "center",
  },
  cabecera: { flexDirection: "row", alignItems: "center", gap: espacio[3], minHeight: 60, paddingHorizontal: margen },
  panel: {
    paddingTop: 26,
    paddingHorizontal: margen,
    borderTopLeftRadius: radio.hoja,
    borderTopRightRadius: radio.hoja,
    backgroundColor: claro.superficieElevada,
    ...sombra.tarjeta,
  },
  guia: { width: 336, height: 212, borderWidth: 3, borderColor: color.lienzo, alignItems: "center", justifyContent: "center" },
  ovalo: { position: "absolute", top: 4, left: 4, right: 4, bottom: 4, borderRadius: 127, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  obturador: { width: 76, height: 76, borderRadius: 38, borderWidth: 4, borderColor: color.lienzo, alignItems: "center", justifyContent: "center" },
  obturadorCentro: { width: 60, height: 60, borderRadius: 30, backgroundColor: color.lienzo },
});
