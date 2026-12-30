import { describe, expect, it } from 'vitest';
import { crearRepositorioEjemplo } from './ejemplo';
import { HOY, HOY_CREACION, REGLAS, mapaMoto } from './ejemplo/datos';
import {
  cifrasBoleto,
  diaSemana,
  formatearBoleto,
  formatearFecha,
  formatearFechaConDia,
  formatearHora,
  fijarMoneda,
  formatearPesos,
  formatearPorcentaje,
  sumarDias,
} from './formato';
import {
  boletoGanador,
  calcularCupo,
  cifrasGanadoras,
  diaLargo,
  esFechaSorteoValida,
  explicarGanador,
  tamanoDe,
  tamanosDisponibles,
  fechasSorteoValidas,
  horaCierreVentas,
  primeraFechaPosible,
  textoAyudaSorteo,
  textoCierreDeFecha,
  textoFestivo,
} from './sorteo';
import {
  AVISOS_CHAT,
  NOTA_POR_VALIDAR,
  ocultarContactos,
  validarCantidadBoletos,
  validarCelular,
  validarCodigo,
  validarCorreo,
  validarFechaSorteo,
  validarNit,
  validarPremioMinimo,
  validarTitular,
} from './validaciones';

describe('formatos', () => {
  it('pesos con punto de miles y signo menos tipográfico', () => {
    expect(formatearPesos(80_000)).toBe('$\u00a080.000');
    expect(formatearPesos(71_672_000)).toBe('$\u00a071.672.000');
    expect(formatearPesos(0)).toBe('$\u00a00');
    // Una cuenta de otro país dice su moneda; sin cuenta, pesos colombianos.
    fijarMoneda('MXN');
    expect(formatearPesos(1_500)).toBe('MXN\u00a01.500');
    fijarMoneda(null);
    expect(formatearPesos(1_500)).toBe('$\u00a01.500');
    expect(formatearPesos(-2_320_000)).toBe('−\u00a0$\u00a02.320.000');
    expect(formatearPesos(1_120_000, { signo: true })).toBe('+\u00a0$\u00a01.120.000');
  });

  it('fechas, horas, boletos y porcentajes', () => {
    expect(formatearFecha('2027-01-15')).toBe('15/01/2027');
    expect(formatearFecha('2026-11-30T09:41:00-05:00')).toBe('30/11/2026');
    expect(formatearHora('2026-11-30T09:34:00-05:00')).toBe('09:34');
    expect(formatearBoleto(427)).toBe('N.º 0427');
    expect(formatearBoleto(13)).toBe('N.º 0013');
    expect(formatearPorcentaje(14)).toBe('14 %');
    expect(formatearPorcentaje(2.9)).toBe('2,9 %');
    expect(formatearFechaConDia('2027-01-15')).toBe('viernes 15/01/2027');
  });

  it('hoy es lunes 30/11/2026', () => {
    expect(diaSemana(HOY)).toBe(1);
  });
});

describe('fechas de sorteo (R9)', () => {
  it('la primera fecha posible desde el 10/11/2026 es el 11/12/2026', () => {
    expect(primeraFechaPosible(HOY_CREACION, 30)).toBe('2026-12-11');
  });

  it('con la Lotería de Medellín se habilitan solo los viernes listados', () => {
    expect(fechasSorteoValidas('medellin', HOY_CREACION, 30, '2027-01-31')).toEqual([
      '2026-12-11', '2026-12-18', '2026-12-25', '2027-01-01', '2027-01-08', '2027-01-15', '2027-01-22', '2027-01-29',
    ]);
  });

  it('rechaza días que no son de sorteo o que quedan a 30 días o menos', () => {
    expect(esFechaSorteoValida('2027-01-15', 'medellin', HOY_CREACION, 30)).toBe(true);
    expect(esFechaSorteoValida('2027-01-14', 'medellin', HOY_CREACION, 30)).toBe(false);
    expect(esFechaSorteoValida('2026-12-04', 'medellin', HOY_CREACION, 30)).toBe(false);
    expect(esFechaSorteoValida(sumarDias(HOY_CREACION, 30), 'medellin', HOY_CREACION, 30)).toBe(false);
    expect(validarFechaSorteo('2027-01-14', 'medellin', HOY_CREACION, REGLAS)).not.toBeNull();
    expect(validarFechaSorteo('2027-01-15', 'medellin', HOY_CREACION, REGLAS)).toBeNull();
  });

  it('un viernes festivo sale con el sábado en que juega, y dice por qué', async () => {
    const fechas = await crearRepositorioEjemplo().fechasDeLoteria('medellin', '2026-12-11', '2027-01-09');
    expect(fechas.map((f) => f.fecha)).toEqual(['2026-12-11', '2026-12-18', '2026-12-26', '2027-01-02', '2027-01-08']);
    const [corrida, normal] = [fechas[3]!, fechas[4]!];
    expect(corrida).toEqual({ fecha: '2027-01-02', enVezDe: '2027-01-01', cierreVentas: '2026-12-31T23:00:00-05:00' });
    expect([diaLargo(corrida.fecha), textoCierreDeFecha(corrida), textoFestivo(corrida)]).toEqual([
      'Sábado 2 de enero',
      'Cierra la venta el jueves 31, 23:00',
      'El viernes 1 es festivo: la lotería juega el sábado',
    ]);
    expect(textoFestivo(normal)).toBeNull();
  });

  it('cada lotería juega su día', () => {
    expect(fechasSorteoValidas('manizales', HOY_CREACION, 30, '2026-12-31').every((f) => diaSemana(f) === 3)).toBe(true);
    expect(fechasSorteoValidas('bogota', HOY_CREACION, 30, '2026-12-31').every((f) => diaSemana(f) === 4)).toBe(true);
    expect(fechasSorteoValidas('boyaca', HOY_CREACION, 30, '2026-12-31').every((f) => diaSemana(f) === 6)).toBe(true);
  });
});

