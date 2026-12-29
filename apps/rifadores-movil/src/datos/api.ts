/**
 * Activa la implementación de API de `@clover/datos-rifadores`. Esta app solo la elige con `EXPO_PUBLIC_DATOS=api` y
 * le da dónde guardar el token de sesión: el almacén cifrado del teléfono (`token.ts`); en web, `localStorage`.
 * Lo que la API aún no ofrece responde «no disponible» (`operacionesSinRuta`), nunca con datos de ejemplo.
 */
import { crearRepositorioApi as crearApiDelPaquete, type RepositorioRifadores } from "@clover/datos-rifadores";
import { Platform } from "react-native";
import { leerArchivo } from "./selector";
import { avisarSesionReemplazada, avisarSesionVencida } from "./sesion";
import { almacenToken } from "./token";

const almacen = almacenToken();

export function crearRepositorioApi(baseUrl: string): RepositorioRifadores | null {
  if (typeof crearApiDelPaquete !== "function") return null;
  // Solo en ensayo: con EXPO_PUBLIC_CORREO_ENSAYO la app entra sola leyendo el código del buzón simulado.
  const correoEnsayo = process.env.EXPO_PUBLIC_ENTORNO !== "produccion" ? process.env.EXPO_PUBLIC_CORREO_ENSAYO : undefined;
  return crearApiDelPaquete({
    url: baseUrl,
    ...(Platform.OS === "web" ? {} : { leerArchivo }),
    token: almacen.token,
    guardarToken: almacen.guardarToken,
    // Sesión única (A-06): el paquete borra el token y avisa una vez; la app muestra «Abriste Clover en otro celular».
    alSesionReemplazada: (mensaje) => avisarSesionReemplazada(mensaje),
    // Venció: el paquete borra el token y la app lleva a ingresar.
    alSesionVencida: () => avisarSesionVencida(),
    ...(correoEnsayo ? { correoEnsayo } : {}),
  });
}

/** Si este teléfono tiene una sesión guardada (o entra sola, en ensayo). No dice si todavía sirve. */
export const haySesionGuardada = () => almacen.token() !== null || !!process.env.EXPO_PUBLIC_CORREO_ENSAYO;

/** Borra la sesión de este teléfono. */
export function olvidarSesionApi() {
  almacen.guardarToken(null);
}
