/**
 * Permisos del sistema con su Permiso previo propio (tres formas: cámara, fotos, notificaciones).
 * Flujo: Permiso previo (nuestra pantalla) → diálogo del sistema → concedido o estado negado con
 * «Abrir ajustes del teléfono». Si el sistema ya no deja preguntar (dos negativas en Android), se
 * pasa directo al estado negado.
 */
import { type Ubicacion } from "@clover/datos-compradores";
import { Camera } from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import * as MediaLibrary from "expo-media-library";
import { atenderNotificaciones, type AvisosDelSistema } from "@clover/ui-movil";
import Constants, { ExecutionEnvironment } from "expo-constants";
/* Solo el tipo: el módulo se carga al usarlo (ver moduloNotificaciones). */
import type * as ModNotificaciones from "expo-notifications";
import { useCallback, useEffect, useState } from "react";
import { Linking, Platform, View } from "react-native";
import { TEXTOS } from "../config";
import { CajaIcono } from "../locales/bloques";
import { Boton } from "../locales/controles";
import { Icono, type NombreIcono } from "../locales/Icono";
import { Texto, useTema } from "../locales/Texto";
import { espacio, margen } from "../tema";

type ModuloNotificaciones = typeof ModNotificaciones;

/** En Expo Go, expo-notifications no está completo (sin push) y avisa al importarse: se carga solo al usarlo. */
const EN_EXPO_GO = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
let notificaciones: ModuloNotificaciones | null | undefined;
function moduloNotificaciones(): ModuloNotificaciones | null {
  if (notificaciones !== undefined) return notificaciones;
  /* En web no hay notificaciones del sistema: ni se carga el módulo (evita su aviso en consola). */
  if (Platform.OS === "web") return (notificaciones = null);
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    notificaciones = require("expo-notifications") as ModuloNotificaciones;
  } catch {
    notificaciones = null;
  }
  return notificaciones;
}
const SIN_NOTIFICACIONES: RespuestaPermiso = { granted: false, canAskAgain: false, status: "denied" };

export type TipoPermiso = "camara" | "fotos" | "guardarFotos" | "notificaciones" | "ubicacion";
export type EstadoPermisoApp = "desconocido" | "sin_preguntar" | "concedido" | "negado" | "bloqueado";

interface RespuestaPermiso {
  granted: boolean;
  canAskAgain: boolean;
  status: string;
}

const consultar: Record<TipoPermiso, () => Promise<RespuestaPermiso>> = {
  camara: () => Camera.getCameraPermissionsAsync(),
  fotos: () => ImagePicker.getMediaLibraryPermissionsAsync(),
  guardarFotos: () => MediaLibrary.getPermissionsAsync(true, ["photo"]),
  ubicacion: () => Location.getForegroundPermissionsAsync(),
  notificaciones: async () => (await moduloNotificaciones()?.getPermissionsAsync()) ?? SIN_NOTIFICACIONES,
};

const pedir: Record<TipoPermiso, () => Promise<RespuestaPermiso>> = {
  camara: () => Camera.requestCameraPermissionsAsync(),
  fotos: () => ImagePicker.requestMediaLibraryPermissionsAsync(),
  guardarFotos: () => MediaLibrary.requestPermissionsAsync(true, ["photo"]),
  ubicacion: () => Location.requestForegroundPermissionsAsync(),
  notificaciones: async () => (await moduloNotificaciones()?.requestPermissionsAsync()) ?? SIN_NOTIFICACIONES,
};

function aEstado(r: RespuestaPermiso): EstadoPermisoApp {
  if (r.granted) return "concedido";
  if (r.status === "undetermined") return "sin_preguntar";
  return r.canAskAgain ? "negado" : "bloqueado";
}

/** Estado y acciones de un permiso. `pedir()` muestra el diálogo del sistema (llámalo desde el Permiso previo). */
export function usePermiso(tipo: TipoPermiso) {
  const [estado, setEstado] = useState<EstadoPermisoApp>("desconocido");

  const refrescar = useCallback(async () => {
    try {
      setEstado(aEstado(await consultar[tipo]()));
    } catch {
      setEstado("sin_preguntar");
    }
  }, [tipo]);

  useEffect(() => {
    let vivo = true;
    consultar[tipo]()
      .then((r) => vivo && setEstado(aEstado(r)))
      .catch(() => vivo && setEstado("sin_preguntar"));
    return () => {
      vivo = false;
    };
  }, [tipo]);

  const solicitar = useCallback(async (): Promise<EstadoPermisoApp> => {
    try {
      const nuevo = aEstado(await pedir[tipo]());
      setEstado(nuevo);
      return nuevo;
    } catch {
      setEstado("negado");
      return "negado";
    }
  }, [tipo]);

  return { estado, solicitar, refrescar, abrirAjustes: abrirAjustesTelefono };
}

