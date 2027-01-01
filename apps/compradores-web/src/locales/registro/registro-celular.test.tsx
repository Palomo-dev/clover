/** «Tus datos» en celular: se escriben en una sola pantalla, se guardan como pide la norma y la edad se avisa antes de detener. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { REVISA_TU_EDAD, parametrosNorma, type Comprador, type EstadoRegistro, type RepositorioCompradores } from '@clover/datos-compradores';
import { DATOS_REVISION } from './registro-datos';

const h = vi.hoisted(() => ({ repo: null as unknown as RepositorioCompradores }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({}),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/perfil/registro',
}));
vi.mock('@/datos/proveedor', () => ({
  obtenerRepositorio: () => h.repo,
  useRepositorio: () => h.repo,
  useSesion: () => ({ comprador: null, cargando: false, refrescar: async () => {}, salir: async () => {}, marcarIngreso: async () => {} }),
  useHidratado: () => true,
  ensayo: false,
}));
// El marco trae la cabecera y los avisos de toda la web: aquí solo importa lo de adentro.
vi.mock('@/locales/f1/compra-celular', () => ({
  MarcoCompraCelular: ({ titulo, dock, children }: { titulo?: string; dock?: ReactNode; children: ReactNode }) => (
    <main>
      {titulo && <h1>{titulo}</h1>}
      {children}
      {dock}
    </main>
  ),
  SimboloGirando: () => null,
  TiempoReserva: () => null,
}));
vi.mock('@/locales/f2/camara', () => ({ VisorCamara: () => null }));

import { RegistroJugador } from './registro';

const original = window.matchMedia;
beforeEach(() => {
  window.sessionStorage.clear();
  window.matchMedia = ((q: string) => ({ matches: q.includes('767'), media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  window.scrollTo = () => undefined;
});
afterEach(() => {
  cleanup();
  window.matchMedia = original;
});

const COMPRADOR = { id: 'u-1', nombre: 'Laura', apellido: 'Restrepo', alias: 'laura.r', correo: 'laura@ejemplo.com', celular: '300 000 0000', intereses: [], siguiendo: [], mayorDeEdad: true } as unknown as Comprador;

function montar(estado: EstadoRegistro, guardarDatosJugador = vi.fn(async () => estado)) {
  h.repo = { parametros: async () => parametrosNorma(), guardarDatosJugador, buscarMunicipios: async () => [] } as unknown as RepositorioCompradores;
  const alTerminar = vi.fn();
  render(<RegistroJugador contexto="perfil" comprador={COMPRADOR} estado={estado} alTerminar={alTerminar} marco={{ atras: '/perfil/cuenta' }} />);
  return { guardarDatosJugador, alTerminar };
}
const COMPLETO = { completo: true, requiereConfirmacion: false, datos: DATOS_REVISION } as unknown as EstadoRegistro;

describe('«Tus datos» en celular', () => {
  it('empieza por la cédula y deja escribirlos', () => {
    montar({ completo: false, requiereConfirmacion: false } as unknown as EstadoRegistro);
    expect(screen.getByText('Escanea tu cédula')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Prefiero escribirlos' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(h.repo.guardarDatosJugador).not.toHaveBeenCalled();
    expect(screen.getByText('Elige el municipio donde vives.')).toBeTruthy();
  });

  it('guarda los nombres y las fechas como los pide la norma', async () => {
    const { guardarDatosJugador, alTerminar } = montar(COMPLETO);
    fireEvent.change(screen.getByLabelText('Apellidos'), { target: { value: 'De la Cruz Pérez' } });
    fireEvent.change(screen.getByLabelText('Fecha de expedición'), { target: { value: '05042012' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    await waitFor(() => expect(alTerminar).toHaveBeenCalled());
    expect(guardarDatosJugador).toHaveBeenCalledWith(expect.objectContaining({ primerApellido: 'De la Cruz', segundoApellido: 'Pérez', fechaExpedicion: '2012-04-05', autorizaDatos: true }));
  });

  it('con una fecha de menor de edad, primero pide revisarla y a la segunda se detiene', () => {
    const { guardarDatosJugador } = montar(COMPLETO);
    fireEvent.change(screen.getByLabelText('Fecha de nacimiento'), { target: { value: '01012020' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(screen.getByText(REVISA_TU_EDAD)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(screen.getByText('Aún no puedes comprar')).toBeTruthy();
    expect(guardarDatosJugador).not.toHaveBeenCalled();
  });
});
