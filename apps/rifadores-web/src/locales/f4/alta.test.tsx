import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { crearRepositorioEjemplo } from '@clover/datos-rifadores';
import { ProveedorDatos } from '@/datos/proveedor';
import { Bienvenida } from './r1-bienvenida';
import { Registro } from './r2-registro';
import { VerificacionIdentidad } from './r3-identidad';
import { EstadoVerificacion } from './r4-estado';
import { DatosBancariosAlta, DatosBancariosMenu } from './r5-banco';

const nav = vi.hoisted(() => ({ params: new URLSearchParams(), push: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ push: nav.push, replace: nav.replace }),
  useSearchParams: () => nav.params,
}));

function montar(ui: ReactNode, repo = crearRepositorioEjemplo()) {
  return { repo, ...render(<ProveedorDatos repo={repo}>{ui}</ProveedorDatos>) };
}

beforeEach(() => {
  nav.params = new URLSearchParams();
  nav.push.mockReset();
  nav.replace.mockReset();
});
afterEach(cleanup);

describe('R1 · Bienvenida', () => {
  it('muestra las reglas y el ejemplo con las cifras de obtenerReglas', async () => {
    montar(<Bienvenida />);
    await waitFor(() => expect(screen.getAllByText('14 %').length).toBeGreaterThan(0));
    expect(screen.getAllByText('40 %').length).toBeGreaterThan(0);
    expect(screen.getAllByText('$ 11.200.000').length).toBeGreaterThan(0);
    expect(screen.getAllByText('$ 32.000.000').length).toBeGreaterThan(0);
    expect(screen.getAllByText('$ 1.120.000').length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: 'Crear cuenta' })[0]?.getAttribute('href')).toBe('/registro');
  });
});

describe('R2 · Registro', () => {
  it('el formulario lleno envía el código y pasa a R2.1', async () => {
    montar(<Registro paso={null} />);
    const boton = await screen.findAllByRole('button', { name: 'Continuar' });
    fireEvent.click(boton[0]!);
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith('/registro?paso=codigo'));
  });

  it('marca los errores de campo con el resumen arriba', async () => {
    nav.params = new URLSearchParams('estado=errores');
    montar(<Registro paso={null} />);
    const resumen = await screen.findByText((_, el) => el?.tagName === 'P' && el.textContent === 'Revisa 3 datos para seguir.');
    expect(resumen).toBeTruthy();
    expect(screen.getByText('Revisa el correo. Debe verse así: nombre@empresa.com')).toBeTruthy();
    expect(screen.getByText('Revisa el NIT: son 9 dígitos y el dígito de verificación, así: 900.000.000-0.')).toBeTruthy();
    expect(screen.getByText('Acepta los términos para seguir.')).toBeTruthy();
    expect(screen.getByLabelText('Correo electrónico').getAttribute('aria-invalid')).toBe('true');
  });

  it('R2.1 muestra el error con el código 000000 del repositorio', async () => {
    montar(<Registro paso="codigo" />);
    const primera = await screen.findByLabelText('Dígito 1');
    fireEvent.change(primera, { target: { value: '000000' } });
    const alerta = await screen.findByRole('alert');
    expect(alerta.textContent).toBe('El código no coincide. Te quedan 2 intentos.');
    expect(nav.replace).not.toHaveBeenCalled();
  });

  it('R2.1 con un código válido pasa a la verificación de identidad', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    montar(<Registro paso="codigo" />);
    fireEvent.change(await screen.findByLabelText('Dígito 1'), { target: { value: '481027' } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600);
    });
    expect(nav.replace).toHaveBeenCalledWith('/identidad');
    vi.useRealTimers();
  });
});

describe('R3 · Verificación de identidad', () => {
  it('una imagen local de la cédula se lee y muestra los datos del representante', async () => {
    montar(<VerificacionIdentidad />);
    const entrada = await screen.findByLabelText('Elegir la foto de la cédula');
    const foto = new File(['x'], 'cedula-frente.png', { type: 'image/png' });
    fireEvent.change(entrada, { target: { files: [foto] } });
    expect(await screen.findByText('Se lee bien')).toBeTruthy();
    expect(screen.getByText(/Leímos: Andrés Gómez · C.C./).textContent).toContain('0.000.000.000');
    fireEvent.click(screen.getByRole('button', { name: 'Usar esta foto' }));
    expect(await screen.findByText('Ahora el reverso')).toBeTruthy();
  });

  it('con todo listo envía la verificación y pasa a R4', async () => {
    nav.params = new URLSearchParams('estado=todo-listo');
    const { repo } = montar(<VerificacionIdentidad />);
    const enviar = vi.spyOn(repo, 'enviarIdentidad');
    fireEvent.click(await screen.findByRole('button', { name: 'Enviar' }));
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/identidad/estado'));
    expect(enviar.mock.calls[0]?.[0].autorizaBiometricos).toBe(true);
  });
});

