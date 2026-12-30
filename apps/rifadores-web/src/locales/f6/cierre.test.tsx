/**
 * Flujo B · pruebas de R15 (sorteo con lotería), TR2 (día del sorteo con número al azar), R16 (entrega) y R17 (liquidación).
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  calcularEscenario,
  crearRepositorioEjemplo,
  ErrorRepositorio,
  formatearPesos,
  REGLAS,
  type Liquidacion,
  type RepositorioRifadores,
  type ResultadoSorteo,
} from '@clover/datos-rifadores';
import { ProveedorDatos } from '@/datos/proveedor';

const ruta = { id: 'RF-00142', query: '' };

vi.mock('next/navigation', () => ({
  useParams: () => ({ id: ruta.id }),
  useSearchParams: () => new URLSearchParams(ruta.query),
  usePathname: () => `/rifas/${ruta.id}`,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));

import { cuentaDe } from './cuenta';
import { faltantes, textoDeclaracion } from './acta';
import { EntregaPremio, motivoDe } from './entrega';
import { faseReal, LiquidacionRifa } from './liquidacion';
import { crearPdf } from './pdf';
import { SorteoResultado } from './sorteo';

function montarCon(repo: RepositorioRifadores, nodo: ReactNode) {
  return render(<ProveedorDatos repo={repo}>{nodo}</ProveedorDatos>);
}
const montar = (nodo: ReactNode) => montarCon(crearRepositorioEjemplo(), nodo);

/** Repositorio de ejemplo que se hace pasar por la API, con métodos sobreescritos. */
function comoApi(cambios: Partial<RepositorioRifadores>): RepositorioRifadores {
  return { ...crearRepositorioEjemplo(), origen: 'api', ...cambios };
}

function dato(zona: HTMLElement, termino: string): string | undefined {
  const dt = within(zona).getAllByText(termino).find((e) => e.tagName === 'DT');
  return dt?.nextElementSibling?.textContent ?? undefined;
}

const pasos = (nombre: string) => within(screen.getByRole('list', { name: nombre })).getAllByRole('listitem').map((p) => p.textContent ?? '');
const pdf = (nombre: string) => new File(['%PDF'], nombre, { type: 'application/pdf' });

