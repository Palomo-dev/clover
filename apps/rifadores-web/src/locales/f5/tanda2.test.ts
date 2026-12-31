/** Las reglas de crear rifa de la segunda tanda: pasos, dónde se vende, compra mínima, combos, respaldo y cuentas. */
import { describe, expect, it } from 'vitest';
import { crearRepositorioEjemplo, REGLAS, type BorradorRifa, type PlanPremios, type PremioCombo, type Respaldo } from '@clover/datos-rifadores';
import { arreglosCombo, conArticulo, deEse, detalleDe, faltaEnPremio, incluyeDe, leerSitio, nombreCorto, plazosDe, textoSitio, topesCombo } from './combo';
import { datosDelPapel, resumenPapeles } from './combo-papeles';
import { claseDe, datosDeFicha, revisarPremio } from './combo-premio';
import { lineaCombo, papelObservado } from './combo-revision';
import { conPlan } from './contexto';
import { cuentasR8 } from './cuentas';
import { borradorVacio } from './ejemplo';
import { cuantosBoletos, errorMinimo, maximoMinimo, opcionesMinimo, precioTopeMinima, tablaMinimos, topesDe } from './minima';
import { avanceDeBorrador, pasoGuardado, pasosDe, recordarPaso } from './pasos';
import { eleccionDe, lugarDe } from './r8-donde';
import { loQueFalta } from './r12-datos';
import { detalleRespaldo, pendienteDe } from './respaldo';

const TOPES = { topeBoletos: 100, topePesos: 100_000 };
const plano = (t: string | undefined | null) => (t ?? '').replace(/\u00a0/g, ' ');

async function combo(id = 'BR-COMBO') {
  const repo = crearRepositorioEjemplo({ completo: true });
  const b = await repo.guardarBorrador({ ...borradorVacio(), id });
  if (!b.combo) throw new Error('sin combo');
  const de = (x: string): PremioCombo => {
    const p = b.combo?.premios.find((y) => y.id === x);
    if (!p) throw new Error(x);
    return p;
  };
  return { repo, b, plan: b.combo, apto: de('PR-APTO'), carro: de('PR-CARRO'), moto: de('PR-MOTO') };
}

describe('Pasos', () => {
  it('sin póliza son 6 y «Revisar» es el sexto; con póliza, 7', () => {
    expect(pasosDe(false).map((p) => p.nombre)).toEqual(['Premio', 'Números', 'Dónde', 'Sorteo', 'Pruebas', 'Revisar']);
    expect(pasosDe(true)).toHaveLength(7);
    expect(avanceDeBorrador({ paso: 5, nivelGarantias: 'verificada' })).toEqual({ numero: 6, total: 6, ruta: '/crear/resumen?sigue=1' });
    expect(avanceDeBorrador({ paso: 5, nivelGarantias: 'cinco_garantias' })).toEqual({ numero: 6, total: 7, ruta: '/crear/poliza?sigue=1' });
  });
  it('el 3 del servidor es «Dónde» hasta que haya lugar, y un paso raro no rompe', () => {
    expect(pasoGuardado({ paso: 3 }, false).nombre).toBe('Dónde');
    expect(pasoGuardado({ paso: 3, lugar: { tipo: 'pais', codigos: [] } }, false).nombre).toBe('Sorteo');
    expect(pasoGuardado({ paso: 0 }, false).nombre).toBe('Premio');
    expect(pasoGuardado({ paso: 99 }, true).nombre).toBe('Revisar');
  });
});

describe('Volver al borrador', () => {
  const b = { id: 'RF-1', paso: 3, nivelGarantias: 'verificada' as const };
  it('vuelve al paso en el que se salió, sin pasar de lo que está hecho', () => {
    recordarPaso('RF-1', 2);
    expect(avanceDeBorrador(b).ruta).toBe('/crear/numeros?sigue=1');
    expect(avanceDeBorrador({ ...b, id: 'RF-2' }).ruta).toBe('/crear/donde?sigue=1');
    recordarPaso('RF-1', 5);
    expect(avanceDeBorrador(b).ruta).toBe('/crear/donde?sigue=1');
    window.localStorage.clear();
  });
  it('un combo tiene 7 pasos aunque sea «Verificada por Clover»', () => {
    expect(avanceDeBorrador({ paso: 4, nivelGarantias: 'verificada', combo: {} as PlanPremios })).toMatchObject({ numero: 5, total: 7 });
  });
});

