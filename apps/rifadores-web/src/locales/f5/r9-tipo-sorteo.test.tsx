/**
 * TR1 · Tipo de sorteo al crear la rifa (amplía R9; diseno/sorteo, TR1a a TR1c). Lotería hasta 10.000 boletos, número
 * aleatorio cuando las reglas lo ofrecen, y el costo del sorteo oculto mientras no llegue un número.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { crearRepositorioEjemplo, type ReglasRifa, type RepositorioRifadores } from '@clover/datos-rifadores';
import { borradorVacio } from './ejemplo';
import { ProveedorDatos } from '@/datos/proveedor';
import { ProveedorAsistente } from './contexto';
import { R9Sorteo } from './r9-sorteo';
import { R12Resumen } from './r12-resumen';

const nav = vi.hoisted(() => ({ ruta: '/crear/sorteo', params: '' }));
vi.mock('next/navigation', () => ({
  usePathname: () => nav.ruta,
  useRouter: () => ({ push: vi.fn(), back: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(nav.params),
  useParams: () => ({}),
}));

afterEach(() => {
  cleanup();
  nav.ruta = '/crear/sorteo';
  nav.params = '';
});

function montar(ui: React.ReactNode, repo: RepositorioRifadores = crearRepositorioEjemplo()) {
  return render(
    <ProveedorDatos repo={repo}>
      <ProveedorAsistente>{ui}</ProveedorAsistente>
    </ProveedorDatos>,
  );
}

/** Repositorio de ejemplo con las reglas del sorteo aleatorio cambiadas (`null`: sin definir, como hoy con la API). */
function conAleatorio(sa: ReglasRifa['sorteoAleatorio'] | null, base: RepositorioRifadores = crearRepositorioEjemplo()): RepositorioRifadores {
  return {
    ...base,
    obtenerReglas: async () => {
      const { sorteoAleatorio: _sa, ...r } = await base.obtenerReglas();
      void _sa;
      return sa ? { ...r, sorteoAleatorio: sa } : r;
    },
  };
}

const grupo = () => screen.findByRole('radiogroup', { name: '¿Cómo se elige al ganador?' });
const loteria = () => document.getElementById('r9-loteria');
/** El calendario muestra un mes: pasa a enero de 2027 si aún no está. */
async function verEnero() {
  if (!screen.queryByRole('group', { name: 'Enero 2027' })) fireEvent.click(screen.getByRole('button', { name: 'Mes siguiente' }));
  await screen.findByRole('group', { name: 'Enero 2027' });
}
const opcion = (nombre: string) => screen.getByRole('radio', { name: nombre });
const LOTERIA = 'Con una lotería';
const ALEATORIO = 'Con número al azar en vivo';

/** Rifa de 100.000 boletos a $ 2.000 (Yamaha Tracer 9 GT 2027), sin sorteo elegido aún. */
async function repoCienMil(base: RepositorioRifadores = crearRepositorioEjemplo()): Promise<RepositorioRifadores> {
  await base.guardarBorrador({ ...borradorVacio(), boletos: 100_000, precio: 2_000, premio: { nombre: 'Yamaha Tracer 9 GT 2027', valor: 82_000_000 } });
  return base;
}

