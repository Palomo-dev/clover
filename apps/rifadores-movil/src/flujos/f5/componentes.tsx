/**
 * Piezas del flujo 5 que no son de `@/locales`: el marco del asistente (pasos, guardado, salir), el campo
 * de selección, la hoja con opciones de radio, la tarjeta de cada documento y las pantallas de permiso.
 */
import { Dialogo, ModalCapa } from "@clover/ui-movil";
import { router, useIsFocused, useNavigation } from "expo-router";
import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Linking, ScrollView, StyleSheet, View, type ScrollViewInstance } from "react-native";
import { Pressable, VistaConEtiqueta } from "@clover/ui-movil";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBorrador } from "@/estado/borrador";
import {
  AvisoEmergente,
  AvisoSinRed,
  BarraPasos,
  Boton,
  BotonIcono,
  Cabecera,
  CajaIcono,
  ChipOrigen,
  Enlace,
  ErrorCarga,
  Hoja,
  Icono,
  Pantalla,
  Progreso,
  Separador,
  Tarjeta,
  Texto,
  TituloGrande,
  type NombreIcono,
} from "@/locales";
import { claro, color, esquina, espacio, margen, medida, radio, sombra } from "@/tema";
import type { ArchivoLocal } from "./almacen";
import type { FilaCuenta } from "./cuentas";
import { detalleArchivo, formatearTamano, horaLocal } from "./datos";
import { pasosDe, recordarPaso, type ClavePaso } from "./pasos";

/** El signo y la cifra no se separan al cortar el renglón. */
export const sinCortar = (t: string) => t.replace(/\$ (?=\d)/g, "$\u00A0");

// ---------------------------------------------------------------- Filas

/** Concepto con su base debajo y la cifra a la derecha. `conOrigen`: dice si el porcentaje es de ley o un supuesto. */
export function FilaDesglose({ fila, conOrigen }: { fila: FilaCuenta; conOrigen?: boolean }) {
  return (
    <View style={{ gap: espacio[3] }}>
      {fila.total ? <Separador /> : null}
      <VistaConEtiqueta style={estilos.desglose} accessible accessibilityLabel={`${fila.concepto}${fila.base ? `, ${fila.base}` : ""}: ${fila.valor}`}>
        <View style={{ flex: 1, gap: 4 }}>
          <Texto nivel={fila.total ? "cuerpoFuerte" : "cuerpo"}>{fila.concepto}</Texto>
          {fila.base ? (
            <Texto nivel="pie" tono="secundario">
              {sinCortar(fila.base)}
            </Texto>
          ) : null}
          {conOrigen && fila.origen ? <ChipOrigen origen={fila.origen} /> : null}
        </View>
        <Texto nivel={fila.total ? "h3" : "dato"} accessibilityRole="text">
          {fila.valor}
        </Texto>
      </VistaConEtiqueta>
    </View>
  );
}

/** Etiqueta gris a la izquierda y su valor a la derecha (comprobantes y resúmenes). */
export function FilaDato({ etiqueta, valor, linea = true }: { etiqueta: string; valor: string; linea?: boolean }) {
  return (
    <VistaConEtiqueta style={[estilos.dato, linea ? { borderBottomWidth: 1, borderBottomColor: claro.borde } : null]} accessible accessibilityLabel={`${etiqueta}: ${valor}`}>
      <Texto nivel="pie" tono="secundario">
        {etiqueta}
      </Texto>
      <Texto nivel="pieFuerte" style={{ flex: 1, textAlign: "right" }}>
        {valor}
      </Texto>
    </VistaConEtiqueta>
  );
}