describe('Dónde se vende', () => {
  const med = { codigo: '05001', nombre: 'Medellín', departamento: 'Antioquia' };
  const bello = { codigo: '05088', nombre: 'Bello', departamento: 'Antioquia' };
  it.each([
    { tipo: 'pais' as const, codigos: [] },
    { tipo: 'municipio' as const, codigos: ['05001'], lugares: [med] },
    { tipo: 'municipio' as const, codigos: ['05001', '05088'], lugares: [med, bello] },
    { tipo: 'departamento' as const, codigos: ['05'], lugares: [{ codigo: '05', nombre: 'Antioquia', departamento: 'Antioquia' }] },
  ])('lo guardado vuelve igual a la pantalla: $tipo $codigos', (lugar) => {
    expect(lugarDe(eleccionDe(lugar))).toEqual({ lugar });
  });
  it('dice qué falta', () => {
    const e = eleccionDe(undefined);
    expect(lugarDe(e)).toEqual({ falta: 'opcion' });
    expect(lugarDe({ ...e, opcion: 'municipio' })).toEqual({ falta: 'municipio' });
    expect(lugarDe({ ...e, opcion: 'departamento' })).toEqual({ falta: 'departamento' });
    expect(lugarDe({ ...e, opcion: 'departamento', departamentos: [{ codigo: '05', nombre: 'Antioquia', departamento: 'Antioquia' }], municipios: [] })).toEqual({ falta: 'municipios' });
  });
});

describe('Compra mínima', () => {
  it('manda el menor de los dos topes', () => {
    expect(maximoMinimo(5_000, TOPES)).toBe(20);
    expect(maximoMinimo(500, TOPES)).toBe(100);
    expect(maximoMinimo(50_000, TOPES)).toBe(2);
    expect(maximoMinimo(60_000, TOPES)).toBe(1);
    expect(maximoMinimo(undefined, TOPES)).toBe(0);
    expect(precioTopeMinima(TOPES)).toBe(50_000);
    expect(opcionesMinimo(12)).toEqual([5, 10]);
    expect(topesDe(null)).toEqual(TOPES);
    expect(cuantosBoletos(1)).toBe('1 boleto');
  });
  it('explica por qué no sirve una cantidad', () => {
    expect(errorMinimo(1, 5_000, TOPES)).toBe('Escribe un número de 2 a 20.');
    expect(plano(errorMinimo(21, 5_000, TOPES))).toBe('21 boletos son $ 105.000. Nadie puede quedar obligado a pagar más de $ 100.000.');
    expect(errorMinimo(101, 500, TOPES)).toBe('El mínimo puede ser de hasta 100 boletos.');
    expect(errorMinimo(20, 5_000, TOPES)).toBeNull();
    expect(tablaMinimos(TOPES).map((f) => f.hasta)).toEqual([50, 20, 10, 2]);
  });
});

