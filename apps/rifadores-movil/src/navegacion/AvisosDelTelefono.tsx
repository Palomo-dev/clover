/** Las notificaciones del rifador: registra este teléfono y, al tocar una, abre lo mismo que ese aviso en la bandeja. */
import type { AvisoRecibido } from "@clover/datos-rifadores";
import { atenderNotificaciones, useRegistrarTelefono, type AvisosDelSistema } from "@clover/ui-movil";
import Constants, { ExecutionEnvironment } from "expo-constants";
import * as Notifications from "expo-notifications";
import { router, usePathname, type Href } from "expo-router";
import { useEffect } from "react";
import { Platform } from "react-native";
import { haySesionGuardada } from "@/datos/api";
import { useRepositorio } from "@/datos/repositorio";
import { rutaDeAviso } from "@/pantallas/avisos/rutas";

/* En la web y en Expo Go no llegan notificaciones del servidor. */
const avisos = Platform.OS === "web" || Constants.executionEnvironment === ExecutionEnvironment.StoreClient ? null : (Notifications as unknown as AvisosDelSistema);
const proyecto = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId;

/** Lo que manda el servidor: `{aviso, app, enlace: {pantalla, ruta, datos}}`. Lo que no se entiende abre la bandeja. */
export function destinoDeNotificacion(datos: unknown): string {
  const e = (datos as { enlace?: { pantalla?: unknown; ruta?: unknown; datos?: unknown } | null } | null | undefined)?.enlace;
  if (!e || typeof e !== "object" || typeof e.ruta !== "string") return "/cuenta/avisos";
  const enlace = { pantalla: typeof e.pantalla === "string" ? e.pantalla : "", ruta: e.ruta, datos: e.datos && typeof e.datos === "object" ? e.datos : {} };
  return rutaDeAviso({ enlace } as AvisoRecibido) ?? "/cuenta/avisos";
}

export function AvisosDelTelefono() {
  const repo = useRepositorio();
  usePathname(); // al entrar o salir de la cuenta cambia la pantalla, y con ella se vuelve a mirar si hay sesión
  const cuenta = repo.origen === "api" && haySesionGuardada() ? "abierta" : null;
  useRegistrarTelefono({ avisos, proyecto, cuenta, nombreCanal: "Avisos", registrar: (token, plataforma) => repo.registrarTelefono(token, plataforma) });
  useEffect(() => {
    if (!avisos) return;
    Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }) });
    return atenderNotificaciones(avisos, (datos) => router.push(destinoDeNotificacion(datos) as Href));
  }, []);
  return null;
}
