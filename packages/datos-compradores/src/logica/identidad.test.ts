import { describe, expect, it } from 'vitest';
import { errorApi, repoDePrueba } from '../api/prueba-servidor';
import { falloDeFoto } from './identidad';

const prueba = { id: 'p1', estado: 'abierta', pasos: ['frente', 'izquierda'], hechos: 0, siguiente: 'frente', selfie_ref: null, vence_en: '2026-12-28T10:00:00-05:00' };

describe('cada foto se revisa apenas se toma', () => {
  it('sube la foto, la manda a revisar y devuelve su referencia', async () => {
    const { repo, llamadas } = repoDePrueba({
      'POST /archivos': { cuerpo: { referencia: 'ARC-1' } },
      'POST /identidad/documento/lado': { cuerpo: { archivo: 'ARC-1', lado: 'frente' } },
    });
    expect(await repo.revisarCedula('frente', new Blob(['x'], { type: 'image/jpeg' }), 'registro')).toBe('ARC-1');
    expect(llamadas.at(-1)?.cuerpo).toEqual({ archivo: 'ARC-1', lado: 'frente' });
  });

  it('si no sirve, dice el título y qué hacer', async () => {
    const { repo } = repoDePrueba({
      'POST /archivos': { cuerpo: { referencia: 'ARC-1' } },
      'POST /identidad/documento/lado': {
        estado: 422,
        cuerpo: errorApi('DOCUMENTO_NO_SIRVE', 'No vemos una cédula. Pon tu cédula dentro del marco.', { motivo: 'no_es_cedula', titulo: 'No vemos una cédula', lado: 'frente' }),
      },
    });
    const e = await repo.revisarCedula('frente', new Blob(['x'], { type: 'image/jpeg' }), 'identidad').catch((x: unknown) => x);
    expect(falloDeFoto(e)).toEqual({ motivo: 'no_es_cedula', titulo: 'No vemos una cédula', texto: 'Pon tu cédula dentro del marco.', lado: 'frente' });
  });

  it('la prueba de vida que ya se cerró se empieza de nuevo', async () => {
    const { repo } = repoDePrueba({
      'POST /identidad/rostro': { cuerpo: prueba },
      'POST /archivos': { cuerpo: { referencia: 'ARC-2' } },
      'POST /identidad/rostro/p1/pasos': { estado: 409, cuerpo: errorApi('PRUEBA_CERRADA', 'Se acabó el tiempo. Empieza de nuevo.') },
    });
    expect(await repo.empezarPruebaVida()).toMatchObject({ id: 'p1', pasos: ['frente', 'izquierda'], siguiente: 'frente', selfie: null });
    const e = await repo.pasoPruebaVida('p1', 'frente', new Blob(['x'], { type: 'image/jpeg' })).catch((x: unknown) => x);
    expect(falloDeFoto(e).reinicia).toBe(true);
  });

  it('si la foto ya le había llegado, dice en qué paso va; y la selfie terminada se puede pedir', async () => {
    const { repo } = repoDePrueba({
      'POST /archivos': { cuerpo: { referencia: 'ARC-2' } },
      'POST /identidad/rostro/p1/pasos': { estado: 409, cuerpo: errorApi('PASO_EQUIVOCADO', 'Ese no es el paso que sigue.', { siguiente: 'izquierda' }) },
      'GET /identidad/avance': { cuerpo: { frente: null, reverso: null, selfie: 'ARC-S' } },
    });
    const e = await repo.pasoPruebaVida('p1', 'frente', new Blob(['x'], { type: 'image/jpeg' })).catch((x: unknown) => x);
    expect(falloDeFoto(e)).toMatchObject({ siguiente: 'izquierda', reinicia: true });
    expect(await repo.selfieHecha()).toBe('ARC-S');
  });

  it('sin conexión no le echa la culpa a la foto', () => {
    expect(falloDeFoto(new TypeError('Failed to fetch')).motivo).toBe('conexion');
  });
});
