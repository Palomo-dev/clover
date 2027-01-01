import { describe, expect, it } from 'vitest';
import { ErrorDatos } from '../repositorio';
import type { LugarVenta, PremioComboReclamo, RespaldoPremio, RespaldoPublico, Rifa } from '../tipos';
import {
  alcance, casillasDe, citaIcs, ciudadDeDireccion, conY, diaYMes, direccionDeEntrega, enumerar, esCodigoRespaldo, estadoDelCodigo, filaDePremio, franjaConArticulo, franjaCorta,
  loQueSigue, lugaresDeError, minimoDe, minutosReservados, momentoCaso, nombreCorto, nombreLugar, palabraPremio, papelesDelCombo, pasosDelCaso, pasosDelSorteo, pideUbicacion, porCercania, porFecha,
  porQueNoRespaldo, premioEnFrase, premioRecibido, avancePremio, textoEntrega, yaSeEntrego, respaldoDeQr, respuestaRespaldo, seCompraDesde, textoMinimo, tituloEscritura, veredicto,
} from './compra-y-entrega';

const premio = (d: Partial<PremioComboReclamo>) => ({ id: 'p', orden: 1, nombre: 'Renault Kwid 2027', categoriaCodigo: 'carro', entregado: false, ...d }) as PremioComboReclamo;
const caso = (d: object) => ({ puedePedir: false, caso: { pasos: [], ...d } }) as unknown as RespaldoPremio;

describe('entrega de un combo', () => {
  const fila = (d: Partial<PremioComboReclamo>, extra = {}) => filaDePremio(premio(d), { responde: 'Clover', ...extra });

  it('cada estado dice qué pasa y qué se puede hacer', () => {
    expect(fila({ entregado: true, recibidoEn: '2027-03-09T12:00:00-05:00' })).toMatchObject({ apoyo: 'Recibido el 09/03/2027', accion: 'acta' });
    expect(fila({ entregado: true, nombre: 'Moto Honda CB 125F', categoriaCodigo: 'moto' }).chapa.texto).toBe('Recibida');
    expect(fila({ estadoCodigo: 'cita_acordada' })).toMatchObject({ accion: 'recibi', apoyo: 'Con fecha acordada' });
    expect(fila({ estadoCodigo: 'en_escritura' }).accion).toBe('pasos');
    expect(fila({ vencida: true, venceEntrega: '2027-03-28T12:00:00-05:00' })).toMatchObject({ accion: 'pedir', apoyo: 'Debía llegar el 28/03/2027' });
    expect(fila({ vencida: true, pausada: true }).accion).toBeNull();
    expect(fila({ vencida: true }, { pedidoEl: '2027-03-29T12:00:00-05:00', conRespaldo: true })).toMatchObject({ accion: 'respaldo', chapa: { texto: 'Responde Clover' } });
    expect(fila({ estadoCodigo: 'espera_identidad' }).accion).toBe('verificar');
  });

  it('una propuesta, una cita que no ha llegado y un acta por confirmar piden cosas distintas', () => {
    expect(fila({ propuesta: 'mia' })).toMatchObject({ accion: 'propuesta', chapa: { texto: 'Fecha propuesta' } });
    expect(fila({ propuesta: 'rifador' })).toMatchObject({ accion: 'propuesta', chapa: { texto: 'Responde tú' } });
    const cita = { fecha: '2027-02-05', franja: 'Entre 09:00 y 12:00' };
    const el = (hoy: string) => fila({ estadoCodigo: 'cita_acordada', cita } as never, { hoy: new Date(hoy) }).accion;
    expect(el('2027-02-04T23:00:00-05:00')).toBe('cita');
    expect(el('2027-02-05T08:00:00-05:00')).toBe('recibi');
    expect(fila({ estadoCodigo: 'acta_en_revision' })).toMatchObject({ accion: 'recibi', chapa: { texto: 'Confirma tú' } });
  });

  it('nombra los premios como se dicen', () => {
    expect(enumerar(['la moto', 'el carro', 'el apartamento'])).toBe('la moto, el carro y el apartamento');
    expect(['Moto Yamaha MT-03 2027', 'Nevera 300 litros', 'Carro eléctrico'].map((nombre) => premioEnFrase({ nombre }))).toEqual(['la moto', 'la nevera', 'el carro']);
    expect(casillasDe(premio({}))[0]).toBe('Está nuevo y es el de la rifa.');
    expect(casillasDe(premio({ nombre: 'Apartamento en Bello', categoriaCodigo: 'vivienda' }), 'vivienda')[1]).toMatch(/escritura/);
    expect(loQueSigue([])).toBe('Con este ya los tienes todos.');
    expect(loQueSigue([premio({})])).toBe('Solo confirmas este premio. El carro sigue pendiente.');
  });

  it('ordena lo recibido primero y después lo que llega antes', () => {
    const orden = porFecha([
      premio({ id: 'tarde', venceEntrega: '2027-05-27T12:00:00-05:00' }),
      premio({ id: 'pronto', venceEntrega: '2027-03-28T12:00:00-05:00' }),
      premio({ id: 'ya', entregado: true }),
    ]);
    expect(orden.map((p) => p.id)).toEqual(['ya', 'pronto', 'tarde']);
  });

  it('la cita de la notaría sale en hora de Colombia', () => {
    const ics = citaIcs({ notaria: 'Notaría 00, Bello', fecha: '2027-04-08', hora: '9:00' }, 'Firma', 'b-1');
    expect(ics).toContain('DTSTART:20270408T140000Z');
    expect(ics).toContain('LOCATION:Notaría 00\\, Bello');
  });
});

