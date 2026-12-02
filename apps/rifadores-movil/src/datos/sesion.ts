/**
 * Sesión única (Coljuegos 2025 §3.3.2.1, A-06): si la API responde 401 `SESION_REEMPLAZADA` porque la persona
 * abrió Clover en otro dispositivo, el repositorio de API del paquete borra el token y llama a
 * `alSesionReemplazada` (una vez). Aquí se reparte ese aviso a la pantalla (`AvisoSesion`).
 */
type Oyente = (mensaje: string) => void;
const oyentes = new Set<Oyente>();

/** Se suscribe al aviso; devuelve la función para quitarse. */
export function alReemplazarSesion(oyente: Oyente): () => void {
  oyentes.add(oyente);
  return () => {
    oyentes.delete(oyente);
  };
}

/** Lo llama el repositorio de API (`alSesionReemplazada`) con el mensaje de la API. */
export function avisarSesionReemplazada(mensaje: string) {
  oyentes.forEach((o) => o(mensaje));
}