describe('R4 · Estado de la verificación', () => {
  it('aprobada con las fechas de obtenerVerificacion', async () => {
    montar(<EstadoVerificacion />);
    expect(await screen.findByText('Identidad verificada')).toBeTruthy();
    expect(screen.getAllByText('04/03/2025 · 10:12').length).toBe(1);
    expect(screen.getAllByText('04/03/2025 · 10:15').length).toBe(2);
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(nav.push).toHaveBeenCalledWith('/banco');
  });

  it('en revisión manual muestra la fecha límite que calcula la API (días hábiles y festivos)', async () => {
    nav.params = new URLSearchParams('estado=revision');
    const repo = crearRepositorioEjemplo();
    const base = await repo.obtenerVerificacion();
    repo.obtenerVerificacion = async () => ({
      ...base!,
      estado: 'En revisión manual',
      respuestaEstimada: { etiqueta: 'Te respondemos antes de', en: '2026-12-09T18:00:00-05:00', texto: 'Martes 09/12/2026 · 18:00', pie: '' },
    });
    montar(<EstadoVerificacion />, repo);
    expect(await screen.findByText('09/12/2026 · 18:00')).toBeTruthy();
  });

  it('rechazada muestra el motivo y lleva a corregir el reverso', async () => {
    nav.params = new URLSearchParams('estado=rechazada');
    montar(<EstadoVerificacion />);
    expect(await screen.findByText('El reverso de la cédula quedó cortado: no se ven los números de la parte de abajo.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Corregir la foto del reverso' }));
    expect(nav.push).toHaveBeenCalledWith('/identidad?paso=reverso');
  });
});

describe('R5 · Datos bancarios', () => {
  it('guarda la cuenta y avisa', async () => {
    const { repo } = montar(<DatosBancariosAlta />);
    const guardar = vi.spyOn(repo, 'guardarCuentaBancaria');
    fireEvent.click(await screen.findByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Cuenta guardada. La confirmamos en máximo 1 día hábil.')).toBeTruthy();
    expect(guardar.mock.calls[0]?.[0]).toMatchObject({ titular: 'Motos del Valle S.A.S.', documentoTitular: '900.000.000-0', tipo: 'Corriente' });
  });

  it('titular que no coincide deja Guardar deshabilitado', async () => {
    nav.params = new URLSearchParams('estado=titular');
    montar(<DatosBancariosAlta />);
    expect(await screen.findByText('La cuenta no está a nombre de Motos del Valle S.A.S.')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Guardar' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('la certificación se sube al elegirla y se guarda su referencia', async () => {
    const { repo } = montar(<DatosBancariosMenu />);
    const subir = vi.spyOn(repo, 'subirArchivo');
    const guardar = vi.spyOn(repo, 'guardarCuentaBancaria');
    const entrada = (await screen.findByLabelText('Certificación bancaria', { selector: 'input' })) as HTMLInputElement;
    fireEvent.change(entrada, { target: { files: [new File(['%PDF-1.4'], 'certificacion.pdf', { type: 'application/pdf' })] } });
    await waitFor(() => expect(subir).toHaveBeenCalledWith('certificacion_bancaria', expect.any(File), 'certificacion.pdf'));
    await waitFor(() => expect(screen.queryByText('Subiendo la certificación…')).toBeNull());
    fireEvent.change(screen.getByLabelText('Banco'), { target: { value: 'Banco Ejemplo' } });
    fireEvent.click(screen.getByRole('radio', { name: 'Ahorros' }));
    fireEvent.change(screen.getByLabelText('Número de cuenta'), { target: { value: '0011223344' } });
    fireEvent.change(screen.getByLabelText('Confirma el número de cuenta'), { target: { value: '0011223344' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(guardar).toHaveBeenCalled());
    expect(guardar.mock.calls[0]?.[0].certificacion).toBe('ARC-EJEMPLO0001');
  });

  it('un archivo que no sirve muestra el mensaje de la API y no se sube', async () => {
    const { repo } = montar(<DatosBancariosMenu />);
    const subir = vi.spyOn(repo, 'subirArchivo');
    const entrada = (await screen.findByLabelText('Certificación bancaria', { selector: 'input' })) as HTMLInputElement;
    fireEvent.change(entrada, { target: { files: [new File(['hola'], 'notas.txt', { type: 'text/plain' })] } });
    expect(await screen.findByText('Este archivo no es JPG, PDF o PNG. Sube un archivo JPG, PDF o PNG.')).toBeTruthy();
    expect(subir).not.toHaveBeenCalled();
  });

  it('desde el menú exige los datos con los textos de la app', async () => {
    montar(<DatosBancariosMenu />);
    fireEvent.click(await screen.findByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Elige el banco.')).toBeTruthy();
    expect(screen.getByText('Elige si es de ahorros o corriente.')).toBeTruthy();
    expect(screen.getByText('Escribe el número de cuenta completo.')).toBeTruthy();
    expect(screen.getByText('Sube la certificación bancaria.')).toBeTruthy();
  });
});
