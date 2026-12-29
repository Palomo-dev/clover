/** Cuenta con código, respaldo de entrega, lugar de venta, compra mínima y combos, en el ejemplo y contra la API. */
import { describe, expect, it } from 'vitest';
import { crearRepositorioApi } from './api';
import { crearRepositorioEjemplo } from './ejemplo';
import { enumerar, nombrePropio, quienAutoriza, quienesCompran, textoLugar } from './lugar';
import type { DatosCuenta } from './repositorio';

function api(rutas: Record<string, unknown>) {
  const pedidas: { clave: string; json: unknown }[] = [];
  const falsa = (async (entrada: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(entrada));
    const clave = `${(init?.method ?? 'GET').toUpperCase()} ${url.pathname}${url.search}`;
    pedidas.push({ clave, json: typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined });
    const r = rutas[clave];
    return r instanceof Response ? r.clone() : r === undefined ? Response.json({ error: { codigo: 'NO_GRABADA', mensaje: clave } }, { status: 404 }) : Response.json(r);
  }) as typeof fetch;
  return { repo: crearRepositorioApi({ baseUrl: 'http://api.prueba', fetch: falsa, token: () => 'token', guardarToken: () => undefined }), pedidas };
}
const falla = (estado: number, codigo: string, mensaje: string, detalles: Record<string, unknown> = {}) => Response.json({ error: { codigo, mensaje, detalles } }, { status: estado });

const CUENTA: DatosCuenta = { banco: 'Banco Ejemplo', tipo: 'Ahorros', titular: 'Motos del Valle S.A.S.', documentoTitular: '900.000.000-0', numero: '0011 2233 44', certificacion: 'ARC-1' };
const completo = (cincoGarantias = false) => crearRepositorioEjemplo({ completo: true, cincoGarantias });

describe('cuenta bancaria con código', () => {
  it('sin código no se guarda; con el código, los pagos esperan 7 días', async () => {
    const repo = completo();
    await expect(repo.guardarCuentaBancaria(CUENTA)).rejects.toMatchObject({ codigoApi: 'CODIGO_REQUERIDO' });
    const enviado = await repo.pedirCodigoCuenta(CUENTA);
    expect(enviado).toMatchObject({ cifras: 6, canal: 'correo', otrosCanales: ['celular'] });
    const c = await repo.guardarCuentaBancaria({ ...CUENTA, codigo: '482913' });
    expect(c).toMatchObject({ terminaEn: '3344', pagosSolosDesde: '2026-12-07T09:41:00-05:00' });
    expect(c.esperaTexto).toContain('07/12/2026');
  });

  it('el código va atado a los datos: si cambian, hay que pedir otro', async () => {
    const repo = completo();
    await repo.pedirCodigoCuenta(CUENTA);
    await expect(repo.guardarCuentaBancaria({ ...CUENTA, tipo: 'Corriente', codigo: '482913' })).rejects.toMatchObject({ codigoApi: 'CODIGO_DE_OTROS_DATOS' });
  });

  it('a los tres intentos se agota, y con uno nuevo se puede', async () => {
    const repo = completo();
    await repo.pedirCodigoCuenta(CUENTA);
    const malo = () => repo.guardarCuentaBancaria({ ...CUENTA, codigo: '000000' });
    await expect(malo()).rejects.toMatchObject({ codigoApi: 'CODIGO_INCORRECTO', message: 'El código no es correcto. Te quedan 2 intentos.' });
    await expect(malo()).rejects.toMatchObject({ codigoApi: 'CODIGO_INCORRECTO' });
    await expect(malo()).rejects.toMatchObject({ codigoApi: 'DEMASIADOS_INTENTOS' });
    await expect(repo.guardarCuentaBancaria({ ...CUENTA, codigo: '482913' })).rejects.toMatchObject({ codigoApi: 'DEMASIADOS_INTENTOS' });
    await repo.pedirCodigoCuenta(CUENTA, 'celular');
    expect(await repo.guardarCuentaBancaria({ ...CUENTA, codigo: '482913' })).toMatchObject({ terminaEn: '3344' });
  });

  it('en la API va a su ruta, con los mismos datos y el canal; los errores traen lo que los acompaña', async () => {
    const a = api({
      'POST /rifador/cuenta-bancaria/codigo': { canal: 'celular', destino: '*** 4567', otros_canales: ['correo'], cifras: 6, vence_en: '2026-12-25T10:10:00-05:00', reenviar_en_segundos: 60, cuenta: 'terminada en 3344' },
      'PUT /rifador/cuenta-bancaria': falla(400, 'CODIGO_INCORRECTO', 'El código no es correcto. Te quedan 2 intentos.', { intentos_restantes: 2 }),
      'POST /rifador/cuenta-bancaria/recordatorio': { enviado_a: 'la***@ejemplo.com', proximo_en: '2026-12-28T09:00:00-05:00', texto: 'Te enviamos el enlace.' },
    });
    expect(await a.repo.pedirCodigoCuenta(CUENTA, 'celular')).toMatchObject({ enviadoA: '*** 4567', canal: 'celular', otrosCanales: ['correo'], cifras: 6, segundosParaReenviar: 60 });
    await expect(a.repo.guardarCuentaBancaria({ ...CUENTA, codigo: '111111' })).rejects.toMatchObject({ codigoApi: 'CODIGO_INCORRECTO', detalles: { intentos_restantes: 2 } });
    const [pedido, guardado] = a.pedidas.map((p) => p.json as Record<string, unknown>);
    expect(guardado).toEqual({ ...pedido, canal: undefined, codigo: '111111' });
    expect(await a.repo.recordarCuentaBancaria()).toMatchObject({ enviadoA: 'la***@ejemplo.com', texto: 'Te enviamos el enlace.' });
  });
});

