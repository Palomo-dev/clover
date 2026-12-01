import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AVISO_TELEFONO_REMITENTE, Burbuja, Hilo, Redactar } from './chat';
import { useHilo } from './hilo';

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/mensajes/c-motos-del-valle',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));

/** Conversación de C25 con el eco local del repositorio de ejemplo. */
function Conversacion() {
  const hilo = useHilo('c-motos-del-valle');
  return (
    <>
      <Hilo etiqueta="Mensajes" cuenta={hilo.todos.length}>
        {hilo.todos.map((m) => (
          <Burbuja key={m.id} m={m} />
        ))}
      </Hilo>
      <Redactar marcador="Escribe un mensaje" alEnviar={(t) => void hilo.enviar(t)} />
    </>
  );
}

afterEach(cleanup);

describe('C25 · Barra de escritura', () => {
  it('oculta el teléfono al enviar con Enter y se lo explica a quien escribió', async () => {
    render(<Conversacion />);
    await screen.findByText('Gracias. ¿Puedo comprar otro número por aquí?', undefined, { timeout: 3000 });

    const campo = screen.getByLabelText('Escribe un mensaje');
    fireEvent.change(campo, { target: { value: 'Mejor llámame al 300 123 4567' } });
    expect(screen.getByText('Parece un número de teléfono. Lo ocultaremos al enviar.')).toBeTruthy();

    // Mayús+Enter no envía.
    fireEvent.keyDown(campo, { key: 'Enter', shiftKey: true });
    expect((campo as HTMLTextAreaElement).value).toBe('Mejor llámame al 300 123 4567');

    fireEvent.keyDown(campo, { key: 'Enter' });
    expect((campo as HTMLTextAreaElement).value).toBe('');
    expect(await screen.findByText(AVISO_TELEFONO_REMITENTE, undefined, { timeout: 3000 })).toBeTruthy();
    expect(screen.queryByText(/300 123 4567/)).toBeNull();
    // El dato oculto se pinta sin corchetes; el del rifador (10:41) y el nuevo.
    expect(screen.getAllByText('teléfono oculto').length).toBeGreaterThanOrEqual(2);
  });

  it('el botón Enviar está inactivo sin texto', () => {
    render(<Redactar marcador="Escribe un mensaje" alEnviar={() => undefined} />);
    expect((screen.getByRole('button', { name: 'Enviar' }) as HTMLButtonElement).disabled).toBe(true);
  });
});
