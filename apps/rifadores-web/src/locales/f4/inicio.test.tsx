import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { crearRepositorioEjemplo } from '@clover/datos-rifadores';
import { ProveedorDatos } from '@/datos/proveedor';
import { MisRifas } from './mis-rifas';
import { Inicio, nombreCorto } from './r6-inicio';
import { rutaDeRifa } from './rutas';

const nav = vi.hoisted(() => ({ params: new URLSearchParams() }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/inicio',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => nav.params,
}));

beforeEach(() => {
  nav.params = new URLSearchParams();
});
afterEach(cleanup);

function montar(ui: ReactNode, repo = crearRepositorioEjemplo()) {
  return render(<ProveedorDatos repo={repo}>{ui}</ProveedorDatos>);
}

describe('R6 · Inicio', () => {
  it('muestra ventas de hoy, la rifa en venta, el siguiente paso y los pendientes desde el repositorio', async () => {
    montar(<Inicio />);
    const ventas = await screen.findByRole('region', { name: 'Ventas de hoy' });
    expect(within(ventas).getByText('38 boletos')).toBeTruthy();
    expect(within(ventas).getByText('$ 3.040.000')).toBeTruthy();
    expect(within(ventas).getByRole('img', { name: /Boletos vendidos por día: .*Hoy 38/ })).toBeTruthy();
    const rifas = screen.getByRole('region', { name: 'Rifas activas' });
    expect(within(rifas).getByText('640 de 1.000 vendidos')).toBeTruthy();
    expect(within(rifas).getByRole('progressbar', { name: /Moto Yamaha/ }).getAttribute('aria-valuenow')).toBe('64');
    expect(within(rifas).getByText('$ 51.200.000')).toBeTruthy();
    expect(within(rifas).getByText('342 disponibles')).toBeTruthy();
    expect(within(rifas).getByText(/Faltan 46 días/)).toBeTruthy();
    expect(within(rifas).getByRole('link', { name: /Moto Yamaha MT-03 2027/ }).getAttribute('href')).toBe('/rifas/RF-00142');
    expect(within(rifas).getByRole('link', { name: 'Ver todas mis rifas' }).getAttribute('href')).toBe('/rifas');
    expect(screen.getByText('Lunes 30/11/2026')).toBeTruthy();
    expect(screen.getAllByRole('heading', { level: 1, name: 'Hola, Motos del Valle' })).toHaveLength(1);
    const paso = screen.getByRole('region', { name: 'Tu siguiente paso' });
    expect(within(paso).getByRole('heading', { name: 'Responde 4 preguntas' })).toBeTruthy();
    expect(within(paso).getByRole('link', { name: 'Responder' }).getAttribute('href')).toBe('/preguntas');
    const tareas = screen.getByRole('region', { name: 'Pendientes' });
    expect(within(tareas).getByRole('link', { name: /8 mensajes sin leer/ }).getAttribute('href')).toBe('/mensajes');
    expect(within(tareas).getByRole('link', { name: /Tu video está en revisión/ }).getAttribute('href')).toBe('/videos');
  });

  it('de las últimas compras solo se ve el alias', async () => {
    montar(<Inicio />);
    const compras = await screen.findByRole('region', { name: 'Últimas compras' });
    expect(within(compras).getByText('laura.r')).toBeTruthy();
    expect(compras.textContent).not.toMatch(/Laura Restrepo/);
  });

  it('sin cupo usa calcularCupo y ofrece preparar un borrador', async () => {
    nav.params = new URLSearchParams('estado=sin-cupo');
    montar(<Inicio />);
    const cupo = await screen.findByRole('region', { name: 'Cupo del mes' });
    expect(within(cupo).getByText('Ya creaste 2 rifas en noviembre')).toBeTruthy();
    expect(within(cupo).getByText(/01\/12\/2026/)).toBeTruthy();
    expect(within(cupo).getByRole('link', { name: 'Preparar borrador' }).getAttribute('href')).toBe('/crear/premio');
    expect(screen.getByText('Moto Honda XR190L 2027')).toBeTruthy();
  });

  it('rifador nuevo: sin rifas, cupo de marzo', async () => {
    nav.params = new URLSearchParams('estado=nuevo');
    montar(<Inicio />);
    const vacio = await screen.findByRole('region', { name: 'Aún no tienes rifas' });
    expect(within(vacio).getByRole('link', { name: 'Crear mi primera rifa' }).getAttribute('href')).toBe('/crear/premio');
    expect(screen.getByText('Puedes crear 2 rifas en marzo')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Completa tu perfil público/ }).getAttribute('href')).toBe('/perfil');
    expect(screen.getByRole('link', { name: /Registra tu cuenta bancaria/ }).getAttribute('href')).toBe('/cuenta/banco');
    expect(screen.getByRole('link', { name: /Repasa las reglas/ }).getAttribute('href')).toBe('/reglas');
  });

  it('un día sin ventas pide compartir la rifa', async () => {
    nav.params = new URLSearchParams('estado=sin-ventas');
    montar(<Inicio />);
    expect(await screen.findByText('Hoy aún no hay ventas')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Compartir' }).getAttribute('href')).toBe('/rifas/RF-00142?estado=compartir');
    expect(screen.getByRole('link', { name: /Responde 4 preguntas/ })).toBeTruthy();
  });

  it('con los contadores en null no inventa tareas', async () => {
    const repo = crearRepositorioEjemplo();
    const inicio = await repo.obtenerInicio();
    repo.obtenerInicio = async () => ({ ...inicio, mensajesSinLeer: null, preguntasSinResponder: null });
    montar(<Inicio />, repo);
    await screen.findByRole('region', { name: 'Ventas de hoy' });
    expect(screen.queryByText(/sin leer/)).toBeNull();
    expect(screen.queryByText(/Responde/)).toBeNull();
    // Queda lo que sí se sabe: el video que hay que corregir.
    expect(within(screen.getByRole('region', { name: 'Tu siguiente paso' })).getByRole('link', { name: 'Corregir' }).getAttribute('href')).toBe('/videos');
  });

  it('verificación rechazada: primero corregirla, con el motivo', async () => {
    const repo = crearRepositorioEjemplo();
    const rifador = await repo.obtenerRifador();
    repo.obtenerRifador = async () => ({ ...rifador, verificado: false });
    repo.obtenerVerificacion = async () => ({ estado: 'Rechazada', enviada: '2026-11-30T09:00:00-05:00', motivo: 'El reverso quedó cortado' });
    montar(<Inicio />, repo);
    const paso = await screen.findByRole('region', { name: 'Tu siguiente paso' });
    expect(within(paso).getByText('El reverso quedó cortado')).toBeTruthy();
    expect(within(paso).getByRole('link', { name: 'Repetir la foto' }).getAttribute('href')).toBe('/identidad/estado');
  });

  it('si falla al volver a cargar, sigue mostrando lo último y avisa', async () => {
    const repo = crearRepositorioEjemplo();
    montar(<Inicio />, repo);
    await screen.findByRole('region', { name: 'Ventas de hoy' });
    vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false);
    fireEvent(window, new Event('offline'));
    expect(await screen.findByText(/Sin conexión\. Estos datos son de las/)).toBeTruthy();
    repo.obtenerInicio = () => Promise.reject(new Error('sin red'));
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(screen.getByText('$ 51.200.000')).toBeTruthy());
    expect(screen.getByText(/Sin conexión/)).toBeTruthy();
    vi.restoreAllMocks();
  });

  it('si no carga nada, ofrece reintentar', async () => {
    const repo = crearRepositorioEjemplo();
    const bueno = repo.obtenerInicio;
    repo.obtenerInicio = () => Promise.reject(new Error('sin red'));
    montar(<Inicio />, repo);
    expect(await screen.findByRole('heading', { name: 'No pudimos cargar tu inicio' })).toBeTruthy();
    repo.obtenerInicio = bueno;
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Hola, Motos del Valle' })).toBeTruthy();
  });

  it('acorta la razón social para el saludo', () => {
    expect(nombreCorto('Motos del Valle S.A.S.')).toBe('Motos del Valle');
  });
});

