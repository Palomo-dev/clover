import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { crearRepositorioEjemplo, type RepositorioRifadores } from '@clover/datos-rifadores';
import { ProveedorDatos } from '@/datos/proveedor';
import { LLAVE_SESION } from '@/datos/sesion';
import { Marco, MarcoPasos, PASOS_ALTA, guardarContraido, type PropsMarco } from './marcos';

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('next/navigation', () => ({ usePathname: () => '/inicio', useRouter: () => ({ push }), useSearchParams: () => new URLSearchParams() }));

afterEach(() => {
  cleanup();
  push.mockClear();
  guardarContraido(false);
  localStorage.clear();
  sessionStorage.clear();
});

function marco(repo: RepositorioRifadores = crearRepositorioEjemplo(), props: Partial<PropsMarco> = {}) {
  return render(
    <ProveedorDatos repo={repo}>
      <Marco activo="inicio" titulo="Hola, Motos del Valle" {...props}>
        <p>Contenido</p>
      </Marco>
    </ProveedorDatos>,
  );
}
const lateral = () => within(document.querySelector<HTMLElement>('.rw-lado')!);
const superior = () => within(document.querySelector<HTMLElement>('.rw-sup')!);
const abrirPerfil = async () => {
  fireEvent.click(await superior().findByRole('button', { name: 'Tu perfil, Motos del Valle' }));
  return within(document.querySelector<HTMLElement>('.rw-sup .rw-pop')!);
};

