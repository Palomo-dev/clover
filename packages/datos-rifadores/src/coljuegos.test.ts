/**
 * Cambios por Coljuegos 2025 (docs/coljuegos/PLAN.md, bloque a): cierre el día hábil anterior (A-01), sesión única
 * (A-06), documentos solo en PDF (A-13), gastos de administración y timbre (A-21) y plazos desde `GET /parametros`.
 */
import { describe, expect, it, vi } from 'vitest';
import { REGLAS, cierreEjemplo, RIFA_MOTO } from './ejemplo/datos';
import { crearRepositorioEjemplo } from './ejemplo/repositorio-ejemplo';
import { simular } from './simulador';
import { textoArchivosPermitidos, validarArchivo } from './validaciones';
import { crearRepositorioApi, reglasDesdeParametros, SESION_REEMPLAZADA } from './api/repositorio-api';

const moto = { boletos: 1000, precio: 80_000, valorPremio: 32_000_000 };

describe('A-21 · gastos de administración y timbre en el simulador', () => {
  it('sin los parámetros, el simulador da lo mismo que antes (y que POST /simulaciones)', () => {
    const r = simular({ ...moto, porcentajes: REGLAS.porcentajes });
    expect(r.adelanto).toEqual({ derechos: 11_200_000, comision: 6_400_000, poliza: 640_000, total: 18_240_000 });
    expect(r.siVendeTodo.cargosAjustados).toBeUndefined();
    expect(r.siVendeTodo.teQuedan).toBe(59_440_000);
  });

  it('con gastos de administración (1 % de los derechos) y timbre bajo el umbral', () => {
    const porcentajes = { ...REGLAS.porcentajes, gastosAdministracion: { valor: 1, origen: 'ley' as const }, timbre: { valor: 1, origen: 'ley' as const, umbral: 6000 * 49_799 } };
    const r = simular({ ...moto, porcentajes });
    expect(r.adelanto.gastosAdministracion).toBe(112_000);
    expect(r.adelanto.timbre).toBe(0);
    expect(r.adelanto.total).toBe(18_352_000);
    // Vendiendo todo, los derechos no cambian: no se devuelve nada de los cargos.
    expect(r.siVendeTodo.devolucionCargos).toBe(0);
    expect(r.siVendeTodo.teQuedan).toBe(59_440_000 - 112_000);
    // Al 60 %, los cargos siguen a los derechos de lo vendido.
    expect(r.siVende60.cargosAjustados?.gastosAdministracion).toBe(67_200);
    expect(r.siVende60.devolucionCargos).toBe(112_000 - 67_200);
  });

  it('el timbre se cobra cuando los derechos pasan el umbral', () => {
    const porcentajes = { ...REGLAS.porcentajes, timbre: { valor: 1, origen: 'ley' as const, umbral: 10_000_000 } };
    expect(simular({ ...moto, porcentajes }).adelanto.timbre).toBe(112_000);
  });

  it('se leen de /parametros solo si la API los publica (el timbre necesita umbral y UVT)', () => {
    const base = [{ clave: 'derechos_explotacion_pb', valor: 1400, unidad: 'pb', fuente: 'ley' }];
    expect(reglasDesdeParametros(base, REGLAS).porcentajes.gastosAdministracion).toBeUndefined();
    const con = [
      ...base,
      { clave: 'gastos_administracion_pb', valor: 100, unidad: 'pb', fuente: 'ley' },
      { clave: 'timbre_pb', valor: 100, unidad: 'pb', fuente: 'ley' },
      { clave: 'timbre_umbral_uvt', valor: 6000, unidad: 'uvt', fuente: 'ley' },
      { clave: 'uvt_valor', valor: { '2026': 49_799, '2027': 52_000 }, unidad: 'pesos', fuente: 'supuesto' },
    ];
    const p = reglasDesdeParametros(con, REGLAS).porcentajes;
    expect(p.gastosAdministracion).toEqual({ valor: 1, origen: 'ley' });
    expect(p.timbre).toEqual({ valor: 1, origen: 'ley', umbral: 312_000_000 });
  });
});

