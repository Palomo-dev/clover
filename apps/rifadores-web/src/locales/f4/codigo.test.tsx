/** El código que autoriza la cuenta bancaria, y la revisión del registro que hace el servidor antes de crear la cuenta. */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { crearRepositorioEjemplo, ErrorRepositorio, type CodigoEnviado } from '@clover/datos-rifadores';
import { ProveedorDatos } from '@/datos/proveedor';
import { aDonde, CajaCodigo, mensajeServidor, useCodigo } from './codigo';
import { DatosBancariosAlta } from './r5-banco';

const nav = vi.hoisted(() => ({ params: new URLSearchParams(), push: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ push: nav.push, replace: nav.replace }),
  useSearchParams: () => nav.params,
}));

const ENVIO: CodigoEnviado = { enviadoA: 'correo an***@ejemplo.com', canal: 'correo', otrosCanales: ['celular'], cifras: 4, segundosParaReenviar: 30 };
const falla = (codigoApi: string, mensaje: string) => new ErrorRepositorio('invalido', mensaje, codigoApi);
const escribir = (codigo: string) => fireEvent.paste(screen.getByLabelText(/Cifra 1 de/), { clipboardData: { getData: () => codigo } });

function Prueba({ usar, pedir = async () => ENVIO }: { usar: (c: string) => Promise<void>; pedir?: () => Promise<CodigoEnviado> }) {
  const c = useCodigo({ enviado: ENVIO, pedir, usar });
  return (
    <>
      <CajaCodigo c={c} />
      <button type="button" onClick={() => void c.verificar()}>
        Seguir
      </button>
    </>
  );
}
function montar(ui: ReactNode, repo = crearRepositorioEjemplo({ completo: true })) {
  return { repo, ...render(<ProveedorDatos repo={repo}>{ui}</ProveedorDatos>) };
}

beforeEach(() => {
  window.sessionStorage.clear();
  nav.params = new URLSearchParams();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Código', () => {
  it('dice a dónde se envió', () => {
    expect(aDonde(ENVIO)).toContain('an***@ejemplo.com');
    expect(aDonde({ enviadoA: 'celular terminado en 00', canal: 'celular' })).toBe('Escribe el código que enviamos por SMS al celular terminado en 00');
  });

  it('solo muestra el mensaje del servidor cuando el servidor respondió', () => {
    expect(mensajeServidor(falla('CODIGO_VENCIDO', 'Este código venció.'))).toBe('Este código venció.');
    expect(mensajeServidor(new ErrorRepositorio('red', 'fetch failed'))).toBeNull();
    expect(mensajeServidor(new Error('x'))).toBeNull();
  });

  it.each([
    ['CODIGO_INCORRECTO', 'El código no es correcto. Te quedan 2 intentos.'],
    ['CODIGO_VENCIDO', 'Este código venció. Pide uno nuevo.'],
    ['DEMASIADOS_INTENTOS', 'Hiciste demasiados intentos. Pide un código nuevo.'],
  ])('%s se ve con las palabras del servidor', async (codigo, mensaje) => {
    render(<Prueba usar={async () => Promise.reject(falla(codigo, mensaje))} />);
    escribir('1234');
    fireEvent.click(screen.getByText('Seguir'));
    expect(await screen.findByText(mensaje)).toBeTruthy();
  });

  it('sin conexión no culpa al código y lo deja escrito', async () => {
    render(<Prueba usar={async () => Promise.reject(new ErrorRepositorio('red', 'x'))} />);
    escribir('1234');
    fireEvent.click(screen.getByText('Seguir'));
    expect(await screen.findByText('No pudimos verificar el código. Revisa tu conexión: sigue escrito.')).toBeTruthy();
    expect((screen.getByLabelText(/Cifra 1 de/) as HTMLInputElement).value).toBe('1');
  });

  it('incompleto no se manda', async () => {
    const usar = vi.fn(async () => undefined);
    render(<Prueba usar={usar} />);
    fireEvent.click(screen.getByText('Seguir'));
    expect(await screen.findByText('Escribe las 4 cifras del código.')).toBeTruthy();
    expect(usar).not.toHaveBeenCalled();
  });
});

describe('R5 · la cuenta se guarda con un código', () => {
  it('pide el código, avisa si está mal y con el bueno guarda la cuenta', async () => {
    const { repo } = montar(<DatosBancariosAlta />);
    const guardar = vi.spyOn(repo, 'guardarCuentaBancaria');
    fireEvent.click(await screen.findByRole('button', { name: 'Guardar' }));
    await screen.findByLabelText(/Cifra 1 de/);
    expect(guardar).not.toHaveBeenCalled();
    escribir('000000');
    await waitFor(() => expect(guardar).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/El código no es correcto\. Te quedan \d intentos\./)).toBeTruthy();
    escribir('482931');
    expect(await screen.findByRole('heading', { name: 'Cuenta guardada' })).toBeTruthy();
    expect(guardar.mock.calls.at(-1)?.[0].codigo).toBe('482931');
  });

  it('si el servidor pide el código al guardar, no se pierde lo escrito', async () => {
    const repo = crearRepositorioEjemplo({ completo: true });
    repo.pedirCodigoCuenta = async () => Promise.reject(falla('LIMITE', 'Espera un minuto para pedir otro código.'));
    montar(<DatosBancariosAlta />, repo);
    fireEvent.click(await screen.findByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Espera un minuto para pedir otro código.')).toBeTruthy();
    expect(screen.getByLabelText('Número de cuenta')).toBeTruthy();
    await act(async () => undefined);
  });
});
