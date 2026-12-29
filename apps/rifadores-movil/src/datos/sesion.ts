/**
 * Avisos de la sesión, del repositorio de API a la pantalla (`AvisoSesion`):
 * - la persona abrió Clover en otro celular (401 `SESION_REEMPLAZADA`; Coljuegos 2025 §3.3.2.1, A-06);
 * - la sesión venció.
 * En los dos casos el paquete ya borró el token y avisa una sola vez.
 */
type Oyente = (mensaje: string) => void;

function canal() {
  const oyentes = new Set<Oyente>();
  return {
    /** Se suscribe al aviso; devuelve la función para quitarse. */
    oir(oyente: Oyente): () => void {
      oyentes.add(oyente);
      return () => {
        oyentes.delete(oyente);
      };
    },
    avisar: (mensaje: string) => oyentes.forEach((o) => o(mensaje)),
  };
}

const reemplazada = canal();
const vencida = canal();

export const alReemplazarSesion = reemplazada.oir;
export const avisarSesionReemplazada = reemplazada.avisar;
export const alVencerSesion = vencida.oir;
export const avisarSesionVencida = () => vencida.avisar("Tu sesión venció. Ingresa de nuevo para seguir.");
