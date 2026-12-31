import { describe, expect, it } from 'vitest';
import { ciudadCorta } from './ciudad';
import { datosDeFactura, facturaNoSirve, falloDePapel, notaDeSerial, resumenDeFactura, serialPorEscribir, sinCompararSerial } from './factura';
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

describe('lo que dice la foto del serial', () => {
  it('llena solo lo que está vacío', () => {
    expect(serialPorEscribir({ serial: VIN, motor: 'M1' }, { serial: '', motor: '' })).toEqual({ serial: VIN, motor: 'M1' });
    expect(serialPorEscribir({ serial: VIN, motor: 'M1' }, { serial: 'OTRO', motor: ' ' })).toEqual({ motor: 'M1' });
    expect(serialPorEscribir({}, { serial: '', motor: '' })).toEqual({});
    expect(serialPorEscribir(null, { serial: '', motor: '' })).toEqual({});
  });

  it('dice de dónde salió y si es el de la factura', () => {
    expect(notaDeSerial({ serial: VIN, enFactura: 'coincide' }, VIN)).toBe('Lo leímos de la foto. Es el mismo de la factura.');
    expect(notaDeSerial({ serial: VIN, enFactura: 'no_coincide' }, VIN)).toMatch(/En la factura sale otro.*sigue/);
    // Que la factura no traiga serial es lo normal: no se menciona.
    expect(notaDeSerial({ serial: VIN }, VIN)).not.toMatch(/factura/);
    expect(notaDeSerial({ serial: VIN, enFactura: 'sin_leer' }, VIN)).not.toMatch(/factura/);
  });

  it('nunca dice que coincide si la persona escribió otro', () => {
    expect(notaDeSerial({ serial: VIN, enFactura: 'coincide' }, 'OTRO123')).toBe(`En la foto leímos ${VIN}. Si el tuyo está bien, sigue.`);
    const f = sinCompararSerial({ revisiones: [{ clave: 'serial', estado: 'coincide' }, { clave: 'valor', estado: 'coincide' }] });
    expect(fila(datosDeFactura(f, { ...contexto, serial: 'OTRO123' }), 'Chasis')).toBeUndefined();
  });

  it('si no se leyó, no estorba a quien ya lo escribió; si nadie la leyó, no dice nada', () => {
    expect(notaDeSerial({}, '')).toMatch(/Escríbelo tú/);
    expect(notaDeSerial({}, VIN)).toBeUndefined();
    expect(notaDeSerial(null, '')).toBeUndefined();
  });
});

describe('un papel que el servidor no recibe', () => {
  const error = (codigo?: string) => new ErrorRepositorio('invalido', 'Este es el motivo.', codigo);
  it('dice si hay que cambiar el archivo, el número o ninguno', () => {
    expect(falloDePapel(error('FACTURA_A_NOMBRE_DE_OTRO'), 'Este es el motivo.')).toEqual({ texto: 'Este es el motivo.', de: 'archivo' });
    expect(falloDePapel(error('VIN_INVALIDO'), 'Este es el motivo.')).toEqual({ texto: 'Este es el motivo.', de: 'numero' });
    expect(falloDePapel(new Error('x'), 'No se pudo.').de).toBeNull();
  });
});

describe('la ciudad como la dice la gente', () => {
  it('acorta el nombre oficial', () => {
    expect(['Bogotá, D. C.', 'Cartagena de Indias', 'San José de Cúcuta', 'Envigado'].map(ciudadCorta)).toEqual(['Bogotá', 'Cartagena', 'Cúcuta', 'Envigado']);
  });
});