describe('plazos y reglas desde /parametros (ninguno escrito a mano)', () => {
  it('cierre, reclamo, reserva, entrega y verificación', () => {
    const lista = [
      { clave: 'cierre_ventas_regla', valor: 'dia_habil_anterior', unidad: '', fuente: 'ley' },
      { clave: 'plazo_reclamo_premio_meses', valor: 12, unidad: 'meses', fuente: 'ley' },
      { clave: 'reserva_minutos', valor: 10, unidad: 'minutos', fuente: 'ley' },
      { clave: 'plazo_entrega_dias', valor: 30, unidad: 'días', fuente: 'supuesto' },
      { clave: 'verificacion_dias_habiles', valor: 2, unidad: 'días hábiles', fuente: 'supuesto' },
      { clave: 'verificacion_hora_limite', valor: '18:00', unidad: 'hora', fuente: 'supuesto' },
    ];
    const r = reglasDesdeParametros(lista, { ...REGLAS, cierreVentas: undefined, plazoReclamoPremio: undefined } as typeof REGLAS);
    expect(r.cierreVentas).toEqual({ regla: 'dia_habil_anterior', origen: 'ley' });
    expect(r.plazoReclamoPremio).toEqual({ meses: 12, origen: 'ley' });
    expect([r.reservaMinutos, r.plazoEntregaDias, r.verificacionDiasHabiles, r.verificacionHoraLimite]).toEqual([10, 30, 2, '18:00']);
  });

  it('con la regla vieja (3 horas) la app sabe que es «horas antes»', () => {
    const r = reglasDesdeParametros([{ clave: 'cierre_ventas_horas_antes', valor: 3, unidad: 'horas', fuente: 'supuesto' }], REGLAS);
    expect(r.cierreVentas).toEqual({ regla: 'horas_antes', origen: 'supuesto' });
  });
});

describe('A-01 · cierre de ventas el día hábil anterior (fuente de ejemplo)', () => {
  it('la rifa trae su cierre; la app no lo calcula', () => {
    expect(RIFA_MOTO.cierreVentas).toBe('2027-01-14T23:00:00-05:00');
  });
  it('sorteo un lunes: cierra el viernes; martes después de festivo: el viernes anterior', () => {
    expect(cierreEjemplo('2027-01-18', '23:00')).toBe('2027-01-15T23:00:00-05:00');
    expect(cierreEjemplo('2027-01-12', '22:30')).toBe('2027-01-08T22:30:00-05:00');
  });
  it('el borrador recibe el cierre al elegir fecha y lotería', async () => {
    const repo = crearRepositorioEjemplo();
    const b = await repo.guardarBorrador({ id: 'B-1', paso: 3, premio: {}, evidencias: [], actualizado: '', loteria: 'medellin', fechaSorteo: '2027-02-05' });
    expect(b.cierreVentas).toBe('2027-02-04T23:00:00-05:00');
  });
});

describe('A-13 · documentos solo en PDF', () => {
  it('evidencia, póliza, certificados, acta y declaración: solo PDF; fotos siguen como imagen', () => {
    expect(validarArchivo('evidencia', { nombre: 'factura.jpg', tipo: 'image/jpeg', tamano: 1000 })?.mensaje).toBe('Este archivo no es PDF. Sube un archivo PDF.');
    expect(validarArchivo('poliza', { nombre: 'poliza.pdf', tipo: 'application/pdf', tamano: 1000 })).toBeNull();
    expect(validarArchivo('declaracion_jurada', { nombre: 'd.png', tipo: 'image/png', tamano: 1000 })?.codigo).toBe('TIPO_NO_PERMITIDO');
    expect(validarArchivo('foto_premio', { nombre: 'moto.jpg', tipo: 'image/jpeg', tamano: 1000 })).toBeNull();
    expect(textoArchivosPermitidos('acta_entrega')).toBe('Solo PDF, hasta 10 MB.');
    expect(textoArchivosPermitidos('foto_premio')).toBe('JPG, PNG o WEBP, hasta 10 MB.');
  });
});

