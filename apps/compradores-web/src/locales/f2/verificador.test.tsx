import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { crearRepositorioEjemplo } from '@clover/datos-compradores/ejemplo';
import { codigoDeQr, formatearCodigo, Verificador } from './verificador';
import { premioCorto } from './formato';
import { reclamoDemo, variantePremio } from './premio';

afterEach(cleanup);

function escribir(valor: string) {
  const campo = screen.getByLabelText('Código de verificación');
  fireEvent.change(campo, { target: { value: valor } });
  return campo as HTMLInputElement;
}

describe('C15 · Verificador público', () => {
  it('con un código válido (y su sello) muestra la rifa, el número y el titular con iniciales, sin el apellido', async () => {
    render(<Verificador repo={crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: false })} />);
    const campo = escribir('clv04277kq2');
    expect(campo.value).toBe('CLV-0427-7KQ2');
    fireEvent.click(screen.getByRole('button', { name: 'Verificar' }));
    // TC2b: el ejemplo trae el sello con el código.
    expect(await screen.findByRole('heading', { name: 'Es real' })).toBeTruthy();
    expect(screen.getAllByText('Moto Yamaha MT-03 2027').length).toBeGreaterThan(0);
    expect(screen.getAllByText('0427').length).toBeGreaterThan(0);
    expect(screen.getByText(/Laura R\./)).toBeTruthy();
    expect(screen.getByText(/Participa en el sorteo/)).toBeTruthy();
    expect(screen.getAllByText('Vendido').length).toBeGreaterThan(0);
    expect(screen.getByRole('heading', { name: 'Historia de la rifa' })).toBeTruthy();
    // Solo iniciales y los últimos cuatro del documento (TC2b): nunca el apellido completo.
    expect(document.body.textContent).not.toContain('Restrepo');
  });

  it('con un código que no existe muestra «No encontramos ese código» y no muestra historial', async () => {
    render(<Verificador repo={crearRepositorioEjemplo({ latenciaMs: 0 })} />);
    escribir('CLV-0427-7KQ9');
    fireEvent.click(screen.getByRole('button', { name: 'Verificar' }));
    expect(await screen.findByRole('heading', { name: 'No encontramos ese código' })).toBeTruthy();
    expect(screen.getByText('Si alguien te vendió un boleto por fuera de Clover, no es válido.')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Historia de la rifa' })).toBeNull();
  });

  it('con un código mal formado (completo) también da «no válido»', async () => {
    render(<Verificador repo={crearRepositorioEjemplo({ latenciaMs: 0 })} />);
    escribir('CLV-04X7-7KQ2');
    fireEvent.click(screen.getByRole('button', { name: 'Verificar' }));
    expect(await screen.findByRole('heading', { name: 'No encontramos ese código' })).toBeTruthy();
  });

  it('con un boleto anulado muestra «Está anulado», su motivo y el historial, sin titular', async () => {
    render(<Verificador repo={crearRepositorioEjemplo({ latenciaMs: 0 })} />);
    escribir('CLV-0311-9TX4');
    fireEvent.click(screen.getByRole('button', { name: 'Verificar' }));
    expect(await screen.findByRole('heading', { name: 'Está anulado' })).toBeTruthy();
    expect(screen.getAllByText('0311').length).toBeGreaterThan(0);
    expect(screen.getByText('Anulado el')).toBeTruthy();
    expect(screen.getByText('Motivo')).toBeTruthy();
    expect(screen.queryByText('Titular')).toBeNull();
    expect(screen.getByText('Ya no participa. Ese número no se vuelve a vender.')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Historia de la rifa' })).toBeTruthy();
  });

  it('«Verificar» está inactivo sin código; incompleto, avisa el formato al salir del campo o al enviarlo y no consulta', () => {
    render(<Verificador repo={crearRepositorioEjemplo({ latenciaMs: 0 })} />);
    expect((screen.getByRole('button', { name: 'Verificar' }) as HTMLButtonElement).disabled).toBe(true);
    const campo = escribir('CLV-0427');
    fireEvent.blur(campo);
    expect(screen.getByText('Escribe el código completo: CLV-0000-XXXX.')).toBeTruthy();
    escribir('CLV-042');
    expect(screen.queryByText('Escribe el código completo: CLV-0000-XXXX.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Verificar' }));
    expect(screen.getByText('Escribe el código completo: CLV-0000-XXXX.')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Tres formas de comprobarlo' })).toBeTruthy();
    expect(campo.getAttribute('aria-invalid')).toBe('true');
  });

  it('desde el QR (?codigo=) verifica sin pulsar el botón', async () => {
    render(<Verificador repo={crearRepositorioEjemplo({ latenciaMs: 0 })} codigoInicial="CLV-0427-7KQ2" />);
    expect(await screen.findByRole('heading', { name: 'Es real' })).toBeTruthy();
  });

  it('«Verificar otro» limpia el campo y el resultado', async () => {
    render(<Verificador repo={crearRepositorioEjemplo({ latenciaMs: 0 })} codigoInicial="CLV-0427-7KQ2" />);
    await screen.findByRole('heading', { name: 'Es real' });
    fireEvent.click(screen.getAllByRole('button', { name: 'Verificar otro' })[0]!);
    expect((screen.getByLabelText('Código de verificación') as HTMLInputElement).value).toBe('');
    expect(screen.queryByRole('heading', { name: 'Es real' })).toBeNull();
  });
});

describe('Lógica del flujo 2', () => {
  it('lee el código de un enlace de QR y descarta QR ajenos', () => {
    expect(codigoDeQr('https://clover.example/v/CLV-0427-7KQ2')).toBe('CLV-0427-7KQ2');
    expect(codigoDeQr('https://otra.example/pago')).toBeNull();
    expect(formatearCodigo('CLV-00427-7KQ2')).toBe('CLV-00427-7KQ2');
    // Un boleto de prueba viejo puede traer «ENSAYO-» delante: se conserva entero.
    expect(formatearCodigo('ENSAYO-CLV-0427-7KQ2')).toBe('ENSAYO-CLV-0427-7KQ2');
    expect(formatearCodigo('ensayo clv04277kq2')).toBe('ENSAYO-CLV-0427-7KQ2');
    expect(formatearCodigo('ENSAYO-CLV-00427-7KQ2')).toBe('ENSAYO-CLV-00427-7KQ2');
  });

  it('nombra el premio con su artículo', () => {
    expect(premioCorto({ nombre: 'Nevera Samsung 400 L' })).toBe('la nevera');
    expect(premioCorto({ nombre: 'iPhone 17 Pro' })).toBe('el iPhone');
  });

  it('elige la variante del premio según los pasos y el plazo', async () => {
    const repo = crearRepositorioEjemplo({ latenciaMs: 0 });
    const r = await repo.reclamo('b-0058');
    const hoy = new Date('2026-11-30T12:00:00-05:00');
    expect(variantePremio(reclamoDemo(r, 'inicial'), hoy)).toBe('inicial');
    expect(variantePremio(reclamoDemo(r, 'propuesta'), hoy)).toBe('propuesta');
    expect(variantePremio(reclamoDemo(r, 'declaracion'), hoy)).toBe('declaracion');
    expect(variantePremio(reclamoDemo(r, 'vencido'), hoy)).toBe('vencido');
  });
});
