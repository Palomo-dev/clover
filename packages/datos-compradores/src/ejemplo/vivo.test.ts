import { describe, expect, it } from 'vitest';
import { cuandoSale, fichaGrabacion, hora12, tituloEspera } from '../logica/vivo';
import { errorDe } from '../api/prueba-servidor';
import { crearRepositorioEjemplo } from './repositorio';

const plano = (t: string) => t.replace(/\u00A0/g, ' ');
const MOTO = 'moto-yamaha-mt03';

describe('cuándo sale', () => {
  const ahora = new Date('2027-01-05T10:00:00-05:00'); // martes
  it.each([
    ['2027-01-05T19:00:00-05:00', 'hoy a las 7:00 p. m.'],
    ['2027-01-06T09:30:00-05:00', 'mañana a las 9:30 a. m.'],
    ['2027-01-09T19:00:00-05:00', 'el sábado a las 7:00 p. m.'],
    ['2027-01-12T12:05:00-05:00', 'el 12 de enero a las 12:05 p. m.'],
  ])('%s', (f, dice) => expect(plano(cuandoSale(f, ahora))).toBe(dice));
  it('medianoche son las 12, y una hora que ya pasó no se promete', () => {
    expect(plano(hora12('2027-01-06T00:15:00-05:00'))).toBe('12:15 a. m.');
    expect(tituloEspera('2027-01-05T09:59:00-05:00', ahora)).toBe('Ya casi sale en vivo');
  });
  it('la grabación dice el día y cuánto dura', () => {
    expect(fichaGrabacion('2027-01-02T19:00:00-05:00', 2280)).toBe('2 de enero · 38 minutos');
    expect(fichaGrabacion('2027-01-02T19:00:00-05:00')).toBe('2 de enero');
  });
});

describe('en vivo de ejemplo', () => {
  it('lo que se comenta sale en el pulso y el me gusta cuenta una vez', async () => {
    const repo = crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: true });
    const { id } = await repo.comentarEnVivo(MOTO, ' Hola ');
    expect(await repo.meGustaEnVivo(MOTO)).toBe(843);
    expect(await repo.meGustaEnVivo(MOTO)).toBe(843);
    const p = await repo.pulsoEnVivo(MOTO);
    expect(p.enVivo && p.comentarios.at(-1)).toMatchObject({ id, texto: 'Hola' });
    expect((await errorDe(repo.comentarEnVivo(MOTO, 'x'.repeat(201)))).message).toContain('200');
  });
  it('la lista dice si ya pidió que se lo recuerden, solo con cuenta', async () => {
    const vivo = { escenas: { [MOTO]: 'programado' as const } };
    const repo = crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: true, vivo });
    expect((await repo.enVivos()).proximos[0]?.recordar).toBe(false);
    await repo.recordarEnVivo(MOTO, true);
    expect((await repo.enVivos()).proximos[0]?.recordar).toBe(true);
    expect((await crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: false, vivo }).enVivos()).proximos[0]).not.toHaveProperty('recordar');
  });
  it('cada escena responde lo suyo', async () => {
    const con = (e: 'programado' | 'terminado' | 'cortado' | 'nada') => crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: true, vivo: { escenas: { [MOTO]: e } } });
    expect((await con('programado').enVivo(MOTO)).programadoPara).toBeTruthy();
    expect((await con('cortado').enVivo(MOTO)).ahora).toEqual({ enVivo: false, estado: 'cortado' });
    expect((await errorDe(con('terminado').comentarEnVivo(MOTO, 'hola'))).codigo).toBe('paso_no_disponible');
    const sin = crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: false });
    expect((await sin.enVivo(MOTO)).mio).toBeUndefined();
    expect((await errorDe(sin.meGustaEnVivo(MOTO))).codigo).toBe('sin_sesion');
  });
});