describe('revisar el registro antes del código', () => {
  it('manda solo lo que se puede revisar y separa lo de cada campo', async () => {
    const a = api({
      'POST /rifador/registro/validacion': {
        puede_seguir: false,
        campos: [{ campo: 'nit', codigo: 'NIT_INVALIDO', mensaje: 'Revisa el NIT.' }, { campo: 'algo_nuevo', codigo: 'X', mensaje: 'Otro.' }],
        aviso: 'Si ya tienes cuenta, el código te lleva a ella.',
      },
    });
    const persona = { razonSocial: 'Motos', nit: '900.000.000-5', representante: 'Ana', cedulaRepresentante: '1.000.000', mayorDeEdad: true, aceptaTerminos: true, autorizaDatos: true };
    const r = await a.repo.revisarRegistro({ tipoPersona: 'juridica', contacto: 'a@b.co', medio: 'correo', persona });
    expect(a.pedidas[0]?.json).toEqual({ tipo_persona: 'juridica', canal: 'correo', destino: 'a@b.co', nit: '900.000.000-5', cedula: '1.000.000' });
    expect(r.puedeSeguir).toBe(false);
    expect(r.campos.map((c) => c.campo)).toEqual(['nit', 'datos']);
  });
});

describe('respaldo de entrega', () => {
  const enviada = async (valor: number) => {
    const repo = completo();
    await repo.guardarBorrador({ id: 'BR-9', paso: 6, premio: { nombre: 'Moto', valor }, boletos: 1000, precio: 80_000, loteria: 'medellin', fechaSorteo: '2027-01-15', evidencias: [], actualizado: '' });
    const { rifa, pago } = await repo.pagarYEnviar('BR-9');
    return { repo, rifa, pago };
  };

  it('se envía sin pago, y no se publica sin la firma', async () => {
    const { repo, rifa, pago } = await enviada(32_000_000);
    expect(pago).toMatchObject({ aprobado: true, sinPago: true });
    await expect(repo.publicarRifa(rifa.id)).rejects.toMatchObject({ codigoApi: 'RESPALDO_SIN_FIRMAR' });
    expect((await repo.pedirCodigoRespaldo(rifa.id)).cifras).toBe(4);
    await expect(repo.firmarRespaldo(rifa.id, '0000')).rejects.toMatchObject({ codigoApi: 'CODIGO_INCORRECTO', detalles: { quedan: 4 } });
    expect(await repo.firmarRespaldo(rifa.id, '4829')).toMatchObject({ estado: 'firmado', cumple: 'respaldo', puedeFirmar: false });
    expect((await repo.publicarRifa(rifa.id)).estado).toBe('En venta');
    expect((await repo.obtenerRespaldo(rifa.id))?.estado).toBe('activo');
  });

  it('un premio que pasa el tope pide póliza o una persona', async () => {
    const { repo, rifa } = await enviada(60_000_000);
    const r = await repo.obtenerRespaldo(rifa.id);
    expect(r).toMatchObject({ topeSuperado: true, puedeFirmar: false, puedePedirTope: true });
    expect(r?.aviso).toContain('No es un seguro ni una póliza');
    await expect(repo.publicarRifa(rifa.id)).rejects.toMatchObject({ codigoApi: 'RESPALDO_SUPERA_TOPE' });
    const poliza = { aseguradora: 'Aseguradora', numero: '1', valorAsegurado: 50_000_000, vigenteHasta: '2027-05-15', documentoRef: 'ARC-9' };
    await expect(repo.subirPolizaRespaldo(rifa.id, poliza)).rejects.toMatchObject({ codigoApi: 'POLIZA_NO_CUBRE_PREMIO' });
    expect((await repo.subirPolizaRespaldo(rifa.id, { ...poliza, valorAsegurado: 60_000_000 })).poliza?.estado).toBe('En revisión');
    expect(await repo.pedirTopeRespaldo(rifa.id)).toMatchObject({ puedePedirTope: false });
  });

  it('una rifa autorizada no lleva respaldo', async () => {
    expect(await completo(true).obtenerRespaldo('RF-00142')).toBeNull();
  });
});

