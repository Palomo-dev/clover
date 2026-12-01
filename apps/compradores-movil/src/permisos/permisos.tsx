/**
 * Permisos del sistema con su Permiso previo propio (tres formas: cámara, fotos, notificaciones).
 * Flujo: Permiso previo (nuestra pantalla) → diálogo del sistema → concedido o estado negado con
 * «Abrir ajustes del teléfono». Si el sistema ya no deja preguntar (dos negativas en Android), se
 * pasa directo al estado negado.
 */
import { Camera } from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import * as MediaLibrary from "expo-media-library";
import * as Notifications from "expo-notifications";
import { useCallback, useEffect, useState } from "react";
import { Linking, Platform, View } from "react-native";
import { TEXTOS } from "../config";
import { Boton } from "../locales/controles";
import { Icono, type NombreIcono } from "../locales/Icono";
import { Texto, useTema } from "../locales/Texto";
import { esquina, espacio, margen } from "../tema";

export type TipoPermiso = "camara" | "fotos" | "guardarFotos" | "notificaciones";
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
  notificaciones: () => Notifications.getPermissionsAsync(),
};

const pedir: Record<TipoPermiso, () => Promise<RespuestaPermiso>> = {
  camara: () => Camera.requestCameraPermissionsAsync(),
  fotos: () => ImagePicker.requestMediaLibraryPermissionsAsync(),
  guardarFotos: () => MediaLibrary.requestPermissionsAsync(true, ["photo"]),
  notificaciones: () => Notifications.requestPermissionsAsync(),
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

const PREVIO: Record<"camara" | "fotos" | "notificaciones", { icono: NombreIcono; titulo: string; texto: string; boton: string }> = {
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
};

export interface PropsPermisoPrevio {
  forma: "camara" | "fotos" | "notificaciones";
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

const NEGADO: Record<"camara" | "fotos" | "notificaciones", { titulo: string; texto: string }> = {
  camara: { titulo: "La cámara está desactivada", texto: "Para seguir, permite el acceso a la cámara en los ajustes del teléfono." },
  fotos: { titulo: "No tenemos acceso a tus fotos", texto: "Para elegir una foto, permite el acceso a tus fotos en los ajustes del teléfono." },
  notificaciones: { titulo: "Las notificaciones están desactivadas", texto: "Actívalas en los ajustes del teléfono para saber del sorteo." },
};

/** Estado de permiso negado con «Abrir ajustes del teléfono» y una salida alternativa. */
export function PermisoNegado({
  forma,
  titulo,
  texto,
  alternativa,
}: {
  forma: "camara" | "fotos" | "notificaciones";
  titulo?: string;
  texto?: string;
  alternativa?: { texto: string; onPress: () => void };
}) {
  const n = NEGADO[forma];
  return (
    <View style={{ gap: espacio[4], paddingHorizontal: margen, paddingVertical: espacio[5] }} accessibilityLiveRegion="polite">
      <CajaPermiso icono={forma === "camara" ? "camara" : forma === "fotos" ? "imagen" : "notificaciones"} tachado />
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
    <View style={{ width: 64, height: 64, alignItems: "center", justifyContent: "center", backgroundColor: tema.superficie, ...esquina.m }}>
      <Icono nombre={icono} tamano={32} />
      {tachado ? <View style={{ position: "absolute", width: 40, height: 2, backgroundColor: tema.texto, transform: [{ rotate: "-45deg" }] }} /> : null}
    </View>
  );
}

/** Configura cómo se muestran las notificaciones locales con la app abierta. Sin servidor de push. */
export function configurarNotificaciones() {
  if (Platform.OS === "web") return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}

/** Aviso local de ejemplo (p. ej. «El sorteo es hoy a las 23:00»). */
export async function avisoLocal(titulo: string, cuerpo: string, segundos = 5) {
  if (Platform.OS === "web") return;
  await Notifications.scheduleNotificationAsync({
    content: { title: titulo, body: cuerpo },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: segundos },
  });
}
