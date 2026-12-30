/**
 * Flujo 6 · pruebas de R14, R18 y TR3 con el repositorio de ejemplo sin latencia. R15, R16, R17 y TR2 van en `cierre.test.tsx`.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  crearRepositorioEjemplo,
  REGLAS,
  type RepositorioRifadores,
} from '@clover/datos-rifadores';
import { ProveedorDatos } from '@/datos/proveedor';

const ruta = { id: 'RF-00142', query: '' };

vi.mock('next/navigation', () => ({
  useParams: () => ({ id: ruta.id }),
  useSearchParams: () => new URLSearchParams(ruta.query),
  usePathname: () => `/rifas/${ruta.id}`,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));

import { PanelRifa } from './panel-rifa';
import { SelloRifa } from './sello';

function montar(nodo: ReactNode) {
  return render(<ProveedorDatos repo={crearRepositorioEjemplo()}>{nodo}</ProveedorDatos>);
}

/** Espera el panel de la rifa ya cargado: un solo árbol para todos los anchos. */
function panelListo(): Promise<HTMLElement> {
  return waitFor(() => {
    const m = document.querySelector('main');
    if (!m?.querySelector('nav[aria-label="Partes de la rifa"]')) throw new Error('sin panel');
    return m as HTMLElement;
  });
}

/** Lo que dice un término de una lista de datos. */
function dato(zona: HTMLElement, termino: string): string | undefined {
  const dt = within(zona).getAllByText(termino).find((e) => e.tagName === 'DT');
  return dt?.nextElementSibling?.textContent ?? undefined;
}

beforeEach(() => {
  ruta.id = 'RF-00142';
  ruta.query = '';
});
afterEach(() => cleanup());