export function abrirAjustesTelefono() {
  void Linking.openSettings();
}

/* ---------- Permiso previo ---------- */

type FormaPermiso = "camara" | "fotos" | "notificaciones" | "ubicacion";

const PREVIO: Record<FormaPermiso, { icono: NombreIcono; titulo: string; texto: string; boton: string }> = {
  camara: {
    icono: "camara",
    titulo: "Necesitamos tu cámara",
    texto: "La usamos solo mientras estás en esta pantalla. No guardamos video.",
    boton: "Permitir cámara",
  },
  fotos: {
    icono: "imagen",
    titulo: "Elige una foto",
    texto: "Solo vemos la foto que elijas.",
    boton: "Elegir foto",
  },
  notificaciones: {
    icono: "notificaciones",
    titulo: "Te avisamos del sorteo",
    texto: "Te avisamos cuando se juegue el sorteo, si ganas y cuando el rifador te escriba.",
    boton: "Activar notificaciones",
  },
  ubicacion: {
    icono: "ubicacion",
    titulo: "Desde dónde compras",
    texto: "La norma pide saber desde qué municipio compras. Usamos tu ubicación solo al comprar y al completar tu registro.",
    boton: "Permitir ubicación",
  },
};

export interface PropsPermisoPrevio {
  forma: FormaPermiso;
  /** Textos propios de la pantalla (los de la especificación); si no, los genéricos. */
  titulo?: string;
  texto?: string;
  puntos?: string[];
  boton?: string;
  ahoraNo?: string;
  onPermitir: () => void;
  onAhoraNo?: () => void;
}

/** Permiso previo: explica para qué es antes del diálogo del sistema. */
export function PermisoPrevio({ forma, titulo, texto, puntos, boton, ahoraNo = "Ahora no", onPermitir, onAhoraNo }: PropsPermisoPrevio) {
  const p = PREVIO[forma];
  return (
    <View style={{ gap: espacio[4], paddingHorizontal: margen, paddingVertical: espacio[5] }}>
      <CajaPermiso icono={p.icono} />
      <Texto nivel="h2">{titulo ?? p.titulo}</Texto>
      <Texto tono="2">{texto ?? p.texto}</Texto>
      {puntos?.map((t) => (
        <View key={t} style={{ flexDirection: "row", gap: espacio[3] }}>
          <Icono nombre="check" tamano={20} />
          <Texto style={{ flex: 1 }}>{t}</Texto>
        </View>
      ))}
      <View style={{ gap: espacio[2], marginTop: espacio[2] }}>
        <Boton bloque onPress={onPermitir}>{boton ?? p.boton}</Boton>
        {onAhoraNo ? (
          <Boton variante="texto" bloque onPress={onAhoraNo}>
            {ahoraNo}
          </Boton>
        ) : null}
      </View>
    </View>
  );
}

const NEGADO: Record<FormaPermiso, { titulo: string; texto: string }> = {
  camara: { titulo: "La cámara está desactivada", texto: "Para seguir, permite el acceso a la cámara en los ajustes del teléfono." },
  fotos: { titulo: "No tenemos acceso a tus fotos", texto: "Para elegir una foto, permite el acceso a tus fotos en los ajustes del teléfono." },
  notificaciones: { titulo: "Las notificaciones están desactivadas", texto: "Actívalas en los ajustes del teléfono para saber del sorteo." },
  ubicacion: { titulo: "La ubicación está desactivada", texto: "Puedes elegir tu municipio a mano, o permitir la ubicación en los ajustes del teléfono." },
};

