/**
 * Piezas locales del flujo 5 que no están en `@/locales` (ver «Componentes que quizá falten»
 * en `f5.md`): marco del asistente con «Guardar y salir» y línea de guardado, campo de
 * selección, hoja con opciones de radio, fila de desglose, chip de origen sobre tinta,
 * esqueleto de carga, aviso breve, carga de archivo, pantalla previa de permiso y fila de dato.
 */
import { router, useNavigation } from "expo-router";
import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance, type StyleProp, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { OrigenPorcentaje } from "@clover/datos-rifadores";
import { useBorrador } from "@/estado/borrador";
import { BarraPasos, Boton, BotonIcono, ChipOrigen, Hoja, Icono, Pantalla, Separador, Texto, type NombreIcono } from "@/locales";
import { claro, color, esquina, espacio, margen, medida } from "@/tema";
import type { ArchivoLocal } from "./almacen";
import type { FilaCuenta } from "./cuentas";
import { formatearTamano, horaLocal } from "./datos";

export const NOMBRES_PASO = ["Premio", "Números y precio", "Sorteo", "Evidencias", "Póliza", "Resumen"] as const;
export const RUTAS_PASO = [
  "/crear-rifa/premio",
  "/crear-rifa/numeros",
  "/crear-rifa/sorteo",
  "/crear-rifa/evidencias",
  "/crear-rifa/poliza",
  "/crear-rifa/resumen",
] as const;

// ---------------------------------------------------------------- Chip de origen

/** «Regla legal» o «Supuesto». Sobre la tarjeta negra: borde y texto blancos. */
export function ChipOrigenF5({ origen, sobreTinta }: { origen: OrigenPorcentaje; sobreTinta?: boolean }) {
  if (!sobreTinta) return <ChipOrigen origen={origen} />;
  const ley = origen === "ley";
  return (
    <View
      style={[estilos.chipTinta, ley ? { borderColor: color.papel } : { backgroundColor: color.neutro[100], borderColor: color.neutro[100] }]}
      accessibilityLabel={ley ? "Regla legal" : "Supuesto"}
    >
      <Texto nivel="pie" style={{ color: ley ? color.papel : color.neutro[800] }}>
        {ley ? "Regla legal" : "Supuesto"}
      </Texto>
    </View>
  );
}

// ---------------------------------------------------------------- Fila de desglose

export function FilaDesglose({ fila, sobreTinta, valorGrande }: { fila: FilaCuenta; sobreTinta?: boolean; valorGrande?: boolean }) {
  const tono = sobreTinta ? "sobreTinta" : "primario";
  return (
    <View style={{ gap: espacio[2] }}>
      {fila.total ? <Separador sobreTinta={sobreTinta} /> : null}
      <View style={estilos.desglose} accessible accessibilityLabel={`${fila.concepto}${fila.base ? `, ${fila.base}` : ""}: ${fila.valor}`}>
        <View style={{ flex: 1, gap: 4 }}>
          <View style={estilos.envolver}>
            <Texto nivel={fila.total ? "cuerpoFuerte" : "cuerpo"} tono={tono}>
              {fila.concepto}
            </Texto>
            {fila.origen ? <ChipOrigenF5 origen={fila.origen} sobreTinta={sobreTinta} /> : null}
          </View>
          {fila.base ? (
            <Texto nivel="pie" tono={sobreTinta ? "sobreTinta2" : "secundario"}>
              {fila.base}
            </Texto>
          ) : null}
        </View>
        <Texto nivel={valorGrande ? "h3" : fila.total ? "cuerpoFuerte" : "cuerpo"} tono={tono} mono style={{ minWidth: 112, textAlign: "right" }}>
          {fila.valor}
        </Texto>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------- Esqueleto, radio, fila de dato

export function Esqueleto({ ancho = "100%", alto = 16, style }: { ancho?: number | `${number}%`; alto?: number; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ width: ancho, height: alto, borderRadius: 4, backgroundColor: claro.linea }, style]} importantForAccessibility="no" />;
}

export function Radio({ marcado }: { marcado: boolean }) {
  return (
    <View style={[estilos.radio, marcado && { borderColor: color.tinta, borderWidth: 2 }]}>
      {marcado ? <View style={estilos.radioPunto} /> : null}
    </View>
  );
}