describe('R9 · TR1 tipo de sorteo', () => {
  it('con 1.000 boletos se ven las dos opciones y la lotería sigue igual', async () => {
    montar(<R9Sorteo />);
    const g = await grupo();
    const radios = within(g).getAllByRole('radio');
    expect(radios.map((r) => r.getAttribute('aria-labelledby') && document.getElementById(r.getAttribute('aria-labelledby')!)?.textContent)).toEqual([LOTERIA, ALEATORIO]);
    expect(opcion(LOTERIA).getAttribute('aria-checked')).toBe('true');
    expect(opcion(ALEATORIO).getAttribute('aria-checked')).toBe('false');
    expect(opcion(ALEATORIO).hasAttribute('aria-disabled')).toBe(false);
    // Lo que implica cada una, lado a lado.
    fireEvent.click(within(g).getByRole('button', { name: 'Ver qué implica: con número al azar en vivo' }));
    const formas = await screen.findByRole('dialog', { name: 'Dos formas de sortear' });
    expect(within(formas).getByText('Hasta 10.000 boletos')).toBeTruthy();
    expect(within(formas).getByText('Hasta 100.000 boletos')).toBeTruthy();
    fireEvent.click(within(formas).getByRole('button', { name: 'Entendido' }));
    // La lotería, como hoy: la elegida, sus fechas y el cierre del borrador.
    expect(loteria()?.textContent).toContain('Lotería de Medellín');
    expect((await screen.findByRole('radio', { name: /^Viernes 15 de enero/ })).getAttribute('aria-checked')).toBe('true');
    expect(await screen.findByText('Las ventas cierran el 14/01/2027 a las 23:00', { exact: false })).toBeTruthy();
    // El aviso común va una vez, para las dos.
    expect(screen.getByText('Si el número cae en un boleto sin vender, no hay ganador en ese intento', { exact: false })).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/costo|por cotizar/i);
  });

  it('con 100.000 la lotería está apagada y se eligen fecha y hora', async () => {
    const repo = await repoCienMil();
    montar(<R9Sorteo />, repo);
    await grupo();
    const lot = opcion(LOTERIA);
    expect(lot.getAttribute('aria-disabled')).toBe('true');
    expect(lot.getAttribute('aria-checked')).toBe('false');
    expect(document.getElementById(lot.getAttribute('aria-describedby')!)?.textContent).toBe('No disponible para 100.000 boletos: el premio mayor tiene 4 cifras.');
    expect(opcion(ALEATORIO).getAttribute('aria-checked')).toBe('true');
    // Tocar la lotería no la elige.
    fireEvent.click(lot);
    expect(opcion(ALEATORIO).getAttribute('aria-checked')).toBe('true');
    expect(loteria()).toBeNull();
    // Cualquier día a más de 30 días (aquí un jueves) y una hora entre las 08:00 y las 22:00.
    expect(await screen.findByRole('button', { name: '10/12/2026, no disponible' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Mes siguiente' }));
    fireEvent.click(screen.getByRole('button', { name: '14/01/2027, disponible' }));
    const hora = screen.getByLabelText('Hora') as HTMLSelectElement;
    const horas = [...hora.options].map((o) => o.value).filter(Boolean);
    expect([horas[0], horas.at(-1)]).toEqual(['08:00', '22:00']);
    fireEvent.change(hora, { target: { value: '20:00' } });
    await waitFor(async () => expect((await repo.obtenerBorrador())?.horaSorteo).toBe('20:00'));
    const b = await repo.obtenerBorrador();
    expect([b?.tipoSorteo, b?.fechaSorteo, b?.horaSorteo, b?.loteria]).toEqual(['aleatorio', '2027-01-14', '20:00', undefined]);
    // Las redes de las reglas; el cierre no llega del ejemplo y se dice la regla.
    expect(screen.getByText('YouTube y Facebook', { exact: false })).toBeTruthy();
    expect((await screen.findByRole('region', { name: 'Tu sorteo' })).textContent).toContain('Las ventas cierran el día hábil anterior al sorteo.');
    expect(document.body.textContent).not.toMatch(/Costo del sorteo|costo por sorteo|por cotizar/i);
  });

  it('sin sorteoAleatorio (como con la API) la opción está apagada con «Pronto» y «Avisarme cuando esté» avisa', async () => {
    const repo = conAleatorio(null);
    const avisar = vi.fn(async () => undefined);
    repo.avisarSorteoAleatorio = avisar;
    montar(<R9Sorteo />, repo);
    await grupo();
    const al = opcion(ALEATORIO);
    expect(al.getAttribute('aria-disabled')).toBe('true');
    expect(within(al).getByText('Pronto')).toBeTruthy();
    expect(document.getElementById(al.getAttribute('aria-describedby')!)?.textContent).toBe('Lo activamos cuando el generador esté aprobado.');
    fireEvent.click(al);
    expect(opcion(ALEATORIO).getAttribute('aria-checked')).toBe('false');
    expect(opcion(LOTERIA).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Avisarme cuando esté' }));
    const listo = await screen.findByText('Listo. Te avisamos cuando esté.');
    expect(avisar).toHaveBeenCalledTimes(1);
    expect(listo.closest('[role="status"]')).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/costo|por cotizar/i);
  });

  it('el costo solo aparece si las reglas traen un número', async () => {
    const reglas = { disponible: true, horaDesde: '08:00', horaHasta: '22:00', redes: ['YouTube', 'Facebook'], costo: 350_000 };
    montar(<R9Sorteo />, conAleatorio(reglas));
    await grupo();
    expect(document.body.textContent).not.toContain('350.000');
    fireEvent.click(opcion(ALEATORIO));
    expect(await screen.findByText('Tiene un costo por sorteo: $ 350.000')).toBeTruthy();
    expect(screen.getByText('Costo del sorteo: $ 350.000.', { exact: false })).toBeTruthy();
  });

  it('elegir número aleatorio guarda tipoSorteo y horaSorteo; al volver a la lotería se ve como estaba', async () => {
    const repo = crearRepositorioEjemplo();
    montar(<R9Sorteo />, repo);
    await grupo();
    fireEvent.click(opcion(ALEATORIO));
    expect(opcion(ALEATORIO).getAttribute('aria-checked')).toBe('true');
    expect(loteria()).toBeNull();
    await verEnero();
    fireEvent.click(screen.getByRole('button', { name: '20/01/2027, disponible' }));
    fireEvent.change(screen.getByLabelText('Hora'), { target: { value: '19:30' } });
    await waitFor(async () => expect((await repo.obtenerBorrador())?.tipoSorteo).toBe('aleatorio'));
    const b = await repo.obtenerBorrador();
    expect([b?.fechaSorteo, b?.horaSorteo]).toEqual(['2027-01-20', '19:30']);
    // De vuelta a la lotería: la Lotería de Medellín y su fecha, sin la hora del sorteo aleatorio.
    fireEvent.click(opcion(LOTERIA));
    expect(loteria()?.textContent).toContain('Lotería de Medellín');
    expect((await screen.findByRole('radio', { name: /^Viernes 15 de enero/ })).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText('Las ventas cierran el 14/01/2027 a las 23:00', { exact: false })).toBeTruthy();
    // Y otra vez al número aleatorio: la fecha y la hora que había elegido.
    fireEvent.click(opcion(ALEATORIO));
    expect(screen.getByRole('button', { name: '20/01/2027, elegida' })).toBeTruthy();
    expect((screen.getByLabelText('Hora') as HTMLSelectElement).value).toBe('19:30');
  });

  it('sin hora no deja seguir', async () => {
    montar(<R9Sorteo />, await repoCienMil());
    await grupo();
    await verEnero();
    fireEvent.click(screen.getByRole('button', { name: '14/01/2027, disponible' }));
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Elige la hora del sorteo.');
  });

  it('variantes por URL: ?estado=aleatorio (TR1b) y ?estado=aleatorio-no-disponible (TR1c)', async () => {
    nav.params = 'estado=aleatorio';
    const { unmount } = montar(<R9Sorteo />);
    await grupo();
    const dia = () => [...document.querySelectorAll('[data-fecha="2027-02-05"]')].map((x) => x.getAttribute('aria-label'));
    await waitFor(() => expect(dia()).toEqual(['05/02/2027, elegida']));
    expect((screen.getByLabelText('Hora') as HTMLSelectElement).value).toBe('20:00');
    expect(opcion(LOTERIA).getAttribute('aria-disabled')).toBe('true');
    expect(screen.getAllByText('En vivo en Clover', { exact: false }).length).toBeGreaterThan(0);
    unmount();
    nav.params = 'estado=aleatorio-no-disponible';
    montar(<R9Sorteo />);
    await grupo();
    expect(within(opcion(ALEATORIO)).getByText('Pronto')).toBeTruthy();
    expect(screen.queryByText('Variante', { exact: false })).toBeNull();
    expect(screen.getByRole('button', { name: 'Avisarme cuando esté' })).toBeTruthy();
  });
});

describe('R12 · sorteo con número aleatorio', () => {
  it('dice «Viernes 05/02/2027 · 20:00» y «Número al azar en vivo» en lugar de la lotería, sin costo', async () => {
    nav.ruta = '/crear/resumen';
    const repo = crearRepositorioEjemplo();
    await repo.guardarBorrador({
      ...borradorVacio(),
      boletos: 100_000,
      precio: 2_000,
      premio: { nombre: 'Yamaha Tracer 9 GT 2027', valor: 82_000_000 },
      tipoSorteo: 'aleatorio',
      fechaSorteo: '2027-02-05',
      horaSorteo: '20:00',
    });
    montar(<R12Resumen />, repo);
    const tu = await screen.findByRole('list', { name: 'Tu rifa' });
    expect(within(tu).getByText('Número al azar en vivo')).toBeTruthy();
    expect(tu.textContent).not.toContain('Lotería');
    expect(within(tu).getByText('Viernes 05/02/2027 · 20:00')).toBeTruthy();
    expect(tu.textContent).not.toMatch(/costo del sorteo|por cotizar/i);
  });
});
