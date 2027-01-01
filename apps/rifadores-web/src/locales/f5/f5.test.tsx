import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { crearRepositorioEjemplo, NOTA_POR_VALIDAR, REGLAS, type RepositorioRifadores } from '@clover/datos-rifadores';
import { borradorVacio } from './ejemplo';
import { ProveedorDatos } from '@/datos/proveedor';
import { ProveedorAsistente } from './contexto';
import { R8Numeros } from './r8-numeros';
import { R9Sorteo } from './r9-sorteo';
import { R12Resumen } from './r12-resumen';
import { R13Revision } from './r13-revision';
import { construirLinea } from './linea';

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

const cuentas = () => screen.getByRole('complementary', { name: 'Tus cuentas' });
const regla = () => screen.getByRole('region', { name: /Regla del/ });
/** Texto con espacios normales (las cifras llevan espacio duro para no partirse). */
const texto = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\u00a0/g, ' ');

describe('R8 · cuentas en pantalla', () => {
  it('1.000 boletos a $ 80.000 con premio de $ 32.000.000', async () => {
    nav.ruta = '/crear/numeros';
    montar(<R8Numeros />);
    const precio = await screen.findByLabelText('Precio del boleto');
    fireEvent.click(screen.getByRole('radio', { name: '1.000' }));
    fireEvent.change(precio, { target: { value: '80000' } });
    expect(within(regla()).getByText('$ 80.000.000')).toBeTruthy();
    expect(within(regla()).getByText('$ 24.000.000')).toBeTruthy();
    expect(await within(regla()).findByText('Cumple. Tu premio supera el mínimo.')).toBeTruthy();
    const c = cuentas();
    // El adelanto va en el pie, junto a «Siguiente».
    expect(screen.getByText('$ 18.240.000')).toBeTruthy();
    // Si se vende todo, y lo que queda después del premio.
    expect(texto(within(c).getByRole('region', { name: 'Lo que te queda' }))).toContain('$ 59.440.000');
    expect(within(c).getByText('$ 27.440.000')).toBeTruthy();
    expect(texto(c)).toContain('$ 35.408.000');
    // El otro escenario, con su ganancia.
    fireEvent.click(within(within(c).getByRole('region', { name: 'Lo que te queda' })).getAllByRole('tab')[1]!);
    expect(within(c).getByText('$ 3.408.000')).toBeTruthy();
    // Lo que te queda se anuncia.
    expect(c.querySelector('[aria-live="polite"]')?.textContent).toContain('Te quedan');
    // «Supuesto» en premio mínimo, comisión, póliza y pasarela, y la nota.
    fireEvent.click(within(c).getByRole('button', { name: 'Cómo se calcula' }));
    const d = await screen.findByRole('dialog', { name: 'Cómo se calcula' });
    fireEvent.click(within(d).getByRole('tab', { name: 'Si vendes todo' }));
    expect(within(d).getAllByText('Supuesto')).toHaveLength(4);
    expect(texto(d)).toContain('Los valores finales los confirma Clover.');
    fireEvent.click(within(d).getByRole('button', { name: 'Entendido' }));
    expect((screen.getByRole('button', { name: 'Siguiente' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('con $ 120.000 aparece el aviso del 30 % y no deja seguir: «Ajustar» lleva al precio', async () => {
    nav.ruta = '/crear/numeros';
    montar(<R8Numeros />);
    const precio = await screen.findByLabelText('Precio del boleto');
    fireEvent.change(precio, { target: { value: '120000' } });
    const error = await screen.findByRole('alert');
    expect(texto(error)).toBe('Con este precio, el premio debe valer al menos $ 36.000.000. El tuyo vale $ 32.000.000. Baja el precio o la cantidad de boletos.');
    expect(precio.getAttribute('aria-invalid')).toBe('true');
    expect(screen.queryByRole('button', { name: 'Siguiente' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Ajustar' }));
    expect(document.activeElement).toBe(precio);
    const c = cuentas();
    expect(within(c).getByText('Las cuentas aparecen cuando cumplas la regla del', { exact: false })).toBeTruthy();
    expect(screen.queryByText('$ 18.240.000')).toBeNull();
    expect(within(regla()).getByText('$ 36.000.000')).toBeTruthy();
  });

  it('cambia en vivo con la cantidad: 100 boletos a $ 80.000 → total emitido $ 8.000.000', async () => {
    nav.ruta = '/crear/numeros';
    montar(<R8Numeros />);
    await screen.findByLabelText('Precio del boleto');
    fireEvent.click(screen.getByRole('radio', { name: '100' }));
    expect(within(regla()).getByText('$ 8.000.000')).toBeTruthy();
    const ayudas = [...document.querySelectorAll('.cl-campo__ayuda')].map((e) => e.textContent);
    expect(ayudas).toContain('Del 0000 al 0099. Ganan las dos últimas cifras del premio mayor.');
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

  it('con el parámetro, las cuentas suman la línea: 1 % de $ 11.200.000 de derechos = $ 112.000', async () => {
    nav.ruta = '/crear/numeros';
    montar(<R8Numeros />, conGastos(true));
    const precio = await screen.findByLabelText('Precio del boleto');
    fireEvent.click(screen.getByRole('radio', { name: '1.000' }));
    fireEvent.change(precio, { target: { value: '80000' } });
    const c = cuentas();
    const fila = within(c).getByText('Gastos de administración').parentElement!;
    expect(within(fila).getByText('$ 112.000')).toBeTruthy();
    expect(fila.textContent).toContain('de los derechos');
    // El adelanto la incluye: $ 18.240.000 + $ 112.000.
    expect(await screen.findByText('$ 18.352.000')).toBeTruthy();
    expect(within(c).queryByText('Impuesto de timbre')).toBeNull();
    fireEvent.click(within(c).getByRole('button', { name: 'Cómo se calcula' }));
    const d = await screen.findByRole('dialog', { name: 'Cómo se calcula' });
    expect(within(within(d).getByText('Gastos de administración').parentElement!).getByText('Regla legal')).toBeTruthy();
  });

  it('sin el parámetro, la pantalla queda igual: no hay línea de gastos', async () => {
    nav.ruta = '/crear/numeros';
    montar(<R8Numeros />, conGastos(false));
    const precio = await screen.findByLabelText('Precio del boleto');
    fireEvent.click(screen.getByRole('radio', { name: '1.000' }));
    fireEvent.change(precio, { target: { value: '80000' } });
    const c = cuentas();
    expect(await screen.findByText('$ 18.240.000')).toBeTruthy();
    expect(within(c).queryByText('Gastos de administración')).toBeNull();
    expect(within(c).queryByText('$ 112.000')).toBeNull();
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

  it('en ensayo aparece 100.000 con la nota y las cuentas se hacen con él', async () => {
    nav.ruta = '/crear/numeros';
    montar(<R8Numeros />, crearRepositorioEjemplo({ ensayo: true }));
    await screen.findByLabelText('Precio del boleto');
    const grande = await screen.findByRole('radio', { name: '100.000' });
    expect(screen.getByText(NOTA_POR_VALIDAR, { exact: false })).toBeTruthy();
    expect(grande.getAttribute('aria-describedby')).toBe('r8-nota-validar');
    fireEvent.click(grande);
    fireEvent.change(screen.getByLabelText('Precio del boleto'), { target: { value: '200' } });
    expect(within(regla()).getByText('$ 20.000.000')).toBeTruthy();
  });
});

describe('R9 · los días de la lotería', () => {
  const grupo = () => screen.findByRole('radiogroup', { name: '¿Cuándo se sortea?' });
  const disponibles = async () => within(await grupo()).getAllByRole('radio').map((b) => b.getAttribute('data-fecha')!);

  it('con la Lotería de Medellín se eligen los viernes a más de 30 días del 10/11/2026, y el festivo sale con su sábado', async () => {
    nav.ruta = '/crear/sorteo';
    montar(<R9Sorteo />);
    expect(await disponibles()).toEqual(['2026-12-11', '2026-12-18', '2026-12-26', '2027-01-02', '2027-01-08', '2027-01-15']);
    expect(screen.getByRole('radio', { name: /^Viernes 15 de enero/ }).getAttribute('aria-checked')).toBe('true');
    const corrida = screen.getByRole('radio', { name: /^Sábado 2 de enero/ });
    expect(corrida.textContent).toBe('Sábado 2 de eneroCierra la venta el jueves 31, 23:00El viernes 1 es festivo: la lotería juega el sábado');
    fireEvent.click(screen.getByRole('button', { name: 'Ver más fechas' }));
    expect(await disponibles()).toHaveLength(12);
  });

  it('una fecha guardada en que la lotería ya no juega no deja seguir', async () => {
    nav.ruta = '/crear/sorteo';
    const repo = crearRepositorioEjemplo();
    await repo.guardarBorrador({ ...borradorVacio(), boletos: 1000, precio: 80_000, premio: { valor: 32_000_000 }, loteria: 'medellin', fechaSorteo: '2027-01-01' });
    montar(<R9Sorteo />, repo);
    await grupo();
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Elige la fecha del sorteo.');
  });

  it('si las fechas no llegan, se dice y se puede intentar de nuevo', async () => {
    nav.ruta = '/crear/sorteo';
    const base = crearRepositorioEjemplo();
    let falla = true;
    montar(<R9Sorteo />, { ...base, fechasDeLoteria: (...a) => (falla ? Promise.reject(new Error('sin red')) : base.fechasDeLoteria(...a)) });
    expect(await screen.findByText('No pudimos traer las fechas')).toBeTruthy();
    falla = false;
    fireEvent.click(screen.getByRole('button', { name: 'Intentar de nuevo' }));
    expect(await disponibles()).toHaveLength(6);
  });

  it('los días mínimos se cuentan desde la solicitud de autorización (A-16)', async () => {
    nav.ruta = '/crear/sorteo';
    montar(<R9Sorteo />);
    await grupo();
    const explica = document.getElementById('r9-explica')!;
    expect(explica.textContent).toContain(`Al menos ${REGLAS.diasMinimosSorteo} días después de enviar la solicitud`);
    expect(explica.textContent).toContain('Si la revisión se demora, la fecha puede tener que cambiar.');
    expect(document.body.textContent).not.toContain('días de hoy');
  });

  it('las fechas suman los días de revisión esperados al mínimo', async () => {
    nav.ruta = '/crear/sorteo';
    const base = crearRepositorioEjemplo();
    montar(<R9Sorteo />, { ...base, obtenerReglas: async () => ({ ...(await base.obtenerReglas()), diasRevisionEsperados: 7 }) });
    const validas = await disponibles();
    // 10/11/2026 + 30 + 7: el viernes 11/12/2026 ya no se ofrece; el primero es el 18/12/2026.
    expect(validas[0]).toBe('2026-12-18');
    expect(document.getElementById('r9-explica')!.textContent).toContain('más 7 días de revisión');
  });

  it('el cierre de ventas se lee del borrador: 05/02/2027 en la Lotería de Medellín → 04/02/2027 · 23:00', async () => {
    nav.ruta = '/crear/sorteo';
    const repo = crearRepositorioEjemplo();
    await repo.guardarBorrador({ ...borradorVacio(), boletos: 1000, precio: 80_000, premio: { valor: 32_000_000 }, loteria: 'medellin', fechaSorteo: '2027-02-05' });
    montar(<R9Sorteo />, repo);
    expect(await screen.findByText('Las ventas cierran el 04/02/2027 a las 23:00, el día hábil anterior.')).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/horas antes|Tres horas/);
  });

  it('al elegir otra fecha se guarda el borrador y el cierre llega del repositorio', async () => {
    nav.ruta = '/crear/sorteo';
    const repo = crearRepositorioEjemplo();
    montar(<R9Sorteo />, repo);
    expect(await screen.findByText('Las ventas cierran el 14/01/2027 a las 23:00', { exact: false })).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Ver más fechas' }));
    fireEvent.click(screen.getByRole('radio', { name: /^Viernes 22 de enero/ }));
    expect(await screen.findByText('Las ventas cierran el 21/01/2027 a las 23:00', { exact: false })).toBeTruthy();
    expect((await repo.obtenerBorrador())?.cierreVentas).toBe('2027-01-21T23:00:00-05:00');
  });

  it('al azar, el calendario se navega con las flechas del teclado', async () => {
    nav.ruta = '/crear/sorteo';
    const repo = crearRepositorioEjemplo();
    await repo.guardarBorrador({ ...borradorVacio(), boletos: 1000, precio: 80_000, premio: { valor: 32_000_000 }, tipoSorteo: 'aleatorio', fechaSorteo: '2027-01-15', horaSorteo: '20:00' });
    montar(<R9Sorteo />, repo);
    // Buscar por nombre en un calendario entero tarda: con el computador ocupado, más que el segundo de siempre.
    const elegida = await screen.findByRole('button', { name: '15/01/2027, elegida' }, { timeout: 8000 });
    expect(elegida.tabIndex).toBe(0);
    elegida.focus();
    // El foco pasa con la tecla, no después: así dos flechas seguidas cuentan las dos.
    const flecha = (key: string, llega: string) => {
      fireEvent.keyDown(document.activeElement!, { key });
      expect(document.activeElement?.getAttribute('data-fecha')).toBe(llega);
    };
    flecha('ArrowDown', '2027-01-22');
    flecha('ArrowLeft', '2027-01-21');
    flecha('ArrowRight', '2027-01-22');
    fireEvent.click(document.activeElement!);
    expect(await screen.findByRole('button', { name: '22/01/2027, elegida' }, { timeout: 8000 })).toBeTruthy();
  }, 20_000);
});

describe('R13 · línea de tiempo desde rifa.linea', () => {
  it('con observaciones y autorizada, como en las mesas', async () => {
    const rifa = await crearRepositorioEjemplo({ cincoGarantias: true }).obtenerRifa('RF-00142');
    const resumen = (vista: Parameters<typeof construirLinea>[1]) => construirLinea(rifa, vista).map((p) => `${p.tipo}:${p.titulo}:${p.detalles[0] ?? ''}`);
    expect(resumen('observaciones')).toEqual([
      'hecho:Enviada:10/11/2026',
      'hecho:En revisión:10/11/2026',
      'observacion:Con observaciones:12/11/2026',
      'pendiente:Aprobada por Clover:',
      'pendiente:En venta:',
    ]);
    const aut = construirLinea(rifa, 'autorizada');
    expect(aut.map((p) => `${p.tipo}:${p.titulo}`)).toEqual([
      'hecho:Enviada',
      'hecho:Con observaciones',
      'hecho:En revisión',
      'hecho:Presentada ante el operador',
      'hecho:Autorizada',
      'actual:En venta',
    ]);
    expect(aut[1]?.detalles).toEqual(['Resuelta el 12/11/2026', 'Pedimos la factura legible.']);
    expect(aut[3]?.detalles).toEqual(['14/11/2026']);
    expect(aut[4]).toMatchObject({ detalles: [`20/11/2026 · ${rifa.autorizacion}`], resolucion: true });
    expect(aut[5]?.detalles).toEqual(['Cuando la publiques, hasta el 14/01/2027 a las 23:00']);
  });

  it('sin operador, la aprueba Clover: no hay pasos ante el operador', async () => {
    const sin = await crearRepositorioEjemplo().obtenerRifa('RF-00142');
    expect(sin.nivelGarantias).toBe('verificada');
    const titulos = construirLinea(sin, 'autorizada').map((p) => p.titulo);
    expect(titulos).toContain('Aprobada por Clover');
    expect(titulos).not.toContain('Presentada ante el operador');
    expect(titulos).not.toContain('Autorizada');
  });
});

describe('R12 · pagar y enviar (pasarela simulada)', () => {
  it('abre la pasarela, llama a pagarYEnviar y muestra el estado enviado', async () => {
    nav.ruta = '/crear/resumen';
    const repo = crearRepositorioEjemplo();
    montar(<R12Resumen />, repo);
    const pagar = await screen.findByRole('button', { name: 'Pagar y enviar' });
    fireEvent.click(await screen.findByRole('button', { name: 'Ver el detalle' }));
    expect(screen.getAllByText('$ 18.240.000').length).toBeGreaterThan(0);
    fireEvent.click(pagar);
    const pasarela = await screen.findByRole('dialog', { name: /Paga \$\s18\.240\.000/ });
    expect(within(pasarela).getByText('Clover no ve estos datos.', { exact: false })).toBeTruthy();
    expect(within(pasarela).queryAllByRole('textbox')).toHaveLength(0);
    fireEvent.click(within(pasarela).getByRole('button', { name: 'Ir a mi banco' }));
    expect(await screen.findByText('Tu rifa está en revisión', undefined, { timeout: 8000 })).toBeTruthy();
    const rifas = await repo.listarRifas();
    expect(rifas).toHaveLength(2);
    expect(rifas[1]?.estado).toBe('En revisión');
    expect(await repo.obtenerBorrador()).toBeNull();
  });

  it('sin cupo, el repositorio lo rechaza y se muestra el aviso', async () => {
    nav.ruta = '/crear/resumen';
    montar(<R12Resumen />, crearRepositorioEjemplo({ sinCupo: true }));
    expect(await screen.findByText('Puedes enviarla desde el 01/12/2026. Queda guardada, lista para ese día.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Pagar y enviar' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Pagas ahora' })).toBeNull();
  });
});

describe('R12 · al volver de la página de la pasarela', () => {
  afterEach(() => {
    nav.params = '';
  });
  const volver = (pago: Record<string, unknown>, estado: 'Borrador' | 'En revisión') => {
    nav.ruta = '/crear/resumen';
    nav.params = 'rifa=RF-00142&pago=PG-1';
    const repo = crearRepositorioEjemplo();
    const preguntas: string[][] = [];
    repo.resultadoPagoPrevio = async (id, referencia) => {
      preguntas.push([id, referencia]);
      return { rifa: { ...(await repo.obtenerRifa(id)), estado }, pago: { aprobado: false, referencia, simulado: false, monto: 18_240_000, medio: 'nequi', ...pago } };
    };
    montar(<R12Resumen />, repo);
    return preguntas;
  };

  it('aprobado: dice que la rifa está en revisión, con lo que se pagó', async () => {
    const preguntas = volver({ aprobado: true, pagadoEn: '2027-01-01T09:02:00-05:00' }, 'En revisión');
    expect(await screen.findByText('Tu rifa está en revisión')).toBeTruthy();
    expect(screen.getByText('Nequi')).toBeTruthy();
    expect(preguntas).toEqual([['RF-00142', 'PG-1']]);
  });

  it('rechazado: no se cobró nada y se puede intentar de nuevo', async () => {
    volver({}, 'Borrador');
    expect(await screen.findByText('Tu pago no se aprobó')).toBeTruthy();
    expect(screen.getByText('$ 18.240.000')).toBeTruthy();
    expect(screen.queryByText('Tu rifa está en revisión')).toBeNull();
    expect(screen.getByRole('button', { name: 'Intentar de nuevo' })).toBeTruthy();
  });

  it('pendiente: el banco lo está confirmando y no se ofrece pagar otra vez', async () => {
    volver({ pendiente: true }, 'Borrador');
    expect(await screen.findByText('Tu banco está confirmando el pago')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Intentar de nuevo' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Revisar el estado del pago' })).toBeTruthy();
  });
});

describe('R13 · estado de la revisión', () => {
  it('«Verificada por Clover»: aprobada sin pago previo, sin resolución y sin decir que está autorizada', async () => {
    nav.ruta = '/rifas/RF-00142/revision';
    nav.params = 'estado=autorizada';
    render(
      <ProveedorDatos repo={crearRepositorioEjemplo()}>
        <R13Revision id="RF-00142" />
      </ProveedorDatos>,
    );
    expect((await screen.findAllByRole('button', { name: 'Publicar rifa' })).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Clover aprobó tu rifa').length).toBeGreaterThan(0);
    expect(screen.queryByText('Res. 0000 de 2026', { exact: false })).toBeNull();
    expect(screen.queryByText('Tu rifa está autorizada')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Pagaste/ })).toBeNull();
    nav.params = '';
  });

  it('mesa principal: con observaciones y «Corregir»; autorizada: «Publicar rifa» llama a publicarRifa', async () => {
    nav.ruta = '/rifas/RF-00142/revision';
    nav.params = 'estado=observaciones';
    const repo = crearRepositorioEjemplo({ cincoGarantias: true });
    const { unmount } = render(
      <ProveedorDatos repo={repo}>
        <R13Revision id="RF-00142" />
      </ProveedorDatos>,
    );
    expect((await screen.findAllByRole('button', { name: /^Corregir/ })).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: /Pagaste \$\s18\.240\.000/ }).length).toBeGreaterThan(0);
    unmount();
    nav.params = 'estado=autorizada';
    render(
      <ProveedorDatos repo={repo}>
        <R13Revision id="RF-00142" />
      </ProveedorDatos>,
    );
    const publicar = (await screen.findAllByRole('button', { name: 'Publicar rifa' }))[0]!;
    expect(screen.getAllByText('Res. 0000 de 2026', { exact: false }).length).toBeGreaterThan(0);
    fireEvent.click(publicar);
    const dlg = await screen.findByRole('dialog', { name: '¿Publicar tu rifa?' });
    // A-01: el cierre lo da la rifa (día hábil anterior al sorteo), no «N horas antes».
    expect(within(dlg).getByText('14/01/2027 · 23:00')).toBeTruthy();
    fireEvent.click(within(dlg).getByRole('button', { name: 'Publicar ahora' }));
    expect(await screen.findByText('Tu rifa está al aire')).toBeTruthy();
    expect((await repo.obtenerRifa('RF-00142')).linea.at(-1)?.estado).toBe('En venta');
    nav.params = '';
  });
});
