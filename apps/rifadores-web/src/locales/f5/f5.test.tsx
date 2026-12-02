import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { crearRepositorioEjemplo, diaSemana, NOTA_POR_VALIDAR, REGLAS, type RepositorioRifadores } from '@clover/datos-rifadores';
import { borradorVacio } from './ejemplo';
import { ProveedorDatos } from '@/datos/proveedor';
import { ProveedorAsistente } from './contexto';
import { R8Numeros } from './r8-numeros';
import { R9Sorteo } from './r9-sorteo';
import { R12Resumen } from './r12-resumen';
import { R13Revision } from './r13-revision';
import { construirLinea, corteDe } from './linea';

const nav = vi.hoisted(() => ({ ruta: '/crear/numeros', params: '' }));
vi.mock('next/navigation', () => ({
  usePathname: () => nav.ruta,
  useRouter: () => ({ push: vi.fn(), back: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(nav.params),
  useParams: () => ({}),
}));

afterEach(() => cleanup());

function montar(ui: React.ReactNode, repo: RepositorioRifadores = crearRepositorioEjemplo()) {
  return render(
    <ProveedorDatos repo={repo}>
      <ProveedorAsistente>{ui}</ProveedorAsistente>
    </ProveedorDatos>,
  );
}

const simulador = () => screen.getByRole('complementary', { name: 'Simulador' });

describe('R8 · cuentas del simulador en pantalla', () => {
  it('1.000 boletos a $ 80.000 con premio de $ 32.000.000', async () => {
    nav.ruta = '/crear/numeros';
    montar(<R8Numeros />);
    const precio = await screen.findByLabelText('Precio del boleto');
    fireEvent.click(screen.getByRole('radio', { name: '1.000' }));
    fireEvent.change(precio, { target: { value: '80000' } });
    const sim = simulador();
    expect(within(sim).getAllByText('$ 80.000.000').length).toBeGreaterThan(0);
    expect(within(sim).getAllByText('$ 32.000.000').length).toBeGreaterThan(0);
    expect(within(sim).getByText('$ 18.240.000')).toBeTruthy();
    expect(within(sim).getByText('$ 59.440.000')).toBeTruthy();
    expect(within(sim).getByText('$ 35.408.000')).toBeTruthy();
    expect(within(sim).getByText('$ 27.440.000')).toBeTruthy();
    expect(within(sim).getByText('$ 3.408.000')).toBeTruthy();
    // Etiquetas «Supuesto» de comisión, póliza y pasarela, y la nota.
    expect(within(sim).getAllByText('Supuesto')).toHaveLength(3);
    expect(within(sim).getByText('Porcentajes de ejemplo. Los valores finales los confirma Clover.')).toBeTruthy();
    // El total se anuncia.
    expect(within(sim).getByText('$ 18.240.000').getAttribute('aria-live')).toBe('polite');
    expect((screen.getByRole('button', { name: 'Siguiente' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('con $ 90.000 aparece el aviso del 40 % y «Siguiente» queda deshabilitado', async () => {
    nav.ruta = '/crear/numeros';
    montar(<R8Numeros />);
    const precio = await screen.findByLabelText('Precio del boleto');
    fireEvent.change(precio, { target: { value: '90000' } });
    const error = await screen.findByRole('alert');
    expect(error.textContent?.replace(new RegExp(String.fromCharCode(160), 'g'), ' ')).toBe('Con este precio, el premio debe valer al menos $ 36.000.000. El tuyo vale $ 32.000.000. Baja el precio o la cantidad de boletos.');
    expect(precio.getAttribute('aria-invalid')).toBe('true');
    expect((screen.getByRole('button', { name: 'Siguiente' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText('Ajusta el precio o la cantidad para seguir.')).toBeTruthy();
    const sim = simulador();
    expect(within(sim).getByText('Las cuentas aparecen cuando la rifa cumpla la regla del', { exact: false })).toBeTruthy();
    expect(within(sim).queryByText('$ 18.240.000')).toBeNull();
    expect(within(sim).getByText('$ 36.000.000')).toBeTruthy();
  });

  it('cambia en vivo con la cantidad: 100 boletos a $ 80.000 → total emitido $ 8.000.000', async () => {
    nav.ruta = '/crear/numeros';
    montar(<R8Numeros />);
    await screen.findByLabelText('Precio del boleto');
    fireEvent.click(screen.getByRole('radio', { name: '100' }));
    expect(within(simulador()).getAllByText('$ 8.000.000').length).toBeGreaterThan(0);
    const ayudas = [...document.querySelectorAll('.cl-campo__ayuda')].map((e) => e.textContent);
    expect(ayudas).toContain('Boletos del N.º 0000 al N.º 0099. Gana el que coincida con las dos últimas cifras del premio mayor.');
  });
});

describe('R8 · gastos de administración (Coljuegos 2025, A-21)', () => {
  /** Repositorio de ejemplo cuyas reglas traen (o no) el parámetro de gastos de administración. */
  function conGastos(gastos: boolean): RepositorioRifadores {
    const base = crearRepositorioEjemplo();
    return {
      ...base,
      obtenerReglas: async () => {
        const r = await base.obtenerReglas();
        return gastos ? { ...r, porcentajes: { ...r.porcentajes, gastosAdministracion: { valor: 1, origen: 'ley' } } } : r;
      },
    };
  }

  it('con el parámetro, el simulador suma la línea: 1 % de $ 11.200.000 de derechos = $ 112.000', async () => {
    nav.ruta = '/crear/numeros';
    montar(<R8Numeros />, conGastos(true));
    const precio = await screen.findByLabelText('Precio del boleto');
    fireEvent.click(screen.getByRole('radio', { name: '1.000' }));
    fireEvent.change(precio, { target: { value: '80000' } });
    const sim = simulador();
    expect(within(sim).getByText('Gastos de administración')).toBeTruthy();
    const fila = within(sim).getByText('Gastos de administración').closest('.w5-des') as HTMLElement;
    expect(within(fila).getByText('$ 112.000')).toBeTruthy();
    expect(within(fila).getByText('Regla legal')).toBeTruthy();
    expect(fila.textContent).toContain('de los derechos');
    // El adelanto la incluye: $ 18.240.000 + $ 112.000.
    expect(within(sim).getByText('$ 18.352.000')).toBeTruthy();
    expect(within(sim).queryByText('Impuesto de timbre')).toBeNull();
  });

  it('sin el parámetro, la pantalla queda igual: no hay línea de gastos', async () => {
    nav.ruta = '/crear/numeros';
    montar(<R8Numeros />, conGastos(false));
    const precio = await screen.findByLabelText('Precio del boleto');
    fireEvent.click(screen.getByRole('radio', { name: '1.000' }));
    fireEvent.change(precio, { target: { value: '80000' } });
    const sim = simulador();
    expect(within(sim).getByText('$ 18.240.000')).toBeTruthy();
    expect(within(sim).queryByText('Gastos de administración')).toBeNull();
    expect(within(sim).queryByText('$ 112.000')).toBeNull();
  });
});

describe('R8 · tamaños del catálogo', () => {
  it('fuera de ensayo, el tamaño «por validar» no se puede elegir', async () => {
    nav.ruta = '/crear/numeros';
    montar(<R8Numeros />, crearRepositorioEjemplo({ ensayo: false }));
    await screen.findByLabelText('Precio del boleto');
    const opciones = screen.getAllByRole('radio').map((r) => r.textContent);
    expect(opciones).toEqual(REGLAS.tamanos.filter((t) => t.estado === 'habilitado').map((t) => t.boletos.toLocaleString('es-CO').replace(/,/g, '.')));
    expect(screen.queryByRole('radio', { name: '100.000' })).toBeNull();
    expect(screen.queryByText(NOTA_POR_VALIDAR, { exact: false })).toBeNull();
  });

  it('en ensayo aparece 100.000 con la nota y el simulador calcula con él', async () => {
    nav.ruta = '/crear/numeros';
    montar(<R8Numeros />, crearRepositorioEjemplo({ ensayo: true }));
    await screen.findByLabelText('Precio del boleto');
    const grande = await screen.findByRole('radio', { name: '100.000' });
    expect(screen.getByText(NOTA_POR_VALIDAR, { exact: false })).toBeTruthy();
    expect(grande.getAttribute('aria-describedby')).toBe('r8-nota-validar');
    fireEvent.click(grande);
    fireEvent.change(screen.getByLabelText('Precio del boleto'), { target: { value: '200' } });
    expect(within(simulador()).getAllByText('$ 20.000.000').length).toBeGreaterThan(0);
  });
});

describe('R9 · calendario', () => {
  it('con la Lotería de Medellín solo se pueden elegir viernes a más de 30 días del 10/11/2026', async () => {
    nav.ruta = '/crear/sorteo';
    montar(<R9Sorteo />);
    await screen.findByRole('group', { name: 'Diciembre 2026' });
    const dias = screen.getAllByRole('button').filter((b) => b.hasAttribute('data-fecha'));
    const validas = dias.filter((b) => b.getAttribute('aria-disabled') === 'false').map((b) => b.getAttribute('data-fecha')!);
    expect(validas).toEqual(['2026-12-11', '2026-12-18', '2026-12-25', '2027-01-01', '2027-01-08', '2027-01-15', '2027-01-22', '2027-01-29']);
    expect(validas.every((f) => diaSemana(f) === 5)).toBe(true);
    // Un jueves no se puede elegir: se explica por qué.
    fireEvent.click(screen.getByRole('button', { name: '17/12/2026, no disponible' }));
    expect(await screen.findByText('El 17/12/2026 no juega la Lotería de Medellín. Elige un viernes.')).toBeTruthy();
    expect(screen.getByRole('button', { name: '15/01/2027, elegida' })).toBeTruthy();
  });

  it('los días mínimos se cuentan desde la solicitud de autorización (A-16)', async () => {
    nav.ruta = '/crear/sorteo';
    montar(<R9Sorteo />);
    await screen.findByRole('group', { name: 'Diciembre 2026' });
    const texto = `El sorteo debe quedar al menos ${REGLAS.diasMinimosSorteo} días después de radicar la solicitud de autorización.`;
    const explica = document.getElementById('r9-explica')!;
    expect(explica.textContent).toContain(texto);
    expect(explica.textContent).toContain('Si la radicación se demora, la fecha puede tener que cambiar.');
    expect(document.body.textContent).not.toContain('días de hoy');
  });

  it('el calendario suma los días de revisión esperados al mínimo', async () => {
    nav.ruta = '/crear/sorteo';
    const base = crearRepositorioEjemplo();
    montar(<R9Sorteo />, { ...base, obtenerReglas: async () => ({ ...(await base.obtenerReglas()), diasRevisionEsperados: 7 }) });
    await screen.findByRole('group', { name: 'Diciembre 2026' });
    const validas = screen
      .getAllByRole('button')
      .filter((b) => b.hasAttribute('data-fecha') && b.getAttribute('aria-disabled') === 'false')
      .map((b) => b.getAttribute('data-fecha'));
    // 10/11/2026 + 30 + 7: el viernes 11/12/2026 ya no se ofrece; el primero es el 18/12/2026.
    expect(validas[0]).toBe('2026-12-18');
    expect(document.getElementById('r9-explica')!.textContent).toContain('más 7 días de revisión');
  });

  it('el cierre de ventas se lee del borrador: 05/02/2027 en la Lotería de Medellín → 04/02/2027 · 23:00', async () => {
    nav.ruta = '/crear/sorteo';
    const repo = crearRepositorioEjemplo();
    await repo.guardarBorrador({ ...borradorVacio(), boletos: 1000, precio: 80_000, premio: { valor: 32_000_000 }, loteria: 'medellin', fechaSorteo: '2027-02-05' });
    montar(<R9Sorteo />, repo);
    expect(await screen.findByText('04/02/2027 · 23:00')).toBeTruthy();
    expect(screen.getByText('Las ventas cierran el día hábil anterior al sorteo.')).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/horas antes|Tres horas/);
  });

  it('al elegir otra fecha se guarda el borrador y el cierre llega del repositorio', async () => {
    nav.ruta = '/crear/sorteo';
    const repo = crearRepositorioEjemplo();
    montar(<R9Sorteo />, repo);
    expect(await screen.findByText('14/01/2027 · 23:00')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '22/01/2027, disponible' }));
    expect(await screen.findByText('21/01/2027 · 23:00')).toBeTruthy();
    expect((await repo.obtenerBorrador())?.cierreVentas).toBe('2027-01-21T23:00:00-05:00');
  });

  it('se navega con las flechas del teclado', async () => {
    nav.ruta = '/crear/sorteo';
    montar(<R9Sorteo />);
    const elegida = await screen.findByRole('button', { name: '15/01/2027, elegida' });
    expect(elegida.tabIndex).toBe(0);
    elegida.focus();
    fireEvent.keyDown(elegida, { key: 'ArrowDown' });
    await waitFor(() => expect(document.activeElement?.getAttribute('data-fecha')).toBe('2027-01-22'));
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowLeft' });
    await waitFor(() => expect(document.activeElement?.getAttribute('data-fecha')).toBe('2027-01-21'));
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
    await waitFor(() => expect(document.activeElement?.getAttribute('data-fecha')).toBe('2027-01-22'));
    fireEvent.click(document.activeElement!);
    expect(await screen.findByRole('button', { name: '22/01/2027, elegida' })).toBeTruthy();
  });
});

describe('R13 · línea de tiempo desde rifa.linea', () => {
  it('con observaciones y autorizada, como en las mesas', async () => {
    const rifa = await crearRepositorioEjemplo().obtenerRifa('RF-00142');
    const obs = construirLinea(rifa.linea, corteDe(rifa.linea, rifa.estado, ''));
    expect(obs.map((p) => `${p.tipo}:${p.titulo}:${p.fecha ?? ''}`)).toEqual([
      'hecho:Enviada:2026-11-10',
      'hecho:En revisión:2026-11-10',
      'actual:Con observaciones:2026-11-12',
      'pendiente:Radicada ante el operador:',
      'pendiente:Autorizada:',
      'pendiente:En venta:',
    ]);
    const aut = construirLinea(rifa.linea, corteDe(rifa.linea, rifa.estado, 'autorizada'));
    expect(aut.map((p) => `${p.tipo}:${p.titulo}:${p.fecha ?? ''}:${p.nota ?? ''}`)).toEqual([
      'hecho:Enviada:2026-11-10:',
      'desvio:Con observaciones:2026-11-12:Pedimos la factura legible.',
      'hecho:Corregida:2026-11-12:Subiste la factura de nuevo.',
      'hecho:Radicada ante el operador:2026-11-14:',
      'actual:Autorizada:2026-11-20:',
      'pendiente:En venta::Desde que la publiques.',
    ]);
  });
});

describe('R12 · pagar y enviar (pasarela simulada)', () => {
  it('abre la pasarela, llama a pagarYEnviar y muestra el estado enviado', async () => {
    nav.ruta = '/crear/resumen';
    const repo = crearRepositorioEjemplo();
    montar(<R12Resumen />, repo);
    const pagar = await screen.findByRole('button', { name: 'Pagar y enviar a revisión' });
    expect(screen.getAllByText('$ 18.240.000').length).toBeGreaterThan(0);
    fireEvent.click(pagar);
    const pasarela = await screen.findByRole('dialog', { name: 'Pasarela de pagos' });
    expect(within(pasarela).getByText('Formulario seguro de la pasarela de pagos. Clover no ve estos datos.')).toBeTruthy();
    expect(within(pasarela).queryAllByRole('textbox')).toHaveLength(0);
    fireEvent.click(within(pasarela).getByRole('button', { name: 'Pagar' }));
    expect(await screen.findByText('Tu rifa está en revisión')).toBeTruthy();
    const rifas = await repo.listarRifas();
    expect(rifas).toHaveLength(2);
    expect(rifas[1]?.estado).toBe('En revisión');
    expect(await repo.obtenerBorrador()).toBeNull();
  });

  it('sin cupo, el repositorio lo rechaza y se muestra el aviso', async () => {
    nav.ruta = '/crear/resumen';
    montar(<R12Resumen />, crearRepositorioEjemplo({ sinCupo: true }));
    const pagar = await screen.findByRole('button', { name: 'Pagar y enviar a revisión' });
    expect((pagar as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText('Ya creaste 2 rifas en noviembre. Podrás crear otra desde el 01/12/2026.')).toBeTruthy();
    expect(screen.getByText('Podrás enviarla desde el 01/12/2026.')).toBeTruthy();
  });
});

describe('R13 · estado de la revisión', () => {
  it('mesa principal: con observaciones y «Corregir»; autorizada: «Publicar rifa» llama a publicarRifa', async () => {
    nav.ruta = '/rifas/RF-00142/revision';
    nav.params = '';
    const repo = crearRepositorioEjemplo();
    const { unmount } = render(
      <ProveedorDatos repo={repo}>
        <R13Revision id="RF-00142" />
      </ProveedorDatos>,
    );
    expect((await screen.findAllByText('Qué corregir')).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: 'Corregir' }).length).toBeGreaterThan(0);
    expect(screen.getAllByText('$ 18.240.000').length).toBeGreaterThan(0);
    unmount();
    nav.params = 'estado=autorizada';
    render(
      <ProveedorDatos repo={repo}>
        <R13Revision id="RF-00142" />
      </ProveedorDatos>,
    );
    const publicar = (await screen.findAllByRole('button', { name: 'Publicar rifa' }))[0]!;
    expect(screen.getAllByText('Res. 0000 de 2026').length).toBeGreaterThan(0);
    fireEvent.click(publicar);
    const dlg = await screen.findByRole('dialog', { name: '¿Publicar la rifa?' });
    // A-01: el cierre lo da la rifa (día hábil anterior al sorteo), no «N horas antes».
    expect(within(dlg).getByText('14/01/2027 · 23:00')).toBeTruthy();
    fireEvent.click(within(dlg).getByRole('button', { name: 'Publicar ahora' }));
    expect(await screen.findByText('Tu rifa está en venta.')).toBeTruthy();
    expect((await repo.obtenerRifa('RF-00142')).linea.at(-1)?.estado).toBe('En venta');
    nav.params = '';
  });
});
