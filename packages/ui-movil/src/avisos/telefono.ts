/** Las notificaciones del teléfono: registrarlo con el servidor y atender cuando tocan una. Cada app trae su `expo-notifications`. */
import { useEffect, useRef } from "react";
import { AppState, Platform } from "react-native";

interface Respuesta {
  notification: { request: { content: { data?: unknown } } };
}

/** Lo que se usa de `expo-notifications`. */
export interface AvisosDelSistema {
  AndroidImportance: { HIGH: number };
  getPermissionsAsync(): Promise<{ granted: boolean }>;
  getExpoPushTokenAsync(opciones: { projectId: string }): Promise<{ data: string }>;
  setNotificationChannelAsync(id: string, canal: { name: string; importance: number }): Promise<unknown>;
  getLastNotificationResponse(): Respuesta | null;
  clearLastNotificationResponse(): void;
  addNotificationResponseReceivedListener(hacer: (r: Respuesta) => void): { remove(): void };
}

/** El mismo que manda el servidor en `channelId`. */
export const CANAL_AVISOS = "avisos";

export interface RegistroDeTelefono {
  /** `null` donde no hay notificaciones: la web y Expo Go. */
  avisos: AvisosDelSistema | null;
  /** El proyecto de Expo (`extra.eas.projectId`). Sin él no hay a dónde mandarlas. */
  proyecto: string | undefined;
  /** La cuenta que está abierta; `null` sin sesión. Al cambiar, se registra de nuevo. */
  cuenta: string | null;
  nombreCanal: string;
  registrar: (token: string, plataforma: "ios" | "android") => Promise<unknown>;
}

/** Con sesión y permiso, le dice al servidor a qué teléfono avisar. Nunca pide el permiso: eso lo hace su pantalla. */
export function useRegistrarTelefono({ avisos, proyecto, cuenta, nombreCanal, registrar }: RegistroDeTelefono) {
  const hacer = useRef(registrar);
  useEffect(() => {
    hacer.current = registrar;
  });
  useEffect(() => {
    if (!avisos) return;
    let vivo = true;
    let hecho = false;
    let ocupado = false;
    const intentar = async () => {
      if (hecho || ocupado || !proyecto || !cuenta) return;
      ocupado = true;
      try {
        if (!(await avisos.getPermissionsAsync()).granted) return;
        const { data } = await avisos.getExpoPushTokenAsync({ projectId: proyecto });
        if (!vivo) return;
        await hacer.current(data, Platform.OS === "ios" ? "ios" : "android");
        hecho = true;
      } catch {
        /* Sin conexión o sin permiso: se intenta al volver a abrir la app. */
      } finally {
        ocupado = false;
      }
    };
    /* Android 13 no pregunta por las notificaciones hasta que existe un canal. */
    const canal = Platform.OS === "android" ? avisos.setNotificationChannelAsync(CANAL_AVISOS, { name: nombreCanal, importance: avisos.AndroidImportance.HIGH }) : Promise.resolve();
    void canal.catch(() => undefined).then(intentar);
    /* Al cerrar el diálogo del permiso o volver de Ajustes, la app pasa otra vez a «activa». */
    const s = AppState.addEventListener("change", (e) => {
      if (e === "active") void intentar();
    });
    return () => {
      vivo = false;
      s.remove();
    };
  }, [avisos, proyecto, cuenta, nombreCanal]);
}

/** Avisa cada vez que se toca una notificación, también la que abrió la app. Devuelve cómo dejar de escuchar. */
export function atenderNotificaciones(avisos: AvisosDelSistema, hacer: (datos: unknown) => void): () => void {
  const primera = avisos.getLastNotificationResponse();
  if (primera) {
    avisos.clearLastNotificationResponse();
    hacer(primera.notification.request.content.data);
  }
  const s = avisos.addNotificationResponseReceivedListener((r) => {
    avisos.clearLastNotificationResponse();
    hacer(r.notification.request.content.data);
  });
  return () => s.remove();
}
