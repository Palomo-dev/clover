import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AVISO_TELEFONO_REMITENTE, Burbuja, Hilo, Redactar } from './chat';
import type { Mensaje } from '@clover/datos-compradores';
import { crearRepositorioEjemplo } from '@clover/datos-compradores/ejemplo';
import { ponerRepositorio, ProveedorDatos } from '@/datos/proveedor';
import { claveDe, useHilo } from './hilo';
import { useNoLeidos } from '../navegacion';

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
          <Burbuja key={claveDe(m)} m={m} />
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

describe('C25 · El hilo sigue abajo', () => {
  /** jsdom no mide: el hilo mide 1.000 de alto y se ven 400. */
  function abrir() {
    const ver = (cuenta: number) => (
      <Hilo etiqueta="Mensajes" cuenta={cuenta} enviados={0}>
        <p>Hola</p>
      </Hilo>
    );
    const r = render(ver(1));
    const hilo = screen.getByRole('log', { name: 'Mensajes' });
    Object.defineProperty(hilo, 'scrollHeight', { value: 1000, configurable: true });
    Object.defineProperty(hilo, 'clientHeight', { value: 400, configurable: true });
    const mover = (a: number) => {
      hilo.scrollTop = a;
      fireEvent.scroll(hilo);
    };
    mover(600);
    return { hilo, mover, llega: () => r.rerender(ver(2)) };
  }

  it('si lo movió la carga de una foto, vuelve al final', () => {
    const { hilo, mover, llega } = abrir();
    mover(200);
    llega();
    expect(hilo.scrollTop).toBe(1000);
  });

  it('si la persona subió a leer, se queda donde estaba', () => {
    const { hilo, mover, llega } = abrir();
    fireEvent.wheel(hilo);
    mover(200);
    llega();
    expect(hilo.scrollTop).toBe(200);
  });
});

describe('C25 · Un chat abierto', () => {
  const mensaje = (id: string, autor: 'yo' | 'contraparte', texto: string) => ({ id, autor, texto, tipo: 'texto', conversacionId: 'c-motos-del-valle', fecha: '2026-12-29T20:10:00-05:00', estado: 'enviado' }) as Mensaje;

  it('trae lo que escriben los demás sin salir ni volver a entrar, y lo propio sale una vez', async () => {
    const lista = [mensaje('m-1', 'contraparte', 'Hola')];
    const base = crearRepositorioEjemplo();
    ponerRepositorio({
      ...base,
      modo: 'api',
      mensajes: () => Promise.resolve([...lista]),
      enviarMensaje: (_id: string, texto: string) => {
        const m = mensaje('m-2', 'yo', texto);
        lista.push(m, mensaje('m-3', 'contraparte', 'Respuesta automática: te escribimos mañana'));
        return Promise.resolve(m);
      },
    } as typeof base);
    render(<Conversacion />);
    await screen.findByText('Hola');
    const campo = screen.getByLabelText('Escribe un mensaje');
    fireEvent.change(campo, { target: { value: '¿Hacen envíos?' } });
    fireEvent.keyDown(campo, { key: 'Enter' });
    expect(await screen.findByText('Respuesta automática: te escribimos mañana')).toBeTruthy();
    expect(screen.getAllByText('¿Hacen envíos?')).toHaveLength(1);

    // Lo que llega después, sin que la persona haga nada.
    lista.push(mensaje('m-4', 'contraparte', 'Sí, a todo el país'));
    expect(await screen.findByText('Sí, a todo el país', undefined, { timeout: 9500 })).toBeTruthy();
    ponerRepositorio(base);
  }, 15000);

  it('la burbuja que sale es la misma que confirma el servidor: no se vuelve a pintar', async () => {
    const lista = [mensaje('m-1', 'contraparte', 'Hola')];
    const base = crearRepositorioEjemplo();
    let contestar: () => void = () => undefined;
    ponerRepositorio({
      ...base,
      modo: 'api',
      mensajes: () => Promise.resolve([...lista]),
      enviarMensaje: (_id: string, texto: string, con: { idCliente?: string } = {}) => {
        const m = { ...mensaje('m-2', 'yo', texto), ...(con.idCliente ? { idCliente: con.idCliente } : {}) };
        lista.push(m);
        return new Promise<Mensaje>((ok) => (contestar = () => ok(m)));
      },
    } as unknown as typeof base);
    render(<Conversacion />);
    await screen.findByText('Hola');
    const campo = screen.getByLabelText('Escribe un mensaje');
    fireEvent.change(campo, { target: { value: '¿Hacen envíos?' } });
    fireEvent.keyDown(campo, { key: 'Enter' });
    const sale = screen.getByText('¿Hacen envíos?');
    expect(screen.queryByText(/Enviando/)).toBeNull();
    contestar();
    await new Promise((r) => setTimeout(r, 300));
    expect(screen.getAllByText('¿Hacen envíos?')).toEqual([sale]);
    ponerRepositorio(base);
  });

  it('al leer, el número de Mensajes en el menú baja sin cambiar de página', async () => {
    let sinLeer = 2;
    const base = crearRepositorioEjemplo();
    ponerRepositorio({
      ...base,
      modo: 'api',
      conversaciones: () => Promise.resolve([{ id: 'c-motos-del-valle', noLeidos: sinLeer }]),
      mensajes: async () => {
        await new Promise((r) => setTimeout(r, 300));
        sinLeer = 0;
        return [mensaje('m-1', 'contraparte', 'Hola')];
      },
    } as unknown as typeof base);
    const Numero = () => <output>{`sin leer: ${useNoLeidos()}`}</output>;
    render(
      <ProveedorDatos>
        <Numero />
        <Conversacion />
      </ProveedorDatos>,
    );
    expect(await screen.findByText('sin leer: 2')).toBeTruthy();
    expect(await screen.findByText('sin leer: 0')).toBeTruthy();
    ponerRepositorio(base);
  });
});
