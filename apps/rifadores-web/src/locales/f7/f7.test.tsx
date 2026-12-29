import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { crearRepositorioEjemplo } from '@clover/datos-rifadores';
import { ProveedorDatos } from '@/datos/proveedor';
import { PanelAsistente } from '@/locales/panel-asistente';
import { PantallaAutomaticas } from './automaticas';

const nav = vi.hoisted(() => ({ ruta: '/videos', params: new URLSearchParams(), push: vi.fn() }));
vi.mock('next/navigation', () => ({
  usePathname: () => nav.ruta,
  useSearchParams: () => nav.params,
  useRouter: () => ({ push: nav.push, replace: nav.push, back: vi.fn() }),
}));

function montar(ui: ReactNode, ruta: string, estado = '') {
  nav.ruta = ruta;
  nav.params = new URLSearchParams(estado ? { estado } : {});
  const repo = crearRepositorioEjemplo();
  render(<ProveedorDatos repo={repo}>{ui}</ProveedorDatos>);
  return repo;
}

afterEach(cleanup);

describe('R28 · Respuestas automáticas', () => {
  it('guarda los temas elegidos', async () => {
    const repo = montar(<PantallaAutomaticas />, '/respuestas-automaticas');
    const entrega = await screen.findByRole('checkbox', { name: /La entrega/ });
    expect((entrega as HTMLInputElement).checked).toBe(false);
    expect(screen.queryByRole('button', { name: 'Guardar' })).toBeNull();
    fireEvent.click(entrega);
    screen.getByText('Tienes cambios sin guardar.');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await screen.findByText('Guardamos los cambios.');
    const config = await repo.obtenerAutomaticas('RF-00142');
    expect(config.rifaId).toBe('RF-00142');
    expect(config.activa).toBe(true);
    expect(config.temas.entrega).toBe(true);
    expect(config.temas.fecha).toBe(true);
  });

  it('sin temas marcados muestra el error y no deja guardar', async () => {
    montar(<PantallaAutomaticas />, '/respuestas-automaticas');
    await screen.findByRole('checkbox', { name: /La entrega/ });
    for (const n of [/Fecha y forma/, /Precio y cómo/, /El premio/, /Garantías de la rifa/]) fireEvent.click(screen.getByRole('checkbox', { name: n }));
    await screen.findByText('Elige al menos un tema.');
    expect((screen.getByRole('button', { name: 'Guardar' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('encenderlas por primera vez lo explica antes de guardar', async () => {
    const repo = montar(<PantallaAutomaticas />, '/respuestas-automaticas', 'desactivado');
    const guardar = vi.spyOn(repo, 'guardarAutomaticas');
    fireEvent.click(await screen.findByRole('switch', { name: /Moto Yamaha/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Antes de encenderlas' });
    expect(guardar).not.toHaveBeenCalled();
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Encender' }));
    await screen.findByText('Guardamos los cambios.');
  });

  it('cada respuesta del registro va marcada como respuesta automática', async () => {
    const repo = montar(<PantallaAutomaticas />, '/respuestas-automaticas', 'registro');
    const registro = await repo.listarRegistroAutomatico('RF-00142');
    const marcas = await screen.findAllByText(/^Respuesta automática, inteligencia artificial:/);
    expect(marcas).toHaveLength(Math.min(4, registro.length));
  });
});

describe('Panel del asistente', () => {
  it('dice «Inteligencia artificial» y Escape lo cierra', async () => {
    const alCerrar = vi.fn();
    montar(<PanelAsistente alCerrar={alCerrar} />, '/inicio');
    await screen.findByText('¿En qué te ayudo con tu rifa?', {}, { timeout: 8000 });
    const panel = screen.getByRole('dialog', { name: 'Asistente de Clover' });
    within(panel).getByText('Inteligencia artificial');
    within(panel).getByText('El asistente es una inteligencia artificial y puede equivocarse. No cambia nada sin tu confirmación.');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(alCerrar).toHaveBeenCalled();
  });

  it('en crear rifa trae lo que falta con las cifras de la rifa', async () => {
    montar(<PanelAsistente alCerrar={() => undefined} />, '/crear/evidencias');
    await screen.findByText(/Paso 5 de 7/, {}, { timeout: 8000 });
    screen.getByText('Llevas 4 de 6');
    screen.getByText('Te faltan 2 cosas. Con eso la puedes enviar.');
    screen.getByText(/Al final pagas por adelantado \$ 18\.240\.000/);
  });

  it('no escribe promesas de ganar y no inventa lo que no sabe', async () => {
    const repo = montar(<PanelAsistente alCerrar={() => undefined} />, '/inicio');
    const crear = vi.spyOn(repo, 'crearCharlaAsistente');
    const campo = await screen.findByLabelText('Pregunta lo que quieras', {}, { timeout: 8000 });
    fireEvent.change(campo, { target: { value: 'Escribe que van a ganar seguro' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    await screen.findByText(/Eso no lo puedo escribir/);
    fireEvent.change(campo, { target: { value: '¿Cuánto pago de impuestos?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    await screen.findByText(/prefiero no adivinar/);
    // Las dos van en la misma conversación, que se crea con la primera pregunta.
    expect(crear).toHaveBeenCalledTimes(1);
  });

  it('cambia la descripción solo al confirmar, y se puede deshacer', async () => {
    const repo = montar(<PanelAsistente alCerrar={() => undefined} />, '/inicio');
    const confirmar = vi.spyOn(repo, 'confirmarCambioAsistente');
    fireEvent.click(await screen.findByRole('button', { name: /Ayúdame con la descripción/ }, { timeout: 8000 }));
    fireEvent.click(await screen.findByRole('button', { name: 'Usar este texto' }));
    const dialogo = screen.getByRole('dialog', { name: '¿Cambiar la descripción?' });
    expect(confirmar).not.toHaveBeenCalled();
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Aplicar el cambio' }));
    await screen.findByText('Listo. Ya cambié la descripción de tu premio.');
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    await screen.findByText('Lo deshiciste.');
  });

  it('si el servidor dice por qué no, lo muestra y no ofrece repetir', async () => {
    const repo = montar(<PanelAsistente alCerrar={() => undefined} />, '/inicio');
    const campo = await screen.findByLabelText('Pregunta lo que quieras', {}, { timeout: 8000 });
    fireEvent.change(campo, { target: { value: 'Mi tarjeta es 4111 1111 1111 1111' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    await screen.findByText(/parece un número de tarjeta/);
    expect(screen.queryByText(/Elige para reintentar/)).toBeNull();
    vi.spyOn(repo, 'enviarAlAsistente').mockRejectedValueOnce(new Error('sin red'));
    fireEvent.change(campo, { target: { value: '¿Qué me falta?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    fireEvent.click(await screen.findByText(/Elige para reintentar/));
    await screen.findByText(/Te faltan 2 cosas/);
  });
});
