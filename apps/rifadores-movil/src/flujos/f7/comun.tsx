/**
 * Piezas comunes del Flujo 7, armadas con las compartidas: aviso breve con «Deshacer», diálogo con los botones en
 * el orden que pida la pantalla, campo con contador, filas que se marcan, hoja con antes y después, y la marca del asistente.
 */
import { AreaTexto, Campo, Dialogo as DialogoBase, Entrada, Notificacion } from "@clover/ui-movil";
import { formatearCantidad } from "@clover/datos-rifadores";
import { useEffect, useState, type ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Pressable, VistaConEtiqueta } from "@clover/ui-movil";
import {
  Aviso,
  Boton,
  Enlace as EnlaceBase,
  Esqueleto as EsqueletoBase,
  Fila,
  Hoja,
  Icono,
  Logo,
  ProveedorTema,
  Texto,
  useHuecoInferior,
  useTema,
  type NombreIcono,
} from "@/locales";
import { color, espacio, margen, medida } from "@/tema";

// ---------------------------------------------------------------- Marca del asistente


/** El trébol sobre un círculo negro: así se ve siempre el asistente. */
export function LogoAsistente({ tamano = 32 }: { tamano?: number }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: tamano, height: tamano, borderRadius: tamano / 2, backgroundColor: color.estructura, alignItems: "center", justifyContent: "center" }}
    >
      <Logo variante="simbolo" negativo ancho={Math.round(tamano * 0.72)} />
    </View>
  );
}

/** Píldora «Ayuda» de la cabecera: abre el asistente. */
export function BotonAyuda({ onPress, etiqueta = "Pedir ayuda al asistente" }: { onPress: () => void; etiqueta?: string }) {
  const tema = useTema();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      hitSlop={4}
      style={({ pressed }) => [estilos.ayuda, { borderColor: tema.borde, backgroundColor: pressed ? tema.superficieHundida : tema.superficieElevada }]}
    >
      <LogoAsistente tamano={30} />
      <Texto nivel="pieFuerte">Ayuda</Texto>
    </Pressable>
  );
}

// ---------------------------------------------------------------- Aviso breve

/** Aviso negro sobre el dock, cinco segundos, con «Deshacer» si se pide. Va en `encima` de `Pantalla`. */
export function AvisoBreve({
  texto,
  visible,
  onCerrar,
  accion,
  onAccion,
  abajo,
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
  const hueco = useHuecoInferior();
  useEffect(() => {
    if (!visible) return;
    const t = setTimeout(onCerrar, 5000);
    return () => clearTimeout(t);
    // `texto`: un aviso nuevo vuelve a contar los cinco segundos.
  }, [visible, texto, onCerrar]);
  if (!visible) return null;
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: margen, right: margen, bottom: abajo ?? hueco + espacio[3] }}>
      <Notificacion icono={icono} accion={accion && onAccion ? <EnlaceBase enFila onPress={onAccion}>{accion}</EnlaceBase> : undefined}>
        {texto}
      </Notificacion>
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
  return <EsqueletoBase alto={alto} ancho={ancho} style={[redondo ? { borderRadius: alto / 2, borderTopRightRadius: alto / 2 } : null, style]} />;
}

/** Pantalla cargando: un bloque opcional y filas con su miniatura. */
export function FilasEsqueleto({ filas = 4, bloque, etiqueta = "Cargando" }: { filas?: number; bloque?: number; etiqueta?: string }) {
  return (
    <VistaConEtiqueta style={{ gap: 18 }} accessibilityLabel={etiqueta} accessibilityRole="progressbar">
      {bloque ? <Esqueleto alto={bloque} /> : null}
      {Array.from({ length: filas }, (_, i) => (
        <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <Esqueleto ancho={52} alto={52} />
          <View style={{ flex: 1, gap: 10 }}>
            <Esqueleto ancho="80%" alto={16} />
            <Esqueleto ancho="50%" alto={12} />
          </View>
        </View>
      ))}
    </VistaConEtiqueta>
  );
}