describe('dónde se vende', () => {
  it('los nombres oficiales, en frase normal', () => {
    expect(['SAN JOSÉ DE CÚCUTA', 'BOGOTÁ, D.C.', 'Medellín'].map(nombrePropio)).toEqual(['San José de Cúcuta', 'Bogotá, D.C.', 'Medellín']);
    expect(enumerar(['A', 'B', 'C', 'D'])).toBe('A, B, C y 1 más');
  });

  it('el texto, quiénes compran y a quién le toca', () => {
    const uno = { tipo: 'municipio' as const, codigos: ['05001'], lugares: [{ codigo: '05001', nombre: 'Medellín', departamento: 'Antioquia' }] };
    expect([textoLugar(uno), quienesCompran(uno), quienAutoriza(uno)]).toEqual(['Medellín (Antioquia)', 'Quienes estén en Medellín', 'la Alcaldía de Medellín']);
    expect([textoLugar(undefined), quienesCompran(undefined), quienAutoriza(undefined)]).toEqual(['Todo el país', 'Quienes estén en Colombia', 'Coljuegos']);
  });

  it('Bogotá tiene su propia autoridad, y sumarla a otros municipios cambia a quién le toca', () => {
    const lugar = (tipo: 'municipio' | 'departamento', ...codigos: string[]) => ({
      tipo, codigos, lugares: codigos.map((codigo) => ({ codigo, nombre: `M${codigo}`, departamento: `D${codigo.slice(0, 2)}` })),
    });
    expect([
      lugar('municipio', '11001'), lugar('departamento', '11'), lugar('municipio', '05001', '11001'), lugar('municipio', '05001', '05266'),
      lugar('municipio', '05001', '05266', '11001'), lugar('departamento', '05', '11'), lugar('municipio', '05001', '76001'), lugar('departamento', '05'),
    ].map(quienAutoriza)).toEqual([
      'la Lotería de Bogotá', 'la Lotería de Bogotá', 'la entidad de juegos de D05', 'la entidad de juegos de D05', 'Coljuegos', 'Coljuegos', 'Coljuegos', 'la entidad de juegos de D05',
    ]);
    expect(quienAutoriza({ ...lugar('municipio', '05001'), autoriza: 'la Lotería de Bogotá' })).toBe('la Lotería de Bogotá');
  });

  it('busca sin tildes y distingue los que se llaman igual por su departamento', async () => {
    const repo = completo();
    expect((await repo.buscarMunicipios('medellin'))[0]).toMatchObject({ codigo: '05001', departamento: 'Antioquia' });
    expect(new Set((await repo.buscarMunicipios('san pedro')).map((m) => m.departamento)).size).toBeGreaterThan(2);
    expect((await repo.buscarMunicipios('', '05')).every((m) => m.departamentoCodigo === '05')).toBe(true);
    expect(await repo.listarDepartamentos()).toHaveLength(33);
  });
});

