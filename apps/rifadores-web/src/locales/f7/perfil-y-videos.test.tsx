/** Flujo B · pruebas de R19 (perfil público), R20 (nuevo video) y R21 (mis videos). */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { crearRepositorioEjemplo, ErrorRepositorio, type RepositorioRifadores } from '@clover/datos-rifadores';
import { ProveedorDatos } from '@/datos/proveedor';
import { PantallaPerfilPublico } from './perfil-publico';
import { errorDescripcion } from './reglas-perfil';
import { errorDeArchivo, errorDeMedidas, errorTextoVideo, fraseFechaYPrecio, revisar } from './reglas-video';
import { DetalleVideo } from './video-detalle';
import { PantallaVideoNuevo } from './video-nuevo';
import { PantallaVideos } from './videos';

const nav = vi.hoisted(() => ({ ruta: '/videos', params: new URLSearchParams(), push: vi.fn() }));
vi.mock('next/navigation', () => ({
  usePathname: () => nav.ruta,
  useSearchParams: () => nav.params,
  useParams: () => ({}),
  useRouter: () => ({ push: nav.push, replace: nav.push, back: vi.fn() }),
}));

function montar(ui: ReactNode, estado = '', repo: RepositorioRifadores = crearRepositorioEjemplo()) {
  nav.params = new URLSearchParams(estado ? { estado } : {});
  render(<ProveedorDatos repo={repo}>{ui}</ProveedorDatos>);
  return repo;
}

afterEach(cleanup);

describe('R21 · Mis videos', () => {
  it('suma lo que llevan todos los videos, no solo los de este mes', async () => {
    const base = crearRepositorioEjemplo();
    const uno = (await base.listarVideos())[0]!;
    const viejo = { ...uno, estado: 'Publicado' as const, fecha: '2025-01-10', vistas: 1234, guardados: 0, ventas: 0 };
    montar(<PantallaVideos />, '', { ...base, listarVideos: async () => [viejo] });
    const cifras = await screen.findByLabelText('Lo que han logrado tus videos');
    expect(cifras.textContent).toContain('1.234');
  });
  it('lista los cinco videos con su estado y los filtra', async () => {
    const repo = montar(<PantallaVideos />);
    const videos = await repo.listarVideos();
    const filas = within(await screen.findByRole('table')).getAllByRole('row').slice(1);
    expect(filas).toHaveLength(5);
    videos.forEach((v, i) => {
      expect(filas[i]?.textContent).toContain(v.titulo);
      expect(filas[i]?.textContent).toContain(v.estado);
    });
    screen.getByRole('button', { name: /Todos\s*5/ });
    fireEvent.click(screen.getByRole('button', { name: /Publicados\s*2/ }));
    expect(within(screen.getByRole('table')).getAllByRole('row').slice(1)).toHaveLength(2);
  });

  it('retirar un video pide confirmación y lo deja como Retirado', async () => {
    const repo = montar(<DetalleVideo id="VD-288" />, 'retirar');
    const dialogo = await screen.findByRole('dialog', { name: '¿Retirar este video?' });
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Retirar video' }));
    await screen.findByText('Retiramos el video.');
    expect((await repo.listarVideos()).filter((v) => v.estado === 'Retirado')).toHaveLength(2);
  });

  it('un video que no existe lo dice', async () => {
    montar(<DetalleVideo id="VD-000" />);
    expect(await screen.findByText('No encontramos ese video')).toBeTruthy();
  });
});