// ---------------------------------------------------------------- Diálogo

export interface BotonDialogo {
  texto: string;
  onPress: () => void;
  /** Negro y de primero: lo que conviene. */
  principal?: boolean;
  /** Rojo suave: borra o cierra algo que no vuelve. */
  peligro?: boolean;
}

/** Pregunta con dos o más salidas. El botón principal va de primero; los demás, en el orden en que llegan. */
export function Dialogo({ visible, titulo, texto, botones, onCerrar }: { visible: boolean; titulo: string; texto: string; botones: BotonDialogo[]; onCerrar: () => void }) {
  const orden = [...botones.filter((b) => b.principal), ...botones.filter((b) => !b.principal)];
  return (
    <ProveedorTema nombre="claro">
      <DialogoBase
        abierto={visible}
        alCerrar={onCerrar}
        titulo={titulo}
        descripcion={texto}
        conCerrar={false}
        acciones={
          <>
            {orden.map((b) => (
              <Boton key={b.texto} bloque texto={b.texto} variante={b.peligro ? "destructivo" : b.principal ? "primario" : "secundario"} onPress={b.onPress} />
            ))}
          </>
        }
      />
    </ProveedorTema>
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

/** Campo con el contador debajo («22 de 40»). Si hay error, el error ocupa ese lugar. */
export function CampoTexto({ etiqueta, valor, onCambiar, max, ayuda, error, placeholder, lineas = 1, deshabilitado, autoFocus }: PropsCampoTexto) {
  const cuenta = max !== undefined ? `${formatearCantidad(valor.length)} de ${formatearCantidad(max)}` : undefined;
  return (
    <Campo etiqueta={etiqueta} error={error ?? undefined} ayuda={ayuda} deshabilitado={deshabilitado}>
      {lineas > 1 ? (
        <AreaTexto valor={valor} onChangeText={onCambiar} filas={lineas} marcador={placeholder} autoFocus={autoFocus} />
      ) : (
        <Entrada valor={valor} onChangeText={onCambiar} marcador={placeholder} autoFocus={autoFocus} />
      )}
      {cuenta && !error ? (
        <Texto nivel="datoPie" tono="secundario" accessibilityLabel={`${cuenta} letras`}>
          {cuenta}
        </Texto>
      ) : null}
    </Campo>
  );
}

// ---------------------------------------------------------------- Filas de hoja y filas que se marcan

export function FilaAccion({ icono, texto, detalle, onPress }: { icono?: NombreIcono; texto: string; detalle?: string; onPress: () => void }) {
  return <Fila icono={icono} titulo={texto} detalle={detalle} onPress={onPress} />;
}

/**
 * Fila de un `Grupo` o una `Lista` que se marca con lo que va a su derecha: `radio` (una sola), `casilla` (varias)
 * o `check` (la elegida lleva un chulo).
 */
export function FilaMarca({
  tipo,
  marcada,
  titulo,
  detalle,
  marca,
  izquierda,
  deshabilitada,
  onPress,
}: {
  tipo: "radio" | "casilla" | "check";
  marcada: boolean;
  titulo: string;
  detalle?: ReactNode;
  marca?: boolean;
  izquierda?: ReactNode;
  deshabilitada?: boolean;
  onPress: () => void;
}) {
  const tema = useTema();
  const casilla = tipo === "casilla";
  return (
    <Pressable
      onPress={onPress}
      disabled={deshabilitada}
      role={casilla ? "checkbox" : "radio"}
      aria-checked={marcada}
      accessibilityState={{ checked: marcada, disabled: Boolean(deshabilitada) }}
      accessibilityLabel={typeof detalle === "string" ? `${titulo}, ${detalle}` : titulo}
      style={({ pressed }) => (pressed ? { opacity: 0.7 } : null)}
    >
      <Fila
        titulo={titulo}
        detalle={detalle}
        marca={marca}
        izquierda={izquierda}
        derecha={
          tipo === "check" ? (
            marcada ? <Icono nombre="check" tamano={24} color={tema.textoSecundario} /> : <View style={{ width: 24 }} />
          ) : deshabilitada ? null : casilla ? (
            <View style={[estilos.casilla, marcada ? { backgroundColor: tema.accion, borderColor: tema.accion } : { borderColor: tema.bordeCampo }]}>
              {marcada ? <Icono nombre="check" tamano={16} color={color.protagonista} /> : null}
            </View>
          ) : (
            <View style={[estilos.radio, marcada ? { borderWidth: 7, borderColor: tema.accion } : { borderWidth: 2, borderColor: tema.bordeCampo }]} />
          )
        }
      />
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
  confirmar = "Usar este texto",
  cancelar = "Dejarlo como está",
  rotuloDespues = "Así queda",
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
  cancelar?: string;
  rotuloDespues?: string;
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
          <Boton texto={cancelar} variante="secundario" onPress={onCancelar} bloque />
        </>
      }
    >
      {donde ? (
        <Texto nivel="pie" tono="secundario">
          {donde}
        </Texto>
      ) : null}
      <View style={{ gap: espacio[1] }}>
        <Texto nivel="rotulo" tono="secundario">
          Ahora
        </Texto>
        <Texto tono="secundario">{antes || "Sin texto"}</Texto>
      </View>
      <View style={{ gap: espacio[1] }}>
        <Texto nivel="rotulo" tono="secundario">
          {rotuloDespues}
        </Texto>
        <Texto nivel="cuerpoFuerte">
          {igual}
          <Texto nivel="cuerpoFuerte" tono="verde">
            {nuevo}
          </Texto>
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

// ---------------------------------------------------------------- Aviso con ícono

export function BloqueGris({ icono = "info", texto, children, centrado }: { icono?: NombreIcono; texto?: string; children?: ReactNode; centrado?: boolean }) {
  return (
    <Aviso icono={icono} texto={texto} style={centrado ? { alignSelf: "center" } : undefined}>
      {children}
    </Aviso>
  );
}

/** Nota de alerta en una línea: arriba del botón del dock o debajo de un título. */
export function NotaError({ children }: { children: string }) {
  const tema = useTema();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }} accessibilityLiveRegion="polite">
      <Icono nombre="alerta" tamano={16} color={tema.alertaTexto} />
      <Texto nivel="rotulo" tono="error" style={{ flexShrink: 1 }}>
        {children}
      </Texto>
    </View>
  );
}