describe('catálogo de tamaños, cifras del sorteo y cierre', () => {
  const t = (n: number) => tamanoDe(n, REGLAS.tamanos);

  it('el catálogo trae 100, 1.000 y 10.000 habilitados y 100.000 por validar', () => {
    expect(REGLAS.tamanos.map((x) => [x.boletos, x.estado])).toEqual([
      [100, 'habilitado'], [1000, 'habilitado'], [10000, 'habilitado'], [100000, 'por validar'],
    ]);
    expect(tamanosDisponibles(REGLAS.tamanos, false).map((x) => x.boletos)).toEqual([100, 1000, 10000]);
    expect(tamanosDisponibles(REGLAS.tamanos, true).map((x) => x.boletos)).toEqual([100, 1000, 10000, 100000]);
  });

  it('cuántas cifras cuentan salen de la regla del tamaño', () => {
    expect(cifrasGanadoras(t(100))).toBe(2);
    expect(cifrasGanadoras(t(1000))).toBe(3);
    expect(cifrasGanadoras(t(10000))).toBe(4);
    expect(cifrasGanadoras(t(100000))).toBe(5);
  });

  it('premio mayor 5427 con 1.000 boletos → boleto N.º 0427', () => {
    expect(boletoGanador({ numero: '5427' }, t(1000))).toBe(427);
    expect(boletoGanador({ numero: '5427' }, t(100))).toBe(27);
    expect(boletoGanador({ numero: '5427' }, t(10000))).toBe(5427);
  });

  it('100.000 boletos: última cifra de la serie y las cuatro del número', () => {
    expect(boletoGanador({ numero: '5427', serie: '123' }, t(100000))).toBe(35427);
    expect(boletoGanador({ numero: '0042', serie: '120' }, t(100000))).toBe(42);
    expect(formatearBoleto(42, t(100000).cifras)).toBe('N.º 00042');
    expect(explicarGanador({ numero: '5427', serie: '123' }, t(100000))).toBe(
      'La última cifra de la serie 123 y las cuatro cifras del número 5427: 3 y 5427 → 35427.',
    );
    expect(() => boletoGanador({ numero: '5427' }, t(100000))).toThrow();
  });

  it('explica el ganador con la regla de últimas cifras', () => {
    expect(explicarGanador({ numero: '5427' }, t(1000))).toBe('Las últimas tres cifras del número 5427: 0427.');
    expect(explicarGanador({ numero: '5427' }, t(10000))).toBe('Las cuatro cifras del número 5427: 5427.');
  });

  it('texto de ayuda según la regla', () => {
    expect(textoAyudaSorteo(t(1000), 'medellin', '15/01/2027')).toBe(
      'El ganador es el boleto cuyas últimas tres cifras coinciden con las del premio mayor de la Lotería de Medellín del 15/01/2027.',
    );
    expect(textoAyudaSorteo(t(10000), 'medellin', '15/01/2027')).toBe(
      'El ganador es el boleto cuyas cuatro cifras coinciden con las del premio mayor de la Lotería de Medellín del 15/01/2027.',
    );
    expect(textoAyudaSorteo(t(100000), 'medellin', '29/01/2027')).toBe(
      'El ganador es el boleto que forman la última cifra de la serie y las cuatro cifras del número del premio mayor de la Lotería de Medellín del 29/01/2027.',
    );
  });

  it('cifras de los boletos: mínimo cuatro, más si el tamaño lo pide', () => {
    expect(cifrasBoleto(100)).toBe(4);
    expect(cifrasBoleto(10000)).toBe(4);
    expect(cifrasBoleto(100000)).toBe(5);
    expect(cifrasBoleto(1000000)).toBe(6);
  });

  it('valida la cantidad contra el catálogo', () => {
    expect(validarCantidadBoletos(1000, REGLAS, false)).toBeNull();
    expect(validarCantidadBoletos(500, REGLAS, false)).toBe('Elige una de las cantidades disponibles.');
    expect(validarCantidadBoletos(100000, REGLAS, false)).toBe(NOTA_POR_VALIDAR);
    expect(validarCantidadBoletos(100000, REGLAS, true)).toBeNull();
    expect(NOTA_POR_VALIDAR).toBe('Tamaño en validación con el operador. Por ahora solo en ensayo.');
  });

  it('las ventas cierran tres horas antes: 20:00', () => {
    expect(horaCierreVentas('23:00', REGLAS.horasCierreAntesDelSorteo)).toBe('20:00');
  });
});