describe('R14 · Panel de la rifa', () => {
  it('muestra 640 vendidos y $ 51.200.000 del repositorio', async () => {
    montar(<PanelRifa />);
    const panel = await panelListo();
    const ventas = within(panel).getByRole('region', { name: 'Ventas' });
    expect(within(ventas).getByText('640 de 1.000 vendidos')).toBeTruthy();
    expect(within(ventas).getByText('$ 51.200.000')).toBeTruthy();
    expect(within(ventas).getByText('Hoy: 38 boletos · $ 3.040.000')).toBeTruthy();
    expect(within(ventas).getByRole('progressbar', { name: 'Boletos vendidos' }).getAttribute('aria-valuenow')).toBe('64');
    expect(within(ventas).getByRole('img').getAttribute('aria-label')).toMatch(/^Boletos vendidos por día: .*Hoy 38$/);
    expect(dato(panel, 'Compradores')).toContain('412');
    expect(dato(panel, 'Reservados')).toContain('18');
    expect(dato(panel, 'Disponibles')).toContain('342');
  });

  it('el mapa tiene 640 vendidos en diez bloques de 100', async () => {
    ruta.query = 'pestana=numeros';
    const repo = crearRepositorioEjemplo();
    const mapa = await repo.obtenerMapa('RF-00142');
    expect(mapa.estados.filter((e) => e === 'Vendido')).toHaveLength(640);
    montarCon(repo, <PanelRifa />);
    const panel = await panelListo();
    const bloques = await within(panel).findAllByRole('button', { name: /^Números \d{4} a \d{4}:/ });
    expect(bloques).toHaveLength(10);
    const suma = bloques.reduce((t, b) => t + Number(/: (\d+) vendidos/.exec(b.getAttribute('aria-label') ?? '')?.[1] ?? 0), 0);
    expect(suma).toBe(640);
    expect(within(panel).getAllByRole('list', { name: 'Qué significa cada color' })[0]?.textContent).toContain('Vendido 640');
    // Los vendidos van con el color de vendido, nunca con el del ganador ni el elegido.
    const vendidos = await within(panel).findAllByRole('button', { name: /^Número \d{4}, vendido$/ });
    expect(vendidos.every((b) => b.classList.contains('is-vendido') && !b.matches('.is-ganador,.is-seleccionado,.is-mio'))).toBe(true);
  });

  it('busca un número y avisa si no existe', async () => {
    ruta.query = 'pestana=numeros';
    montar(<PanelRifa />);
    const panel = await panelListo();
    const campo = within(panel).getByLabelText('Buscar un número');
    fireEvent.change(campo, { target: { value: '12a' } });
    expect(within(panel).getByText('Escribe un número entre 0000 y 0999.')).toBeTruthy();
    fireEvent.change(campo, { target: { value: '0427' } });
    await waitFor(() => expect(within(panel).getAllByRole('status').map((e) => e.textContent)).toContain('0427 · Vendido · laura.r'));
  });

  it('con RF-00150 (100.000 boletos) muestra 10 bloques y encuentra el 35427 vendido', async () => {
    ruta.id = 'RF-00150';
    ruta.query = 'pestana=numeros';
    montar(<PanelRifa />);
    const panel = await panelListo();
    expect(await within(panel).findAllByRole('button', { name: /^Números \d{5} a \d{5}:/ })).toHaveLength(10);
    fireEvent.change(within(panel).getByLabelText('Buscar un número'), { target: { value: '35427' } });
    await waitFor(() => expect(within(panel).getAllByRole('status').map((e) => e.textContent)).toContain('35427 · Vendido · laura.r'));
    expect(within(panel).getByRole('region', { name: 'Números 35400 a 35499' })).toBeTruthy();
  });

  it('el detalle de un vendido trae alias, fecha, lo que pagó y su chat; nunca el nombre', async () => {
    ruta.query = 'estado=comprador';
    montar(<PanelRifa />);
    const dialogo = await screen.findByRole('dialog', { name: 'Número 0427' });
    await waitFor(() => expect(within(dialogo).getByRole('heading', { name: 'Vendido' })).toBeTruthy());
    expect(within(dialogo).getByText('30/11/2026 · 09:12')).toBeTruthy();
    expect(dato(dialogo, 'Comprador')).toBe('laura.r');
    expect(dato(dialogo, 'Pagó')).toBe('$\u00a080.000');
    expect(within(dialogo).getByRole('link', { name: 'Escribirle a laura.r' }).getAttribute('href')).toMatch(/^\/mensajes\//);
    expect(document.body.textContent).not.toMatch(/Laura (R\.|Restrepo)/);
  });

  it('si un tramo no carga lo dice y deja reintentar', async () => {
    ruta.query = 'pestana=numeros';
    const base = crearRepositorioEjemplo();
    let falla = true;
    montarCon({ ...base, obtenerMapa: async (...a) => (falla ? Promise.reject(new Error('red')) : base.obtenerMapa(...a)) }, <PanelRifa />);
    await panelListo();
    const aviso = await screen.findByRole('alert', undefined, { timeout: 4000 });
    expect(aviso.textContent).toContain('No pudimos cargar estos números');
    falla = false;
    fireEvent.click(within(aviso).getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('button', { name: 'Número 0427, vendido' })).toBeTruthy();
  });

  it('compradores: solo alias, busca por alias y ordena por boletos', async () => {
    ruta.query = 'pestana=compradores';
    montar(<PanelRifa />);
    const panel = await panelListo();
    const alias = () => within(within(panel).getByRole('table')).getAllByRole('row').slice(1).map((f) => within(f).getAllByRole('cell')[0]?.textContent?.replace(/^[A-Z]/, ''));
    expect(alias()).toEqual(['laura.r', 'juanca88', 'diana.s', 'pao.v', 'andres.m']);
    fireEvent.click(within(panel).getByRole('button', { name: 'Más boletos' }));
    expect(alias()[0]).toBe('pao.v');
    fireEvent.change(within(panel).getByLabelText('Buscar por alias'), { target: { value: 'laura' } });
    expect(alias()).toEqual(['laura.r']);
    fireEvent.change(within(panel).getByLabelText('Buscar por alias'), { target: { value: 'ricardo' } });
    expect(within(panel).getByText('No encontramos a «ricardo»')).toBeTruthy();
    expect(panel.textContent).not.toMatch(/Restrepo/);
  });

  it('sin autorización dice que es «Verificada» y no lista autorización ni derechos', async () => {
    const base = crearRepositorioEjemplo();
    const { autorizacion: _a, comprobanteDerechos: _c, ...rifa } = await base.obtenerRifa('RF-00142');
    montarCon({ ...base, obtenerRifa: async () => rifa }, <PanelRifa />);
    const garantias = within(await panelListo()).getByRole('complementary', { name: 'Garantías' });
    expect(garantias.textContent).toContain('Esta rifa no tiene todavía autorización de operador ni derechos pagados.');
    expect(garantias.textContent).not.toMatch(/5 garantías|Autorización Res|Derechos pagados/);
  });

  it('copia el enlace con el portapapeles y avisa', async () => {
    ruta.query = 'pestana=compartir';
    const escribir = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: escribir }, configurable: true });
    montar(<PanelRifa />);
    const panel = await panelListo();
    await act(async () => {
      fireEvent.click(within(panel).getByRole('button', { name: 'Copiar' }));
    });
    expect(escribir).toHaveBeenCalledWith('goclover.app/r/moto-mt03');
    await waitFor(() => expect(screen.getByText('Enlace copiado')).toBeTruthy());
  });
});