/** Nota centrada arriba del botón del dock. */
export function NotaDock({ children }: { children: string }) {
  return (
    <Texto nivel="rotulo" tono="verde" centrado accessibilityLiveRegion="polite">
      {children}
    </Texto>
  );
}

/** Enlace subrayado del flujo; con `icono`, el ícono va antes. */
export function Enlace({ texto, onPress, icono }: { texto: string; onPress: () => void; verde?: boolean; pequeno?: boolean; icono?: NombreIcono }) {
  const tema = useTema();
  if (!icono) return <EnlaceBase onPress={onPress}>{texto}</EnlaceBase>;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Icono nombre={icono} tamano={16} color={tema.textoSecundario} />
      <EnlaceBase enFila onPress={onPress}>
        {texto}
      </EnlaceBase>
    </View>
  );
}

const estilos = StyleSheet.create({
  etiquetaIA: { flexDirection: "row", alignItems: "center", gap: 6 },
  ayuda: { flexDirection: "row", alignItems: "center", gap: espacio[2], height: medida.areaTactil, paddingLeft: 9, paddingRight: espacio[4], borderRadius: 24, borderWidth: 1 },
  casilla: { width: 26, height: 26, borderWidth: 2, borderTopLeftRadius: 9, borderBottomLeftRadius: 9, borderBottomRightRadius: 9, alignItems: "center", justifyContent: "center" },
  radio: { width: 24, height: 24, borderRadius: 12, backgroundColor: color.lienzo },
});