describe('código de entrega', () => {
  it('pasa de sin pedir a visible, usado o bloqueado', () => {
    expect(estadoDelCodigo(undefined)).toBe('sin-pedir');
    expect(estadoDelCodigo({ generadoEn: '2026-12-05T10:00:00-05:00', bloqueado: false } as never)).toBe('pedido');
    expect(estadoDelCodigo({ generadoEn: 'x', bloqueado: true } as never)).toBe('bloqueado');
    expect(estadoDelCodigo({ codigo: '482913', bloqueado: true } as never)).toBe('visible');
    expect(estadoDelCodigo({ codigo: '482913', validadoEn: 'x' } as never)).toBe('usado');
  });
});

describe('respaldo pedido', () => {
  it('sabe en qué va', () => {
    expect(momentoCaso({ puedePedir: true } as RespaldoPremio)).toBe('pedir');
    expect(momentoCaso({ puedePedir: false } as RespaldoPremio)).toBe('espera');
    expect(momentoCaso(caso({ estado: 'espera_ganador', propuesta: {} }))).toBe('propuesta');
    expect(momentoCaso(caso({ estado: 'espera_ganador' }))).toBe('curso');
    expect(momentoCaso(caso({ estado: 'compra_aprobada' }))).toBe('comprado');
    expect(momentoCaso(caso({ estado: 'compra_aprobada', cita: {} }))).toBe('acordado');
    expect(momentoCaso(caso({ estado: 'entregado' }))).toBe('cumplido');
  });

  it('dice fechas y franjas sin ceros', () => {
    expect(diaYMes('2027-01-05T10:00:00-05:00')).toBe('5 de enero');
    expect(franjaCorta('Entre 09:00 y 12:00')).toBe('9:00 a 12:00');
    expect(franjaConArticulo('Entre 09:00 y 12:00')).toBe('Entre las 9:00 y las 12:00');
  });

  it('solo toma la ciudad si la escribieron', () => {
    expect(ciudadDeDireccion('Calle 00 # 00-00, Medellín')).toBe('Medellín');
    expect(ciudadDeDireccion('Calle 00 # 00-00, apto 301')).toBeUndefined();
    expect(ciudadDeDireccion('Calle 00 # 00-00')).toBeUndefined();
  });

  it('marca como actual el primer paso sin hacer', () => {
    const pasos = pasosDelCaso({ pedidoEn: '2026-12-26T10:00:00-05:00', pasos: [{ clave: 'pediste', texto: 'Lo pediste', hecho: true }, { clave: 'compra', texto: 'Compramos', hecho: false }, { clave: 'entrega', texto: 'Lo recibes', hecho: false }] } as never);
    expect(pasos.map((p) => p.estado)).toEqual(['hecho', 'actual', 'pendiente']);
    expect(pasos[0]?.texto).toContain('26/12/2026');
  });
});

const lugar = (tipo: LugarVenta['tipo'], ...codigos: string[]) => ({ tipo, pais: 'CO', codigos, lugares: [], texto: '' }) as LugarVenta;

