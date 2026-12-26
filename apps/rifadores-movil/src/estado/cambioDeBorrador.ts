/** El asistente también cambia la rifa que se está armando: «crear» se entera y vuelve a leerla. */
const oyentes = new Set<() => void>();

export const avisarCambioDeBorrador = () => oyentes.forEach((f) => f());

/** Devuelve cómo dejar de escuchar. */
export function alCambiarBorrador(f: () => void): () => void {
  oyentes.add(f);
  return () => void oyentes.delete(f);
}
