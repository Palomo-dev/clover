import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { OpcionesAvisosNavegador } from '@clover/tokens/avisos-navegador';
import { crearRepositorioEjemplo } from '@clover/datos-rifadores';
import { AvisosDelNavegador } from './avisos-navegador';
import { ProveedorDatos } from './proveedor';
import { marcaSesion } from './sesion';

const { mantener, parar } = vi.hoisted(() => {
  const parar = vi.fn();
  return { parar, mantener: vi.fn((_: unknown) => parar) };
});
vi.mock('@clover/tokens/avisos-navegador', () => ({ mantenerAvisos: mantener }));
vi.mock('next/navigation', () => ({ usePathname: () => '/inicio' }));

beforeEach(() => vi.clearAllMocks());

describe('notificaciones de este navegador', () => {
  it('con la sesión abierta lo anota en la cuenta como web; al salir deja de mirar', async () => {
    marcaSesion.guardar('cookie-ejemplo');
    const repo = crearRepositorioEjemplo({ latencia: 0 });
    const registrar = vi.spyOn(repo, 'registrarTelefono');
    const { unmount } = render(<ProveedorDatos repo={repo}><AvisosDelNavegador /></ProveedorDatos>);
    const o = mantener.mock.calls[0]?.[0] as OpcionesAvisosNavegador;
    expect(o.app).toBe('rifadores');
    await o.registrar('este-navegador');
    expect(registrar).toHaveBeenCalledWith('este-navegador', 'web');
    expect(await o.llave()).toBeNull();
    unmount();
    expect(parar).toHaveBeenCalledOnce();
  });

  it('sin sesión no hace nada', () => {
    marcaSesion.guardar(null);
    render(<ProveedorDatos repo={crearRepositorioEjemplo({ latencia: 0 })}><AvisosDelNavegador /></ProveedorDatos>);
    expect(mantener).not.toHaveBeenCalled();
  });
});