describe('Mis rifas', () => {
  it('lista las rifas por grupo y las del historial', async () => {
    montar(<MisRifas />);
    const enVenta = await screen.findByRole('region', { name: 'En venta' });
    const viva = within(enVenta).getByRole('link', { name: /Moto Yamaha MT-03 2027, En venta\..*\$\s51\.200\.000, 640 de 1\.000 vendidos, 64 %/ });
    expect(viva.getAttribute('href')).toBe('/rifas/RF-00142');
    const terminadas = screen.getByRole('region', { name: 'Terminadas' });
    const pasada = within(terminadas).getByRole('link', { name: /Moto Honda CB190R 2026/ });
    expect(pasada.textContent).toMatch(/Ganó el N\.º 0815/);
    expect(pasada.getAttribute('href')).toBe('/historial');
    expect(screen.getByRole('link', { name: /Historial y cuenta/ }).getAttribute('href')).toBe('/historial');
  });

  it('con las primeras ventas no dice «0 %»', async () => {
    const repo = crearRepositorioEjemplo();
    const rifas = (await repo.listarRifas()).map((r) => ({ ...r, vendidos: Math.min(r.vendidos, 4) }));
    repo.listarRifas = async () => rifas;
    montar(<MisRifas />, repo);
    const enVenta = await screen.findByRole('region', { name: 'En venta' });
    expect(within(enVenta).getByRole('link', { name: /4 de 1\.000 vendidos, Menos del 1 %/ })).toBeTruthy();
    expect(within(enVenta).getByText('Menos del 1 % vendido')).toBeTruthy();
  });

  it('filtra por grupo', async () => {
    montar(<MisRifas />);
    fireEvent.click(await screen.findByRole('button', { name: /^Terminadas/ }));
    expect(screen.queryByRole('region', { name: 'En venta' })).toBeNull();
    expect(screen.getByRole('region', { name: 'Terminadas' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^Todas/ }));
    expect(screen.getByRole('region', { name: 'En venta' })).toBeTruthy();
  });

  it('el borrador guardado va de primero y se sigue en su paso', async () => {
    const repo = crearRepositorioEjemplo();
    repo.obtenerBorrador = async () => ({ id: 'BR-1', paso: 4, premio: { nombre: 'Portátil Lenovo' }, evidencias: [], actualizado: '2026-11-30T09:00:00-05:00' });
    montar(<MisRifas />, repo);
    const tocan = await screen.findByRole('region', { name: 'Te toca a ti' });
    expect(within(tocan).getByRole('link', { name: /Portátil Lenovo, Borrador\. Sigue en el paso 5 de 6/ }).getAttribute('href')).toBe('/crear/evidencias?sigue=1');
  });

  it('sin rifas invita a crear la primera', async () => {
    nav.params = new URLSearchParams('estado=vacio');
    montar(<MisRifas />);
    expect(await screen.findByText('Aún no tienes rifas')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Crear una rifa' }).getAttribute('href')).toBe('/crear/premio');
  });

  it('cada estado lleva a su pantalla', () => {
    expect(rutaDeRifa({ id: 'X', estado: 'Con observaciones' })).toBe('/rifas/X/revision');
    expect(rutaDeRifa({ id: 'X', estado: 'Autorizada' })).toBe('/rifas/X/revision');
    expect(rutaDeRifa({ id: 'X', estado: 'En venta' })).toBe('/rifas/X');
    expect(rutaDeRifa({ id: 'X', estado: 'Sorteada' })).toBe('/rifas/X/sorteo');
    expect(rutaDeRifa({ id: 'X', estado: 'Premio entregado' })).toBe('/rifas/X/entrega');
    expect(rutaDeRifa({ id: 'X', estado: 'Liquidada' })).toBe('/rifas/X/liquidacion');
  });
});