describe('dónde se compra', () => {
  it('compara por municipio y por departamento', () => {
    expect(seCompraDesde(lugar('pais'), undefined)).toBe(true);
    expect(seCompraDesde(lugar('municipio', '76001'), undefined)).toBeUndefined();
    expect(seCompraDesde(lugar('municipio', '76001'), '05001')).toBe(false);
    expect(seCompraDesde(lugar('departamento', '05'), '05001')).toBe(true);
  });
  it('cerca de un límite no asegura que está fuera', () => {
    const cali = lugar('municipio', '76001');
    expect(veredicto(cali, { codigoDane: '76001' }, 30)).toBe('aqui');
    expect(veredicto(cali, { codigoDane: '76892' }, 30)).toBe('fuera');
    expect(veredicto(cali, { codigoDane: '76892' }, 5000)).toBe('borde');
    expect(veredicto(cali, null)).toBe('fuera-del-pais');
  });
  it('entiende los rechazos del servidor', () => {
    expect(lugaresDeError(new ErrorDatos('fuera_de_lugar', '', { tuLugar: { municipioNombre: 'Medellín' } }))).toEqual({ tuLugar: { municipioNombre: 'Medellín' } });
    expect(lugaresDeError(new ErrorDatos('sin_conexion', ''))).toBeNull();
    expect(pideUbicacion(new ErrorDatos('lugar_desconocido', ''))).toBe(true);
    expect(pideUbicacion(new Error('x'))).toBe(false);
  });
});

describe('compra mínima y comprobantes', () => {
  it('si quedan menos boletos que el mínimo se compra de a uno', () => {
    expect(minimoDe({})).toBe(1);
    expect(minimoDe({ compraMinima: 5 }, 60)).toBe(5);
    expect(minimoDe({ compraMinima: 5 }, 3)).toBe(1);
  });
});

const conNombres = (tipo: LugarVenta['tipo'], ...nombres: string[]): LugarVenta => ({
  tipo,
  pais: 'CO',
  codigos: nombres.map((_, i) => String(i)),
  lugares: nombres.map((nombre, i) => ({ codigo: String(i), nombre })),
  texto: 'texto del servidor',
});

describe('dónde se vende una rifa', () => {
  it('dice los nombres como los dice la gente', () => {
    expect(nombreCorto('Santiago de Cali')).toBe('Cali');
    expect(nombreCorto('Bogotá, D.C.')).toBe('Bogotá');
    expect(nombreCorto('Leticia')).toBe('Leticia');
  });
  it('arma la chapa según el alcance', () => {
    expect(alcance(undefined)).toBeUndefined();
    expect(alcance(conNombres('pais'))).toBe('Todo el país');
    expect(alcance(conNombres('municipio', 'Santiago de Cali'))).toBe('Solo Cali');
    expect(alcance(conNombres('departamento', 'Antioquia'))).toBe('Antioquia');
    expect(alcance(conNombres('municipio', 'Santiago de Cali', 'Palmira'))).toBe('Cali y Palmira');
    expect(alcance(conNombres('municipio', 'A', 'B', 'C'))).toBe('3 municipios');
  });
  it('pone primero lo más cercano', () => {
    const rifas = [{ id: 'a' }, { id: 'b', lugar: lugar('municipio', '76001') }, { id: 'c', lugar: lugar('departamento', '76') }] as unknown as Rifa[];
    const s = porCercania(rifas);
    expect([s.municipio, s.departamento, s.pais].map((x) => x.map((r) => r.id))).toEqual([['b'], ['c'], ['a']]);
  });
  it('sin nombres, usa el texto del servidor', () => {
    expect(nombreLugar(conNombres('municipio'))).toBe('texto del servidor');
  });
});

describe('compra mínima en la tarjeta', () => {
  it('solo sale si hay que comprar más de uno', () => {
    expect(textoMinimo({ precioBoleto: 2000 })).toBeUndefined();
    expect(textoMinimo({ precioBoleto: 2000, compraMinima: 1 })).toBeUndefined();
    expect(textoMinimo({ precioBoleto: 2000, compraMinima: 5 })).toBe('Desde 5: $ 10.000');
    expect(textoMinimo({ precioBoleto: 2000, compraMinima: 5, pagoMinimo: 9000 })).toBe('Desde 5: $ 9.000');
  });
});

