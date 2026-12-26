import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AvisoFlotante, BarraAccion, Columnas, Encabezado, EstadoErrorCarga, FilaMenu, MenuEmergente, OpcionMenu, TarjetaDeRifa, textoFaltan } from '.';
import type { Rifa } from '@clover/datos-compradores';

afterEach(cleanup);

const rifa = {
  id: 'moto-1',
  nombre: 'Moto Yamaha',
  categoria: 'Motos',
  precioBoleto: 80000,
  fechaSorteo: '2027-01-15T23:00:00-05:00',
  loteria: 'Medellín',
  cantidadBoletos: 1000,
  vendidos: 640,
  reservados: 18,
  estado: 'en_venta',
  nivel: 'verificada',
  rifadorNombre: 'Motos del Valle S.A.S.',
  rifadorVerificado: true,
} as unknown as Rifa;

describe('menú emergente', () => {
  const Perfil = () => (
    <MenuEmergente etiqueta="Tu cuenta" boton={(p) => <button {...p}>Abrir</button>}>
      <FilaMenu href="/perfil">Mi perfil</FilaMenu>
      <FilaMenu alElegir={() => {}}>Cerrar sesión</FilaMenu>
    </MenuEmergente>
  );

  it('dice si está abierto, se cierra con Escape y devuelve el foco', () => {
    render(<Perfil />);
    const boton = screen.getByRole('button', { name: 'Abrir' });
    expect(boton.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(boton);
    expect(boton.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('link', { name: 'Mi perfil' })).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('link', { name: 'Mi perfil' })).toBeNull();
    expect(document.activeElement).toBe(boton);
  });

  it('se cierra al tocar por fuera', () => {
    render(<Perfil />);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('link', { name: 'Mi perfil' })).toBeNull();
  });

  it('las opciones son radios y avisan al elegir', () => {
    const elegir = vi.fn();
    render(
      <MenuEmergente etiqueta="Ordenar" boton={(p) => <button {...p}>Ordenar</button>}>
        <OpcionMenu nombre="o" elegida alElegir={() => {}}>
          Para ti
        </OpcionMenu>
        <OpcionMenu nombre="o" elegida={false} alElegir={elegir}>
          Nuevas
        </OpcionMenu>
      </MenuEmergente>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Ordenar' }));
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Para ti' }).checked).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: 'Nuevas' }));
    expect(elegir).toHaveBeenCalledOnce();
  });
});

describe('página', () => {
  it('el encabezado pone el único h1 y el lateral tiene nombre', () => {
    render(
      <>
        <Encabezado titulo="Tus boletos" apoyo="3 activos" />
        <Columnas etiquetaLateral="Resumen" lateral={<p>Total</p>}>
          <p>Contenido</p>
        </Columnas>
      </>,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Tus boletos' })).toBeTruthy();
    expect(screen.getByRole('complementary', { name: 'Resumen' }).textContent).toBe('Total');
  });

  it('el error de carga deja reintentar', () => {
    const reintentar = vi.fn();
    render(<EstadoErrorCarga alReintentar={reintentar} />);
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(reintentar).toHaveBeenCalledOnce();
  });

  it('la barra de acción es una región con nombre', () => {
    render(<BarraAccion etiqueta="Reservar" valor="$ 160.000" accion={<button>Reservar 2</button>} />);
    expect(screen.getByRole('region', { name: 'Reservar' }).textContent).toContain('$ 160.000');
  });
});

describe('aviso flotante', () => {
  it('se anuncia y se va solo', () => {
    vi.useFakeTimers();
    const cerrar = vi.fn();
    render(<AvisoFlotante texto="Listo" alCerrar={cerrar} />);
    expect(screen.getByText('Listo')).toBeTruthy();
    act(() => void vi.advanceTimersByTime(5100));
    expect(cerrar).toHaveBeenCalled();
    vi.useRealTimers();
  });
});

describe('tarjeta de rifa', () => {
  it('enlaza a la ficha y el guardar es un botón aparte con estado', () => {
    const guardar = vi.fn();
    render(<TarjetaDeRifa rifa={rifa} guardada alGuardar={guardar} />);
    expect(screen.getByRole('link', { name: /Moto Yamaha/ }).getAttribute('href')).toBe('/rifas/moto-1');
    const boton = screen.getByRole('button', { name: 'Guardar Moto Yamaha' });
    expect(boton.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(boton);
    expect(guardar).toHaveBeenCalledOnce();
  });

  it('«Verificada por Clover» nunca habla de autorización ni de legalidad', () => {
    const { container } = render(<TarjetaDeRifa rifa={rifa} />);
    expect(container.textContent).toContain('Verificada por Clover');
    expect(container.textContent).not.toMatch(/legal|autorizad|oficial|coljuegos/i);
  });

  it('dice cuánto falta mientras está en venta y la fecha cuando ya no', () => {
    const ahora = new Date('2026-12-23T12:00:00-05:00');
    expect(textoFaltan(rifa, ahora)).toBe('Sortea en 23 días');
    expect(textoFaltan({ ...rifa, estado: 'sorteo_pendiente' }, ahora)).toBe('Sorteo 15/01/2027');
  });
});
