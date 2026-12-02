/**
 * Sesión única (norma de Coljuegos, plan A-06) con repositorios falsos: cuando la sesión se reemplaza, el proveedor
 * quita a la persona, muestra «Abriste Clover en otro dispositivo» (con el texto de la API) y «Ingresar de nuevo»
 * lleva a `/ingresar?volver=<ruta actual>`. También si la pantalla recibe `ErrorDatos('sesion_reemplazada')` sin
 * aviso del repositorio. Lo escrito en un chat sigue ahí al volver.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ErrorDatos, type RepositorioCompradores } from '@clover/datos-compradores';
import { crearRepositorioEjemplo } from '@clover/datos-compradores/ejemplo';

const h = vi.hoisted(() => ({ push: vi.fn(), ruta: '/compra/r-1/pago' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: h.push, replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => h.ruta,
}));

import { ProveedorDatos, ponerRepositorio, useRepositorio, useSesion } from './proveedor';
import { avisarSesionPerdida, olvidarSesionPerdida } from './sesion-perdida';
import { Redactar } from '@/locales/f3/chat';

/** Pantalla mínima: dice quién tiene la sesión y pide los boletos (una llamada con sesión). */
function Pantalla() {
  const { comprador } = useSesion();
  const repo = useRepositorio();
  return (
    <>
      <p>{comprador ? `Sesión de ${comprador.nombre}` : 'Sin sesión'}</p>
      <button type="button" onClick={() => void repo.boletos().catch(() => undefined)}>
        Ver boletos
      </button>
    </>
  );
}

beforeEach(() => {
  window.history.pushState({}, '', '/compra/r-1/pago?medio=pse');
  h.push.mockClear();
});
afterEach(() => {
  cleanup();
  olvidarSesionPerdida();
  ponerRepositorio(null);
  window.sessionStorage.clear();
});

describe('Sesión única (A-06)', () => {
  it('con el aviso del repositorio: quita la sesión, avisa y lleva a ingresar con la ruta actual', async () => {
    ponerRepositorio(crearRepositorioEjemplo({ latenciaMs: 0, sesionReemplazada: true, alPerderSesion: avisarSesionPerdida }));
    render(
      <ProveedorDatos>
        <Pantalla />
      </ProveedorDatos>,
    );
    // La siguiente llamada con sesión (aquí, la primera lectura de la sesión) ya encuentra la sesión reemplazada.
    const dialogo = await screen.findByRole('dialog', { name: 'Abriste Clover en otro dispositivo' });
    expect(dialogo.textContent).toContain('cerramos esta sesión');
    expect(dialogo.textContent).toContain('Lo que tenías a medias sigue guardado');
    expect(await screen.findByText('Sin sesión')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ingresar de nuevo' }));
    expect(h.push).toHaveBeenCalledWith(`/ingresar?volver=${encodeURIComponent('/compra/r-1/pago?medio=pse')}`);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('si la pantalla recibe sesion_reemplazada sin aviso, igual muestra el texto de la API', async () => {
    const base = crearRepositorioEjemplo({ latenciaMs: 0 });
    const falso = new Proxy(base, {
      get(objetivo, clave, receptor) {
        if (clave === 'boletos') {
          return async () => {
            throw new ErrorDatos('sesion_reemplazada', 'Abriste Clover en otro dispositivo (texto de la API).');
          };
        }
        return Reflect.get(objetivo, clave, receptor);
      },
    }) as RepositorioCompradores;
    ponerRepositorio(falso);
    render(
      <ProveedorDatos>
        <Pantalla />
      </ProveedorDatos>,
    );
    await screen.findByText('Sesión de Laura');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Ver boletos' }));
    });
    expect(await screen.findByText('Abriste Clover en otro dispositivo (texto de la API).')).toBeTruthy();
    expect(screen.getByText('Sin sesión')).toBeTruthy();
    // «Ahora no» cierra el aviso sin navegar.
    fireEvent.click(screen.getByRole('button', { name: 'Ahora no' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(h.push).not.toHaveBeenCalled();
  });

  it('en una pantalla de ingreso, «Ingresar de nuevo» solo cierra el aviso', async () => {
    h.ruta = '/ingresar';
    try {
      ponerRepositorio(crearRepositorioEjemplo({ latenciaMs: 0 }));
      render(
        <ProveedorDatos>
          <Pantalla />
        </ProveedorDatos>,
      );
      await screen.findByText('Sesión de Laura');
      act(() => avisarSesionPerdida('reemplazada'));
      fireEvent.click(await screen.findByRole('button', { name: 'Ingresar de nuevo' }));
      expect(h.push).not.toHaveBeenCalled();
    } finally {
      h.ruta = '/compra/r-1/pago';
    }
  });

  it('lo escrito en un chat y no enviado sigue ahí al volver a la conversación', async () => {
    h.ruta = '/mensajes/c-motos-del-valle';
    try {
      const { unmount } = render(<Redactar marcador="Escribe un mensaje" alEnviar={() => undefined} />);
      fireEvent.change(screen.getByLabelText('Escribe un mensaje'), { target: { value: '¿La moto viene con SOAT?' } });
      unmount();
      render(<Redactar marcador="Escribe un mensaje" alEnviar={() => undefined} />);
      expect((screen.getByLabelText('Escribe un mensaje') as HTMLTextAreaElement).value).toBe('¿La moto viene con SOAT?');
      // Al enviar, el borrador se borra.
      fireEvent.keyDown(screen.getByLabelText('Escribe un mensaje'), { key: 'Enter' });
      cleanup();
      render(<Redactar marcador="Escribe un mensaje" alEnviar={() => undefined} />);
      expect((screen.getByLabelText('Escribe un mensaje') as HTMLTextAreaElement).value).toBe('');
    } finally {
      h.ruta = '/compra/r-1/pago';
    }
  });
});