// ---------------------------------------------------------------- datos de la API (segunda ronda)

/** Repositorio de ejemplo que se hace pasar por la API, con métodos sobreescritos. */
function comoApi(cambios: Partial<RepositorioRifadores>): RepositorioRifadores {
  return { ...crearRepositorioEjemplo(), origen: 'api', ...cambios };
}

function montarCon(repo: RepositorioRifadores, nodo: ReactNode) {
  return render(<ProveedorDatos repo={repo}>{nodo}</ProveedorDatos>);
}

describe('R14 · Panel de la rifa con datos de la API', () => {
  it('sin compras muestra el estado vacío, sin tabla ni «Ver más»', async () => {
    ruta.query = 'pestana=compradores';
    const base = crearRepositorioEjemplo();
    const ventas = await base.obtenerVentas('RF-00142');
    montarCon(comoApi({ listarVentasRecientes: async () => [], obtenerVentas: async () => ({ ...ventas, vendidos: 0, reservados: 0, compradoresDistintos: 0 }) }), <PanelRifa />);
    const panel = await panelListo();
    expect(within(panel).getByText('Aún no tienes compradores')).toBeTruthy();
    expect(within(panel).getByText('Cuando alguien compre, lo ves aquí al instante.')).toBeTruthy();
    expect(within(panel).queryByRole('table')).toBeNull();
    expect(within(panel).queryByRole('button', { name: /^Ver (los|más)/ })).toBeNull();
  });

  it('con las ventas cerradas sigue atento: si se sortea, vuelve a leer la rifa', async () => {
    const base = crearRepositorioEjemplo();
    const [rifa, ventas] = await Promise.all([base.obtenerRifa('RF-00142'), base.obtenerVentas('RF-00142')]);
    let estado: 'Ventas cerradas' | 'Sorteada' = 'Ventas cerradas';
    const leer = vi.fn(async () => ({ ...rifa, estado }));
    const cada = vi.spyOn(window, 'setInterval');
    montarCon(comoApi({ obtenerRifa: leer, obtenerVentas: async () => ({ ...ventas, estado }) }), <PanelRifa />);
    await panelListo();
    const veces = leer.mock.calls.length;
    const refrescar = cada.mock.calls.filter((c) => c[1] === 30_000).at(-1)?.[0] as () => void;
    await act(async () => refrescar());
    expect(leer).toHaveBeenCalledTimes(veces);
    estado = 'Sorteada';
    await act(async () => refrescar());
    await waitFor(() => expect(leer.mock.calls.length).toBeGreaterThan(veces));
    cada.mockRestore();
  });
});

// ---------------------------------------------------------------- Coljuegos 2025 (docs/coljuegos/PLAN.md, bloque a)