/** Fila de un pago: nombre a la izquierda y cifra en Jakarta a la derecha. `grande`: la primera, con el total. */
export function FilaPago({ etiqueta, valor, grande, linea = true }: { etiqueta: string; valor: string; grande?: boolean; linea?: boolean }) {
  return (
    <VistaConEtiqueta
      style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: espacio[3], paddingVertical: grande ? 14 : 12, borderBottomWidth: linea ? 1 : 0, borderBottomColor: claro.borde }}
      accessible
      accessibilityLabel={`${etiqueta}: ${valor}`}
    >
      <Texto nivel={grande ? "cuerpoFuerte" : "cuerpo"} style={grande ? null : { fontSize: 15 }}>
        {etiqueta}
      </Texto>
      <Texto nivel="h3" accessibilityRole="text" style={[{ flexShrink: 1, textAlign: "right" }, grande ? { fontSize: 20, lineHeight: 26 } : { fontSize: 16, lineHeight: 24 }]}>
        {sinCortar(valor)}
      </Texto>
    </VistaConEtiqueta>
  );
}

export function Radio({ marcado }: { marcado: boolean }) {
  return <View style={[estilos.radio, marcado ? { borderWidth: 7, borderColor: claro.accion } : null]} />;
}

/** Línea con ícono y frase: el cupo, las notas. */
export function Nota({ icono = "info", texto, tono = "primario" }: { icono?: NombreIcono; texto: string; tono?: "primario" | "secundario" }) {
  return (
    <View style={{ flexDirection: "row", gap: espacio[3], alignItems: "flex-start" }}>
      <Icono nombre={icono} tamano={20} color={tono === "primario" ? claro.textoSecundario : claro.textoTerciario} />
      <Texto nivel="pie" tono={tono} style={{ flex: 1, fontSize: tono === "primario" ? 15 : 14, lineHeight: tono === "primario" ? 22 : 20 }}>
        {sinCortar(texto)}
      </Texto>
    </View>
  );
}

/** Frase con chulo en Pino. */
export function Punto({ texto, icono = "check" }: { texto: string; icono?: NombreIcono }) {
  return (
    <View style={{ flexDirection: "row", gap: espacio[3], alignItems: "flex-start" }}>
      <Icono nombre={icono} tamano={20} color={claro.textoSecundario} />
      <Texto nivel="pie" style={{ flex: 1 }}>
        {texto}
      </Texto>
    </View>
  );
}

// ---------------------------------------------------------------- Campo de selección

