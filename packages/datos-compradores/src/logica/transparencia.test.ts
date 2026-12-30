import { describe, expect, it } from 'vitest';
import { bytesAHex, hexABytes, sha256Bytes, sha256Hex } from './hash';
import {
  construirArbolMerkle,
  esperaSello,
  hojaMerkle,
  horaConSegundos,
  huellaCorta,
  huellaEnGrupos,
  leerQrBoleto,
  numeroAleatorioCorto,
  numeroGanadorAleatorio,
  raizDesdePrueba,
  relojSorteo,
  restoDecimal,
  tiempoRelativo,
  ultimasCifras,
  verificarPruebaInclusion,
  verificarPruebaMerkle,
} from './transparencia';

const HUELLAS = ['a', 'b', 'c', 'd', 'e'].map(sha256Hex);

describe('SHA-256 de bytes', () => {
  it('da los vectores conocidos y sha256Hex sigue igual', () => {
    expect(bytesAHex(sha256Bytes([]))).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('convierte hexadecimal y rechaza lo que no lo es', () => {
    expect(bytesAHex(hexABytes('0x00ff10') ?? [])).toBe('00ff10');
    expect(hexABytes('abc')).toBeNull();
    expect(hexABytes('zz')).toBeNull();
  });
});

describe('árbol de Merkle (el mismo del backend)', () => {
  // Vectores calculados con backend/app/modulos/transparencia/merkle.py.
  it('da la misma raíz y las mismas pruebas que el backend', () => {
    expect(hojaMerkle(HUELLAS[0] ?? '')).toBe('a23bd5b06da9048238a65b3f1d9d0b9e15fae3dde262688e6489aa4c763d1820');
    const { raiz, pruebas } = construirArbolMerkle(HUELLAS);
    expect(raiz).toBe('4dc1abc938a0141a3c7cd1fed88948c35c4452e7e8aff9b1503eb5100a2c77b3');
    expect(pruebas[2]).toEqual([
      { lado: 'der', hash: 'de22f76c222682c331f7dda7349654b6a9f4f710077025e9b29130023712780f' },
      { lado: 'izq', hash: 'ad5ca6cddc0b27c6a83e332bf28011769236e6c6a1f786ebf7b5267b37a5bd22' },
      { lado: 'der', hash: 'ccfa4ba2b7ea0f00e2ab8e295f288befbfd9f316b854edaccb5bfdca87970fc6' },
    ]);
    // El impar sube sin duplicarse: la quinta hoja solo tiene un hermano.
    expect(pruebas[4]).toEqual([{ lado: 'izq', hash: '3baac34fdbf4f2297a37c0613822d0c48efdcd6602ca7a4f48ceb31339ffb3d5' }]);
  });

  it('cada prueba llega a la raíz; un dato cambiado ya no', () => {
    const { raiz, pruebas } = construirArbolMerkle(HUELLAS);
    HUELLAS.forEach((h, i) => expect(verificarPruebaMerkle(h, pruebas[i] ?? [], raiz)).toBe(true));
    const prueba = pruebas[1] ?? [];
    expect(verificarPruebaMerkle(sha256Hex('otro boleto'), prueba, raiz)).toBe(false);
    const hermanoCambiado = prueba.map((p, i) => (i === 0 ? { ...p, hash: sha256Hex('x') } : p));
    expect(verificarPruebaMerkle(HUELLAS[1] ?? '', hermanoCambiado, raiz)).toBe(false);
    const ladoCambiado = prueba.map((p, i) => (i === 0 ? { ...p, lado: p.lado === 'izq' ? ('der' as const) : ('izq' as const) } : p));
    expect(verificarPruebaMerkle(HUELLAS[1] ?? '', ladoCambiado, raiz)).toBe(false);
    expect(verificarPruebaInclusion({ huella: HUELLAS[3] ?? '', pasos: pruebas[3] ?? [], raiz: `0x${raiz.toUpperCase()}` })).toBe(true);
  });

  it('un lote de un boleto: la raíz es la hoja; datos mal formados no lanzan', () => {
    const h = HUELLAS[0] ?? '';
    const { raiz, pruebas } = construirArbolMerkle([h]);
    expect(raiz).toBe(hojaMerkle(h));
    expect(pruebas[0]).toEqual([]);
    expect(verificarPruebaMerkle('no es hex', [], raiz)).toBe(false);
    expect(raizDesdePrueba(h, [{ lado: 'der', hash: 'abcd' }])).toBeNull();
    expect(() => construirArbolMerkle([])).toThrow();
  });
});

describe('número al azar → número ganador', () => {
  const NUMERO = '592740183365419027746150932284176593805129467315087362201844930512731508';

  it('las últimas cifras, con ceros a la izquierda', () => {
    expect(ultimasCifras(NUMERO, 5)).toBe('31508');
    expect(ultimasCifras('42', 5)).toBe('00042');
    expect(ultimasCifras('1234', 3)).toBe('234');
    expect(() => ultimasCifras('12a4', 3)).toThrow();
  });

  it('entre los emitidos (norma p. 36) gana el de las últimas cifras, se haya vendido o no', () => {
    expect(numeroGanadorAleatorio(NUMERO, { cifras: 5 })).toBe('31508');
    expect(numeroGanadorAleatorio('9986203', { cifras: 5, universo: 'emitidos' })).toBe('86203');
  });

  it('la variante entre vendidos toma la posición «número mod vendidos» de la lista ordenada', () => {
    expect(restoDecimal(NUMERO, 7)).toBe(Number(BigInt(NUMERO) % 7n));
    expect(restoDecimal('100', 7)).toBe(2);
    expect(numeroGanadorAleatorio('100', { cifras: 5, universo: 'vendidos', vendidos: ['31508', '00427', '7', '86203', '1', '2', '3'] })).toBe('00003');
    expect(numeroGanadorAleatorio('100', { cifras: 5, universo: 'vendidos', vendidos: [] })).toBeNull();
  });

  it('se muestra corto: «…127 31508»', () => {
    expect(numeroAleatorioCorto(NUMERO, 5)).toEqual({ inicio: '…127', ultimas: '31508' });
    expect(numeroAleatorioCorto('31508', 5)).toEqual({ inicio: '', ultimas: '31508' });
  });
});

describe('huellas, QR y horas', () => {
  const HUELLA = 'a3f91c078e2d4b19c05f7a3691e8d2b407c3f5a16b9e2d084f17c6a39d2e5e2b';

  it('huella corta y por grupos, como las mesas', () => {
    expect(huellaCorta(HUELLA)).toBe('a3f9…5e2b');
    expect(huellaCorta(`0x7f3c${'0'.repeat(56)}a9e1`)).toBe('0x7f3c…a9e1');
    expect(huellaCorta('abc')).toBe('abc');
    expect(huellaEnGrupos(HUELLA)).toBe('a3f91c07 8e2d4b19 c05f7a36 91e8d2b4 07c3f5a1 6b9e2d08 4f17c6a3 9d2e5e2b');
  });

  it('lee el QR del boleto: enlace con huella o solo el código', () => {
    expect(leerQrBoleto(`https://goclover.app/verificador/CLV-0427-7KQ2?h=${HUELLA}`)).toEqual({ codigo: 'CLV-0427-7KQ2', huella: HUELLA });
    expect(leerQrBoleto('https://goclover.app/v/CLV-0427-7KQ2')).toEqual({ codigo: 'CLV-0427-7KQ2' });
    expect(leerQrBoleto(' clv-0427-7kq2 ')).toEqual({ codigo: 'CLV-0427-7KQ2' });
    expect(leerQrBoleto('https://otra.cosa/xyz')).toBeNull();
  });

  it('hora con segundos y tiempo relativo', () => {
    expect(horaConSegundos('2027-02-05T20:01:29-05:00')).toBe('20:01:29');
    const ahora = '2026-11-30T23:46:00-05:00';
    expect(tiempoRelativo('2026-11-30T23:45:40-05:00', ahora)).toBe('hace un momento');
    expect(tiempoRelativo('2026-11-30T23:45:00-05:00', ahora)).toBe('hace 1 minuto');
    expect(tiempoRelativo('2026-11-30T23:06:00-05:00', ahora)).toBe('hace 40 minutos');
    expect(tiempoRelativo('2026-11-30T21:46:00-05:00', ahora)).toBe('hace 2 horas');
    expect(tiempoRelativo('2026-11-28T21:46:00-05:00', ahora)).toBe('hace 2 días');
  });
});

describe('espera del sello (sin alarmar)', () => {
  const base = { huellaGuardadaEn: '2026-11-30T21:46:00-05:00', enviadoEn: '2026-11-30T21:46:00-05:00' };

  it('sellando: «Suele tardar unas horas»', () => {
    expect(esperaSello({ ...base, estado: 'sellando' }, '2026-11-30T22:10:00-05:00')).toBe(
      'Suele tardar unas horas y no tienes que hacer nada.',
    );
    expect(
      esperaSello({ ...base, estado: 'sellando', estimadoHasta: '2026-12-01T00:46:00-05:00' }, '2026-11-30T23:50:00-05:00'),
    ).toBe(
      'Enviada al registro público hace 2 horas. Suele tardar unas horas y no tienes que hacer nada. Debería quedar hacia las 00:46.',
    );
  });

  it('demorado: reintento y, pasadas 24 horas, una persona lo revisa', () => {
    const demora = { motivo: '', intentos: 3, proximoIntento: '2026-12-01T02:10:00-05:00', avisoHoras: 24, aviso: '' };
    expect(esperaSello({ ...base, estado: 'demorado', demora }, '2026-12-01T01:30:00-05:00')).toBe(
      'Lo estamos intentando de nuevo solos. El próximo intento es a las 02:10.',
    );
    expect(esperaSello({ ...base, estado: 'demorado', demora }, '2026-12-01T22:00:00-05:00')).toBe(
      'Lo estamos intentando de nuevo solos. Ya lo está revisando una persona del equipo.',
    );
  });

  it('sellado: la fecha del sello', () => {
    expect(esperaSello({ ...base, estado: 'sellado', selladoEn: '2026-11-30T23:58:00-05:00' }, '2026-12-01T10:00:00-05:00')).toBe(
      'Sellado el 30/11/2026 · 23:58.',
    );
  });
});

describe('cuenta regresiva del sorteo (TC4a)', () => {
  it('«Faltan 2 días, 4 horas y 31 minutos»', () => {
    const r = relojSorteo('2027-02-03T15:29:00-05:00', '2027-02-05T20:00:00-05:00');
    expect(r).toMatchObject({ dias: 2, horas: 4, minutos: 31, etiqueta: 'Faltan 2 días, 4 horas y 31 minutos', terminado: false });
  });

  it('singular, solo minutos y ya empezó', () => {
    expect(relojSorteo('2027-02-05T19:59:00-05:00', '2027-02-05T20:00:00-05:00').etiqueta).toBe('Falta 1 minuto');
    expect(relojSorteo('2027-02-04T19:00:00-05:00', '2027-02-05T20:00:00-05:00').etiqueta).toBe('Faltan 1 día y 1 hora');
    expect(relojSorteo('2027-02-05T20:00:05-05:00', '2027-02-05T20:00:00-05:00')).toMatchObject({ terminado: true, etiqueta: 'Ya empezó' });
  });
});