describe('Coljuegos · R14 cierre de ventas leído de la rifa (A-01)', () => {
  it('muestra el cierre de la rifa (14/01/2027 a las 23:00, el día hábil anterior al sorteo) y nada de «horas antes»', async () => {
    montar(<PanelRifa />);
    const panel = await panelListo();
    const cierre = within(panel).getByText(/^Cierran las ventas en/).closest('li') as HTMLElement;
    expect(cierre.textContent).toContain('14/01/2027 · 23:00, el día hábil anterior al sorteo. Después ya no se puede comprar.');
    // La cuenta regresiva va hasta el cierre de la rifa: de 30/11/2026 09:41 a 14/01/2027 23:00.
    expect(within(cierre).getByRole('timer').textContent).toMatch(/^45 días 13:(19:00|18:5\d)$/);
    expect(document.body.textContent).not.toMatch(/horas antes del sorteo/);
    // Los minutos de la reserva salen de las reglas.
    expect(panel.textContent).toContain('si no se paga en 10 minutos');
  });

  it('con la regla anterior y sin cierre en la rifa dice solo la regla, sin hora inventada ni cuenta regresiva', async () => {
    const base = crearRepositorioEjemplo();
    const rifa = await base.obtenerRifa('RF-00142');
    const { cierreVentas: _sinCierre, ...sinCierre } = rifa;
    montarCon(
      comoApi({
        obtenerRifa: async () => sinCierre,
        obtenerReglas: async () => ({ ...REGLAS, cierreVentas: { regla: 'horas_antes', origen: 'supuesto' }, horasCierreAntesDelSorteo: 3 }),
      }),
      <PanelRifa />,
    );
    const panel = await panelListo();
    const cierre = within(panel).getByText('Cierre de ventas').closest('li') as HTMLElement;
    expect(cierre.textContent).toContain('Las ventas cierran 3 horas antes del sorteo. Después ya no se puede comprar.');
    expect(within(cierre).queryByRole('timer')).toBeNull();
    expect(cierre.textContent).not.toMatch(/\d{2}:\d{2}/);
  });

  it('ventas cerradas: el resumen dice cuándo cerraron', async () => {
    ruta.query = 'estado=cerradas';
    montar(<PanelRifa />);
    const panel = await panelListo();
    expect(within(panel).getByRole('region', { name: 'Ventas' }).textContent).toContain('Las ventas se cerraron el 14/01/2027 a las 23:00, el día hábil anterior al sorteo.');
    expect(within(panel).queryByRole('link', { name: 'Compartir' })).toBeNull();
  });

  it('ventas cerradas: la leyenda dice Vendido, No vendido y Ganador, y el ganador va en verde', async () => {
    ruta.query = 'estado=cerradas&pestana=numeros';
    montar(<PanelRifa />);
    const panel = await panelListo();
    expect(await within(panel).findByRole('button', { name: 'Número 0427, ganador' })).toBeTruthy();
    for (const leyenda of within(panel).getAllByRole('list', { name: 'Qué significa cada color' })) {
      const items = within(leyenda).getAllByRole('listitem').map((li) => li.textContent?.replace(/\s*[\d.]+$/, ''));
      expect([...items].sort()).toEqual(['Ganador', 'No vendido', 'Vendido']);
    }
    expect(panel.querySelectorAll('.cl-numero.is-ganador')).toHaveLength(1);
    expect(within(panel).getAllByRole('button', { name: /^Números \d{4} a \d{4}: \d+ vendidos, \d+ no vendidos$/ })).toHaveLength(10);
  });
});

