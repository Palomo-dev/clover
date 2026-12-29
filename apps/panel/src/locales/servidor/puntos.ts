export const COMO_ESCRIBIRLOS = "Separa cada punto con un renglón en blanco. El primer renglón es su título.";

/** «Título⏎texto», con un renglón en blanco entre puntos. `null` si a alguno le falta el título o el texto. */
export function puntosEscritos(escrito: string): { titulo: string; texto: string }[] | null {
  const puntos = escrito
    .replace(/\r/g, "")
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean)
    .map((b) => {
      const [titulo = "", ...resto] = b.split("\n");
      return { titulo: titulo.trim(), texto: resto.join(" ").trim() };
    });
  return puntos.length > 0 && puntos.every((p) => p.titulo && p.texto) ? puntos : null;
}