/** Fila de dato en vertical: etiqueta 12/17 arriba, valor abajo. */
export function FilaDato({ etiqueta, valor, mono, extra }: { etiqueta: string; valor: string; mono?: boolean; extra?: ReactNode }) {
  return (
    <View style={{ gap: 2 }} accessible accessibilityLabel={`${etiqueta}: ${valor}`}>
      <Texto nivel="pie" tono="secundario">
        {etiqueta}
      </Texto>
      <Texto mono={mono}>{valor}</Texto>
      {extra}
    </View>
  );
}

/** Ícono verificado + texto («Lista», «Coincide con tu cuenta»): el texto dice el estado. */
export function Verificado({ texto, verde = true }: { texto: string; verde?: boolean }) {
  return (
    <View style={estilos.envolver}>
      <Icono nombre="check-circulo" tamano={20} color={color.verdeTrebol} />
      <Texto nivel="pie" tono={verde ? "verde" : "primario"}>
        {texto}
      </Texto>
    </View>
  );
}

/** Enlace de texto en Verde Texto, subrayado, con área táctil de 48 px. */
export function Enlace({ texto, onPress, etiqueta }: { texto: string; onPress: () => void; etiqueta?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={etiqueta ?? texto} hitSlop={12} style={{ alignSelf: "flex-start", minHeight: 24, justifyContent: "center" }}>
      <Texto nivel="cuerpoFuerte" tono="verde" style={{ textDecorationLine: "underline" }}>
        {texto}
      </Texto>
    </Pressable>
  );
}

// ---------------------------------------------------------------- Campo de selección