describe('lo que agrega la app', () => {
  it('lee el código de un respaldo del QR o escrito a mano', () => {
    expect(respaldoDeQr('https://goclover.app/rc/00142')).toBe('RC-00142');
    expect(respaldoDeQr('RC-142')).toBe('RC-00142');
    expect(respaldoDeQr('CLV-0427-7KQ2')).toBeNull();
    expect(esCodigoRespaldo('rc 142')).toBe(true);
  });
  it('dice qué pasa con cada respaldo', () => {
    const r = (d: Partial<RespaldoPublico>) => ({ diasEntrega: 30, ...d }) as RespaldoPublico;
    const hoy = new Date('2026-12-25T10:00:00-05:00');
    expect(respuestaRespaldo(r({ estado: 'activo' }), hoy).titulo).toBe('Es real y está activo');
    expect(respuestaRespaldo(r({ estado: 'en_uso' }), hoy).texto).toBe('El rifador no entregó en 30 días');
    expect(respuestaRespaldo(r({ estado: 'anulado' }), hoy).titulo).toBe('Está anulado');
  });
  it('une ciudades y cuenta los minutos que quedan', () => {
    expect(conY('Medellín', 'Itagüí')).toBe('Medellín e Itagüí');
    expect(conY('Cali', 'Palmira')).toBe('Cali y Palmira');
    expect(minutosReservados(430)).toBe(' Tus números siguen reservados 7 minutos.');
    expect(minutosReservados(0)).toBe('');
  });
  it('nombra cada premio con una palabra', () => {
    expect(palabraPremio({ nombre: 'Yamaha MT-03 2027', tipo: 'vehiculo', categoria: 'Motos' })).toBe('Moto');
    expect(palabraPremio({ nombre: 'Apartamento en Bello', tipo: 'vivienda' })).toBe('Apartamento');
  });
});

