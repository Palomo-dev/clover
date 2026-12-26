/** Piezas de regalos, gustos, avisos, idioma y comunidad: el marco con sesión, los bloques de estado, las notas y los avisos con acción. */
import { Bloque, Icono as IconoBase, useTraduccion } from "@clover/ui-movil";
import { router, type Href } from "expo-router";
import { useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { Pressable, RefreshControl, View, type StyleProp, type ViewStyle } from "react-native";
import { useApp } from "@/estado/app";
import { AvisoEmergente, Boton, Cabecera, Cargando, Desplazable, Esqueleto, Icono, Pantalla, PieFijo, ProveedorTema, Texto, useTema, type NombreIcono, type VarianteBoton } from "@/locales";
import { volverAtras } from "@/navegacion/volver";
import { claro, color, espacio, esquina, margen, radio, sombra } from "@/tema";
import { pegarPesos } from "./textos";

/* ---------- Marco ---------- */

export interface PropsMarcoCuenta {
  titulo?: string;
  subtitulo?: string;
  /** A dónde vuelve si la pantalla se abrió por un enlace. */
  respaldo?: Href;
  onAtras?: () => void;
  iconoAtras?: "atras" | "cerrar";
  /** Es la raíz de una pestaña: no hay a dónde volver. */
  sinAtras?: boolean;
  acciones?: ReactNode;
  /** Botones fijos abajo. */
  pie?: ReactNode;
  /** Una sola cosa, al centro. */
  centrada?: boolean;
  refrescar?: { actualizando: boolean; onRefresh: () => void };
  /** Hojas, diálogos y avisos: van encima de todo. */
  capas?: ReactNode;
  children: ReactNode;
  testID?: string;
}

/** Cabecera con volver, contenido y, si hace falta, el pie de vidrio. */
export function MarcoCuenta({ titulo, subtitulo, respaldo = "/perfil", onAtras, iconoAtras, sinAtras, acciones, pie, centrada, refrescar, capas, children, testID }: PropsMarcoCuenta) {
  return (
    <Pantalla sinZonaInferior={Boolean(pie)} testID={testID}>
      <Cabecera titulo={titulo} subtitulo={subtitulo} onAtras={sinAtras ? undefined : (onAtras ?? (() => volverAtras(respaldo)))} iconoAtras={iconoAtras} acciones={acciones} />
      <Desplazable
        contentContainerStyle={[{ gap: espacio[5] }, centrada ? { flexGrow: 1, justifyContent: "center" } : null]}
        refreshControl={refrescar ? <RefreshControl refreshing={refrescar.actualizando} onRefresh={refrescar.onRefresh} /> : undefined}
      >
        {children}
      </Desplazable>
      {pie ? <PieFijo>{pie}</PieFijo> : null}
      {capas}
    </Pantalla>
  );
}

/** Lo que pide cuenta: mientras se sabe si hay sesión, espera; sin ella, invita a ingresar y vuelve aquí. En `raiz` (una pestaña) no hay a dónde volver. */
export function ConSesion({ ruta, texto, raiz, children }: { ruta?: string; texto: string; raiz?: boolean; children: ReactNode }) {
  const { sesion, cargandoSesion, errorSesion, reintentarSesion, setDespuesDeIngresar } = useApp();
  if (cargandoSesion)
    return (
      <Pantalla>
        <Cargando />
      </Pantalla>
    );
  if (sesion) return children;
  const invitacion = errorSesion ? (
    <Centrado
      icono="sin-red"
      tono="gris"
      titulo="No pudimos abrir tu cuenta"
      texto="Revisa tu conexión e intenta de nuevo."
      acciones={[{ texto: "Intentar de nuevo", onPress: reintentarSesion }]}
    />
  ) : (
    <Centrado
      icono="perfil"
      titulo="Ingresa a tu cuenta"
      texto={texto}
      acciones={[
        {
          texto: "Ingresar",
          onPress: () => {
            /* Sin ruta, el ingreso se cierra y queda esta misma pantalla, ya con la cuenta. */
            setDespuesDeIngresar(ruta ?? null);
            router.push("/ingreso");
          },
        },
      ]}
    />
  );
  if (!raiz)
    return (
      <MarcoCuenta centrada respaldo="/descubrir">
        {invitacion}
      </MarcoCuenta>
    );
  return (
    <Pantalla>
      <Desplazable contentContainerStyle={{ flexGrow: 1, justifyContent: "center" }}>{invitacion}</Desplazable>
    </Pantalla>
  );
}

/** Una ruta que solo sirve con cuenta. Sin sesión (o si se venció) invita a ingresar en vez de fallar. */
export function conSesion(Contenido: ComponentType, texto: string, raiz = false) {
  return function RutaConSesion() {
    return (
      <ConSesion texto={texto} raiz={raiz}>
        <Contenido />
      </ConSesion>
    );
  };
}

/** Bloques grises mientras carga, con su nombre para el lector de pantalla. */
export function Esperando({ etiqueta, altos }: { etiqueta: string; altos: number[] }) {
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={etiqueta} style={{ gap: espacio[3] }}>
      {altos.map((alto, i) => (
        <Esqueleto key={i} alto={alto} style={esquina.tarjeta} />
      ))}
    </View>
  );
}

