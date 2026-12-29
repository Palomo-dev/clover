/** Reclamos a soporte (C16) contra la API: abrir con soportes, conversar y cerrar. */
import { describe, expect, it } from 'vitest';
import { repoDePrueba } from './prueba-servidor';
import { HILO, RECLAMO } from './reclamos-api.test-datos';

const UNO = '/cuenta/reclamos/REC-2026-0101';

function conReclamos() {
  return repoDePrueba({
    'POST /archivos': { estado: 201, cuerpo: { referencia: 'ARC-0000077' } },
    'POST /cuenta/reclamos': { estado: 201, cuerpo: { ...RECLAMO, mensajes: HILO.slice(0, 1) } },
    [`GET ${UNO}`]: { cuerpo: { ...RECLAMO, mensajes: HILO } },
    [`POST ${UNO}/mensajes`]: (l) => ({
      estado: 201,
      cuerpo: { ...RECLAMO, mensajes: [...HILO, { ...HILO[0], id: 'm3', texto: (l.cuerpo as { texto: string }).texto, adjuntos: [] }] },
    }),
    [`POST ${UNO}/cierre`]: { cuerpo: { ...RECLAMO, estado: 'retirado', abierto: false, cerrado_en: '2026-12-02T09:00:00-05:00', mensajes: HILO } },
  });
}

describe('reclamos a soporte (C16)', () => {
  it('abre un reclamo con sus soportes, le agrega información y lo cierra', async () => {
    const { repo, llamadas } = conReclamos();
    const foto = new File(['x'], 'golpe.jpg', { type: 'image/jpeg' });
    expect(await repo.abrirReclamo('Entrega del premio', 'La nevera llegó con un golpe en la puerta.', 'RF-00142', [foto])).toEqual({ id: 'REC-2026-0101' });
    const abierto = llamadas.at(-1);
    expect(llamadas.at(-2)?.ruta).toBe('/archivos');
    expect(abierto?.cuerpo).toEqual({
      tipo: 'entrega',
      descripcion: 'La nevera llegó con un golpe en la puerta.',
      rifa_codigo: 'RF-00142',
      adjuntos: ['ARC-0000077'],
    });
    await repo.abrirReclamo('Un rifador', 'No me responde hace dos semanas por el chat.');
    expect(llamadas.at(-1)?.cuerpo).toEqual({ tipo: 'otro', asunto: 'Un rifador', descripcion: 'No me responde hace dos semanas por el chat.' });

    const d = await repo.reclamoCuenta('REC-2026-0101');
    expect(d).toMatchObject({ estado: 'respondido', rifaId: 'RF-00142', detalle: HILO[0]?.texto });
    expect(d.mensajes.map((m) => [m.autor, m.adjuntos])).toEqual([['yo', 1], ['soporte', undefined]]);
    expect((await repo.escribirEnReclamo('REC-2026-0101', ' Aquí va la factura. ')).mensajes).toHaveLength(3);
    expect(llamadas.at(-1)?.cuerpo).toEqual({ texto: 'Aquí va la factura.' });
    expect(await repo.cerrarReclamo('REC-2026-0101')).toMatchObject({ estado: 'cerrado', cerradoEn: '2026-12-02T09:00:00-05:00' });
  });

  it('si un soporte no sube, el reclamo no se abre', async () => {
    const { repo, llamadas } = conReclamos();
    await expect(repo.abrirReclamo('Mi boleto', 'No me llegó el correo con mi boleto.', undefined, ['solo-el-nombre.jpg'])).rejects.toThrow('Vuelve a elegir el archivo');
    expect(llamadas.some((l) => l.ruta === '/cuenta/reclamos')).toBe(false);
  });
});