describe('compra mínima', () => {
  it('en venta solo baja', async () => {
    const repo = completo();
    await expect(repo.bajarCompraMinima('RF-00150', 10)).rejects.toMatchObject({ codigoApi: 'COMPRA_MINIMA_SOLO_BAJA' });
    expect((await repo.bajarCompraMinima('RF-00150', 2)).compraMinima).toMatchObject({ cantidad: 2, pagoMinimo: 4_000 });
    await expect(repo.bajarCompraMinima('RF-00150', 5)).rejects.toMatchObject({ codigoApi: 'COMPRA_MINIMA_SOLO_BAJA' });
  });
});

describe('combos', () => {
  const borrador = { id: 'BR-COMBO', paso: 1, premio: {}, evidencias: [], actualizado: '', boletos: 10_000, precio: 50_000 };

  it('se nombra solo, suma, y si se cambia el nombre se respeta', async () => {
    const repo = completo(true);
    const b = await repo.guardarBorrador(borrador);
    expect(b.combo).toMatchObject({ nombre: 'Combo: apartamento, carro y moto', suma: 220_000_000, arreglos: [], listosTexto: '2 de 3 premios con todo listo' });
    expect(b.combo?.premios.map((p) => p.detalle)).toEqual(['48 m² · 2 habitaciones', 'Nuevo, con matrícula y SOAT', 'Nueva, con matrícula y SOAT']);
    const c = await repo.guardarBorrador({ ...b, premio: { ...b.premio, nombre: 'El combo de Bello' } });
    expect(c.combo?.nombre).toBe('El combo de Bello');
  });

  it('cuando los premios no alcanzan dice cómo arreglarlo', async () => {
    const b = await completo(true).guardarBorrador({ ...borrador, precio: 80_000 });
    expect(b.combo?.arreglos.map((a) => [a.clave, a.valor])).toEqual([['bajar_precio', 73_300], ['agregar_premio', 20_000_000], ['menos_boletos', 1000]]);
  });

  it('no cabe un sexto premio, y con varios no vuelve a ser de uno', async () => {
    const repo = completo(true);
    await expect(repo.agregarPremio('BR-COMBO-cinco', { nombre: 'Otro' })).rejects.toMatchObject({ codigoApi: 'COMBO_LLENO' });
    await expect(repo.cambiarModoPremio('BR-COMBO', false)).rejects.toMatchObject({ codigoApi: 'COMBO_CON_VARIOS_PREMIOS' });
  });

  it('cada premio se entrega por aparte y la vivienda sigue sus pasos en orden', async () => {
    const repo = completo(true);
    const e = await repo.obtenerEntrega('RF-00190');
    expect(e?.combo).toMatchObject({ total: 3, entregados: 1, texto: 'Ya entregaste 1 de 3' });
    expect(e?.premio?.nombre).toBe('Renault Kwid 2027');
    await expect(repo.guardarPasoVivienda('RF-00190', 'certificado', { fecha: '2027-04-20', archivoRef: 'ARC-1' }, 'PR-APTO')).rejects.toMatchObject({ codigoApi: 'TRAMITE_FUERA_DE_ORDEN' });
    const v = await repo.guardarPasoVivienda('RF-00190', 'escritura', { fecha: '2027-04-08', archivoRef: 'ARC-1', numero: '0000' }, 'PR-APTO');
    expect(v.vivienda?.pasos.find((p) => p.estado === 'actual')?.codigo).toBe('registro');
    expect((await repo.obtenerLiquidacion('RF-00190'))?.combo).toMatchObject({ entregados: 1, total: 3 });
  });
});