describe('A-06 · sesión única', () => {
  it('401 SESION_REEMPLAZADA: borra el token, avisa una vez y no vuelve a entrar sola', async () => {
    const pedidas: string[] = [];
    const falsa = (async (entrada: string | URL | Request, init?: RequestInit) => {
      const url = new URL(String(entrada));
      pedidas.push(`${(init?.method ?? 'GET').toUpperCase()} ${url.pathname}`);
      if (url.pathname === '/entorno') return Response.json({ es_ensayo: true, hora_servidor: '2026-12-01T10:00:00-05:00' });
      return Response.json({ error: { codigo: SESION_REEMPLAZADA, mensaje: 'Abriste Clover en otro dispositivo. Ingresa de nuevo para seguir aquí.' } }, { status: 401 });
    }) as typeof fetch;
    let token: string | null = 'viejo';
    const aviso = vi.fn();
    const repo = crearRepositorioApi({ url: 'http://api', fetch: falsa, correoEnsayo: 'a@b.co', token: () => token, guardarToken: (t) => (token = t), alSesionReemplazada: aviso });
    await expect(repo.obtenerInicio()).rejects.toMatchObject({ codigo: 'no-autorizado', codigoApi: SESION_REEMPLAZADA });
    await expect(repo.listarRifas()).rejects.toMatchObject({ codigo: 'no-autorizado' });
    expect(token).toBeNull();
    expect(aviso).toHaveBeenCalledTimes(1);
    expect(aviso.mock.calls[0]?.[0]).toMatch(/otro dispositivo/);
    // Nunca pidió un código para entrar de nuevo: se pelearía con el otro dispositivo.
    expect(pedidas.filter((p) => p.startsWith('POST /acceso'))).toEqual([]);
  });

  it('401 por sesión vencida: avisa una vez y no entra con la cuenta de ensayo', async () => {
    const pedidas: string[] = [];
    const falsa = (async (entrada: string | URL | Request, init?: RequestInit) => {
      const url = new URL(String(entrada));
      pedidas.push(`${(init?.method ?? 'GET').toUpperCase()} ${url.pathname}`);
      if (url.pathname === '/entorno') return Response.json({ es_ensayo: true, hora_servidor: '2026-12-01T10:00:00-05:00' });
      return Response.json({ error: { codigo: 'NO_AUTENTICADO', mensaje: 'Ingresa de nuevo para seguir.' } }, { status: 401 });
    }) as typeof fetch;
    let token: string | null = 'vencido';
    const aviso = vi.fn();
    const repo = crearRepositorioApi({ url: 'http://api', fetch: falsa, correoEnsayo: 'a@b.co', token: () => token, guardarToken: (t) => (token = t), alSesionVencida: aviso });
    await Promise.allSettled([repo.obtenerInicio(), repo.listarRifas()]);
    await expect(repo.obtenerRifador()).rejects.toMatchObject({ codigo: 'no-autorizado' });
    expect(token).toBeNull();
    expect(aviso).toHaveBeenCalledTimes(1);
    expect(aviso).toHaveBeenCalledWith(true);
    expect(pedidas.filter((p) => p.startsWith('POST /acceso'))).toEqual([]);
  });

  it('sin sesión en el aparato, el aviso dice que no había ninguna que cerrar', async () => {
    const falsa = (async (entrada: string | URL | Request) =>
      new URL(String(entrada)).pathname === '/entorno'
        ? Response.json({ es_ensayo: false, hora_servidor: '2026-12-01T10:00:00-05:00' })
        : Response.json({ error: { codigo: 'NO_AUTENTICADO', mensaje: 'Ingresa de nuevo para seguir.' } }, { status: 401 })) as typeof fetch;
    const aviso = vi.fn();
    const repo = crearRepositorioApi({ url: 'http://api', fetch: falsa, token: () => null, guardarToken: () => undefined, alSesionVencida: aviso });
    await Promise.allSettled([repo.obtenerInicio(), repo.listarRifas()]);
    expect(aviso.mock.calls).toEqual([[false]]);
  });
});