describe('TR3 · Sello de los boletos de la rifa', () => {
  it('TR3a: 634 de 640 sellados con su barra, las cifras y el CSV como archivo', async () => {
    const repo = crearRepositorioEjemplo();
    const reporte = vi.spyOn(repo, 'reporteSellos');
    const crear = vi.fn(() => 'blob:sellos');
    const soltar = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { value: crear, configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: soltar, configurable: true });
    const descargas: string[] = [];
    const clic = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      descargas.push(`${this.download}|${this.getAttribute('href')}`);
    });
    montarCon(repo, <SelloRifa />);
    expect(await screen.findByRole('heading', { name: 'Sello de tus boletos' })).toBeTruthy();
    expect(screen.getByText('6 en camino. Es normal: tarda unas horas. Último sello: 30/11/2026 · 23:58.')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Detalle técnico/ }).getAttribute('href')).toBe('/rifas/RF-00142/sello?vista=tecnico');
    const barra = screen.getByRole('progressbar', { name: 'Boletos sellados' });
    expect([barra.getAttribute('aria-valuenow'), barra.getAttribute('aria-valuemin'), barra.getAttribute('aria-valuemax')]).toEqual(['634', '0', '640']);
    expect(barra.getAttribute('aria-valuetext')).toBe('634 de 640 boletos sellados');
    cleanup();
    ruta.query = 'vista=tecnico';
    montarCon(repo, <SelloRifa />);
    await screen.findByRole('heading', { name: 'Detalle técnico' });
    const filas = Array.from(document.querySelectorAll('main dl > div')).map((d) => [d.querySelector('dt')?.textContent, d.querySelector('dd')?.textContent]);
    expect(filas).toEqual([
      ['Último sello', '30/11/2026 · 23:58'],
      ['Sellados', '634'],
      ['En camino', '6'],
      ['Con sello demorado', '0'],
      ['Red', 'Registro público'],
    ]);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Descargar el reporte (CSV)' }));
    });
    await waitFor(() => expect(descargas).toEqual(['sellos-RF-00142.csv|blob:sellos']));
    expect(reporte).toHaveBeenCalledWith('RF-00142');
    const blob = (crear.mock.calls[0] as unknown as [Blob])[0];
    expect(blob.type).toBe('text/csv;charset=utf-8');
    const csv = await new Promise<string>((listo) => {
      const lector = new FileReader();
      lector.onload = () => listo(String(lector.result));
      lector.readAsText(blob);
    });
    expect(csv.split('\n')[0]).toBe('numero,huella,estado,registro,fecha');
    expect(csv.trim().split('\n')).toHaveLength(641);
    clic.mockRestore();
  });

  it('TR3a: «Compartir el verificador» copia su enlace y avisa', async () => {
    const escribir = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: escribir }, configurable: true });
    montar(<SelloRifa />);
    await screen.findByRole('heading', { name: 'Sello de tus boletos' });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Compartir el verificador' }));
    });
    expect(escribir).toHaveBeenCalledWith('goclover.app/verificar');
    await waitFor(() => expect(screen.getByText('Enlace copiado')).toBeTruthy());
  });

  it('TR3b: con demorados, el aviso y el 0611 y el 0612 en su intento 3 de 6', async () => {
    ruta.query = 'estado=demorados';
    montar(<SelloRifa />);
    const zona = await screen.findByRole('region', { name: 'Boletos demorados' });
    expect(within(zona).getByRole('heading', { name: '2 boletos se demoran en sellarse' })).toBeTruthy();
    const filas = Array.from(zona.querySelectorAll('dl > div')).map((f) => f.textContent);
    expect(filas).toEqual(['Boleto 0611Intento 3 de 6Vuelve a intentar el 01/12/2026 a las 02:10', 'Boleto 0612Intento 3 de 6Vuelve a intentar el 01/12/2026 a las 02:10']);
    expect(zona.textContent).toContain('El sorteo no se mueve por esto.');
    expect(within(zona).getByText('Si en 24 horas siguen sin sello, los revisa el equipo de Clover y te avisamos.')).toBeTruthy();
    // La barra no se ve llena mientras falten boletos.
    expect(screen.getByRole('progressbar', { name: 'Boletos sellados' }).getAttribute('aria-valuenow')).toBe('632');
  });

  it('sin datos del sello (API, cuenta no sembrada) muestra un estado vacío honesto', async () => {
    montarCon(comoApi({ obtenerSello: async () => null }), <SelloRifa />);
    expect(await screen.findByText('Todavía no hay datos del sello')).toBeTruthy();
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Descargar el reporte (CSV)' })).toBeNull();
  });

  it('R14 tiene un acceso «Sello de tus boletos» con 634 de 640 sellados', async () => {
    montar(<PanelRifa />);
    const panel = await panelListo();
    const acceso = await within(panel).findByRole('link', { name: /Sello de tus boletos/ });
    expect(acceso.textContent).toContain('634 de 640 sellados');
    expect(acceso.getAttribute('href')).toBe('/rifas/RF-00142/sello');
  });
});
