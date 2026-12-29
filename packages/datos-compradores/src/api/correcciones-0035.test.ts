/** Lo que el servidor resolvió con la migración 0035: recordatorio, fotos, dirección y PEP, resultados de la lotería. */
import { describe, expect, it } from 'vitest';
import type * as C from './contrato';
import * as M from './mapeo';
import * as MT from './mapeo-transparencia';
import { errorApi, repoDePrueba } from './prueba-servidor';
import type { ErrorDatos } from '../repositorio';
import { fecha } from '../logica/formato';

const recordatorio = (activo: boolean) => ({
  rifa_codigo: 'RF-1',
  activo,
  fecha_sorteo: '2027-01-15T23:00:00-05:00',
  avisa_en: activo ? '2027-01-14T09:00:00-05:00' : null,
  texto: activo ? 'Te avisamos el 14/01/2027 a las 09:00.' : null,
});
const errorDe = async (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e as ErrorDatos);

describe('recordar un sorteo', () => {
  it('activa con PUT y quita con DELETE', async () => {
    const { repo, llamadas } = repoDePrueba({
      'PUT /rifas/RF-1/recordatorio': { cuerpo: recordatorio(true) },
      'DELETE /rifas/RF-1/recordatorio': { cuerpo: recordatorio(false) },
    });
    expect(await repo.recordarSorteo('RF-1', true)).toEqual({ activo: true, avisaEn: '2027-01-14T09:00:00-05:00', texto: 'Te avisamos el 14/01/2027 a las 09:00.' });
    expect(await repo.recordarSorteo('RF-1', false)).toEqual({ activo: false });
    expect(llamadas.map((l) => l.metodo)).toEqual(['PUT', 'DELETE']);
  });

  it.each(['SORTEO_YA_PASO', 'SORTEO_MUY_CERCA'])('%s se dice con el mensaje del servidor', async (codigo) => {
    const { repo } = repoDePrueba({ 'PUT /rifas/RF-1/recordatorio': { estado: 409, cuerpo: errorApi(codigo, 'Ya no alcanza.') } });
    expect(await errorDe(repo.recordarSorteo('RF-1', true))).toMatchObject({ codigo: 'paso_no_disponible', message: 'Ya no alcanza.' });
  });

  it('sin sesión no se llama al servidor', async () => {
    const { repo, llamadas } = repoDePrueba({}, { sinSesion: true });
    expect((await errorDe(repo.recordarSorteo('RF-1', true)))?.codigo).toBe('sin_sesion');
    expect(llamadas).toHaveLength(0);
  });
});

describe('fotos, enlaces y verificador', () => {
  it('cada premio usa las rutas que llegan; sin fotos no se inventa ninguna', () => {
    const premio = { id: 'p1', orden: 1, nombre: 'Moto', valor: 1, fotos: ['a.jpg', 'b.jpg'], fotos_url: ['/rifas/RF-1/premios/1/fotos/1', '/rifas/RF-1/premios/1/fotos/2'], portada_url: '/rifas/RF-1/premios/1/fotos/1' };
    expect(M.premiosDe([premio], 'http://api')[0]).toMatchObject({ portada: 'http://api/rifas/RF-1/premios/1/fotos/1', fotos: ['http://api/rifas/RF-1/premios/1/fotos/1', 'http://api/rifas/RF-1/premios/1/fotos/2'] });
    const sin = M.premiosDe([{ ...premio, fotos: [], fotos_url: [], portada_url: null }], 'http://api')[0];
    expect(sin?.portada).toBeUndefined();
    expect(sin?.fotos).toBeUndefined();
  });

  it('la página de la lotería sale solo si se conoce', () => {
    const con = (resultados_url: string | null) => MT.sorteoDe({ rifa: {}, regla: {}, loteria: { loteria: 'Medellín', resultados_url } }).conLoteria?.enlaceResultados.url;
    expect(con('https://loteria.example/resultados')).toBe('https://loteria.example/resultados');
    expect(con(null) || '').toBe('');
  });

  it('«En venta» llega hecho y en curso', () => {
    expect(M.eventoDe({ clave: 'en_venta', titulo: 'En venta', texto: '', estado: 'hecho', en_curso: true })).toMatchObject({ hecho: true, enCurso: true });
  });
});

describe('registro de jugador', () => {
  const salida: C.DatosJugadorSalida = { tipo_documento: 'cedula', numero_documento: '4821', direccion: 'Calle 00 # 00-00', expuesta_politicamente: null };
  it('lee la dirección, y «no lo ha dicho» no es «no»', () => {
    expect(M.datosJugadorDe(salida, {}).direccion).toBe('Calle 00 # 00-00');
    expect(M.datosJugadorDe(salida, {})).not.toHaveProperty('expuestaPoliticamente');
    expect(M.datosJugadorDe({ ...salida, expuesta_politicamente: false }, {}).expuestaPoliticamente).toBe(false);
  });
  it('los manda al guardar; lo que no se ha dicho no se manda', () => {
    const datos = M.datosJugadorDe(salida, {});
    expect(M.datosJugadorApi(datos)).toMatchObject({ direccion: 'Calle 00 # 00-00' });
    expect(M.datosJugadorApi(datos)).not.toHaveProperty('expuesta_politicamente');
    expect(M.datosJugadorApi({ ...datos, expuestaPoliticamente: true })).toMatchObject({ expuesta_politicamente: true });
  });
});

describe('dónde se vende: el error trae el lugar', () => {
  const lugar = { tipo: 'municipio', codigos: ['76001'], lugares: [{ codigo: '76001', nombre: 'Cali', departamento: 'Valle del Cauca' }], texto: 'Solo en Cali' };
  it('fuera del lugar de venta: dice dónde se vende y dónde está la persona', async () => {
    const { repo } = repoDePrueba({
      'POST /rifas/RF-1/reservas': { estado: 403, cuerpo: errorApi('FUERA_DEL_LUGAR_DE_VENTA', 'Esta rifa solo se vende en Cali.', { lugar, tu_lugar: { municipio: null, departamento: null, origen: 'dispositivo' } }) },
    });
    const e = await errorDe(repo.reservar('RF-1', ['0004']));
    expect(e?.codigo).toBe('fuera_de_lugar');
    expect(e?.detalle).toMatchObject({ lugar: { tipo: 'municipio', codigos: ['76001'] }, tuLugar: { origen: 'dispositivo' } });
  });
});

describe('varios boletos en una rifa que ganaste', () => {
  it('solo gana el que salió; los demás no', () => {
    const grupo = { seccion: 'realizados', estado: 'ganador', rifa: { codigo: 'RF-1', estado: 'premio_entregado' }, boletos: [] } as unknown as C.GrupoBoletos;
    const de = (ganador: boolean) => M.boletoDeLista({ id: 'b', numero: 5, numero_texto: '0005', ganador } as unknown as C.BoletoCompacto, grupo).estado;
    expect([de(true), de(false)]).toEqual(['ganador', 'no_ganador']);
  });
});

describe('citas que llegan sin hora', () => {
  it('«2027-02-02» es ese día en Colombia', () => {
    expect(fecha('2027-02-02')).toBe('02/02/2027');
    expect(fecha('2027-02-02T00:00:00-05:00')).toBe('02/02/2027');
  });
});
