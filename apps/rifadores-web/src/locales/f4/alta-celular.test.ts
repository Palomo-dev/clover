import { describe, expect, it } from 'vitest';
import { bancosQueCoinciden, cedulaEscrita, celularEscrito, celularTapado, cuentaEscrita, digitoNitBien, errorEnCelular, nitEscrito, plazoCorto } from './alta-celular';
import { inicioEnCelular, type Tarea, type VistaInicio } from './inicio-datos';

describe('Lo que se escribe en el alta, en celular', () => {
  it('separa los números como la app, también a medio escribir', () => {
    expect(celularEscrito('3000000000')).toBe('300 000 0000');
    expect(celularEscrito('30000')).toBe('300 00');
    expect(nitEscrito('9000000000')).toBe('900.000.000-0');
    expect(nitEscrito('9000')).toBe('9.000');
    expect(cedulaEscrita('1000000000')).toBe('1.000.000.000');
    expect(cuentaEscrita('000000004321')).toBe('0000 0000 4321');
  });

  it('no muestra el celular completo', () => {
    expect(celularTapado('3000001234')).toBe('+57 300 *** 1234');
  });

  it('busca bancos sin tildes y en orden', () => {
    expect(bancosQueCoinciden(['Cooperativa', 'Banco Dos', 'Banco Ágil'], 'banco a')).toEqual(['Banco Ágil']);
    expect(bancosQueCoinciden(['Cooperativa', 'Banco Dos'], '')).toEqual(['Banco Dos', 'Cooperativa']);
  });

  it('revisa el dígito del NIT y acorta el plazo', () => {
    expect(digitoNitBien('860.002.964-4')).toBe(true);
    expect(digitoNitBien('860.002.964-5')).toBe(false);
    expect(plazoCorto('2025-03-05T18:00:00-05:00')).toBe('5 mar, 18:00');
  });

  it('cambia las palabras del error, y deja igual el que no conoce', () => {
    expect(errorEnCelular('Elige el banco.')).toBe('Elige tu banco.');
    expect(errorEnCelular('Otro error.')).toBe('Otro error.');
  });
});

describe('Inicio en celular: el orden de la app', () => {
  const preguntas = { clave: 'preguntas', icono: 'preguntar', titulo: 'Responde 4 preguntas', ruta: '/preguntas', boton: 'Responder' } as const;
  const mensajes: Tarea = { clave: 'mensajes', icono: 'mensajes', titulo: '8 mensajes sin leer', detalle: 'Laura y 7 más', ruta: '/mensajes' };
  const compartir = { clave: 'compartir', icono: 'compartir', titulo: 'Comparte tu rifa', ruta: '/rifas/1', boton: 'Compartir', avanza: true } as const;
  const vista = (x: Partial<VistaInicio>) => ({ sinRifas: false, ventasHoy: { boletos: 3, recaudo: 1 }, paso: null, pendientes: [], cuentaDevuelta: false, ...x }) as unknown as VistaInicio;

  it('deja las preguntas como paso y los mensajes sin segunda línea', () => {
    const { paso, pendientes } = inicioEnCelular(vista({ paso: preguntas, pendientes: [mensajes] }));
    expect(paso?.titulo).toBe('Responde 4 preguntas');
    expect(pendientes).toEqual([{ clave: 'mensajes', icono: 'mensajes', titulo: '8 mensajes sin leer', ruta: '/mensajes' }]);
  });

  it('comparte en negro, y lo demás no se pierde', () => {
    const { paso, pendientes } = inicioEnCelular(vista({ paso: compartir, pendientes: [preguntas, mensajes] }));
    expect(paso).toMatchObject({ titulo: 'Comparte tu rifa', avanza: false });
    expect(pendientes.map((t) => t.titulo)).toEqual(['Responde 4 preguntas', '8 mensajes sin leer']);
  });

  it('si fallaron las ventas no inventa un paso', () => {
    const { paso, pendientes } = inicioEnCelular(vista({ ventasHoy: null, paso: preguntas, cuentaDevuelta: true }));
    expect(paso).toBeNull();
    expect(pendientes.map((t) => t.titulo)).toEqual(['Responde 4 preguntas', 'Corrige tu cuenta bancaria']);
  });
});
