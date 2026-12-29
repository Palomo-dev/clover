import { describe, expect, it } from 'vitest';
import { ErrorDatos, type LugarVenta } from '@clover/datos-compradores';
import { comprobanteDePremio, type FichaGarantia } from '@/locales/f1/garantias';
import { seCompraDesde } from './lugar-texto';
import { minimoDe } from './minimo';
import { esVecino, lugaresDeError, pideUbicacion, veredicto } from './ubicacion-pago';

const lugar = (tipo: LugarVenta['tipo'], ...codigos: string[]) => ({ tipo, pais: 'CO', codigos, lugares: [], texto: '' }) as LugarVenta;

describe('dónde se compra', () => {
  it('compara por municipio y por departamento', () => {
    expect(seCompraDesde(lugar('pais'), undefined)).toBe(true);
    expect(seCompraDesde(lugar('municipio', '76001'), undefined)).toBeUndefined();
    expect(seCompraDesde(lugar('municipio', '76001'), '05001')).toBe(false);
    expect(seCompraDesde(lugar('departamento', '05'), '05001')).toBe(true);
  });
  it('cerca de un límite no asegura que está fuera', () => {
    const cali = lugar('municipio', '76001');
    expect(veredicto(cali, { codigoDane: '76001' }, 30)).toBe('aqui');
    expect(veredicto(cali, { codigoDane: '76892' }, 30)).toBe('fuera');
    expect(veredicto(cali, { codigoDane: '76892' }, 5000)).toBe('borde');
    expect(veredicto(cali, null)).toBe('fuera-del-pais');
  });
  it('solo habla del límite entre dos municipios del mismo departamento', () => {
    expect(esVecino(lugar('municipio', '76001'), '76892')).toBe(true);
    expect(esVecino(lugar('municipio', '76001'), '05001')).toBe(false);
    expect(esVecino(undefined, '05001')).toBe(false);
  });
  it('entiende los rechazos del servidor', () => {
    expect(lugaresDeError(new ErrorDatos('fuera_de_lugar', '', { tuLugar: { municipioNombre: 'Medellín' } }))).toEqual({ tuLugar: { municipioNombre: 'Medellín' } });
    expect(lugaresDeError(new ErrorDatos('sin_conexion', ''))).toBeNull();
    expect(pideUbicacion(new ErrorDatos('lugar_desconocido', ''))).toBe(true);
    expect(pideUbicacion(new Error('x'))).toBe(false);
  });
});

describe('compra mínima y comprobantes', () => {
  it('si quedan menos boletos que el mínimo se compra de a uno', () => {
    expect(minimoDe({})).toBe(1);
    expect(minimoDe({ compraMinima: 5 }, 60)).toBe(5);
    expect(minimoDe({ compraMinima: 5 }, 3)).toBe(1);
  });
  it('el papel de cada premio lleva sus datos y no los del combo', () => {
    const f = comprobanteDePremio({ tipo: 'premio', filas: [{ rotulo: 'Otro', valor: 'x' }] } as unknown as FichaGarantia, {
      id: 'a', nombre: 'Apartamento en Bello', tipo: 'vivienda', valor: 148_000_000, papeles: ['Certificado', 'Avalúo'], datos: [{ rotulo: 'Matrícula', valor: '01N-000' }],
    } as never);
    expect(f).toMatchObject({ documento: 'Certificado', encabezado: 'Matrícula inmobiliaria 01N-000' });
    expect(f.filas.map((x) => x.rotulo)).toEqual(['Premio', 'Valor', 'Matrícula', 'También revisamos']);
  });
});