/** Estado de permiso negado con «Abrir ajustes del teléfono» y una salida alternativa. */
export function PermisoNegado({
  forma,
  titulo,
  texto,
  alternativa,
}: {
  forma: FormaPermiso;
  titulo?: string;
  texto?: string;
  alternativa?: { texto: string; onPress: () => void };
}) {
  const n = NEGADO[forma];
  return (
    <View style={{ gap: espacio[4], paddingHorizontal: margen, paddingVertical: espacio[5] }} accessibilityLiveRegion="polite">
      <CajaPermiso icono={forma === "camara" ? "camara" : forma === "fotos" ? "imagen" : forma === "ubicacion" ? "ubicacion" : "notificaciones"} tachado />
      <Texto nivel="h2">{titulo ?? n.titulo}</Texto>
      <Texto tono="2">{texto ?? n.texto}</Texto>
      <View style={{ gap: espacio[2], marginTop: espacio[2] }}>
        <Boton bloque onPress={abrirAjustesTelefono}>{TEXTOS.abrirAjustes}</Boton>
        {alternativa ? (
          <Boton variante="secundario" bloque onPress={alternativa.onPress}>
            {alternativa.texto}
          </Boton>
        ) : null}
      </View>
    </View>
  );
}

function CajaPermiso({ icono, tachado }: { icono: NombreIcono; tachado?: boolean }) {
  const tema = useTema();
  return (
    <View style={{ alignSelf: "flex-start" }}>
      <CajaIcono icono={icono} grande tono={tachado ? "gris" : undefined} />
      {tachado ? (
        <View style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center", justifyContent: "center" }}>
          <View style={{ width: 40, height: 2, backgroundColor: tema.texto, transform: [{ rotate: "-45deg" }] }} />
        </View>
      ) : null}
    </View>
  );
}

/** Configura cómo se muestran las notificaciones locales con la app abierta. Sin servidor de push. */
export function configurarNotificaciones() {
  /* En web no aplica y en Expo Go para Android expo-notifications no está completo: no se toca. */
  if (Platform.OS === "web" || (EN_EXPO_GO && Platform.OS === "android")) return;
  try {
    moduloNotificaciones()?.setNotificationHandler({
      handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
    });
  } catch {
    /* Si el módulo no está disponible, la app sigue sin avisos locales. */
  }
}

/** El proyecto de Expo por donde llegan las notificaciones: lo escribe `eas init` en `app.json`. */
export const PROYECTO_EXPO = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId;

/** `null` en la web y en Expo Go, donde no llegan notificaciones del servidor. */
export const avisosDelSistema = (): AvisosDelSistema | null => (Platform.OS === "web" || EN_EXPO_GO ? null : (moduloNotificaciones() as AvisosDelSistema | null));

/** Avisa cada vez que se toca una notificación, también la que abrió la app. Devuelve cómo dejar de escuchar. */
export function alTocarNotificacion(hacer: (datos: unknown) => void): (() => void) | undefined {
  if (Platform.OS === "web" || (EN_EXPO_GO && Platform.OS === "android")) return undefined;
  try {
    const n = moduloNotificaciones();
    return n ? atenderNotificaciones(n as AvisosDelSistema, hacer) : undefined;
  } catch {
    return undefined;
  }
}

/** Aviso local de ejemplo (p. ej. «El sorteo es hoy a las 23:00»). Si no se puede, no pasa nada. */
export async function avisoLocal(titulo: string, cuerpo: string, segundos = 5) {
  if (Platform.OS === "web") return;
  const n = moduloNotificaciones();
  if (!n) return;
  try {
    await n.scheduleNotificationAsync({
      content: { title: titulo, body: cuerpo },
      trigger: { type: n.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: segundos },
    });
  } catch {
    /* Expo Go o permiso negado: el aviso no se programa. */
  }
}

/* ---------- Ubicación al comprar (norma, A-08) ---------- */

/**
 * Ubicación actual si ya hay permiso (no lo pide: para eso, `usePermiso("ubicacion")` y su Permiso previo).
 * Nunca falla ni bloquea: sin permiso, sin señal o en web sin geolocalización devuelve null y la compra sigue.
 * `nueva`: no sirve una de hace un momento (al reintentar). En la web, expo-location acepta guardadas de cualquier edad.
 */
export async function obtenerUbicacion(nueva = false): Promise<Ubicacion | null> {
  try {
    const permiso = await Location.getForegroundPermissionsAsync();
    if (!permiso.granted) return null;
    const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced, ...(Platform.OS === "web" ? { maximumAge: nueva ? 0 : 60_000 } : null) });
    return {
      latitud: p.coords.latitude,
      longitud: p.coords.longitude,
      precision: p.coords.accuracy ?? undefined,
      capturadaEn: new Date(p.timestamp).toISOString(),
    };
  } catch {
    return null;
  }
}
