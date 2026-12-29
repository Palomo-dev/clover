/** Flujo 7 · ayudas de texto: cifras en Geist Mono dentro de un párrafo e iniciales del avatar. */
/** «Motos del Valle S.A.S.» → «MV». */
export function iniciales(nombre: string): string {
  return nombre
    .split(/\s+/)
    .filter((p) => /^[A-ZÁÉÍÓÚÑ]/.test(p))
    .slice(0, 2)
    .map((p) => p[0])
    .join('');
}