/* ---------- Estado centrado ---------- */

export type TonoCentrado = "menta" | "gris" | "blanca" | "ambar" | "negro" | "trebol";
export interface AccionCentrado {
  texto: string;
  onPress: () => void;
  variante?: VarianteBoton;
  icono?: NombreIcono;
  cargando?: boolean;
}

const CAJA: Record<TonoCentrado, { fondo: string; tinta: string }> = {
  menta: { fondo: color.energia, tinta: color.sobreEnergia },
  gris: { fondo: claro.superficieHundida, tinta: claro.texto },
  blanca: { fondo: claro.superficieElevada, tinta: claro.texto },
  ambar: { fondo: color.reserva, tinta: color.sobreReserva },
  negro: { fondo: color.estructura, tinta: color.protagonista },
  trebol: { fondo: color.protagonista, tinta: color.sobreProtagonista },
};

/** Caja grande, título y qué hacer. La primera acción va en negro y las demás en blanco. */
export function Centrado({ icono, tono = "menta", titulo, texto, acciones = [], children }: { icono: NombreIcono; tono?: TonoCentrado; titulo: string; texto?: string; acciones?: AccionCentrado[]; children?: ReactNode }) {
  return (
    <View style={{ gap: espacio[5], paddingVertical: espacio[4] }} accessibilityLiveRegion="polite">
      <View style={[{ width: 96, height: 96, alignItems: "center", justifyContent: "center", backgroundColor: CAJA[tono].fondo }, esquina.bloque, tono === "blanca" ? sombra.tarjeta : null]}>
        <IconoBase nombre={icono} tamano={48} color={CAJA[tono].tinta} />
      </View>
      <View style={{ gap: espacio[2] }}>
        <Texto nivel="h1">{pegarPesos(titulo)}</Texto>
        {texto ? <Texto tono="2">{pegarPesos(texto)}</Texto> : null}
      </View>
      {children}
      {acciones.length > 0 ? (
        <View style={{ gap: 10 }}>
          {acciones.map((a, i) => (
            <Boton key={a.texto} bloque variante={a.variante ?? (i === 0 ? "principal" : "secundario")} icono={a.icono} cargando={a.cargando} onPress={a.onPress}>
              {a.texto}
            </Boton>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** No cargó: qué pasó y volver a intentar. */
export function NoCargo({ titulo, texto = "Revisa tu conexión e intenta otra vez.", onReintentar }: { titulo: string; texto?: string; onReintentar: () => void }) {
  return <Centrado icono="alerta" tono="ambar" titulo={titulo} texto={texto} acciones={[{ texto: "Intentar de nuevo", onPress: onReintentar }]} />;
}

/* ---------- Bloque de un estado ---------- */

export type TonoBloqueRegalo = "pino" | "negro" | "menta" | "trebol" | "ambar";

/** Pastilla con ícono: negra sobre los claros, menta sobre los oscuros. */
export function Pastilla({ texto, icono, clara }: { texto: string; icono?: NombreIcono; clara?: boolean }) {
  const tinta = clara ? color.sobreEnergia : color.sobreEstructura;
  return (
    <View style={{ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, minHeight: 28, paddingHorizontal: espacio[3], paddingVertical: 4, borderRadius: radio.pildora, backgroundColor: clara ? color.energia : color.estructura }}>
      {icono ? <IconoBase nombre={icono} tamano={16} color={tinta} /> : null}
      <Texto nivel="rotulo" style={{ color: tinta, flexShrink: 1 }}>
        {texto}
      </Texto>
    </View>
  );
}

export function CajaRegalo({ oscuro, tamano = 56, icono = "regalo" }: { oscuro?: boolean; tamano?: number; icono?: NombreIcono }) {
  return (
    <View style={[{ width: tamano, height: tamano, alignItems: "center", justifyContent: "center", backgroundColor: oscuro ? color.protagonista : color.estructura }, esquina.chica]}>
      <IconoBase nombre={icono} tamano={tamano >= 56 ? 32 : 24} color={oscuro ? color.sobreProtagonista : color.protagonista} />
    </View>
  );
}

/** El bloque grande de cada estado: dibujo, etiqueta, de qué regalo es, título y qué pasa. */
export function BloqueRegalo({ tono, etiqueta, sobre, titulo, texto, children }: { tono: TonoBloqueRegalo; etiqueta: { texto: string; icono?: NombreIcono }; sobre: string; titulo: string; texto?: string; children?: ReactNode }) {
  const oscuro = tono === "pino" || tono === "negro";
  const dentro = (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: espacio[3] }}>
        <CajaRegalo oscuro={oscuro} />
        <Pastilla texto={etiqueta.texto} icono={etiqueta.icono} clara={oscuro} />
      </View>
      <View style={{ gap: espacio[1], marginTop: espacio[2] }}>
        <Texto nivel="pieFuerte" tono="verde">
          {sobre}
        </Texto>
        <Texto nivel="h1">{pegarPesos(titulo)}</Texto>
        {texto ? (
          <Texto nivel={oscuro ? "cuerpoFuerte" : "cuerpo"} tono="verde" style={{ fontSize: 15, lineHeight: 22 }}>
            {pegarPesos(texto)}
          </Texto>
        ) : null}
      </View>
      {children}
    </>
  );
  const estilo: ViewStyle = { padding: 20 };
  if (tono === "ambar")
    return (
      <ProveedorTema nombre="trebol">
        <View style={[{ backgroundColor: color.reserva, gap: espacio[3] }, esquina.bloque, estilo]}>{dentro}</View>
      </ProveedorTema>
    );
  return (
    <Bloque tono={tono} style={estilo}>
      {dentro}
    </Bloque>
  );
}

/* ---------- Notas y fallos ---------- */

/** Nota con ícono. `menta`: lo que cuida a la persona; si no, tarjeta blanca. */
export function NotaIcono({ icono = "verificado", menta, children, style }: { icono?: NombreIcono; menta?: boolean; children: string; style?: StyleProp<ViewStyle> }) {
  const tema = useTema();
  return (
    <View style={[{ flexDirection: "row", gap: espacio[3], padding: espacio[4], backgroundColor: menta ? color.energia : tema.superficieElevada }, esquina.chica, menta ? null : sombra.tarjeta, style]}>
      <IconoBase nombre={icono} tamano={20} color={menta ? color.sobreEnergia : tema.texto} />
      <Texto nivel="pie" style={{ flex: 1, color: menta ? color.sobreEnergia : tema.texto }}>
        {pegarPesos(children)}
      </Texto>
    </View>
  );
}

/** Letra chica en gris. */
export function Aparte({ children, centrado }: { children: string; centrado?: boolean }) {
  return (
    <Texto nivel="rotulo" tono="2" alineacion={centrado ? "center" : undefined}>
      {pegarPesos(children)}
    </Texto>
  );
}

/** Por qué no se pudo; se anuncia. */
export function Fallo({ children }: { children: string }) {
  const tema = useTema();
  return (
    <View accessibilityRole="alert" accessibilityLiveRegion="assertive" style={{ flexDirection: "row", gap: espacio[2] }}>
      <Icono nombre="alerta" tamano={20} color={tema.alertaTexto} />
      <Texto nivel="pieFuerte" tono="error" style={{ flex: 1 }}>
        {children}
      </Texto>
    </View>
  );
}

/* ---------- Radio a la derecha ---------- */

/** Fila de una sola elección con el radio a la derecha. */
export function FilaRadio({ texto, detalle, elegida, onPress, izquierda, deshabilitada, linea = true, idioma }: { texto: string; detalle?: string; elegida: boolean; onPress: () => void; izquierda?: ReactNode; deshabilitada?: boolean; linea?: boolean; idioma?: string }) {
  const tema = useTema();
  const traducir = useTraduccion() ?? ((x: string) => x);
  return (
    <Pressable
      onPress={onPress}
      disabled={deshabilitada}
      accessibilityRole="radio"
      accessibilityState={{ checked: elegida, selected: elegida, disabled: deshabilitada }}
      accessibilityLabel={detalle ? `${traducir(texto)}, ${traducir(detalle)}` : traducir(texto)}
      accessibilityLanguage={idioma}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 60, paddingVertical: 10, borderBottomWidth: linea ? 1 : 0, borderBottomColor: tema.borde, opacity: pressed ? 0.6 : 1 })}
    >
      {izquierda}
      <View style={{ flex: 1, gap: 1 }}>
        <Texto nivel="cuerpoFuerte" tono={deshabilitada ? "3" : "1"}>
          {texto}
        </Texto>
        {detalle ? (
          <Texto nivel="pie" tono="2">
            {detalle}
          </Texto>
        ) : null}
      </View>
      <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: color.lienzo, borderWidth: elegida ? 7 : 2, borderColor: elegida ? tema.accion : tema.bordeCampo, opacity: deshabilitada ? 0.4 : 1 }} />
    </Pressable>
  );
}

