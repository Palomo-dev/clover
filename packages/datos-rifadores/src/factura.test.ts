import { describe, expect, it } from 'vitest';
import { datosDeFactura, facturaNoSirve, resumenDeFactura } from './factura';
import { ErrorRepositorio } from './repositorio';
import type { FacturaLeida } from './tipos';

const VIN = '9FKRH0710T2000123';
const contexto = { titular: 'Motos del Valle S.A.S.', premio: 'Moto Yamaha MT-03 2027', valorPremio: 32_000_000, esMoto: true, serial: '', motor: '' };
const leida: FacturaLeida = {
  numero: 'FE-1234',
  total: 32_000_000,
  serial: VIN,
  revisiones: [
    { clave: 'comprador', estado: 'coincide' },
    { clave: 'valor', estado: 'coincide' },
    { clave: 'producto', estado: 'coincide' },
  ],
};
const fila = (d: ReturnType<typeof datosDeFactura>, etiqueta: string) => d.find((x) => x.etiqueta === etiqueta);

describe('lo que dice la factura', () => {
  it('cuenta lo que coincide y ofrece el serial que trae', () => {
    const d = datosDeFactura(leida, contexto);
    expect(fila(d, 'Chasis')).toEqual({ etiqueta: 'Chasis', valor: VIN, nota: 'Lo escribimos por ti' });
    expect(resumenDeFactura(d, 32_000_000, 32_000_000).titulo).toBe('Coinciden 3 de 3 datos');
    const conSerial = datosDeFactura(leida, { ...contexto, serial: VIN });
    expect(resumenDeFactura(conSerial, 32_000_000, 32_000_000).titulo).toBe('Coinciden 4 de 4 datos');
  });

  it('lo que no se leyó no coincide ni se cuenta', () => {
    const d = datosDeFactura({ revisiones: [{ clave: 'comprador', estado: 'sin_leer' }, { clave: 'producto', estado: 'sin_leer' }] }, contexto);
    expect(d.every((x) => x.coincide === undefined)).toBe(true);
    expect(d.map((x) => x.valor)).not.toContain(contexto.titular);
    expect(resumenDeFactura(d, 32_000_000, 32_000_000).titulo).toBe('No se leen bien los datos');
  });

  it('otro serial y otro valor se dicen', () => {
    const d = datosDeFactura({ ...leida, total: 30_500_000 }, { ...contexto, serial: 'LB3PCK100T0000001' });
    expect(fila(d, 'Chasis')).toMatchObject({ coincide: false, nota: 'Escribiste LB3PCK100T0000001' });
    expect(resumenDeFactura(d, 30_500_000, 32_000_000).titulo).toMatch(/La factura dice \$.30\.500\.000/);
  });

  it('una factura que no sirve trae su motivo; sin red, se reintenta', () => {
    expect(facturaNoSirve(new ErrorRepositorio('invalido', 'Ese documento no es una factura.'))).toBe('Ese documento no es una factura.');
    expect(facturaNoSirve(new ErrorRepositorio('red', 'Sin conexión'))).toBeNull();
  });
});