describe('marco con menú', () => {
  it('marca la sección activa y lleva el contenido en <main id="contenido">', () => {
    marco();
    expect(document.querySelector('.rw-lado [aria-current="page"]')?.textContent).toContain('Inicio');
    expect(document.querySelector('main#contenido')?.textContent).toContain('Contenido');
    expect(screen.getByRole('heading', { level: 1, name: 'Hola, Motos del Valle' })).toBeTruthy();
  });

  it('muestra los contadores, el cupo y la ficha desde el repositorio', async () => {
    marco();
    await waitFor(() => expect(lateral().getByRole('link', { name: /Mensajes/ }).textContent).toContain('8'));
    const ficha = await abrirPerfil();
    expect(ficha.getByText(/rifa en noviembre/).textContent).toBe('Te queda 1 rifa en noviembre');
    expect(ficha.getByText('Motos del Valle S.A.S.')).toBeTruthy();
    expect(ficha.getByRole('link', { name: /Preguntas/ }).textContent).toContain('4 sin responder');
  });

  it('contadores en null (el módulo aún no existe en la API): «—», nunca 0', async () => {
    const repo = crearRepositorioEjemplo();
    const inicio = await repo.obtenerInicio();
    repo.obtenerInicio = async () => ({ ...inicio, mensajesSinLeer: null, preguntasSinResponder: null });
    marco(repo);
    await waitFor(() => expect(lateral().getByRole('link', { name: /Mensajes/ }).textContent).toContain('—'));
    expect(lateral().getByRole('link', { name: /Mensajes/ }).textContent).toContain('sin dato');
    const ficha = await abrirPerfil();
    expect(ficha.getByRole('link', { name: /Preguntas/ }).textContent).toContain('—');
    expect(ficha.getByRole('link', { name: /Preguntas/ }).textContent).not.toContain('0');
  });

  it('la ficha muestra la insignia de rifador verificado (sello, no el escudo), con colores fijos', async () => {
    marco();
    await abrirPerfil();
    const sello = document.querySelector('.rw-sup .rw-ficha__sello')!;
    const insignia = sello.querySelector('svg.cl-insignia-verificado')!;
    // Junto al texto «Rifador verificado» es decorativa; a 16 px.
    expect(insignia.getAttribute('aria-hidden')).toBe('true');
    expect(insignia.getAttribute('width')).toBe('16');
    expect(sello.textContent).toContain('Rifador verificado');
    // No hereda el color del texto: sus trazos traen colores propios.
    const colores = [...insignia.querySelectorAll('path')].map((p) => (p.getAttribute('fill') === 'none' ? p.getAttribute('stroke') : p.getAttribute('fill')));
    expect(colores.length).toBe(2);
    for (const c of colores) expect(c && c !== 'currentColor').toBe(true);
  });

  it('entre el menú y el del perfil se llega a cada pantalla', async () => {
    marco();
    const rutas = (sel: string) => Array.from(document.querySelectorAll(`${sel} a`)).map((a) => a.getAttribute('href'));
    expect(rutas('.rw-lado')).toEqual(['/inicio', '/inicio', '/rifas', '/videos', '/mensajes', '/pagos', '/perfil', '/asistente', '/historial', '/historial?estado=soporte']);
    await abrirPerfil();
    expect(rutas('.rw-sup .rw-pop')).toEqual(
      expect.arrayContaining(['/perfil/publico', '/videos', '/preguntas', '/respuestas-automaticas', '/cuenta/banco', '/asistente', '/historial', '/historial?estado=soporte']),
    );
  });

  it('el menú se contrae y se recuerda; se vuelve a abrir', () => {
    marco();
    const menu = document.querySelector('.rw-lado')!;
    fireEvent.click(lateral().getByRole('button', { name: 'Contraer menú' }));
    expect(menu.classList.contains('is-contraido')).toBe(true);
    expect(localStorage.getItem('clover-rifadores-menu-contraido')).toBe('1');
    // Contraído, las secciones conservan su nombre.
    expect(lateral().getByRole('link', { name: /Mis rifas/ })).toBeTruthy();
    fireEvent.click(lateral().getByRole('button', { name: /menú/ }));
    expect(menu.classList.contains('is-contraido')).toBe(false);
    expect(localStorage.getItem('clover-rifadores-menu-contraido')).toBe('0');
  });

  it('el menú del perfil: Escape lo cierra y devuelve el foco; también se cierra al elegir', async () => {
    marco();
    await abrirPerfil();
    const boton = superior().getByRole('button', { name: 'Tu perfil, Motos del Valle' });
    expect(boton.getAttribute('aria-expanded')).toBe('true');
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    await waitFor(() => expect(document.querySelector('.rw-sup .rw-pop')).toBeNull());
    expect(document.activeElement).toBe(boton);
    const ficha = await abrirPerfil();
    fireEvent.click(ficha.getByRole('link', { name: /Cuenta bancaria/ }));
    await waitFor(() => expect(document.querySelector('.rw-sup .rw-pop')).toBeNull());
  });

  it('cerrar sesión pide confirmar, borra la sesión de este navegador y lleva a la bienvenida', async () => {
    localStorage.setItem(LLAVE_SESION, 'cookie-x');
    marco();
    const ficha = await abrirPerfil();
    fireEvent.click(ficha.getByRole('button', { name: 'Cerrar sesión' }));
    const dialogo = within(await screen.findByRole('dialog', { name: '¿Cerrar sesión?' }));
    expect(localStorage.getItem(LLAVE_SESION)).toBe('cookie-x');
    fireEvent.click(dialogo.getByRole('button', { name: 'Cerrar sesión' }));
    expect(localStorage.getItem(LLAVE_SESION)).toBeNull();
    expect(push).toHaveBeenCalledWith('/bienvenida');
  });

  it('celular: barra inferior con las cinco pestañas; Crear abre el diálogo', async () => {
    marco();
    const pestanas = document.querySelector<HTMLElement>('.rw-barra-celular')!;
    expect(Array.from(pestanas.querySelectorAll('a,button')).map((a) => a.textContent?.replace(/\d.*$/, ''))).toEqual(['Inicio', 'Mis rifas', 'Crear', 'Mensajes', 'Perfil']);
    expect(pestanas.querySelector('[aria-current="page"]')?.textContent).toBe('Inicio');
    fireEvent.click(within(pestanas).getByRole('button', { name: 'Crear' }));
    expect(await screen.findByRole('dialog', { name: '¿Qué quieres crear?' })).toBeTruthy();
  });

  it('los botones de ícono tienen nombre', () => {
    marco();
    expect(screen.getAllByRole('button', { name: 'Notificaciones' }).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Asistente de Clover' })).toBeTruthy();
  });
});

describe('crear', () => {
  const abrir = async (repo: RepositorioRifadores, props: Partial<PropsMarco> = {}) => {
    marco(repo, props);
    fireEvent.click(lateral().getByRole('button', { name: 'Crear' }));
    return within(await screen.findByRole('dialog', { name: '¿Qué quieres crear?' }));
  };

  it('sin borrador va directo al primer paso', async () => {
    const repo = crearRepositorioEjemplo();
    repo.obtenerBorrador = async () => null;
    const d = await abrir(repo);
    const rifa = d.getByRole<HTMLButtonElement>('button', { name: /Una rifa/ });
    await waitFor(() => expect(rifa.disabled).toBe(false));
    fireEvent.click(rifa);
    expect(push).toHaveBeenCalledWith('/crear/premio?sigue=1');
  });

  it('con borrador ofrece seguirlo; empezar otra pide confirmar y lo borra', async () => {
    const repo = crearRepositorioEjemplo();
    repo.obtenerBorrador = async () => ({ id: 'BR-1', paso: 3, premio: { nombre: 'Moto' }, evidencias: [], actualizado: '' });
    const borrar = vi.fn(async () => {});
    repo.descartarBorrador = borrar;
    const d = await abrir(repo);
    expect(await d.findByText('Quedó en el paso 3 de 6')).toBeTruthy();
    fireEvent.click(d.getByRole('button', { name: 'Seguir con el borrador' }));
    expect(push).toHaveBeenCalledWith('/crear/donde?sigue=1');
    fireEvent.click(lateral().getByRole('button', { name: 'Crear' }));
    fireEvent.click(await screen.findByRole('button', { name: /Otra rifa/ }));
    const otra = within(await screen.findByRole('dialog', { name: '¿Empezar otra rifa?' }));
    expect(borrar).not.toHaveBeenCalled();
    fireEvent.click(otra.getByRole('button', { name: 'Borrar y empezar' }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/crear/premio?sigue=1'));
    expect(borrar).toHaveBeenCalledTimes(1);
  });

  it('sin cupo avisa desde cuándo y deja preparar un borrador', async () => {
    const repo = crearRepositorioEjemplo();
    repo.obtenerBorrador = async () => null;
    const d = await abrir(repo, { menu: { cupo: { mes: 'noviembre', usadas: 2, maximo: 2, proximaFecha: '2026-12-01' } } });
    const rifa = d.getByRole<HTMLButtonElement>('button', { name: /Una rifa/ });
    await waitFor(() => expect(rifa.disabled).toBe(false));
    fireEvent.click(rifa);
    const aviso = within(await screen.findByRole('dialog', { name: 'Ya creaste 2 rifas en noviembre' }));
    expect(aviso.getByText(/01\/12\/2026/)).toBeTruthy();
    fireEvent.click(aviso.getByRole('button', { name: 'Preparar un borrador' }));
    expect(push).toHaveBeenCalledWith('/crear/premio?sigue=1');
  });

  it('si no se puede revisar el cupo, lo dice y deja reintentar; el video sigue disponible', async () => {
    const repo = crearRepositorioEjemplo();
    repo.obtenerBorrador = async () => Promise.reject(new Error('sin red'));
    const d = await abrir(repo);
    expect((await d.findByRole('alert')).textContent).toContain('No pudimos revisar tu cupo');
    expect(d.getByRole('button', { name: 'Reintentar' })).toBeTruthy();
    expect(d.getByRole('link', { name: /Un video/ }).getAttribute('href')).toBe('/videos/nuevo');
  });
});

describe('buscador', () => {
  it('encuentra rifas, el número y a quien compra (solo el alias)', async () => {
    marco();
    const campo = superior().getByRole('searchbox');
    fireEvent.change(campo, { target: { value: 'RF-00142' } });
    const lista = within(await screen.findByRole('group', { name: 'Resultados' }));
    expect((await lista.findAllByRole('link')).length).toBeGreaterThan(0);
    fireEvent.change(campo, { target: { value: 'zzzz' } });
    expect(await screen.findByText(/No encontramos «zzzz»/)).toBeTruthy();
    fireEvent.keyDown(campo, { key: 'Escape' });
    expect(screen.queryByRole('group', { name: 'Resultados' })).toBeNull();
  });

  it('muestra la foto de quien compra y la portada de la rifa', async () => {
    const repo = crearRepositorioEjemplo();
    const [rifas, conversaciones] = await Promise.all([repo.listarRifas(), repo.listarConversaciones()]);
    const rifa = rifas.find((r) => r.id === 'RF-00142')!;
    const persona = conversaciones.find((c) => c.tipo === 'comprador')!;
    const foto = 'https://api.ejemplo.test/perfiles/US-1/foto?v=0a1b2c3d';
    vi.spyOn(repo, 'listarRifas').mockResolvedValue([{ ...rifa, premio: { ...rifa.premio, fotosRef: ['archivo:portada'] } }]);
    vi.spyOn(repo, 'listarConversaciones').mockResolvedValue([{ ...persona, foto }]);
    const portada = vi.spyOn(repo, 'leerFotoPremio').mockResolvedValue(new Blob(['x']));
    marco(repo);
    const campo = superior().getByRole('searchbox');
    fireEvent.change(campo, { target: { value: persona.titulo } });
    const lista = await screen.findByRole('group', { name: 'Resultados' });
    await waitFor(() => expect(lista.querySelector('img')?.getAttribute('src')).toContain('/perfiles/US-1/foto?v=0a1b2c3d'));
    fireEvent.change(campo, { target: { value: 'RF-00142' } });
    await waitFor(() => expect(portada).toHaveBeenCalledWith('archivo:portada', 320));
  });
});

describe('marco de pasos', () => {
  it('dice en qué paso va; los hechos con ruta son enlaces', () => {
    render(
      <MarcoPasos pasos={PASOS_ALTA.map((p, i) => ({ ...p, href: `/p${i + 1}` }))} actual={3}>
        <h1>Identidad</h1>
      </MarcoPasos>,
    );
    const pasos = within(screen.getByRole('list', { name: 'Pasos' }));
    expect(pasos.getAllByRole('listitem').find((li) => li.getAttribute('aria-current') === 'step')?.textContent).toContain('Identidad');
    expect(pasos.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/p1', '/p2']);
    expect(document.querySelector('.rw-pasos__corto')?.textContent).toBe('Paso 3 de 4 Identidad');
  });
});
