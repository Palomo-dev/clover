/** La ciudad como la dice la gente: el nombre oficial de algunas es más largo. */
const CORTOS: Record<string, string> = {
  'Cartagena de Indias': 'Cartagena',
  'San José de Cúcuta': 'Cúcuta',
  'San Andrés de Tumaco': 'Tumaco',
  'Guadalajara de Buga': 'Buga',
  'Santiago de Cali': 'Cali',
};

/** «Bogotá, D. C.» → «Bogotá». */
export function ciudadCorta(oficial: string): string {
  const nombre = (oficial.split(',')[0] ?? '').trim();
  return CORTOS[nombre] ?? nombre;
}
