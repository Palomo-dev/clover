/**
 * C16 · Cuenta y soporte con un repositorio falso: datos sueltos (`datos_nominativos`), cambio de correo con código
 * (`destino_en_uso`, `codigo_invalido`), preferencias (`resultados` fija) y eliminar la cuenta con sus reglas.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { ErrorDatos, type Comprador, type RepositorioCompradores } from '@clover/datos-compradores';
import { crearRepositorioEjemplo } from '@clover/datos-compradores/ejemplo';

const h = vi.hoisted(() => ({
  repo: null as unknown as RepositorioCompradores,
  comprador: null as unknown,
  salir: null as unknown as () => Promise<void>,
  navegar: null as unknown as (ruta: string) => void,
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({}),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/perfil/cuenta',
}));
vi.mock('next/link', () => ({
  default: ({ href, children, ...resto }: { href: string; children: ReactNode }) => (
    <a href={href} {...resto}>
      {children}
    </a>
  ),
}));
vi.mock('@/datos/proveedor', () => ({
  obtenerRepositorio: () => h.repo,
  useRepositorio: () => h.repo,
  useSesion: () => ({ comprador: h.comprador, cargando: false, refrescar: async () => {}, salir: h.salir, marcarIngreso: async () => {} }),
  useHidratado: () => true,
  ensayo: false,
  ProveedorDatos: ({ children }: { children: ReactNode }) => children,
}));
vi.mock('@/locales/f2/piezas', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  navegarCompleto: (ruta: string) => h.navegar(ruta),
}));

import { CuentaYSoporte } from './cuenta';

/** El repositorio de ejemplo (sin latencia) con las operaciones de C16 en manos de la prueba. */
async function preparar(cambios: Partial<Record<keyof RepositorioCompradores, unknown>> = {}) {
  const base = crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: true });
  const laura = (await base.cuenta()).comprador;
  const falsos: Record<string, unknown> = {
    guardarNotificaciones: vi.fn(async () => {}),
    ...cambios,
  };
  h.repo = new Proxy(base, {
    get: (objetivo, clave, receptor) => (typeof clave === 'string' && clave in falsos ? falsos[clave] : Reflect.get(objetivo, clave, receptor)),
  });
  h.comprador = laura;
  h.salir = vi.fn(async () => {});
  h.navegar = vi.fn();
  render(<CuentaYSoporte />);
  await screen.findByRole('heading', { name: 'Tus datos' }, { timeout: 5000 });
  return { laura, falsos };
}

const dialogo = () => screen.getByRole('dialog');

beforeEach(() => window.sessionStorage.clear());
afterEach(cleanup);

