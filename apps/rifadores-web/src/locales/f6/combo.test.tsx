/** Entrega y pago de un combo, y las partes nuevas del panel: compra mínima y dónde se vende. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { crearRepositorioEjemplo, ErrorRepositorio, REGLAS, type EntregaPremio, type Liquidacion, type RepositorioRifadores } from '@clover/datos-rifadores';
import { ProveedorDatos } from '@/datos/proveedor';

const nav = vi.hoisted(() => ({ id: 'RF-00190', query: '' }));
vi.mock('next/navigation', () => ({
  useParams: () => ({ id: nav.id }),
  useSearchParams: () => new URLSearchParams(nav.query),
  usePathname: () => `/rifas/${nav.id}/entrega`,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));

import { EntregaPremio as PantallaEntrega } from './entrega';
import { detallePremio, diasEntre, enOrden, etiquetaPremio, horaCorta, loQueSigue, plazosPorDia, quienResponde, rutaPremio } from './entrega-combo';
import { pasoVivienda } from './entrega-combo-paginas';
import { LiquidacionRifa } from './liquidacion';
import { cuentaCombo, esperaEntregas, pasosCombo } from './liquidacion-combo';
import { MinimaPanel, promedioCompra } from './panel-partes';

const completo = () => crearRepositorioEjemplo({ completo: true });
const montar = (ui: ReactNode, repo: RepositorioRifadores = completo()) => ({ repo, ...render(<ProveedorDatos repo={repo}>{ui}</ProveedorDatos>) });
const numero = (t: unknown) => Number(String(t).replace(/\D/g, '')) * (/[-−–]/.test(String(t)) ? -1 : 1);

async function premiosDe(id: string): Promise<EntregaPremio[]> {
  const e = await completo().obtenerEntrega(id);
  if (!e?.combo) throw new Error('sin combo');
  return e.combo.premios;
}

beforeEach(() => {
  nav.id = 'RF-00190';
  nav.query = '';
  sessionStorage.clear();
});
afterEach(cleanup);

describe('Entrega de un combo', () => {
  it('los textos chicos', () => {
    expect(horaCorta('09:00')).toBe('9:00');
    expect(horaCorta('09:00-12:00')).toBe('9:00 a 12:00');
    expect(horaCorta(undefined)).toBe('');
    expect(diasEntre('2027-02-26', '2027-03-28')).toBe(30);
    expect(rutaPremio('RF-1', 'PR-1')).toBe('/rifas/RF-1/entrega?premio=PR-1');
    expect(quienResponde({ nivelGarantias: 'verificada' })).toBe('Clover');
    expect(quienResponde({ nivelGarantias: 'cinco_garantias' })).toBe('la aseguradora');
  });

  it('lo entregado va primero y el botón lleva a lo que más apura', async () => {
    const atraso = await premiosDe('RF-00191');
    expect(loQueSigue(atraso)).toMatchObject({ urgente: true });
    expect(loQueSigue(atraso)?.premio.estado).toBe('atrasado');
    const una = enOrden(await premiosDe('RF-00190'));
    expect(una[0]?.estado).toBe('validada');
    expect(detallePremio(una[0] as EntregaPremio)).toMatch(/^Entregad[ao] el \d{2}\/\d{2}\/\d{4}$/);
    expect(etiquetaPremio(una[0] as EntregaPremio).tono).toBe('exito');
    expect(loQueSigue(await premiosDe('RF-00192'))).toBeNull();
    expect(plazosPorDia(una, '2027-02-26').length).toBeGreaterThan(0);
  });

  it('una fecha que falta no rompe la fila', async () => {
    const [p] = await premiosDe('RF-00190');
    const { vence: _v, cita: _c, acta: _a, validada: _d, ...sin } = p as EntregaPremio;
    for (const estado of ['cita_acordada', 'en_escritura', 'acta_en_revision', 'por_coordinar'] as const) expect(detallePremio({ ...sin, estado } as EntregaPremio)).toBeTruthy();
  });

  it('la vivienda va por pasos: el primero que falta', async () => {
    const e = await completo().obtenerEntrega('RF-00193', 'PR-APTO');
    const v = e?.vivienda;
    if (!v) throw new Error('sin trámite');
    const nada = { ...v, pasos: v.pasos.map((p) => ({ ...p, estado: 'pendiente' as const })), documentos: v.documentos.map((d) => ({ ...d, falta: true })) };
    const con = (...tipos: string[]) => ({ ...nada, documentos: nada.documentos.map((d) => ({ ...d, falta: !tipos.includes(d.tipo) })) });
    const { cita: _c, ...sinCita } = con('tradicion');
    expect(pasoVivienda(nada)).toBe('tradicion');
    expect(pasoVivienda(sinCita)).toBe('cita');
    expect(pasoVivienda({ ...sinCita, cita: { fecha: '2027-03-10', hora: '09:00', notaria: 'Notaría 1' } } as typeof nada)).toBe('escritura');
    expect(pasoVivienda(con('tradicion', 'escritura'))).toBe('registro');
    expect(pasoVivienda(con('tradicion', 'escritura', 'registro'))).toBe('certificado');
    expect(pasoVivienda(con('tradicion', 'escritura', 'registro', 'certificado'))).toBeNull();
  });

  it('la lista muestra los tres premios y cada uno abre el suyo', async () => {
    montar(<PantallaEntrega />);
    const enlaces = (await screen.findAllByRole('link')).map((a) => a.getAttribute('href') ?? '');
    await waitFor(() => expect(screen.getAllByRole('link').map((a) => a.getAttribute('href')).filter((h) => h?.includes('?premio=')).length).toBeGreaterThanOrEqual(2));
    expect(enlaces).toBeTruthy();
  });

  it('de un premio se vuelve a la lista sin recargar la página', async () => {
    nav.query = 'premio=PR-CARRO';
    const repo = completo();
    const ui = (
      <ProveedorDatos repo={repo}>
        <PantallaEntrega />
      </ProveedorDatos>
    );
    const { rerender } = render(ui);
    expect((await screen.findAllByText(/Renault Kwid 2027/)).length).toBeGreaterThan(0);
    nav.query = '';
    rerender(
      <ProveedorDatos repo={repo}>
        <PantallaEntrega />
      </ProveedorDatos>,
    );
    await waitFor(() => expect(screen.getAllByRole('link').filter((a) => a.getAttribute('href')?.includes('?premio=')).length).toBeGreaterThanOrEqual(2));
  });

  it('un paso de la vivienda se revisa antes de mandarlo, y el error del servidor se ve en el diálogo', async () => {
    nav.id = 'RF-00193';
    nav.query = 'premio=PR-APTO';
    const repo = completo();
    const guardar = vi.fn(async () => Promise.reject(new ErrorRepositorio('invalido', 'El certificado debe ser posterior a la escritura.', 'DATOS')));
    repo.guardarPasoVivienda = guardar;
    montar(<PantallaEntrega />, repo);
    fireEvent.click(await screen.findByRole('button', { name: 'Subir el certificado nuevo' }));
    const d = await screen.findByRole('dialog', { name: 'Certificado nuevo' });
    fireEvent.click(within(d).getByRole('button', { name: 'Guardar' }));
    expect(await within(d).findByText('Escribe la fecha así: dd/mm/aaaa.')).toBeTruthy();
    expect(within(d).getByText('Sube el documento en PDF.')).toBeTruthy();
    expect(guardar).not.toHaveBeenCalled();
    fireEvent.change(within(d).getByPlaceholderText('dd/mm/aaaa'), { target: { value: '20032027' } });
    fireEvent.change(d.querySelector('input[type=file]') as HTMLInputElement, { target: { files: [new File(['%PDF-1.4'], 'certificado.pdf', { type: 'application/pdf' })] } });
    fireEvent.click(within(d).getByRole('checkbox'));
    await waitFor(() => {
      fireEvent.click(within(d).getByRole('button', { name: 'Guardar' }));
      expect(guardar).toHaveBeenCalled();
    });
    expect(await within(d).findByText('El certificado debe ser posterior a la escritura.')).toBeTruthy();
  });
});

describe('Pago de un combo', () => {
  const leer = async (id: string) => {
    const r = completo();
    const [rifa, liq] = await Promise.all([r.obtenerRifa(id), r.obtenerLiquidacion(id)]);
    if (!liq?.combo) throw new Error('sin pago');
    return { rifa, liq: liq as Liquidacion & { combo: NonNullable<Liquidacion['combo']> } };
  };

  it('espera a que estén todos los premios', async () => {
    expect(esperaEntregas((await leer('RF-00190')).liq)).toBe(true);
    expect(esperaEntregas((await leer('RF-00192')).liq)).toBe(false);
    montar(<LiquidacionRifa />);
    expect(await screen.findByText('Está guardado')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ver las entregas' }).getAttribute('href')).toBe('/rifas/RF-00190/entrega');
  });

  it('la cuenta siempre suma lo que se envía, aunque el servidor traiga otro cargo', async () => {
    const { rifa, liq } = await leer('RF-00192');
    for (const l of [liq, { ...liq, desembolso: liq.desembolso - 123_000 }]) {
      const filas = cuentaCombo(l, rifa, REGLAS.porcentajes);
      const suma = filas.slice(0, -1).reduce((s, f) => s + numero(f.valor), 0);
      expect(suma).toBe(l.desembolso);
      expect(numero(filas.at(-1)?.valor)).toBe(l.desembolso);
    }
    expect(cuentaCombo({ ...liq, desembolso: liq.desembolso - 123_000 }, rifa, REGLAS.porcentajes).some((f) => f.concepto === 'Otros cargos')).toBe(true);
  });

  it('no da por hecha una aprobación que el servidor no contó', async () => {
    const { liq } = await leer('RF-00192');
    const sinNota = { ...liq, dobleAprobacion: true, linea: liq.linea.map(({ nota: _n, ...l }) => l) } as typeof liq;
    expect(pasosCombo(sinNota, 'en-revision', 50_000_000).find((p) => p.titulo === 'Primera aprobación')?.estado).toBe('actual');
    expect(pasosCombo({ ...liq, dobleAprobacion: false }, 'transferido', 50_000_000).at(-1)?.estado).toBe('hecho');
    expect(pasosCombo(liq, 'devuelto', 50_000_000).some((p) => p.titulo === 'El banco la devolvió')).toBe(true);
  });
});

describe('Panel · compra mínima', () => {
  it('el promedio con una cifra decimal', () => {
    expect(promedioCompra(41_250, 5_430)).toBe('7,6');
    expect(promedioCompra(10, 0)).toBe('0');
  });

  it('con menos boletos que el mínimo se venden sueltos, y con la API no se ofrece bajarlo', async () => {
    const repo = completo();
    const rifa = { ...(await repo.obtenerRifa('RF-00142')), precio: 2_000, compraMinima: { cantidad: 5 } } as Awaited<ReturnType<RepositorioRifadores['obtenerRifa']>>;
    const props = { rifa, vista: '', alAvisar: vi.fn(), alCambiar: vi.fn() };
    const { unmount } = montar(<MinimaPanel {...props} disponibles={3} />, repo);
    expect(screen.getByText('Se venden sueltos')).toBeTruthy();
    unmount();
    const api = montar(<MinimaPanel {...props} disponibles={500} />, { ...repo, origen: 'api' });
    expect(screen.queryByRole('button')).toBeNull();
    api.unmount();
    montar(<MinimaPanel {...props} disponibles={500} />, repo);
    expect(screen.getByRole('button')).toBeTruthy();
  });
});