beforeEach(() => {
  ruta.id = 'RF-00142';
  ruta.query = '';
  sessionStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const BASE_RESULTADO: ResultadoSorteo = {
  rifaId: 'RF-00142',
  loteria: 'medellin',
  fecha: '2027-01-15',
  numeroPremioMayor: '5427',
  cifras: 3,
  boletoGanador: 427,
  vendido: true,
  cierreVentas: '2027-01-15T20:00:00-05:00',
  vendidosAlCierre: 900,
};

const ENTREGA_PENDIENTE: NonNullable<ResultadoSorteo['ganadorEntrega']> = {
  numero: '0427',
  nombrePublico: 'Compradora D.',
  nombreCompleto: 'Compradora De Prueba',
  ciudad: '',
  verificacionIdentidad: 'pendiente',
  verificacionTexto: 'Verificando identidad',
};

/** Resultado como lo da la API con la identidad del ganador pendiente y sin ciudad. */
const RESULTADO_PENDIENTE: ResultadoSorteo = {
  ...BASE_RESULTADO,
  ganador: { alias: 'Compradora D.', nombre: 'Compradora De Prueba', ciudad: '', verificado: '' },
  ganadorEntrega: ENTREGA_PENDIENTE,
  ventasCerradas: '2027-01-15T20:01:00-05:00',
  resultadoPublicado: '2027-01-15T23:40:00-05:00',
  lineaGanador: [
    { paso: 'resultado_publicado', titulo: 'Resultado publicado', estado: 'hecho', fecha: '2027-01-15T23:40:00-05:00' },
    { paso: 'ganador_notificado', titulo: 'Ganador notificado', estado: 'pendiente' },
    { paso: 'verificando_identidad', titulo: 'Verificando identidad', estado: 'pendiente' },
    { paso: 'identidad_verificada', titulo: 'Identidad verificada', estado: 'pendiente' },
  ],
};

describe('R15 · Sorteo con lotería', () => {
  it('muestra el premio mayor 5427, el ganador 0427 y a Laura Restrepo ya verificada', async () => {
    montar(<SorteoResultado />);
    const ganador = await screen.findByRole('region', { name: 'Boleto ganador' });
    expect(ganador.textContent).toContain('0427');
    expect(ganador.textContent).toContain('Laura Restrepo');
    expect(ganador.textContent).toContain('C.C. terminada en');
    const resultado = screen.getByRole('region', { name: 'Resultado' });
    expect(resultado.textContent).toContain('Lotería de Medellín');
    expect(resultado.textContent).toMatch(/Cuentan las 3 últimas cifras: 427\. Clover ya le avisó al ganador/);
    expect(screen.getByRole('link', { name: 'Coordinar la entrega' }).getAttribute('href')).toBe('/rifas/RF-00142/entrega');
    // El plazo de entrega sale de reglas.plazoEntregaDias (30).
    expect(screen.getByText('Tienes 30 días para entregar el premio, desde que Clover verificó a quien ganó.')).toBeTruthy();
    // Nada del día del sorteo con número al azar.
    expect(screen.queryByText(/No tienes que registrar nada/)).toBeNull();
  });

  it('la evidencia trae la lotería, las dos fuentes y la hora confirmada', async () => {
    montar(<SorteoResultado />);
    fireEvent.click(await screen.findByRole('button', { name: /Evidencia del resultado/ }));
    const dialogo = await screen.findByRole('dialog', { name: 'Evidencia del resultado' });
    expect(dialogo.textContent).toContain('5427');
    expect(dialogo.textContent).toContain('Sitio web de la Lotería de Medellín');
    expect(dialogo.textContent).toContain('Transmisión de la lotería');
    expect(dialogo.textContent).toContain('15/01/2027 · 23:41');
    expect(within(dialogo).getByRole('button', { name: 'Descargar' })).toBeTruthy();
  });

  it('con RF-00150 muestra la serie 123 y el ganador 35427', async () => {
    ruta.id = 'RF-00150';
    montar(<SorteoResultado />);
    expect((await screen.findByRole('region', { name: 'Boleto ganador' })).textContent).toContain('35427');
    const resultado = screen.getByRole('region', { name: 'Resultado' });
    expect(within(resultado).getByRole('heading', { name: 'Así se formó el número' })).toBeTruthy();
    expect(resultado.textContent).toMatch(/serie 123/i);
  });

  it('ventas cerradas: el cierre se lee de la rifa (14/01/2027 · 23:00) y no hay entrega que coordinar', async () => {
    ruta.query = 'estado=cerradas';
    montar(<SorteoResultado />);
    await screen.findByRole('region', { name: 'Reporte antes del sorteo' });
    expect(pasos('Reporte antes del sorteo')[0]).toContain('14/01/2027 · 23:00');
    expect(screen.getByRole('timer')).toBeTruthy();
    expect(screen.getByText('Los 100 boletos sin vender no participan en el sorteo.')).toBeTruthy();
    expect(screen.queryByText(/horas antes/)).toBeNull();
    expect(screen.queryByRole('link', { name: 'Coordinar la entrega' })).toBeNull();
  });

  it('ventas cerradas con la API: usa la hora real del cierre y no inventa el código de la lista', async () => {
    ruta.query = 'estado=cerradas';
    montarCon(comoApi({ obtenerResultado: async () => RESULTADO_PENDIENTE }), <SorteoResultado />);
    await screen.findByRole('region', { name: 'Reporte antes del sorteo' });
    expect(pasos('Reporte antes del sorteo')[0]).toContain('15/01/2027 · 20:01');
    fireEvent.click(screen.getByRole('button', { name: /Ver el reporte/ }));
    const reporte = await screen.findByRole('dialog', { name: 'Reporte antes del sorteo' });
    expect(dato(reporte, 'Boletos vendidos')).toBe('900');
    expect(document.body.textContent).not.toMatch(/Código R-|20:05|20:12/);
  });

  it('con la identidad pendiente dice quién lo tiene sin el nombre completo ni datos de la escena', async () => {
    montarCon(comoApi({ obtenerResultado: async () => RESULTADO_PENDIENTE }), <SorteoResultado />);
    const ganador = await screen.findByRole('region', { name: 'Boleto ganador' });
    expect(ganador.textContent).toContain('Lo tiene Compradora D.');
    expect(document.body.textContent).not.toMatch(/Compradora De Prueba|C\.C\. terminada|23:41|ya le avisó/);
    const verificacion = screen.getByRole('region', { name: 'Verificación del ganador' });
    expect(within(verificacion).getByRole('status').textContent).toBe('Verificando identidad');
    expect(pasos('Verificación del ganador')[0]).toContain('Le vamos a avisar');
    expect(screen.queryByRole('link', { name: 'Coordinar la entrega' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Evidencia del resultado/ }));
    expect((await screen.findByRole('dialog', { name: 'Evidencia del resultado' })).textContent).toContain('15/01/2027 · 23:40');
  });

  it('con la identidad verificada usa su fecha y deja coordinar la entrega', async () => {
    const verificado: ResultadoSorteo = {
      ...RESULTADO_PENDIENTE,
      ganadorEntrega: { ...ENTREGA_PENDIENTE, ciudad: 'Pereira', verificacionIdentidad: 'verificada', verificacionTexto: 'Identidad verificada', notificado: '2027-01-15T23:45:00-05:00', identidadVerificada: '2027-01-17T10:00:00-05:00' },
    };
    montarCon(comoApi({ obtenerResultado: async () => verificado }), <SorteoResultado />);
    const ganador = await screen.findByRole('region', { name: 'Boleto ganador' });
    expect(ganador.textContent).toContain('Compradora De Prueba');
    expect(ganador.textContent).toContain('Pereira');
    const linea = pasos('Verificación del ganador');
    expect(linea[0]).toContain('15/01/2027 · 23:45');
    expect(linea[linea.length - 1]).toContain('17/01/2027');
    expect(screen.getByRole('link', { name: 'Coordinar la entrega' })).toBeTruthy();
  });

  it('el plazo para reclamar sale de reglas.plazoReclamoPremio, y sin plazo no se dice', async () => {
    const con = (plazo: Partial<typeof REGLAS>) => comoApi({ obtenerResultado: async () => RESULTADO_PENDIENTE, obtenerReglas: async () => ({ ...REGLAS, ...plazo }) });
    montarCon(con({}), <SorteoResultado />);
    expect(await screen.findByText('Tiene hasta el 15/01/2028 para reclamar el premio.')).toBeTruthy();
    cleanup();
    montarCon(con({ plazoReclamoPremio: { dias: 100, origen: 'ley' } }), <SorteoResultado />);
    expect(await screen.findByText('Tiene hasta el 25/04/2027 para reclamar el premio.')).toBeTruthy();
    cleanup();
    const { plazoReclamoPremio: _sinPlazo, ...sinPlazo } = REGLAS;
    montarCon(comoApi({ obtenerResultado: async () => RESULTADO_PENDIENTE, obtenerReglas: async () => sinPlazo }), <SorteoResultado />);
    await screen.findByRole('region', { name: 'Boleto ganador' });
    expect(document.body.textContent).not.toMatch(/para reclamar/);
  });

  it('los números al cierre dicen Vendido, No vendido y Ganador', async () => {
    montar(<SorteoResultado />);
    fireEvent.click(await screen.findByRole('button', { name: /Los números al cierre/ }));
    const dialogo = await screen.findByRole('dialog', { name: 'Los números al cierre' });
    expect(await within(dialogo).findByLabelText('0427, ganador')).toBeTruthy();
    expect(within(dialogo).getAllByLabelText(/^\d{4}, no vendido$/).length).toBeGreaterThan(0);
    for (const t of ['Vendido', 'No vendido', 'Ganador']) expect(within(dialogo).getAllByText(t).length).toBeGreaterThan(0);
  });

  it('si el boleto no se vendió, con la API no hay nada que pedir: el servidor ya programó el siguiente sorteo', async () => {
    const sinVender = (mas: object) => comoApi({ obtenerResultado: async () => ({ ...BASE_RESULTADO, vendido: false, ...mas }) });
    montarCon(sinVender({ siguienteSorteo: '2027-01-22' }), <SorteoResultado />);
    expect(await screen.findByText(/Se sortea de nuevo el 22\/01\/2027 con la Lotería de Medellín, entre los boletos vendidos/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Proponer una fecha' })).toBeNull();
    cleanup();
    // Sin fecha todavía no se promete otro sorteo: puede que se devuelva la plata.
    montarCon(sinVender({}), <SorteoResultado />);
    expect(await screen.findByText(/Clover está definiendo qué sigue/)).toBeTruthy();
    expect(screen.queryByText(/Se sortea de nuevo/)).toBeNull();
  });

  it('si el boleto no se vendió no hay ganador: se propone otra fecha', async () => {
    montarCon({ ...crearRepositorioEjemplo(), obtenerResultado: async () => ({ ...BASE_RESULTADO, vendido: false }) }, <SorteoResultado />);
    const salio = await screen.findByRole('region', { name: 'Salió el número' });
    expect(salio.textContent).toContain('0427');
    expect(salio.textContent).toContain('Nadie tenía ese boleto');
    expect(salio.textContent).toContain('los 900 boletos vendidos vuelven a participar');
    fireEvent.click(screen.getByRole('button', { name: 'Proponer una fecha' }));
    const form = await screen.findByRole('form', { name: 'Proponer una nueva fecha' });
    // Sin fecha no se envía.
    fireEvent.submit(form);
    expect(await within(form).findByText('Elige una fecha.')).toBeTruthy();
    expect(screen.queryByText('Clover está revisando tu fecha')).toBeNull();
    // La Lotería de Medellín juega los viernes: 22/01/2027.
    const dia = within(form).getAllByRole('gridcell').find((b) => /(^|\D)22(\D|$)/.test(b.getAttribute('aria-label') ?? '') && b.getAttribute('aria-disabled') !== 'true');
    if (!dia) throw new Error('el 22 no se puede elegir');
    fireEvent.click(dia);
    fireEvent.submit(form);
    expect(await screen.findByText('Clover está revisando tu fecha')).toBeTruthy();
  });
});

describe('TR2 · Día del sorteo con número al azar', () => {
  beforeEach(() => {
    ruta.id = 'RF-00231';
  });

  it('antes: faltan 3 h 12 min desde la escena, los pasos, el enlace y los 4.812 avisados', async () => {
    montar(<SorteoResultado />);
    const bloque = await screen.findByRole('region', { name: 'Cuánto falta para el sorteo' }).catch(() => screen.getByLabelText('Cuánto falta para el sorteo'));
    expect(bloque.textContent).toContain('3 h 12 min');
    expect(bloque.textContent).toContain('Hoy, 05/02/2027 a las 20:00');
    expect(bloque.textContent).toContain('Ya avisamos a los 4.812 compradores');
    const lista = pasos('Cómo será');
    expect(lista).toHaveLength(5);
    expect(lista[0]).toContain('04/02/2027 · 23:00');
    expect(screen.getByText('goclover.app/sorteos/RF-00231')).toBeTruthy();
    expect(screen.getByText('También sale en YouTube y Facebook de Clover.')).toBeTruthy();
    expect(document.querySelector('main')?.textContent).not.toMatch(/Lotería/);
    expect(screen.queryByRole('button', { name: /pedir el número/i })).toBeNull();
  });

  it('«Copiar» copia el enlace del sorteo y avisa', async () => {
    const escribir = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: escribir }, configurable: true });
    montar(<SorteoResultado />);
    fireEvent.click(await screen.findByRole('button', { name: 'Copiar' }));
    await screen.findByText('Enlace copiado.');
    expect(escribir).toHaveBeenCalledWith('https://goclover.app/sorteos/RF-00231');
  });

  it('con la API cuenta desde el reloj real y no dice «Hoy» si no es hoy', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2027-01-30T12:00:00-05:00'));
    montarCon(comoApi({}), <SorteoResultado />);
    const reloj = await screen.findByRole('timer');
    expect(reloj.textContent).toContain('El 05/02/2027 a las 20:00');
    expect(reloj.textContent).toMatch(/6 días/);
  });

  it('en vivo: la audiencia por canal, el total y el paso a paso', async () => {
    ruta.query = 'estado=en-vivo';
    montar(<SorteoResultado />);
    const viendo = await screen.findByRole('region', { name: 'Quién lo está viendo' });
    expect(dato(viendo, 'YouTube')).toBe('1.040');
    expect(dato(viendo, 'Facebook')).toBe('512');
    expect(dato(viendo, 'Total')).toContain('4.770');
    const video = screen.getByRole('group', { name: 'Transmisión del sorteo' });
    expect(video.textContent).toContain('En vivo');
    expect(video.textContent).toContain('4.770 conectados');
    expect(video.textContent).toContain('Juega con responsabilidad');
    expect(pasos('Paso a paso')[0]).toContain('20:03:12');
  });

  it('hay ganador: 31508, su prueba completa y el paso a la entrega', async () => {
    ruta.query = 'estado=ganador';
    montar(<SorteoResultado />);
    const ganador = await screen.findByRole('region', { name: 'Boleto ganador' });
    expect(ganador.textContent).toContain('31508');
    expect(ganador.textContent).toContain('Ana P. · Bucaramanga');
    expect(ganador.textContent).toContain('No tienes que registrar nada.');
    expect(screen.getByRole('link', { name: 'Ir a la entrega del premio' }).getAttribute('href')).toBe('/rifas/RF-00231/entrega');
    fireEvent.click(screen.getByRole('button', { name: /Un número que nadie puede escoger/ }));
    const prueba = await screen.findByRole('dialog', { name: 'Un número al azar que nadie puede escoger' });
    expect(dato(prueba, 'Llegó')).toBe('05/02/2027 · 20:04:41');
    expect(dato(prueba, 'Referencia')).toBe('0x7f3c…a9e1');
  });

  it('sin vender: manda la fecha y la hora elegidas y muestra que la solicitud quedó enviada', async () => {
    ruta.query = 'estado=sin-vender';
    const repo = crearRepositorioEjemplo();
    const pedir = vi.spyOn(repo, 'pedirReprogramacion');
    montarCon(repo, <SorteoResultado />);
    const form = await screen.findByRole('form', { name: 'Proponer una nueva fecha' });
    expect(form.textContent).toContain('86203');
    const hora = within(form).getByLabelText('Hora') as HTMLInputElement;
    expect(hora.value).toBe('20:00');
    // Una hora fuera de la franja no se envía.
    fireEvent.change(hora, { target: { value: '03:00' } });
    fireEvent.submit(form);
    expect(hora.getAttribute('aria-invalid')).toBe('true');
    expect(pedir).not.toHaveBeenCalled();
    const dia = within(form).getAllByRole('gridcell').find((b) => /(^|\D)19(\D|$)/.test(b.getAttribute('aria-label') ?? '') && b.getAttribute('aria-disabled') !== 'true');
    if (!dia) throw new Error('el 19 no se puede elegir');
    fireEvent.click(dia);
    fireEvent.change(hora, { target: { value: '19:00' } });
    await act(async () => {
      fireEvent.submit(form);
    });
    expect(pedir).toHaveBeenCalledWith('RF-00231', { fecha: '2027-02-19', hora: '19:00' });
    expect(await screen.findByText('Clover está revisando tu fecha')).toBeTruthy();
    expect(screen.getByText('19/02/2027 · 19:00')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Enviar la solicitud' })).toBeNull();
  });
});

describe('R16 · Entrega del premio', () => {
  it('registra el acta con sus archivos y pasa a esperar la revisión', async () => {
    ruta.query = 'estado=acta-declaracion';
    const repo = crearRepositorioEjemplo();
    const registrar = vi.spyOn(repo, 'registrarEntrega');
    montarCon(repo, <EntregaPremio />);
    fireEvent.click(await screen.findByRole('button', { name: 'Registrar la entrega' }));
    const dialogo = await screen.findByRole('dialog', { name: '¿Registrar la entrega?' });
    await act(async () => {
      fireEvent.click(within(dialogo).getByRole('button', { name: 'Registrar la entrega' }));
    });
    expect(registrar).toHaveBeenCalledWith('RF-00142', expect.objectContaining({ fecha: '2027-01-22', acta: expect.stringContaining('tarjeta-propiedad-0427.pdf') }));
    expect(await screen.findByText('Clover está revisando tu acta')).toBeTruthy();
  });

  it('si no se pudo registrar lo dice y no se pierde nada', async () => {
    ruta.query = 'estado=acta-declaracion';
    montarCon({ ...crearRepositorioEjemplo(), registrarEntrega: async () => Promise.reject(new Error('red')) }, <EntregaPremio />);
    fireEvent.click(await screen.findByRole('button', { name: 'Registrar la entrega' }));
    const dialogo = await screen.findByRole('dialog', { name: '¿Registrar la entrega?' });
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Registrar la entrega' }));
    expect(await screen.findByText('No pudimos registrar la entrega. Tus datos siguen aquí.')).toBeTruthy();
    expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(true);
  });

  it('dice qué falta en el acta y lleva al paso', async () => {
    ruta.query = 'estado=acta-faltan';
    montar(<EntregaPremio />);
    const faltan = await screen.findByRole('alert', { name: 'Lo que falta' });
    expect(within(faltan).getByRole('heading').textContent).toBe('Te faltan 2 cosas');
    fireEvent.click(within(faltan).getByRole('button', { name: /La foto de la tarjeta de propiedad/ }));
    expect(await screen.findByRole('heading', { name: 'Fotos de la entrega' })).toBeTruthy();
    expect(screen.getByText('Agrega la tarjeta de propiedad o el trámite de matrícula.')).toBeTruthy();
  });

  it('sin permiso no queda ninguna foto de la persona', async () => {
    ruta.query = 'estado=acta';
    montar(<EntregaPremio />);
    const [fotos, perfil] = (await screen.findAllByRole('checkbox')) as HTMLInputElement[];
    if (!fotos || !perfil) throw new Error('faltan las casillas');
    fireEvent.click(fotos);
    expect(perfil.disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Seguir con las fotos' }));
    expect(await screen.findByText(/0 de 2 fotos listas\. Laura no ha dado permiso/)).toBeTruthy();
  });

  it('la declaración de quien ganó acepta solo PDF y rechaza un .jpg', async () => {
    ruta.query = 'estado=acta-declaracion';
    montar(<EntregaPremio />);
    const campo = (await screen.findByLabelText('Declaración de Laura en PDF', { selector: 'input' })) as HTMLInputElement;
    expect(campo.getAttribute('accept')).toBe('application/pdf,.pdf');
    fireEvent.change(campo, { target: { files: [new File(['x'], 'acta.jpg', { type: 'image/jpeg' })] } });
    expect((await screen.findByRole('alert')).textContent).toBe('Este archivo no es PDF. Sube un archivo PDF.');
    fireEvent.change(campo, { target: { files: [pdf('declaracion.pdf')] } });
    expect(await screen.findByText('declaracion.pdf')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('el plazo de la declaración sale de reglas.plazoDeclaracionDiasHabiles', async () => {
    ruta.query = 'estado=acta-declaracion';
    montarCon({ ...crearRepositorioEjemplo(), obtenerReglas: async () => ({ ...REGLAS, plazoDeclaracionDiasHabiles: 7 }) }, <EntregaPremio />);
    // 22/01/2027 es viernes: siete días hábiles después es el martes 02/02/2027.
    expect((await screen.findByRole('region', { name: 'Declaración de Laura' })).textContent).toContain('hasta el 02/02/2027');
  });

  it('la fecha límite sale de reglas.plazoEntregaDias y la propuesta valida cada campo', async () => {
    ruta.query = 'estado=pendiente-vacia';
    montarCon({ ...crearRepositorioEjemplo(), obtenerReglas: async () => ({ ...REGLAS, plazoEntregaDias: 20 }) }, <EntregaPremio />);
    const form = await screen.findByRole('form', { name: 'Datos de la entrega' });
    expect(form.textContent).toContain('Antes del 04/02/2027, 20 días desde que Clover verificó a quien ganó.');
    fireEvent.submit(form);
    for (const t of ['Elige la fecha.', 'Elige la hora.', 'Escribe el lugar.', 'Escribe quién entrega.', 'El teléfono tiene 10 números.']) expect(within(form).getByText(t)).toBeTruthy();
    fireEvent.change(within(form).getByLabelText('Fecha'), { target: { value: '31/02/2027' } });
    fireEvent.submit(form);
    expect(within(form).getByText('Esa fecha no existe. Escríbela así: dd/mm/aaaa.')).toBeTruthy();
    fireEvent.change(within(form).getByLabelText('Fecha'), { target: { value: '04/02/2027' } });
    fireEvent.submit(form);
    expect(within(form).getByText('La fecha debe ser antes del 04/02/2027.')).toBeTruthy();
  });

  it('con la API no deja coordinar mientras la identidad esté pendiente', async () => {
    const repo = crearRepositorioEjemplo();
    const entrega = await repo.obtenerEntrega('RF-00142');
    const { fecha: _f, lugar: _l, ...sinCita } = entrega;
    montarCon(comoApi({ obtenerResultado: async () => RESULTADO_PENDIENTE, obtenerEntrega: async () => ({ ...sinCita, estado: 'Por coordinar' }) }), <EntregaPremio />);
    expect(await screen.findByText('Falta verificar al ganador')).toBeTruthy();
    expect(screen.getByText('Verificando identidad. Podrás coordinar la entrega cuando termine.')).toBeTruthy();
    expect(screen.queryByRole('form')).toBeNull();
  });

  it('con la API verificada usa el nombre completo y no inventa ciudad, cédula ni celular', async () => {
    ruta.query = 'estado=pendiente';
    const listo = { ...RESULTADO_PENDIENTE, ganadorEntrega: { ...ENTREGA_PENDIENTE, verificacionIdentidad: 'verificada' as const } };
    montarCon(comoApi({ obtenerResultado: async () => listo }), <EntregaPremio />);
    const persona = await screen.findByRole('region', { name: 'Quién ganó' });
    expect(persona.textContent).toContain('Compradora De Prueba');
    expect(persona.textContent).toContain('Ciudad por confirmar');
    expect(persona.textContent).not.toMatch(/C\.C\.|300 000/);
  });
});

describe('R16 · con lo que manda el servidor', () => {
  const vacio = { permisoFotos: false, permisoPerfil: false, fotos: {}, firmas: {}, declaro: false };
  const textos = { corto: 'Laura', ganador: 'Laura Prueba', entrega: 'Andrea Mora', empresa: 'Andrea Mora', nit: '', premioCorto: 'la moto', premio: 'Moto', vehiculo: true, rifaId: 'RF-1', nivel: '', fecha: '06/02/2027', ciudad: 'Bogotá' };

  it('la tarjeta de propiedad solo se exige cuando toca, y el código solo con la API', () => {
    expect(faltantes(vacio, true, false)).toEqual(['premio', 'entrega', 'recibe', 'codigo', 'declaro']);
    expect(faltantes(vacio)).toEqual(['premio', 'tarjeta', 'entrega', 'recibe', 'declaro']);
  });

  it('la declaración de una persona natural no repite su nombre ni deja un NIT vacío', () => {
    const t = textoDeclaracion(textos as Parameters<typeof textoDeclaracion>[0]);
    expect(t).toMatch(/^Yo, Andrea Mora, declaro que el 06\/02\/2027 entregué a Laura Prueba, el premio Moto/);
    expect(t).not.toMatch(/NIT|en nombre de|, ,/);
  });

  it('si el servidor dice qué campo falla, se muestra ese motivo', () => {
    const error = (detalles: Record<string, unknown>) => Object.assign(new ErrorRepositorio('invalido' as ErrorRepositorio['codigo'], 'Te falta 1 dato para enviar la propuesta.'), { detalles });
    expect(motivoDe(error({ campos: [{ campo: 'fecha', mensaje: 'La fecha debe ser antes del 11/03/2027.' }] }))).toBe('La fecha debe ser antes del 11/03/2027.');
    expect(motivoDe(error({}))).toBe('Te falta 1 dato para enviar la propuesta.');
  });

  it('si quien ganó propone primero, aceptar pide dónde y quién entrega antes de mandarlo', async () => {
    const repo = crearRepositorioEjemplo();
    const { lugar: _l, ...sinLugar } = await repo.obtenerEntrega('RF-00142');
    const entrega = { ...sinLugar, estado: 'Por coordinar' as const, fecha: '2027-01-22', franja: '15:00-18:00', propuestaPor: 'ganador' as const, acordada: false, faltaParaAceptar: true };
    const listo = { ...RESULTADO_PENDIENTE, ganadorEntrega: { ...ENTREGA_PENDIENTE, verificacionIdentidad: 'verificada' as const } };
    const aceptar = vi.fn(async () => ({ ...entrega, acordada: true }));
    montarCon(comoApi({ obtenerResultado: async () => listo, obtenerEntrega: async () => entrega, aceptarEntrega: aceptar }), <EntregaPremio />);
    fireEvent.click(await screen.findByRole('button', { name: 'Aceptar' }));
    const form = await screen.findByRole('form', { name: 'Datos de la entrega' });
    expect(aceptar).not.toHaveBeenCalled();
    fireEvent.change(within(form).getByLabelText(/lugar/i), { target: { value: 'Calle 10 # 5-20, Bogotá' } });
    fireEvent.change(within(form).getByLabelText(/quién entrega/i), { target: { value: 'Andrea Mora' } });
    fireEvent.change(within(form).getByLabelText(/teléfono|celular/i), { target: { value: '300 123 4567' } });
    await act(async () => {
      fireEvent.submit(form);
    });
    expect(aceptar).toHaveBeenCalledWith('RF-00142', undefined, { lugar: 'Calle 10 # 5-20, Bogotá', quienEntrega: 'Andrea Mora', telefono: '3001234567' });
  });

  it('con el plazo vencido deja proponer y dice qué puede pasar', async () => {
    const repo = crearRepositorioEjemplo();
    const { fecha: _f, lugar: _l, ...sinCita } = await repo.obtenerEntrega('RF-00142');
    const listo = { ...RESULTADO_PENDIENTE, ganadorEntrega: { ...ENTREGA_PENDIENTE, verificacionIdentidad: 'verificada' as const } };
    montarCon(comoApi({ obtenerResultado: async () => listo, obtenerEntrega: async () => ({ ...sinCita, estado: 'Por coordinar', vence: '2026-01-10T23:59:00-05:00' }) }), <EntregaPremio />);
    expect(await screen.findByText(/^Se venció el plazo\. Todavía puedes entregarlo tú\./)).toBeTruthy();
    expect(screen.getByText('Tenías hasta el 10/01/2026')).toBeTruthy();
    expect(screen.getByRole('form', { name: 'Datos de la entrega' }).textContent).not.toContain('Antes del');
  });
});

describe('R17 · Liquidación', () => {
  it.each([
    ['«Verificada por Clover»: $ 64.152.000', 64_152_000, false],
    ['«Cinco garantías»: $ 71.672.000', 71_672_000, true],
  ])('%s, igual a la cuenta del paquete con 900 vendidos', async (_, monto, cinco) => {
    const p = REGLAS.porcentajes;
    const porcentajes = cinco ? p : { ...p, derechos: { ...p.derechos, valor: 0 }, poliza: { ...p.poliza, valor: 0 }, sinPagoPrevio: true as const };
    const esperado = calcularEscenario({ boletos: 1000, precio: 80_000, valorPremio: 32_000_000, porcentajes }, 900).desembolso;
    expect(esperado).toBe(monto);
    montarCon(crearRepositorioEjemplo({ cincoGarantias: cinco }), <LiquidacionRifa />);
    await screen.findByRole('region', { name: 'La cuenta' });
    expect(document.querySelector('[data-prueba="desembolso"]')?.textContent).toBe(formatearPesos(esperado));
    expect(screen.queryByText(/Estamos revisando esta cuenta/)).toBeNull();
  });

  it('la cuenta suma: los grupos dan el desembolso y se abren con su fórmula', async () => {
    const repo = crearRepositorioEjemplo();
    const [l, rifa] = await Promise.all([repo.obtenerLiquidacion('RF-00142'), repo.obtenerRifa('RF-00142')]);
    if (!l) throw new Error('sin liquidación');
    const cuenta = cuentaDe(l, rifa, REGLAS.porcentajes);
    expect(cuenta.cuadra).toBe(true);
    const pesos = (t: string) => Number(t.replace(/[^\d]/g, '')) * (/[-−–]/.test(t) ? -1 : 1);
    expect(cuenta.grupos.reduce((s, g) => s + pesos(g.neto), 0)).toBe(l.desembolso);
    expect(cuenta.teQueda).toBe(l.desembolso - l.adelanto - rifa.premio.valor);
    expect(cuentaDe({ ...l, desembolso: l.desembolso + 1 }, rifa, REGLAS.porcentajes).cuadra).toBe(false);

    montarCon(repo, <LiquidacionRifa />);
    const ventas = await screen.findByRole('button', { name: /^Ventas/ });
    expect(ventas.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(ventas);
    expect(ventas.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('900 × $ 80.000')).toBeTruthy();
  });

  it('con la API usa la cuenta de destino, el texto de doble aprobación y el paso actual sin fecha', async () => {
    const base = await crearRepositorioEjemplo().obtenerLiquidacion('RF-00142');
    if (!base) throw new Error('sin liquidación');
    const liquidacion: Liquidacion = {
      ...base,
      linea: [{ estado: 'Entrega registrada', actual: true, nota: 'Se desembolsa cuando la entrega del premio esté registrada.' }],
      textoDobleAprobacion: 'Por ser mayor que $ 20.000.000, tu desembolso lo aprueban dos personas de Clover.',
      cuentaDestino: { banco: 'Banco Ejemplo', tipo: 'Ahorros', titular: 'Paula Andrea Prueba Web', terminaEn: '0112' },
      cuentaTerminaEn: '0112',
      estadoTexto: 'Espera la entrega del premio',
    };
    expect(faseReal(liquidacion)).toBe('espera');
    montarCon(comoApi({ obtenerLiquidacion: async () => liquidacion }), <LiquidacionRifa />);
    const items = within(await screen.findByRole('list', { name: 'Pasos del desembolso' })).getAllByRole('listitem');
    expect(items).toHaveLength(4);
    expect(items[0]?.getAttribute('aria-current')).toBe('step');
    expect(items[0]?.textContent).toContain('Se desembolsa cuando la entrega del premio esté registrada.');
    expect(items[1]?.textContent).toContain('Por ser mayor que $ 20.000.000, tu desembolso lo aprueban dos personas de Clover.');
    const main = document.querySelector('main')?.textContent ?? '';
    expect(main).toMatch(/Banco Ejemplo, cuenta terminada en\s0112/);
    expect(main).toContain('Paula Andrea Prueba Web');
    expect(screen.getByRole('link', { name: 'Ir a la entrega' })).toBeTruthy();
  });

  it('si la cuenta no cuadra lo dice y no muestra el resultado', async () => {
    const base = await crearRepositorioEjemplo().obtenerLiquidacion('RF-00142');
    if (!base) throw new Error('sin liquidación');
    montarCon(comoApi({ obtenerLiquidacion: async () => ({ ...base, pasarela: base.pasarela + 5 }) }), <LiquidacionRifa />);
    expect(await screen.findByText('Estamos revisando esta cuenta. Escríbenos si tienes dudas.')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Tu resultado' })).toBeNull();
  });
});

describe('PDF hecho en el navegador', () => {
  it('es un PDF con las tildes, los paréntesis escapados y tantas páginas como haga falta', () => {
    const corto = crearPdf({ titulo: 'Liquidación', renglones: [['Rifa (moto)', 'RF-00142']] });
    expect(corto.startsWith('%PDF-1.4')).toBe(true);
    expect(corto).toContain('Liquidaci\\363n');
    expect(corto).toContain('Rifa \\(moto\\)');
    expect(corto).toContain('/Count 1');
    const largo = crearPdf({ titulo: 'Reporte', renglones: Array.from({ length: 80 }, (_, i) => `Renglón ${i}`) });
    expect(largo).toContain('/Count 3');
    // La tabla de referencias apunta a cada objeto.
    const inicio = Number(/startxref\n(\d+)/.exec(largo)?.[1]);
    expect(largo.slice(inicio, inicio + 4)).toBe('xref');
  });
});