describe('C16 · Tus datos', () => {
  it('el nombre no cambia con boletos emitidos (datos_nominativos)', async () => {
    const actualizarCuenta = vi.fn(async () => {
      throw new ErrorDatos('datos_nominativos', 'Tu nombre no se puede cambiar…');
    });
    await preparar({ actualizarCuenta });
    fireEvent.click(screen.getByRole('button', { name: /^Nombre: Laura Restrepo/ }));
    fireEvent.change(within(dialogo()).getByLabelText('Nombres'), { target: { value: 'Laura María' } });
    fireEvent.click(within(dialogo()).getByRole('button', { name: 'Guardar' }));
    expect(
      await within(dialogo()).findByText('Tu nombre no se puede cambiar porque tus boletos están a tu nombre. Si hay un error, abre un reclamo.'),
    ).toBeTruthy();
    expect(actualizarCuenta).toHaveBeenCalledWith({ nombre: 'Laura María', apellido: 'Restrepo' });
    expect(within(dialogo()).getByRole('button', { name: 'Abrir un reclamo' })).toBeTruthy();
  });

  it('cambia el alias con actualizarCuenta y avisa que se guardó', async () => {
    const actualizarCuenta = vi.fn(async (d: Partial<Comprador>) => ({ ...(h.comprador as Comprador), ...d }));
    await preparar({ actualizarCuenta });
    fireEvent.click(screen.getByRole('button', { name: /^Alias: laura\.r/ }));
    fireEvent.change(within(dialogo()).getByLabelText('Alias'), { target: { value: 'lau.r' } });
    fireEvent.click(within(dialogo()).getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Guardamos el cambio.')).toBeTruthy();
    expect(actualizarCuenta).toHaveBeenCalledWith({ alias: 'lau.r' });
    expect(screen.getByRole('button', { name: /^Alias: lau\.r\. Cambiar/ })).toBeTruthy();
  });

  it('el correo se cambia con un código enviado al correo nuevo', async () => {
    const pedirCambioContacto = vi.fn(async (nuevo: string) => {
      if (nuevo === 'otra@ejemplo.com') throw new ErrorDatos('destino_en_uso', 'Ese correo ya es de otra cuenta.');
      return { enviadoA: nuevo };
    });
    const confirmarCambioContacto = vi.fn(async (nuevo: string, codigo: string) => {
      if (codigo !== '123456') throw new ErrorDatos('codigo_invalido', 'El código no es correcto. Te quedan 2 intentos.');
      return { ...(h.comprador as Comprador), correo: nuevo };
    });
    const actualizarCuenta = vi.fn();
    await preparar({ pedirCambioContacto, confirmarCambioContacto, actualizarCuenta });
    fireEvent.click(screen.getByRole('button', { name: /^Correo: laura@ejemplo\.com/ }));

    // Ya es de otra cuenta.
    fireEvent.change(within(dialogo()).getByLabelText('Correo'), { target: { value: 'otra@ejemplo.com' } });
    fireEvent.click(within(dialogo()).getByRole('button', { name: 'Enviar código' }));
    expect(await within(dialogo()).findByText('Ese correo ya es de otra cuenta. Usa otro o ingresa con esa cuenta.')).toBeTruthy();

    // Correo libre: pide el código, uno malo y luego el bueno.
    fireEvent.change(within(dialogo()).getByLabelText('Correo'), { target: { value: 'laura.nueva@ejemplo.com' } });
    fireEvent.click(within(dialogo()).getByRole('button', { name: 'Enviar código' }));
    const codigo = await within(dialogo()).findByLabelText('Código de 6 cifras');
    expect(within(dialogo()).getByText('Te enviamos un correo con un código de 6 cifras.', { exact: false })).toBeTruthy();
    fireEvent.change(codigo, { target: { value: '000000' } });
    fireEvent.click(within(dialogo()).getByRole('button', { name: 'Guardar' }));
    expect(await within(dialogo()).findByText('El código no es correcto. Te quedan 2 intentos.')).toBeTruthy();
    fireEvent.change(within(dialogo()).getByLabelText('Código de 6 cifras'), { target: { value: '123456' } });
    fireEvent.click(within(dialogo()).getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByRole('button', { name: /^Correo: laura\.nueva@ejemplo\.com/ })).toBeTruthy();
    expect(pedirCambioContacto).toHaveBeenLastCalledWith('laura.nueva@ejemplo.com');
    expect(confirmarCambioContacto).toHaveBeenLastCalledWith('laura.nueva@ejemplo.com', '123456');
    // El correo nunca va por actualizarCuenta.
    expect(actualizarCuenta).not.toHaveBeenCalled();
  });
});

describe('C16 · Notificaciones', () => {
  it('guarda el interruptor con «Resultados» y «Pasos del premio» siempre activas', async () => {
    const { falsos } = await preparar();
    const resultados = screen.getByRole('switch', { name: /Resultados de mis sorteos/ });
    expect(resultados).toHaveProperty('checked', true);
    expect(resultados).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByRole('switch', { name: /Mensajes nuevos/ }));
    await waitFor(() => expect(falsos.guardarNotificaciones).toHaveBeenCalled());
    expect(falsos.guardarNotificaciones).toHaveBeenCalledWith(expect.objectContaining({ mensajes: false, resultados: true, pasosPremio: true }));
    expect(await screen.findByText('Guardamos el cambio.')).toBeTruthy();
  });
});

describe('C16 · Eliminar mi cuenta', () => {
  it('con boletos por sortear no deja seguir', async () => {
    const eliminarCuenta = vi.fn();
    await preparar({ eliminarCuenta });
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar mi cuenta' }));
    expect(within(dialogo()).getByRole('heading', { name: 'Todavía no puedes eliminar tu cuenta' })).toBeTruthy();
    expect(eliminarCuenta).not.toHaveBeenCalled();
  });

  it('si el servidor dice que hay rifas en curso, lo explica', async () => {
    const eliminarCuenta = vi.fn(async () => {
      throw new ErrorDatos('cuenta_con_rifas', 'No puedes eliminar tu cuenta mientras tengas rifas en curso.');
    });
    await preparar({ eliminarCuenta, boletos: async () => [] });
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar mi cuenta' }));
    const eliminar = within(dialogo()).getByRole('button', { name: 'Eliminar mi cuenta' });
    expect(eliminar).toHaveProperty('disabled', true);
    fireEvent.change(within(dialogo()).getByLabelText('Escribe ELIMINAR para confirmar'), { target: { value: 'eliminar' } });
    fireEvent.click(eliminar);
    expect(await within(dialogo()).findByText('No puedes eliminar tu cuenta mientras tengas rifas en curso. Escríbenos a soporte.')).toBeTruthy();
    expect(h.salir).not.toHaveBeenCalled();
  });

  it('sin nada pendiente, elimina, cierra la sesión y vuelve al inicio con el aviso', async () => {
    const eliminarCuenta = vi.fn(async () => {});
    await preparar({ eliminarCuenta, boletos: async () => [] });
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar mi cuenta' }));
    fireEvent.change(within(dialogo()).getByLabelText('Escribe ELIMINAR para confirmar'), { target: { value: 'ELIMINAR' } });
    fireEvent.click(within(dialogo()).getByRole('button', { name: 'Eliminar mi cuenta' }));
    await waitFor(() => expect(h.navegar).toHaveBeenCalledWith('/descubrir'));
    expect(eliminarCuenta).toHaveBeenCalledTimes(1);
    expect(h.salir).toHaveBeenCalledTimes(1);
    expect(window.sessionStorage.getItem('clover-aviso-al-llegar')).toBe('Tu cuenta fue eliminada.');
  });
});
