/**
 * Lo que las pantallas de videos muestran y el servidor todavía no trae: compartidos, cuántas personas lo ven completo, la hora del
 * envío y el texto. Solo existe para los videos de ejemplo; en los demás, la pantalla dice «—» o no muestra el dato.
 */
export interface ExtraVideo {
  hora?: string;
  compartidos?: number;
  /** Personas de cada 100 que siguen viendo, del primer segundo al último. */
  curva?: readonly number[];
  texto?: string;
}

const TEXTO = 'Gana el boleto cuyas 3 últimas cifras coinciden con las del premio mayor de la Lotería de Medellín. Boleto: $ 80.000. Sorteo: 15/01/2027.';

const EXTRAS: Record<string, ExtraVideo> = {
  'VD-301': { hora: '09:40', texto: 'Prueba de manejo por Cali. Boleto: $ 80.000. Sorteo: 15/01/2027.' },
  'VD-288': { compartidos: 214, curva: [100, 88, 82, 78, 73, 69, 66, 63, 60, 58], texto: TEXTO },
  'VD-276': { compartidos: 131, curva: [100, 93, 88, 85, 82, 79, 77, 75, 73, 71], texto: 'Frenos ABS, 321 cc y tablero digital. Boleto: $ 80.000. Sorteo: 15/01/2027.' },
  'VD-270': { texto: 'Gánatela este enero. Boleto: $ 80.000. Sorteo: 15/01/2027.' },
  'VD-201': { compartidos: 58, curva: [100, 80, 70, 63, 58, 54, 51, 48, 46, 44], texto: 'Así entregamos la CB190R en nuestra sede de Cali.' },
};

export const extraDe = (id: string): ExtraVideo => EXTRAS[id] ?? {};
/** De cada 100 personas, cuántas llegaron al final. */
export const completoDe = (id: string): number | undefined => extraDe(id).curva?.at(-1);
