import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { crearRepositorioEjemplo } from '@clover/datos-rifadores';
import { ProveedorDatos } from '@/datos/proveedor';
import { MarcoEscritorio } from './marcos';

vi.mock('next/navigation', () => ({ usePathname: () => '/inicio', useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }));

afterEach(() => {
  cleanup();
  localStorage.clear();
});

/** jsdom no trae matchMedia: `ancho` decide si la consulta «(min-width: 1200px)» se cumple. */
function anchoVentana(ancho: number) {
  window.matchMedia = ((q: string) => ({ matches: /min-width: 1200px/.test(q) ? ancho >= 1200 : false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
}

function marco() {
  return render(
    <ProveedorDatos repo={crearRepositorioEjemplo()}>
      <MarcoEscritorio activo="inicio" migas="Inicio" titulo="Hola, Motos del Valle">
        <p>Contenido</p>
      </MarcoEscritorio>
    </ProveedorDatos>,
  );
}

describe('marco de escritorio', () => {
  it('marca el ítem activo y lleva el contenido en <main id="contenido">', () => {
    marco();
    const menu = screen.getAllByRole('navigation', { name: 'Menú del rifador' })[0]!;
    expect(menu.querySelector('[aria-current="page"]')?.textContent).toContain('Inicio');
    expect(document.querySelector('main#contenido')?.textContent).toBe('Contenido');
    expect(screen.getByRole('heading', { level: 1, name: 'Hola, Motos del Valle' })).toBeTruthy();
  });

  it('muestra los contadores, el cupo y la ficha desde el repositorio', async () => {
    marco();
    await waitFor(() => expect(screen.getAllByLabelText('8 sin leer').length).toBeGreaterThan(0));
    expect(screen.getByLabelText('4 sin responder')).toBeTruthy();
    expect(screen.getByText(/rifa en noviembre/).textContent).toBe('Te queda 1 rifa en noviembre');
    expect(screen.getAllByText('Motos del Valle S.A.S.').length).toBeGreaterThan(0);
  });

  it('contadores en null (el módulo aún no existe en la API): «—», nunca 0', async () => {
    const repo = crearRepositorioEjemplo();
    const inicio = await repo.obtenerInicio();
    repo.obtenerInicio = async () => ({ ...inicio, mensajesSinLeer: null, preguntasSinResponder: null });
    render(
      <ProveedorDatos repo={repo}>
        <MarcoEscritorio activo="inicio" migas="Inicio" titulo="Hola">
          <p>Contenido</p>
        </MarcoEscritorio>
      </ProveedorDatos>,
    );
    await waitFor(() => expect(screen.getAllByLabelText('Mensajes sin leer: sin dato').length).toBeGreaterThan(0));
    expect(screen.getByLabelText('Preguntas sin responder: sin dato').textContent).toBe('—');
    expect(screen.queryByLabelText('8 sin leer')).toBeNull();
  });

  it('la ficha muestra la insignia de rifador verificado (sello, no el escudo), con colores fijos', async () => {
    marco();
    await waitFor(() => expect(document.querySelector('.w-menu__nombre .cl-insignia-verificado')).toBeTruthy());
    const ficha = document.querySelector('.w-menu__nombre')!;
    const insignia = ficha.querySelector('svg.cl-insignia-verificado')!;
    // Junto al texto «Rifador verificado» es decorativa; a 16 px.
    expect(insignia.getAttribute('aria-hidden')).toBe('true');
    expect(insignia.getAttribute('width')).toBe('16');
    expect(ficha.textContent).toContain('Rifador verificado');
    // No hereda el color del texto: sus trazos traen colores propios.
    const colores = [...insignia.querySelectorAll('path')].map((p) => p.getAttribute('fill') === 'none' ? p.getAttribute('stroke') : p.getAttribute('fill'));
    expect(colores.length).toBe(2);
    for (const c of colores) expect(c && c !== 'currentColor').toBe(true);
    // El escudo ya no marca al rifador verificado.
    expect(ficha.querySelector('use[href$="#cl-i-verificado"]')).toBeNull();
  });

  it('los menús llevan a cada pantalla', () => {
    marco();
    const menu = screen.getAllByRole('navigation', { name: 'Menú del rifador' })[0]!;
    const rutas = Array.from(menu.querySelectorAll('a')).map((a) => a.getAttribute('href'));
    expect(rutas).toEqual([
      '/crear/premio', '/inicio', '/rifas', '/mensajes', '/perfil', '/videos', '/preguntas', '/asistente', '/respuestas-automaticas', '/historial', '/cuenta/banco',
    ]);
  });

  it('escritorio: «Cerrar menú» contrae a la franja y se recuerda; «Abrir menú» lo vuelve a abrir', () => {
    anchoVentana(1440);
    marco();
    const seccion = document.querySelector('.w-mesa')!;
    const cerrar = screen.getByRole('button', { name: 'Cerrar menú' });
    expect(cerrar.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(cerrar);
    expect(seccion.classList.contains('r-contraido')).toBe(true);
    expect(localStorage.getItem('clover-rifadores-menu-contraido')).toBe('1');
    const abrir = document.querySelector<HTMLButtonElement>('.r-nav-riel .r-riel-boton')!;
    expect(abrir.getAttribute('aria-label')).toBe('Abrir menú');
    fireEvent.click(abrir);
    expect(seccion.classList.contains('r-contraido')).toBe(false);
    expect(localStorage.getItem('clover-rifadores-menu-contraido')).toBe('0');
  });

  it('franja (768–1199): «Abrir menú» abre el panel; Escape lo cierra y devuelve el foco', async () => {
    anchoVentana(1024);
    marco();
    const abrir = document.querySelector<HTMLButtonElement>('.r-nav-riel .r-riel-boton')!;
    abrir.focus();
    fireEvent.click(abrir);
    expect(await screen.findByRole('dialog', { name: 'Menú' })).toBeTruthy();
    expect(abrir.getAttribute('aria-expanded')).toBe('true');
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Menú' })).toBeNull());
    expect(document.activeElement).toBe(abrir);
  });

  it('el panel se cierra al elegir una opción', async () => {
    anchoVentana(800);
    marco();
    fireEvent.click(document.querySelector<HTMLButtonElement>('.r-nav-riel .r-riel-boton')!);
    const panel = await screen.findByRole('dialog', { name: 'Menú' });
    fireEvent.click(panel.querySelector('a[href="/rifas"]')!);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Menú' })).toBeNull());
  });

  it('celular: barra inferior con las cinco pestañas', () => {
    marco();
    const pestanas = screen.getByRole('navigation', { name: 'Pestañas' });
    expect(Array.from(pestanas.querySelectorAll('a')).map((a) => a.textContent)).toEqual(['Inicio', 'Mis rifas', 'Crear', 'Mensajes', 'Perfil']);
    expect(pestanas.querySelector('[aria-current="page"]')?.textContent).toBe('Inicio');
  });

  it('los botones de ícono tienen nombre', () => {
    marco();
    expect(screen.getAllByRole('button', { name: 'Notificaciones' }).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Asistente de Clover' })).toBeTruthy();
  });
});