/* ---------- Aviso con acción ---------- */

const DURA_MS = 5000;

/** Aviso negro propio de la pantalla: queda encima de su pie (o `arriba`, bajo la cabecera) y puede llevar «Deshacer». */
export function useAvisoPropio({ arriba }: { arriba?: boolean } = {}) {
  const [aviso, setAviso] = useState<{ texto: string; falla: boolean; accion?: { texto: string; onPress: () => void } } | null>(null);
  const reloj = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cerrar = useCallback(() => {
    if (reloj.current) clearTimeout(reloj.current);
    setAviso(null);
  }, []);
  useEffect(() => () => void (reloj.current && clearTimeout(reloj.current)), []);
  const mostrar = useCallback((texto: string, extra?: "falla" | { texto: string; onPress: () => void }) => {
    if (reloj.current) clearTimeout(reloj.current);
    setAviso({ texto, falla: extra === "falla", ...(extra && extra !== "falla" ? { accion: extra } : {}) });
    reloj.current = setTimeout(() => setAviso(null), DURA_MS);
  }, []);
  const nodo = (
    <AvisoEmergente
      arriba={arriba}
      visible={aviso !== null}
      texto={aviso?.texto ?? ""}
      falla={aviso?.falla}
      accion={
        aviso?.accion
          ? {
              texto: aviso.accion.texto,
              onPress: () => {
                aviso.accion?.onPress();
                cerrar();
              },
            }
          : undefined
      }
    />
  );
  return { mostrar, nodo };
}

export const MARGEN = margen;