describe('entregar y sortear', () => {
  it('dice qué papeles se revisaron según los premios', () => {
    const p = (nombre: string, tipo?: 'vivienda' | 'vehiculo' | 'articulo') => ({ nombre, ...(tipo ? { tipo } : {}) }) as never;
    expect(papelesDelCombo([p('Nevera'), p('Televisor')])).toMatch(/la factura y el serial/);
    expect(papelesDelCombo([p('Apartamento en Bello', 'vivienda'), p('Renault Kwid 2027', 'vehiculo'), p('Moto Honda CB 125F', 'vehiculo')])).toBe(
      'Revisamos la factura del carro y de la moto, y el certificado y el avalúo del apartamento.',
    );
    expect(papelesDelCombo([p('Casa en Tunja', 'vivienda')])).toBe('Revisamos el certificado y el avalúo de la casa.');
  });

  it('saca la dirección escrita del lugar de la cita y no inventa si falta', () => {
    expect(direccionDeEntrega('Entrega en Medellín: Calle 00 # 00-00')).toBe('Calle 00 # 00-00, Medellín');
    expect(direccionDeEntrega('Entrega en Medellín: Calle 00 # 00-00, Medellín')).toBe('Calle 00 # 00-00, Medellín');
    expect(direccionDeEntrega('Por acordar')).toBe('');
    expect(direccionDeEntrega(undefined)).toBe('');
  });

  it('cuando no se puede pedir el respaldo dice por qué y a dónde ir', () => {
    const de = (codigo?: string, texto = '') => porQueNoRespaldo(codigo ? { porQueNo: { codigo, texto } } : {}, 'la nevera');
    expect(de('PLAZO_VIGENTE', 'Vence el 26/12/2026.')).toMatchObject({ destino: 'entrega', texto: 'Vence el 26/12/2026.' });
    expect(de('FALTA_VERIFICAR').destino).toBe('identidad');
    expect(de('ENTREGA_CERRADA').destino).toBe('reclamo');
    expect(de('ENTREGA_PAUSADA').destino).toBe('entrega');
    expect(de().texto).toMatch(/no tiene el respaldo de Clover/);
  });

  it('el título de la escritura sigue lo último que se cumplió', () => {
    const v = (...hechos: string[]) => ({ pasos: ['escritura', 'registro', 'llaves'].map((codigo) => ({ codigo, estado: hechos.includes(codigo) ? 'hecho' : 'pendiente' })) }) as never;
    expect(tituloEscritura(v())).toBe('Falta la escritura');
    expect(tituloEscritura(v('escritura'))).toBe('Falta el registro');
    expect(tituloEscritura(v('escritura', 'registro'))).toBe('Faltan las llaves');
    expect(tituloEscritura(v('escritura', 'registro', 'llaves'))).toBe('Ya es tuyo');
  });

  it('un cierre que no ha llegado no sale como hecho', () => {
    const s = { tipo: 'loteria', momento: 'antes', pasos: [{ titulo: 'Cierran las ventas', estado: 'hecho', en: '2027-01-14T23:00:00-05:00' }] } as never;
    expect(pasosDelSorteo(s, new Date('2026-12-01T12:00:00-05:00'))[0]?.estado).toBe('pendiente');
    expect(pasosDelSorteo(s, new Date('2027-01-15T12:00:00-05:00'))[0]?.estado).toBe('hecho');
  });

  it('un combo se recibe cuando llegan todos', () => {
    const combo = (entregados: number) => ({ combo: { entregados, total: 3 }, entrega: { recibido: true } }) as never;
    expect(premioRecibido(combo(2))).toBe(false);
    expect(premioRecibido(combo(3))).toBe(true);
    expect(premioRecibido({ entrega: { recibido: true } } as never)).toBe(true);
    expect(premioRecibido(null)).toBe(false);
  });

  it('lo ya entregado no se vuelve a reclamar', () => {
    const r = (identidad: string, mas: object = {}) => ({ pasos: { identidad }, ...mas }) as never;
    expect(avancePremio(null)).toBe('por_reclamar');
    expect(avancePremio(r('actual'))).toBe('por_reclamar');
    expect(avancePremio(r('hecho'))).toBe('por_reclamar');
    expect(avancePremio(r('hecho', { entrega: { recibido: true } }))).toBe('entregado');
    expect(avancePremio(r('hecho', { entrega: { actaFirmada: true, recibido: false } }))).toBe('entregado');
    expect(avancePremio(r('hecho', { combo: { entregados: 1, total: 3 }, entrega: { actaFirmada: true } }))).toBe('en_camino');
    expect(avancePremio(r('hecho', { combo: { entregados: 3, total: 3 } }))).toBe('entregado');
  });

  it('dice cómo va la entrega del premio, paso por paso', () => {
    const r = (identidad: string, entrega = 'pendiente', mas: object = {}) => textoEntrega({ plazo: '2027-11-26T23:59:00-05:00', pasos: { identidad, entrega, declaracion: 'pendiente' }, ...mas } as never, 'Motos del Valle S.A.S.');
    const cita = { fecha: '2027-01-20T09:00:00-05:00', franja: 'Entre 09:00 y 12:00' };
    expect(r('pendiente')).toBe('Reclama tu premio antes del 26/11/2027.');
    expect(r('pendiente', 'pendiente', { variante: 'vencido' })).toBe('El plazo para reclamar terminó el 26/11/2027.');
    expect(r('en_revision')).toBe('Recibimos tus fotos. Te avisamos en menos de 24 horas.');
    expect(r('rechazado', 'pendiente', { rechazo: { motivo: 'La foto salió borrosa.' } })).toBe('La foto salió borrosa.');
    expect(r('hecho')).toBe('Acuerda fecha, hora y lugar con Motos del Valle S.A.S.');
    expect(r('hecho', 'en_revision')).toBe('Te avisamos cuando Motos del Valle S.A.S. responda.');
    expect(r('hecho', 'pendiente', { entrega: { ...cita, acordada: false } })).toBe('Motos del Valle S.A.S. propuso entregarte tu premio el 20/01/2027, entre 09:00 y 12:00.');
    expect(r('hecho', 'hecho', { entrega: { ...cita, acordada: true } })).toBe('Entrega el 20/01/2027, entre 09:00 y 12:00.');
    expect(r('hecho', 'hecho', { entrega: { ...cita, actaFirmada: true } })).toBe('Ya te lo entregaron. Falta tu declaración para cerrar.');
    expect(r('hecho', 'hecho', { entrega: { ...cita, recibido: true } })).toBe('Recibiste tu premio.');
    expect(r('hecho', 'hecho', { combo: { entregados: 1, total: 3 } })).toBe('Has recibido 1 de 3 premios.');
    expect(r('hecho', 'hecho', { combo: { entregados: 3, total: 3 } })).toBe('Recibiste los 3 premios.');
  });

  it('reconoce la entrega también en un combo', () => {
    expect(yaSeEntrego([{ titulo: 'Entrega de los premios', hecho: true }])).toBe(true);
    expect(yaSeEntrego([{ titulo: 'Entrega del premio', hecho: true }])).toBe(true);
    expect(yaSeEntrego([{ titulo: 'Resultado', hecho: true }, { titulo: 'Entrega del premio', hecho: false }])).toBe(false);
  });
});