describe('R20 · Nuevo video', () => {
  const enviar = () => screen.getByRole('button', { name: 'Enviar a revisión' }) as HTMLButtonElement;
  const campo = () => screen.getByLabelText('Texto') as HTMLTextAreaElement;

  it('empieza vacío: pide el video y muestra las reglas', async () => {
    montar(<PantallaVideoNuevo />);
    expect(await screen.findByRole('region', { name: 'Traer el video' })).toBeTruthy();
    expect(screen.getByText('Solo personas adultas')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Enviar a revisión' })).toBeNull();
  });

  it('rechaza un archivo que no es video', async () => {
    montar(<PantallaVideoNuevo />);
    fireEvent.change(await screen.findByLabelText('Elegir archivo de video'), { target: { files: [new File(['x'], 'foto.png', { type: 'image/png' })] } });
    expect((await screen.findByRole('alert')).textContent).toContain('No pudimos leer ese video');
  });

  it('un texto que promete ganar no deja enviar', async () => {
    montar(<PantallaVideoNuevo />, 'ok');
    await screen.findByText('Todo se ve bien');
    expect(enviar().disabled).toBe(false);
    fireEvent.change(campo(), { target: { value: 'Así es la moto. Gana seguro con tu boleto.' } });
    expect(screen.getByText('«Gana seguro» es una promesa. Nadie puede asegurar un premio.')).toBeTruthy();
    expect(campo().getAttribute('aria-invalid')).toBe('true');
    expect(enviar().disabled).toBe(true);
  });

  it('agregar la fecha y el precio muestra el antes y el después, y se puede deshacer', async () => {
    montar(<PantallaVideoNuevo />, 'observaciones');
    fireEvent.click(await screen.findByRole('button', { name: 'Agregar al texto' }));
    const antes = campo().value;
    const dialogo = await screen.findByRole('dialog', { name: 'Así queda el texto' });
    within(dialogo).getByText('Ahora');
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Usar este texto' }));
    expect(campo().value).toBe(`${antes} Boleto: $\u00a080.000. Sorteo: 15/01/2027.`);
    expect(screen.getByText('1 cosa por revisar')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    expect(campo().value).toBe(antes);
  });

  it('con la API no dice que se envió un video que no existe como archivo', async () => {
    const repo = crearRepositorioEjemplo();
    const subirVideo = vi.fn(repo.subirVideo);
    montar(<PantallaVideoNuevo />, 'ok', { ...repo, origen: 'api', subirVideo, revisarVideoAntes: async () => ({ cumplen: ['Dura lo que debe.'], observaciones: [], porMirar: [], pie: 'Decide una persona.' }) });
    // La revisión del servidor espera medio segundo: con el equipo ocupado, 1 s no alcanza.
    await screen.findByText('Todo se ve bien', undefined, { timeout: 4000 });
    fireEvent.click(enviar());
    expect(await screen.findByText('Elige un video de tu equipo. No se envió nada.')).toBeTruthy();
    expect(subirVideo).not.toHaveBeenCalled();
    expect(screen.queryByText('Tu video está en revisión')).toBeNull();
  });

  it('con cosas por revisar pregunta antes de enviar, y envía lo que se escribió', async () => {
    const repo = crearRepositorioEjemplo();
    const subir = vi.spyOn(repo, 'subirVideo');
    montar(<PantallaVideoNuevo />, 'observaciones', repo);
    await screen.findByText('2 cosas por revisar');
    fireEvent.click(enviar());
    const dialogo = await screen.findByRole('dialog', { name: '¿Enviar con 2 cosas por revisar?' });
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Enviar así' }));
    expect(await screen.findByText('Tu video está en revisión')).toBeTruthy();
    expect(subir).toHaveBeenCalledWith(expect.objectContaining({ rifaId: 'RF-00142', archivo: 'moto-mt03.mp4', texto: 'Llegó la moto. Mírala de cerca antes del sorteo.' }));
  });

  it('si el envío falla lo dice y no se pierde el texto', async () => {
    montar(<PantallaVideoNuevo />, 'ok', { ...crearRepositorioEjemplo(), subirVideo: async () => Promise.reject(new Error('')) });
    await screen.findByText('Todo se ve bien');
    const texto = campo().value;
    fireEvent.click(enviar());
    expect(await screen.findByText('No pudimos enviarlo. Inténtalo de nuevo.')).toBeTruthy();
    expect(campo().value).toBe(texto);
  });

  it('mientras sube no deja enviar y dice por qué', async () => {
    montar(<PantallaVideoNuevo />, 'subiendo');
    await screen.findByText('42 %');
    expect(enviar().disabled).toBe(true);
    expect(document.getElementById(enviar().getAttribute('aria-describedby') ?? '')?.textContent).toBe('Espera a que termine de subir.');
  });

  it('salir con algo hecho pide confirmación', async () => {
    montar(<PantallaVideoNuevo />, 'ok');
    await screen.findByText('Todo se ve bien');
    fireEvent.click(screen.getAllByRole('button', { name: /^(Cerrar|Atrás|Salir)/ })[0] as HTMLElement);
    const dialogo = await screen.findByRole('dialog', { name: '¿Descartar este video?' });
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Seguir editando' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(campo().value).not.toBe('');
  });

  it('reglas del archivo, de las medidas y del texto', async () => {
    expect(errorDeArchivo('v.mov', '', 10)).toBeNull();
    expect(errorDeArchivo('v.avi', 'video/x-msvideo', 10)?.titulo).toBe('No pudimos leer ese video');
    expect(errorDeArchivo('v.mp4', 'video/mp4', 312 * 1024 * 1024)?.titulo).toBe('Ese video pesa 312 MB');
    const m = { ancho: 1080, alto: 1920 };
    expect(errorDeMedidas({ ...m, segundos: 14.4 })?.titulo).toBe('Ese video dura 14 segundos');
    expect(errorDeMedidas({ ...m, segundos: 15 })).toBeNull();
    expect(errorDeMedidas({ ...m, segundos: 60.4 })).toBeNull();
    expect(errorDeMedidas({ ...m, segundos: 84 })?.titulo).toBe('Ese video dura 1:24');
    expect(errorDeMedidas({ ancho: 1920, alto: 1080, segundos: 30 })?.titulo).toBe('Ese video está acostado');
    expect(errorTextoVideo('Llámame al 300 000 0000')).toContain('Quita el teléfono.');
    expect(errorTextoVideo('Mira www.otra-pagina.com/pago')).toContain('Quita el enlace.');
    expect(errorTextoVideo('x'.repeat(151))).toBe('Te pasaste por 1 letra.');
    expect(errorTextoVideo('Sorteo el 15/01/2027. Boleto a $ 80.000.')).toBe('');
    const rifa = await crearRepositorioEjemplo().obtenerRifa('RF-00142');
    const bien = revisar({ texto: fraseFechaYPrecio(rifa), rifa, vertical: true });
    expect([bien.cumplen.length, bien.observaciones.length]).toEqual([9, 0]);
    const mal = revisar({ texto: 'Seguro ganas', rifa, vertical: true });
    expect(mal.observaciones.map((o) => o.id)).toEqual(['fecha', 'promesa']);
  });
});

describe('R19 · Perfil público', () => {
  async function comoApi(cambios: Partial<RepositorioRifadores> = {}) {
    const base = crearRepositorioEjemplo();
    const rifador = { ...(await base.obtenerRifador()), seguidores: null };
    return montar(<PantallaPerfilPublico />, '', { ...base, origen: 'api', obtenerRifador: async () => rifador, ...cambios });
  }

  it('con seguidores en null muestra «—» con texto accesible, nunca 0', async () => {
    await comoApi();
    const vista = await screen.findByRole('region', { name: 'Así te ven' });
    expect(within(vista).getByLabelText('Seguidores: sin dato').textContent).toBe('—');
    expect(within(vista).queryByText('0')).toBeNull();
  });

  it('con la API el nombre es de solo lectura y sale de la verificación', async () => {
    await comoApi();
    expect(((await screen.findByLabelText('Nombre público')) as HTMLInputElement).readOnly).toBe(true);
    screen.getByText('Tu nombre sale de tu verificación de identidad.');
  });

  it('muestra bajo el campo el mensaje con que la API rechaza la descripción', async () => {
    const actualizar = vi.fn().mockRejectedValue(new ErrorRepositorio('invalido', 'Quita los teléfonos y enlaces de tu descripción.', 'CONTENIDO_NO_PERMITIDO'));
    await comoApi({ actualizarPerfil: actualizar });
    const descripcion = await screen.findByLabelText('Descripción');
    const texto = 'Concesionario de motos en Cali. Entregamos las motos matriculadas en nuestra sede.';
    fireEvent.change(descripcion, { target: { value: texto } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(await screen.findByText('Quita los teléfonos y enlaces de tu descripción.')).toBeTruthy();
    expect(descripcion.getAttribute('aria-invalid')).toBe('true');
    expect(actualizar).toHaveBeenCalledWith({ descripcion: texto, ciudad: expect.any(String) });
  });

  it('sin ciudad propone la de la cédula, que se puede cambiar y no se guarda sola', async () => {
    const rifador = { ...(await crearRepositorioEjemplo().obtenerRifador()), seguidores: null, ciudad: '' };
    const actualizar = vi.fn().mockResolvedValue(rifador);
    await comoApi({ obtenerRifador: async () => rifador, sugerirCiudad: async () => 'Envigado', actualizarPerfil: actualizar });
    expect(await screen.findByText(/Es la de tu cédula/)).toBeTruthy();
    expect(screen.queryByText('Elige tu ciudad.')).toBeNull();
    expect(actualizar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => expect(actualizar).toHaveBeenCalledWith(expect.objectContaining({ ciudad: 'Envigado' })));
  });

  it('«Usar mi ubicación» pone la ciudad de donde está', async () => {
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition: (ok: PositionCallback) => ok({ coords: { latitude: 3.45, longitude: -76.53 } } as GeolocationPosition) } });
    const rifador = { ...(await crearRepositorioEjemplo().obtenerRifador()), seguidores: null, ciudad: '' };
    await comoApi({ obtenerRifador: async () => rifador, sugerirCiudad: async (p) => (p ? 'Cali' : null) });
    fireEvent.click(await screen.findByRole('button', { name: 'Usar mi ubicación' }));
    expect(await screen.findByText(/Es donde estás ahora/)).toBeTruthy();
    Reflect.deleteProperty(navigator, 'geolocation');
  });

  it('valida teléfonos, enlaces, promesas, autorización y largo', () => {
    expect(errorDescripcion('Escríbenos al 315 000 0000')).toContain('Quita el teléfono.');
    expect(errorDescripcion('Mira www.otra-pagina.com/pago')).toContain('Quita el enlace.');
    expect(errorDescripcion('Aquí sí ganas la moto')).toContain('es una promesa');
    expect(errorDescripcion('Rifas autorizadas')).toContain('Quita «autorizadas».');
    expect(errorDescripcion('a'.repeat(302))).toBe('Te pasaste por 2 letras.');
    expect(errorDescripcion('Concesionario de motos en Cali.')).toBe('');
  });
});
