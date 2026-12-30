/** Al leer una conversación, el número de Mensajes en el menú se vuelve a contar: solo así baja sin cambiar de página. */
const SENAL = 'clover:mensajes-leidos';

export const avisarLeidos = (): void => void window.dispatchEvent(new Event(SENAL));

export function alLeer(hacer: () => void): () => void {
  window.addEventListener(SENAL, hacer);
  return () => window.removeEventListener(SENAL, hacer);
}