describe('cupo mensual', () => {
  it('noviembre con una rifa: le queda 1', () => {
    expect(calcularCupo(['2026-11-10'], HOY, 2)).toEqual({ usadas: 1, maximo: 2, restantes: 1 });
  });
  it('sin cupo: podrá crear otra desde el 01/12/2026', () => {
    expect(calcularCupo(['2026-11-10', '2026-11-24'], HOY, 2)).toEqual({ usadas: 2, maximo: 2, restantes: 0, proximaFecha: '2026-12-01' });
    expect(calcularCupo(['2026-12-02', '2026-12-09'], '2026-12-20', 2).proximaFecha).toBe('2027-01-01');
  });
});

describe('mapa de números de la moto', () => {
  it('640 vendidos, 18 reservados, 342 disponibles; el 0427 está vendido', () => {
    const m = mapaMoto();
    expect(m).toHaveLength(1000);
    expect(m.filter((e) => e === 'Vendido')).toHaveLength(640);
    expect(m.filter((e) => e === 'Reservado')).toHaveLength(18);
    expect(m.filter((e) => e === 'Disponible')).toHaveLength(342);
    expect(m[427]).toBe('Vendido');
  });
});

describe('validaciones', () => {
  it('correo, celular, código y NIT', () => {
    expect(validarCorreo('rifas@motos.co')).toBeNull();
    expect(validarCorreo('rifas.motos.co')).not.toBeNull();
    expect(validarCelular('300 123 4567')).toBeNull();
    expect(validarCelular('2001234567')).not.toBeNull();
    expect(validarCodigo('123456')).toBeNull();
    expect(validarCodigo('12345')).not.toBeNull();
    expect(validarNit('900.000.000-0')).toBeNull();
    expect(validarNit('900000000')).not.toBeNull();
  });

  it('la cuenta va a nombre del rifador, sin importar tildes ni mayúsculas', () => {
    expect(validarTitular('MOTOS DEL VALLE S.A.S.', 'Motos del Valle S.A.S.')).toBeNull();
    expect(validarTitular('Andrés Gómez', 'Motos del Valle S.A.S.')).toBe('La cuenta debe estar a tu nombre.');
  });

  it('premio mínimo (30 %) como error de formulario', () => {
    expect(validarPremioMinimo(1000, 80_000, 32_000_000, REGLAS)).toBeNull();
    expect(validarPremioMinimo(1000, 120_000, 32_000_000, REGLAS)).toContain('$\u00a036.000.000');
  });
});

describe('chat: teléfonos y enlaces de pago se ocultan', () => {
  it('oculta un celular', () => {
    const r = ocultarContactos('Escríbeme al 300 123 4567 y cuadramos');
    expect(r.texto).toBe('Escríbeme al •••• y cuadramos');
    expect(r.avisos).toEqual(['telefono']);
  });

  it('oculta un enlace de pago', () => {
    const r = ocultarContactos('Paga aquí: pagos.ejemplo.co/mt03');
    expect(r.texto).toBe('Paga aquí: ••••');
    expect(r.avisos).toEqual(['enlace-pago']);
    expect(AVISOS_CHAT['enlace-pago']).toBe('Ocultamos un enlace de pago. Los boletos solo se pagan dentro de Clover.');
  });

  it('respeta montos, boletos, fechas y enlaces de Clover', () => {
    const texto = 'El boleto 0427 cuesta $ 80.000; el adelanto fue $ 18.240.000 y el premio 32.000.000. Sorteo 15/01/2027. Mira goclover.app/r/moto-mt03';
    const r = ocultarContactos(texto);
    expect(r.texto).toBe(texto);
    expect(r.avisos).toEqual([]);
  });
});