export function CampoSeleccion({
  etiqueta,
  valor,
  vacio,
  detalle,
  error,
  onPress,
}: {
  etiqueta: string;
  valor: string | null;
  vacio: string;
  detalle?: string;
  error?: string | null;
  onPress: () => void;
}) {
  return (
    <View style={{ gap: espacio[2] }}>
      <Texto nivel="pie">{etiqueta}</Texto>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${etiqueta}: ${valor ?? vacio}`}
        accessibilityHint={error ?? undefined}
        style={[estilos.seleccion, error ? { borderColor: claro.error, borderWidth: 2 } : null]}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <Texto tono={valor ? "primario" : "secundario"}>{valor ?? vacio}</Texto>
          {valor && detalle ? (
            <Texto nivel="pie" tono="secundario">
              {detalle}
            </Texto>
          ) : null}
        </View>
        <Icono nombre="abajo" tamano={20} />
      </Pressable>
      {error ? <ErrorCampo texto={error} /> : null}
    </View>
  );
}

export function ErrorCampo({ texto }: { texto: string }) {
  return (
    <View style={estilos.envolver} accessibilityLiveRegion="polite" accessibilityRole="alert">
      <Icono nombre="error-circulo" tamano={16} color={claro.error} />
      <Texto nivel="pie" tono="error" style={{ flex: 1 }}>
        {texto}
      </Texto>
    </View>
  );
}

// ---------------------------------------------------------------- Hoja con opciones de radio

export interface OpcionHoja<T extends string> {
  valor: T;
  texto: string;
  detalle?: string;
  clave?: string;
}

export function HojaOpciones<T extends string>({
  visible,
  onCerrar,
  titulo,
  opciones,
  elegida,
  onElegir,
  pie,
}: {
  visible: boolean;
  onCerrar: () => void;
  titulo: string;
  opciones: readonly OpcionHoja<T>[];
  /** Clave (o valor) de la opción marcada. */
  elegida: string | null;
  onElegir: (o: OpcionHoja<T>) => void;
  pie?: ReactNode;
}) {
  return (
    <Hoja visible={visible} onCerrar={onCerrar} titulo={titulo}>
      <View accessibilityRole="radiogroup" accessibilityLabel={titulo}>
        {opciones.map((o, i) => {
          const clave = o.clave ?? o.valor;
          const marcado = clave === elegida;
          return (
            <View key={clave}>
              {i > 0 ? <Separador /> : null}
              <Pressable
                onPress={() => onElegir(o)}
                accessibilityRole="radio"
                accessibilityState={{ checked: marcado }}
                accessibilityLabel={o.detalle ? `${o.texto}, ${o.detalle}` : o.texto}
                style={[estilos.opcion, { minHeight: o.detalle ? 72 : 56 }]}
              >
                <Radio marcado={marcado} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Texto nivel={marcado ? "cuerpoFuerte" : "cuerpo"}>{o.texto}</Texto>
                  {o.detalle ? (
                    <Texto nivel="pie" tono="secundario">
                      {o.detalle}
                    </Texto>
                  ) : null}
                </View>
              </Pressable>
            </View>
          );
        })}
      </View>
      {pie}
    </Hoja>
  );
}

// ---------------------------------------------------------------- Aviso breve

/** Aviso breve (toast / snackbar) de 4 s encima de la barra inferior, anunciado al lector. */
export function useAvisoBreve(duracion = 4000) {
  const [texto, setTexto] = useState<string | null>(null);
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mostrar = useCallback(
    (nuevo: string) => {
      if (t.current) clearTimeout(t.current);
      setTexto(nuevo);
      t.current = setTimeout(() => setTexto(null), duracion);
    },
    [duracion],
  );
  useEffect(
    () => () => {
      if (t.current) clearTimeout(t.current);
    },
    [],
  );
  const nodo = texto ? (
    <View style={estilos.avisoBreve} accessibilityLiveRegion="polite" accessibilityRole="alert" pointerEvents="none">
      <Texto nivel="pie" tono="sobreTinta">
        {texto}
      </Texto>
    </View>
  ) : null;
  return { mostrar, nodo, texto };
}

// ---------------------------------------------------------------- Marco del asistente

/** Hora del último guardado del borrador («Guardado 10:42», «Guardando…»). */
function useLineaGuardado() {
  const { borrador, guardando, errorGuardado } = useBorrador();
  const [hora, setHora] = useState(() => (borrador ? horaLocal(borrador.actualizado) : horaLocal()));
  const antes = useRef(guardando);
  useEffect(() => {
    if (antes.current && !guardando) setHora(horaLocal());
    antes.current = guardando;
  }, [guardando]);
  if (guardando) return "Guardando…";
  // Si la API rechazó el último guardado, se dice (el borrador sigue en el dispositivo).
  return errorGuardado ? `Sin guardar: ${errorGuardado}` : `Guardado ${hora}`;
}

/** Cierra el asistente y vuelve a donde se entró (o a Inicio si se llegó por enlace). */
export function useSalirAsistente() {
  const navegacion = useNavigation();
  const { guardar } = useBorrador();
  return useCallback(async () => {
    await guardar();
    const padre = navegacion.getParent();
    if (padre?.canGoBack()) padre.goBack();
    else router.replace("/inicio");
  }, [guardar, navegacion]);
}

export interface PropsMarcoPaso {
  /** 1 a 6; `null` en modo corrección (sin línea de paso ni progreso). */
  paso: number | null;
  titulo?: string;
  children: ReactNode;
  /** Barra inferior. Si no se da, «Siguiente». */
  barra?: ReactNode;
  siguiente?: { texto?: string; onPress: () => void; deshabilitado?: boolean; nota?: string };
  onAtras?: () => void;
  /** Se ocultan «Guardar y salir» (modo corrección). */
  sinGuardar?: boolean;
  scrollRef?: RefObject<ScrollViewInstance | null>;
  /** Capa encima de todo (aviso breve, pantallas completas). */
  encima?: ReactNode;
}

/** Marco común de R7 a R12: barra superior, línea de paso con guardado, progreso, contenido y barra fija. */
export function MarcoPaso({ paso, titulo = "Crear rifa", children, barra, siguiente, onAtras, sinGuardar, scrollRef, encima }: PropsMarcoPaso) {
  const linea = useLineaGuardado();
  const salir = useSalirAsistente();
  const atras = onAtras ?? (() => (router.canGoBack() ? router.back() : router.replace(RUTAS_PASO[Math.max(0, (paso ?? 2) - 2)] ?? "/crear-rifa/premio")));
  const accion =
    barra ??
    (siguiente ? (
      <>
        {siguiente.nota ? (
          <Texto nivel="pie" tono="secundario" accessibilityLiveRegion="polite">
            {siguiente.nota}
          </Texto>
        ) : null}
        <Boton texto={siguiente.texto ?? "Siguiente"} onPress={siguiente.onPress} deshabilitado={siguiente.deshabilitado} bloque />
      </>
    ) : undefined);
  return (
    <Pantalla cabecera={false} fija accion={accion}>
      <View style={estilos.cabecera}>
        <View style={estilos.lado}>
          {paso === 1 ? (
            <BotonIcono icono="cerrar" etiqueta="Cerrar y guardar borrador" onPress={() => void salir()} />
          ) : (
            <BotonIcono icono="atras" etiqueta={paso === null ? "Volver a la revisión" : "Paso anterior"} onPress={atras} />
          )}
        </View>
        <Texto nivel="cuerpoFuerte" accessibilityRole="header" numberOfLines={1} style={{ flex: 1, textAlign: "center" }}>
          {titulo}
        </Texto>
        <View style={[estilos.lado, { justifyContent: "flex-end" }]}>
          {sinGuardar ? null : <Boton texto="Guardar y salir" variante="texto" onPress={() => void salir()} />}
        </View>
      </View>
      {paso !== null ? (
        <View style={estilos.pasos}>
          <BarraPasos actual={paso} total={6} nombre={NOMBRES_PASO[paso - 1] ?? ""} />
          <Texto nivel="pie" tono="secundario" style={estilos.guardado} accessibilityLiveRegion="polite">
            {linea}
          </Texto>
        </View>
      ) : null}
      <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={estilos.contenido} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
      {encima}
    </Pantalla>
  );
}

/** Título y bajada de cada paso (28/32 y 16/24 gris). */
export function Encabezado({ titulo, bajada, derecha }: { titulo: string; bajada?: string; derecha?: ReactNode }) {
  return (
    <View style={{ gap: espacio[2] }}>
      <Texto nivel="h2">{titulo}</Texto>
      {bajada || derecha ? (
        <View style={{ flexDirection: "row", gap: espacio[3], alignItems: "flex-end" }}>
          {bajada ? (
            <Texto tono="secundario" style={{ flex: 1 }}>
              {bajada}
            </Texto>
          ) : null}
          {derecha}
        </View>
      ) : null}
    </View>
  );
}

/** Línea con ícono a la izquierda en 12/17 gris (cupo, notas). */
export function LineaIcono({ icono, texto, tono = "secundario" }: { icono: NombreIcono; texto: string; tono?: "secundario" | "primario" }) {
  return (
    <View style={[estilos.envolver, { alignItems: "flex-start", flexWrap: "nowrap" }]}>
      <Icono nombre={icono} tamano={20} color={tono === "secundario" ? claro.texto2 : color.tinta} />
      <Texto nivel="pie" tono={tono} style={{ flex: 1 }}>
        {texto}
      </Texto>
    </View>
  );
}

/** Registra la posición de cada campo para subir la vista al primer error. */
export function useIrAError(scroll: RefObject<ScrollViewInstance | null>) {
  const posiciones = useRef<Record<string, number>>({});
  const registrar = (id: string) => (e: { nativeEvent: { layout: { y: number } } }) => {
    posiciones.current[id] = e.nativeEvent.layout.y;
  };
  const irA = (id: string | undefined) => {
    if (!id) return;
    const y = posiciones.current[id];
    if (y !== undefined) scroll.current?.scrollTo({ y: Math.max(0, y - 16), animated: true });
  };
  return { registrar, irA };
}

// ---------------------------------------------------------------- Carga de archivo

export interface PropsCargaArchivo {
  archivo: ArchivoLocal | undefined;
  /** «Agregar factura». */
  textoAgregar: string;
  ayuda?: string;
  icono?: NombreIcono;
  /** Nombre del documento para las etiquetas accesibles («factura»). */
  nombreAccesible: string;
  onAgregar: () => void;
  onCancelar?: () => void;
  onVer?: () => void;
  onCambiar?: () => void;
  /** «Tomar otra foto» / «Elegir otro archivo». */
  onReintentar?: () => void;
  textoReintentar?: string;
  bloqueada?: boolean;
  resaltada?: boolean;
  error?: string | null;
}

const MENSAJES_CARGA: Partial<Record<ArchivoLocal["estado"], (a: ArchivoLocal) => string>> = {
  // Los mensajes de formato y tamaño son los de `validarArchivo` del paquete (A-13), guardados en el archivo.
  "error-formato": (a) => a.mensaje ?? "Este formato no sirve. Elige otro archivo.",
  "error-tamano": (a) => a.mensaje ?? `El archivo pesa ${formatearTamano(a.bytes)}. Sube uno más liviano.`,
  ilegible: (a) =>
    /\.pdf$/i.test(a.nombre)
      ? "No pudimos leer este archivo. Sube el PDF original, completo y legible."
      : "No pudimos leer este archivo. Sube una foto nítida, sin reflejos y con las cuatro esquinas a la vista.",
};

/** Nombre largo cortado en el medio, sin perder la extensión: «certificado-inv….pdf». */
export function nombreCorto(nombre: string, max = 22): string {
  if (nombre.length <= max) return nombre;
  const punto = nombre.lastIndexOf(".");
  const ext = punto > 0 ? nombre.slice(punto) : "";
  return `${nombre.slice(0, Math.max(4, max - ext.length - 1))}…${ext}`;
}

/** Carga de archivo con estados vacía, subiendo, lista, error y bloqueada («Sin cambios»). */
export function CargaArchivo({
  archivo,
  textoAgregar,
  ayuda,
  icono = "documento",
  nombreAccesible,
  onAgregar,
  onCancelar,
  onVer,
  onCambiar,
  onReintentar,
  textoReintentar = "Elegir otro archivo",
  bloqueada,
  resaltada,
  error,
}: PropsCargaArchivo) {
  if (!archivo || archivo.estado === "vacia") {
    return (
      <View style={{ gap: espacio[2] }}>
        <Pressable
          onPress={onAgregar}
          accessibilityRole="button"
          accessibilityLabel={textoAgregar}
          style={[estilos.cargaVacia, error ? { borderColor: claro.error, borderWidth: 2, borderStyle: "solid" } : null]}
        >
          <Icono nombre="mas" tamano={24} />
          <Texto nivel="cuerpoFuerte">{textoAgregar}</Texto>
        </Pressable>
        {error ? <ErrorCampo texto={error} /> : ayuda ? <Texto nivel="pie" tono="secundario">{ayuda}</Texto> : null}
      </View>
    );
  }
  const mensaje = MENSAJES_CARGA[archivo.estado]?.(archivo) ?? null;
  const conError = Boolean(mensaje);
  const subiendo = archivo.estado === "subiendo";
  return (
    <View style={{ gap: espacio[2] }}>
      <View
        style={[
          estilos.carga,
          conError && { borderColor: claro.error, borderWidth: 2 },
          resaltada && !conError && { borderColor: color.tinta, borderWidth: 2 },
        ]}
        accessible={subiendo}
        accessibilityLabel={subiendo ? `Subiendo ${nombreAccesible}, ${archivo.progreso} %` : undefined}
        accessibilityLiveRegion={subiendo ? "polite" : undefined}
      >
        <View style={estilos.cargaFila}>
          <Icono nombre={conError ? "alerta" : icono} tamano={24} color={conError ? claro.error : color.tinta} />
          <View style={{ flex: 1, gap: 2 }}>
            <Texto numberOfLines={1}>{nombreCorto(archivo.nombre)}</Texto>
            {subiendo ? (
              <Texto nivel="pie" tono="secundario">
                Subiendo… <Texto nivel="pie" mono tono="secundario">{archivo.progreso} %</Texto>
              </Texto>
            ) : (
              <Texto nivel="pie" mono tono="secundario">
                {formatearTamano(archivo.bytes)}
              </Texto>
            )}
          </View>
          {archivo.estado === "lista" ? bloqueada ? <Texto nivel="pie" tono="secundario">Sin cambios</Texto> : <Verificado texto="Lista" /> : null}
        </View>
        {subiendo ? (
          <>
            <View style={estilos.barraCarga} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: archivo.progreso }}>
              <View style={{ width: `${archivo.progreso}%`, height: "100%", backgroundColor: color.tinta }} />
            </View>
            {onCancelar ? <Boton texto="Cancelar" variante="texto" onPress={onCancelar} style={{ alignSelf: "flex-start" }} /> : null}
          </>
        ) : archivo.estado === "lista" && !bloqueada ? (
          <View style={{ flexDirection: "row", gap: espacio[2] }}>
            {onVer ? <Boton texto="Ver" variante="texto" onPress={onVer} etiqueta={`Ver ${nombreAccesible}`} /> : null}
            {onCambiar ? <Boton texto="Cambiar" variante="texto" onPress={onCambiar} etiqueta={`Cambiar ${nombreAccesible}`} /> : null}
          </View>
        ) : null}
      </View>
      {mensaje ? <ErrorCampo texto={mensaje} /> : error ? <ErrorCampo texto={error} /> : null}
      {conError && onReintentar ? <Boton texto={textoReintentar} variante="texto" onPress={onReintentar} style={{ alignSelf: "flex-start" }} /> : null}
    </View>
  );
}

// ---------------------------------------------------------------- Pantalla previa de permiso

/** Pantalla previa de permiso a pantalla completa sobre el asistente (R7 galería, R10 cámara). */
export function PantallaPermiso({
  visible,
  icono,
  titulo,
  texto,
  onContinuar,
  onAhoraNo,
  children,
}: {
  visible: boolean;
  icono: NombreIcono;
  titulo: string;
  texto: string;
  onContinuar: () => void;
  onAhoraNo: () => void;
  children?: ReactNode;
}) {
  const zona = useSafeAreaInsets();
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onAhoraNo}>
      <View style={{ flex: 1, backgroundColor: color.papel, paddingTop: zona.top + espacio[7], paddingBottom: zona.bottom + espacio[3] }}>
        <View style={{ flex: 1, paddingHorizontal: margen, gap: espacio[4] }}>
          <View style={estilos.cajaIcono}>
            <Icono nombre={icono} tamano={32} />
          </View>
          <Texto nivel="h2">{titulo}</Texto>
          <Texto tono="secundario">{texto}</Texto>
        </View>
        <View style={{ paddingHorizontal: margen, gap: espacio[2] }}>
          <Boton texto="Continuar" onPress={onContinuar} bloque />
          <Boton texto="Ahora no" variante="texto" onPress={onAhoraNo} bloque />
        </View>
        {children}
      </View>
    </Modal>
  );
}

const estilos = StyleSheet.create({
  cabecera: { height: medida.cabeceraAlto, flexDirection: "row", alignItems: "center", paddingHorizontal: 4, backgroundColor: color.papel },
  lado: { minWidth: 120, flexDirection: "row", alignItems: "center" },
  pasos: { paddingHorizontal: margen, paddingBottom: espacio[2] },
  guardado: { position: "absolute", right: margen, bottom: espacio[2] },
  contenido: { paddingHorizontal: margen, paddingTop: espacio[4], paddingBottom: espacio[6], gap: espacio[5] },
  chipTinta: { ...esquina.s, borderWidth: 1, paddingHorizontal: espacio[2], paddingVertical: 2, alignSelf: "flex-start" },
  desglose: { flexDirection: "row", alignItems: "flex-start", gap: espacio[3] },
  envolver: { flexDirection: "row", alignItems: "center", gap: espacio[2], flexWrap: "wrap" },
  radio: { width: 24, height: 24, borderRadius: 12, borderWidth: 1, borderColor: claro.lineaControl, alignItems: "center", justifyContent: "center" },
  radioPunto: { width: 12, height: 12, borderRadius: 6, backgroundColor: color.tinta },
  seleccion: {
    minHeight: medida.controlAlto,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: claro.lineaControl,
    paddingHorizontal: espacio[4],
    paddingVertical: espacio[2],
    flexDirection: "row",
    alignItems: "center",
    gap: espacio[2],
  },
  opcion: { flexDirection: "row", alignItems: "center", gap: espacio[3], paddingVertical: espacio[2] },
  avisoBreve: {
    position: "absolute",
    left: margen,
    right: margen,
    bottom: espacio[3],
    backgroundColor: color.tinta,
    borderRadius: 8,
    paddingHorizontal: espacio[4],
    paddingVertical: espacio[3],
  },
  cargaVacia: {
    ...esquina.m,
    minHeight: 72,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: color.neutro[400],
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: espacio[2],
  },
  carga: { ...esquina.m, borderWidth: 1, borderColor: claro.linea, padding: espacio[3], gap: espacio[2] },
  cargaFila: { flexDirection: "row", alignItems: "center", gap: espacio[3] },
  barraCarga: { height: 4, borderRadius: 2, backgroundColor: claro.linea, overflow: "hidden" },
  cajaIcono: { ...esquina.m, width: 64, height: 64, backgroundColor: claro.superficie, alignItems: "center", justifyContent: "center" },
});
