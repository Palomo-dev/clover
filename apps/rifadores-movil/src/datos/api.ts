/**
 * Activa la implementación de API de `@clover/datos-rifadores` (la escribe la sesión web según
 * `docs/api/openapi.json`). Esta app solo la elige con `EXPO_PUBLIC_DATOS=api` y le da dónde
 * guardar el token de sesión: `localStorage` en web, memoria en el teléfono (ensayo).
 * Lo que la API aún no ofrece lo responde el propio paquete con datos de ejemplo (`operacionesEjemplo`).
 */
import { crearRepositorioApi as crearApiDelPaquete, type RepositorioRifadores } from "@clover/datos-rifadores";
import { Platform } from "react-native";
import { avisarSesionReemplazada } from "./sesion";

const CLAVE = "clover.rifadores.token";
let enMemoria: string | null = null;

const almacen = {
  leer(): string | null {
    if (Platform.OS === "web" && typeof localStorage !== "undefined") return localStorage.getItem(CLAVE);
    return enMemoria;
  },
  guardar(token: string | null) {
    if (Platform.OS === "web" && typeof localStorage !== "undefined") {
      if (token) localStorage.setItem(CLAVE, token);
      else localStorage.removeItem(CLAVE);
      return;
    }
    enMemoria = token;
  },
};

export function crearRepositorioApi(baseUrl: string): RepositorioRifadores | null {
  if (typeof crearApiDelPaquete !== "function") return null;
  // Solo en ensayo: con EXPO_PUBLIC_CORREO_ENSAYO la app entra sola leyendo el código del buzón simulado
  // (útil en el emulador, donde el token vive en memoria y se pierde al recargar).
  const correoEnsayo = process.env.EXPO_PUBLIC_ENTORNO !== "produccion" ? process.env.EXPO_PUBLIC_CORREO_ENSAYO : undefined;
  return crearApiDelPaquete({
    url: baseUrl,
    token: () => almacen.leer(),
    guardarToken: (t) => almacen.guardar(t),
    // Sesión única (A-06): el paquete borra el token y avisa una vez; la app muestra «Abriste Clover en otro dispositivo».
    alSesionReemplazada: (mensaje) => avisarSesionReemplazada(mensaje),
    ...(correoEnsayo ? { correoEnsayo } : {}),
  });
}

/** Cierra la sesión de la API (Perfil → «Cerrar sesión»). */
export function olvidarSesionApi() {
  almacen.guardar(null);
}