export function CampoSeleccion({ etiqueta, valor, vacio, detalle, error, onPress }: { etiqueta: string; valor: string | null; vacio: string; detalle?: string; error?: string | null; onPress: () => void }) {
  return (
    <View style={{ gap: espacio[2] }}>
      <Texto nivel="pieFuerte">{etiqueta}</Texto>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${etiqueta}: ${valor ?? vacio}`}
        accessibilityHint={error ?? undefined}
        style={[estilos.seleccion, error ? { borderColor: color.alerta, borderWidth: 2 } : null]}
      >
        <View style={{ flex: 1 }}>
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
    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 6 }} accessibilityLiveRegion="polite" accessibilityRole="alert">
      <Icono nombre="alerta" tamano={16} color={claro.alertaTexto} />
      <Texto nivel="rotulo" tono="error" style={{ flex: 1 }}>
        {sinCortar(texto)}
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
  /** El dibujo de la categoría o la caja con el ícono. */
  izquierda?: ReactNode;
}

export function HojaOpciones<T extends string>({
  visible,
  onCerrar,
  titulo,
  opciones,
  elegida,
  onElegir,
  pie,
  accion,
}: {
  visible: boolean;
  onCerrar: () => void;
  titulo: string;
  opciones: readonly OpcionHoja<T>[];
  /** Clave (o valor) de la opción marcada. */
  elegida: string | null;
  onElegir: (o: OpcionHoja<T>) => void;
  pie?: ReactNode;
  accion?: ReactNode;
}) {
  return (
    <Hoja visible={visible} onCerrar={onCerrar} titulo={titulo} accion={accion}>
      <VistaConEtiqueta accessibilityRole="radiogroup" accessibilityLabel={titulo}>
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
                style={[estilos.opcion, { minHeight: o.detalle ? 68 : 57 }]}
              >
                {o.izquierda}
                <View style={{ flex: 1 }}>
                  <Texto nivel="cuerpoFuerte">{o.texto}</Texto>
                  {o.detalle ? (
                    <Texto nivel="pie" tono="secundario">
                      {o.detalle}
                    </Texto>
                  ) : null}
                </View>
                <Radio marcado={marcado} />
              </Pressable>
            </View>
          );
        })}
      </VistaConEtiqueta>
      {pie}
    </Hoja>
  );
}

// ---------------------------------------------------------------- Aviso breve

/** Aviso de 4 s que flota encima del dock y se anuncia al lector. `nodo` va en `encima` de la pantalla. */
export function useAvisoBreve(duracion = 4000) {
  const [aviso, setAviso] = useState<{ texto: string; icono?: NombreIcono } | null>(null);
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mostrar = useCallback(
    (texto: string, icono?: NombreIcono) => {
      if (t.current) clearTimeout(t.current);
      setAviso({ texto, icono });
      t.current = setTimeout(() => setAviso(null), duracion);
    },
    [duracion],
  );
  useEffect(
    () => () => {
      if (t.current) clearTimeout(t.current);
    },
    [],
  );
  const nodo = aviso ? <AvisoEmergente visible texto={aviso.texto} icono={aviso.icono} /> : null;
  return { mostrar, nodo, texto: aviso?.texto ?? null };
}

// ---------------------------------------------------------------- Marco del asistente

/** «Guardado 09:41», «Guardando…», «Sin guardar» o «Borrador nuevo», a la derecha de los pasos. */
function useLineaGuardado() {
  const { borrador, guardando, errorGuardado } = useBorrador();
  const [hora, setHora] = useState(() => (borrador ? horaLocal(borrador.actualizado) : null));
  const antes = useRef(guardando);
  useEffect(() => {
    if (antes.current && !guardando) setHora(horaLocal());
    antes.current = guardando;
  }, [guardando]);
  if (guardando) return "Guardando…";
  if (errorGuardado) return "Sin guardar";
  const p = borrador?.premio;
  if (borrador && !p?.nombre && !p?.valor && !p?.categoria && !p?.descripcion && !p?.fotos) return "Borrador nuevo";
  return hora ? `Guardado ${hora}` : "";
}

/**
 * Cierra el asistente y vuelve a donde se entró (o a Inicio si se llegó por enlace). Si el último cambio
 * no se pudo guardar, pregunta antes: `dialogo` va montado en la pantalla.
 */
export function useSalirAsistente() {
  const navegacion = useNavigation();
  const { guardar, errorGuardado } = useBorrador();
  /** Cada intento de salir; el diálogo sale mientras el último no se haya descartado y el guardado siga fallando. */
  const [intento, setIntento] = useState(0);
  const [descartado, setDescartado] = useState(0);
  const irse = useCallback(() => {
    const padre = navegacion.getParent();
    if (padre?.canGoBack()) padre.goBack();
    else router.replace("/inicio");
  }, [navegacion]);
  const salir = useCallback(async () => {
    await guardar();
    // El resultado del guardado llega con el siguiente render: el efecto decide con él.
    setIntento((n) => n + 1);
  }, [guardar]);
  const atendido = useRef(0);
  useEffect(() => {
    if (intento === atendido.current) return;
    atendido.current = intento;
    if (!errorGuardado) irse();
  }, [intento, errorGuardado, irse]);
  const cerrar = () => setDescartado(intento);
  const dialogo = (
    <Dialogo
      abierto={intento > descartado && Boolean(errorGuardado)}
      alCerrar={cerrar}
      cerrarConVelo
      conCerrar={false}
      titulo="¿Salir sin guardar?"
      descripcion="El último cambio no se guardó. Lo demás sí está guardado."
      acciones={
        <>
          <Boton bloque texto="Reintentar y salir" onPress={() => void salir()} />
          <Boton
            bloque
            variante="destructivo"
            texto="Salir sin guardar"
            onPress={() => {
              cerrar();
              irse();
            }}
          />
        </>
      }
    />
  );
  return { salir, dialogo };
}

export interface PropsMarcoPaso {
  /** `null` en modo corrección (sin barra de pasos). */
  paso: ClavePaso | null;
  /** Nombre del paso en la barra, si no es el suyo («Combo»). */
  nombrePaso?: string;
  /** Cuenta los pasos como si fuera un combo (o no), antes de guardarlo. */
  combo?: boolean;
  titulo?: string;
  children: ReactNode;
  /** Contenido del dock. Si no se da, «Siguiente». */
  barra?: ReactNode;
  siguiente?: { texto?: string; onPress: () => void; deshabilitado?: boolean; nota?: string };
  onAtras?: () => void;
  /** Sin «Guardar y salir» (modo corrección). */
  sinGuardar?: boolean;
  scrollRef?: RefObject<ScrollViewInstance | null>;
  /** Capa encima de todo (aviso breve, pantallas completas). */
  encima?: ReactNode;
}

/** Marco común de los pasos: cabecera, barra de pasos con el guardado, contenido y dock. */
export function MarcoPaso({ paso, nombrePaso, combo, titulo = "Crear rifa", children, barra, siguiente, onAtras, sinGuardar, scrollRef, encima }: PropsMarcoPaso) {
  const linea = useLineaGuardado();
  const { salir, dialogo } = useSalirAsistente();
  const { borrador, reglas, errorCarga, recargar } = useBorrador();
  const pasos = pasosDe({ combo: combo ?? Boolean(borrador?.combo), sinPago: reglas?.porcentajes.sinPagoPrevio === true });
  const lugar = pasos.findIndex((p) => p.clave === paso);
  const navegacion = useNavigation() as unknown as { getState?: () => { index: number } | undefined };
  const atras =
    onAtras ??
    (() => {
      // Al abrir un borrador en un paso del medio no hay otro paso debajo, sino la pantalla de donde se entró (Mis rifas).
      const enPila = navegacion.getState?.()?.index;
      if (enPila === undefined ? router.canGoBack() : enPila > 0) router.back();
      else router.replace(pasos[Math.max(0, lugar - 1)]?.ruta ?? "/crear-rifa/premio");
    });
  const enFoco = useIsFocused();
  const idBorrador = borrador?.id;
  useEffect(() => {
    if (enFoco && paso && idBorrador) recordarPaso(idBorrador, paso);
  }, [enFoco, paso, idBorrador]);
  const primero = paso === "premio" && !onAtras;
  const accion =
    barra ??
    (siguiente ? (
      <>
        {siguiente.nota ? (
          <Texto nivel="pie" tono="secundario" accessibilityLiveRegion="polite">
            {siguiente.nota}
          </Texto>
        ) : null}
        <Boton variante="compra" texto={siguiente.texto ?? "Siguiente"} onPress={siguiente.onPress} deshabilitado={siguiente.deshabilitado} bloque />
      </>
    ) : undefined);
  return (
    <Pantalla
      cabecera={{
        titulo,
        atras: false,
        inicio: (
          <BotonIcono
            relleno
            icono={primero ? "cerrar" : "atras"}
            etiqueta={primero ? "Cerrar y guardar borrador" : paso === null ? "Volver a la revisión" : "Paso anterior"}
            onPress={primero ? () => void salir() : atras}
          />
        ),
        acciones: sinGuardar || primero ? undefined : <Enlace onPress={() => void salir()}>Guardar y salir</Enlace>,
      }}
      bajoCabecera={paso !== null && !errorCarga ? <BarraPasos actual={lugar + 1} total={pasos.length} nombre={nombrePaso ?? pasos[lugar]?.nombre ?? ""} derecha={linea} /> : undefined}
      accion={errorCarga ? undefined : accion}
      encima={
        <>
          {encima}
          {dialogo}
        </>
      }
      scrollProps={scrollRef ? { ref: scrollRef } : undefined}
    >
      {errorCarga ? <ErrorCarga titulo="No pudimos abrir tu rifa" onReintentar={recargar} /> : children}
    </Pantalla>
  );
}

/** Título grande del paso con su frase. Si el último guardado falló, lo dice debajo con «Reintentar». */
export function Encabezado({ titulo, bajada, derecha }: { titulo: string; bajada?: string; derecha?: ReactNode }) {
  const { errorGuardado, guardar } = useBorrador();
  return (
    <View style={{ gap: espacio[4] }}>
      <TituloGrande detalle={bajada} derecha={derecha}>
        {titulo}
      </TituloGrande>
      {errorGuardado ? <AvisoSinRed texto={errorGuardado} onReintentar={() => void guardar()} /> : null}
    </View>
  );
}

/**
 * Registra la posición de cada campo para llevar la vista al primer error. `dentroDe` es el grupo registrado que lo
 * contiene (una tarjeta), porque la posición que llega es la del campo dentro de su grupo. La pantalla pasa el
 * `scrollRef` también mientras carga: en la web la referencia solo se conecta al montar.
 */
export function useIrAError(scroll: RefObject<ScrollViewInstance | null>) {
  const posiciones = useRef<Record<string, number>>({});
  const grupos = useRef<Record<string, string | undefined>>({});
  const registrar = (id: string, dentroDe?: string) => (e: { nativeEvent: { layout: { y: number } } }) => {
    posiciones.current[id] = e.nativeEvent.layout.y;
    grupos.current[id] = dentroDe;
  };
  const irA = (id: string | undefined) => {
    if (!id) return;
    const propia = posiciones.current[id];
    if (propia === undefined) return;
    const y = propia + (posiciones.current[grupos.current[id] ?? ""] ?? 0);
    scroll.current?.scrollTo({ y: Math.max(0, y - 16), animated: true });
  };
  return { registrar, irA };
}

// ---------------------------------------------------------------- Documentos

const MENSAJES_CARGA: Partial<Record<ArchivoLocal["estado"], (a: ArchivoLocal) => string>> = {
  // Los mensajes de formato y tamaño son los de `validarArchivo` del paquete (A-13), guardados en el archivo.
  "error-formato": (a) => a.mensaje ?? "Este formato no sirve. Elige otro archivo.",
  "error-tamano": (a) => a.mensaje ?? `Pesa ${formatearTamano(a.bytes)}. Sube uno más liviano.`,
  ilegible: (a) =>
    a.mensaje ??
    (/\.pdf$/i.test(a.nombre) ? "No se alcanza a leer. Sube el PDF original, no una foto." : "No se alcanza a leer. Sube una foto nítida, completa y sin reflejos."),
};

export const mensajeCarga = (a: ArchivoLocal | undefined): string | null => (a ? (MENSAJES_CARGA[a.estado]?.(a) ?? null) : null);

/** Nombre largo cortado en el medio, sin perder la extensión: «certificado-inv….pdf». */
export function nombreCorto(nombre: string, max = 22): string {
  if (nombre.length <= max) return nombre;
  const punto = nombre.lastIndexOf(".");
  const ext = punto > 0 ? nombre.slice(punto) : "";
  return `${nombre.slice(0, Math.max(4, max - ext.length - 1))}…${ext}`;
}

export interface PropsArchivo {
  archivo: ArchivoLocal | undefined;
  /** «Subir PDF», «Agregar foto del chasis». */
  textoAgregar: string;
  etiquetaAgregar?: string;
  /** Límites del archivo, bajo el botón. */
  ayuda?: string;
  icono?: NombreIcono;
  /** Nombre del documento para las etiquetas accesibles («factura»). */
  nombreAccesible: string;
  /** Lo que se dice mientras sube y al terminar de subir («Subida. Leyendo los datos…»). */
  leyendo?: string | null;
  /** Reemplaza el nombre del archivo cuando ya está listo («Foto del chasis»). */
  tituloLista?: string;
  detalleLista?: string;
  onAgregar: () => void;
  onCancelar?: () => void;
  onVer?: () => void;
  onCambiar?: () => void;
  bloqueada?: boolean;
  error?: string | null;
}

/** El archivo dentro de su tarjeta: vacío, subiendo, listo, con error o bloqueado («Sin cambios»). */
export function Archivo({ archivo, textoAgregar, etiquetaAgregar, ayuda, icono = "subir", nombreAccesible, leyendo, tituloLista, detalleLista, onAgregar, onCancelar, onVer, onCambiar, bloqueada, error }: PropsArchivo) {
  if (!archivo || archivo.estado === "vacia") {
    return (
      <View style={{ gap: espacio[2] }}>
        <Boton texto={textoAgregar} etiqueta={etiquetaAgregar} variante="secundario" icono={icono} compacto onPress={onAgregar} style={{ alignSelf: "flex-start" }} />
        {error ? (
          <ErrorCampo texto={error} />
        ) : ayuda ? (
          <Texto nivel="rotulo" tono="secundario">
            {ayuda}
          </Texto>
        ) : null}
      </View>
    );
  }
  const mensaje = mensajeCarga(archivo);
  const subiendo = archivo.estado === "subiendo";
  const nombre = nombreCorto(archivo.nombre, 40);
  if (mensaje) {
    return (
      <View style={[estilos.archivo, estilos.aro]} accessibilityRole="alert">
        <View style={[estilos.caja, { backgroundColor: claro.alertaSuave }]}>
          <Icono nombre="alerta" tamano={20} color={claro.alertaTexto} />
        </View>
        <View style={{ flex: 1 }}>
          <Texto nivel="cuerpoFuerte" numberOfLines={2}>
            {nombre}
          </Texto>
          <Texto nivel="pie" tono="secundario">
            {mensaje}
          </Texto>
        </View>
        {onCambiar ? (
          <View style={{ alignSelf: "center" }}>
            <Enlace onPress={onCambiar} etiqueta={`Cambiar ${nombreAccesible}`}>
              Cambiar
            </Enlace>
          </View>
        ) : null}
      </View>
    );
  }
  if (subiendo || leyendo) {
    return (
      <VistaConEtiqueta style={[estilos.archivo, estilos.aro]} accessibilityLabel={subiendo ? `Subiendo ${nombreAccesible}, ${archivo.progreso} %` : undefined} accessibilityLiveRegion="polite">
        <View style={[estilos.caja, { backgroundColor: color.energia }]}>
          <Icono nombre="subir" tamano={20} color={color.sobreEnergia} />
        </View>
        <View style={{ flex: 1, gap: 6 }}>
          <Texto nivel="cuerpoFuerte" numberOfLines={2}>
            {nombre}
          </Texto>
          <Texto nivel="pie" tono="secundario">
            {subiendo ? `Subiendo… ${archivo.progreso} %` : leyendo}
          </Texto>
          <Progreso fina valor={subiendo ? archivo.progreso : 100} etiqueta={subiendo ? `Subiendo ${nombreAccesible}` : (leyendo ?? undefined)} />
        </View>
        {subiendo && onCancelar ? <BotonIcono icono="cerrar" etiqueta={`Cancelar ${nombreAccesible}`} onPress={onCancelar} /> : null}
      </VistaConEtiqueta>
    );
  }
  const datos = (
    <>
      <Texto nivel="cuerpoFuerte" numberOfLines={2}>
        {tituloLista ?? nombre}
      </Texto>
      <Texto nivel="pie" tono="secundario">
        {bloqueada ? "Sin cambios" : (detalleLista ?? detalleArchivo(archivo))}
      </Texto>
    </>
  );
  return (
    <View style={{ gap: espacio[2] }}>
      <View style={[estilos.archivo, estilos.aro]}>
        <View style={[estilos.caja, { backgroundColor: color.protagonista }]}>
          <Icono nombre="check" tamano={20} color={color.sobreProtagonista} />
        </View>
        {onVer && !bloqueada ? (
          <Pressable onPress={onVer} accessibilityRole="button" accessibilityLabel={`Ver ${nombreAccesible}`} hitSlop={10} style={{ flex: 1 }}>
            {datos}
          </Pressable>
        ) : (
          <View style={{ flex: 1 }}>{datos}</View>
        )}
        {onCambiar && !bloqueada ? (
          <View style={{ alignSelf: "center" }}>
            <Enlace onPress={onCambiar} etiqueta={`Cambiar ${nombreAccesible}`}>
              Cambiar
            </Enlace>
          </View>
        ) : null}
      </View>
      {error ? <ErrorCampo texto={error} /> : null}
    </View>
  );
}

/** Tarjeta de un documento: caja Menta con su ícono, nombre, qué se pide y el archivo. */
export function TarjetaDocumento({ icono, dibujo, titulo, detalle, derecha, children }: { icono: NombreIcono; dibujo?: ReactNode; titulo: string; detalle?: string; derecha?: ReactNode; children?: ReactNode }) {
  return (
    <Tarjeta>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <CajaIcono icono={icono}>{dibujo}</CajaIcono>
        <View style={{ flex: 1 }}>
          <Texto nivel="h3">{titulo}</Texto>
          {detalle ? (
            <Texto nivel="pie" tono="secundario">
              {detalle}
            </Texto>
          ) : null}
        </View>
        {derecha}
      </View>
      {children}
    </Tarjeta>
  );
}

// ---------------------------------------------------------------- Permisos

export interface PropsPantallaPermiso {
  visible: boolean;
  icono: NombreIcono;
  titulo: string;
  texto: string;
  puntos?: string[];
  /** Botón negro: «Continuar» o, si el permiso está negado, «Abrir Ajustes». */
  onContinuar?: () => void;
  /** «Ahora no» o la salida que sirve sin el permiso («Tomar una foto»). */
  segundo: { texto: string; onPress: () => void };
  onCerrar: () => void;
  children?: ReactNode;
}

/** Permiso a pantalla completa: antes del diálogo del sistema o, sin `onContinuar`, cuando está negado. */
export function PantallaPermiso({ visible, icono, titulo, texto, puntos, onContinuar, segundo, onCerrar, children }: PropsPantallaPermiso) {
  const zona = useSafeAreaInsets();
  return (
    <ModalCapa visible={visible} animationType="slide" onRequestClose={onCerrar}>
      <View style={{ flex: 1, backgroundColor: claro.pagina, paddingTop: zona.top }}>
        <Cabecera cerrar={onCerrar} />
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingHorizontal: margen, paddingTop: espacio[5], paddingBottom: zona.bottom + espacio[8] }}>
          <CajaIcono icono={icono} tamano="l" tamanoIcono={48} style={{ width: 96, height: 96 }} />
          <Texto nivel="h1" style={{ marginTop: espacio[5] }}>
            {titulo}
          </Texto>
          <Texto tono="secundario" style={{ marginTop: 10 }}>
            {texto}
          </Texto>
          {puntos ? (
            <View style={{ gap: espacio[3], marginTop: espacio[5] }}>
              {puntos.map((p) => (
                <Punto key={p} texto={p} />
              ))}
            </View>
          ) : null}
          <View style={{ gap: 10, marginTop: espacio[5] }}>
            <Boton bloque texto={onContinuar ? "Continuar" : "Abrir Ajustes"} onPress={onContinuar ?? (() => void Linking.openSettings())} />
            <Boton bloque variante="secundario" texto={segundo.texto} onPress={segundo.onPress} />
          </View>
        </ScrollView>
        {children}
      </View>
    </ModalCapa>
  );
}

const estilos = StyleSheet.create({
  desglose: { flexDirection: "row", alignItems: "flex-start", gap: espacio[3] },
  dato: { flexDirection: "row", alignItems: "center", gap: espacio[4], minHeight: 48, paddingVertical: espacio[2] },
  radio: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: claro.bordeControl, backgroundColor: claro.superficieElevada },
  seleccion: {
    minHeight: medida.campoAlto,
    borderRadius: radio.chica,
    borderWidth: 1,
    borderColor: claro.bordeCampo,
    backgroundColor: claro.superficieElevada,
    paddingHorizontal: espacio[4],
    paddingVertical: espacio[2],
    flexDirection: "row",
    alignItems: "center",
    gap: espacio[2],
  },
  opcion: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: espacio[2] },
  archivo: { ...esquina.chica, flexDirection: "row", alignItems: "center", gap: espacio[3], padding: espacio[3], minHeight: 64 },
  aro: sombra.tarjeta,
  caja: { ...esquina.celda, width: 44, height: 44, alignItems: "center", justifyContent: "center" },
});
