import { describe, expect, it } from 'vitest';
import type { LugarVenta } from '@clover/datos-compradores';
import { alcance, nombreCorto, nombreLugar, textoMinimo } from './lugar-texto';

const lugar = (tipo: LugarVenta['tipo'], ...nombres: string[]): LugarVenta => ({
  tipo,
  pais: 'CO',
  codigos: nombres.map((_, i) => String(i)),
  lugares: nombres.map((nombre, i) => ({ codigo: String(i), nombre })),
  texto: 'texto del servidor',
});

describe('dónde se vende una rifa', () => {
  it('dice los nombres como los dice la gente', () => {
    expect(nombreCorto('Santiago de Cali')).toBe('Cali');
    expect(nombreCorto('Bogotá, D.C.')).toBe('Bogotá');
    expect(nombreCorto('Leticia')).toBe('Leticia');
  });
  it('arma la chapa según el alcance', () => {
    expect(alcance(undefined)).toBeUndefined();
    expect(alcance(lugar('pais'))).toBe('Todo el país');
    expect(alcance(lugar('municipio', 'Santiago de Cali'))).toBe('Solo Cali');
    expect(alcance(lugar('departamento', 'Antioquia'))).toBe('Antioquia');
    expect(alcance(lugar('municipio', 'Santiago de Cali', 'Palmira'))).toBe('Cali y Palmira');
    expect(alcance(lugar('municipio', 'A', 'B', 'C'))).toBe('3 municipios');
  });
  it('sin nombres, usa el texto del servidor', () => {
    expect(nombreLugar(lugar('municipio'))).toBe('texto del servidor');
  });
});

describe('compra mínima en la tarjeta', () => {
  const pesos = (n: number) => `$ ${n}`;
  it('solo sale si hay que comprar más de uno', () => {
    expect(textoMinimo({ precioBoleto: 2000 }, pesos)).toBeUndefined();
    expect(textoMinimo({ precioBoleto: 2000, compraMinima: 1 }, pesos)).toBeUndefined();
    expect(textoMinimo({ precioBoleto: 2000, compraMinima: 5 }, pesos)).toBe('Desde 5: $ 10000');
    expect(textoMinimo({ precioBoleto: 2000, compraMinima: 5, pagoMinimo: 9000 }, pesos)).toBe('Desde 5: $ 9000');
  });
});