describe('Combos', () => {
  it('nombra cada premio con su artículo', async () => {
    const { apto, carro, moto, plan } = await combo();
    expect([apto, carro, moto].map(conArticulo)).toEqual(['el apartamento', 'el carro', 'la moto']);
    expect(deEse(moto)).toBe('de la moto');
    expect(nombreCorto({ nombre: 'Cosa rara', categoria: 'Otros', tipo: 'articulo' })).toBe('premio');
    expect(detalleDe(moto)).toBe('Nueva, roja');
    expect(incluyeDe(carro.datos)).toBe('Con matrícula y SOAT del primer año');
    expect(plazosDe(plan.premios)).toBe('30 y 90 días');
    expect(topesCombo(REGLAS, plan)).toEqual({ minimo: 2, maximo: 5 });
  });
  it('dice qué le falta a un premio', async () => {
    const { apto, carro } = await combo();
    expect(faltaEnPremio(carro)).toBeNull();
    expect(faltaEnPremio({ ...carro, fotosRef: ['a'] })).toBe('Faltan fotos');
    expect(faltaEnPremio({ ...carro, datos: { nuevo: false } })).toBe('Debe ser nuevo');
    expect(faltaEnPremio({ ...apto, datos: { ...apto.datos, sin_deudas: false } })).toBe('Confirma que no tiene deudas');
  });
  it('el barrio y la ciudad van y vuelven', () => {
    expect(leerSitio('Barrio Niquía, Bello')).toEqual({ barrio: 'Niquía', ciudad: 'Bello' });
    expect(textoSitio(leerSitio('Niquía, Bello'))).toBe('Barrio Niquía, Bello');
    expect(leerSitio('')).toEqual({});
  });
  it('propone cómo arreglar un combo que no llega al mínimo', () => {
    const tamanos = [{ boletos: 1_000, texto: '1.000' }, { boletos: 10_000, texto: '10.000' }];
    const a = arreglosCombo({ suma: 150_000_000, premios: 3, maximo: 5, boletos: 10_000, precio: 60_000, minimoPct: 30, tamanos });
    expect(a.map((x) => [x.clave, x.valor])).toEqual([['precio', 50_000], ['premio', 30_000_000], ['boletos', 1_000]]);
    expect(arreglosCombo({ suma: 180_000_000, premios: 3, maximo: 5, boletos: 10_000, precio: 60_000, minimoPct: 30, tamanos })).toEqual([]);
    expect(arreglosCombo({ suma: 150_000_000, premios: 5, maximo: 5, boletos: 10_000, precio: 60_000, minimoPct: 30, tamanos }).some((x) => x.clave === 'premio')).toBe(false);
  });
  it('la ficha revisa lo que pide cada clase de premio', () => {
    const vacia = { nombre: '', valor: 0, color: '', estado: '' as const, descripcion: '', incluye: [], area: '', habitaciones: '', sitio: '', matricula: '', sinDeudas: false, sinAdministracion: false };
    expect(claseDe('Vivienda')).toBe('vivienda');
    expect(claseDe('Carros')).toBe('vehiculo');
    expect(claseDe('Hogar')).toBe('articulo');
    expect(Object.keys(revisarPremio(vacia, 'vivienda', 0, false)).sort()).toEqual(['area', 'deudas', 'fotos', 'habitaciones', 'matricula', 'nombre', 'sitio', 'valor']);
    expect(revisarPremio({ ...vacia, nombre: 'Lote en Rionegro' }, 'vivienda', 3, false).habitaciones).toBeUndefined();
    expect(revisarPremio({ ...vacia, estado: 'usado' }, 'vehiculo', 1, false)).toMatchObject({ estado: 'Debe ser nuevo.', fotos: 'Agrega al menos 3 fotos. Llevas 1.' });
    expect(datosDeFicha({ ...vacia, area: '48,5', habitaciones: '2', sitio: 'Niquía, Bello', matricula: ' 1 ', sinDeudas: true }, 'vivienda')).toEqual({ area_m2: 48.5, habitaciones: 2, barrio: 'Niquía', ciudad: 'Bello', matricula_inmobiliaria: '1', sin_deudas: true, sin_administracion: false });
    expect(datosDeFicha({ ...vacia, estado: 'nuevo', color: 'Rojo', incluye: ['soat'] }, 'vehiculo')).toEqual({ nuevo: true, color: 'Rojo', incluye: ['soat'] });
  });
  it('cada papel se manda con las claves del contrato', () => {
    const papel = (texto: Record<string, string>) => ({ texto, cubre: [], limpio: true });
    expect(datosDelPapel('serial', papel({ numero: 'V1' }), { tipo: 'vehiculo', categoria: 'Motos' })).toEqual({ vin: 'V1' });
    expect(datosDelPapel('serial', papel({ numero: 'I1' }), { tipo: 'articulo', categoria: 'Celulares' })).toEqual({ imei: 'I1' });
    expect(datosDelPapel('serial', papel({ numero: 'S1' }), { tipo: 'articulo', categoria: 'Hogar' })).toEqual({ serial: 'S1' });
    expect(datosDelPapel('tradicion', papel({ fecha: '20/11/2026' }), { tipo: 'vivienda', categoria: 'Vivienda' })).toEqual({ fecha: '2026-11-20', sin_limitaciones: true });
    expect(datosDelPapel('avaluo', papel({ fecha: '18/11/2026', valor: '148.000.000', registro: ' ' }), { tipo: 'vivienda', categoria: 'Vivienda' })).toEqual({ fecha: '2026-11-18', valor: 148_000_000 });
    expect(datosDelPapel('factura', papel({}), { tipo: 'vehiculo', categoria: 'Motos' })).toBeUndefined();
  });
  it('el resumen de papeles dice lo que falta', async () => {
    const { apto, carro } = await combo();
    expect(resumenPapeles(apto)).not.toBe(resumenPapeles(carro));
    expect(resumenPapeles({ ...carro, pruebas: carro.pruebas.map((p) => ({ ...p, lista: false })) })).not.toBe(resumenPapeles(carro));
  });
  it('reconoce el papel que hay que corregir y lo pone en la línea', async () => {
    const repo = crearRepositorioEjemplo({ completo: true });
    const rifa = await repo.obtenerRifa('RF-00187');
    const plan = rifa.combo as PlanPremios;
    const malo = plan.premios.find((p) => p.estado === 'devuelto') as PremioCombo;
    expect(papelObservado(malo)).not.toBeNull();
    expect(papelObservado({ observacion: 'Escríbenos', pruebas: malo.pruebas })).toBeNull();
    const linea = lineaCombo(rifa, plan);
    expect(linea.filter((p) => p.tipo === 'actual')).toHaveLength(1);
    expect(linea.find((p) => p.tipo === 'actual')?.titulo).toMatch(/^Corriges /);
  });
  it('de combo a un premio queda el primero, y al revés el nombre y el valor los pone el plan', async () => {
    const { b, plan, apto } = await combo();
    const uno = conPlan(b, { ...plan, esCombo: false, premios: [apto] });
    expect(uno.combo).toBeUndefined();
    expect(uno.premio).toMatchObject({ nombre: 'Apartamento en Bello', valor: 148_000_000, categoria: 'Vivienda' });
    expect(conPlan({ ...borradorVacio(), id: 'X' } as BorradorRifa, plan).combo).toBe(plan);
  });
  it('lo que falta manda al premio o a sus papeles', async () => {
    const { b } = await combo();
    const f = loQueFalta(b, true);
    expect(f).toContainEqual(expect.objectContaining({ titulo: 'Sube los papeles del apartamento', ruta: '/crear/evidencias/PR-APTO' }));
    expect(f.some((x) => x.ruta === '/crear/poliza')).toBe(false);
    expect(loQueFalta(b).some((x) => x.ruta === '/crear/poliza')).toBe(!b.poliza);
  });
  it('en un combo, lo que queda ya va sin los premios ni el impuesto', () => {
    const base = { boletos: 10_000, precio: 50_000, valorPremio: 220_000_000, reglas: REGLAS };
    const sin = cuentasR8({ ...base, combo: { premios: 3, impuesto: 0 } });
    const con = cuentasR8({ ...base, combo: { premios: 3, impuesto: 44_000_000 } });
    const pesos = (t: string) => Number(t.replace(/\D/g, '')) * (/[-−–]/.test(t) ? -1 : 1);
    expect(pesos(sin.todo.teQuedan) - pesos(con.todo.teQuedan)).toBe(44_000_000);
    expect(con.todo.filas.map((f) => f.concepto)).toContain('Los 3 premios');
    expect(con.todo.filas.map((f) => f.concepto)).toContain('Impuesto de quien gane');
    expect(cuentasR8(base).todo.filas.map((f) => f.concepto)).not.toContain('Los 3 premios');
  });
});

describe('Respaldo', () => {
  const r = { codigo: 'RC-00143', cumple: null, topeSuperado: false, estado: 'pendiente' } as unknown as Respaldo;
  it('dice con qué no se puede publicar', () => {
    expect(pendienteDe(null)).toBeNull();
    expect(pendienteDe(r)).toBe('firma');
    expect(pendienteDe({ ...r, topeSuperado: true })).toBe('tope');
    expect(pendienteDe({ ...r, topeSuperado: true, poliza: { estado: 'En revisión' } } as unknown as Respaldo)).toBe('poliza');
    expect(pendienteDe({ ...r, poliza: { estado: 'Rechazada' } } as unknown as Respaldo)).toBe('firma');
    expect(pendienteDe({ ...r, cumple: 'respaldo' } as unknown as Respaldo)).toBeNull();
    expect(detalleRespaldo(r)).toBe('RC-00143 · falta tu firma');
  });
});
